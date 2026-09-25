import { LIMITS } from "@/lib/config";
import { toPlainText } from "@/lib/research/sanitize";
import { RawSearchResultSchema, type RetrievalStatus, type Source } from "@/lib/schemas/source";

/** Accepts only parseable dates; returns YYYY-MM-DD or undefined. Never guesses. */
export function normalizeDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed) && !/\b\d{4}\b/.test(trimmed)) return undefined;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return undefined;
  // ISO strings keep their written calendar date; other formats parse in local
  // time, so read local components to avoid shifting the day across time zones.
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  const iso = /^\d{4}-\d{2}-\d{2}/.test(trimmed)
    ? trimmed.slice(0, 10)
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const year = Number(iso.slice(0, 4));
  if (year < 1900 || ms > Date.now() + 86_400_000) return undefined;
  return iso;
}

export function parseHttpUrl(value: string): URL | undefined {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    if (url.username || url.password) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

function retrievalStatusFor(contentStatus: string | undefined, hasSnippet: boolean): RetrievalStatus {
  if (contentStatus === "fetched") return "success";
  if (contentStatus === "blocked") return "blocked";
  if (contentStatus === "error") return "error";
  return hasSnippet ? "snippet_only" : "error";
}

const RETRIEVAL_NOTES: Partial<Record<RetrievalStatus, string>> = {
  snippet_only: "Only the search provider's snippet was available; the full page was not retrieved.",
  blocked: "The page could not be accessed (blocked, paywalled, or requires sign-in). No excerpt was used.",
  error: "The page could not be retrieved. No excerpt was used.",
};

export interface NormalizedResult {
  source: Source;
  /** Plain-text page content, kept server-side for excerpting. Never logged. */
  content?: string;
}

/**
 * Validates and normalizes one untrusted search result. Returns undefined
 * for results that cannot be represented safely (bad URL, wrong shape).
 * Missing metadata stays missing; nothing is invented.
 */
export function normalizeResult(raw: unknown, id: string, retrievedAt: string): NormalizedResult | undefined {
  const parsed = RawSearchResultSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const r = parsed.data;
  const url = parseHttpUrl(r.url);
  if (!url) return undefined;

  const title = r.title ? toPlainText(r.title, 300) : "";
  const snippet = r.snippet ? toPlainText(r.snippet, LIMITS.maxSnippetChars) : "";
  const publisher = r.publisher ? toPlainText(r.publisher, 200) : "";
  const content =
    r.contentStatus === "fetched" && r.content ? toPlainText(r.content, LIMITS.maxSourceTextChars) : undefined;
  const retrievalStatus = retrievalStatusFor(r.contentStatus, Boolean(snippet));
  const publishedAt = normalizeDate(r.publishedAt);
  const updatedAt = normalizeDate(r.updatedAt);

  const source: Source = {
    id,
    url: url.toString(),
    title: title || `Untitled page (${url.hostname})`,
    ...(publisher ? { publisher } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    retrievedAt,
    ...(snippet ? { snippet } : {}),
    excerpts: [],
    retrievalStatus,
    ...(RETRIEVAL_NOTES[retrievalStatus] ? { retrievalNote: RETRIEVAL_NOTES[retrievalStatus] } : {}),
    ...(r.isDemoFixture ? { isDemoFixture: true } : {}),
  };
  return { source, content };
}
