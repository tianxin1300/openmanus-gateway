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

### 2026-12-05 PR #399 continuation — shared policy evaluator implementation

- Active owner: current assistant session; owning PR remains #399 on `audit/tool-policy-task-scope-20261203`.
- Implemented `workbenchPolicyDecision` in `worker.js`; Workbench verify/deploy/both and FS_TOOLS now use the same operation-aware scope/resource decision contract. Resource claims are matched by kind/token and require a non-empty exact type when the operation declares one.
- Updated `tests/agent-tool-policy.test.cjs`: TOOL-POLICY-009 now asserts shared evaluator use; TOOL-POLICY-010/011 cover typed resource claim failures and invalid operation/access combinations.
- Implementation commits currently include `d2999e7b`, `8220df1a`, and `558a35d0` (plus subsequent documentation commits). Re-fetch the actual branch HEAD before validation; earlier run evidence on `75510df` does not apply to a later HEAD.
- Next action: run the repo's `test-project.yml` fast-validation path through controlled relay on the exact latest branch SHA. That workflow's L1/L2 jobs use runner-provided Node and do not install dependencies or invoke Build; L3 is only enabled for the designated acceptance branch under workflow_dispatch. Do not trigger Build, installation, Preview, Worker deployment or production. Inspect any failing logs before fixing. Item 3 remains open.

### 2026-12-05 — PR #399 first exact-head test findings and corrections

- Exact-head Run `47390281184` on SHA `7f9cfc2de12f3837dd5d6100ae36379e07dc0e6b`: L1 executed 906 tests, 902 passed and 4 failed; L2 was NOT_REQUIRED. The complete failing test logs were inspected.
- Root causes: (1) TASK-WORKFLOW-07 expected the former three-argument workflow-context call and was updated to assert explicit operation identifiers; (2) FSP-024 expected a literal `drive_file` claim despite the existing folder/file conditional and was corrected to assert the actual conditional; (3) FSP-042 used a source boundary preceding `fsTMinutes` and was corrected to the next function; (4) FSP-041 exposed that a user-supplied Feishu minute URL must bypass persisted-resource selection, so the evaluator now requires a persisted minute claim only when the URL is not the current user's message link.
- These are focused compatibility/logic corrections based on full logs, not test suppression. The next exact-head L1/L2 run is pending. No Build, dependency installation, Preview, Worker deployment or production operation was run.

### 2026-12-05 — PR #399 second exact-head validation and final test correction

- Run `47390649706` on SHA `3fcf51b1f55e193cd5fa3349e874f8810422c6e2`: 905/906 L1 tests passed; the only failure was TASK-WORKFLOW-07's new regex assertion, which had one extra escaping layer. The full log confirmed the Worker call sites had the correct explicit operation strings; the test expression was corrected without changing runtime behavior.
- The prior three failures (FSP-024, FSP-041, FSP-042) passed after the focused fixes. L2 was NOT_REQUIRED; L3/L4 were skipped by the workflow_dispatch branch conditions. No Build, dependency installation, Preview or deployment ran.
- Revalidation is pending on the next exact full SHA. Item 3 remains open.

### 2026-12-05 — PR #399 exact-head L1 recovery

- Run `47390875115` on exact full SHA `17625aab1a30b8f0150b8e1ecdfe57677941cb03`: **906/906 L1 PASS, 0 failed**. The planner selected 49 L1 test files; the run output confirms all 906 tests passed.
- L2: `NOT_REQUIRED` (planner selected no affected L2 files; no L2 test execution is claimed). L3 and L4 were skipped by this workflow_dispatch run's branch-specific conditions. Installation-freeze status job was skipped; no install, Build, Preview, Worker deployment or production operation ran.
- This confirms the shared evaluator implementation against the current code/test SHA, but does not close item 3. Because `worker.js` changed, a pull_request-event run is still needed for the applicable L3 GitHub lifecycle E2E; no real Worker runtime bypass proof is claimed.

### 2026-12-05 — PR #399 model-provider origin and redirect boundary

- Continued the third tool-policy audit downstream into shared model routing. Added `modelProviderUrl` / `modelProviderFetch`: provider calls now require HTTPS, reject credentials, ports, fragments, IP literals, localhost/private-style hostnames and unapproved origins; all wrapped requests force `redirect: "error"` so credentials cannot follow a provider redirect to another origin.
- Static provider hosts are explicitly enumerated. The configured Toter/Toter2/Coze endpoint overrides are allowed only as public HTTPS DNS hosts and remain subject to the same redirect and local/private target rejection.
- Routed Workbench `codeLLM`, shared OpenAI-compatible chat/stream paths, Gemini, Claude, Coze, provider model discovery/probes, OpenRouter image generation, Groq transcription, HuggingFace inference, and Pollinations image requests through the shared transport. FS_TOOLS `ask` and `translate` inherit this transport through the shared model router.
- Added MODEL-PROVIDER-001..004 for origin validation, configured-host boundaries, redirect rejection and cross-surface call-site coverage. Exact-head L1/L2 validation is pending. No Build, dependency installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 provider transport test-harness correction

- Run `47392255347` on SHA `aa2795fd37458eaae736ffbfe8eeb94f1cbc80c6`: L1 had 910 tests, 901 passed and 9 failed. All 9 failures were in `tests/code-mode-providers.test.cjs`'s isolated `codeLLM` VM harness: the harness extracted `codeLLM` but not its newly shared `modelProviderFetch` dependency, so its mock never received requests. The production implementation was not the failure source.
- Updated the harness to load the real provider transport helper and added an assertion that OpenRouter requests set `redirect: 'error'`. This preserves the real security boundary in tests rather than stubbing it away. New MODEL-PROVIDER tests cover HTTPS/origin restrictions, configured public Toter/Coze hosts, local/private rejection and redirect behavior.
- Exact-head revalidation is pending. No Build, dependency installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 codeLLM VM harness syntax fix

- Run `47392545986` on SHA `d892ce1d939a9303ff14cefe590c31029af46e2d`: 817/818 L1 test files passed; `tests/code-mode-providers.test.cjs` failed to parse because the test edit inserted a literal `\\n` sequence into a JavaScript statement. The test harness also needed the `URL` global injected for the real provider URL validator.
- Corrected the newline and VM context setup. This is a test-harness-only correction; no production code behavior was changed in response to this failure. Exact-head L1 revalidation is pending.

### 2026-12-05 — PR #399 inline codeLLM test harness alignment

- Run `47392797746` on SHA `15fa7adf03e86b50c6ae75fec235e1eca006fce3`: L1 had 910 tests, 908 passed and 2 failed. The remaining two were separate inline VM tests in `tests/code-mode-providers.test.cjs` that extracted only `codeLLM`, not its new shared provider transport helper. The main `loadCodeLLM` harness had already been corrected; these two inline harnesses were missed.
- Updated both inline harnesses to include the real URL/redirect helper and assert that every provider request sets `redirect: 'error'`. No production behavior was changed in response to these test failures. Exact-head L1 revalidation is pending.

### 2026-12-05 — PR #399 expanded shared Workbench operation coverage

- Extended the shared operation catalog beyond verify/deploy/both. Workbench branch create/diff/reject/save/preview/discard/merge, code completion, auto-debug repair/rollback, pending accept/discard, and history rollback now have explicit operation/access entries.
- Added `codeWorkbenchPolicyEvaluate` to bind each task operation to the authenticated owner, exact repo/ref, persisted task record, immutable manifest, checkpoint and selected file paths. Branch creation is the only allowed unpersisted-task operation and uses the server-normalized manifest; save/complete can select an allowed manifest path before its first checkpoint, while other write/restore/merge operations require checkpointed paths.
- Routed the corresponding high-impact Workbench execution paths through the helper, while retaining their existing one-time confirmations, lock, SHA and GitHub host/repo guards. FS_TOOLS and model-provider requests remain on the same shared policy/transport contracts.
- Added TOOL-POLICY-012..014 for operation access mapping, task/checkpoint/path binding, and shared evaluator call-site coverage. Exact-head L1/L2 validation is pending; item 3 remains open. No Build, installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 expanded policy harness failures and fixes

- Run `47394654915` on SHA `e4fbc280eaeb313d512ea26145e53008471dc9ae`: L1 executed 913 tests; 815 passed and 98 failed. Full logs were inspected by failure class.
- Root causes and corrections: the new operation-specific policy calls exposed isolated VM harnesses that did not provide the shared policy evaluator (Workbench acceptance/phase1, completion and auto-debug tests); those harnesses now inject an explicit permissive policy stub for behavior tests, while TOOL-POLICY-012..014 exercise the real evaluator directly. The completion harness also now supplies the task context it previously omitted. The auto-debug rollback closure had a real duplicate `const taskId` declaration in one scope; renamed the terminal-state variable. TOOL-POLICY-011 was updated to the unified access-mismatch reason.
- No test was removed or skipped to hide a failure. Exact-head L1 revalidation is pending. L2 was NOT_REQUIRED; L3/L4 skipped in workflow_dispatch. No Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 policy integration compatibility corrections

- Run `47395389176` on SHA `cd2e41232c881d91a1b75fe4c3fff0eca367a997`: L1 had 913 tests, 870 passed and 43 failed. Full failure logs showed most failures were isolated test harnesses missing the newly shared policy functions; updated permission, Workbench behavior, rollback, acceptance, completion and auto-debug harnesses to inject explicit policy stubs while the dedicated TOOL-POLICY-012..014 tests continue to execute the real evaluator.
- The logs also exposed an actual compatibility case: legacy user-owned branch records may predate `task_id`. Added a narrowly scoped discard decision based on the server-stored repo/branch record for those legacy branches; task-bound branches still require the owner-bound task manifest and checkpoint. This preserves explicit discard without weakening save/merge/preview/rollback gates.
- The auto-debug duplicate declaration was fixed in the preceding commit. Exact-head L1 revalidation is pending; no Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 merge-path task binding and fixture correction

- Run `47396205152` on SHA `39f34647f96d2294c0a2acc64c9abf3fcc6d466b`: L1 had 913 tests, 896 passed and 17 failed. All 17 were merge-path fixtures that represented branches without a persisted task ID/checkpoint; the new merge preflight correctly denied those unbound branches before GitHub compare/merge operations.
- Updated normal merge fixtures to include explicit owner/repo/task IDs and checkpointed manifests. Added WB-MERGE-TASK-01 to prove legacy unbound branches fail closed before GitHub calls. The separate legacy discard path remains available only against the authenticated user's server-stored branch record, because cleanup must remain recoverable for pre-task-ID branches.
- Added coverage that only branch creation may use the unpersisted-task exception; all other task operations require a persisted task. Exact-head L1 revalidation is pending. No Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 merge request task-id fixture alignment

- Run `47397012397` on SHA `b178584c291f61d8cdcf4f80190c7be5f2c8702f`: L1 had 914 tests, 899 passed and 15 failed. The failures were merge tests still submitting the pre-task-binding request shape without `task_id`; the current Workbench UI already sends `activeBranchRecord.task_id`, so these fixtures did not represent the live request contract.
- Updated merge fixtures to carry the persisted task ID and owner/repo/ref checkpoint. Added an explicit unbound-legacy merge rejection test; taskless legacy discard remains separately scoped to the user's server-owned branch record. No frontend code change was required because the UI merge request already includes `task_id`.
- Exact-head L1 revalidation is pending. No Build, installation, Preview, deployment or production operation ran.

## 2026-12-05 — Workbench item-3 handoff checkpoint

Continue only on PR #399 branch `audit/tool-policy-task-scope-20261203`. Keep PR #399 Draft and do not merge or touch main. The code/test SHA `f99272dc24bf48bd9454ebcc3250d62a6f7d8583` has exact L1 evidence Run `47404390332`: 923/923 passed. The fixes cover FSP-046–050, TSP-023–025, and TOOL-POLICY-015: minute URL/token binding, persisted task-manifest/checkpoint path enforcement before workflow dispatch, and routing Workbench GitHub file reads/writes through `codeGhApi`.

**Item 3 is not closed.** L3 is required for `worker.js` changes but was skipped by manual dispatch because the frozen `test-project.yml` restricts manual L3 to `code/workbench-acceptance-phase1-20261128`. L4 is not required for this server-only change. Do not trigger Build, dependency installation, Cloudflare Preview, Worker deployment, or production operations. Before further edits, read the current status and exact remaining gates in `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` and `docs/TOOL-POLICY-TASK-SCOPE-FOLLOWUP.md`. Do not repeat fixed work absent a reproducible regression or new security gap.

## 2026-12-05 — Workbench item-3 redirect SSRF checkpoint

