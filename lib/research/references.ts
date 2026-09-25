import type { Source } from "@/lib/schemas/source";

/**
 * Where a reader can check a source's own citations. Only Wikipedia articles
 * get one today: their claims are meant to be verified against the cited
 * references, which live in the article's "References" section.
 */
export function referencesUrl(source: Pick<Source, "url" | "isDemoFixture">): string | undefined {
  if (source.isDemoFixture) return undefined;
  let url: URL;
  try {
    url = new URL(source.url);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || !/^[a-z-]+\.wikipedia\.org$/.test(url.hostname) || !url.pathname.startsWith("/wiki/")) return undefined;
  url.hash = "References";
  return url.toString();
}
