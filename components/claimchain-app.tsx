"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ClaimReview, type ReviewClaim, toClaim, toReviewClaims } from "@/components/claim-review";
import { DemoControls } from "@/components/demo-controls";
import { InputStage, validateInputLocally } from "@/components/input-stage";
import { QuickCheck } from "@/components/quick-check";
import { ReportActions } from "@/components/report-actions";
import { ResearchProgress, StatusOverview } from "@/components/research-panel";
import { ResultCard } from "@/components/result-card";
import { buildMarkdownReport } from "@/lib/report/markdown";
import { StageStepper } from "@/components/stage-stepper";
import { assessClaimRequest, ClientApiError, extractClaimsRequest, searchClaimRequest } from "@/lib/client/api";
import { type ClaimRun, summarizeRuns } from "@/lib/client/run-state";
import type { Simulation } from "@/lib/providers/search";
import type { Claim } from "@/lib/schemas/claim";

type Stage = "input" | "review" | "research";

const CONCURRENCY = 2;

const retryAt = (retryAfterMs?: number) => (retryAfterMs ? Date.now() + retryAfterMs : undefined);

function toRunError(err: unknown, stage: "search" | "assess"): ClaimRun["error"] {
  if (err instanceof ClientApiError) {
    return { code: err.code, message: err.message, retryAfterMs: err.retryAfterMs, retryAt: retryAt(err.retryAfterMs), stage };
  }
  return { code: "INTERNAL", message: "Research failed unexpectedly.", stage };
}

function DemoLink() {
  return (
    <Link href="/?demo=1" prefetch={false} className="mb-4 inline-block font-semibold text-accent underline">
      Try the synthetic demo article
    </Link>
  );
}

