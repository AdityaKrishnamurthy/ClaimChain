import { z } from "zod";
import type { Simulation } from "@/lib/providers/search";
import {
  ApiErrorSchema,
  AssessResponseSchema,
  type ErrorCode,
  ExtractResponseSchema,
  type SearchResponse,
  SearchResponseSchema,
} from "@/lib/schemas/api";
import type { Claim } from "@/lib/schemas/claim";

export class ClientApiError extends Error {
  readonly code: ErrorCode | "NETWORK";
  readonly retryAfterMs?: number;
  constructor(code: ErrorCode | "NETWORK", message: string, retryAfterMs?: number) {
    super(message);
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

/** POSTs JSON and validates the response; server errors become ClientApiError. */
export async function postJson<T>(url: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ClientApiError("NETWORK", "Could not reach the ClaimChain server. Check your connection and retry.");
  }
  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const parsed = ApiErrorSchema.safeParse(json);
    if (parsed.success) {
      const { code, message, retryAfterMs } = parsed.data.error;
      throw new ClientApiError(code, message, retryAfterMs);
    }
    throw new ClientApiError("INTERNAL", `Server responded with HTTP ${res.status}.`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ClientApiError("INTERNAL", "Server response failed validation.");
  return parsed.data;
}

export const extractClaimsRequest = (text: string, demo = false) =>
  postJson("/api/claims/extract", { text, demo }, ExtractResponseSchema);

export const searchClaimRequest = (claim: Claim, simulate: Simulation = "none", demo = false) =>
  postJson("/api/research/search", { claim, simulate, demo }, SearchResponseSchema);

export const assessClaimRequest = (claim: Claim, search: SearchResponse, demo = false) =>
  postJson(
    "/api/claims/assess",
    { claim, demo, sources: search.sources, failures: search.failures, queriesRun: search.queries.length },
    AssessResponseSchema,
  );
