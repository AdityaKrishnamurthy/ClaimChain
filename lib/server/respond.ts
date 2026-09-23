import { errorCodeFor, ProviderError, publicMessageFor } from "@/lib/providers/errors";
import type { ApiError, ErrorCode } from "@/lib/schemas/api";

const STATUS_FOR: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  EXTRACTION_MALFORMED: 502,
  ASSESSMENT_MALFORMED: 502,
  PROVIDER_TIMEOUT: 504,
  RATE_LIMITED: 429,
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

/** Reads a JSON body with a hard size cap. Returns undefined for invalid JSON. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new BodyTooLargeError();
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw new BodyTooLargeError();
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
