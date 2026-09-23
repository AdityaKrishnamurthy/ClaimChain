# Plan 001 — Foundation, Schemas, and Demo Mode

## Goal
Create a runnable project foundation with typed contracts and deterministic fixtures before adding live research.

## Drift check
- Inspect repository files, package manager, scripts, existing UI, and test setup.
- Confirm planned files do not already exist or merge carefully with existing code.
- Confirm Node/runtime version and available environment variables.
- Stop and report mismatches before editing.

## Tasks
1. Scaffold or adapt the existing Next.js/TypeScript project.
2. Add runtime schemas for Claim, Source, EvidenceExcerpt, Assessment, and provider responses.
3. Add deterministic mock source fixtures for four known cases: supported, disputed, mixed, unverified.
4. Add a simple landing/input screen and clear demo mode indicator.
5. Add `.env.example` with placeholder variable names only.
6. Add unit tests for schemas and status enum validation.

## Acceptance criteria
- App starts with documented commands.
- Schema tests pass.
- Demo fixtures are visibly labeled as synthetic/demo data.
- No real keys or user data are committed.
- No live provider is required for this milestone.

## Verification
Run tests, typecheck, lint, and build where configured. Record actual output in `IMPLEMENTATION_LOG.md`.

## Not in scope
Live search, sophisticated extraction, persistence, authentication, or polished result cards.
