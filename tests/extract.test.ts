import { describe, expect, it, vi } from "vitest";
import { extractClaims, InputValidationError, parseExtractionOutput } from "@/lib/claims/extract";
import { ProviderError } from "@/lib/providers/errors";
import { classifySentence, type ClaimExtractorModel, MockClaimExtractor, splitSentences } from "@/lib/providers/llm";
import { DEMO_ARTICLE } from "@/lib/demo/fixtures";
import { LIMITS } from "@/lib/config";

const fakeModel = (impl: () => Promise<unknown>): ClaimExtractorModel & { calls: number } => {
  const model = {
    name: "fake",
    calls: 0,
    async extract() {
      model.calls++;
      return impl();
    },
  };
  return model;
};

describe("splitSentences", () => {
  it("does not split on decimals or common abbreviations", () => {
    expect(splitSentences("Costs were $14.2 million. Dr. Lee agreed. Done.")).toEqual([
      "Costs were $14.2 million.",
      "Dr. Lee agreed.",
      "Done.",
    ]);
  });
});

describe("classifySentence", () => {
  it("marks opinions, predictions, and vague sentences as not readily checkable (T04)", () => {
    expect(classifySentence("Riverton is easily the most charming town in the valley.").checkability).toBe("opinion");
    expect(classifySentence("The planned light-rail line will double downtown foot traffic by 2030.").checkability).toBe(
      "prediction",
    );
    expect(classifySentence("It was a big deal for everyone.").checkability).toBe("ambiguous");
    expect(classifySentence("The Halvorsen Bridge renovation was completed under budget.").checkability).toBe(
      "checkable",
    );
  });
});

describe("MockClaimExtractor on the demo article", () => {
  it("extracts four checkable claims plus an opinion and a prediction", async () => {
    const claims = await extractClaims(DEMO_ARTICLE, new MockClaimExtractor());
    expect(claims.map((c) => c.checkability)).toEqual([
      "checkable",
      "checkable",
      "checkable",
      "checkable",
      "opinion",
      "prediction",
    ]);
    expect(claims.map((c) => c.id)).toEqual(["c1", "c2", "c3", "c4", "c5", "c6"]);
    expect(claims[0].text).toBe("Riverton opened its new East Branch Library in March 2023.");
  });
});

describe("extractClaims input validation", () => {
  it("rejects empty input without calling the provider (T01)", async () => {
    const model = fakeModel(async () => ({ claims: [] }));
    await expect(extractClaims("   ", model)).rejects.toBeInstanceOf(InputValidationError);
    expect(model.calls).toBe(0);
  });

  it("rejects oversized input without calling the provider (T02)", async () => {
    const model = fakeModel(async () => ({ claims: [] }));
    await expect(extractClaims("a".repeat(LIMITS.maxInputChars + 1), model)).rejects.toThrow(/limited/);
    expect(model.calls).toBe(0);
  });

  it("rejects non-string input", async () => {
    await expect(extractClaims(42, new MockClaimExtractor())).rejects.toBeInstanceOf(InputValidationError);
  });
});

describe("malformed model output (T03)", () => {
  it("parses fenced JSON", () => {
    const claims = parseExtractionOutput('```json\n{"claims":[{"text":"A fact.","checkability":"checkable"}]}\n```');
    expect(claims).toHaveLength(1);
  });

  it.each([
    ["non-JSON prose", "Sure! Here are the claims: ..."],
    ["wrong shape", { items: [] }],
    ["bad enum", { claims: [{ text: "x", checkability: "true" }] }],
    ["truncated JSON", '{"claims":[{"text":"A'],
  ])("rejects %s as malformed", (_label, raw) => {
    expect(() => parseExtractionOutput(raw)).toThrow(ProviderError);
  });

  it("retries once on malformed output, then succeeds", async () => {
    let n = 0;
    const model = fakeModel(async () =>
      n++ === 0 ? "not json" : { claims: [{ text: "The bridge opened in 2020.", checkability: "checkable" }] },
    );
    const claims = await extractClaims(DEMO_ARTICLE, model);
    expect(model.calls).toBe(2);
    expect(claims[0].text).toBe("The bridge opened in 2020.");
  });

  it("gives up after the bounded retry and surfaces a malformed error", async () => {
    const model = fakeModel(async () => "still not json");
    await expect(extractClaims(DEMO_ARTICLE, model)).rejects.toMatchObject({ kind: "malformed" });
    expect(model.calls).toBe(1 + LIMITS.llmMaxRetries);
  });

  it("does not retry non-retriable provider errors", async () => {
    const model = fakeModel(async () => {
      throw new ProviderError("config", "no key");
    });
    await expect(extractClaims(DEMO_ARTICLE, model)).rejects.toMatchObject({ kind: "config" });
    expect(model.calls).toBe(1);
  });

  it("deduplicates repeated claims", () => {
    const claims = parseExtractionOutput({
      claims: [
        { text: "Same claim.", checkability: "checkable" },
        { text: "same claim.", checkability: "checkable" },
      ],
    });
    expect(claims).toHaveLength(1);
  });
});

describe("timeouts", () => {
  it("turns a hung provider into a timeout error", async () => {
    vi.useFakeTimers();
    const model = fakeModel(() => new Promise(() => undefined));
    const promise = extractClaims(DEMO_ARTICLE, model);
    const assertion = expect(promise).rejects.toMatchObject({ kind: "timeout" });
    await vi.runAllTimersAsync();
    await assertion;
    vi.useRealTimers();
  });
});
