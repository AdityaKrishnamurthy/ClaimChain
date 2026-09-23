import { LIMITS } from "@/lib/config";
import { toPlainText } from "@/lib/research/sanitize";
import { type Resolver, systemResolver, UnsafeUrlError, validateUrlForFetch } from "@/lib/research/validate-url";

const ALLOWED_TYPES = ["text/html", "text/plain", "application/xhtml+xml"];

export class FetchFailedError extends Error {
  constructor(readonly reason: "http_error" | "content_type" | "too_large" | "timeout" | "network" | "redirects") {
    super(`Fetch failed: ${reason}`);
    this.name = "FetchFailedError";
  }
}

export interface SafeFetchOptions {
  fetchImpl?: typeof fetch;
  resolve?: Resolver;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export interface FetchedPage {
  finalUrl: string;
  text: string;
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (Number(res.headers.get("content-length") ?? "0") > maxBytes) throw new FetchFailedError("too_large");
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new FetchFailedError("too_large");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

/**
 * Fetches a public web page as plain text. Validates the URL (including DNS)
 * before the first request and again on every redirect hop; enforces a
 * timeout, a byte cap, and a text content-type allowlist.
 *
 * Known gap: the HTTP client re-resolves DNS after validation, so a DNS
 * rebinding attack between the check and the connection is not fully
 * prevented. Closing it needs an IP-pinned dispatcher (see IMPLEMENTATION_LOG).
 */
export async function safeFetch(input: string, opts: SafeFetchOptions = {}): Promise<FetchedPage> {
  const {
    fetchImpl = fetch,
    resolve = systemResolver,
    timeoutMs = LIMITS.fetchTimeoutMs,
    maxBytes = LIMITS.fetchMaxBytes,
    maxRedirects = LIMITS.fetchMaxRedirects,
  } = opts;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = await validateUrlForFetch(input, resolve);
    for (let hop = 0; ; hop++) {
      let res: Response;
      try {
        res = await fetchImpl(current.toString(), {
          redirect: "manual",
          signal: controller.signal,
          headers: { Accept: ALLOWED_TYPES.join(", "), "User-Agent": "ClaimChain/0.1 (research assistant)" },
        });
      } catch {
        throw new FetchFailedError(controller.signal.aborted ? "timeout" : "network");
      }

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location || hop >= maxRedirects) throw new FetchFailedError("redirects");
        // Revalidate every hop: a public URL may redirect to an internal one.
        current = await validateUrlForFetch(new URL(location, current), resolve);
        continue;
      }
      if (!res.ok) throw new FetchFailedError("http_error");

      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_TYPES.includes(type)) throw new FetchFailedError("content_type");

      const raw = await readCapped(res, maxBytes).catch((err) => {
        if (err instanceof FetchFailedError) throw err;
        throw new FetchFailedError(controller.signal.aborted ? "timeout" : "network");
      });
      return { finalUrl: current.toString(), text: toPlainText(raw, LIMITS.maxSourceTextChars) };
    }
  } finally {
    clearTimeout(timer);
  }
}

export { UnsafeUrlError };
