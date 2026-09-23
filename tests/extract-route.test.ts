import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/claims/extract/route";
import { DEMO_ARTICLE } from "@/lib/demo/fixtures";

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/claims/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/claims/extract", () => {
  it("returns validated claims in mock mode", async () => {
    const res = await post({ text: DEMO_ARTICLE });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.mode).toBe("mock");
    expect(json.claims).toHaveLength(6);
  });

  it("rejects empty text with INVALID_INPUT (T01)", async () => {
    const res = await post({ text: "" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_INPUT");
  });

  it("rejects invalid JSON and missing text", async () => {
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ body: "x" })).status).toBe(400);
  });

  it("rejects oversized bodies (T02)", async () => {
    const res = await post({ text: "a".repeat(70_000) });
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/too large/);
  });
});
