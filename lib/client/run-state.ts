import type { Assessment } from "@/lib/schemas/assessment";
import type { ErrorCode, SearchResponse } from "@/lib/schemas/api";
import type { Claim } from "@/lib/schemas/claim";
import type { Source } from "@/lib/schemas/source";

export type RunPhase = "queued" | "searching" | "assessing" | "done" | "failed";

/** Client-side research state for one claim. Held in memory only. */
export interface ClaimRun {
  claim: Claim;
  phase: RunPhase;
  search?: SearchResponse;
  sources?: Source[];
  assessment?: Assessment;
  error?: {
    code: ErrorCode | "NETWORK";
    message: string;
    retryAfterMs?: number;
    /** Epoch ms when the provider said a retry should work; drives the countdown. */
    retryAt?: number;
    stage: "search" | "assess";
  };
}

export function summarizeRuns(runs: ClaimRun[]) {
  const finished = runs.filter((r) => r.phase === "done" || r.phase === "failed").length;
  const failed = runs.filter((r) => r.phase === "failed").length;
  const partial = runs.filter((r) => r.phase === "done" && r.search?.researchStatus === "partial").length;
  return { total: runs.length, finished, failed, partial, busy: finished < runs.length };
}
