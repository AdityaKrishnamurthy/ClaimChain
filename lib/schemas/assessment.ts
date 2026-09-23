import { z } from "zod";
import { StanceSchema } from "@/lib/schemas/source";

export const STATUSES = ["Supported", "Disputed", "Mixed", "Unverified"] as const;
export const StatusSchema = z.enum(STATUSES);
export type Status = z.infer<typeof StatusSchema>;

export const SUFFICIENCY = ["low", "moderate", "strong"] as const;
export const SufficiencySchema = z.enum(SUFFICIENCY);
export type Sufficiency = z.infer<typeof SufficiencySchema>;

/** Validated, render-ready assessment (DESIGN.md §2 plus per-evidence notes). */
export const AssessmentSchema = z.object({
  claimId: z.string().min(1),
  status: StatusSchema,
  summary: z.string().min(1).max(1200),
  supportingEvidenceIds: z.array(z.string()),
  contradictingEvidenceIds: z.array(z.string()),
  contextualEvidenceIds: z.array(z.string()),
  limitations: z.array(z.string().max(400)),
  evidenceSufficiency: SufficiencySchema,
  needsMoreResearch: z.boolean(),
  evidenceNotes: z.record(z.string(), z.object({ stance: StanceSchema, rationale: z.string().max(500) })),
});
export type Assessment = z.infer<typeof AssessmentSchema>;

/**
 * Raw assessor (LLM or mock) output. Untrusted: evidence IDs are checked
 * against the supplied evidence set before anything is rendered.
 */
export const AssessorOutputSchema = z.object({
  status: StatusSchema,
  summary: z.string().min(1).max(1200),
  evidence: z
    .array(
      z.object({
        evidenceId: z.string().min(1).max(80),
        stance: StanceSchema,
        rationale: z.string().max(500),
      }),
    )
    .max(50),
  limitations: z.array(z.string().max(400)).max(10),
  evidenceSufficiency: SufficiencySchema,
  needsMoreResearch: z.boolean(),
});
export type AssessorOutput = z.infer<typeof AssessorOutputSchema>;
