# 🚨 永久协作规则：GitHub Connector 与受控 Workflow Relay（必须遵守）

## 名称、位置与职责边界（不要混淆）

### 1. GitHub Connector 是什么、在哪里
- **GitHub Connector** 指 ChatGPT 中连接用户 GitHub 账号/仓库的连接器（也可在 ChatGPT 产品界面中归类为 GitHub App/Connector）。它属于 ChatGPT 的连接能力，不是本仓库的 npm 依赖、源码目录、GitHub Actions workflow，也不是用户需要部署到 Cloudflare 的服务。
- **入口位置：** 在 ChatGPT 的设置中进入 **Apps / Connectors（应用/连接器）**，查找 GitHub 并完成账号授权；具体菜单名称可能随 ChatGPT 客户端版本调整。连接后，当前对话可通过 GitHub Connector 提供的工具读取和操作该授权账号有权访问的仓库。
- **权限范围：** 以用户在 GitHub 授权/安装时授予的权限及仓库访问范围为准。连接器可用操作由当前会话实际提供的工具决定；不能假定拥有未授予的权限，也不能把“能读取”推断成“能写入”或“能触发任意 workflow”。
- **在本项目中的用途：** 读取仓库文件、分支、提交、PR、Issue、评论和 Actions 运行信息；在权限允许且用户授权的范围内，创建/更新分支文件、提交、PR 元数据和评论等。实际操作前应检查目标分支、文件 SHA、PR head SHA 和授权边界。

### 2. 仓库里的受控 Relay 是什么
- 仓库路径：`.github/workflows/controlled-workflow-dispatch-relay.yml`。
- 它是项目自身的 GitHub Actions 工作流，不是 GitHub Connector。它监听 PR 的 `issue_comment` 事件，识别并校验约定格式的 `/dispatch` 评论、目标 workflow 白名单、目标分支及参数，再使用仓库 Secret `DISPATCH_TOKEN` 请求 GitHub API 发起真正的 `workflow_dispatch`。
- PR #77 是本项目已验证的调度入口 PR。助手通过 GitHub Connector 在 PR #77 创建顶层评论，Relay 收到事件后才执行调度。Relay 不会因为助手在聊天里写出一段命令就自动运行。

### 3. GitHub Actions 是什么
- GitHub Actions 是 GitHub 托管的自动化执行环境；真正的测试、构建、预览和验证任务在这里运行。
- Connector 创建评论只是发出触发事件；Relay 成功校验并调用 API（预期 HTTP 204）后，目标 workflow 才会启动。评论成功 ≠ Relay 成功 ≠ 目标 workflow 成功，必须逐层核实。

## 🚨 永久操作规则：必须由助手执行 Connector → Relay → Actions
> **不要再要求用户手动发布调度评论，也不要因为 Connector 没有原生 `workflow_dispatch` 动作就判断无法调度。历史已验证：助手可以通过 GitHub Connector 创建 PR 评论，触发仓库内的受控中继工作流。**

**标准执行链：**
1. 先读取目标 PR 的最新 head branch 与完整 head SHA，并确认目标 workflow 在白名单中。
2. 使用 GitHub Connector 的 `mcp__GitHub__add_comment_to_issue`，向专用中继 PR **#77** 创建顶层评论，格式为：
   `/dispatch {"workflow":"test-project.yml","ref":"目标分支名","inputs":{}}`
   workflow、ref 和 inputs 必须替换为本次真实目标；不得猜测。
3. 记录 Connector 返回的 comment ID，并重新读取 PR #77 评论，确认评论确实创建且内容准确。
4. 查询 Actions，确认该评论触发 `controlled-workflow-dispatch-relay.yml` 的 `issue_comment` Run；检查 relay 日志中的校验结果及 GitHub API `workflow_dispatch` 成功响应（HTTP 204）。
5. 再确认目标 workflow Run 已启动，并核对其 `event=workflow_dispatch`、目标分支和 `head_sha` 与第 1 步记录的最新 SHA 完全一致。只报告实际查证到的状态。
6. 若评论已创建但 relay 尚未出现，继续查询和排查事件延迟/过滤条件；**在查清第一条评论是否被处理前，不得重复发评论**，防止重复消耗 Actions。
7. 若 relay 或目标 Run 失败，读取 Jobs/Logs，定位原因，在隔离分支最小修复，再按同一链路重新调度。

