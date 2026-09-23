import { LIMITS } from "@/lib/config";
import { splitSentences } from "@/lib/providers/llm";
import { isInstructionLike } from "@/lib/research/injection";
import { keywords } from "@/lib/research/queries";
import type { EvidenceExcerpt } from "@/lib/schemas/source";

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** True when `excerpt` appears verbatim (modulo whitespace) in `content`. */
export function isGroundedExcerpt(excerpt: string, content: string): boolean {
  const e = collapse(excerpt);
  return e.length > 0 && collapse(content).includes(e);
}

/**
 * Picks up to N verbatim sentences from retrieved text that overlap most with
 * the claim. Sentences are never paraphrased or trimmed mid-sentence;
 * over-long and instruction-like sentences are skipped.
 */
export function selectExcerpts(
  text: string,
  claimText: string,
  sourceId: string,
  origin: EvidenceExcerpt["origin"],
): EvidenceExcerpt[] {
  const claimTerms = new Set(keywords(claimText));
  // Require overlap on at least ~30% of the claim's keywords (min 2) so a
  // sentence sharing only generic words is not offered as evidence.
  const minScore = Math.min(claimTerms.size, Math.max(2, Math.ceil(claimTerms.size * 0.3)));
  const scored = splitSentences(text)
    .map((sentence, index) => ({
      sentence,
      index,
      score: keywords(sentence).filter((t) => claimTerms.has(t)).length,
    }))
    .filter(
      (s) =>
        s.score >= minScore &&
        s.sentence.length <= LIMITS.maxExcerptChars &&
        !isInstructionLike(s.sentence) &&
        isGroundedExcerpt(s.sentence, text),
    )
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, LIMITS.maxExcerptsPerSource)
    .sort((a, b) => a.index - b.index);

  return scored.map((s, i) => ({
    id: `${sourceId}#e${i + 1}`,
    text: s.sentence,
    origin,
    supports: "unclear",
    rationale: "",
  }));
}