On `audit/tool-policy-task-scope-20261203`, fixed the public URL reader and screenshot connector redirect-follow gaps. `readPage` validates every manual redirect hop and stops unsafe chains before Jina fallback; screenshot title preflight validates each hop and delegates only the final validated public URL. Shared host guard covers private/reserved IPv4 and local IPv6 ranges. Tests TSP-026–029 passed in Run `47407300977`, exact code/test SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`: **927/927 L1 PASS**.

L2 NOT_REQUIRED; L3 remains required for `worker.js` and was skipped by manual dispatch; L4 not selected. DNS rebinding and third-party screenshot-provider fetch behavior remain unproven/residual. No Build/install/Preview/deploy/production operations. Keep PR #399 Draft, do not merge. Continue remaining cross-entry-point/resource-ownership review and required L3 evidence. Do not repeat fixed tests unless a regression appears.

## 2026-12-05 — FS_TOOLS resource gates cross-check

Do not repeat the Bitable/chat/group work: exact table_id+app_token claims and write/clear gates are covered by FSP-032/033; chat/group and member resource claims by FSP-026 and FSP-034–037; ask/translate shared provider transport by FSP-031 and MODEL-PROVIDER-004. These are L1/unit-level only. Remaining item-3 work is isolated Worker runtime/L3 evidence and explicit DNS-rebinding / third-party screenshot-provider residual review. Item 3 remains OPEN; PR #399 stays Draft.


## 2026-12-05 — Cross-conversation execution guardrail (mandatory)

Do not restart dependency/permission discovery from zero in each conversation. Read the current branch's AGENTS.md, PROJECT-MEMORY.md, ACCEPTANCE.md and owning audit document before planning. Existing GitHub Connector/Relay access must be checked and used before claiming no connector or permission.

Workers Builds are intentionally disabled in this phase; do not trigger them. KV/DO remote provisioning and remote Preview are deferred, not development blockers. Missing KV binding in local/isolated execution is expected; use local fakes for L0/L1. A present binding throwing on read is a distinct injected failure test. Keep remote runtime evidence pending without blocking independent code/test work.

For every alleged blocker, record its status, source document/evidence, affected level and next independent action. Only reopen an intentionally deferred or previously resolved blocker when new evidence changes its state. Never repeat stale blocker claims or ask the user to re-authorize an action already covered by current repository permissions and documented Relay procedures. Do not treat skipped L3 as passed; equally, do not let skipped L3 prevent L0/L1 work.


## 2026-12-05 — current Tool Policy Audit handoff

Current PR #399 code/test SHA: `0ecf337d34e6fa698b77168d84e7f5c5ab15e20d`.

- L1 Run [47433514871](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47433514871): **947/947 PASS**.
- L2: `NOT_REQUIRED`.
- L3 Run [47433858510](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47433858510): **PASS** for GitHub branch/PR lifecycle and Workbench merge transaction, including CAS rejection and cleanup.
- L4: `SKIPPED`.
- The designated L3 branch `code/workbench-acceptance-phase1-20261128` has been restored to its original SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- Do not repeat TOOL-SCHEMA-001..005 or TSP-030..034 without a regression. All 27 registered FS_TOOLS have typed schemas and missing schemas fail closed; task-record KV read failures return 503. Read-only file/tree endpoints are separate repo-level read scope; legacy workflow dispatch is owner/confirmation gated.
- Do not run Build/install/Preview/Worker deployment/production operations.

Next work is limited to the remaining actual item-3 gaps: connection-time DNS rebinding/egress enforcement, Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence. These residuals do not block independent L0/L1 work. Item 3 remains OPEN; PR #399 stays Draft/unmerged.


## 2026-12-05 — latest code/test handoff (supersedes 0ecf337d)

Latest tested code/test SHA: `364c85f89fbb0433c400572183474f7c487bdf44`.

- L1 [Run 47435022803](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435022803): **949/949 PASS**.
- L2: `NOT_REQUIRED`.
- L3 [Run 47435149843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435149843): **PASS** for GitHub lifecycle and Workbench merge transaction, including full merge, CAS rejection, competing-commit preservation, and cleanup.
- L4: `SKIPPED`.
- L3 branch `code/workbench-acceptance-phase1-20261128` restored to `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- AI `codeProject()` now has unified policy gates before branch creation and each staged file write. Do not repeat TASK-MANIFEST-06/P2-OVERVIEW-010 or TOOL-SCHEMA-001..005/TSP-030..034 absent regression.
- No install/Build/Preview/Worker deployment/production operation.

Remaining work: establish connection-time DNS rebinding/egress enforcement, verify or disable provider-side screenshot fetch behavior, and obtain real isolated Cloudflare Worker runtime bypass evidence. Cloudflare VPC `cf1:network` Gateway egress is a research candidate only; not configured and not accepted as a security PASS. Item 3 remains OPEN; PR #399 remains Draft/unmerged.


## 2026-12-05 — latest exact-head verification (supersedes prior 364c checkpoint)

Current PR #399 head and L1 code/test SHA: `a81bb80fc812cad13478558bf04305f99bac711f`. PR remains Draft and unmerged.

### Latest exact evidence

- L1 [Run 47435958717](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435958717), exact head `a81bb80fc812cad13478558bf04305f99bac711f`: **951/951 PASS, 0 failed**.
- L2: `NOT_REQUIRED`; no affected module integration suite was selected.
- L3 [Run 47435149843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435149843), executed on code SHA `364c85f89fbb0433c400572183474f7c487bdf44`: **PASS** for GitHub branch/PR lifecycle and Workbench merge transaction, including full Worker merge, two-parent/history verification, non-fast-forward CAS rejection, competing-commit preservation and disposable-ref cleanup; main SHA unchanged.
- L3 equivalence check: comparing `364c85f89fbb0433c400572183474f7c487bdf44` to `a81bb80fc812cad13478558bf04305f99bac711f` shows only Markdown records and test files changed; `worker.js` is unchanged. Its exact blob SHA on the current head is `3d086c867bc28e3f68d987bcd63513270699dbe6`, so the L3-tested Worker implementation is identical. This is code-equivalent L3 evidence, not a claim that the full commit SHA was identical.
- The designated L3 branch `code/workbench-acceptance-phase1-20261128` was restored and re-read at `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- L4: `SKIPPED`. No dependency installation, Build, Preview, Worker deployment or production operation occurred.

### Failure-log correction trail

- Run `47434853406`: 947 passed / 1 failed. The project-task VM harness did not provide the newly required policy evaluator.
- Run `47435255646`: test harness regex syntax was invalid; replaced with the actual Worker path contract.
- Run `47435486699`: source-boundary extraction used the wrong newline escape; corrected source boundaries and separated the manifest helper from policy code.
- Runs `47435700759` and `47435705347`: VM source assembly used a literal backslash-n instead of a newline. The final harness now uses a deterministic policy stub specifically to test the codeProject call-site's deny-before-model/branch ordering (`P2-OVERVIEW-010`); the actual evaluator remains exercised by `TOOL-POLICY-009..015` and the typed-schema tests.
- Final exact-head Run `47435958717` is the accepted L1 evidence; failed attempts above are not counted as PASS.

### Item-3 status remains OPEN

The current 27-tool typed-schema inventory, task/manifest/checkpoint binding, FS resource claims, AI branch creation/staging gates, authenticated read-only project-context scope, and owner-confirmed legacy workflow separation have L1 coverage. The remaining closure gates are:
1. Connection-time DNS rebinding protection / enforceable outbound egress control.
2. Independent assurance for delegated Microlink/thum.io provider-side fetch and DNS behavior; screenshot route remains fail-closed with `SCREENSHOT-EGRESS-001/002`.
3. Real isolated Cloudflare Worker runtime bypass evidence. GitHub API lifecycle/merge L3 is not a real deployed Worker runtime test.

Do not merge PR #399 or mark Workbench hard-constraint item 3 complete. The overall audit denominator remains 2/10 verified, 8/10 in remediation.


## 2026-12-05 — controlled outbound URL reads and latest exact-head evidence

Current PR #399 head: `02ad579370bb58d3e0b3de7c61d7418c88223c32` (Draft, unmerged).

### Implemented

- Arbitrary URL reads in `readPage()` and Search Pool source retrieval in `codeSearchReadSource()` now use the shared `rpEgressFetch(env, target, options)` adapter. Neither path falls back to global Worker `fetch()`.
- Missing `env.EGRESS.fetch` is fail-closed. Search evidence records the unavailable-egress error without calling Search Pool or global fetch; page reads return `read_ok:false`.
- The adapter forces `redirect: "manual"` even if a future caller requests automatic redirects. Each redirect is re-parsed, revalidated and sent through EGRESS as a separate request.
- Expanded literal IPv4 special-purpose blocking to cover TEST-NET-1, AS112, AMT, 6to4 relay anycast and other non-global ranges; positive cases ensure adjacent public ranges are not overblocked.
- Screenshot provider fallback remains disabled; no Microlink/thum.io/Jina arbitrary fetch is enabled.

### Deliberate VPC safety gate

The default `cf1:network` VPC binding was **removed** from `wrangler.toml`. Cloudflare documents that it can reach the account's default virtual network, including Mesh nodes, Tunnel/WAN routes and private services, as well as public Internet through Gateway. Binding an arbitrary URL reader to that broad network before isolating it would expand its reach into private infrastructure.

The Worker code therefore expects EGRESS but fails closed while it is absent. Before enabling it, provision a dedicated virtual network with no private routes and bind EGRESS to that network (not `cf1:network`), then configure and verify a Gateway DNS policy using the **Resolved IP** selector to block non-global IPv4/IPv6 answers. The selector is evaluated after DNS resolution. A Gateway Network/HTTP Block policy alone is not a pre-connect barrier: Cloudflare documents that Gateway sends the TCP SYN before policy evaluation; pre-SYN packet blocking requires Enterprise Network Firewall. See:
- [Workers VPC Networks and public egress](https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/)
- [Gateway DNS policies — Resolved IP](https://developers.cloudflare.com/cloudflare-one/traffic-controls/dns-policies/)
- [Gateway order of enforcement and TCP SYN behavior](https://developers.cloudflare.com/cloudflare-one/traffic-controls/order-of-enforcement/)

No Cloudflare Gateway policy or VPC resource was created or changed in this task. Account-side network isolation, DNS policy scope, DNS/Network log evidence and a real Worker runtime bypass test remain open. Until those gates are met, arbitrary page/search source reading remains unavailable by design.

### Latest exact evidence

- L1 [Run 47438497924](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47438497924), exact code/test SHA `02ad579370bb58d3e0b3de7c61d7418c88223c32`: **957/957 PASS, 0 failed**.
- L2: `NOT_REQUIRED`.
- L3 [Run 47438053461](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47438053461), SHA `556c9eb5c2c11f602d1efaaa035b86d9b1489a3d`: **PASS** for GitHub lifecycle and Workbench merge transaction (branch/PR lifecycle, full Worker merge, two-parent/history verification, non-fast-forward CAS rejection, competing-commit preservation and disposable-ref cleanup; main SHA unchanged).
- L3 equivalence: compare `556c9eb5c2c11f602d1efaaa035b86d9b1489a3d` to `02ad579370bb58d3e0b3de7c61d7418c88223c32` shows only `wrangler.toml` and `tests/third-party-egress-boundary.test.cjs` changed. `worker.js` is unchanged at blob SHA `c52973c22c6b91ad400a378c25ad930201c58f0e`; therefore L3 validates the identical Worker implementation, though not the identical full commit SHA.
- The designated L3 branch was restored to `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- L4: `SKIPPED`; no install, Build, Preview, Worker deployment or production operation.

### Explicit shared repository read scope

`CODE_REPOS` is currently a global allowlist. Any authenticated registered account can read the allowlisted repository through the repo-level read endpoints and can initiate its own task-scoped Workbench flow. This is a shared-workspace policy, not per-user repository ACL. Because account registration is enabled, this must be an explicit product/security acceptance if allowlisted repositories are private; otherwise a per-user repository membership policy is required. Do not silently describe this as tenant-isolated read access.

**Workbench hard-constraint item 3 remains OPEN.** The current code/L1/L3 evidence does not close account-side Gateway policy, real Worker runtime bypass evidence, screenshot provider assurance, or the shared-repository access decision. Keep PR #399 Draft/unmerged.


## 2026-12-05 — Workbench branch authorization-store fail-closed regression

- Code fix commit: `a76e16ce942f63b73c3ad8f08057b24d15e8ebc9`.
- Test harness correction commit: `534dd53a6a97c6edf28d477ad289318d827b8472`.
- Current tested PR head: `534dd53a6a97c6edf28d477ad289318d827b8472`.
- Finding: `codeWorkbenchBranchCreateUnlocked()` treated a failed read of the per-user/repository branch authorization record as if no branch record existed, potentially allowing branch creation to proceed without knowing the existing task binding. `codeWorkbenchBranchCurrent()` made the same error-to-absence conversion.
- Fix: both resolvers now return HTTP 503 on KV read failure and reject malformed non-object/array records. The branch-create path performs no GitHub branch inspection/creation after a failed authorization-record read.
- Regression tests: `TSP-035` proves branch creation stops before GitHub side effects on KV read failure; `TSP-036` distinguishes KV outage, malformed record and a genuinely absent record.
- Initial L1 run `47440770834` on `66aa8cb509b76bf5dc9d22b7e36ed4ef03a5c602` failed 2/960 because the newly added test harness used an incorrectly escaped source-boundary delimiter. Complete logs were inspected; this was a test-harness defect, not a product assertion failure. The delimiter was corrected in `534dd53a6a97c6edf28d477ad289318d827b8472`.
- L1 [Run 47440893572](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47440893572): **960/960 PASS, 0 failed** on the exact current head.
- L2: `NOT_REQUIRED`. L3: not run for this change. L4: `SKIPPED`; no dependency installation, Build, Preview, Worker deployment or production operation.
- Workbench hard-constraint item 3 remains OPEN. This closes only the identified branch-authorization KV error-to-absence gap; it does not close connection-time DNS rebinding/egress, provider-side screenshot fetch assurance, real isolated Worker runtime bypass evidence, or the shared-repository read-scope decision. PR #399 remains Draft and unmerged.