**硬性边界：** 不要求用户代发评论；不把“评论创建成功”说成“workflow 已启动”；不把旧 SHA 的成功 Run 当作新 head 的验证；不把 skipped 当作 passed；工作分支成果应主动回收并按验证结果整合；涉及合并 main、生产部署或生产配置变更时，分别取得明确授权。若 Connector 动作或 relay 确实不可用，先给出具体错误证据，再说明阻塞点，不得凭记忆否认已验证能力。

**已验证的历史依据：** PR #77 的 Connector 评论曾成功触发 relay Run `46782823422`（成功，HTTP 204），随后触发 `verify-project` Run `46782835180`（成功，709/709 测试及构建通过）。这条机制是项目既定操作路径，换对话也必须继续遵守。

---

# Cron Issue Agent
## Cloudflare Actions 权限：**已授权**

> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。Cloudflare Secret 的具体工作流、用途和作用范围见仓库根目录 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](../CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。本 Cron Issue Agent 自身仍按本文件定义的 GitHub Actions / Issue 权限运行，不因该 Cloudflare 授权而自动获得 Cloudflare 写操作权限。


This workflow is an external-cron-triggered queue worker for GitHub Issues.

## Queue
- Add `bot:ready` to an open issue to enqueue it.
- One issue is claimed per workflow run; the queue query uses `per_page=100`.
- The worker changes labels to `bot:running`, then `bot:done` or `bot:failed`.
- It posts the result as an issue comment and uploads a 30-day execution log artifact.
- A workflow concurrency group prevents overlapping runs in this repository.

## Required GitHub Actions secrets
Configure these repository secrets before enabling the external cron:

- `OPENMANUS_API_URL`: origin of the same Worker environment where the automation token was generated (for the current preview, `https://openmanus-gateway-pr60-preview.tianxinyuan881.workers.dev`; use the production Worker origin only after the production token endpoint is deployed).
- `OPENMANUS_USER_TOKEN`: an account token accepted by the existing OpenManus login/authentication layer. Do not put this token in the issue body, workflow YAML, or Cron-job URL.

The workflow calls `POST /v1/chat/completions` with `provider: "OpenRouter"` and `model: "claude-sonnet-4-5"` to enter the existing read-only code-assist route. It passes a capped 7-minute model-pool budget and relies on the existing `codeLLM()` model/provider rotation; no second model list or provider key is maintained in the agent. It deliberately omits `code_mode: true`: that flag forces the project-edit pipeline, which can create a pending change preview and is not appropriate for this analysis-only agent. The selected Worker environment must have at least one provider key configured for the code-assist backend (`OPENROUTER_KEYS`, `GROQ_KEYS`/`GROQ_API_KEY`, or `NVIDIA_KEYS`). Provider keys stay on the Worker and are not sent from the GitHub workflow. Each model request has a hard 60-second timeout; after all configured candidates are exhausted or the request times out, the Issue is returned to `bot:ready` and the run log records `全部限流超时，下一轮再试` without posting a failure comment.

## External Cron-job setup
Create a job in your Cron-job service:
- Schedule: every 30 minutes. This schedule is configured in the external Cron-job service, not by this repository workflow; update that external job to `*/30 * * * *`.
- Method: POST.
- URL: `https://api.github.com/repos/tianxin1300/openmanus-gateway/actions/workflows/cron-issue-agent.yml/dispatches`
- Headers:
  - `Accept: application/vnd.github+json`
  - `Authorization: Bearer <GitHub token with Actions: write>`
  - `X-GitHub-Api-Version: 2022-11-28`
  - `Content-Type: application/json`
- JSON body: `{"ref":"main"}`

Store the GitHub token in the Cron-job service's secret/credential store, not in a public URL. The GitHub token used by Cron-job only needs permission to dispatch this workflow; the workflow's own `GITHUB_TOKEN` handles issue labels and comments.

The processing Actions job has a hard 10-minute timeout. The isolated PR #60 preview Worker was rebuilt from the matching 60-second `codeLLM()` implementation (preview deployment commit `449f913073cdc94260e98470745337b1e9dee578`). For provider validation, an authenticated HTTP 200 or an Actions green check alone is not sufficient: the preview response must contain the explicit `CRON_AGENT_PREVIEW_OK` model-generated marker; a model-pool-exhausted response is not a successful model-call test.

## Safety boundary
This first version is deliberately analysis-only. Its capabilities are limited to reading issues, calling the existing code-mode backend, commenting results, and saving logs. Code pushes, PR creation/merging, and production releases remain outside this agent's capability. The existing code-mode backend may require a valid logged-in user token. Enable the Cron-job only after both Actions secrets are configured and a manual dispatch has succeeded.


## 仓库统一工作规则（当前有效）

所有功能项固定按以下顺序执行，禁止重复造轮子、重复验收或长期停留在已通过事项：
1. 检查历史验收记录：先查 `ACCEPTANCE.md`、交接文档、历史 PR/Actions 结果，提取已有实现、测试证据、失败原因和未完成边界。
2. 检查 main 实现：确认主支已有代码、入口、测试和文档，避免重复实现。
3. 检查所有相关 PR/分支：比较文件差异与提交关系，识别可复用实现、重复实现、冲突和仍有效的任务级限制；不重复整合同一改动。
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 测试通过后及时整合：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验收通过的独有成果应及时纳入指定工作主线，不因历史 Draft/冻结标签而搁置；合并 main 按当轮用户指令与仓库门禁执行，生产部署另行授权。
6. 更新交接文档：合并后核对 main 的合并提交和状态，将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。Draft/冻结状态不排除 PR 内容参与查重和成果回收，也不自动改变 PR 状态；应按最新 base/head 逐项核对，已覆盖内容去重，独有且验证通过的成果及时整合。

---

## Historical snapshot (2026-12-03; superseded by GLOBAL-PRODUCT-ARCHITECTURE.md and P0–P7)

聚合体长期定位调整为 **Agent 世界的 Git + GitHub Protocol Layer**：让不同开发者、模型和 Runtime 的 Agent 能被描述、发现、授权、调用、协作与验证。执行原则是 **短期做标准、中期做协作、长期形成开放 Agent Network**，而不是先建 Agent 商店。

Historical five-stage reference (2026-12-03; superseded): the following sequence is retained only as a dated technical discussion. It is not an active product strategy, priority sequence or acceptance plan. The only current priority sequence is P0–P7 in [AI-TEAM-ROADMAP.md](../AI-TEAM-ROADMAP.md); product decisions are owned by [GLOBAL-PRODUCT-ARCHITECTURE.md](../GLOBAL-PRODUCT-ARCHITECTURE.md):
1. Agent Manifest 与 Capability Schema：统一身份、版本、能力、权限、输入输出和 Runtime 描述。
2. Agent Registry：先做注册、版本与能力发现，不做 Marketplace。
3. Agent-to-Agent：打通跨实现身份识别、授权、任务调用、生命周期、交接和结构化结果。
4. Agent Scheduler：在真实 A2A 交接成立后再做依赖规划、资源分配、并发与恢复。
5. Agent Network 生态：最后再评估发布市场、信誉、跨组织和商业化。

**ACP（Agent Collaboration Protocol）暂定为聚合体协作协议工作名称，不视为已发布标准。** 先调研并兼容现有协议与数据模型，再决定哪些跨 Agent 身份、能力、授权、任务生命周期和信任治理缺口值得由 ACP 定义；不得仅定义消息 JSON 就宣称互操作完成。

验收必须包含至少两个独立实现、不同模型或不同 Runtime 的 Agent，通过公开协议完成授权后的真实任务交接。聚合体内部两个自有 Agent 互调只能算内部集成测试。Marketplace、10,000 注册 Agent 和高并发规模化均为长期目标，不是当前阶段的功能承诺。

本文件描述的是聚合体内部的 Issue 驱动自动化执行器。它属于未来 Agent Runtime / Scheduler 的一种受控执行客户端，不等同于公开 Agent Registry、ACP 或 Marketplace；不得因新路线复制模型清单、绕开现有 codeLLM() 路由，或提前开放第三方调用。


---

## Historical snapshot (2026-12-03; superseded by GLOBAL-PRODUCT-ARCHITECTURE.md 2026-12-06): prior AI Team / Agent Infrastructure terminology

> The following dated text records an earlier framing only. Current product terminology is: Total Agent is the single product master gate; AgentOS is one Agent's cognitive kernel; the eight modules are technical capabilities; P0–P7 are build priorities. Do not use this historical snapshot to redefine current product layers or roadmap.

## Historical snapshot (2026-12-03; superseded by GLOBAL-PRODUCT-ARCHITECTURE.md and the P0–P7 roadmap)

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 Total Agent orchestration：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

Historical statement from 2026-12-03: the former AI Team / Agent Infrastructure product hierarchy is superseded. Current product layers and terminology are owned by GLOBAL-PRODUCT-ARCHITECTURE.md; this text is retained only as a dated decision record.

当前路线：P0 收尾现有 AgentOS/Workbench 与既有承诺；P1 盘点现有连接器并验证官方 OAuth/API Key/本地 CLI 或 Runtime 接入；P2 做至少两个不同模型或 Agent/Runtime 的真实协作闭环；P3 补团队记忆、权限、审计、取消、恢复、成本和人工审批；P4 抽象 Manifest/Capability/互操作协议；P5 再评估 Registry、开放网络和 Marketplace。

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

Cron Issue Agent 是内部自动化执行客户端/团队成员候选，不等于面向用户的 AI Team 产品，也不应另造模型清单或绕开现有 codeLLM() 路由。

当前产品决策与三层产品结构以 [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md) 为准；唯一建设优先级以 [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md) 的 P0–P7 为准。旧 Agent Infrastructure 五阶段与 AI Team 主线表述仅为历史记录，不构成当前路线。规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

统一目标架构见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)。八大模块是平台内部技术能力；Total Agent 是唯一根 Agent 与产品主闸；AgentOS 是单个 Agent 的认知内核；P0–P7 是唯一建设优先级，分别由 [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md) 定义。产品层次与决策以 GLOBAL-PRODUCT-ARCHITECTURE.md 为准。该路线属于规划，不改变本文件记录的历史事实、验收分母或既有硬约束；安全治理从 P0 起横切所有模块。先查 main/PR/分支现有实现和验收证据，再补真实缺口，不重复开发。



