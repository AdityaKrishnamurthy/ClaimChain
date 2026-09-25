import { LIMITS } from "@/lib/config";
import { ProviderError } from "@/lib/providers/errors";
import type { SearchProvider } from "@/lib/providers/search";
import type { PageFetcher } from "@/lib/research/run-search";
import { toPlainText } from "@/lib/research/sanitize";
import { UnsafeUrlError } from "@/lib/research/validate-url";
import type { RawSearchResult } from "@/lib/schemas/source";

/**
 * English Wikipedia via the public MediaWiki API (no key, no cost). Requests
 * only ever go to this fixed host, so page fetches cannot be steered to
 * internal addresses by search results.
 */
const HOST = "en.wikipedia.org";
const API = `https://${HOST}/w/api.php`;
/**
 * Wikimedia rate-limits by client identity: about 10 req/min for clients with
 * no contact details, about 200 req/min once the User-Agent carries an email
 * address or URL (Wikimedia User-Agent policy). Set WIKIMEDIA_CONTACT for the
 * higher tier.
 */
export function userAgent(): string {
  const contact = process.env.WIKIMEDIA_CONTACT?.trim().replace(/[()\r\n]/g, "");
  return `ClaimChainBot/0.1 (${contact ? `${contact}; ` : ""}evidence-first claim research prototype)`;
}

/** Stay under Wikimedia's guidance: at most 3 concurrent requests, paced well under 200/min. */
const MAX_CONCURRENT = 2;
const MIN_START_INTERVAL_MS = 350;
/** Longest Retry-After we wait out inside one request before reporting a rate limit. */
const MAX_RETRY_WAIT_MS = 10_000;
const CACHE_TTL_MS = 60 * 60 * 1_000;
const CACHE_MAX_ENTRIES = 300;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (ms <= 0) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new ProviderError("timeout", "Wikipedia request aborted"));
    }, { once: true });
  });

/** Process-wide pacing shared by every Wikipedia call, including a cooldown after a 429. */
const gate = {
  active: 0,
  nextStart: 0,
  cooldownUntil: 0,
  waiters: [] as (() => void)[],
};

async function acquire(signal: AbortSignal): Promise<void> {
  while (gate.active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => gate.waiters.push(resolve));
  }
  gate.active++;
  const now = Date.now();
  const startAt = Math.max(now, gate.nextStart, gate.cooldownUntil);
  gate.nextStart = startAt + MIN_START_INTERVAL_MS;
  try {
    await sleep(startAt - now, signal);
  } catch (err) {
    release();
    throw err;
  }
}

function release() {
  gate.active--;
  gate.waiters.shift()?.();
}

const cache = new Map<string, { at: number; value: unknown }>();

function cacheGet(key: string): unknown {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit.value;
}

function cacheSet(key: string, value: unknown) {
  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
}

/** Test hook: forget cached responses and pacing state. */
export function resetWikipediaClientState() {
  cache.clear();
  gate.nextStart = 0;
  gate.cooldownUntil = 0;
}

type FetchFn = typeof fetch;

function retryAfterMs(res: Response): number {
  const seconds = Number(res.headers.get("retry-after"));
  // Wikimedia: without Retry-After, wait at least five seconds.
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1_000 : 5_000;
}

async function getJson(params: Record<string, string>, signal: AbortSignal, fetchFn: FetchFn): Promise<unknown> {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  const cached = cacheGet(url);
  if (cached !== undefined) return cached;

  for (let attempt = 0; ; attempt++) {
    await acquire(signal);
    // The per-request timeout starts only once the request leaves the queue.
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), LIMITS.fetchTimeoutMs);
    const requestSignal = AbortSignal.any([signal, timeout.signal]);
    let res: Response;
    try {
      res = await fetchFn(url, { signal: requestSignal, headers: { "User-Agent": userAgent(), Accept: "application/json" } });
    } catch (err) {
      if (requestSignal.aborted) throw new ProviderError("timeout", "Wikipedia request timed out");
      throw new ProviderError("provider_error", `Wikipedia request failed: ${(err as Error).name}`);
    } finally {
      clearTimeout(timer);
      release();
    }

    if (res.status === 429 || res.status === 503) {
      const wait = retryAfterMs(res);
      gate.cooldownUntil = Math.max(gate.cooldownUntil, Date.now() + wait);
      if (attempt === 0 && wait <= MAX_RETRY_WAIT_MS) continue; // acquire() waits out the cooldown
      throw res.status === 429
        ? new ProviderError("rate_limited", "Wikipedia rate limit", wait)
        : new ProviderError("provider_error", "Wikipedia is temporarily unavailable");
    }
    if (!res.ok) throw new ProviderError("provider_error", `Wikipedia returned HTTP ${res.status}`);
    let value: unknown;
    try {
      value = await res.json();
    } catch {
      throw new ProviderError("malformed", "Wikipedia returned invalid JSON");
    }
    cacheSet(url, value);
    return value;
  }
}

