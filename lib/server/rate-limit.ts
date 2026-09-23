/**
 * Minimal fixed-window limiter for ClaimChain's own API routes, so one client
 * can't drive unbounded provider calls. In-memory and per-process: it resets
 * on restart and is not shared across instances. Keys are derived from
 * forwarding headers, which a client can spoof unless a trusted proxy sets
 * them — adequate for a local/demo MVP, not for multi-tenant production.
 * Only a coarse client key is held, never request contents.
 */
export interface RateLimiter {
  check(key: string, now?: number): { ok: true } | { ok: false; retryAfterMs: number };
}

export function createRateLimiter(limit: number, windowMs: number, maxKeys = 5_000): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    check(key, now = Date.now()) {
      const w = windows.get(key);
      if (!w || now - w.start >= windowMs) {
        if (windows.size >= maxKeys) {
          for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
          if (windows.size >= maxKeys) windows.delete(windows.keys().next().value!);
        }
        windows.set(key, { start: now, count: 1 });
        return { ok: true };
      }
      if (w.count >= limit) return { ok: false, retryAfterMs: w.start + windowMs - now };
      w.count++;
      return { ok: true };
    },
  };
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Shared across the API routes: 60 requests per minute per client. */
export const apiLimiter = createRateLimiter(60, 60_000);
