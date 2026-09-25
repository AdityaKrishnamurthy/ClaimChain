/**
 * Live, network-dependent checks against Wikipedia and Groq. Not part of
 * `npm test`; run with `npm run test:live` (needs .env.local). Results can
 * change as Wikipedia articles change — a failure here is a prompt to review
 * the claim manually, not necessarily a code bug.
 */
import { describe, expect, it } from "vitest";
import { extractClaims } from "@/lib/claims/extract";
import { getClaimAssessor, getClaimExtractor, getPageFetcher, getQueryPlanner, getSearchProvider } from "@/lib/providers/registry";
import { assessClaim } from "@/lib/research/assess-claim";
import { researchClaim } from "@/lib/research/run-search";
import type { Claim } from "@/lib/schemas/claim";

const configured = process.env.CLAIMCHAIN_SEARCH_PROVIDER === "wikipedia" && process.env.CLAIMCHAIN_LLM_PROVIDER === "groq" && !!process.env.GROQ_API_KEY;

async function check(text: string) {
  const claim: Claim = { id: "c1", text, checkability: "checkable" };
  const research = await researchClaim(claim, getSearchProvider(), { fetchPage: getPageFetcher(), planQueries: getQueryPlanner() });
  const { assessment } = await assessClaim(claim, research.sources, research.failures, getClaimAssessor());
  return { research, assessment };
}

describe.skipIf(!configured)("live research (Wikipedia + Groq)", () => {
  it("resolves vague references into self-contained claims", async () => {
    const claims = await extractClaims("Apollo 11 landed on the Moon in 1969. The mission launched from Kennedy Space Center on July 16.", getClaimExtractor());
    expect(claims.some((c) => /Apollo 11/.test(c.text) && /July 16/.test(c.text))).toBe(true);
  });

  it.each([
    ["The Apollo 11 mission landed on the Moon on July 20, 1969.", "Supported"],
    ["Apollo 11 launched from Kennedy Space Center on July 18, 1969.", "Disputed"],
    ["The Taj Mahal was originally a Hindu temple called Tejo Mahalaya.", "Disputed"],
  ])("%s -> %s", async (text, expected) => {
    const { research, assessment } = await check(text);
    expect(research.failures).toEqual([]);
    expect(assessment.status).toBe(expected);
  });
});