export function ClaimChainApp({ mode, demo = false }: { mode: string; demo?: boolean }) {
  const [stage, setStage] = useState<Stage>("input");
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string>();
  const [inputBudgetExhausted, setInputBudgetExhausted] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractNotice, setExtractNotice] = useState<string>();
  const [claims, setClaims] = useState<ReviewClaim[]>([]);
  const [runs, setRuns] = useState<ClaimRun[]>([]);
  const [simulate, setSimulate] = useState<Simulation>("none");
  const isDemo = mode === "mock";

  const patchRun = useCallback((id: string, patch: Partial<ClaimRun>) => {
    setRuns((prev) => prev.map((r) => (r.claim.id === id ? { ...r, ...patch } : r)));
  }, []);

  const runClaim = useCallback(
    async (claim: Claim, sim: Simulation) => {
      patchRun(claim.id, { phase: "searching", error: undefined, search: undefined, sources: undefined, assessment: undefined });
      try {
        const search = await searchClaimRequest(claim, sim, demo);
        if (search.researchStatus === "failed") {
          const first = search.failures[0];
          patchRun(claim.id, {
            phase: "failed",
            search,
            error: { code: first?.code ?? "PROVIDER_ERROR", message: first?.message ?? "All searches failed.", retryAfterMs: first?.retryAfterMs, retryAt: retryAt(first?.retryAfterMs), stage: "search" },
          });
          return;
        }
        patchRun(claim.id, { phase: "assessing", search, sources: search.sources });
        try {
          const { assessment, sources } = await assessClaimRequest(claim, search, demo);
          patchRun(claim.id, { phase: "done", assessment, sources });
        } catch (err) {
          // Keep the retrieved sources visible; only the assessment step failed.
          patchRun(claim.id, { phase: "failed", error: toRunError(err, "assess") });
        }
      } catch (err) {
        patchRun(claim.id, { phase: "failed", error: toRunError(err, "search") });
      }
    },
    [demo, patchRun],
  );

  async function handleExtract() {
    const localError = validateInputLocally(text);
    setInputError(localError);
    setInputBudgetExhausted(false);
    if (localError) return;
    setExtracting(true);
    try {
      const res = await extractClaimsRequest(text, demo);
      setClaims(toReviewClaims(res.claims));
      setExtractNotice(res.notice);
      setStage("review");
    } catch (err) {
      setInputBudgetExhausted(err instanceof ClientApiError && err.code === "BUDGET_EXHAUSTED");
      setInputError(err instanceof ClientApiError ? err.message : "Claim extraction failed unexpectedly.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleResearch() {
    await research(claims.filter((c) => c.selected && c.text.trim()).map(toClaim));
  }

  /** Skips extraction and review: researches exactly the sentence the user typed. */
  async function handleCheckOne(claimText: string) {
    const claim: Claim = { id: "q1", text: claimText.trim(), checkability: "checkable" };
    setClaims(toReviewClaims([claim]));
    setExtractNotice(undefined);
    await research([claim]);
  }

  async function research(selected: Claim[]) {
    const sim = simulate;
    setSimulate("none");
    setRuns(selected.map((claim) => ({ claim, phase: "queued" })));
    setStage("research");
    const queue = [...selected];
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) await runClaim(next, sim);
      }),
    );
  }

  const { busy } = summarizeRuns(runs);
  const stepIndex = stage === "input" ? 0 : stage === "review" ? 1 : busy ? 2 : 3;

  return (
    <>
      <StageStepper current={stepIndex} />
      {stage === "input" && (
        <>
          <InputStage text={text} onTextChange={setText} onSubmit={handleExtract} busy={extracting} error={inputError} isDemo={isDemo} />
          {inputBudgetExhausted && <DemoLink />}
          <QuickCheck onCheck={handleCheckOne} disabled={extracting} />
        </>
      )}
      {stage === "review" && (
        <>
          {extractNotice && (
            <p role="status" className="mb-6 rounded-2xl border border-mixed/30 bg-mixed-soft px-5 py-4 text-[0.95rem] text-foreground">
              <strong className="text-mixed">Basic extraction used.</strong> {extractNotice}
            </p>
          )}
          <ClaimReview claims={claims} onChange={setClaims} onBack={() => setStage("input")} onResearch={handleResearch} />
          {isDemo && <DemoControls value={simulate} onChange={setSimulate} />}
        </>
      )}
      {stage === "research" && (
        <section aria-labelledby="research-heading" className="animate-rise">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <h2 id="research-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                {busy ? "Researching claims" : "Evidence report"}
              </h2>
              <p className="mt-3 text-lg leading-relaxed text-muted">
                Each status reflects only the sources reviewed below. Quotes are verbatim; the short readings beside them are
                ClaimChain&apos;s interpretation.
              </p>
            </div>
            <ReportActions buildReport={() => buildMarkdownReport(runs, { mode, generatedAt: new Date() })} disabled={busy} />
          </div>
          {isDemo && (
            <p className="mb-4 rounded-xl border border-demo/25 bg-demo-soft px-4 py-2.5 text-sm text-demo">
              <strong>Demo mode:</strong> every source below is a synthetic fixture about a fictional town. Links use the reserved
              <code className="mx-1 font-mono">.example</code>domain and do not resolve.
            </p>
          )}
          {runs.some((run) => run.error?.code === "BUDGET_EXHAUSTED") && <DemoLink />}
          <div className="space-y-6">
            {busy ? <ResearchProgress runs={runs} /> : <StatusOverview runs={runs} />}
            {runs.map((run, i) => (
              <ResultCard key={run.claim.id} run={run} index={i} onRetry={() => runClaim(run.claim, "none")} />
            ))}
          </div>
          <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-border pt-6">
            <button
              type="button"
              onClick={() => setStage("review")}
              disabled={busy}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
            >
              ← Back to claims
            </button>
            <button
              type="button"
              onClick={() => {
                setRuns([]);
                setClaims([]);
                setText("");
                setStage("input");
              }}
              disabled={busy}
              className="rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-muted disabled:opacity-50"
            >
              Start a new analysis
            </button>
          </div>
        </section>
      )}
    </>
  );
}
