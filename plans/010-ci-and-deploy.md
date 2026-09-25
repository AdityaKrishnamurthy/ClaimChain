# Plan 010 — CI and deployment

## Goal
Make ClaimChain public-ready: automated checks on every push and a live demo link.

## Owner action first
The GitHub repo is still **private**. Before making it public, confirm `.env.local` was never committed: `git log --all --full-history -- .env.local .env` should print nothing. Then: `gh repo edit AdityaKrishnamurthy/ClaimChain --visibility public --accept-visibility-change-consequences`.

## Drift check
```bash
git status --short; git log --oneline -3; npm run check
```

## Scope
- `.github/workflows/ci.yml`: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` (demo/mock providers; no network). CI badge.
- Deploy on Vercel: set `GROQ_API_KEY`, `WIKIMEDIA_CONTACT`, `CLAIMCHAIN_SEARCH_PROVIDER=wikipedia`, `CLAIMCHAIN_LLM_PROVIDER=groq`, keep `CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR` conservative (e.g. 150). Confirm long research requests fit Vercel function time limits; if not, set `maxDuration` on the route or research claims one per request from the client.
- When the hourly LLM budget is exhausted, the UI should say so clearly and offer the demo article (which runs without the LLM).
- README: live link + GIF (paste → extract → research → statuses with excerpts); add the URL to the repo "Website" field.

## Steps
1. CI → `Add CI workflow for typecheck, lint and tests`
2. Budget-exhausted UX → `Explain exhausted research budget and offer the demo article`
3. Deploy → `Deploy to Vercel with server-side keys`
4. README → `Add live demo and walkthrough GIF to README`

## Acceptance criteria
- CI green; live URL researches a real claim end to end; budget exhaustion handled gracefully (tested with a low limit).

## Verification
```bash
npm run check
```
Plus a recorded manual run on the live URL.

## Completion record
- Status: Partial. The CI and budget changes pass locally. Hosted deployment and recording await owner setup.
- Drift: npm run check initially failed with 'next' is not recognized as an internal or external command. After npm ci, typecheck and lint passed and 227 tests passed in 15 files. git log --all --full-history -- .env.local .env returned no commits. GitHub already reported public visibility.
- Verification: npm run check passed typecheck, lint, and 228 tests in 15 files. The one-call budget test exercised the warning and offline demo. npm run build initially failed with SecurityFatalError on Next.js 16.4.3 and passed on 16.4.5. npm audit --omit=dev found 0 vulnerabilities. Full npm install audit reported 7 moderate and 1 critical development-dependency findings.
- Live URL: Pending Vercel setup, end-to-end claim run, and function-duration check.
- Commits: Add CI workflow for typecheck, lint and tests (c5ab0cb); Explain exhausted research budget and offer the demo article (bf4f7f1); Update Next.js to unblock production builds (0b27825); Prepare README for live demo and walkthrough.
