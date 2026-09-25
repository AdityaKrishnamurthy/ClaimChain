/**
 * Central limits for ClaimChain. Every user input, provider call, and model
 * input is bounded by one of these values (PRD §7).
 */
export const LIMITS = {
  minInputChars: 20,
  maxInputChars: 8_000,
  maxClaims: 12,
  maxClaimChars: 300,
  minQueriesPerClaim: 2,
  maxQueriesPerClaim: 4,
  maxResultsPerQuery: 5,
  maxSourcesPerClaim: 6,
  maxExcerptsPerSource: 3,
  maxExcerptChars: 600,
  // Long reference pages (e.g. Wikipedia) are scanned whole for excerpts; only excerpts reach the model.
  maxSourceTextChars: 150_000,
  maxSnippetChars: 500,
  searchTimeoutMs: 15_000,
  searchMaxRetries: 2,
  // Covers waiting out a short provider rate limit (see lib/providers/groq.ts).
  llmTimeoutMs: 45_000,
  llmMaxRetries: 1,
  fetchTimeoutMs: 8_000,
  /** Total budget for a paced provider call, including time spent waiting in its request queue. */
  providerQueueTimeoutMs: 90_000,
  fetchMaxBytes: 1_000_000,
  fetchMaxRedirects: 3,
} as const;

export type ProviderMode = "mock" | "live";
export type SearchProviderName = "mock" | "wikipedia";
export type LlmProviderName = "mock" | "groq";

export interface ProviderSettings {
  search: SearchProviderName;
  llm: LlmProviderName;
}

/**
 * Server-only: which providers are active, from CLAIMCHAIN_SEARCH_PROVIDER and
 * CLAIMCHAIN_LLM_PROVIDER. Unset or unknown values fall back to "mock" so tests
 * and fresh checkouts never touch the network. Only provider names are exposed
 * here; API keys are read inside the provider modules.
 */
export function getProviderSettings(demo = false): ProviderSettings {
  if (demo) return { search: "mock", llm: "mock" };
  const search = process.env.CLAIMCHAIN_SEARCH_PROVIDER === "wikipedia" ? "wikipedia" : "mock";
  const llm = process.env.CLAIMCHAIN_LLM_PROVIDER === "groq" ? "groq" : "mock";
  return { search, llm };
}

/** "mock" only when search uses the synthetic fixtures; otherwise sources are real. */
export function getProviderMode(demo = false): ProviderMode {
  return getProviderSettings(demo).search === "mock" ? "mock" : "live";
}
