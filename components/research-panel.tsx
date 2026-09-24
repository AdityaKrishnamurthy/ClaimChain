"use client";

import type { ClaimRun } from "@/lib/client/run-state";
import { summarizeRuns } from "@/lib/client/run-state";
import { STATUS_STYLE } from "@/components/status-badge";
import { STATUSES } from "@/lib/schemas/assessment";

const PHASE_LABEL: Record<ClaimRun["phase"], string> = {
  queued: "Queued",
  searching: "Searching sources…",
  assessing: "Comparing evidence…",
  done: "Research complete",
  failed: "Research failed",
};

export function ResearchProgress({ runs }: { runs: ClaimRun[] }) {
  const { total, finished, failed, partial, busy } = summarizeRuns(runs);
  const pct = total === 0 ? 0 : Math.round((finished / total) * 100);
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2 text-base">
        <p className="font-semibold">
          {busy ? `Researching ${total} ${total === 1 ? "claim" : "claims"}…` : "Research finished"}
        </p>
        <p className="text-muted">
          {finished}/{total} done
          {failed > 0 && <span className="text-disputed"> · {failed} failed</span>}
          {partial > 0 && <span className="text-mixed"> · {partial} partial</span>}
        </p>
      </div>
      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Research progress"
      >
        <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Per-status tally. Counts claims, never people or authors. */
export function StatusOverview({ runs }: { runs: ClaimRun[] }) {
  const notAssessed = runs.filter((r) => r.phase === "failed").length;
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {STATUSES.map((status) => {
        const n = runs.filter((r) => r.assessment?.status === status).length;
        return (
          <div key={status} className={`rounded-2xl border px-4 py-3.5 shadow-card ${n ? STATUS_STYLE[status].className : "border-border bg-surface text-subtle"}`}>
            <dt className="text-sm font-semibold">{status}</dt>
            <dd className="mt-0.5 font-display text-3xl font-semibold">{n}</dd>
          </div>
        );
      })}
      <div className={`rounded-2xl border px-4 py-3.5 shadow-card ${notAssessed ? "border-disputed/30 bg-surface text-disputed" : "border-border bg-surface text-subtle"}`}>
        <dt className="text-sm font-semibold">Not assessed</dt>
        <dd className="mt-0.5 font-display text-3xl font-semibold">{notAssessed}</dd>
      </div>
    </dl>
  );
}

export function PhaseIndicator({ phase }: { phase: ClaimRun["phase"] }) {
  const active = phase === "searching" || phase === "assessing";
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${phase === "failed" ? "text-disputed" : "text-muted"}`}>
      {active && (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
      )}
      {phase === "queued" && <span className="h-2 w-2 rounded-full bg-border-strong" aria-hidden="true" />}
      {PHASE_LABEL[phase]}
    </span>
  );
}
