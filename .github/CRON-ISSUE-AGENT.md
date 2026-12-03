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

**硬性边界：** 不要求用户代发评论；不把“评论创建成功”说成“workflow 已启动”；不把旧 SHA 的成功 Run 当作新 head 的验证；不把 skipped 当作 passed；未获明确授权不合并、不改 main、不部署生产。若 Connector 动作或 relay 确实不可用，先给出具体错误证据，再说明阻塞点，不得凭记忆否认已验证能力。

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
This first version is deliberately analysis-only. It can read an issue, call the existing code-mode backend, comment the result, and save logs. It does not push code, create/merge PRs, or deploy. The existing code-mode backend may require a valid logged-in user token. Do not enable the Cron-job until both Actions secrets are configured and a manual dispatch has succeeded.


## 仓库统一工作规则（当前有效）

所有功能项固定按以下顺序执行，禁止重复造轮子、重复验收或长期停留在已通过事项：
1. 检查历史验收记录：先查 `ACCEPTANCE.md`、交接文档、历史 PR/Actions 结果，提取已有实现、测试证据、失败原因和未完成边界。
2. 检查 main 实现：确认主支已有代码、入口、测试和文档，避免重复实现。
3. 检查所有相关 PR/分支：比较文件差异与提交关系，识别可复用实现、重复实现、冲突和冻结项；不重复合并同一改动。
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 测试通过即合并：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验收通过后立即合并进 main，不继续围绕已完成项打转，不把已通过事项留作 Draft/待合并堆积。
6. 更新交接文档：合并后核对 main 的合并提交和状态，将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。冻结 PR 不因本规则自动解冻；合并前仍须核对范围、最新 head 和测试结果。

---

## 历史战略记录（2026-12-03；已由后续全局主次关系取代）

**以下仅保留 2026-12-03 当时的历史讨论，不再定义当前主产品或全局优先级。** “Agent 世界的 Git + GitHub Protocol Layer”现明确为长期基础设施愿景，而非并列主产品；2026-12-04 用户已确认 AI Team Orchestrator 是当前唯一主产品，Agent Protocol Layer/Agent Infrastructure 属全局 P7 长期底座。当前路线与优先级以 CORE-CAPABILITY-ARCHITECTURE.md 的 P0–P7 为准。

五阶段路线与验收门槛以 [AGENT-INFRASTRUCTURE-ROADMAP.md](../AGENT-INFRASTRUCTURE-ROADMAP.md) 为统一规划来源：
1. Agent Manifest 与 Capability Schema：统一身份、版本、能力、权限、输入输出和 Runtime 描述。
2. Agent Registry：先做注册、版本与能力发现，不做 Marketplace。
3. Agent-to-Agent：打通跨实现身份识别、授权、任务调用、生命周期、交接和结构化结果。
4. Agent Scheduler：在真实 A2A 交接成立后再做依赖规划、资源分配、并发与恢复。
5. Agent Network 生态：最后再评估发布市场、信誉、跨组织和商业化。

**ACP（Agent Collaboration Protocol）暂定为聚合体协作协议工作名称，不视为已发布标准。** 先调研并兼容现有协议与数据模型，再决定哪些跨 Agent 身份、能力、授权、任务生命周期和信任治理缺口值得由 ACP 定义；不得仅定义消息 JSON 就宣称互操作完成。

验收必须包含至少两个独立实现、不同模型或不同 Runtime 的 Agent，通过公开协议完成授权后的真实任务交接。聚合体内部两个自有 Agent 互调只能算内部集成测试。Marketplace、10,000 注册 Agent 和高并发规模化均为长期目标，不是当前阶段的功能承诺。

本文件描述的是聚合体内部的 Issue 驱动自动化执行器。它属于未来 Agent Runtime / Scheduler 的一种受控执行客户端，不等同于公开 Agent Registry、ACP 或 Marketplace；不得因新路线复制模型清单、绕开现有 codeLLM() 路由，或提前开放第三方调用。


---

## 2026-12-03 战略纠偏：AI Team 是主产品，Agent Infrastructure 是长期底座

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 AI Team Orchestrator：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

全局路线不在本文件重复定义，唯一依据为 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的 P0–P7。本文只记录本文件职责范围内的事实与专项验收；旧 P0–P5 阶段表述已被用户确认的新全局路线取代。

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

Cron Issue Agent 是内部自动化执行客户端/团队成员候选，不等于面向用户的 AI Team 产品，也不应另造模型清单或绕开现有 codeLLM() 路由。

统一主路线图：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)。Agent Infrastructure 文档仅描述长期底层演进，不得反向覆盖 AI Team 主线。规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

统一目标架构见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)。八大模块：AI Team Orchestrator、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。AI Team 是当前主线；Agent Infrastructure 是长期底层方向。该路线属于规划，不改变本文件记录的历史事实、验收分母或既有硬约束；安全治理从 P0 起横切所有模块。先查 main/PR/分支现有实现和验收证据，再补真实缺口，不重复开发。


---

## 2026-12-04 全仓统一规则：外部依赖与基础设施阻塞隔离

本文件与全仓统一规范 [ENGINEERING-DEPENDENCY-ISOLATION.md](../ENGINEERING-DEPENDENCY-ISOLATION.md) 同步生效。**非必要外部服务和基础设施不得成为 P0–P7 架构建设的总开关**：整体闭环前，Cloudflare KV 真实配额、Durable Objects 真实命名空间/远程资源及非必要远程部署统一延期；开发优先使用本地 Runtime、可替换 Adapter、确定性 Mock/Fake 和本地持久化。模型供应商限流、第三方 API 凭据/配额、GitHub Actions 额度、网络/VPN、远程 Preview/设备环境等也按 L0 核心逻辑、L1 模拟集成、L2 真实服务集成、L3 最终远程/生产验收分级处理。外部条件受阻只标记对应验收为 BLOCKED_EXTERNAL_DEPENDENCY（可细分 BLOCKED_QUOTA 等），必须继续所有独立可推进任务，不得反复消耗额度重试。

**不得忽略核心语义：** 身份授权、审批、关键状态持久化、并发锁、幂等与恢复、Manifest/Checkpoint、验证与交付证据、统一审计、隐私和密钥保护仍须实现并测试。本地/Mock 通过与真实远程通过严格区分；LOCAL_PASS/MOCK_PASS 不等于 REMOTE_PASS，SKIPPED 不算通过。本规则不改变既有安全门禁、验收分母、冻结项或生产部署授权。
