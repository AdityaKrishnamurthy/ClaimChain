import { MOCK_DOCUMENTS, type MockDocument } from "@/lib/demo/fixtures";
import { ProviderError } from "@/lib/providers/errors";
import { tokenize } from "@/lib/research/queries";
import type { RawSearchResult } from "@/lib/schemas/source";

/**
 * Vendor-neutral search adapter. Implementations return raw, untrusted
 * results; `lib/research/normalize.ts` turns them into Sources. Throw
 * ProviderError for timeouts, rate limits, and provider failures.
 */
export interface SearchProvider {
  readonly name: string;
  readonly isMock: boolean;
  /**
   * Overall time budget per search. Providers that queue requests set a larger
   * budget and time each HTTP request themselves, so waiting in line is not a timeout.
   */
  readonly timeoutMs?: number;
  search(query: string, opts: { signal: AbortSignal; limit: number; queryIndex: number }): Promise<RawSearchResult[]>;
}

/** Demo-only fault injection so failure states can be shown without a live provider. */
export const SIMULATIONS = ["none", "rate_limit", "timeout", "partial"] as const;
export type Simulation = (typeof SIMULATIONS)[number];

const MIN_TERM_MATCHES = 2;

/** Offline provider backed by synthetic fixtures. Never touches the network. */
export class MockSearchProvider implements SearchProvider {
  readonly name = "mock-fixtures";
  readonly isMock = true;

  constructor(
    private readonly simulate: Simulation = "none",
    private readonly documents: MockDocument[] = MOCK_DOCUMENTS,
  ) {}

  async search(query: string, opts: { signal: AbortSignal; limit: number; queryIndex: number }): Promise<RawSearchResult[]> {
    if (opts.signal.aborted) throw new ProviderError("timeout", "Search aborted");
    if (this.simulate === "rate_limit") {
      throw new ProviderError("rate_limited", "Simulated rate limit", 30_000);
    }
    if (this.simulate === "timeout") throw new ProviderError("timeout", "Simulated search timeout");
    if (this.simulate === "partial" && opts.queryIndex === 0) {
      throw new ProviderError("provider_error", "Simulated failure for one query");
    }

    const terms = new Set(tokenize(query));
    return this.documents
      .map((doc) => ({ doc, score: doc.topicTerms.filter((t) => terms.has(t)).length }))
      .filter(({ score }) => score >= MIN_TERM_MATCHES)
      .sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id))
      .slice(0, opts.limit)
      .map(({ doc }) => toRawResult(doc));
  }
}

function toRawResult(doc: MockDocument): RawSearchResult {
  const base = {
    url: doc.url,
    title: doc.title,
    publisher: doc.publisher,
    publishedAt: doc.publishedAt,
    isDemoFixture: true,
  };
  if (doc.access === "blocked") return { ...base, contentStatus: "blocked" };
  const snippet = doc.content.slice(0, 220);
  if (doc.access === "snippet_only") return { ...base, snippet };
  return { ...base, snippet, content: doc.content, contentStatus: "fetched" };
}
