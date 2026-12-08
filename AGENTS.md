# Repository Engineering Instructions — 聚合体

This file is the repository-wide execution contract for AI agents and contributors. It governs implementation work across the complete product, not isolated PRs or feature counts.

## Before changing code

1. Read `GLOBAL-PRODUCT-ARCHITECTURE.md`, `CORE-CAPABILITY-ARCHITECTURE.md`, `AI-TEAM-ROADMAP.md`, `PROJECT-MEMORY.md`, `AGENT-CONTINUITY-AND-HANDOFF.md`, and `ACCEPTANCE.md`, plus the relevant module and security documents.
2. Establish the exact branch, base SHA, working-tree state, current implementation, historical fixes, and latest acceptance evidence. Reuse valid work; do not repeat already sufficient checks without a changed reason.
3. Map the real system boundary: frontend and backend call paths, identity, authorization, project/resource scope, task lifecycle, Agent orchestration, provider/model routing, tool execution, data/context, audit, approvals, revocation, recovery, and delivery.
4. Identify a verified implementation/integration gap before coding. Do not invent scope from stale plans or isolated PR titles.

## Implementation and verification

- Deliver integrated system capabilities aligned to the sole P0–P7 roadmap and the authoritative architecture.
- Fix production implementation and cross-module contracts; tests and documentation alone are not implementation.
- Test normal, invalid, failure, cross-user, cross-project, privilege-escalation, alternate-entry, direct-call, replay, bypass, revocation, recovery, and end-to-end paths as applicable.
- Enforce authorization server-side at execution time. Verify exact user, project, task and resource binding, default deny, side-effect ordering, audit events, and revocation—not merely UI visibility or mocked decisions.
- Run focused tests, impacted regression/build/static checks, and relevant E2E layers. Inspect full failure logs, fix root causes, and rerun. Record what was skipped and why.
- Report exact full SHAs, branch/base, commands, test scope/counts, run evidence, integration state, and remaining gaps. Never generalize a partial pass into full acceptance.

## System-level delivery

A PR, commit, test case, or document is an engineering mechanism—not the delivery objective. The delivery unit is an integrated, independently verifiable, secure and auditable system capability. Every delivery must demonstrate how it advances P0–P7 and how affected modules work together across identity, authorization, tasks, Agents, tools, data and delivery.

Preserve independent acceptance ledgers and denominators. Distinguish implemented, locally tested, CI-passed, accepted, merged, deployed, and production-healthy states.

## Safety and change control

- Do not create branches or PRs for volume or without a concrete integration/review need.
- Do not repeat adequate historical evidence unless code, threat model, dependencies, interfaces, or acceptance requirements changed.
- Do not merge to `main`, deploy production, or mutate real cloud resources without explicit authorization.
- Continue safe local, mock, static, and isolated verification while external/cloud gates remain unavailable.
- Keep project memory, architecture gap register, acceptance ledger, and continuity handoff consistent with actual code and evidence.

## Document authority

- Product decisions: `GLOBAL-PRODUCT-ARCHITECTURE.md`
- Eight capability-module boundaries: `CORE-CAPABILITY-ARCHITECTURE.md`
- Sole P0–P7 priority sequence: `AI-TEAM-ROADMAP.md`
- Architecture-to-code crosswalk: `ARCHITECTURE-VERIFIED-GAP-REGISTER.md`
- Acceptance evidence: `ACCEPTANCE.md` and each specialist ledger's own denominator
- Current durable context: `PROJECT-MEMORY.md`
- Cross-session execution state: `AGENT-CONTINUITY-AND-HANDOFF.md`

The shared normative delivery contract is recorded in those canonical documents under “Unified Engineering Delivery Contract (2026-12-08)”. This instruction file does not override their specific authority or claim that any roadmap phase is complete.
