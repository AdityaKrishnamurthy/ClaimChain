# ClaimChain

[![CI](https://github.com/AdityaKrishnamurthy/ClaimChain/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaKrishnamurthy/ClaimChain/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/demo-live-0ea5e9)](https://claim-chain-ashen.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**Evidence-first claim research assistant.** Paste an article, post, or single sentence—ClaimChain extracts checkable claims, lets you review and edit them, gathers live sources, and returns each claim as **Supported**, **Disputed**, **Mixed**, or **Unverified** with verbatim excerpts, source links, and explicit limitations.

> ClaimChain is a research aid, not an authority. Statuses reflect *the sources reviewed*, not proven truth, and **Unverified never means false**.

**[Live Demo](https://claim-chain-ashen.vercel.app/)** &middot; **[Offline Demo (`/?demo=1`)](https://claim-chain-ashen.vercel.app/?demo=1)** &middot; **[Evaluation Protocol](docs/evaluation.md)** &middot; **[License](LICENSE)**

---

## Screenshots

**Claim input**

![ClaimChain: Claim input](docs/screenshots/overview.jpg)

**Live evidence report for an Apollo 11 claim**

![ClaimChain: Live evidence report for an Apollo 11 claim](docs/screenshots/detail.jpg)

## Try It Out

### 1. Live single-claim check
Open the [live app](https://claim-chain-ashen.vercel.app/), click **Or check one claim**, and paste any of these:

| Example claim | What you'll see |
|---|---|
| `Apollo 11 landed on the Moon on July 20, 1969.` | **Supported** — verbatim Wikipedia excerpts with links |
| `The Great Wall of China is visible from the Moon with the naked eye.` | **Disputed** — excerpts refuting the common myth |
| `Water boils at 100°C at sea level.` | **Supported** — standard scientific reference excerpts |
| `The Eiffel Tower was originally built for the 1889 World's Fair in Paris.` | **Supported** — historical Wikipedia citations |

### 2. Multi-claim article walkthrough (offline demo)
Open [`/?demo=1`](https://claim-chain-ashen.vercel.app/?demo=1), load the **sample article**, and click **Extract claims**. The opinion and prediction stay unchecked, and researching the four factual claims demonstrates every verdict state:

- **Supported** — East Branch Library opened in March 2023 *(duplicate & syndicated sources merged)*
- **Disputed** — Halvorsen Bridge renovation completed under budget *(prompt-injection text flagged and ignored)*
- **Mixed** — Population grew 12% 2010–2020 *(conflicting baseline estimates)*
- **Unverified** — First mayor in the state to put solar panels on a city hall *(no source found ≠ false)*

---

## Key Features

- **Claim Extraction & Review:** Splits pasted text into self-contained, checkable claims (opinions and predictions are left unchecked) and lets you edit or add claims before researching.
- **Single-Claim Fast Path:** Use **Or check one claim** to skip extraction and check a single sentence immediately.
- **Evidence-First Verdicts:** Generates 2–4 targeted searches per claim, fetches up to 6 Wikipedia articles in full, extracts verbatim excerpts, and enforces rule-based assessment checks (known evidence IDs only, no evidence ⇒ `Unverified`, sufficiency capped by independent sources).
- **Syndication & Duplicate Merging:** Deduplicates tracking URLs and groups near-identical syndicated text so repeated copies aren't double-counted.
- **Prompt-Injection Defense:** Treats retrieved content as untrusted plain text; instruction-like text is flagged and excluded from evidence.
- **Markdown Export & Retry Resilience:** Export full evidence reports as Markdown, with per-claim retry and rate-limit countdowns that preserve already completed cards.
- **Offline Demo Mode (`/?demo=1`):** Deterministic mock providers with a fictional town (*Riverton*) covering all four verdict states and failure injection—no API keys required.

---

## Architecture

```text
paste text ─▶ /api/claims/extract ─▶ review & edit claims
                                         │ (per selected claim)
                                         ▼
               /api/research/search: 2–4 queries ─▶ SearchProvider ─▶ normalize
               ─▶ canonical-URL dedupe ─▶ SSRF-safe fetch ─▶ verbatim excerpts
               ─▶ syndication grouping
                                         ▼
               /api/claims/assess: LLM proposes stances & status
               ─▶ rule engine enforces evidence IDs, consistency & sufficiency
                                         ▼
                         result cards ─▶ Markdown export
```

**Core modules:** `lib/schemas/*` (Zod contracts), `lib/providers/{llm,search}.ts` (swappable adapters), `lib/research/*` (queries, normalization, dedupe, excerpts, SSRF checks, assessment rules), `lib/report/markdown.ts`, `components/*`.

---

## Quick Start

Requires **Node.js 24** and **npm**.

```bash
git clone https://github.com/AdityaKrishnamurthy/ClaimChain.git
cd ClaimChain
npm ci
npm run dev
```

- **Offline demo (no keys needed):** Open `http://localhost:3000/?demo=1`
- **Live research:** Copy `.env.example` to `.env.local` and configure the environment variables below.

---

## Environment Variables

| Variable | Value / Purpose |
|---|---|
| `CLAIMCHAIN_SEARCH_PROVIDER` | `wikipedia` (free, no key) or `mock` (offline demo) |
| `CLAIMCHAIN_LLM_PROVIDER` | `groq` (requires `GROQ_API_KEY`) or `mock` |
| `GROQ_API_KEY` | Server-side Groq API key (never exposed to browser) |
| `GROQ_MODEL` | Optional model override (default: `openai/gpt-oss-120b`) |
| `WIKIMEDIA_CONTACT` | Email or project URL for Wikimedia User-Agent (~200 req/min vs ~10 req/min) |
| `CLAIMCHAIN_MAX_LLM_CALLS_PER_HOUR` | Per-process hourly cap on Groq calls (recommended: `150` in prod) |
| `CLAIMCHAIN_TRUST_PROXY` | Set to `1` only behind a trusted proxy that overwrites `X-Forwarded-For` |

---

## Deployment

Hosted on **Vercel Hobby** (Next.js preset, repo root, Node.js 24, Fluid Compute).

1. Import the repository into Vercel with default install and build commands.
2. Add the environment variables above under **Production**.
3. Deploy and verify with **Or check one claim**: `"Apollo 11 landed on the Moon on July 20, 1969."`

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start local development server |
| `npm test` | Run unit, integration, UI & E2E tests (Vitest, offline) |
| `npm run typecheck` | Run `next typegen` + `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm run build` | Create production build |
| `npm run check` | Run typecheck, lint, and tests |
| `npm run eval` | Run the 100-claim FEVER evaluation benchmark |
| `npm run test:live` | Run live end-to-end checks (requires `.env.local`) |

---

## Safety & Privacy

- **Zero persistence:** Pasted text and results stay in browser memory only.
- **Server-only secrets:** API keys are never bundled or logged.
- **SSRF-safe fetching:** Blocks private, loopback, and reserved IPs; revalidates redirects; enforces timeouts, size limits, and content-type checks.
- **Rate limiting:** Per-client API rate limits, body-size caps, and an hourly LLM call ceiling. When the budget is reached, the UI offers the offline demo.

---

## Known Limitations

- **English Wikipedia only (live search):** Strong on history, science, and established facts; weaker on breaking news or recent viral claims (which often return `Unverified`). The `SearchProvider` adapter is swappable for adding a news/web search API later.
- **Source independence:** Wikipedia articles can reference each other and change over time; follow cited references for critical verification.
- **Sentence-level extraction:** Compound sentences are flagged rather than split automatically.
- **Rule-constrained LLM:** Statuses are proposed by an AI model and validated by rules—always inspect the verbatim excerpts.

---

## Evaluation

Includes a 100-claim FEVER-based labelled benchmark reporting verdict agreement, false-Supported rate, evidence coverage, and latency. See [docs/evaluation.md](docs/evaluation.md) for instructions and methodology.

---

## License

Released under the [MIT License](LICENSE).
