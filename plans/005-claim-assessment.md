# Plan 005 — Evidence-Grounded Claim Assessment

## Goal
Assess each claim using only normalized evidence, with explicit support/contradiction and limitations.

## Drift check
Verify source IDs and evidence excerpts are stable and tests pass. Ensure the assessor can only reference supplied evidence IDs.

## Tasks
1. Implement assessor adapter with strict JSON schema.
2. Require status, summary, supporting IDs, contradicting IDs, contextual IDs, limitations, evidence sufficiency, and needsMoreResearch.
3. Validate every referenced ID exists.
4. Force `Unverified` if no usable evidence exists or retrieval failed completely.
5. Ensure material disagreement yields `Mixed` where appropriate.
6. Keep evidence sufficiency separate from probability of truth.
7. Add deterministic tests for all four statuses and invalid evidence IDs.

## Acceptance criteria
- No assessment can cite a nonexistent evidence ID.
- No evidence means Unverified, not Disputed.
- Conflicting evidence is visible.
- Wording says “sources reviewed” rather than “proven true.”
- Malformed model output is handled safely.
