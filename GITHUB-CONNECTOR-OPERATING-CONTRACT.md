# GitHub Connector 与受控 Workflow Relay 操作契约

> **适用范围：** ChatGPT/GPT/执行 Agent 对 tianxin1300/openmanus-gateway 的远程 GitHub 仓库读取、变更、PR 协作与 GitHub Actions 调度。本文记录平台 GitHub Connector 与仓库 Relay 的职责边界，不描述或替代产品内 Worker/MCP 运行时。

## 1. 连接器身份与执行面边界

- 当前 ChatGPT 会话使用的 GitHub Connector 是 mcp__GitHub__... 工具组。它代表平台侧已连接的 GitHub 账号/安装授权；实际可读写仓库及可用动作以当前会话真实暴露的工具和 GitHub 授权为准。
- 它不是仓库中的 npm 依赖、前端模块、GitHub Actions workflow，也不是需要部署到 Cloudflare 的服务。
- 仓库自身的 Worker/MCP endpoint、Workbench 内的 GitHub 客户端或 frontend/index.html 应用内工具调用属于另一个执行面。它们可以服务产品运行时，但不得被误认成 ChatGPT GitHub Connector，也不得用它们替代本契约规定的远程 GitHub 仓库操作入口。
- 不得因为某个连接器没有直接的 workflow_dispatch 动作就断言无法运行 Actions；本仓库已有评论驱动的受控 Relay。

## 2. 当前 Connector 工具接口

以下是本项目操作中已核对的工具名称。每次执行仍须以当前会话实际可用工具及 schema 为准；工具缺失或权限不足时报告实际错误，不得猜测工具名或参数。

| 工具 | 用途 | 关键输入/输出 |
|---|---|---|
| mcp__GitHub__fetch | 读取 GitHub 仓库、目录、文件、分支、提交、PR、Issue、Actions workflow/run、状态等允许的资源 | 输入 url；返回文本内容 |
| mcp__GitHub__fetch_file | 按仓库路径读取文件，可指定 branch/tag/commit ref | repository_full_name、path、可选 ref；返回文件内容和 blob sha |
| mcp__GitHub__search | 搜索仓库文件与代码片段 | query、可选仓库范围 |
| mcp__GitHub__compare_commits | 比较两个 ref/commit，检查 ahead/behind 和文件差异 | repo_full_name、base、head |
| mcp__GitHub__add_comment_to_issue | 在 PR/Issue 对话中创建顶层评论；本项目用于向 PR #77 发出 Relay 调度命令 | repo_full_name、pr_number、comment；返回 comment ID |
| mcp__GitHub__fetch_issue_comments | 读取 PR/Issue 的评论，核对 Relay 调度评论是否真实写入 | repo_full_name、issue_number；跨页返回评论 |
| mcp__GitHub__fetch_commit_workflow_runs | 按提交 SHA 与触发 event 查询关联的 Actions runs | repo_full_name、commit_sha、可选 event |
| mcp__GitHub__fetch_workflow_run_jobs | 读取指定 Actions Run 的 Jobs，取得 job ID 与结论 | repo_full_name、run_id |
| mcp__GitHub__fetch_workflow_job_logs | 读取指定 Actions Job 的日志 | repo_full_name、job_id |

文件更新、分支创建、提交和 PR 创建等写操作只能在用户授权范围内执行；更新既有文件前先读取当前 blob SHA，避免覆盖并行修改。读取权限、评论权限和代码写入权限必须分别验证，不能互相推断。

## 3. 固定调度链：Connector → PR #77 → Relay → Actions

1. **读取目标状态。** 使用 Connector 检查最新 main SHA、目标分支/PR head branch 与完整 head SHA、PR 状态、目标 workflow 文件及当前 Actions 记录。调度前确认目标 ref 确实解析到预期提交。
2. **检查 Relay 规则。** 读取 main 上的 .github/workflows/controlled-workflow-dispatch-relay.yml，核对 workflow 文件名、类别 allowlist、ref 约束、inputs schema、目标 workflow 是否存在且 active。不得凭历史规则猜测当前 allowlist。
3. **创建调度评论。** 使用 mcp__GitHub__add_comment_to_issue，目标固定为 repo_full_name=tianxin1300/openmanus-gateway、pr_number=77，评论格式为：
   > /dispatch {"workflow":"test-project.yml","ref":"目标分支名","inputs":{}}
   workflow/ref/inputs 必须是本次已核实的真实值；不得把示例原样发送。PR #77 已合并并关闭，但其评论线程仍是仓库固定 Relay 入口；不要新建替代 PR。
