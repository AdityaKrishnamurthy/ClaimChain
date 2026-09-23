# Plan 002 — Claim Extraction and User Review

## Goal
Allow users to paste text, extract checkable claims, and edit the claim list before research.

## Drift check
Confirm Plan 001 schemas, routes, and UI exist and pass tests. If not, stop and fix the earlier milestone first.

## Tasks
1. Add text input with length limits and validation.
2. Add an LLM adapter interface and deterministic mock extractor.
3. Extract short atomic claims with checkability category and optional note.
4. Validate model output with runtime schemas; handle malformed output.
5. Build claim review UI to edit, remove, and select claims.
6. Add loading, empty, and error states.

## Acceptance criteria
- Empty/oversized input is rejected clearly.
- User can edit and remove claims.
- Opinions, predictions, and ambiguous claims are not forced into factual verdicts.
- Mock mode works without API credentials.
- Tests cover malformed output and claim editing.
