import { LIMITS } from "@/lib/config";
import { errorCodeFor, ProviderError, publicMessageFor } from "@/lib/providers/errors";
import type { SearchProvider } from "@/lib/providers/search";
import { assignIndependenceGroups, mergeExactDuplicates } from "@/lib/research/dedupe-sources";
import { selectExcerpts } from "@/lib/research/excerpts";
import { isInstructionLike } from "@/lib/research/injection";
import { generateQueries } from "@/lib/research/queries";
import { normalizeResult, type NormalizedResult } from "@/lib/research/normalize";
import { UnsafeUrlError } from "@/lib/research/validate-url";
import type { Claim } from "@/lib/schemas/claim";
import type { SearchFailure, SearchResponse } from "@/lib/schemas/api";
import type { Source } from "@/lib/schemas/source";
import { withRetry, withTimeout } from "@/lib/util/async";

/** Fetches full page text for a URL; must perform SSRF validation itself. */
export type PageFetcher = (url: string) => Promise<{ text: string }>;

export interface ResearchOptions {
  now?: () => Date;
  retryBaseDelayMs?: number;
  /**
   * Optional model-written queries. Failures and empty results fall back to the
   * deterministic generator; model queries are capped and merged ahead of it.
   */
  planQueries?: (claimText: string) => Promise<string[]>;
  /** Optional full-page fetcher for snippet-only results (live providers). */
  fetchPage?: PageFetcher;
}

export interface ResearchResult extends SearchResponse {
  /** Server-side only: plain-text content per source id, for excerpting. */
  contentById: Map<string, string>;
}

const USABLE_FIRST: Record<Source["retrievalStatus"], number> = { success: 0, snippet_only: 1, blocked: 2, error: 3 };

async function fillMissingContent(results: NormalizedResult[], fetchPage: PageFetcher): Promise<NormalizedResult[]> {
  return Promise.all(
    results.map(async (r) => {
      if (r.content || r.source.retrievalStatus !== "snippet_only") return r;
      try {
        const { text } = await fetchPage(r.source.url);
        if (!text) return r;
        const source: Source = { ...r.source, retrievalStatus: "success" };
        delete source.retrievalNote;
        return { content: text, source };
      } catch (err) {
        if (err instanceof UnsafeUrlError) {
          return {
            source: {
              ...r.source,
              retrievalStatus: "blocked" as const,
              retrievalNote: "The URL failed server-side safety checks and was not fetched. No excerpt was used.",
              excerpts: [],
            },
          };
        }
        return { ...r, source: { ...r.source, retrievalNote: "The full page could not be fetched; only the provider's snippet is shown." } };
      }
    }),
  );
}

function withExcerpts(r: NormalizedResult, claimText: string): NormalizedResult {
  const { source, content } = r;
  const flagged = isInstructionLike(content ?? source.snippet ?? "");
  let excerpts: Source["excerpts"] = [];
  if (source.retrievalStatus === "success" && content) {
    excerpts = selectExcerpts(content, claimText, source.id, "page");
  } else if (source.retrievalStatus === "snippet_only" && source.snippet) {
    excerpts = selectExcerpts(source.snippet, claimText, source.id, "provider_snippet");
  }
  return { content, source: { ...source, excerpts, ...(flagged ? { flags: ["instruction_like_text" as const] } : {}) } };
}

/** Model-planned queries first (if any), then deterministic ones, deduplicated and capped. */
export async function buildQueries(claimText: string, planQueries?: ResearchOptions["planQueries"]): Promise<string[]> {
  const fallback = generateQueries(claimText);
  if (!planQueries) return fallback;
  let planned: string[] = [];
  try {
    planned = (await planQueries(claimText))
      .filter((q): q is string => typeof q === "string")
      .map((q) => q.replace(/\s+/g, " ").trim())
      .filter((q) => q.length >= 3 && q.length <= 200);
  } catch {
    // Query planning is an optimisation; research proceeds with the deterministic queries.
  }
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const q of [...planned.slice(0, 3), ...fallback]) {
    const key = q.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(q);
  }
  return merged.slice(0, LIMITS.maxQueriesPerClaim);
}

/**
 * Runs bounded searches for one claim, then normalizes, deduplicates,
 * excerpts, and groups sources. Provider failures are recorded per query
 * and reported as retrieval status — never converted into a verdict.
 */
export async function researchClaim(
  claim: Claim,
  provider: SearchProvider,
  opts: ResearchOptions = {},
): Promise<ResearchResult> {
  const queries = await buildQueries(claim.text, opts.planQueries);
  const retrievedAt = (opts.now?.() ?? new Date()).toISOString();
  const failures: SearchFailure[] = [];
  const collected: NormalizedResult[] = [];
  let counter = 0;

  for (const [queryIndex, query] of queries.entries()) {
    try {
      const raw = await withRetry(
        () =>
          withTimeout(
            (signal) => provider.search(query, { signal, limit: LIMITS.maxResultsPerQuery, queryIndex }),
            provider.timeoutMs ?? LIMITS.searchTimeoutMs,
            "Search",
          ),
        {
          retries: LIMITS.searchMaxRetries,
          baseDelayMs: opts.retryBaseDelayMs ?? 200,
          shouldRetry: (err) =>
            err instanceof ProviderError && ["timeout", "rate_limited", "provider_error"].includes(err.kind),
        },
      );
      const results = Array.isArray(raw) ? raw.slice(0, LIMITS.maxResultsPerQuery) : [];
      for (const item of results) {
        const normalized = normalizeResult(item, `${claim.id}-s${counter + 1}`, retrievedAt);
        if (!normalized) continue;
        counter++;
        collected.push(normalized);
      }
    } catch (err) {
      const code = errorCodeFor(err);
      failures.push({
        query,
        code,
        message: publicMessageFor(code),
        ...(err instanceof ProviderError && err.retryAfterMs !== undefined ? { retryAfterMs: err.retryAfterMs } : {}),
      });
      // A rate limit applies to every remaining query; stop instead of hammering the provider.
      if (code === "RATE_LIMITED") {
        for (const rest of queries.slice(queryIndex + 1)) {
          failures.push({ query: rest, code, message: "Skipped because the provider is rate limiting requests." });
        }
        break;
      }
    }
  }

  let kept = mergeExactDuplicates(collected)
    .sort((a, b) => USABLE_FIRST[a.source.retrievalStatus] - USABLE_FIRST[b.source.retrievalStatus])
    .slice(0, LIMITS.maxSourcesPerClaim);
  if (opts.fetchPage) kept = await fillMissingContent(kept, opts.fetchPage);
  kept = assignIndependenceGroups(kept.map((r) => withExcerpts(r, claim.text)));

  const researchStatus = failures.length === 0 ? "complete" : failures.length >= queries.length ? "failed" : "partial";
  return {
    claimId: claim.id,
    queries,
    sources: kept.map((k) => k.source),
    failures,
    researchStatus,
    mode: provider.isMock ? "mock" : provider.name,
    contentById: new Map(kept.filter((k) => k.content).map((k) => [k.source.id, k.content!])),
  };
}

/** Strips server-only fields before a result leaves the server. */
export function toSearchResponse(result: ResearchResult): SearchResponse {
  const { claimId, queries, sources, failures, researchStatus, mode } = result;
  return { claimId, queries, sources, failures, researchStatus, mode };
}
