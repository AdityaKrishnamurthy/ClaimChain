export function ChainMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <rect x="2.5" y="9" width="16" height="14" rx="7" stroke="currentColor" strokeWidth="2.6" />
      <rect x="13.5" y="9" width="16" height="14" rx="7" stroke="var(--color-accent)" strokeWidth="2.6" />
    </svg>
  );
}

export function SiteHeader({ mode }: { mode: string }) {
  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur supports-[backdrop-filter]:bg-surface/70 sticky top-0 z-20">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <ChainMark />
          <div className="leading-tight">
            <p className="font-display text-xl font-semibold tracking-tight">ClaimChain</p>
            <p className="hidden text-xs text-muted sm:block">Evidence-first claim research</p>
          </div>
        </div>
        {mode === "mock" && (
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-demo/30 bg-demo-soft px-3 py-1 text-xs font-medium text-demo"
            title="All sources are synthetic fixtures. No live web search or AI model is called."
          >
            <span className="h-1.5 w-1.5 rounded-full bg-demo" aria-hidden="true" />
            Demo mode · synthetic sources
          </span>
        )}
      </div>
    </header>
  );
}
