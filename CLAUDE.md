# Claude Code Instructions

Before editing, read `AGENTS.md`, `PRD.md`, `DESIGN.md`, `DECISIONS.md`, `IMPLEMENTATION_LOG.md`, and the current numbered plan under `plans/`.

Follow the plan exactly. First inspect the repository and report the current state. Run a drift check: confirm expected files, package manager, existing routes, and whether any planned files already exist. If assumptions are wrong, stop and explain before making changes.

Implement only one milestone at a time. State the intended files and tests before editing. After implementation, run the specified checks and report actual command output/results. Never claim tests passed if they were not run. Do not silently redesign architecture, add unplanned dependencies, skip acceptance criteria, or overwrite existing work.

Treat generated code as a proposed patch. Review the diff, explain significant choices, and keep the implementation understandable. Ask before destructive Git operations, history rewriting, deleting user data, or introducing paid services. Keep secrets server-side and out of logs.
