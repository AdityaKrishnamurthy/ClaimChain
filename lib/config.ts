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
  maxExcerptsPerSource: 2,
  maxExcerptChars: 600,
  maxSourceTextChars: 20_000,
  maxSnippetChars: 500,
  searchTimeoutMs: 8_000,
  searchMaxRetries: 2,
  llmTimeoutMs: 20_000,
  llmMaxRetries: 1,
  fetchTimeoutMs: 8_000,
  fetchMaxBytes: 1_000_000,
  fetchMaxRedirects: 3,
} as const;

export type ProviderMode = "mock";

/**
 * Server-only: which providers are active. Only "mock" exists until a live
 * provider is approved (plan 009). Never import this into client components
 * for secrets — it only exposes the mode name.
 */
export function getProviderMode(): ProviderMode {
  return "mock";
}
