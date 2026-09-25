# Plan 011 — Accuracy evaluation on a labelled claim set

## Goal
Turn "it works" into a **measured result** for the AI/ML resume: how often ClaimChain's verdicts agree with human labels, and how often it wrongly marks something Supported.

## Drift check
```bash
git log --oneline -3; npm run check
```

## Scope
- Build `eval/claims.jsonl`: ~100 claims with gold labels, drawn from **FEVER** (Wikipedia-based, labels SUPPORTS / REFUTES / NOT ENOUGH INFO) so the gold standard matches ClaimChain's Wikipedia search. Map: SUPPORTS → Supported, REFUTES → Disputed, NEI → Unverified (document that Mixed has no FEVER equivalent; count Mixed separately).
- `npm run eval` (script under `scripts/eval.ts`): runs the live pipeline on each claim with pacing and caching, saves raw outputs to `eval/results/<date>.jsonl` (git-ignored or small enough to commit).
- Metrics: overall agreement, per-class precision/recall, confusion matrix, **false-Supported rate** (the most harmful error), average sources cited, median time per claim, LLM calls per claim.
- Error analysis: 10 failure examples with causes (search miss, excerpt mismatch, model misjudgment).
- `docs/evaluation.md` + README "Evaluation" section with the numbers and their limits (100 claims, Wikipedia-only).

## Steps
1. Labelled set → `Add FEVER-based labelled claim set for evaluation`
2. Eval runner → `Add evaluation runner for the live research pipeline`
3. Metrics + error analysis → `Report agreement, confusion matrix and failure cases`

## Acceptance criteria
- Reproducible `npm run eval` producing the metrics file; numbers recorded exactly, including weak spots.

## Verification
```bash
npm run eval -- --limit 100
```

## Completion record
- Status: Partial. The verified sample, runner, and metrics code are ready. The live benchmark and manual failure analysis require runtime credentials.
- Drift check: npm run check passed typecheck, lint, and 228 tests in 15 files.
- Verification: npm run eval -- --limit 100 --validate reported 100 claims, with 34 Supported, 33 Disputed, and 33 Unverified. Final npm run check passed typecheck, lint, and 229 tests in 16 files.
- Live verification: npm run eval -- --limit 100 exited 1: Set these variables in the process environment before running live evaluation: GROQ_API_KEY, WIKIMEDIA_CONTACT.
- Agreement / false-Supported rate: Pending the live benchmark.
- Commits: Add FEVER-based labelled claim set for evaluation (5696d56); Add evaluation runner for the live research pipeline (c71e904); Report agreement, confusion matrix and failure cases.
