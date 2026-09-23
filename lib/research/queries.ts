import { LIMITS } from "@/lib/config";

const STOPWORDS = new Set(
  "a an and are as at be been by for from had has have in into is it its of on or that the their this to was were which with between than over under after before during".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .split(/[^a-z0-9$.%-]+/)
    .map((t) => t.replace(/^[.\-]+|[.\-]+$/g, ""))
    .filter((t) => t.length >= 2 || /\d/.test(t));
}

export function keywords(text: string): string[] {
  return [...new Set(tokenize(text).filter((t) => !STOPWORDS.has(t)))];
}

/** Longest run of capitalized words (excluding the sentence-initial word alone). */
function properPhrase(text: string): string | undefined {
  const runs = text.match(/(?:[A-Z][a-zA-Z’'-]+\s+){1,4}[A-Z][a-zA-Z’'-]+/g) ?? [];
  return runs.sort((a, b) => b.length - a.length)[0]?.replace(/[’']s$/, "");
}

/** Generates 2–4 focused, deterministic search queries for a claim. */
export function generateQueries(claimText: string): string[] {
  const text = claimText.replace(/\s+/g, " ").trim().slice(0, 200);
  const kw = keywords(text);
  const numbers: string[] = text.match(/\$?\d[\d,.]*%?/g) ?? [];
  const candidates = [text.replace(/[.!]+$/, ""), kw.slice(0, 8).join(" ")];

  const phrase = properPhrase(text);
  if (phrase) candidates.push(`"${phrase}" ${numbers.slice(0, 2).join(" ")}`.trim());
  if (numbers.length > 0) candidates.push(`${kw.filter((k) => !numbers.includes(k)).slice(0, 5).join(" ")} ${numbers[0]} official figures`);

  const unique = [...new Set(candidates.map((q) => q.trim()).filter(Boolean))];
  if (unique.length < LIMITS.minQueriesPerClaim) unique.push(`${kw.slice(0, 6).join(" ")} evidence`);
  return unique.slice(0, LIMITS.maxQueriesPerClaim);
}
