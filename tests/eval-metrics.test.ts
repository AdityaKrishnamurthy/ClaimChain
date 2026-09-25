import { expect, it } from "vitest";
import { summarizeEvaluation } from "../scripts/eval-metrics";
import type { EvalResult } from "../scripts/eval";
import type { Assessment } from "@/lib/schemas/assessment";

it("keeps mixed and infrastructure errors distinct from FEVER verdicts", () => {
  const base = { elapsedMs: 10, llmCalls: 2 };
  const assessment = (status: Assessment["status"]): Assessment => ({
    claimId: "claim",
    status,
    summary: "Fixture",
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    contextualEvidenceIds: [],
    limitations: [],
    evidenceSufficiency: "low",
    needsMoreResearch: true,
    evidenceNotes: {},
  });
  const results: EvalResult[] = [
    { ...base, row: { id: 1, claim: "A", label: "SUPPORTS", gold: "Supported", evidencePages: [] }, assessment: assessment("Supported") },
    { ...base, row: { id: 2, claim: "B", label: "REFUTES", gold: "Disputed", evidencePages: [] }, assessment: assessment("Supported") },
    { ...base, row: { id: 3, claim: "C", label: "NOT ENOUGH INFO", gold: "Unverified", evidencePages: [] }, assessment: assessment("Mixed"), elapsedMs: 30 },
    { ...base, row: { id: 4, claim: "D", label: "NOT ENOUGH INFO", gold: "Unverified", evidencePages: [] }, error: { code: "RATE_LIMITED", message: "Wait and try again." }, elapsedMs: 50, llmCalls: 0 },
  ];
  const metrics = summarizeEvaluation(results);
  expect(metrics.agreement).toEqual({ numerator: 1, denominator: 4, value: 0.25 });
  expect(metrics.falseSupportedRate).toEqual({ numerator: 1, denominator: 3, value: 1 / 3 });
  expect(metrics.confusionMatrix.Unverified).toEqual({ Supported: 0, Disputed: 0, Unverified: 0, Mixed: 1, Error: 1 });
  expect(metrics.perClass.Supported.precision.value).toBe(0.5);
  expect(metrics.perClass.Disputed.precision.value).toBeNull();
  expect(metrics.perClass.Unverified.recall.value).toBe(0);
  expect(metrics.medianTimeMs).toBe(20);
  expect(metrics.llmCallsPerClaim.value).toBe(1.5);
  expect(metrics.failureExamples.map(({ id }) => id)).toEqual([2, 3, 4]);
});
