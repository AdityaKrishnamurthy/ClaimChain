# Implementation Log

Keep this file factual. Record only commands actually run and results actually observed.

## Status
- [x] Milestone 001 — Foundation and schemas
- [x] Milestone 002 — Claim extraction and review UI
- [x] Milestone 003 — Search provider adapter and mock fixtures
- [x] Milestone 004 — Evidence normalization and deduplication
- [x] Milestone 005 — Claim assessment and evidence-ID validation
- [x] Milestone 006 — Results UI and report export
- [x] Milestone 007 — Security and failure handling
- [x] Milestone 008 — End-to-end tests and demo polish
- [x] Milestone 009 — Live research: Wikipedia search + Groq (openai/gpt-oss-120b) extraction and assessment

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

### 2026-10-29 — Plan 003 (Search provider adapter)
- Drift check: Plan 002 complete, 44 tests passing. No search API credentials in the environment; no paid service signed up. Task 3 (real search adapter) skipped — its precondition (existing key + user approval) is not met. Deferred to Plan 009.
- Files changed: `lib/providers/search.ts` (SearchProvider interface, fixture-backed MockSearchProvider with demo-only failure simulation), `lib/research/{queries,sanitize,normalize,run-search}.ts`, `app/api/research/search/route.ts`, `lib/client/{api,run-state}.ts`, `components/{research-panel,demo-controls,claimchain-app,claim-review}.tsx`, tests `search.test.ts`, `search-route.test.ts`.
- Decisions: 2–4 deterministic queries per claim; per-query timeout (8s) and max 2 retries; a rate limit with Retry-After above 2s is surfaced instead of waited on, and remaining queries are skipped; results capped at 5/query and 6/claim; research status is complete/partial/failed. Normalization never invents titles/dates/publishers (missing title shows "Untitled page (host)"). Page content stays server-side; only metadata/snippets go to the client. Failure simulation is honoured only in mock mode and applies to one run.
- Commands run: `npm test` (first run: 2 failed — a test bug in my fake provider, and a real time-zone bug where "March 4, 2023" normalized to 2023-03-03 in UTC+5:30; both fixed; rerun 68 passed), `npm run typecheck` (one TS2345 narrowing error, fixed), `npm run lint` (2 unused-var warnings, fixed by refactor), `npm run build` (success).
- Known issues: excerpts and canonical/syndication dedupe come in Plan 004; the interim research view lists source titles only.
- Next step: Plan 004.

### 2026-10-29 — Plan 004 (Evidence normalization and deduplication)
- Drift check: Source schema and SearchProvider contract stable; 68 tests passing before changes.
- Files changed: `lib/research/{dedupe-sources,excerpts,injection,validate-url,safe-fetch}.ts`, `lib/research/run-search.ts` (pipeline: normalize -> canonical dedupe -> cap -> optional safe page fetch -> excerpts -> independence groups), `lib/schemas/source.ts` (excerpt `origin`), `lib/demo/fixtures.ts` (tracking-param duplicate of the council minutes), tests `evidence.test.ts`, `url-safety.test.ts`, `schemas.test.ts` update.
- Decisions: excerpts are whole verbatim sentences chosen by keyword overlap and re-checked with `isGroundedExcerpt`; instruction-like sentences are never excerpts and the source gets an `instruction_like_text` flag. Snippet-only excerpts are marked `origin: "provider_snippet"`. Near-duplicates use 5-word-shingle Jaccard >= 0.6 with a 12-word minimum; grouped sources are "syndicated", all others "unknown" (no copying detected does not prove independence). SSRF: http/https only, ports 80/443, no credentials, blocks localhost/.local/.internal/single-label hosts and private/reserved IPv4/IPv6 (incl. mapped/NAT64/6to4/Teredo) via `node:net` BlockList, DNS-resolved addresses all checked, redirects manual and revalidated each hop (max 3), text content-types only, 1 MB streaming cap, 8 s timeout. The fetcher is wired as an optional `fetchPage` hook; mock mode does not fetch anything.
- Commands run: `npm test` (first run: 1 failed — real bug, trailing slash not stripped when a query string was present; fixed; rerun 135 passed), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success).
- Known issues: DNS-rebinding TOCTOU — `fetch` re-resolves after validation; closing it needs an IP-pinned dispatcher (undici `Agent` with custom `lookup`), which would add a dependency. Documented in `safe-fetch.ts`.
- Next step: Plan 005.

