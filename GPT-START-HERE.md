# GPT 项目接手入口（所有对话必读）

> 本文件是聚合体仓库的统一入口。任何 GPT / ChatGPT 新对话、分支执行 Agent 或自动化协作者，在对 `tianxin1300/openmanus-gateway` 开始分析、编码、测试、审计或调度前，必须先读取本文件，再按下列顺序读取权威资料。不要要求用户重复提供仓库中已经记录的连接器、权限、工作流、令牌 Secret 名称或历史决策。

## 1. 权威读取顺序

1. `GPT-START-HERE.md`（本文件）：入口、优先级和必读清单。
2. `PROJECT-MEMORY.md`：长期协作规则、Connector → Relay → Actions 操作链、跨对话认知与历史决策。
3. `DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md`：当前开发边界、测试分层、安装冻结 / Build 禁用 / Preview 独立规则。
4. `ACCEPTANCE.md`：验收记录、精确 SHA、Run / Job 证据和未核销项。
5. 本任务对应的专题文档，例如 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md`、`AGENTOS-COGNITIVE-ARCHITECTURE.md`、`CORE-CAPABILITY-ARCHITECTURE.md`。
6. 涉及 Cloudflare Actions 凭据时，必须读取 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md`。

如历史交接、旧摘要与当前 main / PR / 新鲜 Actions 证据冲突，以当前仓库代码和最新可验证证据为准；权威文档负责记录规则，不可替代真实运行证据。

## 2. GitHub Connector 与 Actions 调度

- **唯一的 ChatGPT 远程 GitHub 操作入口：** 当前会话中真实可用的 GitHub Connector 工具组 **mcp__GitHub__...**。读取仓库、文件、分支、提交、PR、Issue 和 Actions，以及在授权范围内执行 GitHub 写操作，均优先使用该连接器。
- **不要混淆两个执行面：** ChatGPT GitHub Connector 是平台连接器；仓库内的 Worker/MCP 客户端、Cloudflare Worker endpoint 或 frontend/index.html 中的应用内工具调用是项目自身运行时能力，不是 GitHub Connector 的替代入口。远程 GitHub 仓库操作不得绕到自建 Worker endpoint。
- **权威操作契约：** [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md)。新对话与执行 Agent 必须按该文件核对当前会话工具、参数、Relay 白名单和逐层验收方式。
- **核心工具：** mcp__GitHub__fetch（仓库/PR/分支/提交/Actions 读取）、mcp__GitHub__fetch_file（指定文件及 blob SHA）、mcp__GitHub__compare_commits（分支/提交差异）、mcp__GitHub__add_comment_to_issue（PR 顶层评论）、mcp__GitHub__fetch_issue_comments（回读 PR 评论）、mcp__GitHub__fetch_commit_workflow_runs（按 SHA/event 查询运行）、mcp__GitHub__fetch_workflow_run_jobs（查询 Run Jobs）、mcp__GitHub__fetch_workflow_job_logs（读取 Job 日志）。调用前仍须确认这些工具在当前会话真实可用及其参数 schema，不得只凭文档假定。
- **受控调度链：** GitHub Connector 的 mcp__GitHub__add_comment_to_issue → 专用中继 PR **#77** 的顶层 /dispatch 评论 → .github/workflows/controlled-workflow-dispatch-relay.yml 校验 → GitHub Actions 目标 workflow。PR #77 已合并并关闭，仍是固定的 Relay 评论入口；不要新建替代入口，也不要要求用户代发评论。
- **调度前后核验：** 先记录目标分支和完整 head SHA，确认 workflow 存在、active 且符合当前 Relay 规则；评论创建后记录 comment ID 并回读确认；再检查 Relay 的 issue_comment Run 和 Job 日志（包括校验成功及 GitHub API HTTP 204），最后确认目标 Run 的 event、ref 和 SHA 与预期一致。评论创建成功不等于 Relay 成功，Relay 成功也不等于目标 workflow 通过。
- **重复触发保护：** 第一条评论是否已被 Relay 处理尚未查清前，不得重复发评论；遇到 skipped、queued、in_progress、failure 或缺失 Run，按真实状态记录并继续查证，不得把它们改写为 PASS。
- **Relay 授权边界：** Relay 只接受仓库 tianxin1300/openmanus-gateway 的约定入口及 OWNER/MEMBER/COLLABORATOR 评论作者，并按 workflow 文件中的类别、ref 和 inputs 校验。当前 Relay 对生产 workflow 仅保留 deploy-project.yml、deploy-worker.yml 的窄例外（必须使用 main 和规定的 ref/request_id 输入）；这只是技术 allowlist，不构成用户对某次生产部署的授权。生产部署、生产配置或资源变更仍须单独取得明确授权。
- **Secret 边界：** DISPATCH_TOKEN 仅由 Relay 在 GitHub Actions 运行时读取；不得读取、请求、评论、提交或输出 Secret 明文。不要把 Secret API 不可读误判为 Secret 未配置。
- 若当前会话缺少某项 Connector 能力，先检查实际工具和返回错误，再明确具体阻塞；不得把自建 Worker endpoint 当作替代，也不得凭记忆宣称 GitHub Connector 或 PR #77 Relay 不存在。

## 3. Cloudflare 凭据与授权

