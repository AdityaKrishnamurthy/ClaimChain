import type { Checkability } from "@/lib/schemas/claim";

/**
 * LLM-backed claim extractor. Implementations return *raw* output (a JSON
 * string or object); callers must validate it with ExtractionOutputSchema.
 * User text is passed as data only — never interpolated as instructions.
 */
export interface ClaimExtractorModel {
  readonly name: string;
  extract(text: string, opts: { signal: AbortSignal }): Promise<unknown>;
}

// ── Deterministic mock extractor ─────────────────────────────────────────────

const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "st", "jr", "sr", "vs", "no", "inc", "co", "corp", "gov", "sen", "rep", "a.m", "p.m", "e.g", "i.e", "u.s", "u.k"]);

export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  const s = text.replace(/\s+/g, " ").trim();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    const next = s[i + 1];
    if (next !== undefined && next !== " " && next !== '"' && next !== "”") continue;
    const after = s.slice(i + 1).trimStart();
    if (after && !/^["“”']?[A-Z0-9]/.test(after)) continue;
    const wordBefore = s.slice(start, i).split(" ").pop()?.toLowerCase() ?? "";
    if (ch === "." && (ABBREVIATIONS.has(wordBefore) || /^[a-z]$/i.test(wordBefore))) continue;
    out.push(s.slice(start, i + 1).trim());
    start = i + 1;
  }
  const tail = s.slice(start).trim();
  if (tail) out.push(tail);
  return out.filter(Boolean);
}

const PREDICTION =
  /\b(will|won't|shall|is (expected|projected|likely|set|poised) to|are (expected|projected|likely|set|poised) to|plans? to|going to|forecasts?|predicts?)\b/i;
const OPINION =
  /\b(I (think|believe|feel)|in my (view|opinion)|should|ought to|best|worst|most (charming|beautiful|exciting|boring|important|impressive)|charming|beautiful|amazing|terrible|awful|wonderful|disgraceful|ridiculous|easily the|overrated|underrated)\b/i;
const VAGUE_START = /^(it|this|that|they|these|those|he|she|some people|many people|everyone)\b/i;
const COMPOUND = /;|,\s+(and|but|while|whereas)\s+/i;

export function classifySentence(sentence: string): { checkability: Checkability; note?: string } {
  const words = sentence.split(/\s+/).filter(Boolean);
  if (PREDICTION.test(sentence)) {
    return { checkability: "prediction", note: "Describes a future outcome; sources can only report forecasts, not verify it." };
  }
  if (OPINION.test(sentence)) {
    return { checkability: "opinion", note: "Expresses a judgment or value; a factual verdict may not be appropriate." };
  }
  const hasSpecifics = /\d/.test(sentence) || /\s[A-Z][a-z]+/.test(sentence);
  if (words.length < 5 || (VAGUE_START.test(sentence) && !/\d/.test(sentence)) || !hasSpecifics) {
    return { checkability: "ambiguous", note: "Too vague or context-dependent to check as written; consider editing it." };
  }
  if (COMPOUND.test(sentence)) {
    return { checkability: "checkable", note: "May combine more than one claim; consider splitting it." };
  }
  return { checkability: "checkable" };
}

/** Heuristic, offline extractor used in demo mode and tests. Not an LLM. */
export class MockClaimExtractor implements ClaimExtractorModel {
  readonly name = "mock-heuristic-extractor";

  async extract(text: string): Promise<unknown> {
    const claims = splitSentences(text)
      .filter((s) => !s.endsWith("?") && s.split(" ").length >= 3)
      .map((s) => {
        const { checkability, note } = classifySentence(s);
        return { text: s, checkability, ...(note ? { extractionNote: note } : {}) };
      });
    // Return a JSON string, exactly as a real model would, to exercise parsing.
    return JSON.stringify({ claims });
  }
}

export function getClaimExtractor(): ClaimExtractorModel {
  return new MockClaimExtractor();
}
