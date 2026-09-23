# Plan 009 — Optional Live Research Hardening (After MVP)

## Prerequisites
Plans 001–008 are complete and tested. User approves the chosen search provider and any potential costs. Required API credentials are available.

## Goal
Replace or supplement mock research with a real provider while preserving the same normalized contracts and safety checks.

## Tasks
1. Choose one search provider after checking its current terms, pricing, and access limits.
2. Add server-side credentials through environment variables.
3. Keep mock mode available for automated tests and demos.
4. Add integration tests that can be run explicitly; do not make normal CI depend on live search.
5. Compare a small manually reviewed set of claims against retrieved sources and document misses.
6. Add source date and independence caveats; do not claim exhaustive coverage.

## Acceptance criteria
- Live search can be enabled/disabled through configuration.
- No provider key is exposed client-side.
- Failures and rate limits are transparent.
- Mock tests remain deterministic.
- Report explains that search coverage is not exhaustive and source quality varies.