- Cloudflare Actions 授权事实、Secret 名称、使用工作流、作用边界和安全要求，统一见 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md`。
- Token 明文只能保存在 GitHub Actions Secrets；不得写入源码、Markdown、Issue、PR 评论、日志、模型上下文或提交历史。
- 不得要求用户再次提供已经登记的 Secret 名称或重复说明 Cloudflare 已授权事实。若真实运行显示缺少 Secret / 权限，再依据具体日志说明缺失项。
- GPT 对话和 GitHub Connector 不应尝试读取或输出 Secret 明文；GitHub Secrets API 的不可读性不等于 Secret 未配置。

## 4. 当前执行硬边界

- 先核对当前 main、目标 PR 的 base/head、完整 SHA、历史验收记录和最新 Actions 证据；不要沿用过期摘要。
- 安装冻结只禁止安装和新增依赖，不是全项目只读；Build 当前独立禁用，不得执行 `npm run build` 或触发会运行 Build 的流程。
- L1 / L2 / 静态检查可推进，不得被 L3 / L4 环境阻塞；各层状态必须区分 PASS、FAIL、SKIPPED、BLOCKED、NOT RUN、NOT_REQUIRED。
- 隔离 Preview 与生产部署分开；生产部署需要单独明确授权。
- 仅在确实需要用户决策、授权或遇到无法绕过的真实阻塞时暂停。不要重复查询同一个旧 Run，不要空转。
- 工作方式：优先复用现有分支、PR、提交和测试成果；只有证明没有可复用工作项时才创建新分支/PR。完成最新 main、全部相关分支/PR、差异和精确 SHA 验证后，及时回收并整合已验证的独有成果，不得因历史 Draft/冻结标签将其搁置，也不得重复堆积同类 PR。
- 合并与部署：mainline 整合按当前用户指令、PR 检查和仓库门禁推进；生产部署、生产配置/资源变更分别遵守各自明确授权与安全门禁。不得把某个历史任务的“暂不合并/暂不部署”扩大成全项目长期禁令，也不得把 Preview 当成生产部署。
- 文件范围：不改与当前任务无关的文件或工作流。`worker.js` 可在既定路线和真实缺口范围内做最小必要修改并补齐测试；不得无依据整文件覆盖或重写 AgentOS 核心/精密状态机。任何仍有效的具体冻结项必须核实其当前范围和证据。
- 已有实现和验收通过的事项先查证、去重；测试通过后按授权及时合并并更新权威记录，不围绕已完成事项重复打转。

## 5. 文档维护规则

本文件是所有 GPT 对话的仓库入口。改变长期执行规则、权限边界、连接器调度方式或权威文件优先级时，必须同步更新本文件及对应专题文档，并记录变更 SHA / PR。不得只在聊天里约定而不落仓库。


### Merged-branch cleanup

- The manual-only cleanup workflow is `.github/workflows/cleanup-merged-branches.yml` (PR #1425); its narrowly scoped Connector/Relay dispatch exception is in `.github/workflows/controlled-workflow-dispatch-relay.yml` (PR #1431). See [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md), section 8, for the exact guardrails and verified run evidence.
- Always run preview first and review the exact candidate list. Actual deletion requires a separate explicit confirmation and `confirm=DELETE`; never bypass the workflow with direct ref deletion. No unattended schedule is enabled.
- First preview evidence: Relay Run `49265034526` (HTTP 204); cleanup preview Run `49265052418`; 276 branches scanned, 0 eligible, 0 deleted. This was a preview, not a deletion.


---

## Mandatory branch and deliverable reconciliation gate (2026-12-14)

Before creating any branch, repair, refactor, replacement PR, or duplicate test work, reconcile the current main implementation with **all** remote branches, all open and closed PRs, commit ancestry, actual file/call-path/test differences, and exact-SHA Actions evidence. A documented gap is not proof of missing code: `IMPLEMENTED_NOT_INTEGRATED` requires preserving the existing implementation and adding only the missing integration/verification; `VERIFIED_REUSABLE` must be reused; `GAP_NOT_VERIFIED` must be investigated before development. Recover unique branch/PR value before retiring duplicates. Do not repeat passing tests without a concrete code/test/environment/acceptance change. Maintain one canonical implementation/evidence record and disclose incomplete pagination or permissions. Follow [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) as the mandatory repository-wide gate; this section does not replace this document's subject-specific authority.


## Current mandatory repository-wide anti-duplication gate

This document is governed by the [repository-wide Branch, PR, and Deliverable Reconciliation Policy](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md). Before any new implementation, repair, refactor, test expansion, integration, or cleanup, reconcile the current main SHA, every remote branch, every open and closed PR, commit ancestry, actual code/test/documentation diffs, and exact-SHA Actions evidence. **Do not repeat or recreate existing work:** reuse the canonical implementation and tests; continue an existing suitable branch/PR; create a new branch, PR, implementation, or test suite only when a concrete, documented gap and the lack of a suitable existing owner are proven. Recover unique value before retiring anything. Reuse unchanged valid evidence and do not rerun identical tests without a recorded reason. Stop once the required behavior is evidenced; do not loop through repeated audits or reimplementation without a material repository/state change. Historical snapshots in this file are not proof of current state.
