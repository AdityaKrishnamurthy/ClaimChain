# Plan 004 — Evidence Normalization and Source Deduplication

## Goal
Preserve evidence provenance and prevent duplicate pages from appearing to be independent confirmation.

## Drift check
Verify normalized Source schema and search adapter contract. Do not replace source metadata with generated summaries.

## Tasks
1. Normalize canonical URLs where safe and deduplicate exact URLs.
2. Detect likely syndicated/near-duplicate sources conservatively; label uncertain independence as unknown.
3. Store actual excerpts separately from generated explanations.
4. Apply URL safety checks before any server-side fetch; block local/private/reserved IPs and re-check redirects.
5. Enforce content-type, size, and timeout limits; sanitize extracted text.
6. Add tests for duplicate sources, missing dates, unsafe URLs, redirects, and snippet-only sources.

## Acceptance criteria
- Evidence excerpts are grounded in retrieved data or clearly marked as provider snippets.
- Duplicate/syndicated sources are not counted as independent corroboration.
- Unsafe URLs are rejected before fetch.
- No invented date, title, excerpt, or publisher appears.
