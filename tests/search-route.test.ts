import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/research/search/route";

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/research/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

const claim = { id: "c1", text: "Riverton opened its new East Branch Library in March 2023.", checkability: "checkable" };

describe("POST /api/research/search", () => {
  it("returns normalized sources without server-only content", async () => {
    const res = await post({ claim });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.sources.length).toBeGreaterThan(0);
    expect(json).not.toHaveProperty("contentById");
    expect(json.mode).toBe("mock");
  });

  it("reports simulated rate limits as a failed retrieval, not a verdict", async () => {
    const json = await (await post({ claim, simulate: "rate_limit" })).json();
    expect(json.researchStatus).toBe("failed");
    expect(json.failures[0].code).toBe("RATE_LIMITED");
  });

  it("rejects an invalid claim", async () => {
    expect((await post({ claim: { id: "c1", text: "" } })).status).toBe(400);
    expect((await post({ claim, simulate: "explode" })).status).toBe(400);
  });
});
