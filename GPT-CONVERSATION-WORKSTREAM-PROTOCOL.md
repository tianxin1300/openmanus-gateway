# GPT Conversation Workstream Protocol

**Purpose:** coordinate the user's multiple ChatGPT conversation branches as parallel workstreams of one project. This protocol is specifically for the primary GPT assistant operating GitHub through separate conversations. It complements, but is not the same as, the repository coding-agent contract in `AGENTS.md`.

## 1. Operating model

- The user is the project authority and approves scope and consequential actions. The primary GPT is the project-level coordinator; each separate ChatGPT conversation is a workstream that may own a bounded task.
- A conversation is not an independent project. All workstreams share the same product goals, architecture decisions, constraints, acceptance ledger, PR inventory and evidence history.
- A workstream may plan, inspect, code, test, review or deliver only within its explicit task scope. It must not silently take over another active workstream's task.
- GitHub is the durable shared coordination surface. Chat history is useful context, but it is not the canonical project ledger because separate conversations cannot be assumed to share live context.
- This protocol does not claim that ChatGPT conversations can read each other's unsaved context or automatically synchronize. The handoff becomes durable only when written to the repository and verified.

## 2. Canonical sources of truth

Use these sources in this order:
1. Current user instruction and explicit authorization.
2. Current `main` SHA and actual GitHub PR/branch/commit/Actions state.
3. `ACCEPTANCE.md` for acceptance status and evidence.
4. `PROJECT-MEMORY.md` for durable decisions, constraints and corrections.
5. `AGENT-CONTINUITY-AND-HANDOFF.md` for the current project snapshot and active workstream register.
6. This protocol for cross-conversation ownership and handoff.
7. Relevant architecture/constraint documents and the owning PR description.

If documents conflict with current GitHub evidence, stop the conflicting action, identify the discrepancy and reconcile the canonical record. Never let a stale chat summary override current repository state.

## 3. Mandatory start-of-conversation / resume handshake

Before any GitHub write or continuation of prior work, the GPT workstream must:
1. Read this protocol, `AGENTS.md`, `AGENT-CONTINUITY-AND-HANDOFF.md`, `ACCEPTANCE.md`, `PROJECT-MEMORY.md` and relevant module constraints.
2. Refresh the full 40-character `main` SHA, its own target branch/PR HEAD SHA, all open PRs relevant to the task, and exact-HEAD Actions runs/checks.
3. Inspect the active workstream register for an existing owner, task overlap, pending handoff or already completed work.
4. Search prior PRs, merged commits, tests and acceptance evidence before proposing new implementation.
5. Declare the task it will own, its acceptance criteria, allowed paths, authorization boundary, dependencies and next action in the owning PR and/or register.
6. If the task already has an owner, do not duplicate it. Continue only after a recorded handoff, explicit reassignment by the user, or confirmation that the previous owner is inactive and its work has been reconciled.

A short summary in chat is not a substitute for this handshake.

## 4. Workstream identity and single ownership

- Every independently tracked task uses one stable `task_id`; every active workstream has one owning PR/branch or an explicitly recorded non-PR work item.
- The workstream register records a human-readable `workstream_id` (normally the owning PR number plus task slug), current owner label, status and last verified SHA. Do not invent a platform conversation ID or claim to know another chat's identity.
- One task has exactly one active owner at a time. Reviewers and helpers may contribute, but the owner remains accountable for integrating changes, evidence and handoff.
- Parallel work is allowed only for distinct, non-overlapping tasks or explicitly separated files/interfaces. Shared-file edits require coordination and serialized updates.
- Before claiming a task, check the register and GitHub. Claiming is effective only after the updated ownership record is committed and visible. If concurrent updates conflict, refresh the file and reconcile; never overwrite another workstream's claim.
- If an owner becomes inactive, a new GPT conversation must first inspect its branch, commits, PR, Actions and uncommitted/recorded scope. Reassignment must preserve existing work and evidence rather than restart from scratch.

## 5. Required workstream record

Maintain one canonical active-workstream table in `AGENT-CONTINUITY-AND-HANDOFF.md`. Each row must include:

| Field | Required content |
|---|---|
| workstream_id / task_id | Stable work item and task identifiers |
| owner | Owning conversation role/label; never expose private conversation URLs or personal data |
| objective / acceptance | Bounded outcome and pass conditions |
| PR / branch | Existing GitHub work location, or explicit none |
| status | `UNCLAIMED`, `CLAIMED`, `IN_PROGRESS`, `VERIFYING`, `BLOCKED`, `HANDOFF_PENDING`, `DONE`, `CANCELLED` |
| base / head SHA | Full verified commit SHAs |
| changed paths | Actual changed files |
| evidence | Exact test commands, Actions Run/Job IDs, conclusions and environment |
| blockers / gaps | Scoped pending, skipped or blocked items |
| authorization | User-approved scope and prohibited actions |
| next action / receiver | One concrete next step and responsible role |
| updated_at | UTC timestamp of the last repository-verified update |

Do not create a second task ledger in another document. PR descriptions may summarize their own row but must link back to this canonical register.

## 6. Handoff contract

A handoff is valid only when the sender updates the canonical register and owning PR with:
- task/workstream ID, sender role, receiving role and explicit ownership transfer;
- goal, acceptance criteria, completed and incomplete scope;
- base/head full SHA and changed paths;
- exact tests, counts, Actions Run/Job IDs, outcomes and environment;
- pending/skipped/blocked checks with L0–L3 dependency level;
- user authorization and safety boundaries;
- known failures, root causes already established, and actions that must not be repeated;
- one next action.

