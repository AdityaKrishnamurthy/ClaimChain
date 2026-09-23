import { extractClaims } from "@/lib/claims/extract";
import type { ClaimRun } from "@/lib/client/run-state";
import { DEMO_ARTICLE } from "@/lib/demo/fixtures";
import { MockClaimAssessor, MockClaimExtractor } from "@/lib/providers/llm";
import { MockSearchProvider } from "@/lib/providers/search";
import { assessClaim } from "@/lib/research/assess-claim";
import { researchClaim, toSearchResponse } from "@/lib/research/run-search";

/** Runs the real server pipeline on the demo article for the four checkable claims. */
export async function demoRuns(): Promise<ClaimRun[]> {
  const claims = (await extractClaims(DEMO_ARTICLE, new MockClaimExtractor())).filter((c) => c.checkability === "checkable");
  return Promise.all(
    claims.map(async (claim) => {
      const search = toSearchResponse(await researchClaim(claim, new MockSearchProvider()));
      const { assessment, sources } = await assessClaim(claim, search.sources, search.failures, new MockClaimAssessor(), {
        extraLimitations: ["Demo mode: all evidence comes from synthetic fixtures about a fictional town, not real sources."],
      });
      return { claim, phase: "done" as const, search, sources, assessment };
    }),
  );
}
