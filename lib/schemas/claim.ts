import { z } from "zod";
import { LIMITS } from "@/lib/config";

export const CHECKABILITY = ["checkable", "opinion", "prediction", "ambiguous"] as const;
export const CheckabilitySchema = z.enum(CHECKABILITY);
export type Checkability = z.infer<typeof CheckabilitySchema>;

export const ClaimSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(LIMITS.maxClaimChars),
  checkability: CheckabilitySchema,
  extractionNote: z.string().max(300).optional(),
});
export type Claim = z.infer<typeof ClaimSchema>;

/** Raw extractor (LLM or mock) output, validated before use. */
export const ExtractionOutputSchema = z.object({
  claims: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(LIMITS.maxClaimChars),
        checkability: CheckabilitySchema,
        extractionNote: z.string().max(300).optional(),
      }),
    )
    .max(LIMITS.maxClaims),
});
export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;

export const InputTextSchema = z
  .string()
  .trim()
  .min(LIMITS.minInputChars, `Please paste at least ${LIMITS.minInputChars} characters of text.`)
  .max(LIMITS.maxInputChars, `Text is limited to ${LIMITS.maxInputChars.toLocaleString("en-US")} characters.`);
