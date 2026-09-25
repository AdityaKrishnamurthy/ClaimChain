"use client";

import { EvidenceCard, SourceMeta } from "@/components/evidence-card";
import { PhaseIndicator } from "@/components/research-panel";
import { RetryCountdown } from "@/components/retry-countdown";
import { CheckabilityBadge } from "@/components/claim-review";
import { STATUS_STYLE, StatusBadge, SufficiencyMeter } from "@/components/status-badge";
import type { ClaimRun } from "@/lib/client/run-state";
import type { Source, Stance } from "@/lib/schemas/source";

type Pair = { excerpt: Source["excerpts"][number]; source: Source };

function group(sources: Source[]): Record<Stance, Pair[]> {
  const out: Record<Stance, Pair[]> = { supports: [], contradicts: [], contextual: [], unclear: [] };
  for (const source of sources) for (const excerpt of source.excerpts) out[excerpt.supports].push({ excerpt, source });
  return out;
}

function EvidenceColumn({ title, tone, items }: { title: string; tone: string; items: Pair[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="min-w-0">
      <h4 className={`mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider ${tone}`}>
        {title} <span className="rounded-full bg-surface-muted px-1.5 font-mono text-[11px] text-muted">{items.length}</span>
      </h4>
      <div className="space-y-4">
        {items.map(({ excerpt, source }) => (
          <EvidenceCard key={excerpt.id} excerpt={excerpt} source={source} />
        ))}
      </div>
    </section>
  );
}

export function ResultCard({ run, index, onRetry }: { run: ClaimRun; index: number; onRetry: () => void }) {
  const { assessment, search, error, phase } = run;
  const sources = run.sources ?? search?.sources ?? [];
  const busy = phase === "queued" || phase === "searching" || phase === "assessing";
  const byStance = group(assessment ? sources : []);
  const unused = sources.filter((s) => s.excerpts.length === 0);
  const partial = search?.researchStatus === "partial";
  const headingId = `claim-${run.claim.id}-heading`;

  return (
    <article aria-labelledby={headingId} aria-busy={busy} className="animate-rise overflow-hidden rounded-3xl border border-border bg-surface shadow-card-lg">
      <header className="flex flex-col gap-3 border-b border-border p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-subtle">Claim {index + 1}</span>
            {run.claim.checkability !== "checkable" && <CheckabilityBadge value={run.claim.checkability} />}
          </div>
          <h3 id={headingId} className="font-display text-2xl leading-snug font-medium sm:text-[1.7rem]">
            {run.claim.text}
          </h3>
        </div>
        <div className="shrink-0">{assessment ? <StatusBadge status={assessment.status} size="lg" /> : <PhaseIndicator phase={phase} />}</div>
      </header>

      <div className="space-y-6 p-6 sm:p-8">
        {busy && (
          <div className="space-y-3" aria-hidden="true">
            <div className="h-4 w-2/3 animate-pulse rounded bg-surface-muted" />
            <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-disputed/30 bg-disputed-soft p-4 text-sm">
            <p className="font-semibold text-disputed">
              {error.stage === "search" ? "Source retrieval failed" : "Evidence comparison failed"}
              {error.code === "RATE_LIMITED" && " — rate limited"}
              {error.code === "PROVIDER_TIMEOUT" && " — timed out"}
            </p>
            <p className="mt-1 text-foreground/80">
              {error.message} This is a technical problem, <strong>not a finding about the claim</strong>. Other claims are unaffected.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-lg bg-surface px-3 py-1.5 font-semibold text-foreground shadow-sm ring-1 ring-border hover:bg-surface-muted"
            >
              Retry this claim
            </button>
            {error.retryAt && <RetryCountdown retryAt={error.retryAt} />}
          </div>
        )}

        {assessment && (
          <div className={`rounded-2xl border p-5 ${STATUS_STYLE[assessment.status].className}`}>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-90">{STATUS_STYLE[assessment.status].blurb}</p>
            <p className="mt-2 text-[1.05rem] leading-relaxed text-foreground">{assessment.summary}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <SufficiencyMeter value={assessment.evidenceSufficiency} />
              {assessment.needsMoreResearch && <span className="text-xs font-medium text-muted">• Needs more research</span>}
            </div>
          </div>
        )}

        {partial && !error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mixed/30 bg-mixed-soft px-4 py-3 text-sm">
            <p>
              <strong className="text-mixed">Partial results.</strong> {search!.failures.length} of {search!.queries.length} searches failed, so
              evidence may be incomplete.
            </p>
            <button type="button" onClick={onRetry} disabled={busy} className="rounded-lg bg-surface px-3 py-1 font-semibold shadow-sm ring-1 ring-border">
              Retry research
            </button>
          </div>
        )}

        {assessment && (
          <>
            {(byStance.supports.length > 0 || byStance.contradicts.length > 0) && (
              <div className={`grid gap-6 ${byStance.supports.length && byStance.contradicts.length ? "md:grid-cols-2" : ""}`}>
                <EvidenceColumn title="Supporting" tone="text-supported" items={byStance.supports} />
                <EvidenceColumn title="Contradicting" tone="text-disputed" items={byStance.contradicts} />
              </div>
            )}
            <EvidenceColumn title="Context" tone="text-unverified" items={[...byStance.contextual, ...byStance.unclear]} />
            {sources.length === 0 && (
              <p className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted">
                No usable source was found for this claim. That is a gap in the search, not evidence that the claim is false.
              </p>
            )}
          </>
        )}

        {unused.length > 0 && !busy && (
          <section aria-label="Other sources checked">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-subtle">Other sources checked · no excerpt used</h4>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {unused.map((s) => (
                <li key={s.id} className="p-3">
                  <SourceMeta source={s} compact />
                  <p className="mt-1.5 text-xs text-muted">
                    {s.retrievalNote ?? "No sentence in this source was relevant enough to quote."}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {assessment && assessment.limitations.length > 0 && (
          <section aria-label="Limitations" className="rounded-xl bg-surface-muted/70 p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Limitations &amp; caveats</h4>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-subtle">
              {assessment.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </section>
        )}

        {search && (
          <details className="text-sm text-muted">
            <summary className="cursor-pointer select-none font-medium hover:text-foreground">
              Search queries used ({search.queries.length})
            </summary>
            <ul className="mt-2 space-y-1 pl-1">
              {search.queries.map((q) => {
                const failed = search.failures.find((f) => f.query === q);
                return (
                  <li key={q} className="font-mono text-xs">
                    {failed ? <span className="text-disputed">✕ </span> : <span className="text-supported">✓ </span>}
                    {q}
                    {failed && <span className="text-disputed"> — {failed.code}</span>}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </div>
    </article>
  );
}
