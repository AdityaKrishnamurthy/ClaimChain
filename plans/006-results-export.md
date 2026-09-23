# Plan 006 — Results UI and Report Export

## Goal
Present claim-level assessments with clear evidence and exportable reports.

## Drift check
Confirm assessment schema and UI state model are stable. Do not invent ratings or source metadata for visual polish.

## Tasks
1. Build claim result cards with status, summary, evidence sufficiency, limitations, and source links.
2. Display supporting, contradicting, and contextual evidence distinctly.
3. Show publication dates only when provided and clearly label snippet-only retrieval.
4. Add claim-level retry for failed research.
5. Add Markdown export/copy with statuses, links, excerpts, and caveats.
6. Add responsive layout and loading/empty/partial/error states.

## Acceptance criteria
- User can trace every assessment to source evidence.
- Export contains all displayed results and caveats.
- Partial results remain usable if a source fails.
- Mobile layout is usable and keyboard controls are accessible.
