import { errorCodeFor, ProviderError, publicMessageFor } from "@/lib/providers/errors";
import { apiLimiter, clientKey } from "@/lib/server/rate-limit";
import type { ApiError, ErrorCode } from "@/lib/schemas/api";

const STATUS_FOR: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  EXTRACTION_MALFORMED: 502,
  ASSESSMENT_MALFORMED: 502,
  PROVIDER_TIMEOUT: 504,
  RATE_LIMITED: 429,
  BUDGET_EXHAUSTED: 429,
  PROVIDER_ERROR: 502,
  MISSING_CONFIG: 503,
  INTERNAL: 500,
};

export function jsonError(code: ErrorCode, message = publicMessageFor(code), retryAfterMs?: number): Response {
  const body: ApiError = { error: { code, message, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) } };
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (retryAfterMs !== undefined) headers["Retry-After"] = String(Math.ceil(retryAfterMs / 1000));
  return Response.json(body, { status: STATUS_FOR[code], headers });
}

export function jsonOk(body: unknown): Response {
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

/** Maps a provider/internal error to a safe response. Logs only the error kind, never payloads. */
export function errorResponse(err: unknown, malformedCode?: ErrorCode): Response {
  const code = errorCodeFor(err, malformedCode);
  if (code === "INTERNAL") console.error("[claimchain] internal error:", err instanceof Error ? err.name : typeof err);
  return jsonError(code, undefined, err instanceof ProviderError ? err.retryAfterMs : undefined);
}

export class BodyTooLargeError extends Error {}

/**
 * Reads a JSON body with a hard size cap, streaming so a chunked request
 * without Content-Length can't make us buffer more than `maxBytes`.
 * Returns undefined for invalid JSON.
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new BodyTooLargeError();
  let text = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Returns a 429 response when the caller exceeds the API rate limit. */
export function rateLimitResponse(request: Request): Response | undefined {
  const result = apiLimiter.check(clientKey(request));
  if (result.ok) return undefined;
  return jsonError("RATE_LIMITED", "Too many requests to ClaimChain. Wait a moment, then retry; completed results are kept.", result.retryAfterMs);
}
