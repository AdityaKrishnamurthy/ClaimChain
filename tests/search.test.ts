import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "@/lib/config";
import { ProviderError } from "@/lib/providers/errors";
import { MockSearchProvider, type SearchProvider } from "@/lib/providers/search";
import { normalizeDate, normalizeResult } from "@/lib/research/normalize";
import { generateQueries } from "@/lib/research/queries";
import { researchClaim } from "@/lib/research/run-search";
import { toPlainText } from "@/lib/research/sanitize";
import type { Claim } from "@/lib/schemas/claim";

const claim = (text: string, id = "c1"): Claim => ({ id, text, checkability: "checkable" });
const LIBRARY = claim("Riverton opened its new East Branch Library in March 2023.");
const SOLAR = claim("Mayor Dana Okafor was the first mayor in the state to install solar panels on a city hall.", "c4");

const fake = (impl: SearchProvider["search"]): SearchProvider & { calls: number } => {
  const p = {
    name: "fake",
    isMock: false,
    calls: 0,
    search: (...args: Parameters<SearchProvider["search"]>) => {
      p.calls++;
      return impl(...args);
    },
  };
  return p;
};

describe("generateQueries", () => {
  it("produces 2–4 unique focused queries", () => {
    for (const text of [LIBRARY.text, SOLAR.text, "Prices rose.", "The Halvorsen Bridge renovation was completed under budget."]) {
      const q = generateQueries(text);
      expect(q.length).toBeGreaterThanOrEqual(LIMITS.minQueriesPerClaim);
      expect(q.length).toBeLessThanOrEqual(LIMITS.maxQueriesPerClaim);
      expect(new Set(q).size).toBe(q.length);
    }
  });

  it("uses the edited claim text (T18)", () => {
    expect(generateQueries("The Halvorsen Bridge reopened in 2023.")[0]).toBe("The Halvorsen Bridge reopened in 2023");
  });
});

describe("MockSearchProvider", () => {
  it("never returns more than the requested limit", async () => {
    const results = await new MockSearchProvider().search("east branch library opened march 2023", {
      signal: new AbortController().signal,
      limit: 2,
      queryIndex: 0,
    });
    expect(results).toHaveLength(2);
  });

  it("returns nothing for a claim with no fixtures (T08 setup)", async () => {
    const res = await researchClaim(SOLAR, new MockSearchProvider());
    expect(res.sources).toEqual([]);
    expect(res.researchStatus).toBe("complete");
  });

  it("returns fixture sources labelled as demo data", async () => {
    const res = await researchClaim(LIBRARY, new MockSearchProvider());
    expect(res.sources.length).toBeGreaterThan(0);
    expect(res.sources.length).toBeLessThanOrEqual(LIMITS.maxSourcesPerClaim);
    expect(res.sources.every((s) => s.isDemoFixture)).toBe(true);
    expect(new Set(res.sources.map((s) => s.url)).size).toBe(res.sources.length);
  });
});

describe("researchClaim failure handling", () => {
  it("reports a rate limit as a failed retrieval, skips remaining queries, and does not retry past the hint (T21)", async () => {
    const res = await researchClaim(LIBRARY, new MockSearchProvider("rate_limit"));
    expect(res.researchStatus).toBe("failed");
    expect(res.failures.every((f) => f.code === "RATE_LIMITED")).toBe(true);
    expect(res.failures[0].retryAfterMs).toBe(30_000);
    expect(res.sources).toEqual([]);
  });

  it("reports timeouts as retrieval errors, not verdicts (T09)", async () => {
    const res = await researchClaim(LIBRARY, new MockSearchProvider("timeout"), { retryBaseDelayMs: 0 });
    expect(res.researchStatus).toBe("failed");
    expect(res.failures[0].code).toBe("PROVIDER_TIMEOUT");
    expect(JSON.stringify(res)).not.toMatch(/Disputed|Unverified|Supported/);
  });

  it("keeps partial results when one query fails (T17)", async () => {
    const res = await researchClaim(LIBRARY, new MockSearchProvider("partial"), { retryBaseDelayMs: 0 });
    expect(res.researchStatus).toBe("partial");
    expect(res.failures).toHaveLength(1);
    expect(res.sources.length).toBeGreaterThan(0);
  });

  it("bounds retries per query", async () => {
    const provider = fake(async () => {
      throw new ProviderError("provider_error", "boom");
    });
    const res = await researchClaim(LIBRARY, provider, { retryBaseDelayMs: 0 });
    expect(provider.calls).toBe(res.queries.length * (1 + LIMITS.searchMaxRetries));
    expect(res.researchStatus).toBe("failed");
  });

  it("times out a hung provider", async () => {
    vi.useFakeTimers();
    const provider = fake(() => new Promise(() => undefined));
    const promise = researchClaim(LIBRARY, provider, { retryBaseDelayMs: 0 });
    await vi.runAllTimersAsync();
    const res = await promise;
    vi.useRealTimers();
    expect(res.failures.every((f) => f.code === "PROVIDER_TIMEOUT")).toBe(true);
  });

  it("caps results per query and ignores non-array output", async () => {
    const many = (q: number) =>
      Array.from({ length: 50 }, (_, i) => ({ url: `https://site${i}.example/q${q}`, title: `T${i}`, snippet: "s" }));
    const res = await researchClaim(LIBRARY, fake(async (_query, { queryIndex }) => many(queryIndex)));
    expect(res.sources.length).toBe(LIMITS.maxSourcesPerClaim);
    expect(res.sources.filter((s) => s.url.endsWith("/q0")).length).toBe(LIMITS.maxResultsPerQuery);
    const odd = await researchClaim(LIBRARY, fake(async () => "garbage" as never));
    expect(odd.sources).toEqual([]);
  });
});

