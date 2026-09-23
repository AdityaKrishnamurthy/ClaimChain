import { describe, expect, it } from "vitest";
import { ClaimSchema, ExtractionOutputSchema, InputTextSchema } from "@/lib/schemas/claim";
import { EvidenceExcerptSchema, SourceSchema } from "@/lib/schemas/source";
import { AssessmentSchema, AssessorOutputSchema, STATUSES, StatusSchema } from "@/lib/schemas/assessment";
import { DEMO_ARTICLE, MOCK_DOCUMENTS, MOCK_STANCE_HINTS } from "@/lib/demo/fixtures";
import { LIMITS } from "@/lib/config";

describe("status enum", () => {
  it("contains exactly the four DESIGN.md statuses", () => {
    expect([...STATUSES]).toEqual(["Supported", "Disputed", "Mixed", "Unverified"]);
  });

  it.each(["True", "False", "supported", "Proven", ""])("rejects %j", (value) => {
    expect(StatusSchema.safeParse(value).success).toBe(false);
  });
});

describe("ClaimSchema", () => {
  it("accepts a valid claim", () => {
    const claim = { id: "c1", text: "The bridge opened in 2020.", checkability: "checkable" };
    expect(ClaimSchema.parse(claim)).toEqual(claim);
  });

  it("rejects unknown checkability and over-long text", () => {
    expect(ClaimSchema.safeParse({ id: "c1", text: "x", checkability: "fact" }).success).toBe(false);
    expect(
      ClaimSchema.safeParse({ id: "c1", text: "x".repeat(LIMITS.maxClaimChars + 1), checkability: "checkable" })
        .success,
    ).toBe(false);
  });

  it("caps extractor output at the claim limit", () => {
    const claims = Array.from({ length: LIMITS.maxClaims + 1 }, (_, i) => ({
      text: `Claim ${i}`,
      checkability: "checkable",
    }));
    expect(ExtractionOutputSchema.safeParse({ claims }).success).toBe(false);
  });
});

describe("InputTextSchema", () => {
  it("rejects empty and whitespace-only input (T01)", () => {
    expect(InputTextSchema.safeParse("").success).toBe(false);
    expect(InputTextSchema.safeParse("     ").success).toBe(false);
  });

  it("rejects oversize input (T02)", () => {
    expect(InputTextSchema.safeParse("a".repeat(LIMITS.maxInputChars + 1)).success).toBe(false);
  });

  it("accepts the demo article", () => {
    expect(InputTextSchema.safeParse(DEMO_ARTICLE).success).toBe(true);
  });
});

describe("Source and evidence schemas", () => {
  const source = {
    id: "s1",
    url: "https://news.riverton-demo.example/a",
    title: "A",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    excerpts: [{ id: "s1#e1", text: "Quote.", origin: "page", supports: "unclear", rationale: "" }],
    retrievalStatus: "success",
  };

  it("accepts a source without a publication date (T15)", () => {
    expect(SourceSchema.parse(source).publishedAt).toBeUndefined();
  });

  it("rejects an unknown retrieval status and non-URL", () => {
    expect(SourceSchema.safeParse({ ...source, retrievalStatus: "ok" }).success).toBe(false);
    expect(SourceSchema.safeParse({ ...source, url: "not a url" }).success).toBe(false);
  });

  it("rejects an unknown stance", () => {
    expect(EvidenceExcerptSchema.safeParse({ id: "e", text: "t", origin: "page", supports: "proves", rationale: "" }).success).toBe(
      false,
    );
  });
});

describe("Assessment schemas", () => {
  it("rejects a numeric confidence in place of qualitative sufficiency", () => {
    const base = {
      status: "Supported",
      summary: "s",
      evidence: [],
      limitations: [],
      needsMoreResearch: false,
    };
    expect(AssessorOutputSchema.safeParse({ ...base, evidenceSufficiency: 0.92 }).success).toBe(false);
    expect(AssessorOutputSchema.safeParse({ ...base, evidenceSufficiency: "strong" }).success).toBe(true);
  });

  it("requires the full DESIGN.md assessment shape", () => {
    expect(AssessmentSchema.safeParse({ claimId: "c1", status: "Mixed", summary: "s" }).success).toBe(false);
  });
});

describe("demo fixtures", () => {
  it("are all on the reserved .example TLD and labelled synthetic", () => {
    for (const doc of MOCK_DOCUMENTS) {
      expect(new URL(doc.url).hostname.endsWith(".example")).toBe(true);
      expect(doc.publisher).toMatch(/\(synthetic\)/);
    }
  });

  it("stance hints quote fixture content verbatim", () => {
    const allContent = MOCK_DOCUMENTS.map((d) => d.content).join("\n");
    for (const hint of MOCK_STANCE_HINTS) {
      expect(allContent).toContain(hint.sentence);
    }
  });
});