### 2026-10-29 — Plan 005 (Evidence-grounded claim assessment)
- Drift check: source/excerpt IDs deterministic (`<claim>-s<n>#e<m>`); 135 tests passing before changes.
- Files changed: `lib/providers/llm.ts` (ClaimAssessorModel, `buildAssessorPrompt` for a future live model, MockClaimAssessor using fixture stance hints), `lib/research/assess-claim.ts`, `app/api/claims/assess/route.ts`, `lib/schemas/api.ts` (`queriesRun`), `lib/client/api.ts`, `components/{status-badge,research-panel,claimchain-app}.tsx`, `lib/research/excerpts.ts`, `tests/assessment.test.ts`.
- Decisions: the model proposes and deterministic rules enforce. No usable evidence -> Unverified without a model call. Unknown evidence IDs are discarded with a visible limitation. Status must be consistent with cited evidence (both sides -> Mixed; one side -> that verdict or Unverified; otherwise rule status + limitation). Non-checkable claims are always Unverified. Sufficiency is capped by independent-group count (syndicated copies count once), Mixed/Unverified/snippet-only cap at moderate. Overclaiming summaries ("proven", "is true") are replaced with templated wording. System limitations disclose failed queries, inaccessible sources, syndication, snippet-only evidence, instruction-like text, and demo mode.
- Commands run: `npm test` (first run: 1 failed — library claim had 3 supporting excerpts not 4; investigation showed the splitter treated "p.m." as an abbreviation and a weakly relevant sentence was excerpted. Fixed both: removed a.m/p.m from abbreviations; excerpt relevance now needs >=30% of claim keywords (min 2). Rerun 153 passed), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success).
- Known issues: the assess route trusts client-supplied sources/excerpts (no server-side session to re-check grounding against page text); acceptable for a single-user, no-persistence MVP. Mock assessor stances are pre-written fixture annotations, not model output.
- Next step: Plan 006.

### 2026-10-29 — Plan 006 (Results UI and report export)
- Drift check: Assessment schema and ClaimRun state model stable; 153 tests passing before changes.
- Files changed: `lib/report/markdown.ts`, `components/{evidence-card,result-card,report-actions,research-panel,claimchain-app}.tsx`, tests `helpers.ts`, `report.test.ts`, `results-ui.test.tsx`.
- Decisions: verbatim quotes (serif, quote bar coloured by stance, "Verbatim from source/search snippet") are visually separated from ClaimChain's generated reading. Dates render only when present ("Date unavailable" otherwise). Chips for full page / snippet only / synthetic demo source / shared text counted once / duplicate URL merged / instruction-like text ignored. Mixed results show Supporting and Contradicting side by side on desktop, stacked on mobile. Failed claims show "Not assessed" with a claim-level retry and are never given a status; partial research shows a retry. Status overview counts claims per status. Export is client-side (copy with clipboard fallback, or download .md); report escapes untrusted text, links only http(s) URLs, and includes failed claims, caveats, queries, and the demo banner.
- Commands run: `npm test` (first run: 2 failed — a real bug where `encodeURIComponent` left `)` unencoded and could break Markdown links, fixed with an explicit map; and a test matching duplicate caveat text, fixed; rerun 166 passed), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success). HTTP smoke test against `next dev`: extract -> 6 claims; search+assess -> Supported/strong (4 sources), Disputed/strong (3), Mixed/moderate (3), Unverified/low (0); simulated rate limit -> `failed RATE_LIMITED`.
- Manual checks: visual/responsive check in a browser NOT done — the Claude in Chrome extension was not connected. Layout uses responsive Tailwind breakpoints but has not been inspected by eye.
- Next step: Plan 007.

