# Plan 003 — Search Provider Adapter

## Goal
Retrieve candidate evidence through a bounded provider interface without tying the app to one vendor.

## Drift check
Verify claim review and schemas are complete; inspect available provider credentials and budget. Do not sign up for paid services or assume an API key exists.

## Tasks
1. Define normalized SearchProvider interface.
2. Implement deterministic mock search provider and tests.
3. If a key is already available and user approves, implement one real search API adapter.
4. Normalize title, URL, snippet, publication date, publisher, and retrieval status.
5. Add timeout, bounded retries, request caps, and rate-limit handling.
6. Show search progress and partial failures.

## Acceptance criteria
- Unit/integration tests run with mock provider and no internet.
- Live provider is optional and server-side only.
- Search failure is not reported as a factual verdict.
- Provider and query limits are enforced.