## 2026-12-05 — malformed persisted branch-binding rejection and exact L1 closure

- Follow-up code hardening: `codeWorkbenchBranchCreateUnlocked()` and `codeWorkbenchBranchCurrent()` now reject a non-null malformed branch record, missing/invalid branch ref, traversal segments, and a non-empty malformed task ID with HTTP 503. A genuinely absent KV record remains distinguishable from a failed read; legacy records with a valid `code/*` branch and no task ID retain the explicit migration path.
- This closes the newly identified malformed-record downgrade/relink edge at the branch-current boundary. It does not broaden legacy authorization; task-bound actions still require the persisted owner/repo/task/manifest/checkpoint binding.
- Final tested code/test SHA: `516096d87b025527ef85c59d930676586f3c8f59`.
- L1 [Run 47441590919](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47441590919): **960/960 PASS, 0 failed**. TSP-035 and TSP-036 passed, including KV outage, malformed records and absent-record distinction.
- Failure-log trail: Run `47441480726` initially exposed that older VM test harnesses did not inject `codeVerifyRef`; TSP-035/036 themselves passed. The resolver was adjusted to retain production validation when the helper exists and to keep the same strict `code/*`/path-segment checks in isolated harnesses. The corrected exact SHA is the only accepted PASS.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Workbench hard-constraint item 3 remains OPEN. Remaining gates: account-side isolated Gateway/VPC and connection-time DNS/egress evidence; independent provider-side screenshot-fetch assurance (screenshot route stays fail-closed); real isolated Worker runtime bypass evidence; explicit shared-repository read-scope acceptance or per-user ACL.


## 2026-12-05 — strict persisted task ID shape

- Further hardening on top of the branch-record fail-closed change: a persisted `task_id` is now either truly absent/null/empty (the explicit legacy state) or a valid string task ID. Falsey non-strings such as numeric `0`/boolean `false`, whitespace-only strings, objects and malformed strings are rejected instead of being treated as an unbound legacy record.
- Both branch creation and branch-current resolution enforce this distinction. TSP-035/036 include numeric/boolean/whitespace malformed cases.
- Final exact code/test SHA: `47ea7aa3cda7356e4282672db5ce203d916a9242`.
- L1 [Run 47441990815](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47441990815): **960/960 PASS, 0 failed**; TSP-035 and TSP-036 passed.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN; outstanding egress/Gateway runtime evidence, third-party screenshot fetch assurance, real isolated Worker bypass evidence and shared CODE_REPOS read-scope decision remain unchanged.


## 2026-12-05 — pending discard, cron expiry and branch-delete authorization closure

