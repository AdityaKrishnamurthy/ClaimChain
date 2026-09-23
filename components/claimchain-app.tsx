"use client";

import { useCallback, useState } from "react";
import { ClaimReview, type ReviewClaim, toClaim, toReviewClaims } from "@/components/claim-review";
import { DemoControls } from "@/components/demo-controls";
import { InputStage, validateInputLocally } from "@/components/input-stage";
import { ResearchProgress, RunSummary } from "@/components/research-panel";
import { StageStepper } from "@/components/stage-stepper";
import { assessClaimRequest, ClientApiError, extractClaimsRequest, searchClaimRequest } from "@/lib/client/api";
import { type ClaimRun, summarizeRuns } from "@/lib/client/run-state";
import type { Simulation } from "@/lib/providers/search";
import type { Claim } from "@/lib/schemas/claim";

type Stage = "input" | "review" | "research";

const CONCURRENCY = 2;

function toRunError(err: unknown, stage: "search" | "assess"): ClaimRun["error"] {
  if (err instanceof ClientApiError) return { code: err.code, message: err.message, retryAfterMs: err.retryAfterMs, stage };
  return { code: "INTERNAL", message: "Research failed unexpectedly.", stage };
}

export function ClaimChainApp({ mode }: { mode: string }) {
  const [stage, setStage] = useState<Stage>("input");
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string>();
  const [extracting, setExtracting] = useState(false);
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
        const search = await searchClaimRequest(claim, sim);
        if (search.researchStatus === "failed") {
          const first = search.failures[0];
          patchRun(claim.id, {
            phase: "failed",
            search,
            error: { code: first?.code ?? "PROVIDER_ERROR", message: first?.message ?? "All searches failed.", retryAfterMs: first?.retryAfterMs, stage: "search" },
          });
          return;
        }
        patchRun(claim.id, { phase: "assessing", search, sources: search.sources });
        try {
          const { assessment, sources } = await assessClaimRequest(claim, search);
          patchRun(claim.id, { phase: "done", assessment, sources });
        } catch (err) {
          // Keep the retrieved sources visible; only the assessment step failed.
          patchRun(claim.id, { phase: "failed", error: toRunError(err, "assess") });
        }
      } catch (err) {
        patchRun(claim.id, { phase: "failed", error: toRunError(err, "search") });
      }
    },
    [patchRun],
  );

  async function handleExtract() {
    const localError = validateInputLocally(text);
    setInputError(localError);
    if (localError) return;
    setExtracting(true);
    try {
      const res = await extractClaimsRequest(text);
      setClaims(toReviewClaims(res.claims));
      setStage("review");
    } catch (err) {
      setInputError(err instanceof ClientApiError ? err.message : "Claim extraction failed unexpectedly.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleResearch() {
    const selected: Claim[] = claims
      .filter((c) => c.selected && c.text.trim())
      .map(toClaim);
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
        <InputStage text={text} onTextChange={setText} onSubmit={handleExtract} busy={extracting} error={inputError} isDemo={isDemo} />
      )}
      {stage === "review" && (
        <>
          <ClaimReview claims={claims} onChange={setClaims} onBack={() => setStage("input")} onResearch={handleResearch} />
          {isDemo && <DemoControls value={simulate} onChange={setSimulate} />}
        </>
      )}
      {stage === "research" && (
        <section aria-labelledby="research-heading" className="animate-rise">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 id="research-heading" className="font-display text-3xl font-semibold tracking-tight">
              Research
            </h2>
            <button
              type="button"
              onClick={() => setStage("review")}
              disabled={busy}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
            >
              ← Back to claims
            </button>
          </div>
          <ResearchProgress runs={runs} />
          <ul className="space-y-3">
            {runs.map((run) => (
              <RunSummary key={run.claim.id} run={run} onRetry={() => runClaim(run.claim, "none")} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
