"use client";

import { useEffect, useState } from "react";

export function formatWait(ms: number): string {
  const s = Math.ceil(ms / 1_000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}:${String(s % 60).padStart(2, "0")}` : `${Math.ceil(m / 60)}h`;
}

/**
 * Shows how long the provider asked us to wait. Retrying is still allowed —
 * the hint only explains why an immediate retry may hit the limit again.
 */
export function RetryCountdown({ retryAt }: { retryAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = retryAt - now;

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [remaining]);

  if (remaining <= 0) return <span className="ml-3 text-sm font-medium text-supported">Ready to retry</span>;
  return (
    <span className="ml-3 text-sm text-muted" aria-live="off">
      The provider asked to wait — retry likely to work in <strong className="font-mono text-foreground">{formatWait(remaining)}</strong>
    </span>
  );
}