4. **确认评论写入。** 记录 Connector 返回的 comment ID，并使用 mcp__GitHub__fetch_issue_comments 重新读取 PR #77 评论，核对评论作者、时间和正文。评论写入成功只证明调度请求已提交到 GitHub 评论事件。
5. **确认 Relay。** 查询该 comment 对应的 controlled-workflow-dispatch-relay.yml issue_comment Run；使用 mcp__GitHub__fetch_workflow_run_jobs 取得 Job ID，再用 mcp__GitHub__fetch_workflow_job_logs 读取日志。正常派发应确认请求通过 repository、作者身份、workflow 类别、ref 和 inputs 校验，并确认 GitHub API dispatch 请求被接受（HTTP 204）。如果日志明确出现 SKIP_DUPLICATE_ACTIVE_DISPATCH，表示同一目标 SHA 已有 queued/in_progress 的 test-project Run，Relay 按幂等规则跳过重复派发；此时应定位并验证那条已存在的目标 Run，不得把它误判为 Relay 失败，也不得重复评论。其他 skipped/failure 不能视为成功。
6. **确认目标 workflow。** 查询目标 workflow run，核对 event=workflow_dispatch、目标 workflow、ref/branch 和目标 SHA。若目标 ref 是 branch，需将它解析到实际 head SHA，再与调度前记录的 SHA 对比。只有目标 run 的相关检查实际通过，才可报告测试 PASS。
7. **处理延迟和失败。** 如果评论已写入但暂未看到 Relay run，继续读取评论和 Actions 记录并排查事件延迟/过滤条件；在第一条评论是否已处理查清前禁止重复评论。若 Relay 或目标 Job 失败，读取 Job logs，按最小范围修复后重新验证。

## 4. Relay 的当前安全边界

- Relay workflow：.github/workflows/controlled-workflow-dispatch-relay.yml。
- 仓库硬绑定：tianxin1300/openmanus-gateway。
- 评论入口：仅 PR #77 的 pull-request issue_comment，且作者关联必须为 OWNER、MEMBER 或 COLLABORATOR；评论必须以 /dispatch 开头。
- Relay 会解析 JSON，并拒绝未支持字段、无效 ref、非标量或超长 inputs、非 workflow 文件名、缺失/非 active workflow，以及不符合类别或具体 workflow schema 的请求。
- 测试、E2E、验证和 Preview workflow 按当前 YAML 的窄类别规则放行；Preview 仅限明确的 preview workflow。
- 当前 YAML 对生产 workflow 仅保留 deploy-project.yml 与 deploy-worker.yml 的窄技术例外：必须以 main 为 workflow ref，inputs 必须恰为 ref=main 与符合 agentos-main-... 格式的 request_id。其他 production/release/live workflow 仍被拒绝。
- **技术 allowlist 不等于用户授权。** 任何生产部署、生产配置/资源变更仍须取得本次操作的明确授权，并遵守仓库 owner gate 和生产安全流程。
- DISPATCH_TOKEN 只在 Relay Actions job 运行时从 GitHub Secret 读取；不得写入源码、Markdown、Issue/PR 评论、日志、聊天或提交历史。不得要求用户重复提供已有 Secret 明文。

## 5. 结果判定与审计记录

每次调度至少记录：

- 目标仓库、目标 workflow、目标 ref/branch、调度前完整目标 SHA；
- PR #77 comment ID 与评论正文；
- Relay Run ID、Job 结论、关键日志证据及 dispatch HTTP 204 是否实际出现；
- 目标 workflow Run ID、event、head branch、head SHA、各 Job 结果；若 Relay 去重跳过，记录其复用的既有 Run ID；
- 结果状态：PASS、FAIL、SKIPPED、BLOCKED、QUEUED、IN_PROGRESS、NOT_RUN 或 NOT_REQUIRED。不得将 skipped、旧 SHA 的成功记录或只创建了评论当作本次 PASS。

历史成功 Run 只能作为机制曾经工作过的证据，不能替代本次目标 SHA 的验证。

## 6. 关联权威文档

