# Agent Continuity & Project Handoff

**Snapshot date:** 2026-12-04  
**Repository:** `tianxin1300/openmanus-gateway`  
**Main SHA checked:** `2d567169d886009aaacc7e5a644d92264b0ecb0d`  
**Coordination PR:** [#407 — external dependency isolation and repository-wide agent instructions](https://github.com/tianxin1300/openmanus-gateway/pull/407)

> This is a dated handoff snapshot, not a claim that every open PR is complete. Always refresh GitHub state and exact-SHA evidence before taking action.

## 1. Product mission

Build the gateway into a coherent multi-agent work system that can understand a goal, plan, assign agents, call models and tools, execute engineering tasks, verify and repair, obtain approvals, deliver results and preserve auditable experience.

Eight capability areas:
1. AI Team Orchestrator
2. AgentOS cognitive core
3. Tool Hub
4. Workbench
5. Model & Runtime Gateway
6. Workflow Engine
7. Trust & Governance
8. Knowledge & Observability

Shared foundations include Agent/Capability registries, task scheduler, runtime isolation, event bus, storage adapters and API gateway. MCP is tool interoperability; A2A is agent-to-agent collaboration. Do not conflate protocols or build speculative infrastructure ahead of product needs.

## 2. Priority and sequencing

- **P0:** finish current AgentOS/Gateway/Workbench foundations and establish the Unified Agent Execution & Audit Protocol (UEAP) in real execution paths.
- **P1:** AI Team Orchestrator — task decomposition, agent assignment, handoff, coordination and cross-checking.
- **P2:** Model & Runtime Gateway.
- **P3:** Tool Hub.
- **P4:** Workflow Engine.
- **P5:** Trust & Governance productization; security controls are mandatory from P0, not deferred.
- **P6:** Knowledge & Observability.
- **P7:** open protocols, extension and ecosystem.

Build one end-to-end vertical slice first, then extend the shared contracts. Do not implement all eight modules as disconnected feature silos.

## 3. Shared cognition and execution contract

Every agent and branch worker must follow root `AGENTS.md`. All work follows:

`RECEIVED → CONTEXT_RECONCILED → PLANNED → ASSIGNED → EXECUTING → VERIFYING → APPROVAL_PENDING (if required) → DELIVERED → RECORDED`

Use shared `task_id`, `parent_task_id`, `correlation_id`, `agent_run_id` and evidence references where implemented. Child agents inherit the parent correlation context. Never claim these fields are wired end-to-end until code and tests prove it.

The common audit event must capture actor, action, resource, task/project, authorization context, approval reference where applicable, result, risk, correlation and evidence references; redact secrets and sensitive content. Existing task events, Manifest, Checkpoint, Verification Result and Delivery Evidence should be reused rather than creating parallel stores.

**Current UEAP truth:** PR #397 (design documentation) is merged with merge commit `2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`. That does not mean all runtime entry points are integrated. PR #403 is an open Draft Workbench pilot and must be validated on its current head; it does not prove all conversational agents, branches, Tool Hub, Model Gateway or Team Orchestrator are unified. Complete authorization context and approval state-machine integration remain separate gaps unless verified by current code/tests.

## 4. Dependency isolation — do not stop independent work

Follow `ENGINEERING-DEPENDENCY-ISOLATION.md`:
- L0 core logic: local, deterministic and independently testable.
- L1 simulated integration: Mock/Fake/local Runtime with contract and failure-path tests.
- L2 real provider/API integration: milestone-based; credentials and quotas block only that real integration.
- L3 remote/production closure: consolidate after the architecture's end-to-end flow is ready.

Cloudflare KV free quota and Durable Objects namespace/remote quota are both deferred to final closure. Do not repeatedly provision remote DO namespaces or spend KV writes while implementing unrelated modules. Preserve persistence, lock, idempotency, recovery and audit semantics locally. Other model-provider rate limits, third-party credentials/quotas, Actions limits, VPN/network and preview/device restrictions follow the same isolation rule.

Use explicit evidence states: `LOCAL_PASS`, `MOCK_PASS`, `REMOTE_PENDING`, `REMOTE_PASS`, plus scoped `BLOCKED_QUOTA`, `BLOCKED_CREDENTIAL`, `BLOCKED_PROVIDER` or `BLOCKED_NETWORK`. Never promote a local/mock result to remote pass.

## 5. Verified repository/PR snapshot

The following open PR state was checked on 2026-12-04. These are inventory entries, not approval to merge or evidence of passing checks.

| PR | Branch | State | Scope / handoff note |
|---|---|---|---|
| #407 | `docs/dependency-isolation-policy-20261204` | Open Draft | Repo-wide dependency isolation plus shared agent instructions; test-project run `47149945175` was still running when last checked. |
| #403 | `feat/ueap-workbench-pilot-20261203` | Open Draft | UEAP Workbench vertical pilot; verify exact head and local E2E; remote DO namespace limit remains deferred. PR text still needs reconciliation because it refers to #397 as pending although #397 is merged. |
| #399 | `audit/tool-policy-task-scope-20261203` | Open Draft | Workbench workflow/task scope and permission binding; continue its own hard-constraint evidence. |
| #319 | `hardening/secret-isolation-20261202` | Open Draft | Secret-output isolation; check current-head full CI/runtime evidence, not historical run claims. |
| #355 | `fix/workbench-task-manifest-scope-20261202` | Open, non-Draft | Immutable Manifest and manual Workbench scope; verify required tests and merge gates. |
| #361 | `code/production-deploy-owner-gate-20261202` | Open, non-Draft | Owner-only production deployment gate; do not trigger production deployment without explicit authorization. |
| #363 | `ops/agentos-runtime-health-check-20261202` | Open Draft | Read-only Pages/Worker health verification; remote checks are not a blocker for unrelated architecture work. |
| #296 | `docs/authoritative-14-phase-handoff-20261202` | Open, non-Draft | Historical acceptance/handoff snapshot; reconcile against current main and avoid duplicate handoff sources. |
| #324 | `docs/record-pr314-cloudflare-diagnosis-20261202` | Open Draft | Historical Cloudflare/secret-isolation record; retain accurate evidence and quota status. |
| #328 | `docs/record-controlled-workflow-dispatch-20261202` | Open Draft | Controlled dispatch evidence; do not treat as arbitrary workflow dispatch permission. |

PR #397 is merged; do not repeat its documentation work. Other branches not attached to an open PR may be historical, abandoned, or automation-generated. Do not bulk-edit or revive them without checking ownership and unique commits.

## 6. Known external constraints

- Cloudflare Free account reached the Durable Objects namespace ceiling (error `10067`) during isolated remote Worker E2E provisioning. This blocked provisioning before route tests; it was not a route-test pass or application regression.
- Earlier KV free daily operation limit was also reached (HTTP 429 / error 10048) in a separate run. Do not conflate KV write quota with DO namespace count.
- These remote checks are deferred until final integration. Continue local Wrangler/SQLite DO, local persistence, deterministic mocks and contract tests while preserving the semantic requirements.
- Model-provider rate limits/timeouts are bounded; after configured candidates are exhausted, stop the round and record the failure rather than retrying indefinitely.
- Actions/device/preview jobs can be expensive. Run targeted tests first and full matrices only when the changed scope or milestone requires them. Reuse evidence only for the same SHA, scope and environment.

## 7. Required handoff protocol for every branch/agent

Before work:
1. Read root `AGENTS.md`, this file, `ACCEPTANCE.md`, `PROJECT-MEMORY.md`, and relevant module constraints.
2. Refresh main SHA, branch head SHA, open PR inventory and exact-SHA Actions runs.
3. Search existing work and acceptance evidence; identify the owning PR and avoid duplicate implementation.
4. Record objective, acceptance, allowed paths, authorization and dependencies.

At handoff, include:
- goal and acceptance criteria;
- sender/receiver role and task owner;
- task/correlation IDs (or explicitly state not yet implemented);
- base/head full SHA and changed paths;
- completed work and exact verification commands/counts/run IDs/conclusions;
- skipped, pending and blocked checks, with L0–L3 level;
- authorization/safety boundary;
- remaining gaps and one next action with owner.

Before closing:
- Update the owning PR description and canonical acceptance/handoff docs.
- Inspect exact failing logs before fixing or rerunning.
- Test passed on the relevant SHA before claiming verified.
- Merge only under current user direction and repository gates; then record merge SHA and post-merge evidence.
- Do not claim project-wide completion based on a single Workbench pilot.

## 8. Current next actions

1. Finish PR #407's focused documentation validation; do not wait for remote Cloudflare resources. Its current full test-project workflow may still be running and must be checked before deciding whether it is useful for this documentation-only change.
2. After #407 is merged, update active branches that were not rebased to main; the synchronization commits in this rollout are a temporary bridge.
3. Continue PR #403 UEAP Workbench pilot and correct its stale #397 dependency statement; verify current-head local E2E and event ordering.
4. Map UEAP into conversation/AgentOS task intake, Team Orchestrator assignment/handoff, Model Gateway and Tool Hub calls, Workflow transitions, and memory/knowledge writeback. Track integration coverage; do not imply all agents are unified until each path is verified.
5. Reconcile duplicate/stale PR inventory and merge completed, verified work according to the existing acceptance policy.

**Handoff status:** Shared agent instructions and branch-level continuity synchronization are being established in PR #407 and the currently open PR branches. This is a governance/documentation rollout, not proof that runtime event propagation or all AgentOS entry points have already been implemented.


## 9. Primary GPT conversation workstreams (cross-chat coordination)

The repository's ChatGPT/GPT primary assistant may work with the user through multiple separate conversation branches. These conversations are parallel workstreams of **one project**, not independent projects and not the same thing as GitHub coding agents. Their mandatory coordination rules are in [GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md](./GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md); every GPT conversation doing GitHub work must read it before continuing.

### Canonical active workstream register

| workstream_id / task_id | Owner role | Objective / owning PR | Status | Last verified SHA | Next action |
|---|---|---|---|---|---|
| GPT-COORD-407 / cross-chat-coordination | Project coordination GPT (this workstream) | Add and validate cross-conversation protocol in PR #407 | VERIFYING | `a55f1011472e0e1e2b5cec980be415209b5f51f0` (latest code/docs commit before this register refresh) | Verify the final register commit on its exact SHA; update this row after the check completes |

This is the single canonical register; do not create a parallel task spreadsheet or competing list in another Markdown file. Update the row when ownership/status/SHA changes. Add one row per genuinely active task; remove or mark terminal rows when completed, cancelled or superseded. Do not invent conversation IDs: use a stable workstream/task label and owning PR/branch.

### Start/resume handshake

Every GPT conversation must read this file, `GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md`, `AGENTS.md`, `ACCEPTANCE.md` and `PROJECT-MEMORY.md`; refresh current main SHA, its target PR/head SHA, open PR inventory and exact-SHA Actions evidence; inspect the register for an existing owner; then declare a bounded task and next action before GitHub writes. If another workstream owns it, do not duplicate it. A handoff must be committed to this register and the owning PR, then independently verified by the receiver.

### Important capability boundary

Separate ChatGPT conversations do not automatically share unsaved context or know each other's current in-chat activity. GitHub files/PRs/commits/Actions are the durable shared bridge. This protocol standardizes that bridge; it does not claim automatic cross-chat messaging, live locks or runtime UEAP implementation.


## Global architecture ledger and installation freeze (2026-12-04)

- Canonical architecture gap ledger: [GLOBAL-ARCHITECTURE-GAP-MATRIX.md](./GLOBAL-ARCHITECTURE-GAP-MATRIX.md).
- Upper-level module target: [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md). Acceptance evidence remains in `ACCEPTANCE.md`; durable decisions/constraints remain in `PROJECT-MEMORY.md`; this file remains the single active workstream register.
- Do not create a second architecture status spreadsheet or duplicate task ledger. Update the matrix for module maturity/gaps and this register for owners/active workstreams.
- **GLOBAL_INSTALLATION_FREEZE: ACTIVE (2026-12-04; until explicit user release).** No dependency/browser/system installs; no dependency additions/lockfile changes; no workflow dispatch or documentation PR update that would implicitly execute install steps. Read-only inspection and Markdown-only updates continue. Installation-dependent verification is `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`, not PASS.
- This freeze applies across all conversations, branches, agents and workflows. A local branch cannot override it.