## 2026-12-05 统一开发执行基线（高于本文旧快照）

本节同步到仓库全部 Markdown 文档，作为跨对话、跨工作流的统一执行认知。若本文旧段落、历史交接或旧阻塞快照与本节冲突，以本节和仓库当前独立开关为准；历史记录保留其发生时事实，不得继续作为当前阻塞依据。

### A. 产品开发主线持续推进
- 基础设施配额、安装环境、浏览器环境、测试环境、远程服务可用性，均不得作为产品开发总开关。
- 能独立完成的代码实现、架构整改、静态分析、代码审查、本地逻辑、无需外部环境的验证必须继续推进；某个环境受阻只限制依赖该环境的验收项。
- KV/DO 的真实 Cloudflare 资源启用和远程验收按既定阶段统一安排到整体架构接近闭环时；开发期通过本地持久化、模拟 Runtime、可替换 Adapter 实现并验证真实锁、幂等、权限、Checkpoint、恢复和审计语义，不得因此跳过核心语义。

### B. 测试按层推进，阻塞不得向上游传播
- 当前可执行的 L1 单元测试、L2 模块集成测试和静态检查优先执行；不依赖外部环境的验证不能因 L3/L4 缺少浏览器、配额或远程服务而停止。
- L3 E2E、L4 设备矩阵/隔离 Preview 按实际依赖和里程碑执行；缺少环境时只将对应层级标记为 BLOCKED/NOT RUN，并记录缺少的具体条件、证据和补验时机，不得将其记为 PASS，也不得反向阻断其他开发。
- 每层分别记录完整 commit SHA、测试范围、清单、Run/Job 和状态。Run 创建但 Jobs 为空不是测试失败或通过；先查 YAML 解析、触发条件、workflow 启用状态和 job 创建情况。

