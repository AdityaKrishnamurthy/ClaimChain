const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      // Drop control characters and invalid code points rather than emitting them.
      if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return " ";
      return String.fromCodePoint(code);
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });
}

/**
 * Converts untrusted HTML or text into plain text. Script/style/noscript
 * bodies and comments are removed entirely; all other tags are dropped.
 * The result is only ever rendered as a React text node, never as HTML.
 */
export function toPlainText(input: string, maxChars: number): string {
  const text = input
    .slice(0, maxChars * 4)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|iframe|svg|object)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/[<>]/g, " ");
  return decodeEntities(text)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}