### 2026-10-29 — Plan 007 (Security, privacy, failure handling)
- Drift check / audit (commands: greps over `app components lib`, `git grep` for key patterns, zod probe): no `dangerouslySetInnerHTML`/`innerHTML`; one log line (error *name* only); no `process.env` reads; one client `fetch` (same-origin API); no storage/persistence; retries hard-capped at 5 (configured 1–2); no secrets in tracked files. Gaps found: (1) `z.string().url()` accepts `javascript:`/`data:`/`file:` URLs, and the assess route echoes client-supplied sources back for rendering; (2) `readJsonBody` buffered whole chunked bodies before checking size; (3) no security headers; (4) no limit on our own API.
- Files changed: `lib/schemas/source.ts` (`HttpUrlSchema`), `lib/server/respond.ts` (streaming capped body read, `rateLimitResponse`), `lib/server/rate-limit.ts`, all three API routes (rate-limit guard), `next.config.ts` (nosniff, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, Permissions-Policy, `poweredByHeader: false`), `tests/security.test.ts`.
- Decisions: in-memory fixed-window limiter, 60 req/min per client key, bounded key map; keys come from `x-forwarded-for`, which is spoofable without a trusted proxy (documented). No CSP yet: Next's inline bootstrap scripts need a nonce setup — left as a known gap rather than shipping `unsafe-inline`.
- Commands run: `npm test` (180 passed, first run), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success), grep of `.next/static` for key names / `node:dns` / `BlockList` (none found), `curl -sI` against `next dev` (all four headers present, no `X-Powered-By`).
- Tests added: javascript:/data:/file:/credential URLs rejected (schema + assess route 400); chunked oversize body stops after <20 chunks; limiter allow/deny/reset/eviction; route returns 429 + Retry-After; injected instructions in user text become an ordinary claim; a model that "obeys" an injection cannot produce Supported without evidence, and cannot hide contradicting evidence (-> Mixed); full route flow logs no user text or source content; provider/internal error details never reach responses or logs; security headers present.
- Known gaps: DNS-rebinding TOCTOU in `safeFetch` (from Plan 004); no CSP; rate limiter is per-process and header-keyed.
- Next step: Plan 008.

