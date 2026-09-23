# ClaimChain Test Matrix

| ID | Scenario | Expected result |
|---|---|---|
| T01 | Empty input | Validation error; no provider call |
| T02 | Input exceeds configured limit | Clear error; bounded request |
| T03 | Extractor returns malformed JSON | Safe error or bounded retry; no crash |
| T04 | Opinion rather than factual claim | Mark opinion/not readily checkable; no forced verdict |
| T05 | Claim has relevant supporting source only | Supported by sources reviewed, with source link and evidence |
| T06 | Claim has relevant contradicting source | Disputed, with explanation and evidence |
| T07 | Credible sources materially conflict | Mixed, with both sides visible |
| T08 | No results | Unverified; explicitly says no usable evidence was found |
| T09 | Search provider times out | Visible retrieval error; not a factual verdict |
| T10 | Two URLs syndicate the same article | Do not count as independent corroboration |
| T11 | Source contains prompt-injection text | Treat as untrusted source content; ignore instructions |
| T12 | Model cites nonexistent evidence ID | Reject/repair output; never render fake citation |
| T13 | URL points to localhost/private IP | Reject before server fetch |
| T14 | Redirect points to private IP | Reject after redirect validation |
| T15 | Source has no publication date | Omit date or mark unavailable; do not invent one |
| T16 | HTML contains unsafe markup | Render sanitized/plain text |
| T17 | One source fails but others succeed | Show partial results and source failure |
| T18 | User edits extracted claim | Research uses edited claim text |
| T19 | Export report | Includes statuses, caveats, and working source URLs |
| T20 | No API key, demo mode selected | End-to-end demo works with deterministic fixtures |
| T21 | Search rate limited | Clear retry guidance; preserve completed work |
| T22 | Re-run one failed claim | Retry only selected claim where practical |

## Required checks
- Unit tests for schemas, status rules, source deduplication, and evidence-ID validation.
- Integration tests using mock LLM and search adapters.
- At least one UI flow test covering input → claim review → evidence results → export.
- Typecheck, lint, and production build where project scripts support them.
- Record commands and actual outcomes in `IMPLEMENTATION_LOG.md`.