describe("normalizeResult", () => {
  const at = "2026-01-01T00:00:00.000Z";

  it("drops non-http URLs and malformed results", () => {
    expect(normalizeResult({ url: "javascript:alert(1)", title: "x" }, "s1", at)).toBeUndefined();
    expect(normalizeResult({ url: "ftp://files.example/a", title: "x" }, "s1", at)).toBeUndefined();
    expect(normalizeResult({ url: "https://user:pw@site.example/", title: "x" }, "s1", at)).toBeUndefined();
    expect(normalizeResult({ title: "no url" }, "s1", at)).toBeUndefined();
  });

  it("never invents a date, title, or publisher (T15)", () => {
    const n = normalizeResult({ url: "https://news.example/a", snippet: "Hello" }, "s1", at)!;
    expect(n.source.publishedAt).toBeUndefined();
    expect(n.source.publisher).toBeUndefined();
    expect(n.source.title).toBe("Untitled page (news.example)");
    expect(n.source.retrievalStatus).toBe("snippet_only");
  });

  it("strips markup from titles and snippets (T16)", () => {
    const n = normalizeResult(
      { url: "https://news.example/a", title: "<b>Big</b> <script>alert(1)</script>news", snippet: "<img src=x onerror=alert(1)>Fine &amp; dandy" },
      "s1",
      at,
    )!;
    expect(n.source.title).toBe("Big news");
    expect(n.source.snippet).toBe("Fine & dandy");
  });

  it("marks blocked pages and keeps their failure visible", () => {
    const n = normalizeResult({ url: "https://news.example/a", title: "t", contentStatus: "blocked" }, "s1", at)!;
    expect(n.source.retrievalStatus).toBe("blocked");
    expect(n.source.retrievalNote).toMatch(/could not be accessed/);
  });
});

describe("normalizeDate", () => {
  it.each([
    ["2023-03-04", "2023-03-04"],
    ["March 4, 2023", "2023-03-04"],
    ["yesterday", undefined],
    ["", undefined],
    ["3000-01-01", undefined],
  ])("%j -> %j", (input, expected) => {
    expect(normalizeDate(input)).toBe(expected);
  });
});

describe("toPlainText", () => {
  it("removes scripts, comments, and tags and caps length", () => {
    expect(toPlainText("<p>Hi<!-- x --></p><style>p{}</style><script>evil()</script> there", 100)).toBe("Hi there");
    expect(toPlainText("a".repeat(50), 10)).toHaveLength(10);
  });
});

describe("model-planned queries", () => {
  const claim = "The Taj Mahal was originally a Hindu temple called Tejo Mahalaya.";

  it("puts planned queries first, dedupes, and caps the total", async () => {
    const { buildQueries } = await import("@/lib/research/run-search");
    const qs = await buildQueries(claim, async () => ["Tejo Mahalaya theory", "P. N. Oak Taj Mahal", "tejo mahalaya THEORY", "Taj Mahal history"]);
    expect(qs.slice(0, 2)).toEqual(["Tejo Mahalaya theory", "P. N. Oak Taj Mahal"]);
    expect(qs.filter((q) => q.toLowerCase() === "tejo mahalaya theory")).toHaveLength(1);
    expect(qs.length).toBeLessThanOrEqual(4);
  });

  it("falls back to deterministic queries when planning fails or returns junk", async () => {
    const { buildQueries } = await import("@/lib/research/run-search");
    const { generateQueries } = await import("@/lib/research/queries");
    expect(await buildQueries(claim, async () => { throw new Error("boom"); })).toEqual(generateQueries(claim));
    expect(await buildQueries(claim, async () => ["", "x".repeat(500)])).toEqual(generateQueries(claim));
    expect(await buildQueries(claim)).toEqual(generateQueries(claim));
  });
});
