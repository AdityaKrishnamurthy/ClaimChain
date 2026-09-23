"use client";

import type { Simulation } from "@/lib/providers/search";

const OPTIONS: { value: Simulation; label: string }[] = [
  { value: "none", label: "No failures" },
  { value: "partial", label: "One search query fails" },
  { value: "rate_limit", label: "Provider rate limit" },
  { value: "timeout", label: "Provider timeout" },
];

/** Demo-only: injects a provider failure into the next research run. */
export function DemoControls({ value, onChange }: { value: Simulation; onChange: (v: Simulation) => void }) {
  return (
    <details className="mt-6 rounded-xl border border-demo/25 bg-demo-soft/50 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium text-demo">Demo controls: simulate a provider failure</summary>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label htmlFor="simulate" className="text-muted">
          Next research run:
        </label>
        <select
          id="simulate"
          value={value}
          onChange={(e) => onChange(e.target.value as Simulation)}
          className="rounded-lg border border-border-strong bg-surface px-2.5 py-1.5"
        >
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="w-full text-xs text-muted">
          Applies once to the next run, so &ldquo;Retry this claim&rdquo; then succeeds. Failures show as retrieval errors,
          never as verdicts.
        </p>
      </div>
    </details>
  );
}
