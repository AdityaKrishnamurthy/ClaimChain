# Plan 008 — End-to-End Tests and Demo Readiness

## Goal
Prove the full workflow using deterministic fixtures and prepare a truthful demo.

## Drift check
Read implementation log and inspect the entire current flow. List unfinished acceptance criteria before making changes.

## Tasks
1. Add an end-to-end test: paste input → extract claims → edit/select → retrieve mock evidence → assess → export.
2. Verify four known outcomes: Supported, Disputed, Mixed, Unverified.
3. Test empty input, malformed model response, source failure, duplicate sources, and invalid evidence IDs.
4. Run tests, typecheck, lint, production build, and a manual responsive check.
5. Fix only defects needed for acceptance; avoid late feature expansion.
6. Update README setup instructions and implementation log with real results.
7. Prepare a demo article and label synthetic fixtures as synthetic.

## Acceptance criteria
- The main flow works without API credentials in demo mode.
- The four outcomes match fixture expectations.
- All source links in demo fixtures are clearly identified as mock if not real.
- Build and test results are reported accurately.
- Remaining limitations are documented.
