import type { ErrorCode } from "@/lib/schemas/api";

export type ProviderErrorKind = "timeout" | "budget_exhausted" | "rate_limited" | "provider_error" | "malformed" | "config";

/** Infrastructure failure from an LLM or search provider. Never a verdict. */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly retryAfterMs?: number;

  constructor(kind: ProviderErrorKind, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "ProviderError";
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
  }
}

export function errorCodeFor(err: unknown, malformedCode: ErrorCode = "PROVIDER_ERROR"): ErrorCode {
  if (!(err instanceof ProviderError)) return "INTERNAL";
  switch (err.kind) {
    case "timeout":
      return "PROVIDER_TIMEOUT";
    case "budget_exhausted":
      return "BUDGET_EXHAUSTED";
    case "rate_limited":
      return "RATE_LIMITED";
    case "malformed":
      return malformedCode;
    case "config":
      return "MISSING_CONFIG";
    default:
      return "PROVIDER_ERROR";
  }
}

/** User-safe message: never echoes provider payloads, keys, or user text. */
export function publicMessageFor(code: ErrorCode): string {
  switch (code) {
    case "PROVIDER_TIMEOUT":
      return "The provider did not respond in time. Your completed work is preserved; try again.";
    case "BUDGET_EXHAUSTED":
      return "ClaimChain has used its hourly AI research budget. Try the demo article or wait for the budget to reset.";
    case "RATE_LIMITED":
      return "The provider is rate limiting requests. Wait a moment, then retry.";
    case "EXTRACTION_MALFORMED":
      return "The claim extractor returned output that failed validation, even after a retry.";
    case "ASSESSMENT_MALFORMED":
      return "The assessor returned output that failed validation, even after a retry.";
    case "MISSING_CONFIG":
      return "A required provider is not configured on the server.";
    case "INVALID_INPUT":
      return "The request was invalid.";
    case "PROVIDER_ERROR":
      return "The provider returned an error. Try again shortly.";
    default:
      return "Something went wrong on the server.";
  }
}
