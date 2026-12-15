# GPT 项目接手补充

> 仓库唯一强制工程入口是 [AGENTS.md](./AGENTS.md)。GPT 会话先按其分阶段顺序读取与任务相关的政策、状态、验收和模块资料；本页只补充 GPT 连接器与工具操作信息，不另设一套启动顺序。不要要求用户重复提供仓库中已记录的连接器、权限、工作流、令牌 Secret 名称或历史决策。

## 1. 阅读与证据

按 [AGENTS.md](./AGENTS.md) 和 [分支、PR 与交付成果核销政策](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) 读取当前任务所需资料。交接和验收文档按相关范围查阅，不要求先通读所有专题与历史记录。涉及 Cloudflare Actions 凭据时，再读 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md`。

历史交接与当前 main、PR 或 Actions 证据冲突时，以最新可验证代码和精确 SHA 证据为准。文档记录规则和历史，不替代真实运行证据。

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

- 全项目执行门槛、权限和安全边界以 [AGENTS.md](./AGENTS.md) 与核销政策为准；本页不重复维护这些规则。
- 当前仓库的 Build 开关与安装条件，以最新的 `AGENTS.md`、handoff 和 workflow 为准；不得从历史交接推断当前门禁。
- GitHub Connector → Relay → Actions 的专项核验按第 2 节和 [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md) 执行。Preview 与生产部署分开；生产部署、配置或资源变更仍须相应授权。

## 5. 文档维护规则

本文件是所有 GPT 对话的仓库入口。改变长期执行规则、权限边界、连接器调度方式或权威文件优先级时，必须同步更新本文件及对应专题文档，并记录变更 SHA / PR。不得只在聊天里约定而不落仓库。


### Merged-branch cleanup

- The manual-only cleanup workflow is `.github/workflows/cleanup-merged-branches.yml` (PR #1425); its narrowly scoped Connector/Relay dispatch exception is in `.github/workflows/controlled-workflow-dispatch-relay.yml` (PR #1431). See [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md), section 8, for the exact guardrails and verified run evidence.
- Always run preview first and review the exact candidate list. Actual deletion requires a separate explicit confirmation and `confirm=DELETE`; never bypass the workflow with direct ref deletion. No unattended schedule is enabled.
- First preview evidence: Relay Run `49265034526` (HTTP 204); cleanup preview Run `49265052418`; 276 branches scanned, 0 eligible, 0 deleted. This was a preview, not a deletion.
---
