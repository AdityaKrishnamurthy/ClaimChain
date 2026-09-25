import { z } from "zod";
import { LIMITS } from "@/lib/config";

export const STANCES = ["supports", "contradicts", "contextual", "unclear"] as const;
export const StanceSchema = z.enum(STANCES);
export type Stance = z.infer<typeof StanceSchema>;

/**
 * A verbatim excerpt from retrieved content. `text` is never a paraphrase.
 * `supports`/`rationale` are interpretation and start as "unclear"/"" until
 * the assessor classifies them; they are rendered separately from `text`.
 * `id` is an addition to DESIGN.md so assessments can cite excerpts.
 */
export const EvidenceExcerptSchema = z.object({
  id: z.string().min(1).max(80),
  text: z.string().min(1).max(LIMITS.maxExcerptChars),
  /** "page": cut from fetched page text; "provider_snippet": from the search provider's snippet only. */
  origin: z.enum(["page", "provider_snippet"]),
  startContext: z.string().max(200).optional(),
  supports: StanceSchema,
  rationale: z.string().max(500),
});
export type EvidenceExcerpt = z.infer<typeof EvidenceExcerptSchema>;

export const RETRIEVAL_STATUSES = ["success", "snippet_only", "blocked", "error"] as const;
export const RetrievalStatusSchema = z.enum(RETRIEVAL_STATUSES);
export type RetrievalStatus = z.infer<typeof RetrievalStatusSchema>;

export const INDEPENDENCE = ["independent", "syndicated", "unknown"] as const;

/** z.string().url() accepts javascript:, data:, and file: URLs; links must be http(s). */
export const HttpUrlSchema = z
  .string()
  .max(2048)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "Must be an http(s) URL");

export const SourceSchema = z.object({
  id: z.string().min(1).max(64),
  url: HttpUrlSchema,
  title: z.string().min(1).max(300),
  publisher: z.string().max(200).optional(),
  publishedAt: z.string().max(40).optional(),
  /** Last revision date (e.g. a Wikipedia edit). Never shown as a publication date. */
  updatedAt: z.string().max(40).optional(),
  retrievedAt: z.string().max(40),
  snippet: z.string().max(LIMITS.maxSnippetChars).optional(),
  excerpts: z.array(EvidenceExcerptSchema).max(LIMITS.maxExcerptsPerSource),
  retrievalStatus: RetrievalStatusSchema,
  retrievalNote: z.string().max(300).optional(),
  canonicalUrl: z.string().max(2048).optional(),
  independenceGroup: z.string().max(64).optional(),
  independence: z.enum(INDEPENDENCE).optional(),
  duplicateUrls: z.array(z.string().max(2048)).max(10).optional(),
  isDemoFixture: z.boolean().optional(),
  flags: z.array(z.enum(["instruction_like_text"])).optional(),
});
export type Source = z.infer<typeof SourceSchema>;

/** What a SearchProvider returns before normalization. Untrusted. */
export const RawSearchResultSchema = z.object({
  url: z.string().max(2048),
  title: z.string().max(1000).optional(),
  snippet: z.string().max(5000).optional(),
  publisher: z.string().max(500).optional(),
  publishedAt: z.string().max(100).optional(),
  updatedAt: z.string().max(100).optional(),
  /** Full text when the provider (or safe fetcher) retrieved it. */
  content: z.string().optional(),
  contentStatus: z.enum(["fetched", "blocked", "error"]).optional(),
  isDemoFixture: z.boolean().optional(),
});
export type RawSearchResult = z.infer<typeof RawSearchResultSchema>;