### C. 安装冻结、Build 禁用、Actions、Preview 四者独立
- 安装冻结只禁止安装命令、新增依赖/lockfile、安装浏览器/系统组件，以及会隐式执行这些安装的步骤；不禁止正常编码、提交、推送、PR、静态检查或无需安装的测试。
- Build 是独立开关。当前项目明确禁用 Build：不得运行 npm run build，不得擅自恢复 Build 或触发会执行 Build 的流程。不能从安装冻结推导 Build 允许，也不能从 Build 禁用推导所有 Actions 禁止。
- GitHub Actions 按影响范围执行必要验证；避免的是同一完整 SHA、同一测试范围的重复提交和重复 Run，不是取消必要验证。实质改动正常集中提交；失败先读完整 Job/Step 日志，定位根因后集中修复，再做必要复验；有效证据可追溯且条件未变时复用。
- 隔离 Pages/Worker Preview 是正常开发验收，不等于生产部署。已有 Runner、Wrangler、Playwright、浏览器缓存和凭据时，应正常部署/验证隔离 Preview；只有实际缺少必要工具、凭据或服务时才记录对应环境阻塞。生产部署仍需独立授权。

### D. 资源与交付规则
- 真实 KV/DO 资源验收统一延后不代表推迟其适配层、接口契约、错误语义、并发锁、幂等、恢复、审批、停止条件和审计事件的开发与本地验证。
- 固定节奏：检查历史验收记录和当前 main/PR → 核对真实未完成项 → 持续推进可独立完成的实现 → 集中针对性验证 → 失败读取完整日志并准确归因 → 达标后及时合并 → 更新权威记录和 GPT 对话交接。
- 环境阻塞、依赖冻结、外部服务不可用、workflow 解析失败、代码测试失败必须分开记录。不得将 BLOCKED/SKIPPED/NOT RUN 伪装成 PASS，也不得将某个层级的阻塞扩大成全项目停工。

