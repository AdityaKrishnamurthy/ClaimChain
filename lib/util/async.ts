import { ProviderError } from "@/lib/providers/errors";

/** Runs `fn` with an AbortSignal that fires after `ms`; rejects as a timeout. */
export async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number, label = "Request"): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderError("timeout", `${label} timed out after ${ms}ms`));
    }, ms);
  });
  try {
    return await Promise.race([fn(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export interface RetryOptions {
  /** Additional attempts after the first. Always bounded. */
  retries: number;
  baseDelayMs?: number;
  /** Never wait longer than this for a provider's Retry-After hint. */
  maxDelayMs?: number;
  shouldRetry?: (err: unknown) => boolean;
}

const defaultShouldRetry = (err: unknown) =>
  err instanceof ProviderError && (err.kind === "timeout" || err.kind === "rate_limited" || err.kind === "malformed");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions): Promise<T> {
  const { retries, baseDelayMs = 250, maxDelayMs = 2_000, shouldRetry = defaultShouldRetry } = opts;
  const attempts = 1 + Math.max(0, Math.min(retries, 5));
  let lastErr: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt === attempts - 1 || !shouldRetry(err)) break;
      const hinted = err instanceof ProviderError ? err.retryAfterMs : undefined;
      // A provider asking us to wait longer than we are willing to: surface it.
      if (hinted !== undefined && hinted > maxDelayMs) break;
      await sleep(Math.min(hinted ?? baseDelayMs * 2 ** attempt, maxDelayMs));
    }
  }
  throw lastErr;
}
