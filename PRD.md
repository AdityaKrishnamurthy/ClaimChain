# Product Requirements Document — ClaimChain

## 1. Product summary
ClaimChain helps users inspect factual claims in an article, essay, social post, or pasted text. It extracts atomic, checkable claims; researches each using accessible sources; compares evidence; and presents a transparent assessment with citations and uncertainty.

## 2. Target user and problem
Target users are students, researchers, journalists, and curious readers who want a structured starting point for checking claims without treating a chatbot's unsupported answer as fact.

## 3. Core user journey
1. User pastes text (MVP) and starts an analysis.
2. App extracts a short list of atomic, factual claims and lets the user edit/remove them.
3. For each approved claim, app creates focused search queries.
4. Search adapter retrieves candidate source metadata and accessible text/snippets.
5. App records evidence excerpts, URLs, titles, dates when available, and retrieval status.
6. Claim assessment step compares supporting, contradicting, and contextual evidence.
7. UI displays status, concise reasoning, source links, evidence excerpts, uncertainty, and limitations.
8. User can inspect evidence and rerun research with a revised query.

## 4. MVP scope
- Paste text input; no account required.
- Claim extraction with editable claims.
- Search adapter with an explicit provider interface and mock implementation for tests.
- Source evidence cards with links and retrieval metadata.
- Claim statuses: Supported, Disputed, Mixed, Unverified.
- Separate confidence in evidence sufficiency from the categorical status; do not present model confidence as probability of truth.
- Export report as Markdown or copy to clipboard.
- Clear progress, empty, partial-result, and error states.
- Sample/demo dataset that works without API keys.

## 5. Out of scope for MVP
- Automatically labeling people or accounts as liars.
- Universal fact checking or guarantees of truth.
- Social media posting, automated replies, or bulk scraping.
- Login, subscriptions, teams, or persistent user history.
- PDF/image OCR unless time remains after the core workflow works.
- Hidden scraping of websites that block access or require authentication.

## 6. Functional requirements
- FR1: User can paste text and submit it for claim extraction.
- FR2: Extracted claims are atomic, concise, editable, and explicitly marked as checkable or not readily checkable.
- FR3: User can remove irrelevant claims and rerun analysis for selected claims.
- FR4: Search results are represented as structured sources with URL, title, snippet/excerpt, date if available, and retrieval status.
- FR5: Evidence excerpts must come from actual retrieved source content; no invented quotations.
- FR6: Every assessed claim shows at least one clickable source when sources were found; otherwise it states that no usable source was found.
- FR7: Status and rationale must be supported by the evidence set and disclose material disagreement.
- FR8: Source independence is considered; repeated syndication of one original source must not be counted as independent corroboration.
- FR9: Failures and rate limits are visible and do not silently become `Unverified` without an explanation.
- FR10: User can export the report with claims, status, reasoning, evidence links, and caveats.

## 7. Non-functional requirements
- API secrets are server-side only.
- All model output is schema-validated.
- Requests have timeouts and bounded retries.
- Search result count, source text length, claim count, and model input size are capped.
- Core logic is unit-testable with deterministic fixtures.
- The UI works on desktop and mobile.
- The demo works with mock sources when external credentials are unavailable.

## 8. Success criteria
- A user can complete the full paste → claims → evidence → report flow.
- Unit tests cover status assignment, malformed model output, missing evidence, contradictory evidence, duplicate sources, and provider failures.
- No test fixture depends on a live web search.
- Each conclusion can be traced to displayed evidence or clearly marked as unverified.
- No fabricated citations or excerpts appear in the test suite or demo.

## 9. Demo scenario
Use a short synthetic article with four deliberately chosen claims: one supported by the supplied mock sources, one contradicted by a source, one with genuinely mixed evidence, and one with no evidence. Verify that ClaimChain produces four different appropriately cautious outcomes and displays the actual mock evidence.