### 2026-10-29 — Plan 008 (End-to-end tests and demo readiness)
- Drift check: unfinished acceptance items found — no full UI flow test, failure/retry flow not tested through the app, README still the starter-kit text, manual responsive check not done.
- Files changed: `tests/e2e-flow.test.tsx` (renders the real `ClaimChainApp` with `fetch` dispatched into the real route handlers), `README.md` (setup, commands, demo-mode explanation, expected outcomes, architecture, safety, limitations), `DEMO_SCRIPT.md` (click path). No application code changed.
- E2E coverage: empty submit rejected with no request; demo article -> 6 claims (opinion/prediction unselected); claim 1 edited and the edited text is what gets searched; Supported/Disputed/Mixed/Unverified on the right cards; verbatim fixture evidence rendered; Markdown copied with all statuses, a working fixture URL, and caveats. Rate-limit simulation -> 4 "not a finding" alerts, zero assess calls, retrying one claim makes exactly one search + one assess call and leaves the other three failed. Partial simulation -> 4 "Partial results" banners and a failed-query limitation.
- Commands run: `npx vitest run tests/e2e-flow.test.tsx` (first run: 3 failed — all test-assertion errors: expected `\.` escaping that `escapeMd` doesn't do; matched "Disputed" in the overview tiles rather than the card; regex skipped "of 4" in the limitation text. Fixed assertions; app unchanged), `npm test` (183 passed), `npm run typecheck` (pass), `npm run lint` (clean), `npm run build` (success), `next start` smoke test (page 200; empty extract -> 400 INVALID_INPUT).
- Manual checks: responsive/visual check in a browser NOT performed — the Claude in Chrome extension was not connected (tried twice). Needs a human look at desktop and ~375px widths.
- TEST_MATRIX: T01–T22 each have at least one automated test (see `tests/`).
- Known issues: see README "Known limitations".
- Next step: Plan 009 requires user decisions (search provider, cost approval, API key) before any work.

### 2026-10-30 — UI polish: theme toggle, branding, larger layout (user request, outside numbered plans)
- Request: add a light/dark toggle (light by default), remove the Next.js logo from the favicon and the bottom-left corner, and make the UI larger and more polished.
- Files changed: `components/theme-toggle.tsx` (new), `app/layout.tsx` (pre-paint theme script, `suppressHydrationWarning` on `<html>`), `app/globals.css` (dark tokens only under `[data-theme="dark"]`, Tailwind `dark:` variant bound to the attribute, card shadows, hero glow, base font 17px), `app/icon.svg` (new ClaimChain favicon; `app/favicon.ico` removed — it was the create-next-app default), `next.config.ts` (`devIndicators: false` hides the dev-tools badge), header/page/input/stepper/review/research/result/evidence/status/report/demo components (larger type and spacing, wider max-w-6xl column, 3-step hero), `tests/theme.test.tsx`.
- Decisions: light is the default regardless of OS preference; a dark choice is saved in localStorage and applied by an inline script before first paint (no flash). The toggle renders its icon only after hydration (useSyncExternalStore with a null server snapshot). No new dependencies.
- Commands run: `npm run check` (typecheck pass, lint clean, 14 files / 185 tests passed), `npm run build` (success; `/icon.svg` route generated), `next start` + curl: `<link rel="icon" href="/icon.svg…">` present, `/favicon.ico` 404, theme script inlined, compiled CSS contains `[data-theme=dark]` rules.
- Manual checks: visual check in a browser NOT performed — the Claude in Chrome extension is still not connected.

### 2026-10-30 — Plan 009 (Live research: Wikipedia + Groq)
- Approval: the user chose the Wikipedia API (free, no key) for search and supplied a Groq API key, asking for the best available model. Key stored only in `.env.local` (gitignored, verified with `git check-ignore`); not in code, commits, logs, or the client bundle (grep of `.next/static` and tracked files: clean).
- Model choice: listed the models available to the key via `GET /openai/v1/models`; chose `openai/gpt-oss-120b` (largest general-purpose model, 131k context, JSON mode). Overridable with `GROQ_MODEL`.
- Files changed: `lib/config.ts` (env-driven `getProviderSettings`, mode `mock|live`, excerpts per source 2→3, source text cap 20k→150k chars for long articles, search timeout 8s→15s), `lib/providers/wikipedia.ts` (search + article fetcher restricted to en.wikipedia.org article URLs; pacing ≤2 concurrent / 350 ms spacing; honours Retry-After ≤10 s once; 1 h response cache; User-Agent with optional `WIKIMEDIA_CONTACT`), `lib/providers/groq.ts` (JSON-mode chat; 401/403→config, 429→rate_limited, 400→malformed; key never in errors), `lib/providers/registry.ts` (factories + provider caveats; moved out of llm.ts/search.ts to avoid an import cycle), `lib/providers/llm.ts` (extractor prompt producing self-contained claims; stricter assessor rules for "contradicts" and "Mixed"), `lib/research/excerpts.ts` (light stemming; numeric matches weigh double), three API routes, header "Live research" badge, `.env.example`, `README.md`, `vitest.config.mts` (excludes `tests/live`), `vitest.live.config.mts`, `package.json` (`test:live`), tests `live-providers.test.ts` (21, stubbed fetch) and `tests/live/live-research.test.ts` (opt-in).
- Manual review set (live, against `next dev`): before fixes — "Apollo 11 landed July 20, 1969" came back Mixed because the model called "missions spanned a 41-month period starting 20 July 1969" a contradiction, and excerpting missed the article's landing sentence ("landing" ≠ "landed"); "Taj Mahal was originally the Hindu temple Tejo Mahalaya" came back Disputed but cited an unrelated market name while labelling the Supreme Court dismissals "contextual". After prompt and excerpt fixes: Apollo landing → Supported; "Apollo 11 launched July 18, 1969" → Disputed (cites "July 16"); Taj Mahal → Disputed (cites the Supreme Court dismissals). Vague claim "The mission launched…" is now extracted as "The Apollo 11 mission launched…".
- Misses / known issues: (1) Without `WIKIMEDIA_CONTACT`, Wikimedia treats ClaimChain as "unidentified" (10 req/min) — a 6-claim article exceeds it and later claims fail with RATE_LIMITED (reported as a retrieval failure, never a verdict). Needs the user's contact email/URL. (2) Wikipedia is weak on breaking news and recent viral posts; a news search provider (keyed) would be needed. (3) GDELT's free news API was tested and rejected: it allows one request per 5 seconds. (4) The static home page reads the provider mode at build time, so rebuild after changing `.env.local`.
- Commands run: `npm run check` (typecheck pass, lint clean, 15 files / 206 tests passed), `npm run build` (success), `npm run test:live` (3 passed, 1 failed with Wikipedia RATE_LIMITED in the unidentified tier), key-leak greps (clean).
- Next step: user to provide `WIKIMEDIA_CONTACT`; optionally choose a news search provider.

### 2026-11-01 — Bug fixes and quick wins (user request after Plan 009)
- One commit per item. Fixes: (1) Wikipedia queue wait no longer counts as a search timeout — per-request 8 s timeout starts after dequeue, 90 s overall budget; (2) Groq: ≤2 concurrent calls, short 429s (≤10 s) retried up to twice, LLM timeout 45 s; (3) evidence sufficiency capped at moderate when every cited excerpt shares one publisher; (4) extraction falls back to the offline splitter with a review-screen notice when the AI extractor fails; (5) provider mode read per request (`connection()` inside Suspense; page is now partially prerendered) — verified one build shows mock vs live from env without rebuilding; (6) deployment hardening: forwarding headers trusted only with `CLAIMCHAIN_TRUST_PROXY=1`, hourly Groq call ceiling (default 300), Content-Security-Policy (same-origin; inline allowed for the theme script; verified header on `next start`); (7) limitation explaining Wikipedia's low limit while `WIKIMEDIA_CONTACT` is unset; (8) disambiguation pages dropped from Wikipedia results.
- Quick wins: model-written search queries (up to 3, deterministic fallback); "Last edited" dates (`updatedAt`, never `publishedAt`); "Check its cited sources" link to each Wikipedia article's References; retry countdown from Retry-After; "Or check one claim" shortcut.
- Live checks (dev server, no `WIKIMEDIA_CONTACT`): "Humans use only 10 percent of their brains" → planned queries found "Ten-percent-of-the-brain myth" → Disputed. "Jallianwala Bagh massacre took place in Amritsar in 1925" → split into two claims; Amritsar → Supported; 1925 → RATE_LIMITED (unidentified Wikipedia tier). Sources show last-edited dates.
- Observed, not fixed: the query planner sometimes puts a fact it knows into a query (e.g. "Jallianwala Bagh 1919"). It only affects which articles are found, not the verdict, which still comes from retrieved excerpts.
- Commands run: `npm run check` after each change (final: 15 files / 227 tests passed; typecheck pass; lint clean), `npm run build` (success), `next start` header and mode checks.
- Not done: manual visual check in a browser (Claude in Chrome still not connected); `CLAUDE_START_HERE.md` remains deleted in the working tree (not by Claude; left untouched).

### 2026-12-06 - Plan 010 (CI and deployment preparation)
- Added CI in mock mode, a distinct hourly-budget response, and a synthetic demo that stays offline on live-configured deployments.
- Drift check: Node 24.13.1, npm 11.8.0. The first check failed because next was missing. After installing from the lockfile, typecheck and lint passed and 227 tests passed in 15 files. The GitHub repository was already public. The environment-file history check returned no commits.
- Final verification: npm run check passed typecheck, lint, and 228 tests in 15 files. The one-call budget test passed with one stubbed live call and zero provider calls during the demo. npm run build stopped on SecurityFatalError with Next.js 16.4.3 and passed after updating to 16.4.5. npm audit --omit=dev found 0 vulnerabilities. The full npm install audit reported 7 moderate and 1 critical finding in the development dependency graph.
- Vercel deployment, live claim verification and duration measurement, and GIF recording await owner setup. Vercel Hobby with Fluid Compute allows 300 seconds per function invocation. The in-memory Groq budget applies per process.

### 2026-12-06 - Plan 011 (FEVER evaluation)
- Verified 100 unique claim IDs and texts against the published FEVER shared-task development data. The sample contains 34 Supported, 33 Disputed, and 33 Unverified gold labels.
- Added a sequential evaluation runner using the live pipeline, with per-claim JSONL and a companion metrics file. Added tsx as a dev dependency to resolve the existing tsconfig aliases when running the TypeScript CLI.
- npm run check passed typecheck, lint, and 229 tests in 16 files. npm run eval -- --limit 100 --validate passed with the documented class counts.
- npm run eval -- --limit 100 exited 1: Set these variables in the process environment before running live evaluation: GROQ_API_KEY, WIKIMEDIA_CONTACT. Live agreement, false-Supported rate, and manual failure analysis are pending.

### 2026-12-06 - Phase 1 CI verification
- GitHub CI succeeded for 47b51a2 and ed0cd69. Both runs passed npm ci, typecheck, lint, and tests.
- Setup now specifies Node.js 24, which matches the tested runtime and the hosted deployment configuration.
