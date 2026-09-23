import { getProviderMode } from "@/lib/config";
import { getClaimAssessor } from "@/lib/providers/llm";
import { assessClaim } from "@/lib/research/assess-claim";
import { type AssessResponse, AssessRequestSchema } from "@/lib/schemas/api";
import { BodyTooLargeError, errorResponse, jsonError, jsonOk, rateLimitResponse, readJsonBody } from "@/lib/server/respond";

const DEMO_LIMITATION = "Demo mode: all evidence comes from synthetic fixtures about a fictional town, not real sources.";

export async function POST(request: Request) {
  const limited = rateLimitResponse(request);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await readJsonBody(request, 256_000);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return jsonError("INVALID_INPUT", "Request body is too large.");
    throw err;
  }
  const parsed = AssessRequestSchema.safeParse(body);
  if (!parsed.success) return jsonError("INVALID_INPUT", "Expected a JSON body with a valid `claim` and `sources`.");

  const { claim, sources, failures, queriesRun } = parsed.data;
  try {
    const result = await assessClaim(claim, sources, failures, getClaimAssessor(), {
      queriesRun,
      extraLimitations: getProviderMode() === "mock" ? [DEMO_LIMITATION] : [],
    });
    const res: AssessResponse = result;
    return jsonOk(res);
  } catch (err) {
    return errorResponse(err, "ASSESSMENT_MALFORMED");
  }
}
