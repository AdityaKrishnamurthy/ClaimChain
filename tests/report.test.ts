import { describe, expect, it } from "vitest";
import type { ClaimRun } from "@/lib/client/run-state";
import { buildMarkdownReport, escapeMd, mdLink } from "@/lib/report/markdown";
import { demoRuns } from "./helpers";

const opts = { mode: "mock", generatedAt: new Date("2026-10-29T12:00:00Z") };

describe("buildMarkdownReport (T19)", () => {
  it("includes every claim, status, sufficiency, excerpt, link, and caveat", async () => {
    const runs = await demoRuns();
    const md = buildMarkdownReport(runs, opts);

    expect(md).toMatch(/^# ClaimChain report/);
    expect(md).toMatch(/Unverified does not mean false/);
    expect(md).toMatch(/SYNTHETIC FIXTURE/);
    for (const status of ["Supported", "Disputed", "Mixed", "Unverified"]) expect(md).toContain(`**Status:** ${status}`);

    for (const run of runs) {
      expect(md).toContain(escapeMd(run.claim.text));
      for (const l of run.assessment!.limitations) expect(md).toContain(escapeMd(l));
      for (const s of run.sources!) expect(md).toContain(`](${s.url})`);
      for (const e of run.sources!.flatMap((s) => s.excerpts)) expect(md).toContain(escapeMd(e.text));
    }
    expect(md).toContain("date unavailable"); // T15: bridge blog has no date
    expect(md).toContain("_No usable source was found for this claim._");
    expect(md).toContain("inaccessible");
  });

  it("labels failed claims as not assessed, never as a verdict (T09)", () => {
    const failed: ClaimRun = {
      claim: { id: "c1", text: "A claim.", checkability: "checkable" },
      phase: "failed",
      error: { code: "RATE_LIMITED", message: "The provider is rate limiting requests.", stage: "search" },
    };
    const md = buildMarkdownReport([failed], opts);
    expect(md).toContain("**Status:** Not assessed");
    expect(md).toContain("not a finding about the claim");
    expect(md).not.toMatch(/\*\*Status:\*\* (Supported|Disputed|Mixed|Unverified)/);
  });

  it("omits the demo banner outside mock mode", async () => {
    expect(buildMarkdownReport([], { ...opts, mode: "live" })).not.toMatch(/Demo mode/);
  });
});

describe("markdown safety", () => {
  it("escapes untrusted text so it cannot inject links, HTML, or table cells", () => {
    const evil = 'Click [here](javascript:alert(1)) <img src=x onerror=alert(1)> | col';
    const out = escapeMd(evil);
    expect(out).not.toMatch(/(?<!\\)\[here\]/);
    expect(out).not.toMatch(/(?<!\\)</);
    expect(out).not.toMatch(/(?<!\\)\|/);
  });

  it("only links http(s) URLs", () => {
    expect(mdLink("x", "javascript:alert(1)")).toBe("x");
    expect(mdLink("x", "not a url")).toBe("x");
    expect(mdLink("A (b)", "https://a.example/p(1)")).toBe("[A \\(b\\)](https://a.example/p%281%29)");
  });
});

describe("last-edited dates in reports", () => {
  it("labels a revision date as 'last edited', not as a publication date", async () => {
    const { buildMarkdownReport } = await import("@/lib/report/markdown");
    const run = {
      claim: { id: "c1", text: "A claim.", checkability: "checkable" as const },
      phase: "done" as const,
      sources: [
        { id: "s1", url: "https://en.wikipedia.org/wiki/Taj_Mahal", title: "Taj Mahal", publisher: "Wikipedia", updatedAt: "2026-10-21", retrievedAt: "2026-11-01T00:00:00.000Z", excerpts: [], retrievalStatus: "success" as const },
      ],
    };
    const md = buildMarkdownReport([run as never], { mode: "live", generatedAt: new Date("2026-11-01T00:00:00Z") });
    expect(md).toContain("last edited 2026-10-21");
  });
});

describe("references links", () => {
  it("points Wikipedia sources at their References section and nothing else", async () => {
    const { referencesUrl } = await import("@/lib/research/references");
    expect(referencesUrl({ url: "https://en.wikipedia.org/wiki/Taj_Mahal" })).toBe("https://en.wikipedia.org/wiki/Taj_Mahal#References");
    expect(referencesUrl({ url: "https://news.example/story" })).toBeUndefined();
    expect(referencesUrl({ url: "https://en.wikipedia.org.evil.example/wiki/X" })).toBeUndefined();
    expect(referencesUrl({ url: "https://riverton.example/wiki/X", isDemoFixture: true })).toBeUndefined();
  });

  it("adds a cited-sources link to Wikipedia source lines in the report", async () => {
    const { buildMarkdownReport } = await import("@/lib/report/markdown");
    const run = {
      claim: { id: "c1", text: "A claim.", checkability: "checkable" as const },
      phase: "done" as const,
      sources: [{ id: "s1", url: "https://en.wikipedia.org/wiki/Taj_Mahal", title: "Taj Mahal", retrievedAt: "2026-11-01T00:00:00.000Z", excerpts: [], retrievalStatus: "success" as const }],
    };
    const md = buildMarkdownReport([run as never], { mode: "live", generatedAt: new Date("2026-11-01T00:00:00Z") });
    expect(md).toContain("[cited sources](https://en.wikipedia.org/wiki/Taj_Mahal#References)");
  });
});
