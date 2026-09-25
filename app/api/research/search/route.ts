import { z } from "zod";
import { getProviderMode } from "@/lib/config";
import { getPageFetcher, getQueryPlanner, getSearchProvider } from "@/lib/providers/registry";
import { SIMULATIONS } from "@/lib/providers/search";
import { researchClaim, toSearchResponse } from "@/lib/research/run-search";
import { ClaimSchema } from "@/lib/schemas/claim";
import type { SearchResponse } from "@/lib/schemas/api";
import { BodyTooLargeError, errorResponse, jsonError, jsonOk, rateLimitResponse, readJsonBody } from "@/lib/server/respond";

const RequestSchema = z.object({
  claim: ClaimSchema,
  demo: z.boolean().optional(),
  simulate: z.enum(SIMULATIONS).optional(),
});

export async function POST(request: Request) {
  const limited = rateLimitResponse(request);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await readJsonBody(request, 8_000);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return jsonError("INVALID_INPUT", "Request body is too large.");
    throw err;
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return jsonError("INVALID_INPUT", "Expected a JSON body with a valid `claim`.");

  // Failure simulation exists only for the synthetic demo provider.
  const { claim, demo } = parsed.data;
  const simulate = getProviderMode(demo) === "mock" ? (parsed.data.simulate ?? "none") : "none";
  try {
    const res: SearchResponse = toSearchResponse(await researchClaim(claim, getSearchProvider(simulate, demo), {
      fetchPage: getPageFetcher(demo),
      planQueries: getQueryPlanner(demo),
    }));
    return jsonOk(res);
  } catch (err) {
    return errorResponse(err);
  }
}