The receiver must independently refresh GitHub state and verify the referenced SHA/evidence before acting. A handoff note is not proof that tests passed or that the branch is current.

## 7. Lifecycle and closure

Every workstream follows:

`RECEIVED → CONTEXT_RECONCILED → CLAIMED → PLANNED → EXECUTING → VERIFYING → HANDOFF_PENDING / APPROVAL_PENDING → DELIVERED → RECORDED`

Exceptional states are explicit: `BLOCKED`, `FAILED`, `CANCELLED`, `REOPENED`. A blocked external check blocks only its own acceptance layer; continue independent work under the L0–L3 dependency-isolation policy.

When a task is complete:
1. Verify the exact current head and required checks; inspect failures before repair.
2. Follow the user's merge instruction and existing gates; do not infer merge/deploy authorization from task completion.
3. Record merge SHA and post-merge evidence where applicable.
4. Mark the workstream `DONE` only after repository evidence supports it.
5. Update `ACCEPTANCE.md`, `PROJECT-MEMORY.md` and the canonical register when durable project knowledge or acceptance status changed.
6. Leave no duplicate active owner or stale `IN_PROGRESS` row.

## 8. Cross-conversation anti-duplication rules

- Check existing implementation, merged history, active PRs, tests and acceptance evidence before coding.
- Do not create a new PR for a task already owned by an active PR; extend the existing work item unless there is a documented reason.
- Do not rerun successful checks on unchanged SHA/scope/environment without a concrete reason. Do not poll completed/obsolete Runs repeatedly.
- Never count skipped, pending, cancelled, blocked-provisioning or stale-SHA checks as PASS.
- Do not reopen completed work merely to restate it. If a regression appears, create a linked remediation task with evidence.
- When the user says “continue”, resolve the current owner and next action from the register instead of guessing from the local conversation history.

## 9. Authority and boundaries

- Current user instructions override stale plans, but do not silently erase security constraints or historical evidence.
- No GPT workstream may merge, deploy production, change secrets, delete remote resources, alter frozen workflows or touch restricted files without the specific authorization and gates required by the project.
- Never claim another conversation has performed an action unless the repository proves it.
- Distinguish design, implementation, local/mock verification, preview/runtime verification, merge and production health as separate states.

## 10. Minimal start and handoff message

Start: “已读取统一项目账本；main=<full SHA>；目标 PR/head=<number/full SHA>；任务=<task_id>；当前 owner=<role>；本轮只推进=<scope>；下一步=<action>。”

Handoff: “任务=<task_id>；owner 从 <sender> 转交 <receiver>；head=<full SHA>；已完成=<facts>；验证=<Run/Job + result>；未完成/阻塞=<facts>；不可重复=<facts>；授权边界=<scope>；下一步=<one action>。”

**Status rule:** This protocol standardizes cross-conversation coordination. It does not itself implement runtime UEAP propagation or prove that any task has been completed.


## 11. Current installation, Build, Actions and Preview gates

- `CORE-CAPABILITY-ARCHITECTURE.md` is the single source for the eight-module target architecture and current gap/maturity assessment; `ACCEPTANCE.md` holds acceptance evidence, `PROJECT-MEMORY.md` durable decisions/constraints, and `AGENT-CONTINUITY-AND-HANDOFF.md` the active workstream register.
- Re-read the current main records and actual repository settings before each action. The latest main memory records `GLOBAL_INSTALLATION_FREEZE` as active because the repository variable is not `false`; the freeze is fail-closed. This is a dated operational state and must be refreshed, not assumed indefinitely.
- Normal code review, source/history review, coding, static checks, commits, pushes, temporary branches and PR updates may continue when authorized. Installation freeze is not a project-wide read-only mode and does not prohibit every GitHub Actions run.
- Do not add dependencies or lockfile changes, run package-manager install commands, or install browser/system components while the freeze is active. Existing Node, Wrangler, Playwright and browser caches may be used if already present; if a required tool is absent, mark only the affected layer `ENVIRONMENT_BLOCKED` / `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE` and continue independent work.
- Build is a separate gate. The latest main memory says Build is disabled: do not run `npm run build`, re-enable Build, or dispatch a workflow that performs Build unless the user changes that setting.
- Preview and production are separate. An isolated Pages/Worker Preview may proceed only when the required existing tools, caches, credentials and workflow path are available and no install/Build gate is crossed. Production deployment requires separate explicit authorization.
- Before dispatching any workflow, inspect its exact steps and confirm it will not install dependencies/browser/system components or run disabled Build. A documentation-only change does not justify triggering a workflow that violates these gates.
- Never change repository variables, secrets, workflow enablement, Build settings or production resources without the required explicit authorization and permissions. Never report a blocked/skipped check as PASS.

### 开发与 Actions 继续运行的明确规则

**安装冻结不是代码开发、提交、推送、PR 或所有 GitHub Actions 的总冻结。** 同一批改动应合并成有意义的提交；先运行无需安装且不触发禁用 Build 的最小充分验证，再按验收要求运行必要的 Actions。复用同一 SHA、同一范围、同一环境下仍然有效的证据；不得为节省额度省略必要验证，也不得重复运行相同验证。失败先读取完整 Job 日志再修复。
