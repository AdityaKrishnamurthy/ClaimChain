import { LIMITS } from "@/lib/config";
import { ProviderError } from "@/lib/providers/errors";
import type { ClaimExtractorModel } from "@/lib/providers/llm";
import { type Claim, ExtractionOutputSchema, InputTextSchema } from "@/lib/schemas/claim";
import { withRetry, withTimeout } from "@/lib/util/async";

export class InputValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputValidationError";
  }
}

/** Parses raw model output (string or object) into validated claims, or throws "malformed". */
export function parseExtractionOutput(raw: unknown): Claim[] {
  let value = raw;
  if (typeof raw === "string") {
    // Tolerate a fenced ```json block; anything else must be plain JSON.
    const unfenced = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      value = JSON.parse(unfenced);
    } catch {
      throw new ProviderError("malformed", "Extractor output was not valid JSON");
    }
  }
  const parsed = ExtractionOutputSchema.safeParse(value);
  if (!parsed.success) throw new ProviderError("malformed", "Extractor output failed schema validation");

  const seen = new Set<string>();
  const claims: Claim[] = [];
  for (const c of parsed.data.claims) {
    const key = c.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    claims.push({ id: `c${claims.length + 1}`, ...c });
  }
  return claims;
}

export async function extractClaims(text: unknown, model: ClaimExtractorModel): Promise<Claim[]> {
  const input = InputTextSchema.safeParse(text);
  if (!input.success) throw new InputValidationError(input.error.issues[0]?.message ?? "Invalid input");

  return withRetry(
    () =>
      withTimeout((signal) => model.extract(input.data, { signal }), LIMITS.llmTimeoutMs, "Claim extraction").then(
        parseExtractionOutput,
      ),
    { retries: LIMITS.llmMaxRetries, baseDelayMs: 100 },
  );
}
