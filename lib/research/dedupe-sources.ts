import type { NormalizedResult } from "@/lib/research/normalize";

const TRACKING_PARAMS = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|ref|ref_src|igshid|_ga|cmpid|ocid)$/i;

/**
 * Conservative canonical form for exact-duplicate detection: lowercases the
 * host, drops `www.`, default ports, fragments, tracking parameters, and a
 * trailing slash; sorts remaining query parameters. Path case is preserved.
 */
export function canonicalizeUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) url.port = "";
  const params = [...url.searchParams.entries()].filter(([k]) => !TRACKING_PARAMS.test(k)).sort(([a], [b]) => a.localeCompare(b));
  url.search = new URLSearchParams(params).toString();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  // http and https copies of the same page are the same document.
  return url.toString().replace(/^http:/, "https:");
}

function shingles(text: string, size = 5): Set<string> {
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  if (words.length < size) {
    if (words.length) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(" "));
  return out;
}

export function textSimilarity(a: string, b: string): number {
  const sa = shingles(a);
  const sb = shingles(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const s of sa) if (sb.has(s)) inter++;
  return inter / (sa.size + sb.size - inter);
}

/** Near-identical text threshold. High on purpose: we only group clear copies. */
export const SYNDICATION_THRESHOLD = 0.6;
/** Very short texts can't be compared reliably; leave independence unknown. */
const MIN_WORDS_FOR_COMPARISON = 12;

/** Merges results whose canonical URLs match. Keeps the richer copy. */
export function mergeExactDuplicates(results: NormalizedResult[]): NormalizedResult[] {
  const byCanonical = new Map<string, NormalizedResult>();
  for (const r of results) {
    const canonical = canonicalizeUrl(r.source.url);
    const existing = byCanonical.get(canonical);
    if (!existing) {
      byCanonical.set(canonical, { ...r, source: { ...r.source, canonicalUrl: canonical } });
      continue;
    }
    const [keep, drop] = !existing.content && r.content ? [r, existing] : [existing, r];
    const duplicateUrls = [...new Set([...(existing.source.duplicateUrls ?? []), drop.source.url])].filter(
      (u) => u !== keep.source.url,
    );
    byCanonical.set(canonical, {
      ...keep,
      source: { ...keep.source, canonicalUrl: canonical, duplicateUrls: duplicateUrls.slice(0, 10) },
    });
  }
  return [...byCanonical.values()];
}

/**
 * Groups sources whose text is near-identical (syndication, reposted press
 * releases). Grouped sources share an `independenceGroup` and are marked
 * "syndicated"; everything else is "unknown" because the absence of copied
 * text does not prove independent reporting.
 */
export function assignIndependenceGroups(results: NormalizedResult[]): NormalizedResult[] {
  const texts = results.map((r) => r.content ?? r.source.snippet ?? "");
  const group = results.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));

  for (let i = 0; i < results.length; i++) {
    for (let j = i + 1; j < results.length; j++) {
      const comparable =
        texts[i].split(/\s+/).length >= MIN_WORDS_FOR_COMPARISON && texts[j].split(/\s+/).length >= MIN_WORDS_FOR_COMPARISON;
      if (comparable && textSimilarity(texts[i], texts[j]) >= SYNDICATION_THRESHOLD) group[find(j)] = find(i);
    }
  }

  const sizes = new Map<number, number>();
  results.forEach((_, i) => sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1));
  const labels = new Map<number, string>();
  return results.map((r, i) => {
    const root = find(i);
    if (!labels.has(root)) labels.set(root, `g${labels.size + 1}`);
    const syndicated = (sizes.get(root) ?? 1) > 1;
    return {
      ...r,
      source: { ...r.source, independenceGroup: labels.get(root), independence: syndicated ? "syndicated" : "unknown" },
    };
  });
}
