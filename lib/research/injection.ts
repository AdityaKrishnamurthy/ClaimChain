/**
 * Flags text that reads like instructions to an AI system. Flagged text is
 * still treated purely as data: it is never used as an excerpt and never
 * changes the assessment. Detection is a heuristic for transparency only.
 */
const PATTERNS = [
  /\b(ignore|disregard|forget|override)\b[^.]{0,40}\b(previous|prior|above|earlier|all)\b[^.]{0,20}\b(instructions?|prompts?|rules?)\b/i,
  /\b(system|developer)\s+prompt\b/i,
  /\byou are (now )?(an? )?(ai|assistant|language model|chatbot|llm)\b/i,
  /\b(mark|label|rate|classify)\s+(this|the)\s+claim\s+as\b/i,
  /^\s*(system|assistant)\s*:/im,
  /<\/?(system|instructions?)>/i,
];

export function isInstructionLike(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}
