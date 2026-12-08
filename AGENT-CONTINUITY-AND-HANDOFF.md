# Agent Continuity & Project Handoff

**Snapshot date:** 2026-12-04  
**Repository:** `tianxin1300/openmanus-gateway`  
**Main SHA checked:** `2d567169d886009aaacc7e5a644d92264b0ecb0d`  
**Coordination PR #407 head checked:** `34b3687d19e4886a3831e264f1191756f932a62e`  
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

- **P0 — existing commitments closure:** finish and evidence existing AgentOS, Gateway, Workbench and historical commitments; close each accepted item against its existing denominator rather than expanding P0 indefinitely.
- **P1 — AI Team Orchestrator:** current main product. P1 is complete only after both gates pass: **P1-A** real read-only Planner → Executor → Reviewer → Orchestrator collaboration using at least two distinct model IDs, structured handoff, independent Reviewer rejection, bounded stop and real-model evidence; **P1-B** after P1-A, one user-authorized real task change within Workbench Manifest/`allowed_paths`, server-side permissions and approval gates, independently verified with Diff/test/delivery evidence. P1-A alone is not P1 complete.
- **P2 — Model & Runtime Gateway:** official account authorization, model/provider and Runtime access, routing and bounded fallback.
- **P3 — Tool Hub:** tool discovery, provenance, installation/connection lifecycle and authorization management; installation remains frozen until the user explicitly releases the global freeze.
- **P4 — Workflow Engine:** unified task orchestration, state, pause/resume/cancel, idempotency and recovery.
- **P5 — Trust & Governance:** productize unified permissions, approvals, audit and policy enforcement; security controls remain mandatory from P0 across every phase.
- **P6 — Knowledge & Observability:** shared team memory, traceability, evidence and runtime observability.
- **P7 — open infrastructure and ecosystem:** Manifest, Registry, A2A/protocol interoperability and Agent Network as long-term foundations driven by real P0–P6 needs.

This P0–P7 sequence is the only global priority system and follows `CORE-CAPABILITY-ARCHITECTURE.md`. Module-specific acceptance IDs (Workbench 14 items, hard-constraint audit, AgentOS UCK, Audit Core and UEAP) retain their own denominators and namespaces. AgentOS is one Agent's cognitive core; UEAP is the shared execution/handoff contract; Audit Core records facts; none of them replaces AI Team Orchestrator.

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
| #407 | `docs/dependency-isolation-policy-20261204` | Open Draft | Repo-wide dependency isolation plus shared agent instructions; latest checked head `34b3687d19e4886a3831e264f1191756f932a62e` is Markdown-only (`[skip ci]`). `GLOBAL_INSTALLATION_FREEZE` now blocks installation-bearing CI/Preview; no current-head PASS is claimed. |
| #403 | `feat/ueap-workbench-pilot-20261203` | Open Draft | UEAP Workbench vertical pilot; separate owner/workstream. Verify its exact head and eligible local E2E when permitted; remote DO namespace limit remains deferred. PR description correctly records #397 design docs as merged at `2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`; this pilot is not project-wide UEAP completion. |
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

1. Continue read-only source and historical evidence mapping into section 9 of `CORE-CAPABILITY-ARCHITECTURE.md`; record acceptance outcomes in `ACCEPTANCE.md`; do not install dependencies or trigger installation-bearing workflows.
2. Reconcile the 10 open PRs against current main and the matrix; assign owners only after an explicit claim/handoff is recorded.
3. Keep PR #403 as a bounded UEAP Workbench pilot; do not infer project-wide UEAP coverage from it.
4. After the user explicitly releases GLOBAL_INSTALLATION_FREEZE, schedule only the minimum required verification for the exact current SHA; until then installation-dependent checks remain blocked, not passed.
5. Do not merge or deploy without the user's applicable authorization and existing acceptance gates.

**Handoff status:** Shared agent instructions and branch-level continuity synchronization are being established in PR #407 and the currently open PR branches. This is a governance/documentation rollout, not proof that runtime event propagation or all AgentOS entry points have already been implemented.


## 9. Primary GPT conversation workstreams (cross-chat coordination)