/** Sections after these headings are navigation, citations, or link lists, not article prose. */
const TRAILING_SECTIONS = /^==\s*(See also|References|Notes|Citations|Sources|Bibliography|Further reading|External links)\s*==\s*$/im;

export function articleUrl(title: string): string {
  return `https://${HOST}/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

/** Inverse of articleUrl; null for anything that is not an en.wikipedia.org article URL. */
export function titleFromUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== HOST || !parsed.pathname.startsWith("/wiki/")) return null;
  const title = decodeURIComponent(parsed.pathname.slice("/wiki/".length)).replace(/_/g, " ").trim();
  return title && !title.includes(":") ? title : null;
}

/** Drops section headings and trailing reference sections; keeps paragraphs as sentences. */
export function cleanExtract(extract: string): string {
  const cut = extract.search(TRAILING_SECTIONS);
  const body = cut >= 0 ? extract.slice(0, cut) : extract;
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^=+.*=+$/.test(line))
    .join("\n")
    .slice(0, LIMITS.maxSourceTextChars);
}

interface SearchPayload {
  query?: { search?: { title?: unknown; snippet?: unknown; timestamp?: unknown }[] };
  error?: unknown;
}

export class WikipediaSearchProvider implements SearchProvider {
  readonly name = "wikipedia";
  readonly isMock = false;
  readonly timeoutMs = LIMITS.providerQueueTimeoutMs;

  constructor(private readonly fetchFn: FetchFn = fetch) {}

  async search(query: string, opts: { signal: AbortSignal; limit: number }): Promise<RawSearchResult[]> {
    const data = (await getJson(
      // Quotes and operators from our query generator are valid CirrusSearch syntax.
      { action: "query", list: "search", srsearch: query.slice(0, 300), srlimit: String(opts.limit), srprop: "snippet|timestamp" },
      opts.signal,
      this.fetchFn,
    )) as SearchPayload;
    if (data.error) throw new ProviderError("provider_error", "Wikipedia search returned an error");
    const hits = data.query?.search;
    if (!Array.isArray(hits)) throw new ProviderError("malformed", "Wikipedia search response had no results list");
    return hits
      .filter((h): h is { title: string; snippet?: unknown; timestamp?: unknown } => typeof h.title === "string" && h.title.length > 0)
      // Disambiguation pages are lists of links, never evidence.
      .filter((h) => !/\(disambiguation\)$/i.test(h.title))
      .map((h) => ({
        url: articleUrl(h.title),
        title: h.title,
        publisher: "Wikipedia",
        // The search snippet is a keyword-highlight fragment; the full article is fetched for excerpts.
        ...(typeof h.snippet === "string" && h.snippet ? { snippet: toPlainText(h.snippet, LIMITS.maxSnippetChars) } : {}),
        // Wikipedia has no publication date for an article, only its latest revision.
        ...(typeof h.timestamp === "string" ? { updatedAt: h.timestamp } : {}),
      }));
  }
}

interface ExtractPayload {
  query?: { pages?: { missing?: boolean; extract?: unknown }[] };
}

/** PageFetcher for Wikipedia article URLs only; any other URL is refused, not fetched. */
export function createWikipediaPageFetcher(fetchFn: FetchFn = fetch): PageFetcher {
  return async (url: string) => {
    const title = titleFromUrl(url);
    if (!title) throw new UnsafeUrlError("Only en.wikipedia.org article URLs can be fetched");
    const controller = new AbortController();
    // Overall budget including queueing; each HTTP request has its own shorter timeout.
    const timer = setTimeout(() => controller.abort(), LIMITS.providerQueueTimeoutMs);
    try {
      const data = (await getJson(
        { action: "query", prop: "extracts", explaintext: "1", redirects: "1", titles: title },
        controller.signal,
        fetchFn,
      )) as ExtractPayload;
      const page = data.query?.pages?.[0];
      if (!page || page.missing || typeof page.extract !== "string") return { text: "" };
      return { text: cleanExtract(page.extract) };
    } finally {
      clearTimeout(timer);
    }
  };
}
