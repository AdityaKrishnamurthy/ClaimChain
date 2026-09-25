# ClaimChain

[![CI](https://github.com/AdityaKrishnamurthy/ClaimChain/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaKrishnamurthy/ClaimChain/actions/workflows/ci.yml)

ClaimChain is an evidence-first claim research assistant. Paste an article or post; it extracts individual, checkable claims, lets you edit them, gathers sources, and reports each claim as **Supported**, **Disputed**, **Mixed**, or **Unverified** — with verbatim excerpts, source links, evidence sufficiency, and limitations on display.

It is a research aid, not an authority. Statuses describe *the sources reviewed*, not proven truth, and **Unverified never means false**.

## Hosted demo

The live URL and walkthrough GIF will be added after deployment.

<!-- Walkthrough placeholder: paste text, extract and review claims, research, then show verdicts and source excerpts. -->

To deploy, import the repository into Vercel using the **Next.js** preset, the repository root, Node.js 24, and Fluid Compute. Keep the default install and build commands. Set these Production environment variables:

| Variable | Value |
|---|---|
| `CLAIMCHAIN_SEARCH_PROVIDER` | `wikipedia` |
| `CLAIMCHAIN_LLM_PROVIDER` | `groq` |
| `CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR` | `150` |
| `GROQ_API_KEY` | Your Groq API key |
| `WIKIMEDIA_CONTACT` | Your project contact URL or email |

After deploying, try **Or check one claim** with "Apollo 11 landed on the Moon on July 20, 1969." Confirm that the evidence report includes a sourced status and a verbatim excerpt. Then add the production URL to this README and the repository's Website field.

## Quick start

Requires Node.js 20.9+ (developed on Node 24) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in GROQ_API_KEY and WIKIMEDIA_CONTACT
npm run dev                  # http://localhost:3000
```

Paste any article, post, or thread → **Extract claims** → review/edit → **Research**. Each claim is searched on live English Wikipedia and assessed by an AI model on Groq (`openai/gpt-oss-120b` by default), then checked by ClaimChain's rules.

## Live research

| Setting (`.env.local`) | Purpose |
|---|---|
| `CLAIMCHAIN_SEARCH_PROVIDER=wikipedia` | Live search over English Wikipedia (free, no key). Each claim runs 2–4 searches, then the top 6 articles are fetched in full and excerpted. |
| `CLAIMCHAIN_LLM_PROVIDER=groq` | Claim extraction (self-contained claims: "the mission" becomes "the Apollo 11 mission") and evidence assessment. |
| `GROQ_API_KEY` | Server-side only; never sent to the browser or logged. |
| `GROQ_MODEL` | Optional model override. |
| `WIKIMEDIA_CONTACT` | Your email or project URL, sent in the User-Agent as Wikimedia's policy requires. **Without it Wikipedia allows ~10 requests/min — roughly one claim per minute.** With it, ~200/min. |

| `CLAIMCHAIN_TRUST_PROXY` | `1` only behind a proxy you control; otherwise forwarding headers are ignored and callers share one rate-limit budget. |
| `CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR` | Per-process ceiling on Groq calls (default 300). Separate serverless instances maintain separate counters. |

ClaimChain paces Wikipedia requests (≤2 concurrent; time spent queued does not count as a timeout), waits out short `Retry-After` responses from Wikipedia and Groq, and caches Wikipedia responses for an hour. The model also writes up to 3 search queries per claim; if that fails, deterministic queries are used. If the AI extractor fails, the review screen normally shows claims split sentence by sentence. When the hourly AI budget is spent, the app offers the offline demo.

Other conveniences: **Or check one claim** (skip extraction for a single sentence), "Last edited" dates and a **Check its cited sources** link on Wikipedia sources, and a countdown on rate-limited claims. If neither provider is configured, the app falls back to demo mode below — automated tests always use it.

`npm run test:live` runs a few real claims end to end (needs `.env.local`; not part of `npm test`).

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit, integration, UI, and end-to-end tests (Vitest; no network) |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run build` / `npm start` | Production build / server |
| `npm run check` | typecheck + lint + test |

## Demo mode (tests and offline use)

Open `/?demo=1` on any deployment to use the mock providers. Fresh local setups also use them when both provider settings are unset:

- **Claim extraction** uses a deterministic sentence splitter and classifier, not an LLM.
- **Search** returns synthetic documents about **Riverton, a fictional town**. Every URL uses the reserved `.example` domain (RFC 2606) and does not resolve. Every source is badged "Synthetic demo source" in the UI and "SYNTHETIC DEMO FIXTURE" in exports.
- **Assessment** uses pre-written stance annotations for fixture excerpts, then the same rule engine a live model would go through.

The demo article yields one claim of each status, plus an opinion and a prediction that are left unselected:

| Claim | Outcome | Why |
|---|---|---|
| East Branch Library opened in March 2023 | Supported (strong) | 3 independent lines of evidence; a syndicated press release is counted once; a tracking-URL duplicate is merged |
| Halvorsen Bridge renovation completed under budget | Disputed (strong) | Audit and news report show an overrun; a blog with prompt-injection text is flagged and ignored |
| Population grew 12% 2010–2020 | Mixed (moderate) | State estimate supports 12%; regional planners attribute part to annexation (~7% within original boundaries); one source is inaccessible |
| First mayor in the state to put solar panels on a city hall | Unverified (low) | No source found — explicitly *not* evidence of falsity |

**Demo controls** (on the claim review screen) can inject a rate limit, timeout, or single failed query into the next run, so failure states and per-claim retry can be shown.

## How it works

```
paste text ─▶ /api/claims/extract ─▶ review & edit claims
                                         │ (per selected claim)
                                         ▼
               /api/research/search: 2–4 queries ─▶ SearchProvider ─▶ normalize
               ─▶ canonical-URL dedupe ─▶ (optional SSRF-safe page fetch)
               ─▶ verbatim excerpts ─▶ syndication grouping
                                         ▼
               /api/claims/assess: model proposes stances & status
               ─▶ rules enforce: known evidence IDs only, status consistent
                  with cited evidence, no evidence ⇒ Unverified,
                  sufficiency capped by independent lines of evidence
                                         ▼
                         result cards ─▶ Markdown export
```

Key modules: `lib/schemas/*` (zod contracts), `lib/providers/{llm,search}.ts` (swappable adapters), `lib/research/*` (queries, normalization, dedupe, excerpts, SSRF checks, assessment rules), `lib/report/markdown.ts`, `components/*`.

## Safety and privacy

- No persistence: pasted text and results live only in browser memory. Server logs record only an error's type.
- Provider secrets would be server-side only; `.env.example` holds placeholders. No key names appear in the client bundle.
- Retrieved text is untrusted data: rendered as plain text, never as HTML; instruction-like text is flagged and never used as evidence.
- Server-side fetching (for live providers) blocks private/reserved/loopback IPs, revalidates every redirect, and caps time, size, and content type.
- API routes are rate limited per client and cap request body size.

## Known limitations

- Live search covers English Wikipedia only. It is strong on history, science, and well-known facts but weak on breaking news and viral posts from the last days or weeks; those often come back Unverified. A news search provider would close that gap (needs an API key).
- Wikipedia articles are not independent of one another and can change; follow their cited references for anything important.
- Statuses are proposed by an AI model and constrained by rules; read the excerpts before relying on one.
- Extraction is sentence-level; compound sentences are flagged rather than split.
- Syndication detection only catches near-identical text; sources not grouped are marked independence "unknown", not "independent".
- `safeFetch` validates DNS before connecting but the HTTP client re-resolves, so DNS rebinding is not fully prevented.
- The CSP allows inline scripts (no nonces, so the page shell can stay prerendered). The API rate limiter and AI budget are in-memory and per process.
- See `IMPLEMENTATION_LOG.md` for every milestone's commands, results, and open issues.

## Evaluation

The FEVER benchmark contains 100 labelled claims and reports verdict agreement, false-Supported rate, and evidence and latency metrics. Live results are pending the first credentialed run. [Evaluation instructions and limits](docs/evaluation.md)

## Project documents

- `PRD.md`, `DESIGN.md` — requirements and architecture
- `AGENTS.md`, `CLAUDE.md` — rules for coding agents
- `TEST_MATRIX.md` — validation cases T01–T22 (all covered by `tests/`)
- `IMPLEMENTATION_LOG.md` — actual progress and test evidence
- `plans/` — ordered milestone plans
