import { getProviderMode } from "@/lib/config";
import { extractClaims, InputValidationError } from "@/lib/claims/extract";
import { ProviderError } from "@/lib/providers/errors";
import { MockClaimExtractor } from "@/lib/providers/llm";
import { getClaimExtractor } from "@/lib/providers/registry";

const FALLBACK_NOTICE =
  "The AI claim extractor was unavailable, so claims were split sentence by sentence instead. Check them carefully: vague references like “the mission” were not resolved, so edit claims to be self-contained before researching.";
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

  const demo = (body as { demo?: unknown } | undefined)?.demo === true;
  const mode = getProviderMode(demo);
  const extractor = getClaimExtractor(demo);
  try {
    const claims = await extractClaims(text, extractor);
    const res: ExtractResponse = { claims, mode };
    return jsonOk(res);
  } catch (err) {
    if (err instanceof InputValidationError) return jsonError("INVALID_INPUT", err.message);
    if (extractor instanceof MockClaimExtractor || (err instanceof ProviderError && err.kind === "budget_exhausted")) {
      return errorResponse(err, "EXTRACTION_MALFORMED");
    }
    // A live extractor failed (rate limit, timeout, bad output): keep the user moving with the offline splitter.
    try {
      const claims = await extractClaims(text, new MockClaimExtractor());
      const res: ExtractResponse = { claims, mode, notice: FALLBACK_NOTICE };
      return jsonOk(res);
    } catch (fallbackErr) {
      return errorResponse(fallbackErr, "EXTRACTION_MALFORMED");
    }
  }
}
