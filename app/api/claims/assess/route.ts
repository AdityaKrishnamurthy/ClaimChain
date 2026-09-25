import { getClaimAssessor, providerLimitations } from "@/lib/providers/registry";
import { assessClaim } from "@/lib/research/assess-claim";
import { type AssessResponse, AssessRequestSchema } from "@/lib/schemas/api";
import { BodyTooLargeError, errorResponse, jsonError, jsonOk, rateLimitResponse, readJsonBody } from "@/lib/server/respond";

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

  const { claim, sources, failures, queriesRun, demo } = parsed.data;
  try {
    const result = await assessClaim(claim, sources, failures, getClaimAssessor(demo), {
      queriesRun,
      extraLimitations: providerLimitations(demo),
    });
    const res: AssessResponse = result;
    return jsonOk(res);
  } catch (err) {
    return errorResponse(err, "ASSESSMENT_MALFORMED");
  }
}
