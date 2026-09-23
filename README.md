# ClaimChain — Claude Code Starter Kit

ClaimChain is an evidence-first claim checking research assistant. It extracts checkable claims from a user-provided article or text, searches for evidence, compares sources, and reports each claim as **Supported**, **Disputed**, **Mixed**, or **Unverified** with citations and limitations.

## Start here
1. Read `CLAUDE_START_HERE.md`.
2. Open this folder in Claude Code.
3. Ask Claude to read `AGENTS.md`, `PRD.md`, `DESIGN.md`, `DECISIONS.md`, and the first plan in `plans/` before editing.
4. Build and verify one milestone at a time. Do not skip tests or claim tests passed unless they were run.

## MVP boundaries
- Start with pasted text and a small set of reputable, accessible web sources.
- The app supports research assistance, not authoritative truth determination.
- Every evidence-backed assessment must show source links, publication dates when available, supporting excerpts, and uncertainty.
- A missing result is not evidence that a claim is false.
- No automatic posting, messaging, or other external actions.

## Suggested stack
Next.js App Router, TypeScript, Tailwind CSS, a server-side LLM provider adapter, and a search provider adapter. Keep providers replaceable. Use local development storage for the MVP unless persistence is needed. Never expose API keys to client code.

## Files
- `AGENTS.md`: persistent coding-agent rules
- `CLAUDE.md`: Claude Code entry instructions
- `PRD.md`: product requirements and acceptance criteria
- `DESIGN.md`: architecture and data contracts
- `DECISIONS.md`: chosen defaults and trade-offs
- `TEST_MATRIX.md`: repeatable validation cases
- `IMPLEMENTATION_LOG.md`: actual progress and test evidence
- `DEMO_SCRIPT.md`: concise demo run-through
- `plans/`: ordered, bounded implementation plans
