import { getProviderSettings } from "@/lib/config";
import { GroqClaimAssessor, GroqClaimExtractor, groqModel, planQueriesWithGroq } from "@/lib/providers/groq";
import { type ClaimAssessorModel, type ClaimExtractorModel, MockClaimAssessor, MockClaimExtractor } from "@/lib/providers/llm";
import { MockSearchProvider, type SearchProvider, type Simulation } from "@/lib/providers/search";
import { createWikipediaPageFetcher, WikipediaSearchProvider } from "@/lib/providers/wikipedia";
import type { PageFetcher } from "@/lib/research/run-search";

/** Server-only factories: pick the configured provider for each role. */

export function getClaimExtractor(demo = false): ClaimExtractorModel {
  return getProviderSettings(demo).llm === "groq" ? new GroqClaimExtractor() : new MockClaimExtractor();
}

export function getClaimAssessor(demo = false): ClaimAssessorModel {
  return getProviderSettings(demo).llm === "groq" ? new GroqClaimAssessor() : new MockClaimAssessor();
}

/** Failure simulation applies only to the synthetic demo provider. */
export function getSearchProvider(simulate: Simulation = "none", demo = false): SearchProvider {
  return getProviderSettings(demo).search === "wikipedia" ? new WikipediaSearchProvider() : new MockSearchProvider(simulate);
}

export function getPageFetcher(demo = false): PageFetcher | undefined {
  return getProviderSettings(demo).search === "wikipedia" ? createWikipediaPageFetcher() : undefined;
}

/** Model-written search queries when a live model is configured; otherwise none (deterministic only). */
export function getQueryPlanner(demo = false): ((claimText: string) => Promise<string[]>) | undefined {
  return getProviderSettings(demo).llm === "groq" ? (claimText) => planQueriesWithGroq(claimText) : undefined;
}

/** Caveats that apply to every assessment made with the configured providers. */
export function providerLimitations(demo = false): string[] {
  const { search, llm } = getProviderSettings(demo);
  const out: string[] = [];
  if (search === "mock") out.push("Demo mode: all evidence comes from synthetic fixtures about a fictional town, not real sources.");
  if (search === "wikipedia") {
    out.push(
      "Sources are limited to English Wikipedia articles found by keyword search. Coverage is not exhaustive, articles can change, and they are not fully independent of one another — check the cited references for anything important.",
    );
  }
  if (search === "wikipedia" && !process.env.WIKIMEDIA_CONTACT?.trim()) {
    out.push(
      "This server has not set WIKIMEDIA_CONTACT, so Wikipedia limits it to about 10 requests a minute; claims researched together may fail with a rate limit. Retrying after a minute works.",
    );
  }
  if (llm === "groq") {
    out.push(`Stances were proposed by an AI model (${groqModel()} via Groq) and checked by ClaimChain's rules. Read the excerpts before relying on the status.`);
  }
  return out;
}
