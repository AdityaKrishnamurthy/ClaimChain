# Plan 007 — Security, Privacy, and Failure Handling

## Goal
Harden the end-to-end workflow against untrusted source content, unsafe URLs, provider failures, and accidental data retention.

## Drift check
Review all network access, rendering, logging, environment variables, and retry loops before changes.

## Tasks
1. Confirm keys are server-only and absent from client bundles/logs.
2. Add SSRF defenses: scheme/host/IP validation, private/reserved address rejection, redirect revalidation, response size/content-type/time limits.
3. Sanitize HTML and render source text safely.
4. Treat source prompt-injection as untrusted text.
5. Ensure user text and full source content are not logged or persisted by default.
6. Add rate-limit and provider-timeout handling with bounded retries.
7. Add tests for prompt injection, unsafe URLs, provider failure, and oversized responses.

## Acceptance criteria
- Security tests pass or known gaps are explicitly documented.
- No secrets in client-side bundles or committed files.
- Provider errors remain distinct from factual conclusions.
- No unlimited retry loops or unbounded response reads.
