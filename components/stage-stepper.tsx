const STEPS = ["Paste text", "Review claims", "Research", "Report"] as const;

export function StageStepper({ current }: { current: 0 | 1 | 2 | 3 }) {
  return (
    <nav aria-label="Progress" className="mb-8">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
        {STEPS.map((label, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                aria-current={state === "current" ? "step" : undefined}
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-medium transition ${
                  state === "current"
                    ? "bg-accent text-white shadow-sm dark:text-background"
                    : state === "done"
                      ? "bg-accent-soft text-accent"
                      : "bg-surface-muted text-subtle"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    state === "current" ? "bg-white/25" : state === "done" ? "bg-accent/15" : "bg-border"
                  }`}
                  aria-hidden="true"
                >
                  {state === "done" ? "✓" : i + 1}
                </span>
                {label}
                <span className="sr-only">{state === "done" ? " (completed)" : state === "todo" ? " (upcoming)" : ""}</span>
              </span>
              {i < STEPS.length - 1 && <span className="h-px w-4 bg-border-strong sm:w-8" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