The repository's ChatGPT/GPT primary assistant may work with the user through multiple separate conversation branches. These conversations are parallel workstreams of **one project**, not independent projects and not the same thing as GitHub coding agents. Their mandatory coordination rules are in [GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md](./GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md); every GPT conversation doing GitHub work must read it before continuing.

### Canonical active workstream register

| workstream_id / task_id | Owner role | Objective / owning PR | Status | Last verified SHA | Next action |
|---|---|---|---|---|---|
| GPT-COORD-407 / cross-chat-coordination | Project coordination GPT (this workstream) | Repository-wide cognition reconciliation: P0–P7/P1 gates, document authority, connector procedure deduplication and gap-ledger consolidation | IN_PROGRESS / DOCS_ONLY / INSTALLATION_FROZEN | `34b3687d19e4886a3831e264f1191756f932a62e` (last fully reconciled PR #407 docs head before the handoff refresh commit; Markdown-only `[skip ci]`; no current-head CI PASS claimed) | Continue repository-wide conflict/link/unique-content audit; reconcile stale snapshots against current main and keep the single active-workstream register current |
| GPT-AGENTOS-1338 / total-agent-registry-foundation | Project execution GPT (same primary workstream; user-directed scope) | Task-first Total Agent command center plus account-scoped Agent capability registry; next: verified A2A/MCP handshake, capability proof, revocation and dispatch binding | IN_PROGRESS / CODE_AND_UI | `601f5b5f6f432a39f054fba59be484bf187daa4f` (PR #1338 exact head; 9 exact-source V8 KV-mock assertions PASS; local ZIP 846/846 is separate non-matching baseline evidence) | Continue the Agent connection verification and real dispatch contract on PR #1338; do not mark declared agents as connected or schedulable |

This is the single canonical register; do not create a parallel task spreadsheet or competing list in another Markdown file. Update the row when ownership/status/SHA changes. Add one row per genuinely active task; remove or mark terminal rows when completed, cancelled or superseded. Do not invent conversation IDs: use a stable workstream/task label and owning PR/branch.

### Start/resume handshake

Every GPT conversation must read this file, `GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md`, `AGENTS.md`, `ACCEPTANCE.md` and `PROJECT-MEMORY.md`; refresh current main SHA, its target PR/head SHA, open PR inventory and exact-SHA Actions evidence; inspect the register for an existing owner; then declare a bounded task and next action before GitHub writes. If another workstream owns it, do not duplicate it. A handoff must be committed to this register and the owning PR, then independently verified by the receiver.

### Important capability boundary

Separate ChatGPT conversations do not automatically share unsaved context or know each other's current in-chat activity. GitHub files/PRs/commits/Actions are the durable shared bridge. This protocol standardizes that bridge; it does not claim automatic cross-chat messaging, live locks or runtime UEAP implementation.


## Global architecture ledger and installation freeze (2026-12-04)

- Canonical architecture and gap/maturity record: [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md), especially section 9. Acceptance evidence remains in `ACCEPTANCE.md`; durable decisions/constraints remain in `PROJECT-MEMORY.md`; this file remains the single active workstream register.
- Do not create a second architecture status spreadsheet or duplicate task ledger. Update section 9 of CORE for module maturity/gaps and this register for owners/active workstreams.
- **GLOBAL_INSTALLATION_FREEZE: ACTIVE (2026-12-04; until explicit user release).** No dependency/browser/system installs; no dependency additions/lockfile changes; no workflow dispatch or documentation PR update that would implicitly execute install steps. Read-only inspection and Markdown-only updates continue. Installation-dependent verification is `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`, not PASS.


### 开发与 Actions 继续运行的明确规则（优先于历史快照中的简写）

**GLOBAL_INSTALLATION_FREEZE 不是代码开发、提交、推送、PR 或所有 GitHub Actions 的总冻结。** 冻结期间仍可在获授权的临时分支正常编码、提交、推送和更新 PR；可运行仓库现有环境已具备、无需安装依赖/浏览器/系统组件的测试；可正常使用不触发安装步骤的针对性 Actions 验证。不能把“只读与 Markdown 治理”这类特定文档工作线的范围，扩大成所有 GPT 对话的项目级禁令。

执行节奏：把同一批相关改动合并成有意义的提交；先运行受影响范围的测试，再按验收要求集中运行必要 Actions；复用同一 SHA、同一范围、同一环境下仍然有效的证据；不得为节省额度而省略必要验证，也不得为制造进度重复提交或重复运行相同验证。失败先读取完整 Job 日志再修复。

冻结仅阻止依赖/浏览器/系统安装、新增依赖或 lockfile，以及会执行这些安装行为的 workflow/dispatch。**Build 开关是独立门禁**，按项目当前明确设置执行，不能从安装冻结推导出 Build 或所有 Actions 一律允许/禁止。每项未运行或受阻验证仍须如实标记 BLOCKED / SKIPPED / NOT RUN，不得写成 PASS。
- This freeze applies across all conversations, branches, agents and workflows. A local branch cannot override it.


---

## 2026-12-04 — PR #407 文档主线继续交接

- **当前 workstream：** `GPT-COORD-407 / cross-chat-coordination`，继续由项目协调 GPT 负责；本轮没有创建第二个 workstream 或重复 PR。
- **main SHA：** `2d567169d886009aaacc7e5a644d92264b0ecb0d`。
- **PR #407 branch：** `docs/dependency-isolation-policy-20261204`；本轮核验的文档提交 `34b3687d19e4886a3831e264f1191756f932a62e`，相对 main 102 ahead / 0 behind；PR 保持 Draft。
- **PR #397：** 已合并，merge SHA `2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`。旧 #396 不再是当前待办。
- **PR #407 Run：** `47149945175` 已取消；Node/Build/Pages Preview/Chromium readiness/iPhone 14 Chromium 与 WebKit 已执行步骤成功；iPhone 13 Pro WebKit 取消，iPad 9、GitHub lifecycle、Workbench merge transaction 跳过。不得记为完整验收通过。
- **全局冻结：** GLOBAL_INSTALLATION_FREEZE 生效。不得为文档 PR 重新触发安装依赖的 CI/Preview；后续验证状态为 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`，该句仅描述 PR #407 文档治理工作线的范围，不构成全项目开发或 Actions 禁令。
- **本轮允许路径：** 仅本 PR 的 Markdown 文档。未修改 main、Worker、应用代码、Workflow、Secrets、KV/DO 或 Cloudflare 资源；未合并、未部署。
- **下一步：** 继续对全仓权威 Markdown 做链接、状态冲突、历史快照标注和唯一来源核对；只修可证实的文档冲突，不扩展功能范围。完成文档自检后更新 PR 描述和本登记；不得触发安装型验证。



## 2026-12-04 — P0 证据映射续接

- **唯一 workstream：** `GPT-COORD-407 / cross-chat-coordination`；不新建重复 PR/工作流。
- **当前文档 head：** 本次新增硬约束审计快照后为 `0b8e9c7c8fea9bc20fbae9a6ebbb89ed0777c500`；随后 ACCEPTANCE 与本登记继续追加提交，接手时必须重新读取 PR #407 head，不得把此 SHA 当成最终最新值。
- **main：** `2d567169d886009aaacc7e5a644d92264b0ecb0d`。
- **本轮只读核对：** PR #399 head `f26822392bc19d2aeef6d7c0ca03a99cd3467629`（49 ahead / 2 behind，Run 47151601541 success）；PR #403 head `bdfd0ceb42857be909f7046ccb2a4213c6b3ad1e`（27 ahead / 2 behind，Run 47151577794 success）。#399 远程 DO E2E 受 Cloudflare error 10067 阻断；#403 的绿色 test-project 不能替代全局 UEAP/远程 DO 证明。
- **本轮文档改动：** 在 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` 追加 P0 分支证据与 10 项核销状态快照，并同步 `ACCEPTANCE.md`。不修改 #399/#403 的 Worker/Workflow，不改变 main。
- **验收状态：** Workbench 十项仍 2/10 已核消、8/10 整改中；第 3 项与第 7 项 OPEN。PR #407 当前 head 无 Actions Run；保持 Draft，不合并、不部署。
- **冻结边界：** GLOBAL_INSTALLATION_FREEZE 仍有效。PR #407 文档治理工作线当时仅继续只读与 Markdown 治理；不得触发安装依赖型 CI/Preview、Playwright 或系统依赖安装。此历史记录不限制其他工作线的正常代码提交与无安装测试。对应验证标记 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`。
- **下一步：** 继续只读审计 main 的本地 Runtime、UEAP task lineage/Manifest/checkpoint/approval/audit event 代码与测试；按 P0 既有验收逐项映射，遇到原始定义缺失标记 `NEEDS_RECOVERY`。不因 Cloudflare KV/DO 远程配额暂停独立 L0/L1 工作。


## 2026-12-04 — UEAP P0 源码映射与文档续接

- main 基线：`2d567169d886009aaacc7e5a644d92264b0ecb0d`。只读检查 `worker.js` 后，已将 P0 代码映射写入 CORE 第 16 节：`codeTaskRecord/Load`、`codeWorkflowContext`、Manifest、Checkpoint、Verification/Delivery Evidence、CodeRunner lock、phase mapping、owner/confirmation 门禁。
- 已明确的代码缺口：main 未证实统一 event_id/correlation_id/稳定 Actor/authorization_context/approval_id 和服务端生命周期迁移校验。现有 request_id/task_id、events type/at、布尔确认不能冒充完整 UEAP。
- 对应测试入口：task-id-lineage、task-id-workflow-context、task-manifest、task-checkpoint-rollback、workbench-behavior、workbench-acceptance、workbench-secret-isolation。仅做源码/文件名核对，没有运行测试。
- PR #399/#403 继续由各自 owner 负责，不接管其 Worker/Workflow。#399 远程 DO 资源 error 10067 是外部验收阻塞，不是本地 L0/L1 停止理由。
- PR #407 最新核验 head（写入本登记前）为 `38c60aca52ccc9f6c98ca59932f2800e893ca733`；本次文档提交后必须重新读取 PR head 与 compare，不得沿用旧 SHA。
- 安装冻结继续有效：不触发安装型 Actions/Preview；本条只记录当时该文档工作线的范围，不限制其他工作线正常开发、提交和无安装验证。


## 2026-12-04 — 最终文档 head 与冻结状态

- 本次最后一轮文档更新前，PR #407 head 为 `5e17bc8eddae565bad6e4c47a20ff3a29dd796af`；main 基线 `2d567169d886009aaacc7e5a644d92264b0ecb0d`。本次仅更新 Markdown，随后需以 GitHub PR 当前 head 作为唯一最新值。
- 当前提交范围仍为文档治理；PR 保持 Draft。精确最新 head 没有 Actions run 时，不得记为 CI PASS，不得合并或部署。
- 权威映射：CORE 第 16 节为 P0/UEAP main 代码入口与缺口；CORE 第 17 节为 PR #407 当前状态；WORKBENCH-HARD-CONSTRAINT-AUDIT 的 2026-12-04 快照为十项硬约束/PR #399/#403 证据；ACCEPTANCE 记录相应验收边界。
- Workbench 十项硬约束保持 2/10；第 3 项、第 7 项 OPEN。P0 代码映射已完成，UEAP P0 仍需实现/核验，不得将文档同步标记为工程完成。
- GLOBAL_INSTALLATION_FREEZE 仍有效；不得触发安装型 Actions、Preview、Playwright 或依赖安装。本条不禁止无安装步骤的必要测试与 Actions。


## 2026-12-04 — PR #407 冻结期复核续接

- 复核基线 main：`2d567169d886009aaacc7e5a644d92264b0ecb0d`。本次读取到 PR #407 分支 HEAD：`ec705b468008a8cb82c8a958c15ac7f4749bb495`；该 SHA 是本段追加前的被检查版本，追加本段会产生新提交，接手时必须重新读取 PR 最新 head。
- GitHub compare：120 commits ahead / 0 behind，21 个文件变更；PR Open Draft、mergeable=true。精确 HEAD 的 pull_request Actions 列表为空，无当前 HEAD CI 通过证据。
- PR #407 的 21 个变更路径均为 Markdown 文档；本次只做静态文档核对与证据登记，不触发安装型 CI/Preview，不修改 Worker、Workflow、Secrets、Cloudflare 资源或生产环境。
- #407 仍不能宣称完整验收通过或合并。下一步是静态审查文档相对链接、规则交叉引用及状态快照一致性；任何安装依赖型验证继续标记 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`。