- GPT 对话统一入口：GPT-START-HERE.md。
- 跨对话协作记忆：PROJECT-MEMORY.md。
- 分支/PR/测试/交接执行链：DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md。
- Cron Issue Agent：.github/CRON-ISSUE-AGENT.md。
- Actions 测试分层：GITHUB-ACTIONS-LAYERED-TEST-STRATEGY.md。
- Cloudflare Actions 凭据与权限范围：CLOUDFLARE-ACTIONS-AUTHORIZATION.md。

本文件是 Connector 身份、工具接口和 Relay 调度流程的单一操作说明。其他文档应链接到这里，不应复制出另一套工具名、endpoint 或调度规则。


## 8. Manual merged-branch cleanup (PR #1425 + PR #1431)

The repository now exposes the existing merged-branch cleanup workflow through the established Connector → PR #77 → Relay → Actions path. This is an on-demand, manual operation; no scheduled unattended deletion is enabled.

- **PR #1425** added `.github/workflows/cleanup-merged-branches.yml`; merged to main as `16d5fb933fc13f7a42e36313e0a25492c9d88db4`.
- **PR #1431** added the narrow Relay exception and contract tests; merged to main as `d481ef06ad332405806f63645193ab60b01a5380`.
- The Relay exception admits only the exact workflow filename `cleanup-merged-branches.yml`, requires target ref `main`, permits only `mode`, `min_age_days`, and optional `confirm`; mode is `preview|delete`, age is 30–3650 days, delete requires exact `confirm=DELETE`, and preview must not carry the delete confirmation.
- The cleanup workflow itself protects the default/main branch, protected branches, release/hotfix and environment branches, branches used by open PRs, and any branch whose current tip SHA no longer exactly matches the merged PR head SHA. It rechecks eligibility immediately before deletion.
- **Required operating sequence:** always dispatch `mode=preview` first; inspect every candidate's branch, merged PR, merge age, and tip SHA; ask for explicit user confirmation of the displayed candidate set; only then dispatch `mode=delete` with `confirm=DELETE`. A previous authorization to run preview does not authorize later deletion. Never call a direct delete-ref action to bypass this workflow.
- **Verified first preview:** Connector comment ID `7695481342` on PR #77; Relay run `49265034526` succeeded and logged dispatch HTTP 204; cleanup preview run `49265052418` succeeded on main SHA `d481ef06ad332405806f63645193ab60b01a5380`. It scanned 276 branches and 141 closed PRs merged against main; 0 branches met all deletion conditions; 0 branches were deleted. The log explicitly confirmed preview-only/no refs changed.
- **No scheduled cleanup is enabled.** The assistant may run a preview on request through the Connector. Deletion remains a separate, explicitly confirmed action.

Do not describe the first preview as a cleanup deletion or claim any branch was removed. The workflow implementation and Relay allowlist are separate layers; both PRs are required for the end-to-end path.


---

## Mandatory branch and deliverable reconciliation gate (2026-12-14)

Before creating any branch, repair, refactor, replacement PR, or duplicate test work, reconcile the current main implementation with **all** remote branches, all open and closed PRs, commit ancestry, actual file/call-path/test differences, and exact-SHA Actions evidence. A documented gap is not proof of missing code: `IMPLEMENTED_NOT_INTEGRATED` requires preserving the existing implementation and adding only the missing integration/verification; `VERIFIED_REUSABLE` must be reused; `GAP_NOT_VERIFIED` must be investigated before development. Recover unique branch/PR value before retiring duplicates. Do not repeat passing tests without a concrete code/test/environment/acceptance change. Maintain one canonical implementation/evidence record and disclose incomplete pagination or permissions. Follow [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) as the mandatory repository-wide gate; this section does not replace this document's subject-specific authority.


## Current mandatory repository-wide anti-duplication gate

This document is governed by the [repository-wide Branch, PR, and Deliverable Reconciliation Policy](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md). Before any new implementation, repair, refactor, test expansion, integration, or cleanup, reconcile the current main SHA, every remote branch, every open and closed PR, commit ancestry, actual code/test/documentation diffs, and exact-SHA Actions evidence. **Do not repeat or recreate existing work:** reuse the canonical implementation and tests; continue an existing suitable branch/PR; create a new branch, PR, implementation, or test suite only when a concrete, documented gap and the lack of a suitable existing owner are proven. Recover unique value before retiring anything. Reuse unchanged valid evidence and do not rerun identical tests without a recorded reason. Stop once the required behavior is evidenced; do not loop through repeated audits or reimplementation without a material repository/state change. Historical snapshots in this file are not proof of current state.
