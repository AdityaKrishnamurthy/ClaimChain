# Implementation Log

Keep this file factual. Record only commands actually run and results actually observed.

## Status
- [x] Milestone 001 — Foundation and schemas
- [x] Milestone 002 — Claim extraction and review UI
- [ ] Milestone 003 — Search provider adapter and mock fixtures
- [ ] Milestone 004 — Evidence normalization and deduplication
- [ ] Milestone 005 — Claim assessment and evidence-ID validation
- [ ] Milestone 006 — Results UI and report export
- [ ] Milestone 007 — Security and failure handling
- [ ] Milestone 008 — End-to-end tests and demo polish

## Entry template
### YYYY-MM-DD — Plan NNN
- Files changed:
- Decisions:
- Commands run:
- Test/build outcomes:
- Manual checks:
- Known issues:
- Next step:

### 2026-10-29 — Plan 001 (Foundation, schemas, demo mode)
- Drift check: folder contained only planning docs; no package.json, source, routes, or git repo. No LLM/search API keys in the environment. Node v24.13.1, npm 11.8.0. Initialized git (`main`) and committed the docs as a baseline.
- Files changed: scaffolded Next.js 16.4.3 (App Router, TS, Tailwind v4, ESLint) via `create-next-app` in a scratch dir and copied in, excluding the template's README/AGENTS. Added `lib/config.ts`, `lib/schemas/{claim,source,assessment,api}.ts`, `lib/demo/fixtures.ts`, `components/{site-header,input-stage,claimchain-app}.tsx`, `app/{page,layout,globals.css}`, `.env.example`, `vitest.config.mts`, `tests/{setup,schemas.test}.ts`.
- Dependencies added: `zod` (runtime schemas); dev: `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/{react,user-event,jest-dom}`. `@types/node` bumped ^20 -> ^24 to satisfy vitest's peer range and match the Node 24 runtime.
- Decisions: added `id` to EvidenceExcerpt so assessments can cite excerpts; added optional `retrievalNote`, `independence`, `duplicateUrls`, `isDemoFixture`, `flags` to Source; Assessment carries `evidenceNotes` (per-excerpt stance + rationale) separate from verbatim excerpt text. Demo fixtures describe a fictional town on the reserved `.example` TLD. `typecheck` runs `next typegen` first because `LayoutProps` is a generated global.
- Commands run: `npm test` (19 passed), `npm run typecheck` (initially failed: `TS2304 Cannot find name 'LayoutProps'`; passed after adding `next typegen`), `npm run lint` (no output, clean), `npm run build` (success; `/` static), `next dev` smoke test via curl (page served with demo badge).
- Known issues: `next dev` appends a Next.js agent-rules block to AGENTS.md on every run; committed so the tree stays clean.
- Next step: Plan 002.

### 2026-10-29 — Plan 002 (Claim extraction and review)
- Drift check: Plan 001 schemas, page, and tests present; 19 tests passing before changes. No LLM key, so only the mock extractor is implemented.
- Files changed: `lib/providers/{errors,llm}.ts`, `lib/util/async.ts` (timeout + bounded retry), `lib/claims/extract.ts`, `lib/server/respond.ts` (size-capped JSON body, safe error responses), `lib/client/api.ts`, `app/api/claims/extract/route.ts`, `components/{stage-stepper,claim-review,claimchain-app}.tsx`, tests `extract.test.ts`, `extract-route.test.ts`, `claim-review.test.tsx`, `tests/setup.ts` (RTL cleanup).
- Decisions: the mock extractor is a deterministic sentence splitter + regex classifier (not an LLM), returns a JSON *string* so the parse/validate path is exercised. Malformed output gets one bounded retry (`LIMITS.llmMaxRetries`), then `EXTRACTION_MALFORMED`. Opinions/predictions/ambiguous claims are unselected by default. Users can edit, remove, add, and select claims. Research button is disabled with an explanation until Plan 003.
- Commands run: `npm test` (first run: 3 failed — "multiple elements found" because RTL auto-cleanup needs test globals; added explicit cleanup; rerun 44 passed), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success; `/api/claims/extract` dynamic).
- Known issues: sentence-level extraction is not truly atomic; compound sentences get a "consider splitting" note instead of being split automatically.
- Next step: Plan 003.
