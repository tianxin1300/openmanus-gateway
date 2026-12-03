# Repository-wide Copilot instructions

Before any repository task, read the root `AGENTS.md` and follow it as the single shared agent contract. Then read `AGENT-CONTINUITY-AND-HANDOFF.md`, `ACCEPTANCE.md`, `PROJECT-MEMORY.md`, and the relevant module constraints.

Do not create duplicate work. Reconcile open PRs, branch heads, acceptance records and exact-SHA test evidence before editing. Continue independent work when L2/L3 external dependencies are blocked; follow `ENGINEERING-DEPENDENCY-ISOLATION.md`. Preserve authorization, approval, persistence, lock, recovery, audit, privacy and secret-handling semantics. Distinguish design from implementation and local/mock evidence from remote/production evidence. Every handoff must include exact SHAs, changed paths, tests/run IDs, blockers, authorization boundary and one next action.


## Global architecture and installation freeze

Read `GLOBAL-ARCHITECTURE-GAP-MATRIX.md` before proposing architecture work; it is the single gap/maturity ledger under `CORE-CAPABILITY-ARCHITECTURE.md`. Reconcile existing code and PRs before adding implementation.

GLOBAL_INSTALLATION_FREEZE is active from 2026-12-04 until explicit user release: do not run package/dependency/browser/system installs, add dependencies, change lockfiles, or trigger workflows that install dependencies. Continue read-only inspection and Markdown-only governance. Mark installation-dependent verification BLOCKED, never PASS.
