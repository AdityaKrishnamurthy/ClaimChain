import { z } from "zod";
import { ClaimSchema } from "@/lib/schemas/claim";
import { SourceSchema } from "@/lib/schemas/source";
import { AssessmentSchema } from "@/lib/schemas/assessment";

export const ERROR_CODES = [
  "INVALID_INPUT",
  "EXTRACTION_MALFORMED",
  "ASSESSMENT_MALFORMED",
  "PROVIDER_TIMEOUT",
  "RATE_LIMITED",
  "BUDGET_EXHAUSTED",
  "PROVIDER_ERROR",
  "MISSING_CONFIG",
  "INTERNAL",
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    retryAfterMs: z.number().int().nonnegative().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ExtractResponseSchema = z.object({
  claims: z.array(ClaimSchema),
  mode: z.string(),
  /** Set when the AI extractor failed and the offline sentence splitter was used instead. */
  notice: z.string().optional(),
});
export type ExtractResponse = z.infer<typeof ExtractResponseSchema>;

export const SearchFailureSchema = z.object({
  query: z.string(),
  code: ErrorCodeSchema,
  message: z.string(),
  retryAfterMs: z.number().int().nonnegative().optional(),
});
export type SearchFailure = z.infer<typeof SearchFailureSchema>;

/** complete: all queries ran; partial: some failed; failed: none succeeded. */
export const RESEARCH_STATUSES = ["complete", "partial", "failed"] as const;

export const SearchResponseSchema = z.object({
  claimId: z.string(),
  queries: z.array(z.string()),
  sources: z.array(SourceSchema),
  failures: z.array(SearchFailureSchema),
  researchStatus: z.enum(RESEARCH_STATUSES),
  mode: z.string(),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;

export const AssessRequestSchema = z.object({
  demo: z.boolean().optional(),
  claim: ClaimSchema,
  sources: z.array(SourceSchema).max(20),
  failures: z.array(SearchFailureSchema).max(10).default([]),
  queriesRun: z.number().int().min(0).max(10).optional(),
});
export type AssessRequest = z.infer<typeof AssessRequestSchema>;

export const AssessResponseSchema = z.object({
  assessment: AssessmentSchema,
  sources: z.array(SourceSchema),
});
export type AssessResponse = z.infer<typeof AssessResponseSchema>;