**对 GPT 对话的交接要求：** 新对话开始项目工作时，先读取 PROJECT-MEMORY.md 与 DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md，再核对当前 main、相关 PR、最近完整 SHA 和真实 Actions 证据；不得只依赖旧对话摘要或历史快照。执行中持续维护这两份权威文件及本文件所属专题文档中的状态。


## 2026-12-14 — merged-branch cleanup Relay exception

The only dedicated maintenance exception added for branch cleanup is the exact workflow `cleanup-merged-branches.yml`, implemented by PR #1425 and admitted by PR #1431. It is not a general relaxation of the Relay allowlist.

- Target ref must be `main`.
- Inputs are limited to `mode`, `min_age_days`, and optional `confirm`.
- `mode` must be `preview` or `delete`; `min_age_days` must be an integer from 30 through 3650.
- Delete requires exact `confirm=DELETE`; preview must not include the delete confirmation.
- Always preview first and review the exact candidates. Deletion requires separate explicit user confirmation. Do not call direct delete-ref to bypass this workflow.
- First preview: Relay Run `49265034526` succeeded with HTTP 204; cleanup Run `49265052418` scanned 276 branches / 141 closed PRs and found 0 eligible candidates; 0 refs were deleted.
- No scheduled cleanup is enabled.

See [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](../GITHUB-CONNECTOR-OPERATING-CONTRACT.md), section 8, for the canonical Connector-to-Relay operating sequence.


---

## Current repository-wide branch reconciliation rule (2026-12-14)

This dated record remains historical evidence for its original scope/date; it must not be treated as proof of today's repository state. For any new work, first reconcile current main against all remote branches, all open/closed PRs, commit ancestry, actual implementation/test diffs, and exact-SHA Actions evidence. Do not equate documented gaps with missing implementations. Reuse `VERIFIED_REUSABLE`; for `IMPLEMENTED_NOT_INTEGRATED`, preserve the existing code and implement only the missing adapter/integration/verification; investigate `GAP_NOT_VERIFIED` before coding. Recover unique value before retiring duplicate branches, avoid repeat tests without a concrete reason, and keep one canonical implementation/evidence ledger. Follow [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md); disclose any incomplete scan. This policy does not rewrite the historical facts recorded above.


## Current mandatory repository-wide anti-duplication gate

This document is governed by the [repository-wide Branch, PR, and Deliverable Reconciliation Policy](../BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md). Before any new implementation, repair, refactor, test expansion, integration, or cleanup, reconcile the current main SHA, every remote branch, every open and closed PR, commit ancestry, actual code/test/documentation diffs, and exact-SHA Actions evidence. **Do not repeat or recreate existing work:** reuse the canonical implementation and tests; continue an existing suitable branch/PR; create a new branch, PR, implementation, or test suite only when a concrete, documented gap and the lack of a suitable existing owner are proven. Recover unique value before retiring anything. Reuse unchanged valid evidence and do not rerun identical tests without a recorded reason. Stop once the required behavior is evidenced; do not loop through repeated audits or reimplementation without a material repository/state change. Historical snapshots in this file are not proof of current state.
