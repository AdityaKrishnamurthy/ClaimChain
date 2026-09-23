import { LIMITS } from "@/lib/config";
import { errorCodeFor, ProviderError, publicMessageFor } from "@/lib/providers/errors";
import type { SearchProvider } from "@/lib/providers/search";
import { generateQueries } from "@/lib/research/queries";
import { normalizeResult, type NormalizedResult } from "@/lib/research/normalize";
import type { Claim } from "@/lib/schemas/claim";
import type { SearchFailure, SearchResponse } from "@/lib/schemas/api";
import { withRetry, withTimeout } from "@/lib/util/async";

export interface ResearchOptions {
  now?: () => Date;
  retryBaseDelayMs?: number;
}

export interface ResearchResult extends SearchResponse {
  /** Server-side only: plain-text content per source id, for excerpting. */
  contentById: Map<string, string>;
}

/**
 * Runs bounded searches for one claim. Provider failures are recorded per
 * query and reported as retrieval status — never converted into a verdict.
 */
export async function researchClaim(
  claim: Claim,
  provider: SearchProvider,
  opts: ResearchOptions = {},
): Promise<ResearchResult> {
  const queries = generateQueries(claim.text);
  const retrievedAt = (opts.now?.() ?? new Date()).toISOString();
  const failures: SearchFailure[] = [];
  const byUrl = new Map<string, NormalizedResult>();
  let counter = 0;

  for (const [queryIndex, query] of queries.entries()) {
    try {
      const raw = await withRetry(
        () =>
          withTimeout(
            (signal) => provider.search(query, { signal, limit: LIMITS.maxResultsPerQuery, queryIndex }),
            LIMITS.searchTimeoutMs,
            "Search",
          ),
        {
          retries: LIMITS.searchMaxRetries,
          baseDelayMs: opts.retryBaseDelayMs ?? 200,
          shouldRetry: (err) => err instanceof ProviderError && ["timeout", "rate_limited", "provider_error"].includes(err.kind),
        },
      );
      const results = Array.isArray(raw) ? raw.slice(0, LIMITS.maxResultsPerQuery) : [];
      for (const item of results) {
        const normalized = normalizeResult(item, `${claim.id}-s${counter + 1}`, retrievedAt);
        if (!normalized || byUrl.has(normalized.source.url)) continue;
        counter++;
        byUrl.set(normalized.source.url, normalized);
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

  const kept = [...byUrl.values()].slice(0, LIMITS.maxSourcesPerClaim);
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