- New finding: authenticated `/api/code/force-clear` reached `codePendingDiscard()`, which deleted a user's pending temporary branch without revalidating its persisted task Manifest/checkpoint through the unified policy.
- Fix: task-bound pending discard now strictly loads the exact user/repo/task record, validates Manifest, branch, base ref/SHA and every edited path, then requires `workbench.branch.discard` policy approval before acquiring the DO discard lock or calling GitHub. Missing/corrupt/cross-task/read-failed records default-deny. Legacy records without task IDs use the explicit user/repo/branch-scoped legacy policy and also default-deny if that policy rejects.
- New finding: the scheduled KV pending-expiry sweep previously treated KV read failure as absence and could delete records without verifying the key's user/repo scope, task checkpoint or policy. It now distinguishes read failure from absence, derives user/repo from the exact key, verifies allowlisted repo equality, validates task/manifest/checkpoint/path bindings and discard policy, then deletes the branch and key. Failures retain the record.
- Defense in depth: `codeDeleteBranch()` now independently enforces `CODE_REPOS` allowlisting in addition to the `code/*` ref constraint, protecting every caller including cleanup paths.
- Regression tests: TSP-037 (force-clear cross-task, task-record read failure, out-of-scope path, policy denial, legacy denial and authorized cleanup); TSP-038 (cron key/repo mismatch, KV read failure, task mismatch, policy denial and authorized cleanup); TSP-039 (repo allowlist and code/* branch constraints).
- Final exact code/test SHA: `ca74020cf9431cb5ee098f7389f9611fe3380840`.
- L1 [Run 47443614068](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47443614068): **963/963 PASS, 0 failed**. TSP-037/038/039 all passed. Test harnesses for older branch deletion tests were updated to inject the repository guard; the prior run `47443476652` failed only because those isolated harnesses omitted the new helper.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN. Outstanding gates: account-side Gateway/VPC and connection-time DNS/egress evidence; third-party screenshot provider fetch assurance (route remains fail-closed); real isolated Worker runtime bypass evidence; explicit shared CODE_REPOS read-scope acceptance or per-user ACL.


## 2026-12-05 — branch discard/merge authorization-record failure closure

- `codeWorkbenchBranchDiscardUnlocked()` no longer treats a failed KV authorization-record read as an absent branch and false-success. It returns 503; malformed branch refs and falsey/non-string task IDs are rejected; task-bound discard uses strict task-record reads and verifies owner/repo/task/Manifest/checkpoint branch/base ref/base SHA before policy approval.
- `codeWorkbenchBranchMergeUnlocked()` now also distinguishes KV read failure (503), absent branch (404), malformed record (503), and invalid task/checkpoint binding (403). It uses strict task-record reads and verifies exact owner/repo/task/branch/base ref/base SHA before merge policy evaluation.
- Regression tests TSP-040/041 cover KV outage, malformed task IDs, absent record distinction, and no accidental legacy downgrade.
- Final exact code/test SHA: `0b9fa93f86a4ce02217a14183487c9be2a0037e6`.
- L1 [Run 47444075975](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47444075975): **965/965 PASS, 0 failed**. The first run `47443942986` exposed five existing acceptance fixtures using placeholder base SHAs; complete logs showed the new exact checkpoint-SHA validation was working. Fixtures were corrected to valid 40-character SHAs, and the corrected exact SHA passed.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN; outstanding gates are connection-time DNS/egress enforcement and Gateway/VPC evidence, provider-side screenshot-fetch assurance, real isolated Worker runtime bypass evidence, and shared CODE_REPOS read-scope acceptance or per-user ACL.


## 2026-12-05 — branch discard/merge KV failure and binding validation

- Manual discard now returns 503 when the branch authorization record cannot be read; it no longer reports success as if the branch were absent. Malformed branch/task bindings are rejected, and task-bound discard validates strict task record identity plus checkpoint branch/base ref/base SHA before policy approval.
- Manual merge now returns 503 for KV read failure, 404 only for a genuinely absent record, and rejects malformed branch/task bindings. It performs strict task-record reads and validates exact owner/repo/task/branch/base ref/base SHA before merge policy evaluation.
- TSP-040/041 cover the discard and merge fail-closed paths.
- Final exact code/test SHA: `0b9fa93f86a4ce02217a14183487c9be2a0037e6`.
- L1 [Run 47444075975](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47444075975): **965/965 PASS, 0 failed**. The first run `47443942986` exposed five existing acceptance fixtures using placeholder base SHAs; logs confirmed the exact SHA validation was correct. Fixtures were corrected to valid 40-character SHAs before the passing run.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN: shared CODE_REPOS read scope is still global across authenticated users and requires a product decision (shared access vs per-user ACL); connection-time DNS/egress and Gateway/VPC evidence, provider-side screenshot-fetch assurance, and isolated Worker runtime bypass evidence remain outstanding.

## 2026-12-05 — Per-user Workbench repository read ACL selected and implemented

The product decision is **per-user repository isolation** (the user's option 2). This supersedes the earlier open decision and the historical description of global shared CODE_REPOS reads; those entries remain as historical snapshots, not current behavior.

- CODE_OWNER can read every repository in the global CODE_REPOS allowlist.
- Every other authenticated user is denied by default. Access requires an explicit owner-issued read ACL for the exact user and exact repository.
- ACL records use the code:repo-acl:v1: KV namespace and are included in the hard-KV write-failure boundary. Read/write failures, malformed records, repo/user mismatches and unsupported permissions fail closed (503/403/400 as applicable).
- PUT and DELETE /api/code/repo-acl are owner-only grant/revoke operations. Only read can be granted; repository write authority remains owner-only.
- /api/code/repos and /api/code/projects expose only repositories readable by the authenticated user. File/tree reads, AI completion, project context, preferences, memory, branch current/diff, logs, runs, tasks and history enforce the same user/repository ACL. Direct codeGetFile and codeFileTree helpers enforce it too.
- The tree endpoint now preserves ACL 403/503 statuses instead of flattening them to 400.
- TSP-042..048 cover owner access, non-owner default deny, exact user+repo grant/revoke, KV outage and malformed-record fail-closed behavior, direct helper denial before GitHub network calls, and route/helper wiring.
- Exact tested code/test SHA: 9114fa5fa48713f984015359bf2635297d4e816c.
- L1 Run 47447906200: **972/972 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-042..048 are tests 848–854 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED (not run). L4: SKIPPED. No dependency installation, Build, Preview, Worker deployment or production operation.
- Current PR #399 head at this evidence point is 9114fa5fa48713f984015359bf2635297d4e816c; it remains Draft and unmerged.
- This closes the repository read-scope product decision and the local ACL implementation/test gate only. Workbench hard-constraint item 3 remains OPEN pending connection-time DNS/egress and Gateway/VPC evidence, independent screenshot-provider fetch assurance, and real isolated Worker runtime bypass evidence.

## 2026-12-05 — ACL HTTP route status and principal propagation regression

- Added TSP-049 to execute the real /api/code/file and /api/code/tree HTTP route branches with an isolated authenticated principal and controlled read-helper responses.
- Verified that the authenticated principal is passed into both read helpers, file ACL denial remains HTTP 403, and tree ACL-store failure remains HTTP 503 at the HTTP response boundary.
- L1 [Run 47448456886](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47448456886): **973/973 PASS, 0 failed, 0 skipped** on exact code/test SHA e7608ae0aac2a03f30f249257518dc6a41d532e2. TSP-049 is test 855 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.
- The previous attempt Run 47448289810 failed only in the newly added VM test harness due to source assembly syntax. The full log was inspected; the test was simplified to inject the authenticated-principal stub while executing the real route branches. The corrected SHA above is the only PASS evidence.
- PR #399 remains Draft and unmerged. This adds HTTP-boundary unit evidence; it does not substitute for the still-open real isolated Worker runtime bypass evidence.

## 2026-12-05 — actual Worker.fetch ACL lifecycle integration

- Added TSP-050 using the imported Worker module's real default fetch handler, not a VM-extracted helper or static source assertion.
- The test executes authenticated HTTP requests against a mock KV binding and controlled GitHub API transport: guest default deny before network I/O; CODE_OWNER read; owner grant; guest read after grant; non-owner grant rejection; owner revoke; guest denial after revoke; ACL KV read failure returns 503 before GitHub I/O.
- L1 [Run 47448768156](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47448768156): **974/974 PASS, 0 failed, 0 skipped** on exact code/test SHA 58992178879b3394a796785d6b6eb0a1d1dbe25f. TSP-050 is test 967 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.
- This is actual Worker.fetch/module-level integration with mocked bindings and network, stronger than isolated helper tests; it is **not** a deployed Cloudflare edge runtime test and does not close the real isolated Worker bypass gate.

## 2026-12-05 — close code-task and confirmation entry-point ACL bypasses

A further entry-point audit found that the internal codeProject path created task state and could clean an older pending branch before reaching the already-protected file/tree helpers. Direct codeConfirm could also load/claim a pending operation before checking the repository ACL. Both now check the exact user/repository ACL before those side effects.

- codeProject returns 403/503 before task creation, pending load/discard, repository reads, model invocation or temporary-branch creation when ACL is denied/unavailable.
- codeConfirm returns 403/503 before pending load, operation claim, branch deletion or merge when ACL is denied/unavailable.
- TSP-051 and TSP-052 verify both denial and KV-unavailable paths and assert zero downstream side effects.
- L1 [Run 47449564766](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47449564766): **976/976 PASS, 0 failed, 0 skipped** on exact code/test SHA c791b85c92be3fcd8dcd724091259f71e88ab76c. TSP-051/052 are tests 856–857 in the run log.
- The preceding run [47449449367](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47449449367) exposed one stale TSP-021 test harness missing the new ACL dependency. The full log was inspected; the fixture was updated to inject an explicit allow result. The corrected SHA above is the only PASS evidence.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.

## 2026-12-05 — pending endpoint ACL and owner-only mutation boundary

- /api/code/pending was another repository-scoped read surface that previously loaded pending diffs and could advance automatic repair before a repository ACL check. It now checks the exact user/repository ACL before loading pending state or reading the branch.
- Pending auto-debug advancement and expired-branch cleanup are owner-only. Read ACL users may inspect their own pending view, but cannot trigger repair or destructive cleanup.
- codeProject and codeConfirm now require both repository read ACL and owner identity before task creation, pending cleanup, confirmation, or shared project-context writes. /api/code/force-clear and expired-pending cleanup also enforce owner-only operation.
- TSP-050 now additionally verifies a guest without ACL receives 403 from /api/code/pending before the private code:pend KV record is read.
- TSP-051/052 verify revoked/unavailable ACL and read-only non-owner denial before code task or confirmation side effects. TSP-053 verifies owner-only pending advancement and destructive cleanup route ordering.
- L1 [Run 47450229807](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47450229807): **977/977 PASS, 0 failed, 0 skipped** on exact code/test SHA bad6b6ae236e6417faec1d97e3233e2f04f06373. TSP-051..053 are tests 856–858 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.

## 2026-12-05 — Workbench read-only side-effect and write-route authorization closure (local L1)

New code-level gaps found during the continued audit and fixed:

- A read-only user's /api/code/pending request could enter the legacy KV expiry fallback, which previously deleted an expired temporary GitHub branch and cleared the KV record. codePendingLoad now supports an explicit cleanup gate; /api/code/pending disables expiry cleanup for read-only ACL users. The actual Worker-fetch regression verifies the expired record remains and no GitHub request is issued.
- Chat confirmation previously loaded pending state before the owner check. codeChatEntry now rejects non-owner confirmation before any pending read.
- /api/code/confirm previously flattened helper ACL 403/KV 503 into HTTP 400. It now preserves the helper status.
- codeWorkbenchWithLock now checks owner and CODE_REPOS scope before branch-current reads, preview refreshes, or lock side effects. Non-owner attempts are rejected before those side effects.
- Workbench code/chat, branch create/reject/save/preview/merge/discard, rollback and parallel-start routes now preserve helper authorization/policy status instead of flattening it to generic 400/502.

Regression evidence:
- TSP-050 actual Worker fetch() test now covers owner access, non-owner default deny, explicit grant/revoke, ACL KV outage, read-only expired-pending non-destructive lookup, read-only confirm denial and confirm 503 propagation, plus branch-create denial before GitHub I/O/task writes.
- TSP-055 chat confirmation owner check ordering.
- TSP-056 confirm route HTTP status propagation.
- TSP-057 branch write authorization before branch-current reads and lock side effects.
- TSP-058 write-route status propagation.
- Exact tested code/test SHA:  ac9f22953f54852cc142c5c62c13b5cb6021bdff.
- L1 [Run 47460895809](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47460895809): **982/982 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-055..058 are tests 860–863; TSP-050 is test 975.
- L2: NOT_REQUIRED. L3 and L4: SKIPPED, not passed. No package/browser installation, Build, Preview, Worker deployment, Cloudflare resource mutation or production operation.
- Current PR #399 head at the tested point: ac9f22953f54852cc142c5c62c13b5cb6021bdff; keep Draft and unmerged.

The per-user repository read ACL product decision is closed (CODE_OWNER reads all allowlisted repos; other users default deny and require an exact user+repo read grant; write remains owner-only). This does NOT close Workbench hard-constraint item 3 as a whole.

Remaining item-3 proof gates:
1. Connection-time DNS rebinding prevention and Gateway/VPC egress enforcement. Worker EGRESS remains intentionally unbound; hostname and redirect checks plus L1 mocks do not prove DNS resolution is pinned at connection time.
2. Independent provider-side fetch/DNS assurance for Microlink/thum.io. Screenshot endpoint remains fail-closed and does not forward target URLs.
3. Real isolated Cloudflare Worker runtime bypass evidence. The local actual-Worker fetch() tests are L1, not L3. The separate Cloudflare E2E workflow provisions/deploys a temporary Worker/KV/DO and is not equivalent to local evidence; do not run it or mutate Cloudflare resources without the applicable explicit authorization and enabled isolated test conditions.

**Workbench hard-constraint item 3 remains OPEN.** Continue independent L0/L1 implementation and tests; do not merge PR #399 or claim the full audit item complete.

## 2026-12-05 — Read-only branch inspection and outbound URL guard follow-up

Further read-only and outbound URL audit results:

- codeWorkbenchBranchCurrent now accepts a readOnly mode. Read-only callers do not delete stale branch metadata, auto-create task/checkpoint records for legacy branches, or refresh pending previews. Legacy branch records without a task binding return a controlled 409 and require owner-controlled repair.
- /api/code/branch/current, branch diff, and AI completion use the readOnly mode. Branch diff preserves the helper's 409 status.
- TSP-050 actual Worker fetch test now verifies read-only branch current/diff on legacy state cause no KV puts/deletes and no GitHub requests.
- TSP-059 verifies all read-only call sites and the helper's side-effect guards.
- EGRESS-010 verifies the search-evidence reader uses EGRESS, forces manual redirects, and rejects private redirect destinations before a second request.
- EGRESS-011 verifies WHATWG URL normalization canonicalizes decimal, hexadecimal, octal and shortened IPv4 literals to private IPv4 before the host guard; all are rejected before EGRESS.
- Exact tested code/test SHA: 09dd663edfb4b063c89e2eb2746d77bc04e8178f.
- L1 [Run 47461982988](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47461982988): **985/985 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-059 is test 866; TSP-050 is test 978; EGRESS-010/011 are tests 417/418.
- L2: NOT_REQUIRED. L3/L4: SKIPPED, not passed. No package/browser installation, Build, Preview, Worker deployment, Cloudflare resource mutation or production operation.
- Keep PR #399 Draft and unmerged. Workbench hard-constraint item 3 remains OPEN.

Connection-time DNS rebinding and Gateway/VPC egress enforcement still require evidence from the actual isolated EGRESS gateway/network. The Worker adapter's manual redirect policy, IP-literal checks and L1 mocks do not prove DNS resolution is pinned at connection time. The third-party screenshot proxy remains fail-closed; independent Microlink/thum.io provider-side fetch assurance is still absent. Local Worker fetch tests are L1, not isolated Cloudflare Worker runtime L3 evidence.

## 2026-12-05 09:42 +08 — current-head ACL/egress regression and Cloudflare read-only diagnosis

- Current PR #399 head and exact code/test SHA: `06697ecc5e19131cb86d20b696d126f0cfc48d6a` (the L1 run's `head_sha` is this exact commit).
- L1 [Run 47463046364](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47463046364): **986/986 PASS, 0 failed, 0 skipped**. The complete job log confirms TSP-049 (authenticated file/tree route status propagation) and TSP-050 (actual Worker `fetch()` lifecycle: owner read, non-owner default deny, exact grant/revoke, ACL KV outage, no GitHub I/O on denial, read-only pending/branch no-side-effect checks, and write/confirm denial) both pass. EGRESS-001..012 are included in this L1 run.
- L2: `NOT_REQUIRED` for the impact plan. L3 and L4 jobs were `SKIPPED`, not PASS. The existing Cloudflare runtime E2E workflow is currently gated by `GLOBAL_INSTALLATION_FREEZE`; no attempt was made to override the freeze or install dependencies.
- Read-only Cloudflare diagnosis [Run 47463053841](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47463053841) completed successfully using GET-only requests and did not deploy a Worker or mutate Cloudflare resources. It confirms deployed Worker settings are readable (HTTP 200) and **no `EGRESS` VPC binding is present**. Gateway account/configuration/rules, virtual-network and VPC-service endpoints returned HTTP 403 (the diagnostic token lacks those read permissions); private-routes endpoint returned HTTP 200. Therefore Gateway/VPC policy configuration and connection-time DNS enforcement remain **unverified**, not absent and not passed.
- The new isolated Worker-runtime test is local L1 evidence only. It does not substitute for the real Cloudflare isolated runtime L3. DNS rebinding at connection time is not proven by URL/IP-literal checks or mocked EGRESS calls.
- Screenshot proxy execution remains deliberately fail-closed (`SCREENSHOT_EGRESS_UNVERIFIED`); no claim is made about Microlink/thum.io provider-side fetch guarantees.
- No Build, dependency/browser installation, Preview, Worker deployment, production operation, or Cloudflare resource mutation occurred.

**Workbench hard-constraint item 3 remains OPEN.** Local authorization and regression coverage has materially advanced, but real isolated Worker L3, connection-time DNS/Gateway egress evidence, and independent screenshot-provider fetch assurance remain outstanding. Keep PR #399 Draft and unmerged.


## 2026-12-05 13:30 +08 — centralized EGRESS URL default-deny boundary

- Found a defense-in-depth gap: both current arbitrary-URL readers validated URLs before calling `rpEgressFetch`, but the shared adapter itself did not validate its target. A future/new caller could therefore invoke the VPC binding without inheriting the caller-side URL checks.
- Updated `rpEgressFetch` to parse and normalize the target URL at the shared outbound boundary, reject invalid URLs, non-HTTP(S) schemes, embedded credentials, and private/reserved/local host literals via the existing `rpPrivate` policy, then invoke only `env.EGRESS.fetch` with `redirect: "manual"`. There is still no global-fetch fallback.
- Added EGRESS-012 regression coverage proving FTP, credential-bearing URLs, localhost, loopback and private IPv4 targets are rejected before the EGRESS binding is invoked. Existing EGRESS-009 still verifies automatic redirects cannot be enabled by callers.
- Exact code/test SHA: `c632064509fd158baa439c7a080690bd5a0bb6fd`.
- L1 [Run 47484042937](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484042937): **987/987 PASS, 0 failed, 0 skipped**. The run executed the full 987-test L1 suite; EGRESS-012 is included. L2 was `NOT_REQUIRED` by impact analysis. L3 and L4 were `SKIPPED`, not PASS, under the existing installation/remote-test freeze.
- New Cloudflare GET-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590): Worker Settings, Gateway Account, Gateway Configuration, Gateway Rules, Virtual Networks, Private Routes and VPC Services all returned HTTP 200 using the updated read-only token. No Worker deployment or Cloudflare resource mutation occurred. The same diagnostic reports `WORKER_VPC_BINDINGS=[]`, `WORKER_EGRESS_BINDING_PRESENT=False`, and empty Gateway rule/network/route/service inventories; HTTP 200 proves read permission, not that egress policy/resources are configured.
- This central guard closes a local caller-bypass gap only. It does **not** pin DNS resolution at connection time or prove Cloudflare Gateway/VPC enforcement. Screenshot execution remains fail-closed (`SCREENSHOT_EGRESS_UNVERIFIED`) pending independent provider-side assurance.
- No Build/deploy workflow, dependency/browser installation, Preview, production operation or Cloudflare resource mutation was performed.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. Next: continue auditing all side-effecting tool entry points and the exact task/repo/ref/path binding; separately obtain authorized evidence for actual isolated EGRESS runtime/DNS policy without overriding the freeze or creating real Cloudflare resources.


## 2026-12-05 13:32 +08 — EGRESS request-method and credential-header restrictions

- Extended the shared `rpEgressFetch` policy after the URL-boundary fix: arbitrary user-supplied URL reads now permit GET only, reject any request body, and reject caller-supplied `Authorization`, `Proxy-Authorization`, `Cookie`, `Cookie2`, `X-API-Key` and `X-Auth-Token` headers before invoking the VPC binding.
- EGRESS-012 now covers unsafe URL targets, POST/body attempts, and authorization/cookie header attempts; all must result in zero EGRESS calls. Existing manual-redirect and no-global-fetch fallback protections remain.
- Exact code/test SHA: `2c603797872dce6e98ec92b399cb8acd75cd6540`.
- L1 [Run 47484252437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484252437): **987/987 PASS, 0 failed, 0 skipped**. L2: `NOT_REQUIRED` by impact analysis. L3/L4: `SKIPPED`, not PASS.
- Cloudflare read-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590) continues to establish that the diagnostic token can read all seven inspected APIs (HTTP 200). It does not establish configured egress: Worker has no EGRESS VPC binding and the inspected Gateway/network/route/service inventories are empty.
- This closes a local outbound-adapter method/body/credential-header bypass class only. It does not resolve connection-time DNS rebinding, create or prove Gateway/VPC enforcement, or close isolated Worker runtime L3. Screenshot execution remains fail-closed.

**Workbench hard-constraint item 3 remains OPEN.** No deployment, Cloudflare mutation, dependency/browser installation or production operation occurred. Keep PR #399 Draft and unmerged.


## 2026-12-05 13:34 +08 — latest EGRESS boundary regression evidence

- The shared EGRESS adapter's final local guard now enforces URL target validation, GET-only semantics, no request body, and rejection of caller-supplied authorization/cookie/API-key headers before the VPC binding is invoked. Manual redirects remain mandatory; no global fetch fallback exists.
- EGRESS-012 covers unsafe schemes/hosts/credentials, POST/body, Authorization and Cookie headers; rejected requests must cause zero EGRESS calls.
- Exact tested code/test SHA: `2c603797872dce6e98ec92b399cb8acd75cd6540`.
- L1 [Run 47484252437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484252437): **987/987 PASS, 0 failed, 0 skipped**. L2: NOT_REQUIRED. L3/L4: SKIPPED, not PASS.
- Commits after the tested SHA are documentation-only; confirm with the branch compare before reusing this evidence.
- Cloudflare read-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590) confirms seven API reads return HTTP 200, but also confirms no Worker EGRESS binding and empty Gateway/network/route/service inventories. Read permission is not egress configuration or runtime enforcement.

**Item 3 remains OPEN.** Remaining proof gates are connection-time DNS rebinding prevention and Gateway/VPC egress enforcement, independent screenshot-provider fetch assurance, and real isolated Worker runtime bypass evidence. PR #399 stays Draft/unmerged; no deployment or Cloudflare mutation occurred.


## 2026-12-05 13:36 +08 — standard-port restriction on arbitrary URL reads

- Tightened the shared `rpEgressFetch` boundary to reject explicit non-standard ports. Public URL reads now use only the protocol's default HTTP/HTTPS port; custom service ports such as 8080/8443 are denied before the EGRESS binding.
- EGRESS-012 now covers HTTP/HTTPS custom-port attempts in addition to unsafe schemes/hosts, URL credentials, POST/body, Authorization and Cookie headers. All denied cases assert zero EGRESS calls.
- Exact code/test SHA: `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`.
- L1 [Run 47484568360](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484568360): **987/987 PASS, 0 failed, 0 skipped**. L2: NOT_REQUIRED. L3/L4: SKIPPED, not PASS.
- This is local outbound-adapter hardening only. It does not prove connection-time DNS pinning or Cloudflare Gateway/VPC policy enforcement. The latest read-only Cloudflare diagnosis still shows no EGRESS VPC binding and empty inspected network/service inventories.

**Item 3 remains OPEN.** Keep PR #399 Draft/unmerged. No Cloudflare resource mutation, Worker deployment, Preview, dependency/browser installation or production operation occurred.


## 2026-12-05 13:38 +08 — PR #399 exact L1/L2 evidence classification correction

- Latest tested code/test SHA: `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`; [Run 47484568360](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484568360) completed **987/987 PASS, 0 failed, 0 skipped**.
- This was a controlled `workflow_dispatch` run, not a PR-event run. The job log explicitly records `fallbackReason=invalid-or-missing-base-sha`; no PR base SHA or `github.event.before` was supplied. The planner therefore selected all 55 Node test files as the complete L1 fallback and produced `L2_FILES=[]`.
- Correct classification: the full 987-test Node suite passed; L2 was **not separately selected or executed** because this manual dispatch lacked a base SHA. Do not describe L2 as `NOT_REQUIRED by impact analysis`. The fallback still ran the complete Node suite, so no Node tests were omitted.
- L3/L4 were SKIPPED, not PASS. No Build, Preview, Worker deployment, production operation or Cloudflare resource mutation occurred.
- This note supersedes earlier PR #399 entries that inaccurately described this run's L2 status as NOT_REQUIRED by impact analysis. For separate L1/L2 evidence, a PR-event run with a valid base SHA is required.


## 2026-12-05 13:42 +08 — latest PR-event validation on synchronized PR #399 head

- Current PR head tested by PR event: `14cf1f7117d4f3535b84ed6f395858fc2460183c`; PR base is current main `3cd5adc96314b7090d05c47539213338ee278361`. The remediation branch is now 0 commits behind main.
- PR [Run 47484980527](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484980527) completed successfully: L1 full-suite fallback **987/987 PASS**; L2 not separately selected/executed; L3 GitHub branch/PR lifecycle and Workbench merge transaction E2E **PASS**; L4 **SKIPPED** because no UI/device paths changed.
- The L1 planner explicitly records `fallbackReason=unmapped-change:.github/copilot-instructions.md`, selects all 55 Node test files as L1, and leaves L2 empty. This is a conservative full-suite fallback, not an impact-based L2 NOT_REQUIRED result. All Node tests ran; no Node tests were omitted.
- L3 job log confirms disposable GitHub branch/PR lifecycle E2E passed and the Workbench merge transaction created a temporary target merge commit, verified history/two parents/merged file, tested non-fast-forward CAS rejection, cleaned all disposable refs, and verified the production `main` SHA remained unchanged.
- The tested code/test content is unchanged from `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`; comparison from that code/test SHA to the current PR head contains documentation-only changes.
- This L3 result is GitHub lifecycle/Worker merge API evidence only. It is not Cloudflare isolated Worker runtime, DNS rebinding or Gateway/VPC egress evidence. L4 is not PASS.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. No production merge/deploy or Cloudflare resource mutation occurred.


## 2026-12-05 13:46 +08 — corrected layered planner and exact PR-event PASS

- Planner fix: Markdown files are ignored when mixed with runtime changes so they do not force a full-suite fallback; docs-only changes still fall back to the complete Node suite. `wrangler.toml` changes select L1/L2 and L3, but do not trigger the unrelated Pages/iPhone/iPad device matrix; Playwright/browser configuration still selects L4.
- Regression tests cover mixed Markdown + `worker.js` retaining separate L1/L2, docs-only full-suite fallback, and Wrangler Worker config not selecting L4.
- First validation attempt [Run 47485204747] failed for two diagnosed reasons: the new planner test fixture asserted against test names not present in its local `allTests` fixture, and the old planner treated `wrangler.toml` as an L4 trigger, causing prepared-tooling restore to fail before any Preview/browser action. Fixed the fixture to use declared test files and narrowed L4 to Playwright/browser config. The stale follow-up run 47485313984 still used the pre-fix test SHA and is superseded.
- Corrected PR-event [Run 47485360631](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47485360631) on code/test SHA `4e71e5fd8f228a36021a0e20d65e5e17af7ab4f7`: **L1 866/866 PASS; L2 124/124 PASS; L3 GitHub branch/PR lifecycle and Workbench merge transaction E2E PASS; L4 SKIPPED by scope**. Total Node tests: 990. No failure or skip within L1/L2.
- L3 disposable GitHub API evidence confirms branch/PR lifecycle, Worker merge helper two-parent history and merged-file behavior, non-fast-forward CAS rejection, disposable ref cleanup, and unchanged main SHA. This is not Cloudflare isolated Worker runtime or DNS egress evidence.
- Current PR head `4c4901ae12a3d3cedc118771e55d60be94693453` differs from tested code/test SHA only by the documentation update to this strategy file; no source or test files changed after the tested SHA. PR base remains current main `3cd5adc96314b7090d05c47539213338ee278361`; branch is 0 commits behind main.

**Workbench hard-constraint item 3 remains OPEN.** This closes the local L1/L2 and GitHub lifecycle validation for the current source changes, not the Cloudflare DNS/Gateway/VPC or isolated Worker runtime proof gates. Keep PR #399 Draft and unmerged; no Pages Preview, Worker deployment, production merge or Cloudflare resource mutation occurred.


## 2026-12-05 14:02 +08 — selected Feishu chat resource boundary verified

- Latest source/test SHA: `9352a5c33ad83aea41df44df4421c1184bf78208`; latest PR-event [Run 47486680451](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47486680451): **L1 872/872 PASS; L2 124/124 PASS; L3 GitHub branch/PR lifecycle + Workbench merge transaction E2E PASS; L4 SKIPPED by scope**. Total Node tests: 996 passed, 0 failed, 0 skipped across L1/L2.
- PR head `568cba3f2c9827d6ff2c6608d11da02080ecbaa9` differs from tested source/test SHA only by this documentation update; no source or test files changed after the tested SHA. PR base is current main `3cd5adc96314b7090d05c47539213338ee278361`; branch is 0 commits behind main.
- Fixed group-member identifier validation: arbitrary email/malformed/short strings now fail at the policy layer; valid Feishu open_id characters/length are aligned across the dangerous-operation matcher, policy check and executor normalizer. FSP-035 covers the boundary.
- Fixed chat-target binding: `find_chat` returns typed chat candidates; exact unique user-named matches are selected, ambiguous candidates are persisted as `selected:false`, and only a user reply naming a candidate chat_id promotes it to `selected:true`. Shared `workbenchPolicyDecision` rejects unselected claims.
- `search_messages` now reads only the bound current chat or a selected `feishu_chat/chat_id`; name-only chat arguments are rejected. `add_to_group` requires a selected chat_id and selected member open_ids; its confirmation includes the exact chat_id and its executor does not re-resolve a group name after confirmation.
- FSP-036..039 and TOOL-SCHEMA-006 cover name-only denial, current-chat binding, missing/mismatched/unselected resource claims, ambiguous candidates, explicit user chat_id promotion and executor target binding. No Feishu API calls or group/member state changes were performed.
- The immediately preceding failed L1 run `47486437615` was caused by stale tests still asserting the removed name-only chat alias, old resource claim shapes, and one incorrect expected shared-policy reason. Those assertions were updated to the new selected-chat contract; the corrected Run 47486680451 is the PASS evidence. L2 and L3 were successful in the failed run as well, but only the corrected run is the accepted full result.
- This closes additional local service-side resource binding gaps; it does not establish Cloudflare DNS pinning, Gateway/VPC egress enforcement or isolated Worker runtime behavior.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. No production merge/deploy, Pages Preview, Feishu mutation or Cloudflare resource mutation occurred.

## 2026-12-05 14:23 +08 — FSP-056 hyphenated open_id regression and exact-head validation

- The current Worker implementation uses the same Feishu open_id contract across the dangerous-operation matcher, policy gate and member parser: `ou_[A-Za-z0-9_-]{6,128}`. Added FSP-056 in `tests/workbench-tool-scope-policy.test.cjs` to execute the actual extracted Worker identity/member helpers and policy evaluator: hyphen/underscore IDs are accepted only with a typed selected directory claim; `selected:false`, email, arbitrary text and short IDs are denied.
- Two initial attempts failed only in the new test's source-extraction delimiters. Full L1 logs for Runs 47488464580 and 47488539621 identified the exact bad newline escape. The fixture was corrected; no production logic was weakened, no assertion was removed, and no test was skipped.
- Exact current branch commit/test SHA: `7d8715403c712c62a4aef6138c24e2c7cddecfef`. PR-event Run [47488595264](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47488595264): **L1 874/874 PASS; L2 124/124 PASS; L3 PASS** (disposable GitHub branch/PR lifecycle and Worker merge transaction/CAS E2E); **L4 SKIPPED by scope**. FSP-056 passed as L1 test 868. No failures or skips within L1/L2.
- L3 verified disposable branch/PR cleanup, two-parent Worker merge history, merged file, non-fast-forward CAS rejection, and unchanged main SHA. This is GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime evidence.
- No Build, dependency/browser installation, Pages Preview, Worker deployment, production operation or Cloudflare resource mutation occurred. Installation-freeze status remained active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding/Gateway egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. `wrangler.toml` still intentionally has no EGRESS binding. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:31 +08 — tuple-array HeadersInit credential bypass fixed and verified

- Review of the shared `rpEgressFetch` boundary found that arrays also expose `forEach()`; checking for a Headers-like `forEach` before `Array.isArray` treated tuple-array `HeadersInit` as a Headers object and enumerated numeric indexes rather than header names. That could miss credential headers supplied as `[['Authorization', ...]]`.
- Fixed the shared adapter to inspect tuple arrays first, validate every [name, value] pair, and reject malformed header entries; actual Headers objects and plain records retain their supported handling. Added EGRESS-013 for Authorization, Proxy-Authorization, Cookie, Cookie2, X-API-Key and X-Auth-Token tuple headers. Every denied request asserts zero EGRESS calls; a safe Accept tuple remains allowed.
- First exact-head Run 47489070389 failed L1 with `Missing expected rejection`. The complete log identified the array-`forEach` branch ordering as the cause. Reordered the branches; no test was removed or skipped.
- Exact source/test SHA: `0a239635406ae94c66b3120e930297d693e8c427`. Corrected PR-event Run [47489170320](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47489170320): **L1 875/875 PASS; L2 124/124 PASS; L3 PASS** (disposable GitHub branch/PR lifecycle and Worker merge transaction/CAS E2E); **L4 SKIPPED by scope**. EGRESS-013 passed as L1 test 336. No failures or skips within L1/L2.
- L3 verified disposable PR/branch cleanup, Worker merge history and two-parent commit, merged file, non-fast-forward CAS rejection, and unchanged main SHA. It is GitHub API/merge-helper evidence, not isolated Cloudflare Worker runtime proof.
- The 14:23 Feishu record's `7d871...` SHA is superseded as the latest source/test SHA by this EGRESS change. No Build, dependency/browser installation, Pages Preview, Worker deployment, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding/Gateway egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. `wrangler.toml` still intentionally has no EGRESS binding. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:49 +08 — EGRESS response streaming memory bound fixed and verified

- Found a concrete response-memory exhaustion gap: both `readPage` and Code Mode `codeSearchReadSource` previously called `response.text()` (buffering the entire untrusted response) and only then sliced the resulting string to 1.5 MB. The post-buffer slice did not bound memory consumed by an oversized remote response.
- Added shared `rpReadLimitedText(response, 1_500_000)`: validates declared Content-Length when present, consumes the response as a byte stream, counts actual bytes independently of headers, cancels the reader immediately on overflow, and decodes incrementally with `TextDecoder`. Both user URL reads and Search Pool evidence reads now use this helper. No global fetch fallback was introduced.
- Added EGRESS-014 for an oversized chunk crossing the byte limit, immediate reader cancellation, and an oversized declared Content-Length. Updated EGRESS-004 and SEARCH-CODE-01 fixtures to exercise real ReadableStream bodies; TSP-028 retains its redirect-focused stub with the new reader dependency supplied.
- First validation Run 47490559398 failed L1. Full log identified two test-fixture incompatibilities, not a production defect: SEARCH-CODE-01 still returned a legacy `text()` mock, and TSP-028's isolated sandbox lacked the new reader/query helper. Updated those fixtures without weakening assertions. The new EGRESS-014 itself passed in the first run.
- Exact tested PR head/source+test SHA: `2262fd0c95b2bbd6c9c7a070a883701203babfaf`. PR-event Run [47490688675](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47490688675): **L1 876/876 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. L1/L2 total 1,000 passed, 0 failed, 0 skipped. EGRESS-014 passed as L1 test 337; SEARCH-CODE-01 and TSP-028 also passed on this exact head.
- L3 verified disposable PR/branch create-close-delete, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, cleanup of disposable refs, and unchanged main SHA. This is GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime proof.
- No Build/deploy workflow, dependency/browser installation, Pages Preview, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding prevention and actual Gateway/VPC egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. Screenshot execution remains fail-closed. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:53 +08 — third-party screenshot fetch risk removed by permanent fail-closed path

- Re-audited the screenshot connector route and the full `worker.js`: the only remaining Microlink/thum.io strings are the historical header comment; the executable route authenticates the caller and returns HTTP 503 `SCREENSHOT_EGRESS_UNVERIFIED` before any provider call. It does not forward the submitted target URL and contains no `fetch()` call.
- This closes the current-release third-party provider SSRF boundary by non-use, not by claiming Microlink/thum.io themselves are safe. Runtime route tests `SCREENSHOT-EGRESS-001/002` prove authenticated requests fail closed and unauthenticated requests return 401, both with zero outbound fetches. `TSP-029` and `EGRESS-001` independently preserve the no-provider-call contract. These tests passed within exact code/test SHA `2262fd0c95b2bbd6c9c7a070a883701203babfaf`, Run 47490688675 (L1 876/876).
- Provider-side DNS assurance is therefore **not applicable while screenshot provider execution remains disabled**. Any future attempt to re-enable a provider must reopen this gate and prove provider-side DNS/IP pinning and redirect isolation before release.

**Remaining Workbench item-3 proof gates:**
1. Connection-time DNS rebinding prevention and actual Gateway/VPC egress enforcement.
2. Real isolated Cloudflare Worker runtime bypass evidence (not GitHub lifecycle/merge API simulation).

The item remains OPEN. Do not enable screenshot execution, add provider fallbacks, bind broad VPC egress, deploy, or mutate real Cloudflare resources to close these gates.

## 2026-12-05 15:12 +08 — explicit resource-selection default-deny migration verified

- Found and fixed a real fail-open path in shared FS_TOOLS/Workbench policy: resource claims were accepted whenever `selected !== false`, and `fsResourceRemember` treated a missing selection flag as selected. Thus legacy/malformed records and server search/list candidates could silently become authorized.
- Shared `workbenchPolicyDecision` now requires `selected === true`. Workbench's own task/path/history/branch claims explicitly mark their server-derived claims selected. FS resource persistence defaults missing flags to false; calendar, table, Drive, Wiki, minute and personal-drive search/list outputs are explicitly unselected candidates. Successful create/add/upload/read results and exact unique directory selections carry explicit selected markers.
- Added `fsResourceUserSelected`: a candidate may be promoted for the current tool call only when the current user message contains its exact opaque token with token boundaries, or an exact unique candidate name. Duplicate names remain denied. Feishu chat/person paths retain their explicit exact-ID selection flow; group member/chat executors independently require `selected === true`.
- Added a versioned KV migration: old v1 records are invalidated because they were written under default-allow semantics; v2 records are accepted only with valid, non-expired, non-future timestamps. Missing flags in v2 normalize to false. Explicit selected records remain selected across ordinary candidate refreshes. This prevents historical KV entries from carrying the old implicit grants forward.
- Regression coverage: TOOL-POLICY-010 now proves missing `selected` is denied; FSP-057 covers v1 invalidation, malformed/future timestamps, v2 default-deny, exact unique user selection, duplicate-name denial and token-prefix collision; FSP-058 ensures all search/list sources remain unselected candidates. Existing FSP-035..058 and full tool-policy suites pass.
- Exact tested source/test SHA: `77e88be225cac1bad18a462ef6f33a3ece744895`. PR-event Run [47492660577](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47492660577): **L1 878/878 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. L1/L2 total 1,002 passed, 0 failed, 0 skipped.
- L3 verified disposable PR/branch lifecycle, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, disposable-ref cleanup and unchanged main SHA. This remains GitHub API/merge-helper evidence, not isolated Cloudflare Worker runtime proof.
- No Build/deploy workflow, dependency/browser installation, Pages Preview, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Current-release screenshot provider risk is closed by non-use (fail-closed route, no third-party URL forwarding). Remaining proof gates are connection-time DNS rebinding/Gateway-VPC egress enforcement and real isolated Cloudflare Worker runtime bypass evidence. Keep PR #399 Draft and unmerged.


## 2026-12-05 — EGRESS-015: non-global Cloudflare route classification

- Read-only Cloudflare egress diagnostics previously classified route CIDRs using `is_private / is_reserved / is_loopback / is_link_local`. Python's `ipaddress` treats shared address space such as `100.64.0.0/10` as neither private nor reserved, so the report could label a non-globally-routable route as safe.
- Changed the diagnostic to use `not ipaddress.ip_network(network, strict=False).is_global`, reporting the broader `non_global` property. This covers shared, private, loopback, link-local, reserved and other non-global ranges; it does not assert that any Cloudflare policy is configured or effective.
- Added EGRESS-015 to lock the diagnostic's global-routability classification. Python spot checks confirmed `100.64.0.0/10`, RFC1918 and ULA are non-global while public IPv4/IPv6 examples are global.
- Exact PR head/source+test SHA: `e567e1c542ddb3f5b108e8d691ee56b0d571c145`. PR-event Run [47520951760](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47520951760): **L1 879/879 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. Total L1/L2: 1,003 passed, 0 failed, 0 skipped. EGRESS-015 passed as L1 test 741.
- L3 verified disposable GitHub branch/PR lifecycle, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, disposable ref cleanup and unchanged main SHA. This remains GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime or Gateway/VPC egress evidence.
- The diagnostic workflow itself has **not** been dispatched in this run; no Cloudflare API read result is claimed. No Build/deploy workflow, Worker deployment, Pages Preview, production operation or Cloudflare resource mutation occurred.

**Workbench hard-constraint item 3 remains OPEN.** Remaining proof gates are account-side Gateway/VPC configuration and connection-time DNS/egress enforcement evidence, plus real isolated Cloudflare Worker runtime bypass verification. Keep PR #399 Draft and unmerged.


## 2026-12-05 — Cloudflare egress account read-only inspection

- Used the repository's existing PR #77 controlled dispatch Relay (not a direct/unavailable Connector workflow-dispatch action). The completed diagnostic is [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590), event `workflow_dispatch`, workflow `verify-cloudflare-build-incident.yml`, diagnostic mode `egress`, target branch `audit/tool-policy-task-scope-20261203`, workflow SHA `89c700c288ba9cbfda0b41bb18dd7a3b6bcc31f4`.
- All seven Cloudflare read surfaces returned HTTP 200 with `success=true`: Worker Settings, Gateway account, Gateway configuration, Gateway rules, Virtual Networks, private routes, and VPC Services. No read-permission failure was observed.
- Actual account result: Worker Settings reported `WORKER_VPC_BINDINGS=[]` and `WORKER_EGRESS_BINDING_PRESENT=False`; Gateway rules, Virtual Networks, routes and VPC Services all returned empty lists. Gateway configuration fields for DNS TTL/TLS decrypt/activity/protocol detection were absent or unknown in the returned shape. No account-side VPC/Gateway egress policy can therefore be evidenced as configured.
- The workflow was GET-only. Logs contained no token or account ID, and explicitly recorded no Worker deployment or Cloudflare resource mutation. This is a read-only configuration inventory, not a DNS rebinding attack test or proof of runtime packet behavior.
- EGRESS-015 subsequently corrected CIDR classification to use `ipaddress.ip_network(...).is_global`, because the earlier private/reserved-only test could miss shared address space. The latest code/test validation is Run 47520951760 on `e567e1c542ddb3f5b108e8d691ee56b0d571c145`: L1 879/879, L2 124/124 and L3 PASS; L4 skipped by scope. The remote inventory run predates this diagnostic-only classification refinement and found no routes to classify.

**Workbench hard-constraint item 3 remains OPEN.** Cloudflare read permissions are verified; account-side isolated VPC/Gateway DNS policy and Worker EGRESS binding are absent. Do not create or modify Cloudflare resources without explicit write authorization. Keep EGRESS fail-closed and PR #399 Draft/unmerged.


## 2026-12-05 12:45 +08 — EGRESS-015 exact-head Cloudflare read-only recheck

- Dispatched through the existing controlled Relay: PR #77 comment [7438195066](https://github.com/tianxin1300/openmanus-gateway/pull/77#issuecomment-7438195066); Relay Run [47521363704](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521363704) completed successfully and logged GitHub API HTTP 204.
- Target diagnostic Run [47521371596](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521371596) completed successfully, event `workflow_dispatch`, exact branch head SHA `58c969e6dca254c5e21f2f57e906d709d1325243`.
- All seven read surfaces again returned HTTP 200 with `success=true`. Worker VPC bindings and EGRESS binding remained absent; Gateway rules, Virtual Networks, private routes and VPC Services remained empty. The EGRESS-015 `is_global` classifier executed on the exact latest workflow revision; there were no route CIDRs to classify.
- This reconfirms the account-side egress configuration is absent rather than unreadable. The workflow remained GET-only; no Cloudflare resource, Worker, Pages deployment or production state was changed.

**Status unchanged:** Workbench hard-constraint item 3 remains OPEN pending an authorized isolated VPC/Gateway DNS policy and EGRESS binding, plus real isolated Worker runtime bypass verification. EGRESS remains fail-closed; PR #399 remains Draft/unmerged.


## 2026-12-05 12:54 +08 — EGRESS-016 NAT64 local-use hardening

- **Code commit:** `0c9c703950e59323f400155cd426ddecd1b3ba31`; shared URL egress guard `rpPrivate()` now rejects the IPv6 NAT64 local-use prefix `64:ff9b:1::/48` before calling the EGRESS binding.
- **Test/head commit:** `58df0ec4986a9d6862a523d9033f29acfec9979f`; EGRESS-016 covers `64:ff9b:1::/48`, IPv4 `192.0.0.170/31` (already covered by the existing `192.0.0.0/24` rejection), and ordinary public-address controls. An initial test-fixture error was traced from the L1 log and corrected; no production assertion was weakened.
- **Exact-head Actions Run:** [47521997796](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521997796) on `58df0ec4986a9d6862a523d9033f29acfec9979f`: L1 **880/880 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle/Workbench merge transaction **PASS**, L4 **SKIPPED by change scope**. L1/L2 total: **1,004 passed, 0 failed, 0 skipped**.
- This is local URL-classification hardening only. It does **not** prove connection-time DNS pinning, Gateway DNS policy, VPC egress enforcement or isolated Cloudflare Worker runtime bypass resistance. Latest read-only inventory still found no EGRESS binding / isolated VPC / Gateway rules / routes / VPC Services.
- **Workbench hard-constraint item 3 remains OPEN.** Keep EGRESS fail-closed; PR #399 remains Draft/unmerged. No Cloudflare resource mutation, Worker deployment, production deployment or main merge occurred.


## 2026-12-05 12:57 +08 — EGRESS-017 actual Worker route fail-closed regression

- Added EGRESS-017 in `tests/third-party-egress-boundary.test.cjs`: imports the actual Worker module and exercises `worker.fetch()` for `POST /api/fetch`. It proves unauthenticated requests return 401; authenticated arbitrary-URL reads without the EGRESS binding return an explicit failed-read result; and no global `fetch` fallback is invoked.
- **Exact tested commit:** `62d8dbb2966c92e7dac16e2cdcef0d0708a209b4` (Worker implementation remains at `0c9c703950e59323f400155cd426ddecd1b3ba31`; this commit adds the actual-route regression test).
- **Exact-head Actions Run:** [47522356606](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47522356606): L1 **881/881 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle / Workbench merge transaction **PASS**, L4 **SKIPPED by scope**. L1/L2 total: **1,005 passed, 0 failed, 0 skipped**.
- This proves the actual Worker route's authentication and missing-binding fail-closed behavior in the test runtime. It does not prove connection-time DNS rebinding prevention or actual Cloudflare Gateway/VPC enforcement.
- **Workbench hard-constraint item 3 remains OPEN.** No Cloudflare resource mutation, Worker/Pages deployment, main merge or production deployment occurred; PR #399 remains Draft/unmerged.


## 2026-12-05 continued item-3 security remediation — exact tested SHA 74cd2c549ced8b3eded0bdfc5e68f9d39e01d7c8

### Code-level defects found and corrected
- **FSP-059 — approval target re-authorization:** a destructive confirmation previously re-ran the policy check against the model's fresh tool-call arguments while executing the persisted approval arguments. The executor now validates the persisted approval digest first, then re-authorizes the exact persisted payload before any side effect. Regression simulates the approved resource claim disappearing while another resource remains selected; execution is denied.
- **FSP-060 — empty resource selectors:** typed-schema `anyOf` now requires a non-empty selector, preventing empty `file_token` / `token` / ID fields from satisfying presence-only validation.
- **FSP-061 — table scope expansion:** a table named `All Tasks` previously matched the broad `/^all/i` shortcut and could expand a write/clear request to every configured table. Global selection now requires exact `all` / `all_N` or explicit all-table wording; table-name selection remains scoped to the named table.
- **TSP-042 — sensitive repository paths:** Workbench path protection now blocks common secret-bearing files and credential stores, including `secrets.json`, credential/token/API-key files, service-account/client-secret files, `.aws/`, `.ssh/`, `.docker/`, `.kube/`, `.npmrc`, `.pypirc`, `.netrc`, and `kubeconfig`, while retaining ordinary source/document paths.
- **EGRESS-016 — NAT64:** the RFC 6052 well-known `64:ff9b::/96` prefix is decoded and its embedded IPv4 target is checked against the IPv4 special-use policy; the local-use `64:ff9b:1::/48` and embedded private/link-local targets are denied while public NAT64 targets remain eligible.
- **EGRESS-005 — DNS names:** single-label hostnames and special-use suffixes (`.local`, `.internal`, `.test`, `.invalid`, `.example`, `.onion`, `.svc`, `.cluster`, `.alt`, `.arpa`, `.home.arpa`) are rejected. IPv6 literals remain handled by the IPv6 classifier.
- **EGRESS-018 — actual Worker route with EGRESS present:** exercises authenticated `POST /api/fetch` through `Worker.fetch()` with a mocked EGRESS binding, verifies public content uses only EGRESS, and verifies a redirect to loopback is rejected before a second request. Global-fetch fallback remains unused. EGRESS-017 separately covers missing-binding fail-closed behavior and authentication.

### Exact validation evidence
- **Source/test SHA:** `74cd2c549ced8b3eded0bdfc5e68f9d39e01d7c8`.
- **Actions Run:** [47524599790](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47524599790) on that exact SHA — L1 **886/886 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle and Workbench merge transaction **PASS**, L4 **SKIPPED by change scope**. L1+L2: **1,010 passed, 0 failed, 0 skipped**.
- A preceding test run exposed fixture/source-assembly errors and a regex escaping error during this remediation; those roots were corrected, and only the exact-head successful run above is the current evidence.

### Remaining hard gate — item 3 stays OPEN
- Cloudflare read-only diagnostics still show no isolated VPC network, Gateway rules, private routes, VPC Services, or Worker EGRESS binding.
- Actual DNS-resolution/rebinding behavior under an isolated Cloudflare Worker + Gateway policy is still unverified. The EGRESS mock verifies route behavior and redirect revalidation, not account-side DNS enforcement.
- Keep EGRESS missing => deny. PR #399 remains Draft/unmerged. No Cloudflare account resource mutation, Worker/Pages deployment, main merge, or production deployment occurred.

### 2026-12-05 — approval persistence fail-closed and exact-head verification

- Worker change: configured KV is now authoritative for destructive-tool approval records. A cached isolate-local approval cannot override a missing, expired, or unreadable KV record; KV read errors fail closed. A failed KV write cannot create an in-memory-only approval. A failed KV delete blocks confirmation execution, preventing a still-replayable approval from authorizing a side effect.
- Confirmation continues to execute the exact persisted arguments only, after validating principal/session/task/channel and the argument digest, then re-authorizes those same arguments against the current resource claims.
- Regression coverage: FSP-062 verifies KV/cache precedence, read failure, write failure and delete failure; FSP-063 verifies that a failed durable approval deletion prevents the destructive tool runner from being called. Existing FSP-021/022/023/059 fixtures were updated to assert explicit successful persistence/deletion results.
- Failure-log triage: Run 47527217840 L1/L2 initially had 2 failures in existing FSP-021 and FSP-059 because their test stubs returned undefined after the new explicit-success contract; FSP-062/063 themselves passed. The fixtures were corrected to return true for successful persistence/deletion. No production authorization assertion was weakened.
- Exact validated SHA: d2df0011036954900fecf284fe0bd588405ff9db.
- Actions Run 47527308718: L1 892/892 PASS, L2 124/124 PASS, L3 GitHub lifecycle and Workbench merge transaction PASS, L4 SKIPPED by scope. No Build, browser installation, Preview, Worker deployment, main merge, production deployment, or Cloudflare resource mutation.
- Prior failure triage for this validation window: Runs 47525788055, 47526668028, 47526764532 and 47526823051 exposed stale test harness dependencies/source boundaries around the shared provider transport, Tencent/Baidu/Shanghai bus/Coze helper moves. The final corrections make provider-rotation fixtures include the private-host predicate, align source boundaries to current Worker layout, and assert Coze uses the shared modelProviderFetch transport that enforces redirect:error. Final exact-head Run 47526959271 passed L1/L2 and L3 before the additional approval-persistence change; final Run 47527308718 validates the combined current head.
- WORKBENCH item 3 remains OPEN. This closes the local durable-approval persistence/replay gap only. Cloudflare account-side EGRESS VPC binding, Gateway DNS policy/private routes/VPC Services, connection-time DNS rebinding enforcement, and real isolated Cloudflare Worker runtime bypass evidence remain outstanding. Keep PR #399 Draft and unmerged.


## 2026-12-05 22:22 +08 — Workbench task-binding legacy-path closure and current Cloudflare inventory

### Code-level authorization gap corrected
- Found that codeWorkflowContext could reach the owner-confirmed legacy workflow path for a non-main ref without a persisted branch/task record when KV was configured. It also auto-generated a task ID for an old branch record that had no task ID, despite that record having no immutable Manifest/checkpoint.
- The policy now denies a non-main workflow ref when configured KV has no exact persisted branch/task authorization. A legacy branch record without a task ID is no longer upgraded into workflow authority: it must be recreated through the normal task flow with an immutable Manifest and checkpoint. The explicit owner-confirmed main path remains available; missing KV in isolated development remains a distinct expected environment, not a storage outage.
- Regression coverage: TSP-064 denies a new unbound non-main ref before synthetic task creation; TSP-065 denies an old branch record without task ID; TASK-WORKFLOW-04 now asserts that legacy branches without persisted task Manifest/checkpoint are rejected. TSP-032 still passes for the expected no-KV isolated environment.

### Exact validation and failure-log triage
- Initial exact-SHA Run 47529861916 on 5f9d0a5a9583cfb803f2365c242ea49250ddd6a1 failed 2/1017: TASK-WORKFLOW-04 (the new guard blocked the existing legacy-branch migration fixture) and TSP-032 (the guard incorrectly rejected the no-KV isolated-development path). Full job log was inspected; this was a compatibility-boundary defect, not an infrastructure failure.
- Intermediate correction Run 47529990916 on 47456dfb0d16ae4e020e8c78efa3584a76240b9d passed L1 1017/1017; L2 was not selected by impact analysis.
- After closing the unsafe legacy-record auto-upgrade path, exact-head Run 47530121513 on c2671168fa5b47e40e602026566ab7b886206b6e passed L1 1018/1018, 0 failed. L2 was not required by the changed-file impact plan; L3 and L4 were skipped by scope. This is L1 evidence only, not a full Workbench item-3 acceptance.
- Full test output confirms TASK-WORKFLOW-04, TSP-032, TSP-064 and TSP-065 all pass on the final SHA.

### Current read-only Cloudflare evidence
- Re-ran the allowlisted GET-only egress inventory at the then-current PR code SHA 585158f6f3e1cf27b9ddafe70a2102204f764d0a: Actions Run 47529689956 succeeded.
- Worker Settings, Gateway account, Gateway configuration, Gateway rules, virtual networks, private routes and VPC Services all returned HTTP 200. The returned inventory was empty: no Worker VPC/EGRESS binding, no Gateway DNS/egress rules, no virtual networks, no private routes and no VPC Services. The workflow explicitly performed GET-only inspection and no Worker deployment or Cloudflare resource mutation.
- Therefore API read permissions are working for these endpoints; the remaining issue is absence of configured EGRESS/VPC/Gateway resources, not the previously suspected read-permission gap.

### Item-3 status and safety boundary
- The non-main unbound workflow bypass is closed at the code level under configured KV, but Workbench hard-constraint item 3 remains OPEN pending complete L1/L2/L3/L4 coverage and end-to-end verification of all tool execution surfaces.
- Account-side DNS policy, connection-time DNS rebinding protection, isolated VPC/EGRESS binding and a real isolated Worker bypass test remain unverified. Keep EGRESS missing => deny.
- PR #399 remains Draft and unmerged. No main merge, Cloudflare resource mutation, Worker deployment, Pages deployment or production deployment occurred.
- Next: continue cross-surface route/operation audit and close remaining code-level bypasses with targeted regression tests before requesting any external write authorization.


## 2026-12-05 22:26 +08 — final non-main workflow fail-closed regression

- Tightened the previous guard: non-main workflow refs require persisted task/branch authorization even when KV is absent. Missing KV remains an expected isolated-development environment, but it does not authorize an external workflow dispatch or permit a synthetic task ID to substitute for durable state. The explicit owner-confirmed main path remains separate.
- Extended TSP-017 at the real codeVerifyStart handler boundary: missing branch record and legacy branch record without task_id both return 403 before task-ID generation, lock acquisition, GitHub API calls, KV writes or run persistence. The valid task-bound path still proceeds. TSP-032/064/065 and TASK-WORKFLOW-04 cover the absent-KV, unbound-ref and legacy-record cases.
- Final exact code/test SHA: 647e8d054745823628a84ec400db4870fd26991a. Actions Run 47530504335: L1 1018/1018 PASS, 0 failed. L2 was not selected by impact analysis; L3 and L4 were skipped by scope. This is L1 evidence only.
- Failure history: Run 47529861916 failed 2/1017 due to over-broad compatibility handling in TASK-WORKFLOW-04 and TSP-032; full logs were inspected. The compatibility edge was corrected, then the legacy auto-upgrade was removed and no-KV non-main workflow dispatch was also made default-deny. Intermediate Runs 47529990916 (1017/1017) and 47530121513 (1018/1018) passed before the final no-KV and actual-handler regression additions. The final Run 47530504335 validates the exact final source/test SHA.
- Cloudflare GET-only inventory Run 47529689956 remains the current account evidence: all seven queried read endpoints HTTP 200, but no Worker EGRESS/VPC binding, Gateway DNS/egress rules, virtual networks, private routes or VPC Services. No Cloudflare resources were mutated.
- Workbench hard-constraint item 3 remains OPEN. L1 does not close L2/L3/L4, full execution-surface bypass coverage, account-side DNS/egress enforcement or real isolated Worker runtime bypass evidence. PR #399 remains Draft/unmerged; no main merge or deployment occurred.

## 2026-12-05 16:40Z — EGRESS architecture pivot: Worker policy first, Gateway inactive

### Accepted direction and resource boundary
- Gateway DNS/HTTP policies remain created but are **not activated**: TLS decryption is **OFF**, policy is **not effective**, and neither policy is evidence of Worker outbound protection. Do not request Zero Trust activation, payment-card entry, or TLS enablement as a prerequisite.
- The previous `cf1:network` default-VPC binding was removed from `wrangler.toml`. No VPC/EGRESS network binding is configured. No deployment, merge, or Cloudflare resource mutation is authorized or performed.
- PR #399 remains Draft and unmerged.

### Worker shared egress policy implemented
- `rpEgressFetch()` is the shared boundary for arbitrary public URL reads and search-source retrieval. It enforces HTTPS only, port 443 only, rejects IP-literal hosts, requires an explicit `EGRESS_ALLOWED_DOMAINS` exact-domain/subdomain allowlist, and requires both `env.EGRESS.resolve` and `env.EGRESS.fetch`.
- Every DNS answer must be a valid public IP; empty, malformed, private, loopback, link-local, reserved, and other special-use answers fail closed. The validated DNS answer snapshot is passed to the transport as `resolvedAddresses`; the transport adapter must connect only to that snapshot and must not perform an independent DNS lookup.
- Requests are GET-only, with no request body. Only `Accept`, `Accept-Language`, and `User-Agent` headers are permitted; caller-provided credentials/cookies or arbitrary headers are rejected.
- Redirects are always manual. The caller must parse each Location and send the next hop back through the same shared boundary, which repeats URL, allowlist, DNS and transport validation.
- Missing EGRESS transport or DNS resolver is a hard deny. There is no global `fetch` fallback.
- Structured policy logs use `event=egress_policy`, recording only check, hostname and decision; they omit URL paths, query strings, headers and credentials.

### Regression evidence
- EGRESS-017: actual Worker `POST /api/fetch` authentication and no-binding default-deny; proves no global-fetch fallback.
- EGRESS-018: actual Worker route with a mocked policy transport; public read goes through EGRESS, and a redirect to a hostname resolving to a private address is blocked before a second transport request.
- EGRESS-019: allowlisted public HTTPS/443 target succeeds with validated DNS snapshot.
- EGRESS-020: private DNS answer is denied before transport.
- EGRESS-021: redirect hop resolving to a private address is denied before the next hop.
- Exact code/test SHA `7d8b76437e2bb2e72b81b7cddab7e6a61e568e99`, Actions Run [47543279503](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47543279503): L1 **900/900 PASS**, L2 **124/124 PASS**; three structured `WORKER_EGRESS_LOG_EVIDENCE` records were emitted for public allow, private DNS deny, and redirect/private-DNS deny. L3 failed in the separate GitHub Workbench merge CAS E2E (`CAS failure overwrote the competing base commit`); this is not counted as passed. L4 skipped by change scope. A preceding exact code/test SHA `43da16aa9acc25e569741130b968733c23b3f404`, Run [47543042692](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47543042692), had L1/L2 and L3 pass; later changes were limited to test log capture/cleanup and did not alter Worker policy code.
- The DNS resolver and transport are currently exercised through test doubles only. Because no production EGRESS binding/transport is configured and deployment is prohibited, this is code/test evidence, **not live Worker outbound or Cloudflare DNS-rebinding evidence**. The transport must implement the `resolvedAddresses` pinning contract before live enablement.

### Status and remaining boundaries
- Worker policy code: implemented; L1/L2 verified on the exact code/test SHA above.
- Runtime egress: unavailable by design until an authorized resolver/transport binding and allowlist are configured; default deny remains active.
- Gateway DNS/HTTP policy: created, inactive, TLS off, not effective; do not cite as a security control.
- Workbench hard-constraint item 3 remains OPEN overall; this change does not close the complete tool-policy audit.
- No main merge, PR merge, Worker/Pages deployment, Cloudflare account mutation, or production deployment occurred.

### Scope clarification — not yet a blanket transport for every Worker fetch
- The new `rpEgressFetch()` boundary currently covers arbitrary URL reads and search-source retrieval. It does **not** yet intercept every fixed-provider API request, model-provider request, Feishu/map connector call, or internal Durable Object service fetch in `worker.js`; these retain their existing dedicated call paths.
- Therefore this is a verified Worker URL-read security boundary, **not yet proof that every Worker outbound connection uses one universal transport**. A full outbound consolidation must preserve provider-specific authentication safely while applying fixed host allowlists, TLS/443, redirect policy and DNS/IP controls; it must not forward caller-supplied secrets.
- The production EGRESS resolver/transport is not attached. Tests use controlled doubles and verify that the transport receives the validated `resolvedAddresses` snapshot. Until a real adapter demonstrably pins connections to that snapshot, runtime egress remains unavailable and fail-closed.


## 2026-12-05 — Tenant-aware Worker egress execution boundary (Trust/Governance seam)

**Scope:** this is the Worker URL-read/search-source egress execution layer only. It is not a declaration that all Worker provider/API traffic, tenant data storage, or the complete Workbench hard-constraint item 3 is finished.

### Architecture boundary

- `rpEgressFetch(env, target, options, authContext)` receives an upstream-created `authContext` containing `tenantId`, `userId` and `allowedDomains`. It does not infer tenant identity or decide which tenant is entitled to a domain; it only enforces the supplied domain scope.
- Replaceable policy seam: `rpBuildEgressAuthContext()` calls `TENANT_CONTEXT_PROVIDER.resolveTenantContext(userId)` and `getTenantPolicy(tenantId)` (currently adapted through `TENANT_POLICY_PROVIDER.getTenantPolicy(tenantId)`). The test provider supplies tenant-specific fixtures. A missing identity/policy provider, malformed context, or empty policy fails closed. Trust & Governance can replace these provider adapters without changing `rpEgressFetch()`.
- No global `EGRESS_ALLOWED_DOMAINS` list remains in the egress execution boundary. Tenant A's allowed domain list is not reused for tenant B.
- `rpEgressFetch()` enforces HTTPS/default port 443 only, rejects IP literals and embedded URL credentials, validates public DNS answers, passes the validated `resolvedAddresses` snapshot to the transport, follows redirects manually with per-hop URL/domain/DNS checks (maximum four requests), permits only `Accept`, `Accept-Language` and `User-Agent` headers, permits GET without a body, and has no global `fetch()` fallback.
- Missing `authContext` or missing EGRESS transport/resolver is default-deny. The API route preserves the tenant-scope rejection as HTTP 403 with code `TENANT_DOMAIN_DENIED`.

### Tenant-scoped audit evidence

Structured Worker log events include `tenantId`, `check`, `host`, `decision` and redirect `hop`. They intentionally omit URL paths, query strings, request headers and credentials. Tenant-specific filtering is available from the `tenantId` field.

Verified test-log examples from the exact test run:

```json
{"event":"egress_policy","check":"outbound_request","tenantId":"tenant-a","host":"www.example.com","decision":"allow_https_443_tenant_policy_public_dns","hop":0}
{"event":"egress_policy","check":"dns_resolution","tenantId":"tenant-a","host":"internal.example.com","decision":"deny_private_or_invalid","hop":0}
{"event":"egress_policy","check":"dns_resolution","tenantId":"tenant-a","host":"admin.example.com","decision":"deny_private_or_invalid","hop":1}
{"event":"egress_policy","check":"tenant_isolation","tenantId":"tenant-a","host":"tenant-b.example.com","decision":"deny_tenant_domain_scope","hop":0}
```

### Regression and verification

- EGRESS-022: allowlisted public HTTPS/443 target succeeds and emits tenant-scoped allow evidence.
- EGRESS-023: private DNS answer is blocked before transport.
- EGRESS-024: redirect is manually followed hop-by-hop; private DNS on the next hop is blocked.
- EGRESS-025: tenant A authContext targeting tenant B's domain returns 403 `TENANT_DOMAIN_DENIED`; DNS and transport are never called; log is `tenant_isolation/deny_tenant_domain_scope`, not SSRF.
- EGRESS-026: tenant policy adapter creates distinct tenant-specific contexts and defaults to deny when provider is absent.
- EGRESS-027: actual authenticated Worker `POST /api/fetch` route returns HTTP 403 for tenant A's token targeting tenant B's domain and emits the tenant-isolation log.
- Exact source/test SHA: `3bc6e42f666f965a7ee83fafb01eac794b5113d9`.
- Actions Run [47544981854](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47544981854): L1 **911/911 PASS**, L2 **124/124 PASS**; L3 GitHub lifecycle E2E **PASS**; L4 skipped by impact scope. The complete test-project run concluded success. The three egress outcomes and the tenant-isolation outcome above were emitted as `WORKER_EGRESS_LOG_EVIDENCE` lines.
- These are controlled test-double/Worker test-harness results, **not live Cloudflare Worker outbound logs**. No production EGRESS binding is configured, so the real adapter's connection-time pinning of `resolvedAddresses` remains unverified.

### Explicit boundaries and safety state

- `wrangler.toml` has no EGRESS/VPC binding and no `cf1:network` binding. No Cloudflare account resources were changed.
- Gateway DNS/HTTP policies remain created but inactive, TLS decryption remains off, and these policies are not counted as Worker egress evidence.
- No deployment, merge or production operation occurred. PR #399 remains Draft/unmerged.
- This change does not consolidate fixed-provider/model/Feishu/map/DO service calls into the same egress adapter; it covers the existing arbitrary URL reader and search-source reader call paths. It also does not implement tenant credential storage or the full tenant-scoped KV/DO/R2 data-access layer; those belong to the wider Trust/Governance and tenant resource-boundary work.
- Workbench hard-constraint item 3 remains OPEN overall. This record closes only the egress execution-layer sub-scope once its code/test evidence is accepted; it does not waive other item-3 proof gates.

## 2026-12-07 — Active execution handoff: PR #399 checkpoint persistence slice

- Active branch: `audit/tool-policy-task-scope-20261203` (PR #399, Draft; do not merge wholesale). Main baseline remains `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`; this branch is a broad historical candidate and must be reconciled by source slice, not merged as a whole.
- Latest exact candidate/test SHA: `556a48f9e879f2161a4d7be236488f12d8c22b72`; Worker source commit `af2f59002dbc0398c14afe148c14f4902e4d358a`; test/evidence commit `556a48f9e879f2161a4d7be236488f12d8c22b72`.
- Changed implementation: strict checkpoint snapshot task read; inline post-merge catch records `checkpoint_status=unavailable` and `checkpoint_error=task_record_read_failed` across the Workbench merge and both pending conflict-merge paths; redundant `/api/code/tasks` reread removed.
- Tests: P2-CHECKPOINT-011 and P2-CHECKPOINT-012. Exact-head Run [47784969917](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47784969917): L1 1043/1043 PASS; L2 NOT_REQUIRED; L3/L4 SKIPPED. Initial red Run [47784641964] was inspected and corrected; its 10 failures were test harness extraction failures caused by an out-of-scope helper, not a production logic failure.
- Workbench item 3 remains OPEN / NOT ACCEPTED. No PR merge, main write, production deployment, Cloudflare mutation or secret change.
- Next action: continue the remaining Worker.fetch route × principal × task/resource × failure/bypass matrix and Provider-account integration source crosswalk, keeping #399 and #721 as source material only. Preserve L3/L4 as unverified until real isolated runtime evidence exists.


## 2026-12-08 — Workbench item 3 isolated validation update

- Isolated candidate branch: `audit/workbench-item3-isolated-20261208`; code/test baseline SHA: `502235f8a3d07cfc58293dffa8beec64c18f150d`; based on current main `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`. The code/test isolation commit contained 41 changed paths and excludes ProviderAccount settings UI and ProviderAccount test files; this docs-only synchronization adds five documentation paths (46 changed paths total versus main). PR #399 remains Draft/unmerged; do not merge it wholesale.
- Code/test snapshot L1: Run [47908453067](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47908453067), exact SHA `502235f8a3d07cfc58293dffa8beec64c18f150d`: **1047/1047 PASS**, 0 failed, 0 skipped. L2 was NOT_REQUIRED by impact analysis. L3 and L4 were skipped on the final restored workflow guard.
- L3 GitHub lifecycle + Worker merge transaction: Run [47908095617](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47908095617), temporary L3-enabled SHA `61f209cd84fe4b6d74eb998107e0de5c8ccf37b3`: disposable branch/PR lifecycle PASS; real Worker merge PASS; two-parent merge and merged-file checks PASS; injected non-fast-forward CAS race was rejected and the competing commit preserved; all disposable refs cleaned; main SHA unchanged. The first attempt Run 47907753720 exposed a test-fixture omission (missing `accepted_paths: [casFilePath]`), which was corrected. Temporary L3 dispatch guards were then restored; the CAS fixture fix remains in the final branch.
- Historical 403 Run 47723746935 was not reproduced on this isolated branch; the GitHub lifecycle E2E now passes. Do not retain it as the current L3 GitHub blocker.
- Cloudflare GET-only inventory: Run [47908681294](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47908681294), exact SHA `502235f8a3d07cfc58293dffa8beec64c18f150d`, completed successfully without deployment or resource mutation. Worker settings HTTP 200 but `WORKER_VPC_BINDINGS=[]` and `WORKER_EGRESS_BINDING_PRESENT=False`. Gateway account/configuration/rules/locations/proxy endpoints returned HTTP 200. Two enabled rules exist: `Block Private IP - DNS Rebinding` (DNS) and `Block Private IP - HTTP Egress` (HTTP). However, Gateway locations=0, proxy endpoints=0, VPC services=0, active tunnels=0 and active mesh nodes=0. WAN onramps returned 10404 (no route); Magic Sites/Connectors returned 1101 (feature not enabled). TLS decryption is disabled and DNS TTL is unset.
- Correction to earlier inventory notes: Gateway private-IP DNS/HTTP block rules do exist and are enabled. Their presence does not establish an active Worker egress path: there is still no Worker EGRESS/VPC binding, Gateway location, proxy endpoint or VPC service. Connection-time DNS pinning and actual isolated Worker runtime enforcement remain unverified. Keep missing EGRESS default-deny; do not claim item 3 closed.
- L4 device/preview acceptance remains SKIPPED. The Cloudflare runtime E2E workflow that provisions a temporary Worker/KV/DO was not run. No Cloudflare resource mutation, Worker/Pages deployment, main merge or production deployment occurred.
- Remaining item-3 gaps: live isolated Worker egress adapter and connection-time DNS pinning; effective Gateway/VPC route enforcement; independent screenshot-provider fetch assurance; complete cross-tool execution-surface bypass evidence. Keep item 3 OPEN.

Next action: continue local source-level review of the remaining tool execution surfaces and preserve the isolated branch as the Workbench item-3 candidate. Keep ProviderAccount work separate from this branch.
