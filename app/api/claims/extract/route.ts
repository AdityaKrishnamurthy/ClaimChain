import { getProviderMode } from "@/lib/config";
import { extractClaims, InputValidationError } from "@/lib/claims/extract";
import { getClaimExtractor } from "@/lib/providers/registry";
import { BodyTooLargeError, errorResponse, jsonError, jsonOk, rateLimitResponse, readJsonBody } from "@/lib/server/respond";
import type { ExtractResponse } from "@/lib/schemas/api";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await readJsonBody(request, 64_000);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return jsonError("INVALID_INPUT", "Request body is too large.");
    throw err;
  }
  const text = (body as { text?: unknown } | undefined)?.text;
  if (typeof text !== "string") return jsonError("INVALID_INPUT", "Expected a JSON body with a `text` string.");

  try {
    const claims = await extractClaims(text, getClaimExtractor());
    const res: ExtractResponse = { claims, mode: getProviderMode() };
    return jsonOk(res);
  } catch (err) {
    if (err instanceof InputValidationError) return jsonError("INVALID_INPUT", err.message);
    return errorResponse(err, "EXTRACTION_MALFORMED");
  }
}
