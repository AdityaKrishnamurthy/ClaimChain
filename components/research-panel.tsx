"use client";

import type { ClaimRun } from "@/lib/client/run-state";
import { summarizeRuns } from "@/lib/client/run-state";
import { StatusBadge } from "@/components/status-badge";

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
    <div className="mb-6 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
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
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-muted"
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

export function PhaseIndicator({ phase }: { phase: ClaimRun["phase"] }) {
  const active = phase === "searching" || phase === "assessing";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${phase === "failed" ? "text-disputed" : "text-muted"}`}>
      {active && (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
      )}
      {phase === "queued" && <span className="h-2 w-2 rounded-full bg-border-strong" aria-hidden="true" />}
      {PHASE_LABEL[phase]}
    </span>
  );
}

/** Interim per-claim view: queries, retrieval failures, and sources found. */
export function RunSummary({ run, onRetry }: { run: ClaimRun; onRetry: () => void }) {
  return (
    <li className="animate-rise rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 font-medium leading-relaxed">{run.claim.text}</p>
        <PhaseIndicator phase={run.phase} />
      </div>
      {run.error && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-disputed-soft px-3 py-2 text-sm text-disputed">
          <span>{run.error.message} This is a retrieval problem, not a finding about the claim.</span>
          <button type="button" onClick={onRetry} className="rounded-md bg-surface px-2.5 py-1 font-semibold text-foreground shadow-sm">
            Retry this claim
          </button>
        </div>
      )}
      {run.assessment && (
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <StatusBadge status={run.assessment.status} />
          <p className="min-w-0 flex-1 text-sm leading-relaxed">{run.assessment.summary}</p>
        </div>
      )}
      {run.search && (
        <div className="mt-3 text-sm text-muted">
          <p>
            {run.search.sources.length} {run.search.sources.length === 1 ? "source" : "sources"} found from{" "}
            {run.search.queries.length} queries
            {run.search.failures.length > 0 && ` · ${run.search.failures.length} query failures`}
          </p>
          <ul className="mt-2 space-y-1">
            {run.search.sources.map((s) => (
              <li key={s.id} className="truncate">
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline">
                  {s.title}
                </a>{" "}
                <span className="text-subtle">· {s.retrievalStatus}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
