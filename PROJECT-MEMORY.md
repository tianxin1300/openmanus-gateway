# Current architecture memory — authoritative summary (2026-12-07)

- Cross-conversation entrypoint: every GPT/ChatGPT session or project agent starting repository work must read [`GPT-START-HERE.md`](./GPT-START-HERE.md) first, then this memory and the linked authority documents. This is a navigation rule, not a blanket freeze on branch integration, main merge, or production release.

- Cross-conversation entrypoint: every GPT/ChatGPT session or project agent starting repository work must read [`GPT-START-HERE.md`](./GPT-START-HERE.md) first, then this memory and the linked authority documents. This is a navigation rule, not a blanket freeze on branch integration, main merge, or production release.

- Product decisions: [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md).
- Eight capability-module boundaries: [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md).
- Only current roadmap: [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md), P0–P7. Legacy P0.5/P0–P5 route paragraphs below are historical and superseded.
- Architecture-to-code crosswalk: [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md).
- Acceptance evidence: [ACCEPTANCE.md](./ACCEPTANCE.md); preserve all independent acceptance denominators.
- Current execution and integration rule: restrictions from a historical task apply only to that task; validated work must be recovered promptly into the designated working line. Branch-level consolidation, PR integration, merging to `main`, and production release are separate actions. Merging to `main` and production release each require their own explicit user authorization; neither gate may be expanded into a general freeze on development, verification, or recovery of completed work.
- Product layers: (1) Universal Agent Engine / Total Agent — one product; the Total Agent is its single root orchestration Agent and master gate; (2) Scenario Agents, coordinated as P1 workloads; (3) P7 Agent Developer Ecosystem / Agent Store for third-party publishing/distribution. The initial Store release is developer authoring, validation, provenance/signing, discovery, publication and package distribution only; seller onboarding, paid listings, commissions, revenue share, split payouts and creator withdrawals are later, separately accepted capabilities.
- Total Agent is local-first by default; BYOA official account authorization and user API keys are parallel modes. AgentOS is a single-Agent cognitive kernel, not the team orchestrator.
- First- and third-party Scenario Agents use the same versioned Manifest/Capability schemas and validation/runtime contract. Manifests request capabilities; server-side identity, account/key ownership, task/project/resource scope, policy, approval and revocation checks authorize each invocation. No implicit first-party privilege.
- Payment direction: GLOBAL-PRODUCT-ARCHITECTURE.md §4 is the sole authority. Phase 1: Paddle card subscriptions in USD only; no Credits, top-ups, Alipay, or automatic recharge. Phase 2: Coinbase Payments USDT/USDC one-time top-ups targeted 2–3 weeks after launch, subject to provider account, network, jurisdiction, payment verification, and end-to-end acceptance; OpenRouter-style Credits targeted 2–3 months after listing ($10 = 1,000 Credits) for Pro/plugins/templates; Paddle Alipay one-time top-ups launch with Credits subject to approval and CNY/location rules. Same stable user ID links both phases. WeChat Pay later. No saved methods or automatic recharge. Credits never pay BYOA model-provider usage.

This summary is a navigation/continuity aid. It does not override the linked normative sources and does not claim implementation or acceptance.

---

# 🚨 永久协作规则：GitHub Connector 与受控 Workflow Relay（必须遵守）

## 名称、位置与职责边界（不要混淆）

### 1. GitHub Connector 是什么、在哪里
- **GitHub Connector** 指 ChatGPT 中连接用户 GitHub 账号/仓库的连接器（也可在 ChatGPT 产品界面中归类为 GitHub App/Connector）。它属于 ChatGPT 的连接能力，不是本仓库的 npm 依赖、源码目录、GitHub Actions workflow，也不是用户需要部署到 Cloudflare 的服务。
- **入口位置：** 在 ChatGPT 的设置中进入 **Apps / Connectors（应用/连接器）**，查找 GitHub 并完成账号授权；具体菜单名称可能随 ChatGPT 客户端版本调整。连接后，当前对话可通过 GitHub Connector 提供的工具读取和操作该授权账号有权访问的仓库。
- Product decisions: [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md).
- Eight capability-module boundaries: [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md).
- Only current roadmap: [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md), P0–P7. Legacy P0.5/P0–P5 route paragraphs below are historical and superseded.
- Architecture-to-code crosswalk: [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md).
- Acceptance evidence: [ACCEPTANCE.md](./ACCEPTANCE.md); preserve all independent acceptance denominators.
- Current execution and integration rule: restrictions from a historical task apply only to that task; validated work must be recovered promptly into the designated working line. Branch-level consolidation, PR integration, merging to `main`, and production release are separate actions. Merging to `main` and production release each require their own explicit user authorization; neither gate may be expanded into a general freeze on development, verification, or recovery of completed work.
- Architecture-to-code crosswalk: [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md).
- Acceptance evidence: [ACCEPTANCE.md](./ACCEPTANCE.md); preserve all independent acceptance denominators.
- Current execution and integration rule: restrictions from a historical task apply only to that task; validated work must be recovered promptly into the designated working line. Branch-level consolidation, PR integration, merging to `main`, and production release are separate actions. Merging to `main` and production release each require their own explicit user authorization; neither gate may be expanded into a general freeze on development, verification, or recovery of completed work.
- Product layers: (1) Universal Agent Engine / Total Agent — one product; the Total Agent is its single root orchestration Agent and master gate; (2) Scenario Agents, coordinated as P1 workloads; (3) P7 Agent Developer Ecosystem / Agent Store for third-party publishing/distribution. The initial Store release is developer authoring, validation, provenance/signing, discovery, publication and package distribution only; seller onboarding, paid listings, commissions, revenue share, split payouts and creator withdrawals are later, separately accepted capabilities.
- Total Agent is local-first by default; BYOA official account authorization and user API keys are parallel modes. AgentOS is a single-Agent cognitive kernel, not the team orchestrator.
- First- and third-party Scenario Agents use the same versioned Manifest/Capability schemas and validation/runtime contract. Manifests request capabilities; server-side identity, account/key ownership, task/project/resource scope, policy, approval and revocation checks authorize each invocation. No implicit first-party privilege.
- Payment direction: GLOBAL-PRODUCT-ARCHITECTURE.md §4 is the sole authority. Phase 1: Paddle card subscriptions in USD only; no Credits, top-ups, Alipay, or automatic recharge. Phase 2: Coinbase Payments USDT/USDC one-time top-ups targeted 2–3 weeks after launch, subject to provider account, network, jurisdiction, payment verification, and end-to-end acceptance; OpenRouter-style Credits targeted 2–3 months after listing ($10 = 1,000 Credits) for Pro/plugins/templates; Paddle Alipay one-time top-ups launch with Credits subject to approval and CNY/location rules. Same stable user ID links both phases. WeChat Pay later. No saved methods or automatic recharge. Credits never pay BYOA model-provider usage.

This summary is a navigation/continuity aid. It does not override the linked normative sources and does not claim implementation or acceptance.

---

# 🚨 永久协作规则：GitHub Connector 与受控 Workflow Relay（必须遵守）

## 名称、位置与职责边界（不要混淆）

### 1. GitHub Connector 是什么、在哪里
- **GitHub Connector** 指 ChatGPT 中连接用户 GitHub 账号/仓库的连接器（也可在 ChatGPT 产品界面中归类为 GitHub App/Connector）。它属于 ChatGPT 的连接能力，不是本仓库的 npm 依赖、源码目录、GitHub Actions workflow，也不是用户需要部署到 Cloudflare 的服务。
- **入口位置：** 在 ChatGPT 的设置中进入 **Apps / Connectors（应用/连接器）**，查找 GitHub 并完成账号授权；具体菜单名称可能随 ChatGPT 客户端版本调整。连接后，当前对话可通过 GitHub Connector 提供的工具读取和操作该授权账号有权访问的仓库。
- **权限范围：** 以用户在 GitHub 授权/安装时授予的权限及仓库访问范围为准。连接器可用操作由当前会话实际提供的工具决定；不能假定拥有未授予的权限，也不能把“能读取”推断成“能写入”或“能触发任意 workflow”。
- **在本项目中的用途：** 读取仓库文件、分支、提交、PR、Issue、评论和 Actions 运行信息；在权限允许且用户授权的范围内，创建/更新分支文件、提交、PR 元数据和评论等。实际操作前应检查目标分支、文件 SHA、PR head SHA 和授权边界。

### 2. 仓库里的受控 Relay 是什么
- 仓库路径：`.github/workflows/controlled-workflow-dispatch-relay.yml`。
- Product layers: (1) Universal Agent Engine / Total Agent — one product; the Total Agent is its single root orchestration Agent and master gate; (2) Scenario Agents, coordinated as P1 workloads; (3) P7 Agent Developer Ecosystem / Agent Store for third-party publishing/distribution. The initial Store release is developer authoring, validation, provenance/signing, discovery, publication and package distribution only; seller onboarding, paid listings, commissions, revenue share, split payouts and creator withdrawals are later, separately accepted capabilities.
- Total Agent is local-first by default; BYOA official account authorization and user API keys are parallel modes. AgentOS is a single-Agent cognitive kernel, not the team orchestrator.
- First- and third-party Scenario Agents use the same versioned Manifest/Capability schemas and validation/runtime contract. Manifests request capabilities; server-side identity, account/key ownership, task/project/resource scope, policy, approval and revocation checks authorize each invocation. No implicit first-party privilege.
- Payment direction: GLOBAL-PRODUCT-ARCHITECTURE.md §4 is the sole authority. Phase 1: Paddle card subscriptions in USD only; no Credits, top-ups, Alipay, or automatic recharge. Phase 2: Coinbase Payments USDT/USDC one-time top-ups targeted 2–3 weeks after launch, subject to provider account, network, jurisdiction, payment verification, and end-to-end acceptance; OpenRouter-style Credits targeted 2–3 months after listing ($10 = 1,000 Credits) for Pro/plugins/templates; Paddle Alipay one-time top-ups launch with Credits subject to approval and CNY/location rules. Same stable user ID links both phases. WeChat Pay later. No saved methods or automatic recharge. Credits never pay BYOA model-provider usage.

This summary is a navigation/continuity aid. It does not override the linked normative sources and does not claim implementation or acceptance.

---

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
7. 若 relay 或目标 Run 失败，读取 Jobs/Logs，定位原因，在隔离分支最小修复，再按同一链路重新调度。

**硬性边界：** 不要求用户代发评论；不把“评论创建成功”说成“workflow 已启动”；不把旧 SHA 的成功 Run 当作新 head 的验证；不把 skipped 当作 passed；工作分支成果应主动回收并按验证结果整合；涉及合并 main、生产部署或生产配置变更时，分别取得明确授权。若 Connector 动作或 relay 确实不可用，先给出具体错误证据，再说明阻塞点，不得凭记忆否认已验证能力。

**已验证的历史依据：** PR #77 的 Connector 评论曾成功触发 relay Run `46782823422`（成功，HTTP 204），随后触发 `verify-project` Run `46782835180`（成功，709/709 测试及构建通过）。这条机制是项目既定操作路径，换对话也必须继续遵守。

---

# PROJECT-MEMORY
## Cloudflare Actions 权限：**已授权**
> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。工作流位置、用途和作用范围统一见 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](./CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。


## 项目与协作约定
- 仓库：tianxin1300/openmanus-gateway（项目名：聚合体）。
- 主线目标：按已约定的 14 项阶段目标推进 AI 驱动的多项目开发、管理、验证与交付工作台。
- 每个新任务/分支先读本文件和相关验收文档；先扫仓库现有实现，再决定是否补充，避免重复造轮子。
- 所有 PR/分支（包括 Draft、关闭、冻结项）都是功能素材，必须参与全局查重和差异审计。PR 状态不等于功能价值：main 已有的去重，main 缺失且依赖完整的独有功能提取整合并验证；不得整包覆盖未经核验的历史。
- 生产部署须取得用户明确授权；合并 main 与生产部署是独立决策，前者不自动授予后者权限。
- 不擅自修改无关 UI；不重复安装浏览器；谨慎改 worker.js，尤其避免任务循环与重复 Actions 消耗。
- SearXNG 已被用户淘汰。搜索能力方向是复用项目现有 Search Pool，不要重新引入 SearXNG。

## 本轮清理进度（2026-11-30）
### main 任务生命周期与 task_id 链整合（2026-11-30）

**已验证的历史依据：** PR #77 的 Connector 评论曾成功触发 relay Run `46782823422`（成功，HTTP 204），随后触发 `verify-project` Run `46782835180`（成功，709/709 测试及构建通过）。这条机制是项目既定操作路径，换对话也必须继续遵守。

---

# PROJECT-MEMORY
## Cloudflare Actions 权限：**已授权**
> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。工作流位置、用途和作用范围统一见 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](./CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。


## 项目与协作约定
- 仓库：tianxin1300/openmanus-gateway（项目名：聚合体）。
- 主线目标：按已约定的 14 项阶段目标推进 AI 驱动的多项目开发、管理、验证与交付工作台。
- 每个新任务/分支先读本文件和相关验收文档；先扫仓库现有实现，再决定是否补充，避免重复造轮子。
- 所有 PR/分支（包括 Draft、关闭、冻结项）都是功能素材，必须参与全局查重和差异审计。PR 状态不等于功能价值：main 已有的去重，main 缺失且依赖完整的独有功能提取整合并验证；不得整包覆盖未经核验的历史。
- 生产部署须取得用户明确授权；合并 main 与生产部署是独立决策，前者不自动授予后者权限。
- 每个新任务/分支先读本文件和相关验收文档；先扫仓库现有实现，再决定是否补充，避免重复造轮子。
- 所有 PR/分支（包括 Draft、关闭、冻结项）都是功能素材，必须参与全局查重和差异审计。PR 状态不等于功能价值：main 已有的去重，main 缺失且依赖完整的独有功能提取整合并验证；不得整包覆盖未经核验的历史。
- 生产部署须取得用户明确授权；合并 main 与生产部署是独立决策，前者不自动授予后者权限。
- 不擅自修改无关 UI；不重复安装浏览器；谨慎改 worker.js，尤其避免任务循环与重复 Actions 消耗。
- SearXNG 已被用户淘汰。搜索能力方向是复用项目现有 Search Pool，不要重新引入 SearXNG。

## 本轮清理进度（2026-11-30）
### main 任务生命周期与 task_id 链整合（2026-11-30）

- 历史记录：已从 #175 / #210 的素材中核对并整合任务身份链；当时 PR #175、#210 处于 Draft，未改变其 PR 流程状态。该状态不限制后续继续审计和整合独有成果。
- main 具备 task- 前缀任务 ID 生成/校验、对话任务身份、编辑重试新 ID、pending/确认/提交历史关联、临时分支绑定、legacy branch 补链、逐文件审核/保存/预览/合并/丢弃审计、verify/deploy/both 共享上下文、父任务与 Pages/Worker 子任务关联、run-index 与 durable task record 持久化。
- 新增 GET /api/code/tasks，按认证用户与授权 repo 隔离读取 task record，并在查询时刷新待完成 Pages Preview 的运行元数据。
- 修复 /api/code/both 路由此前只传 ref、丢失 repo/task_id 的问题；现在转发 repo/ref/task_id。前端同时启动请求携带当前工作台任务 ID。生产 Pages 与 Pages+Worker 入口仍只允许 main。
- 主线最近完整验证：test-project Run 46490827960，代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971，408/408 Node tests pass、0 fail、0 skipped，Build checks pass；main 随后 ref 14cf5520... 是 diag-report 自动记录提交。
- 同一 run 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；Cloudflare Runtime、真实预览和设备验收不能标为通过。
- 本批代码相关提交：0eac7983、ca401f43、fb56c55c、c1e61f84、6bd94b7f、141baec4、d7a82fdd、86544965、71712523、fcdf89ea。

### PR #32 冻结素材审计（2026-11-30）

- PR #32 当前 closed + Draft；如需复用其成果，按文件与测试差异提取，不以 PR 状态抹去其功能价值。
- 已对照其全部 16 个改动文件：501 个 Worker 函数名在 main 全部存在；PR #32 的 49 个工作台 Node 测试名称在 main 全部存在，main 扩展为 56 项；PR #32 的 10 个 Playwright 场景在 main 全部存在，main 扩展为 13 项。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- 历史快照：PR #175、#210 当时处于 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。当前处理以最新差异为准。
- 不擅自修改无关 UI；不重复安装浏览器；谨慎改 worker.js，尤其避免任务循环与重复 Actions 消耗。
- SearXNG 已被用户淘汰。搜索能力方向是复用项目现有 Search Pool，不要重新引入 SearXNG。

## 本轮清理进度（2026-11-30）
### main 任务生命周期与 task_id 链整合（2026-11-30）

- 历史记录：已从 #175 / #210 的素材中核对并整合任务身份链；当时 PR #175、#210 处于 Draft，未改变其 PR 流程状态。该状态不限制后续继续审计和整合独有成果。
### main 任务生命周期与 task_id 链整合（2026-11-30）

- 历史记录：已从 #175 / #210 的素材中核对并整合任务身份链；当时 PR #175、#210 处于 Draft，未改变其 PR 流程状态。该状态不限制后续继续审计和整合独有成果。
- main 具备 task- 前缀任务 ID 生成/校验、对话任务身份、编辑重试新 ID、pending/确认/提交历史关联、临时分支绑定、legacy branch 补链、逐文件审核/保存/预览/合并/丢弃审计、verify/deploy/both 共享上下文、父任务与 Pages/Worker 子任务关联、run-index 与 durable task record 持久化。
- 新增 GET /api/code/tasks，按认证用户与授权 repo 隔离读取 task record，并在查询时刷新待完成 Pages Preview 的运行元数据。
- 修复 /api/code/both 路由此前只传 ref、丢失 repo/task_id 的问题；现在转发 repo/ref/task_id。前端同时启动请求携带当前工作台任务 ID。生产 Pages 与 Pages+Worker 入口仍只允许 main。
- 主线最近完整验证：test-project Run 46490827960，代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971，408/408 Node tests pass、0 fail、0 skipped，Build checks pass；main 随后 ref 14cf5520... 是 diag-report 自动记录提交。
- 同一 run 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；Cloudflare Runtime、真实预览和设备验收不能标为通过。
- 本批代码相关提交：0eac7983、ca401f43、fb56c55c、c1e61f84、6bd94b7f、141baec4、d7a82fdd、86544965、71712523、fcdf89ea。

### PR #32 冻结素材审计（2026-11-30）

- PR #32 当前 closed + Draft；如需复用其成果，按文件与测试差异提取，不以 PR 状态抹去其功能价值。
- 已对照其全部 16 个改动文件：501 个 Worker 函数名在 main 全部存在；PR #32 的 49 个工作台 Node 测试名称在 main 全部存在，main 扩展为 56 项；PR #32 的 10 个 Playwright 场景在 main 全部存在，main 扩展为 13 项。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- 历史快照：PR #175、#210 当时处于 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。当前处理以最新差异为准。

### 已合并并验证
- PR #59：个人资料显示当前登录令牌。合并提交 `c87ccee8e9b30f11483f20f566cd27a26857e5a1`；合并后 test-project run `46326218145` 成功。
- PR #58：Cron Issue Agent。合并提交 `b50ca6c7df09c42de23ff183473a2e0ac47f7b3b`；合并后 test-project run `46326680292` 成功。
- PR #58 使用现有 codeLLM() 模型轮换，不维护第二套模型列表；单次模型请求 60 秒上限，全部限流/超时后 Issue 回到 bot:ready，等待下一轮。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- main 具备 task- 前缀任务 ID 生成/校验、对话任务身份、编辑重试新 ID、pending/确认/提交历史关联、临时分支绑定、legacy branch 补链、逐文件审核/保存/预览/合并/丢弃审计、verify/deploy/both 共享上下文、父任务与 Pages/Worker 子任务关联、run-index 与 durable task record 持久化。
- 新增 GET /api/code/tasks，按认证用户与授权 repo 隔离读取 task record，并在查询时刷新待完成 Pages Preview 的运行元数据。
- 修复 /api/code/both 路由此前只传 ref、丢失 repo/task_id 的问题；现在转发 repo/ref/task_id。前端同时启动请求携带当前工作台任务 ID。生产 Pages 与 Pages+Worker 入口仍只允许 main。
- 主线最近完整验证：test-project Run 46490827960，代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971，408/408 Node tests pass、0 fail、0 skipped，Build checks pass；main 随后 ref 14cf5520... 是 diag-report 自动记录提交。
- 同一 run 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；Cloudflare Runtime、真实预览和设备验收不能标为通过。
- 本批代码相关提交：0eac7983、ca401f43、fb56c55c、c1e61f84、6bd94b7f、141baec4、d7a82fdd、86544965、71712523、fcdf89ea。

### PR #32 冻结素材审计（2026-11-30）

- PR #32 当前 closed + Draft；如需复用其成果，按文件与测试差异提取，不以 PR 状态抹去其功能价值。
### PR #32 冻结素材审计（2026-11-30）

- PR #32 当前 closed + Draft；如需复用其成果，按文件与测试差异提取，不以 PR 状态抹去其功能价值。
- 已对照其全部 16 个改动文件：501 个 Worker 函数名在 main 全部存在；PR #32 的 49 个工作台 Node 测试名称在 main 全部存在，main 扩展为 56 项；PR #32 的 10 个 Playwright 场景在 main 全部存在，main 扩展为 13 项。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- 历史快照：PR #175、#210 当时处于 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。当前处理以最新差异为准。

### 已合并并验证
- PR #59：个人资料显示当前登录令牌。合并提交 `c87ccee8e9b30f11483f20f566cd27a26857e5a1`；合并后 test-project run `46326218145` 成功。
- PR #58：Cron Issue Agent。合并提交 `b50ca6c7df09c42de23ff183473a2e0ac47f7b3b`；合并后 test-project run `46326680292` 成功。
- PR #58 使用现有 codeLLM() 模型轮换，不维护第二套模型列表；单次模型请求 60 秒上限，全部限流/超时后 Issue 回到 bot:ready，等待下一轮。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- PR #82：就医伴侣独立 Worker Preview 工作流。合并提交 `ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424`；合并后 test-project run `46327076334` 成功。Preview 使用独立 KV/DO 配置，与生产环境隔离。

### 仍待处理
- PR #60：独立长期自动化令牌。仍为 Draft；依赖 PR #59 的旧分支作为 base。其原始 head `45a2294beb5c8601f452f583345e55c5dc69ae58` 的 test-project 曾成功。修复预览清理对 GitHub 422（Reference does not exist）的判断后，commit `ad3ff4954f12524270066e3e860bf9dbe303338a` 的隔离 Worker + Pages Preview run `46326930547` 全部通过；自动修复真实故障烟测步骤仍为 skipped。直接改 base 到当前 main 会出现冲突/额外删除；需安全重放 PR60 对 worker.js、测试、package.json 等文件的增量后再合并。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 历史状态与成果去重规则
- 已对照其全部 16 个改动文件：501 个 Worker 函数名在 main 全部存在；PR #32 的 49 个工作台 Node 测试名称在 main 全部存在，main 扩展为 56 项；PR #32 的 10 个 Playwright 场景在 main 全部存在，main 扩展为 13 项。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- 历史快照：PR #175、#210 当时处于 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。当前处理以最新差异为准。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- 历史快照：PR #175、#210 当时处于 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。当前处理以最新差异为准。

### 已合并并验证
- PR #59：个人资料显示当前登录令牌。合并提交 `c87ccee8e9b30f11483f20f566cd27a26857e5a1`；合并后 test-project run `46326218145` 成功。
- PR #58：Cron Issue Agent。合并提交 `b50ca6c7df09c42de23ff183473a2e0ac47f7b3b`；合并后 test-project run `46326680292` 成功。
- PR #58 使用现有 codeLLM() 模型轮换，不维护第二套模型列表；单次模型请求 60 秒上限，全部限流/超时后 Issue 回到 bot:ready，等待下一轮。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- PR #82：就医伴侣独立 Worker Preview 工作流。合并提交 `ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424`；合并后 test-project run `46327076334` 成功。Preview 使用独立 KV/DO 配置，与生产环境隔离。

### 仍待处理
- PR #60：独立长期自动化令牌。仍为 Draft；依赖 PR #59 的旧分支作为 base。其原始 head `45a2294beb5c8601f452f583345e55c5dc69ae58` 的 test-project 曾成功。修复预览清理对 GitHub 422（Reference does not exist）的判断后，commit `ad3ff4954f12524270066e3e860bf9dbe303338a` 的隔离 Worker + Pages Preview run `46326930547` 全部通过；自动修复真实故障烟测步骤仍为 skipped。直接改 base 到当前 main 会出现冲突/额外删除；需安全重放 PR60 对 worker.js、测试、package.json 等文件的增量后再合并。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 历史状态与成果去重规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后保留一套权威测试，避免维护重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后保留一套权威实现。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：当时处于 Draft，但该状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。

### 已合并并验证
- PR #59：个人资料显示当前登录令牌。合并提交 `c87ccee8e9b30f11483f20f566cd27a26857e5a1`；合并后 test-project run `46326218145` 成功。
- PR #58：Cron Issue Agent。合并提交 `b50ca6c7df09c42de23ff183473a2e0ac47f7b3b`；合并后 test-project run `46326680292` 成功。
- PR #58 使用现有 codeLLM() 模型轮换，不维护第二套模型列表；单次模型请求 60 秒上限，全部限流/超时后 Issue 回到 bot:ready，等待下一轮。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- PR #82：就医伴侣独立 Worker Preview 工作流。合并提交 `ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424`；合并后 test-project run `46327076334` 成功。Preview 使用独立 KV/DO 配置，与生产环境隔离。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- PR #82：就医伴侣独立 Worker Preview 工作流。合并提交 `ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424`；合并后 test-project run `46327076334` 成功。Preview 使用独立 KV/DO 配置，与生产环境隔离。

### 仍待处理
- PR #60：独立长期自动化令牌。仍为 Draft；依赖 PR #59 的旧分支作为 base。其原始 head `45a2294beb5c8601f452f583345e55c5dc69ae58` 的 test-project 曾成功。修复预览清理对 GitHub 422（Reference does not exist）的判断后，commit `ad3ff4954f12524270066e3e860bf9dbe303338a` 的隔离 Worker + Pages Preview run `46326930547` 全部通过；自动修复真实故障烟测步骤仍为 skipped。直接改 base 到当前 main 会出现冲突/额外删除；需安全重放 PR60 对 worker.js、测试、package.json 等文件的增量后再合并。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 历史状态与成果去重规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后保留一套权威测试，避免维护重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后保留一套权威实现。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：当时处于 Draft，但该状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。
- #32：历史流程状态仅作记录；其代码仍作为功能素材参与全局对比，确认 main 缺少且依赖完整的独有功能后应提取整合。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次合并后核对 main commit 和 test-project 结果，再继续。

### 仍待处理
- PR #60：独立长期自动化令牌。仍为 Draft；依赖 PR #59 的旧分支作为 base。其原始 head `45a2294beb5c8601f452f583345e55c5dc69ae58` 的 test-project 曾成功。修复预览清理对 GitHub 422（Reference does not exist）的判断后，commit `ad3ff4954f12524270066e3e860bf9dbe303338a` 的隔离 Worker + Pages Preview run `46326930547` 全部通过；自动修复真实故障烟测步骤仍为 skipped。直接改 base 到当前 main 会出现冲突/额外删除；需安全重放 PR60 对 worker.js、测试、package.json 等文件的增量后再合并。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 历史状态与成果去重规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后保留一套权威测试，避免维护重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后保留一套权威实现。
## PR 历史状态与成果去重规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后保留一套权威测试，避免维护重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后保留一套权威实现。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：当时处于 Draft，但该状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。
- #32：历史流程状态仅作记录；其代码仍作为功能素材参与全局对比，确认 main 缺少且依赖完整的独有功能后应提取整合。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次合并后核对 main commit 和 test-project 结果，再继续。
2. 解决 #60 与当前 main 的分支历史/差异问题，保留其独立自动化令牌设计；不覆盖 main 上后续文件。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 先完成重复测试与文档去重，再把已验证的独有成果整合到指定工作主线；历史冻结状态不自动延续，也不排除成果回收。
6. 最终集中整理所有 Draft PR：合并完成项、关闭确认重复/过时项、保留仍有价值的依赖项；每次操作都核对实际 GitHub 状态。

## 禁止重复劳动
- 不要再次实现已存在的 Search Pool、codeLLM() 模型轮换、项目仓库注册表、浏览器缓存配置或现有验收机制。
- 不要因为换对话而重复提交已经完成的功能。
- 不要只汇报计划；每次进度必须对应真实 commit、PR 状态、workflow run 或明确阻塞证据。

- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：当时处于 Draft，但该状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。
- #32：历史流程状态仅作记录；其代码仍作为功能素材参与全局对比，确认 main 缺少且依赖完整的独有功能后应提取整合。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：当时处于 Draft，但该状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。
- #32：历史流程状态仅作记录；其代码仍作为功能素材参与全局对比，确认 main 缺少且依赖完整的独有功能后应提取整合。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次合并后核对 main commit 和 test-project 结果，再继续。
2. 解决 #60 与当前 main 的分支历史/差异问题，保留其独立自动化令牌设计；不覆盖 main 上后续文件。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 先完成重复测试与文档去重，再把已验证的独有成果整合到指定工作主线；历史冻结状态不自动延续，也不排除成果回收。
6. 最终集中整理所有 Draft PR：合并完成项、关闭确认重复/过时项、保留仍有价值的依赖项；每次操作都核对实际 GitHub 状态。

## 禁止重复劳动
- 不要再次实现已存在的 Search Pool、codeLLM() 模型轮换、项目仓库注册表、浏览器缓存配置或现有验收机制。
- 不要因为换对话而重复提交已经完成的功能。
- 不要只汇报计划；每次进度必须对应真实 commit、PR 状态、workflow run 或明确阻塞证据。


- 2026-11-30：从 PR #210 的 `deploy-worker-preview.yml` 提取了 main 原先缺少的真实任务 API 认证/隔离验收。main 已有 task ID/workflow lineage 核心实现，不重复搬运 #175/#210。
- main Worker Preview 现在显式设置仅允许当前输入仓库的 `CODE_REPOS`，在专用 KV 中种入临时用户 token 和 task record，并在 deployment ready 前检查：授权用户 200、跨用户 404、未授权 repo 403、匿名 401。测试 token 使用 Actions mask，不进入生产 KV。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次合并后核对 main commit 和 test-project 结果，再继续。
2. 解决 #60 与当前 main 的分支历史/差异问题，保留其独立自动化令牌设计；不覆盖 main 上后续文件。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 先完成重复测试与文档去重，再把已验证的独有成果整合到指定工作主线；历史冻结状态不自动延续，也不排除成果回收。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 先完成重复测试与文档去重，再把已验证的独有成果整合到指定工作主线；历史冻结状态不自动延续，也不排除成果回收。
6. 最终集中整理所有 Draft PR：合并完成项、关闭确认重复/过时项、保留仍有价值的依赖项；每次操作都核对实际 GitHub 状态。

## 禁止重复劳动
- 不要再次实现已存在的 Search Pool、codeLLM() 模型轮换、项目仓库注册表、浏览器缓存配置或现有验收机制。
- 不要因为换对话而重复提交已经完成的功能。
- 不要只汇报计划；每次进度必须对应真实 commit、PR 状态、workflow run 或明确阻塞证据。


- 2026-11-30：从 PR #210 的 `deploy-worker-preview.yml` 提取了 main 原先缺少的真实任务 API 认证/隔离验收。main 已有 task ID/workflow lineage 核心实现，不重复搬运 #175/#210。
- main Worker Preview 现在显式设置仅允许当前输入仓库的 `CODE_REPOS`，在专用 KV 中种入临时用户 token 和 task record，并在 deployment ready 前检查：授权用户 200、跨用户 404、未授权 repo 403、匿名 401。测试 token 使用 Actions mask，不进入生产 KV。
- 新增 `tests/deploy-worker-preview-task-api.test.cjs`。最新 Node/Build run 46497023573（SHA 3b050c730ee7e636211a3f416f828a7cfbaa38e5）：616/616 Node tests pass，0 skipped，Build pass。
- 真实 Worker Preview smoke、Pages Preview、Playwright/iPhone/iPad、GitHub lifecycle E2E 和 Workbench merge E2E 尚未在该 run 执行；不宣称已通过。无生产部署。


- 2026-11-30：main 新增 110 项真实 Cloudflare Runtime 工作台矩阵：Online 30、Race 20、Recovery 15、Project 25、Security 20。通过临时 Worker、专用 KV、SQLite-backed Durable Object 与 GitHub API 测试，workflow 保持 workflow_dispatch 手动触发。
- Runtime E2E task lineage 使用 Worker 自动生成的 task ID，并在 duplicate create、merge、discard 请求中从活动分支记录继承；断言 /api/code/tasks 可读且 merge 后 stage=committed、events 含 committed。
- 新增矩阵契约与 task runtime 静态测试。最新 Node/Build run 46498528673 / SHA f95ac6939e033280c3da1953dcd1acf985d7951a：624/624 Node pass、0 skipped、Build pass。
- 110 项 Cloudflare Runtime 真实场景尚未手动运行；Pages Preview、Playwright、GitHub lifecycle E2E、Workbench merge E2E skipped。无生产部署。

## 2026-11-30 20:25：main 最新验收与 PR 去重状态
- main 最新 SHA `01b0f83084d8f0dc696e647b26478e0146433ade`。
6. 最终集中整理所有 Draft PR：合并完成项、关闭确认重复/过时项、保留仍有价值的依赖项；每次操作都核对实际 GitHub 状态。

## 禁止重复劳动
- 不要再次实现已存在的 Search Pool、codeLLM() 模型轮换、项目仓库注册表、浏览器缓存配置或现有验收机制。
- 不要因为换对话而重复提交已经完成的功能。
- 不要只汇报计划；每次进度必须对应真实 commit、PR 状态、workflow run 或明确阻塞证据。


- 2026-11-30：从 PR #210 的 `deploy-worker-preview.yml` 提取了 main 原先缺少的真实任务 API 认证/隔离验收。main 已有 task ID/workflow lineage 核心实现，不重复搬运 #175/#210。
- main Worker Preview 现在显式设置仅允许当前输入仓库的 `CODE_REPOS`，在专用 KV 中种入临时用户 token 和 task record，并在 deployment ready 前检查：授权用户 200、跨用户 404、未授权 repo 403、匿名 401。测试 token 使用 Actions mask，不进入生产 KV。
- 新增 `tests/deploy-worker-preview-task-api.test.cjs`。最新 Node/Build run 46497023573（SHA 3b050c730ee7e636211a3f416f828a7cfbaa38e5）：616/616 Node tests pass，0 skipped，Build pass。
- 真实 Worker Preview smoke、Pages Preview、Playwright/iPhone/iPad、GitHub lifecycle E2E 和 Workbench merge E2E 尚未在该 run 执行；不宣称已通过。无生产部署。


- 2026-11-30：main 新增 110 项真实 Cloudflare Runtime 工作台矩阵：Online 30、Race 20、Recovery 15、Project 25、Security 20。通过临时 Worker、专用 KV、SQLite-backed Durable Object 与 GitHub API 测试，workflow 保持 workflow_dispatch 手动触发。
- Runtime E2E task lineage 使用 Worker 自动生成的 task ID，并在 duplicate create、merge、discard 请求中从活动分支记录继承；断言 /api/code/tasks 可读且 merge 后 stage=committed、events 含 committed。
- 新增矩阵契约与 task runtime 静态测试。最新 Node/Build run 46498528673 / SHA f95ac6939e033280c3da1953dcd1acf985d7951a：624/624 Node pass、0 skipped、Build pass。
- 110 项 Cloudflare Runtime 真实场景尚未手动运行；Pages Preview、Playwright、GitHub lifecycle E2E、Workbench merge E2E skipped。无生产部署。

## 2026-11-30 20:25：main 最新验收与 PR 去重状态
- main 最新 SHA `01b0f83084d8f0dc696e647b26478e0146433ade`。
- `test-project` run `46504828410`：664/664 Node tests pass，0 skipped；Build success。Pages Preview/Playwright/GitHub lifecycle/Workbench merge E2E 在 push 事件下 skipped。
- Cloudflare Runtime run `46505108217`：110/110 真实 L4 场景通过，0 failed、0 not attempted。真实 Worker HTTP、SQLite Durable Object、KV 与 GitHub 临时分支合并通过；main SHA 前后未变；本次临时 Worker/DO/KV/refs 清理成功。
- 修正了 live E2E 测试输入与清理：使用实际存在的 `package.json`；discard 显式传 `confirm_delete` 和活动分支 `task_id`；没有放宽 Worker 的 task_id 或权限保护。
- 从 PR #144 提取 workflow trigger contract test，防止 `test-project.yml` 重复声明 `workflow_dispatch`。
- 历史记录：PR #175 当时处于 Draft/冻结且无提交变更；其 task lineage 核心已在 main，不重复整支移植。该状态不构成当前冻结；#111/#114/#210 的相关成果仍按最新代码差异核验，缺失部分提取整合。
- 修正了 live E2E 测试输入与清理：使用实际存在的 `package.json`；discard 显式传 `confirm_delete` 和活动分支 `task_id`；没有放宽 Worker 的 task_id 或权限保护。
- 从 PR #144 提取 workflow trigger contract test，防止 `test-project.yml` 重复声明 `workflow_dispatch`。
- 历史记录：PR #175 当时处于 Draft/冻结且无提交变更；其 task lineage 核心已在 main，不重复整支移植。该状态不构成当前冻结；#111/#114/#210 的相关成果仍按最新代码差异核验，缺失部分提取整合。
- #148/#153/#157/#165/#167/#170 的分支 head 相对 main 无独有提交；#141/#144 的主要能力已在 main。#136 的旧 mobile preview spec 有多个当前 UI 不存在的 selector，不移植；其独立浏览器 workflow 与现有 test-project 预览链重复。#132 带 SearXNG UI 痕迹，不移植；main 使用既有 Search Pool。
- 发现历史取消运行遗留分支 `e2e-workbench-runtime-46208325955`（run `46208325955` cancelled、无 PR 引用）。当前 connector 没有删除 ref 的写操作；需通过有权限的 GitHub ref 删除操作清理。
- Pages Preview/Playwright 和实体 iPhone/iPad 仍未由本批 push run 验收；无生产部署。

- 文档同步 commit `bfae4ce719cf02ef8f1302d3d79d22d9a24e7dd6` 仅更新三份项目记录，是当前 main HEAD；代码验证 SHA 仍分别为 Runtime `01b0f83084d8f0dc696e647b26478e0146433ade` 和 Node/Build `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。


## 2026-12-01 记忆纠偏：所有分支都参与功能素材整合

- 最高优先级规则：Draft、冻结、关闭状态均不构成功能排除条件。所有 PR/分支都要进入素材清单；先按当前 base/head 和逐文件 patch 对照 main，再决定已覆盖、独有可整合、依赖未满足、重复或有风险。
- PR 的冻结或关闭状态不影响其代码作为成果素材；整支迁移须经过逐项差异审查，成熟且通过验证的独有功能应进入 main，重复部分不重复搬运。
- PR #175 当前 Open + Draft，head `a2996734d732ea1fb00b74645274ae0741444d7f`，base `code/permission-boundaries-20261129`，18 个改动文件必须参与审计。main 有任务生命周期的部分实现和 RUN-LIFECYCLE-01～22 测试标识，但不得将其概括为 PR #175 全部已覆盖。
- 本次读取 main ref：`ea9f4f267e630bfde088df7a527c8076875c49a8`；开放 PR 共 21 个，全部 Draft。精确清单见 ACCEPTANCE.md 第30节。该状态可能随仓库变化，后续每轮先刷新 GitHub 实际状态。
- 本次只同步 ACCEPTANCE.md、PROJECT-HANDOFF-2026-11-30.md、PROJECT-MEMORY.md 三份记录；没有改代码、没有解冻或合并 PR、没有生产部署。


## 2026-12-01 去重记录：PR #203

- PR #203 的自动化令牌功能已经完整存在于 main：Worker 管理路由与 omcron_ 认证限制、前端生成/复制/撤销、专属 Preview Worker host 校验、automation-token 测试均已覆盖；测试文件 blob SHA 与 main 完全一致。
- PR #203 分支落后 main 776 commits，无独有功能；其项目记忆改动带有过期状态。已关闭为未合并重复项，不能把此举误解为移除自动化令牌功能。
- 开放 PR 数量从 21 降为 20；其余 PR 仍全部参与素材审计。
- #148/#153/#157/#165/#167/#170 的分支 head 相对 main 无独有提交；#141/#144 的主要能力已在 main。#136 的旧 mobile preview spec 有多个当前 UI 不存在的 selector，不移植；其独立浏览器 workflow 与现有 test-project 预览链重复。#132 带 SearXNG UI 痕迹，不移植；main 使用既有 Search Pool。
- 发现历史取消运行遗留分支 `e2e-workbench-runtime-46208325955`（run `46208325955` cancelled、无 PR 引用）。当前 connector 没有删除 ref 的写操作；需通过有权限的 GitHub ref 删除操作清理。
- Pages Preview/Playwright 和实体 iPhone/iPad 仍未由本批 push run 验收；无生产部署。

- 文档同步 commit `bfae4ce719cf02ef8f1302d3d79d22d9a24e7dd6` 仅更新三份项目记录，是当前 main HEAD；代码验证 SHA 仍分别为 Runtime `01b0f83084d8f0dc696e647b26478e0146433ade` 和 Node/Build `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。


## 2026-12-01 记忆纠偏：所有分支都参与功能素材整合

- 最高优先级规则：Draft、冻结、关闭状态均不构成功能排除条件。所有 PR/分支都要进入素材清单；先按当前 base/head 和逐文件 patch 对照 main，再决定已覆盖、独有可整合、依赖未满足、重复或有风险。
- PR 的冻结或关闭状态不影响其代码作为成果素材；整支迁移须经过逐项差异审查，成熟且通过验证的独有功能应进入 main，重复部分不重复搬运。

- 最高优先级规则：Draft、冻结、关闭状态均不构成功能排除条件。所有 PR/分支都要进入素材清单；先按当前 base/head 和逐文件 patch 对照 main，再决定已覆盖、独有可整合、依赖未满足、重复或有风险。
- PR 的冻结或关闭状态不影响其代码作为成果素材；整支迁移须经过逐项差异审查，成熟且通过验证的独有功能应进入 main，重复部分不重复搬运。
- PR #175 当前 Open + Draft，head `a2996734d732ea1fb00b74645274ae0741444d7f`，base `code/permission-boundaries-20261129`，18 个改动文件必须参与审计。main 有任务生命周期的部分实现和 RUN-LIFECYCLE-01～22 测试标识，但不得将其概括为 PR #175 全部已覆盖。
- 本次读取 main ref：`ea9f4f267e630bfde088df7a527c8076875c49a8`；开放 PR 共 21 个，全部 Draft。精确清单见 ACCEPTANCE.md 第30节。该状态可能随仓库变化，后续每轮先刷新 GitHub 实际状态。
- 本次只同步 ACCEPTANCE.md、PROJECT-HANDOFF-2026-11-30.md、PROJECT-MEMORY.md 三份记录；没有改代码、没有解冻或合并 PR、没有生产部署。


## 2026-12-01 去重记录：PR #203

- PR #203 的自动化令牌功能已经完整存在于 main：Worker 管理路由与 omcron_ 认证限制、前端生成/复制/撤销、专属 Preview Worker host 校验、automation-token 测试均已覆盖；测试文件 blob SHA 与 main 完全一致。
- PR #203 分支落后 main 776 commits，无独有功能；其项目记忆改动带有过期状态。已关闭为未合并重复项，不能把此举误解为移除自动化令牌功能。
- 开放 PR 数量从 21 降为 20；其余 PR 仍全部参与素材审计。
- docs commit `6d56b68707926e2dc84cf893b17e7892234ccfa1` 的 test-project Run `46520220977`：664/664 Node pass、0 fail、0 skipped；Build success。Preview/Playwright/GitHub lifecycle/Workbench E2E skipped。


## 2026-12-01 阶段重启执行状态

- 统一基线：main `8cc5c063f2955a1d74b5a24dc486deaed86c18fb`；工作分支 `restart/phase2-roadmap-20261201`。阶段章程和硬约束审计已复制到重启分支，避免路线只存在于素材分支。
- 第 1–3 项已用 Node/Build 与真实 Cloudflare Worker E2E 证据验证；核心 run：`46521259563`（664/664）与 `46544682773`（success）。
- 真实 E2E 证明：项目上下文先于 Agent 任务生成；自动调试在真实失败注入后修复并重跑通过；主页 Code Mode 请求进入项目 Agent；Workbench 后端文件保存/回读/验证/丢弃成功。
- 第 4 项还缺移动端 UI/Playwright 验收；不能把后端 API 成功扩大成手机编辑器完成。
- E2E 发现的 task_id 漏传仅修复测试脚本；没有削弱 Worker 身份绑定。隔离 Worker、DO、任务分支和触发分支均清理成功；main 未变。
- 继续严格按第 4 项推进，不跳项；第 5 项以后不提前实施。
- PR #175 当前 Open + Draft，head `a2996734d732ea1fb00b74645274ae0741444d7f`，base `code/permission-boundaries-20261129`，18 个改动文件必须参与审计。main 有任务生命周期的部分实现和 RUN-LIFECYCLE-01～22 测试标识，但不得将其概括为 PR #175 全部已覆盖。
- 本次读取 main ref：`ea9f4f267e630bfde088df7a527c8076875c49a8`；开放 PR 共 21 个，全部 Draft。精确清单见 ACCEPTANCE.md 第30节。该状态可能随仓库变化，后续每轮先刷新 GitHub 实际状态。
- 本次只同步 ACCEPTANCE.md、PROJECT-HANDOFF-2026-11-30.md、PROJECT-MEMORY.md 三份记录；没有改代码、没有解冻或合并 PR、没有生产部署。


## 2026-12-01 去重记录：PR #203

- PR #203 的自动化令牌功能已经完整存在于 main：Worker 管理路由与 omcron_ 认证限制、前端生成/复制/撤销、专属 Preview Worker host 校验、automation-token 测试均已覆盖；测试文件 blob SHA 与 main 完全一致。
- PR #203 分支落后 main 776 commits，无独有功能；其项目记忆改动带有过期状态。已关闭为未合并重复项，不能把此举误解为移除自动化令牌功能。
- 开放 PR 数量从 21 降为 20；其余 PR 仍全部参与素材审计。
- docs commit `6d56b68707926e2dc84cf893b17e7892234ccfa1` 的 test-project Run `46520220977`：664/664 Node pass、0 fail、0 skipped；Build success。Preview/Playwright/GitHub lifecycle/Workbench E2E skipped。


## 2026-12-01 阶段重启执行状态

- 统一基线：main `8cc5c063f2955a1d74b5a24dc486deaed86c18fb`；工作分支 `restart/phase2-roadmap-20261201`。阶段章程和硬约束审计已复制到重启分支，避免路线只存在于素材分支。
- 第 1–3 项已用 Node/Build 与真实 Cloudflare Worker E2E 证据验证；核心 run：`46521259563`（664/664）与 `46544682773`（success）。
- 真实 E2E 证明：项目上下文先于 Agent 任务生成；自动调试在真实失败注入后修复并重跑通过；主页 Code Mode 请求进入项目 Agent；Workbench 后端文件保存/回读/验证/丢弃成功。
- 第 4 项还缺移动端 UI/Playwright 验收；不能把后端 API 成功扩大成手机编辑器完成。
- E2E 发现的 task_id 漏传仅修复测试脚本；没有削弱 Worker 身份绑定。隔离 Worker、DO、任务分支和触发分支均清理成功；main 未变。
- 继续严格按第 4 项推进，不跳项；第 5 项以后不提前实施。


## 2026-12-01 第 4–5 项状态

- 第 4 项编辑器：已有主线实现；历史四配置 Playwright 44/44 通过，真实 Worker 后端保存/回读/验证/丢弃通过。实体设备验收未做。
- 第 5 项偏好：KV/API/授权/敏感信息拒绝/长度边界/提示注入的 P2-PREF-001～009 均通过。PR #153 是 main 的祖先（ahead=0、behind=343），已关闭为重复项，分支保留。
- 偏好 UI 的失败是 Playwright fixture 未 mock `/api/automation-token` 和 `/api/location`，合成 token 访问真实 Worker 得到 401；截图确认登录失效遮罩重开。已在重启分支添加成功响应 fixture，需完整 CI 复验。
- 项目全景行为测试 P2-OVERVIEW-008/009 已加入重启分支，覆盖“先持久化再调用模型”和概览/KV 失败时 fail-closed。
- main 未改，生产未部署；继续按 14 项顺序，先完成第 5 项 UI 验收再推进第 6 项。


## 2026-12-01 PR #215 最新验证

- test-project run `46548623753` 成功：666/666 tests，0 failed；Build 与四套 Playwright（iPhone 14 Chromium、iPhone 14 WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit）通过。
- P2-OVERVIEW-008/009、P2-PREF-001～009 通过。
- 真实 GitHub API merge transaction / CAS E2E 通过，main SHA 保持不变，临时分支已清理。
- Preview dispatch run `46548647124` 成功。
- PR #215 尚未合并、未生产部署；改动未触碰 worker.js。

## 2026-12-01 PR #215 合并与路线进度

- PR #215 已合并，merge commit 4ffafc3bef1646d972048190d4a9bda13f3bb8b0；PR head 6586bdd0a14a07d24c440566470e8056adc4adf6。
- PR head run 46553352775：666/666 Node tests、Build、四套移动端 Playwright、GitHub lifecycle E2E、Workbench merge transaction E2E 全部成功；branch preview dispatch 46553409949 成功。
- 合并后 main run 46557515508 的 Node tests/Build 成功；push 事件下其他 E2E 为 skipped，不能算通过。合并后 Pages Preview 成功；无生产部署。
- 第 1～5 项已有代码和证据：项目全景任务前读取、自动调试失败修复闭环、Code Mode 项目 Agent、文件编辑器后端与移动端 UI、个人偏好读取/API/UI。细节以 PHASE-2-WORKBENCH-CHARTER.md 与 ACCEPTANCE.md 为准。
- 第 6 项编辑器补全已存在 API、前端交互和专属测试；正式验收尚未完成，先核验上下文相关性、建议预览、接受门禁和 diff，不重复造轮子。
- diag-report run 46557515334 自动推送 86b337b，只更新 diag/report.txt。
- Cloudflare Workers Build 外部 check 在 PR head 长时间 pending，未标记通过；项目自有验证均通过，PR 已合并。

## 仓库统一工作规则（当前有效）

所有功能项固定按以下顺序执行，禁止重复造轮子、重复验收或长期停留在已通过事项：
1. 检查历史验收记录：先查 `ACCEPTANCE.md`、交接文档、历史 PR/Actions 结果，提取已有实现、测试证据、失败原因和未完成边界。
2. 检查 main 实现：确认主支已有代码、入口、测试和文档，避免重复实现。
3. 检查所有相关 PR/分支：比较文件差异与提交关系，识别可复用实现、重复实现、冲突和仍有效的任务级限制；同一改动只整合一次。
1. 检查历史验收记录：先查 `ACCEPTANCE.md`、交接文档、历史 PR/Actions 结果，提取已有实现、测试证据、失败原因和未完成边界。
2. 检查 main 实现：确认主支已有代码、入口、测试和文档，避免重复实现。
3. 检查所有相关 PR/分支：比较文件差异与提交关系，识别可复用实现、重复实现、冲突和仍有效的任务级限制；同一改动只整合一次。
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 验证通过后及时整合：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验证通过的独有成果应及时整合到指定工作主线，不因历史 Draft/冻结标签而搁置；合并 main 按当轮用户指令与仓库门禁执行，生产部署另行授权。
6. 更新交接文档：工作分支整合后记录目标工作主线和整合 SHA；如合并 main，再核对 main 合并提交和状态；如生产发布，再记录独立发布证据。将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。PR 流程状态不因本规则自动改变；整合前仍须核对范围、最新 head 和测试结果。


## 2026-12-03 — 第 2 项结构化输出契约已合并 main

- **状态：完成并已合并。** PR #376 已于 2026-12-02T19:57:08Z squash merge；main merge SHA：`5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`；PR head：`ba5311cfa6488559b7137dfd1e31e21474a19be3`。
- 代码验收 head `d8f6b80d5d6628e3c70f151e66e72505f39a6d76` 的 PR 事件 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) success：21 个主要步骤全部通过，包括 Node tests、Build、Pages Preview、Chromium readiness、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、secret canary、GitHub branch/PR lifecycle E2E 和 Workbench merge transaction E2E。
- 合并前最后一个提交 `ba5311c` 仅改动 9 个 Markdown 文件，没有改动源码或测试实现。该 head 的分支预览 Run [46956344429](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956344429) success：763/763 Node tests、Build、独立 Pages Preview HTTP 200、Playwright readiness 连续两次通过；预览：`https://82a0f70c.zhineng-et5.pages.dev/`。
- 因 `ba5311c` 相对完整 E2E 验收 head `d8f6b80` 的差异严格限于 Markdown 文档，四设备、GitHub lifecycle 与 Workbench merge transaction 证据仍适用于相同源码。针对文档提交自动启动的重复 PR E2E Run [46956306843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956306843) 在合并时仍处于 in_progress；不把它记为通过，也不让这次重复运行阻止已完成源码项进入 main。
- **已整合的结构化契约范围：** Task Manifest（Stage 1，PR #367）已在 main；本次 PR #376 完成 Edit Proposal、Versioned Verification Result、Delivery Evidence、Agent Tool Definition / tool_choice / Tool Call schema 及其持久化/调用路径约束。没有另建模型列表或引入新框架。
- **外部检查说明：** Cloudflare Workers Builds check 在 `d8f6b80` 和文档提交 `ba5311c` 上均显示 failure，Cloudflare GitHub App 摘要只给出 Build ID、无 annotations/失败原因；它不是仓库 test-project 的 Build 步骤，也不在当前读取到的 main ruleset 必需检查列表中。未把它伪报为通过；仓库自身 Build、Pages Preview 与完整 PR E2E 均有独立成功证据。
- 本次合并只表示代码进入 main；不记录为已手动执行 Worker 生产部署。合并后的主支 Actions/Cloudflare 自动部署状态需按实际结果另行记录。

**防重复规则：** 本项已销项。后续只在发现新的、可复现的真实缺口时重开，不重复实现、不重复跑已完成验收；下一项开始前先检查本清单、main 和相关 PR。


### 合并后主支验证补充（2026-12-03）
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 验证通过后及时整合：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验证通过的独有成果应及时整合到指定工作主线，不因历史 Draft/冻结标签而搁置；合并 main 按当轮用户指令与仓库门禁执行，生产部署另行授权。
6. 更新交接文档：工作分支整合后记录目标工作主线和整合 SHA；如合并 main，再核对 main 合并提交和状态；如生产发布，再记录独立发布证据。将完成清单、证据链接、未完成项及下一项同步到权威文档。
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 验证通过后及时整合：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验证通过的独有成果应及时整合到指定工作主线，不因历史 Draft/冻结标签而搁置；合并 main 按当轮用户指令与仓库门禁执行，生产部署另行授权。
6. 更新交接文档：工作分支整合后记录目标工作主线和整合 SHA；如合并 main，再核对 main 合并提交和状态；如生产发布，再记录独立发布证据。将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。PR 流程状态不因本规则自动改变；整合前仍须核对范围、最新 head 和测试结果。


## 2026-12-03 — 第 2 项结构化输出契约已合并 main

- **状态：完成并已合并。** PR #376 已于 2026-12-02T19:57:08Z squash merge；main merge SHA：`5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`；PR head：`ba5311cfa6488559b7137dfd1e31e21474a19be3`。
- 代码验收 head `d8f6b80d5d6628e3c70f151e66e72505f39a6d76` 的 PR 事件 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) success：21 个主要步骤全部通过，包括 Node tests、Build、Pages Preview、Chromium readiness、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、secret canary、GitHub branch/PR lifecycle E2E 和 Workbench merge transaction E2E。
- 合并前最后一个提交 `ba5311c` 仅改动 9 个 Markdown 文件，没有改动源码或测试实现。该 head 的分支预览 Run [46956344429](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956344429) success：763/763 Node tests、Build、独立 Pages Preview HTTP 200、Playwright readiness 连续两次通过；预览：`https://82a0f70c.zhineng-et5.pages.dev/`。
- 因 `ba5311c` 相对完整 E2E 验收 head `d8f6b80` 的差异严格限于 Markdown 文档，四设备、GitHub lifecycle 与 Workbench merge transaction 证据仍适用于相同源码。针对文档提交自动启动的重复 PR E2E Run [46956306843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956306843) 在合并时仍处于 in_progress；不把它记为通过，也不让这次重复运行阻止已完成源码项进入 main。
- **已整合的结构化契约范围：** Task Manifest（Stage 1，PR #367）已在 main；本次 PR #376 完成 Edit Proposal、Versioned Verification Result、Delivery Evidence、Agent Tool Definition / tool_choice / Tool Call schema 及其持久化/调用路径约束。没有另建模型列表或引入新框架。
- **外部检查说明：** Cloudflare Workers Builds check 在 `d8f6b80` 和文档提交 `ba5311c` 上均显示 failure，Cloudflare GitHub App 摘要只给出 Build ID、无 annotations/失败原因；它不是仓库 test-project 的 Build 步骤，也不在当前读取到的 main ruleset 必需检查列表中。未把它伪报为通过；仓库自身 Build、Pages Preview 与完整 PR E2E 均有独立成功证据。
- 本次合并只表示代码进入 main；不记录为已手动执行 Worker 生产部署。合并后的主支 Actions/Cloudflare 自动部署状态需按实际结果另行记录。

**防重复规则：** 本项已销项。后续只在发现新的、可复现的真实缺口时重开，不重复实现、不重复跑已完成验收；下一项开始前先检查本清单、main 和相关 PR。


### 合并后主支验证补充（2026-12-03）

- 合并 SHA `5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`：Cloudflare Pages check success（预览 `https://1fe18201.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `cfb351f1-5d51-4077-a1f7-b344427cd762`，Version ID `f77f5abc-879a-4f4b-ba0d-99d4433215f5`。
- 合并后交接文档提交 `1c5a2a8df7b9bb54de1dffdcd69dbc1bbc271343` 的 main push test-project Run [46958170058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46958170058) success：763/763 Node tests、0 fail、0 skipped；Build checks success；secret canary 扫描 11 个输出文件通过。该 push 事件不执行 PR-only 四设备与 GitHub lifecycle/Workbench transaction E2E；这些 E2E 已由 PR head `d8f6b80` 的 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) 完整通过。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。PR 流程状态不因本规则自动改变；整合前仍须核对范围、最新 head 和测试结果。
6. 更新交接文档：工作分支整合后记录目标工作主线和整合 SHA；如合并 main，再核对 main 合并提交和状态；如生产发布，再记录独立发布证据。将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。PR 流程状态不因本规则自动改变；整合前仍须核对范围、最新 head 和测试结果。


## 2026-12-03 — 第 2 项结构化输出契约已合并 main

- **状态：完成并已合并。** PR #376 已于 2026-12-02T19:57:08Z squash merge；main merge SHA：`5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`；PR head：`ba5311cfa6488559b7137dfd1e31e21474a19be3`。
- 代码验收 head `d8f6b80d5d6628e3c70f151e66e72505f39a6d76` 的 PR 事件 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) success：21 个主要步骤全部通过，包括 Node tests、Build、Pages Preview、Chromium readiness、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、secret canary、GitHub branch/PR lifecycle E2E 和 Workbench merge transaction E2E。
- 合并前最后一个提交 `ba5311c` 仅改动 9 个 Markdown 文件，没有改动源码或测试实现。该 head 的分支预览 Run [46956344429](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956344429) success：763/763 Node tests、Build、独立 Pages Preview HTTP 200、Playwright readiness 连续两次通过；预览：`https://82a0f70c.zhineng-et5.pages.dev/`。
- 因 `ba5311c` 相对完整 E2E 验收 head `d8f6b80` 的差异严格限于 Markdown 文档，四设备、GitHub lifecycle 与 Workbench merge transaction 证据仍适用于相同源码。针对文档提交自动启动的重复 PR E2E Run [46956306843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956306843) 在合并时仍处于 in_progress；不把它记为通过，也不让这次重复运行阻止已完成源码项进入 main。
- **已整合的结构化契约范围：** Task Manifest（Stage 1，PR #367）已在 main；本次 PR #376 完成 Edit Proposal、Versioned Verification Result、Delivery Evidence、Agent Tool Definition / tool_choice / Tool Call schema 及其持久化/调用路径约束。没有另建模型列表或引入新框架。
- **外部检查说明：** Cloudflare Workers Builds check 在 `d8f6b80` 和文档提交 `ba5311c` 上均显示 failure，Cloudflare GitHub App 摘要只给出 Build ID、无 annotations/失败原因；它不是仓库 test-project 的 Build 步骤，也不在当前读取到的 main ruleset 必需检查列表中。未把它伪报为通过；仓库自身 Build、Pages Preview 与完整 PR E2E 均有独立成功证据。
- 本次合并只表示代码进入 main；不记录为已手动执行 Worker 生产部署。合并后的主支 Actions/Cloudflare 自动部署状态需按实际结果另行记录。

**防重复规则：** 本项已销项。后续只在发现新的、可复现的真实缺口时重开，不重复实现、不重复跑已完成验收；下一项开始前先检查本清单、main 和相关 PR。


### 合并后主支验证补充（2026-12-03）

- 合并 SHA `5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`：Cloudflare Pages check success（预览 `https://1fe18201.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `cfb351f1-5d51-4077-a1f7-b344427cd762`，Version ID `f77f5abc-879a-4f4b-ba0d-99d4433215f5`。
- 合并后交接文档提交 `1c5a2a8df7b9bb54de1dffdcd69dbc1bbc271343` 的 main push test-project Run [46958170058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46958170058) success：763/763 Node tests、0 fail、0 skipped；Build checks success；secret canary 扫描 11 个输出文件通过。该 push 事件不执行 PR-only 四设备与 GitHub lifecycle/Workbench transaction E2E；这些 E2E 已由 PR head `d8f6b80` 的 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) 完整通过。
- 同一交接文档提交 `1c5a2a8`：Cloudflare Pages check success（`https://addda698.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `b1f116f5-805a-4db9-8c04-344c1b6cf9ea`，Version ID `73083b41-a570-423f-ae46-03283d8905b1`。
- 以上记录区分 PR 完整 E2E、main push Node/Build 与 Cloudflare 构建检查；不把 push 事件下 skipped 的设备测试写成 passed，也不把 Pages 预览 URL 当作生产健康探测。


## 2026-12-03 — 第 2 项结构化输出契约已合并 main

- **状态：完成并已合并。** PR #376 已于 2026-12-02T19:57:08Z squash merge；main merge SHA：`5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`；PR head：`ba5311cfa6488559b7137dfd1e31e21474a19be3`。
- 代码验收 head `d8f6b80d5d6628e3c70f151e66e72505f39a6d76` 的 PR 事件 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) success：21 个主要步骤全部通过，包括 Node tests、Build、Pages Preview、Chromium readiness、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、secret canary、GitHub branch/PR lifecycle E2E 和 Workbench merge transaction E2E。
- 合并前最后一个提交 `ba5311c` 仅改动 9 个 Markdown 文件，没有改动源码或测试实现。该 head 的分支预览 Run [46956344429](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956344429) success：763/763 Node tests、Build、独立 Pages Preview HTTP 200、Playwright readiness 连续两次通过；预览：`https://82a0f70c.zhineng-et5.pages.dev/`。
- 因 `ba5311c` 相对完整 E2E 验收 head `d8f6b80` 的差异严格限于 Markdown 文档，四设备、GitHub lifecycle 与 Workbench merge transaction 证据仍适用于相同源码。针对文档提交自动启动的重复 PR E2E Run [46956306843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46956306843) 在合并时仍处于 in_progress；不把它记为通过，也不让这次重复运行阻止已完成源码项进入 main。
- **已整合的结构化契约范围：** Task Manifest（Stage 1，PR #367）已在 main；本次 PR #376 完成 Edit Proposal、Versioned Verification Result、Delivery Evidence、Agent Tool Definition / tool_choice / Tool Call schema 及其持久化/调用路径约束。没有另建模型列表或引入新框架。
- **外部检查说明：** Cloudflare Workers Builds check 在 `d8f6b80` 和文档提交 `ba5311c` 上均显示 failure，Cloudflare GitHub App 摘要只给出 Build ID、无 annotations/失败原因；它不是仓库 test-project 的 Build 步骤，也不在当前读取到的 main ruleset 必需检查列表中。未把它伪报为通过；仓库自身 Build、Pages Preview 与完整 PR E2E 均有独立成功证据。
- 本次合并只表示代码进入 main；不记录为已手动执行 Worker 生产部署。合并后的主支 Actions/Cloudflare 自动部署状态需按实际结果另行记录。

**防重复规则：** 本项已销项。后续只在发现新的、可复现的真实缺口时重开，不重复实现、不重复跑已完成验收；下一项开始前先检查本清单、main 和相关 PR。


### 合并后主支验证补充（2026-12-03）

- 合并 SHA `5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`：Cloudflare Pages check success（预览 `https://1fe18201.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `cfb351f1-5d51-4077-a1f7-b344427cd762`，Version ID `f77f5abc-879a-4f4b-ba0d-99d4433215f5`。
- 合并后交接文档提交 `1c5a2a8df7b9bb54de1dffdcd69dbc1bbc271343` 的 main push test-project Run [46958170058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46958170058) success：763/763 Node tests、0 fail、0 skipped；Build checks success；secret canary 扫描 11 个输出文件通过。该 push 事件不执行 PR-only 四设备与 GitHub lifecycle/Workbench transaction E2E；这些 E2E 已由 PR head `d8f6b80` 的 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) 完整通过。
- 同一交接文档提交 `1c5a2a8`：Cloudflare Pages check success（`https://addda698.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `b1f116f5-805a-4db9-8c04-344c1b6cf9ea`，Version ID `73083b41-a570-423f-ae46-03283d8905b1`。
- 以上记录区分 PR 完整 E2E、main push Node/Build 与 Cloudflare 构建检查；不把 push 事件下 skipped 的设备测试写成 passed，也不把 Pages 预览 URL 当作生产健康探测。


### 合并后主支验证补充（2026-12-03）

- 合并 SHA `5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`：Cloudflare Pages check success（预览 `https://1fe18201.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `cfb351f1-5d51-4077-a1f7-b344427cd762`，Version ID `f77f5abc-879a-4f4b-ba0d-99d4433215f5`。
- 合并后交接文档提交 `1c5a2a8df7b9bb54de1dffdcd69dbc1bbc271343` 的 main push test-project Run [46958170058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46958170058) success：763/763 Node tests、0 fail、0 skipped；Build checks success；secret canary 扫描 11 个输出文件通过。该 push 事件不执行 PR-only 四设备与 GitHub lifecycle/Workbench transaction E2E；这些 E2E 已由 PR head `d8f6b80` 的 Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) 完整通过。
- 同一交接文档提交 `1c5a2a8`：Cloudflare Pages check success（`https://addda698.zhineng-et5.pages.dev`）；Cloudflare Workers Builds check success，Build ID `b1f116f5-805a-4db9-8c04-344c1b6cf9ea`，Version ID `73083b41-a570-423f-ae46-03283d8905b1`。
- 以上记录区分 PR 完整 E2E、main push Node/Build 与 Cloudflare 构建检查；不把 push 事件下 skipped 的设备测试写成 passed，也不把 Pages 预览 URL 当作生产健康探测。

---



---

## Historical snapshot (2026-12-03; superseded by GLOBAL-PRODUCT-ARCHITECTURE.md and the P0–P7 roadmap)

聚合体长期定位调整为 **Agent 世界的 Git + GitHub Protocol Layer**：让不同开发者、模型和 Runtime 的 Agent 能被描述、发现、授权、调用、协作与验证。执行原则是 **短期做标准、中期做协作、长期形成开放 Agent Network**，而不是先建 Agent 商店。

Historical five-stage reference (2026-12-03; superseded): the following sequence is retained only as a dated technical discussion. It is not an active product strategy, priority sequence or acceptance plan. The only current priority sequence is P0–P7 in [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md); product decisions are owned by [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md):
1. Agent Manifest 与 Capability Schema：统一身份、版本、能力、权限、输入输出和 Runtime 描述。
2. Agent Registry：先做注册、版本与能力发现，不做 Marketplace。
3. Agent-to-Agent：打通跨实现身份识别、授权、任务调用、生命周期、交接和结构化结果。
4. Agent Scheduler：在真实 A2A 交接成立后再做依赖规划、资源分配、并发与恢复。
5. Agent Network 生态：最后再评估发布市场、信誉、跨组织和商业化。

**ACP（Agent Collaboration Protocol）暂定为聚合体协作协议工作名称，不视为已发布标准。** 先调研并兼容现有协议与数据模型，再决定哪些跨 Agent 身份、能力、授权、任务生命周期和信任治理缺口值得由 ACP 定义；不得仅定义消息 JSON 就宣称互操作完成。

验收必须包含至少两个独立实现、不同模型或不同 Runtime 的 Agent，通过公开协议完成授权后的真实任务交接。聚合体内部两个自有 Agent 互调只能算内部集成测试。Marketplace、10,000 注册 Agent 和高并发规模化均为长期目标，不是当前阶段的功能承诺。

Historical strategy note only: the current product layers and P7 developer ecosystem are defined by GLOBAL-PRODUCT-ARCHITECTURE.md; the only active sequence is P0–P7 in AI-TEAM-ROADMAP.md. Do not apply this superseded 2026-12-03 deferral of Agent Store.


---

## Historical snapshot (2026-12-03; superseded by GLOBAL-PRODUCT-ARCHITECTURE.md 2026-12-06): prior AI Team / Agent Infrastructure terminology

> The following dated text records an earlier framing only. Current product terminology is: Total Agent is the single product master gate; AgentOS is one Agent's cognitive kernel; the eight modules are technical capabilities; P0–P7 are build priorities. Do not use this historical snapshot to redefine current product layers or roadmap.

## Historical snapshot (2026-12-03; superseded product hierarchy)（历史快照）

**Historical decision snapshot, superseded by the user-confirmed 2026-12-06 P0–P7 final vision.** The older statements below that defer Agent Store/Marketplace, limit the route to P0–P5, or position Agent Infrastructure as the primary near-term product are retained only as historical context. The current final destination includes P7 third-party Agent publishing and the Agent Store; the current sequence is defined only in AI-TEAM-ROADMAP.md.

**聚合体当前主产品是 Total Agent Orchestration：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

**Historical route snapshot (2026-12-03; superseded):** the P0–P5 sequence in this paragraph is retained only as historical context. The current and only roadmap is P0–P7 in [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md); P7 includes third-party Agent publishing and the Agent Store final vision.

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

Historical handoff instruction superseded: new conversations must follow GLOBAL-PRODUCT-ARCHITECTURE.md and the sole P0–P7 sequence in AI-TEAM-ROADMAP.md; this old five-stage strategy is not current.

Historical handoff note superseded: current product decisions belong to GLOBAL-PRODUCT-ARCHITECTURE.md and current priorities belong exclusively to AI-TEAM-ROADMAP.md (P0–P7).规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


## 2026-12-03 产品记忆补充：Tool Hub

聚合体 AI Team 配套建设 **Tool Hub（开源工具中心）**，用于发现、下载、安装、连接、授权、启停、升级和卸载团队工具。它是 Universal Agent Engine / Total Agent 的 P3 工具供给与治理能力，不是独立产品，也不替代既定 P7 Agent Developer Ecosystem。必须复用仓库已有 MCP/Connector/Tool Registry/权限/Runtime 能力，先完成 H0 盘点再实现。

永久边界：下载不等于信任；安装不等于授权；连接成功不等于允许所有 Agent 调用。目录条目要标注来源、许可证、版本、兼容性、依赖和权限；默认拒绝、最小权限、隔离执行、凭据安全注入、可撤权/卸载/回滚；高风险写入、删除、Shell、部署和外部副作用需要审批。不得因“开源”或进入目录而自动信任任意代码。

唯一详细路线与验收标准：[TOOL-HUB-ROADMAP.md](./TOOL-HUB-ROADMAP.md)。当前仅为规划，H0 盘点及 H1-H3 均未验收。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

本文件涉及的产品/技术/验收内容统一服从 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的八大模块与分阶段路线：Total Agent Orchestration、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。Total Agent Orchestration 是当前产品主线；Agent Infrastructure 是由真实协作需求驱动的长期底层演进方向。

**状态纪律：** 核心架构属于目标规划，不代表相关功能已经实现或验收；各模块现状必须以 main 代码、测试、真实运行和 SHA/Actions 证据核实。安全治理从 P0 起横切所有模块。优先查历史验收、main 与现有 PR/分支，再补真实缺口；通过的改动及时合并，不重复造轮子，不改变 Workbench 14 项及既有硬约束分母。


---

## 2026-12-03 — 核心能力 H0 合并状态

- PR #377 已合并：共享认知上下文 `agentContextBuild()` 进入 main；PR #371 为 superseded，不独立搬运。
- PR #385 已合并：`fsToolPolicyCheck()` 与 `AGENT_TOOL_CAPABILITIES` 进入 main；最新 head Run `46999065895` required steps 全部成功，merge SHA `48baf5f27e503c0c17d0d221f81226b7070b38c3`。
- main 已具备工具调用 API/能力门禁，但不等于通用 Tool Hub 目录、安装器、连接管理与 Agent Registry 已实现。
- 当前路线仍以 Total Agent Orchestration 为主线；先完成 H0 全局去重盘点，再开展最小双 Agent/Runtime 协作闭环。不得重复搬运 #377/#385 已合并能力。


---

## 2026-12-03 — H0 开放 PR 去重与待办

- 已确认合并并复用：#377、#385、#389、#387、#298、#314、#367、#376、#333、#208、#32；#371 被 #377 替代。不得重复搬运。
- #355 旧分支的 Worker/UI 以 `task_manifest` 对象为请求契约，而 main 当前 API 使用 `task_objective` + `allowed_paths`；后端 Manifest 已由 #367 合并，当前真正待补是 UI 显式确认目标/路径，需按 main 契约最小实现。
- #319 仍 Draft，77 ahead / 54 behind；secret-canary scanner 与测试已由 #333 等进入 main，但 #319 最新 head 的全链路硬约束 #7 尚未完成核销，禁止整包合并或标记通过。
- #361 Owner-only production deploy gate 尚未进入 main，2 ahead / 36 behind，验证 pending；后续先基于最新 main 审查，并按独立授权门禁评估其生产发布保护能力。
- #355 旧分支的 Worker/UI 以 `task_manifest` 对象为请求契约，而 main 当前 API 使用 `task_objective` + `allowed_paths`；后端 Manifest 已由 #367 合并，当前真正待补是 UI 显式确认目标/路径，需按 main 契约最小实现。
- #319 仍 Draft，77 ahead / 54 behind；secret-canary scanner 与测试已由 #333 等进入 main，但 #319 最新 head 的全链路硬约束 #7 尚未完成核销，禁止整包合并或标记通过。
- #361 Owner-only production deploy gate 尚未进入 main，2 ahead / 36 behind，验证 pending；后续先基于最新 main 审查，并按独立授权门禁评估其生产发布保护能力。
- #363 是 Draft 只读健康诊断；#328/#324/#296 是明显落后的文档 PR。只提取仍有效且未记录的证据，不覆盖当前权威文档。
- H0 初盘/去重记录见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)；当前主线仍是 Total Agent Orchestration。


---

## 2026-12-04 — 接管测试验证：PR #415 全局安装冻结 workflow 解析修复

**当前行动线：** PR #415（分支 `e2e/workbench-installation-freeze-20261204`）把依赖安装从消费型 workflow 拆出到独立的 `.github/workflows/installation-environment-prepare.yml`，并要求 `vars.GLOBAL_INSTALLATION_FREEZE == 'false'` 才执行安装依赖的检查；变量缺失即冻结（fail-closed）。冻结时只输出 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE` 标记，不把安装依赖的检查报为通过。

**本轮发现并修复的缺口：** PR #415 新增的三个 workflow 文件中，内联 `run:` 标量包含 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: ...`（冒号后带空格），YAML 将其解析为 mapping，导致整个文件解析失败。GitHub 因此把 `verify-project.yml`、`cron-issue-agent.yml`、`installation-environment-prepare.yml` 判为 "workflow file issue"，生成 0s 失败 run 且不启动任何 job（证据 run：47212596291、47212593967、47212591624、47212338721、47212336468）。已将这三处内联 `run:` 改为块标量 `run: |`；提交 `434bfec`，已推送到 PR #415 分支。修复后 15 个 workflow 本地 YAML 校验全部通过，0 失败。

**测试验证（本轮实际执行，均可复现）：**
- 本地 `npm test`：**818 pass / 0 fail / 0 skipped**，约 14.6s（冻结不影响本地 Node 测试）。
- `npm run build`（`node --check` worker.js / studio.js / frontend/studio.js）：通过。
- 推送 `434bfec` 后 test-project run `47235743170`：`installation-freeze-status` 成功、`test` 按冻结设计跳过——与此前 0s 解析失败对比，证明 workflow 文件已能被 GitHub 正常加载。
- 按既定 Connector → PR #77 评论 → relay 链路调度 verify-project：relay run `47236384880` 成功（校验通过、dispatch 返回 HTTP 204）；verify-project run `47236395477`（request_id `agentos-yamlfix-434bfec`）成功，`installation-freeze-status` 成功、`install, test and build` 按冻结跳过。这是修复后 verify-project 能解析并执行的直接 CI 证据。
- `cron-issue-agent.yml` 与 `installation-environment-prepare.yml` 不在 relay 调度白名单内（按设计），未单独调度；其解析正确由本地 15/15 YAML 校验 + 推送后不再出现 0s "workflow file issue" run 共同证明。

**当前状态与边界（不得误报为通过）：**
- `GLOBAL_INSTALLATION_FREEZE` 当前非 `'false'`，冻结生效中；远程 CI 的安装依赖检查处于 BLOCKED，未运行，不计为通过。
- #363 是 Draft 只读健康诊断；#328/#324/#296 是明显落后的文档 PR。只提取仍有效且未记录的证据，不覆盖当前权威文档。
- H0 初盘/去重记录见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)；当前主线仍是 Total Agent Orchestration。


---

## 2026-12-04 — 接管测试验证：PR #415 全局安装冻结 workflow 解析修复

**当前行动线：** PR #415（分支 `e2e/workbench-installation-freeze-20261204`）把依赖安装从消费型 workflow 拆出到独立的 `.github/workflows/installation-environment-prepare.yml`，并要求 `vars.GLOBAL_INSTALLATION_FREEZE == 'false'` 才执行安装依赖的检查；变量缺失即冻结（fail-closed）。冻结时只输出 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE` 标记，不把安装依赖的检查报为通过。

**本轮发现并修复的缺口：** PR #415 新增的三个 workflow 文件中，内联 `run:` 标量包含 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: ...`（冒号后带空格），YAML 将其解析为 mapping，导致整个文件解析失败。GitHub 因此把 `verify-project.yml`、`cron-issue-agent.yml`、`installation-environment-prepare.yml` 判为 "workflow file issue"，生成 0s 失败 run 且不启动任何 job（证据 run：47212596291、47212593967、47212591624、47212338721、47212336468）。已将这三处内联 `run:` 改为块标量 `run: |`；提交 `434bfec`，已推送到 PR #415 分支。修复后 15 个 workflow 本地 YAML 校验全部通过，0 失败。

**测试验证（本轮实际执行，均可复现）：**
- 本地 `npm test`：**818 pass / 0 fail / 0 skipped**，约 14.6s（冻结不影响本地 Node 测试）。
- `npm run build`（`node --check` worker.js / studio.js / frontend/studio.js）：通过。
- 推送 `434bfec` 后 test-project run `47235743170`：`installation-freeze-status` 成功、`test` 按冻结设计跳过——与此前 0s 解析失败对比，证明 workflow 文件已能被 GitHub 正常加载。
- 按既定 Connector → PR #77 评论 → relay 链路调度 verify-project：relay run `47236384880` 成功（校验通过、dispatch 返回 HTTP 204）；verify-project run `47236395477`（request_id `agentos-yamlfix-434bfec`）成功，`installation-freeze-status` 成功、`install, test and build` 按冻结跳过。这是修复后 verify-project 能解析并执行的直接 CI 证据。
- `cron-issue-agent.yml` 与 `installation-environment-prepare.yml` 不在 relay 调度白名单内（按设计），未单独调度；其解析正确由本地 15/15 YAML 校验 + 推送后不再出现 0s "workflow file issue" run 共同证明。

**当前状态与边界（不得误报为通过）：**
- `GLOBAL_INSTALLATION_FREEZE` 当前非 `'false'`，冻结生效中；远程 CI 的安装依赖检查处于 BLOCKED，未运行，不计为通过。
- 818 项 Node 测试仅在本地执行通过；远程 CI 需关闭冻结（`vars.GLOBAL_INSTALLATION_FREEZE=false`，需仓库变量写权限，当前 integration token 无此权限，HTTP 403）后才能复跑。
- PR #415 仍 Open、未合并（mergeable=true）；main 未修改；无生产部署；未创建或修改 Cloudflare 生产资源。
- 早前两次 relay 失败（47223067859 校验未过、47223143933 dispatch API 失败）属实验性调度尝试；最新 relay `47236384880` 与 `47223940662` 均成功，relay 机制本身可用。

**历史下一步快照：** 当时计划依据仓库变量授权状态，经 relay 调度 test-project / verify-project 复跑远程 818 项 Node 测试 + build + 四设备 Playwright；该快照不构成当前任务门禁。当前继续按最新 main、PR head 和 Actions 证据推进成果回收与整合；合并 main 与生产部署分别按明确授权执行。
- 早前两次 relay 失败（47223067859 校验未过、47223143933 dispatch API 失败）属实验性调度尝试；最新 relay `47236384880` 与 `47223940662` 均成功，relay 机制本身可用。

**历史下一步快照：** 当时计划依据仓库变量授权状态，经 relay 调度 test-project / verify-project 复跑远程 818 项 Node 测试 + build + 四设备 Playwright；该快照不构成当前任务门禁。当前继续按最新 main、PR head 和 Actions 证据推进成果回收与整合；合并 main 与生产部署分别按明确授权执行。



## 2026-12-04 执行边界纠偏（覆盖本文中与之冲突的旧快照）

本节是当前有效规则；若本文较早章节仍写有“安装冻结期间只读”“禁止所有 Actions”“Build 可继续”或“Preview 一律受安装冻结阻断”等相反表述，以本节和仓库当前独立开关为准，并在后续维护中逐步清理旧快照。

1. **正常开发不冻结。** 可以继续读取、分析、编码、静态检查、提交、推送、创建/更新临时分支与 PR。安装冻结不等于代码只读，不等于禁止提交/推送/PR，也不等于禁止所有 GitHub Actions。
2. **避免浪费，不是禁止执行。** 不重复提交没有实质差异的改动，不对同一完整 SHA、同一测试范围反复启动相同验证；应复用可追溯且仍有效的成功证据。存在实质改动时正常提交；对受影响范围执行必要测试和 Actions。失败先读完整 Job/Step 日志，定位根因后集中修复，再做必要复验。不得把“去重”当成跳过真实回归的理由。
3. **安装冻结只禁止安装。** 禁止新增依赖、lockfile 变更、npm/pnpm/yarn 安装、浏览器/系统组件安装，以及会隐式执行这些安装的步骤。已有 Runner 工具、仓库缓存、浏览器缓存可直接使用时，允许运行无需安装的测试和验证。缺少工具且不允许安装时，只把依赖该工具的层级标记为 ENVIRONMENT_BLOCKED，其他可执行工作继续。
4. **Build 是独立开关。** 当前项目明确禁用 Build；不得运行 npm run build，不得擅自恢复 Build 或触发会执行 Build 的工作流。不能从安装冻结推导 Build 允许，也不能从 Build 禁用推导所有 Actions 禁止。
5. **Preview 与生产部署分开。** 隔离 Pages/Worker Preview 是正常开发验收能力，不是生产部署。已有 Wrangler、Playwright、浏览器缓存和所需凭据时，允许在临时分支部署隔离 Preview 并进行 HTTP/浏览器验证；安装冻结不应仅凭变量状态整体跳过 Preview。缺少实际工具/凭据/远程服务时，准确标记对应验收阻塞。生产部署仍需单独授权。
6. **测试分层与证据。** L1/L2 可执行测试不能被 L3/L4 环境阻塞；每层分别记录 PASS/FAIL/SKIPPED/BLOCKED/NOT RUN 和精确 SHA、Run、Job。Run 创建但 Jobs 为空不代表测试失败或通过，应先调查 workflow YAML/解析/触发条件；不得将空 Job Run 归类为代码测试失败。
7. **状态和历史证据必须准确。** 复用证据必须匹配完整 SHA、测试范围、清单和环境指纹；失败 Run 不写入 PASS 缓存。环境阻塞、外部服务不可用、代码断言失败、workflow 解析失败分别归因。旧交接记录只是历史快照，必须以当前 main、当前 PR head 和新鲜 Actions 证据校准。

固定节奏：先查历史验收与当前 main/PR → 找真实未完成项 → 一次性完成相关改动 → 针对性验证 → 失败读完整日志并定位 → 通过后及时合并并更新权威记录。不得因某个远程环境暂不可用而停止独立可推进的代码实现、架构整改、静态分析和本地逻辑工作。



## 2026-12-05 统一开发执行基线（高于本文旧快照）




## 2026-12-04 执行边界纠偏（覆盖本文中与之冲突的旧快照）

本节是当前有效规则；若本文较早章节仍写有“安装冻结期间只读”“禁止所有 Actions”“Build 可继续”或“Preview 一律受安装冻结阻断”等相反表述，以本节和仓库当前独立开关为准，并在后续维护中逐步清理旧快照。

1. **正常开发不冻结。** 可以继续读取、分析、编码、静态检查、提交、推送、创建/更新临时分支与 PR。安装冻结不等于代码只读，不等于禁止提交/推送/PR，也不等于禁止所有 GitHub Actions。
2. **避免浪费，不是禁止执行。** 不重复提交没有实质差异的改动，不对同一完整 SHA、同一测试范围反复启动相同验证；应复用可追溯且仍有效的成功证据。存在实质改动时正常提交；对受影响范围执行必要测试和 Actions。失败先读完整 Job/Step 日志，定位根因后集中修复，再做必要复验。不得把“去重”当成跳过真实回归的理由。
3. **安装冻结只禁止安装。** 禁止新增依赖、lockfile 变更、npm/pnpm/yarn 安装、浏览器/系统组件安装，以及会隐式执行这些安装的步骤。已有 Runner 工具、仓库缓存、浏览器缓存可直接使用时，允许运行无需安装的测试和验证。缺少工具且不允许安装时，只把依赖该工具的层级标记为 ENVIRONMENT_BLOCKED，其他可执行工作继续。
4. **Build 是独立开关。** 当前项目明确禁用 Build；不得运行 npm run build，不得擅自恢复 Build 或触发会执行 Build 的工作流。不能从安装冻结推导 Build 允许，也不能从 Build 禁用推导所有 Actions 禁止。
5. **Preview 与生产部署分开。** 隔离 Pages/Worker Preview 是正常开发验收能力，不是生产部署。已有 Wrangler、Playwright、浏览器缓存和所需凭据时，允许在临时分支部署隔离 Preview 并进行 HTTP/浏览器验证；安装冻结不应仅凭变量状态整体跳过 Preview。缺少实际工具/凭据/远程服务时，准确标记对应验收阻塞。生产部署仍需单独授权。
6. **测试分层与证据。** L1/L2 可执行测试不能被 L3/L4 环境阻塞；每层分别记录 PASS/FAIL/SKIPPED/BLOCKED/NOT RUN 和精确 SHA、Run、Job。Run 创建但 Jobs 为空不代表测试失败或通过，应先调查 workflow YAML/解析/触发条件；不得将空 Job Run 归类为代码测试失败。
7. **状态和历史证据必须准确。** 复用证据必须匹配完整 SHA、测试范围、清单和环境指纹；失败 Run 不写入 PASS 缓存。环境阻塞、外部服务不可用、代码断言失败、workflow 解析失败分别归因。旧交接记录只是历史快照，必须以当前 main、当前 PR head 和新鲜 Actions 证据校准。

固定节奏：先查历史验收与当前 main/PR → 找真实未完成项 → 一次性完成相关改动 → 针对性验证 → 失败读完整日志并定位 → 通过后及时合并并更新权威记录。不得因某个远程环境暂不可用而停止独立可推进的代码实现、架构整改、静态分析和本地逻辑工作。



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


## 2026-12-04 GitHub Actions 红叉整改结果

PR #431 已合并至 main（736ba97b33f962ff1d9cafa81278e0626d8eb853）。零 Job Run 根因是 test-project.yml 单行 YAML plain scalar 内含冒号+空格，现已改为块标量，并加入单测防回归。最终 Run 47380737283 / SHA c8af12f2bf08a3f688b6e3a8e66e1656443dbda0：L1/L2 PASS、L3 PASS、L4 按变更范围 SKIPPED，Build 未执行。执行边界认知已通过 PR #435 合并至 main（ac7bea979fcad622737719603011524b4c313d4a）。注意：PR #435 初始 Run 47379646458 使用旧 main workflow，曾误触发 npm run build；这不是 Build 恢复授权。当前 main test-project.yml 已不包含 Build。

PR #399 的历史红叉 47368872814 属于旧 SHA e3e97bad，已被后续提交覆盖。当前 head 1bb79749be402d4cab17a512ac4256078f405dce 的 Run 47384651827 已 success：L1/L2 PASS、L4 按非 UI 变更范围 SKIPPED；L3 Run 47383956951 在 SHA b2955737f4fec307bacc7ca887fe486733ea4b1f 上 PASS，之后到当前 head 的提交只调整测试、不改 worker.js，故 L3 证据仍适用。Build 未执行。在该记录时点 PR #399 为 Draft；第三项尚未完成，不得提前核销。Draft 状态不排除继续回收独有成果。PR #403 当前 head Run 47351840402 已成功；PR #418、#415 已合并，旧失败属于历史提交。
PR #431 已合并至 main（736ba97b33f962ff1d9cafa81278e0626d8eb853）。零 Job Run 根因是 test-project.yml 单行 YAML plain scalar 内含冒号+空格，现已改为块标量，并加入单测防回归。最终 Run 47380737283 / SHA c8af12f2bf08a3f688b6e3a8e66e1656443dbda0：L1/L2 PASS、L3 PASS、L4 按变更范围 SKIPPED，Build 未执行。执行边界认知已通过 PR #435 合并至 main（ac7bea979fcad622737719603011524b4c313d4a）。注意：PR #435 初始 Run 47379646458 使用旧 main workflow，曾误触发 npm run build；这不是 Build 恢复授权。当前 main test-project.yml 已不包含 Build。

PR #399 的历史红叉 47368872814 属于旧 SHA e3e97bad，已被后续提交覆盖。当前 head 1bb79749be402d4cab17a512ac4256078f405dce 的 Run 47384651827 已 success：L1/L2 PASS、L4 按非 UI 变更范围 SKIPPED；L3 Run 47383956951 在 SHA b2955737f4fec307bacc7ca887fe486733ea4b1f 上 PASS，之后到当前 head 的提交只调整测试、不改 worker.js，故 L3 证据仍适用。Build 未执行。在该记录时点 PR #399 为 Draft；第三项尚未完成，不得提前核销。Draft 状态不排除继续回收独有成果。PR #403 当前 head Run 47351840402 已成功；PR #418、#415 已合并，旧失败属于历史提交。


### Evidence precision note — PR #399 current validation

Run 47384651827 on code/test SHA 1bb79749be402d4cab17a512ac4256078f405dce executed 879 Node tests: **L1 879/879 PASS**. Planner output had L2_FILES=[]; therefore **L2 was NOT_REQUIRED / not selected**, not a separately executed PASS. L3 Run 47383956951 passed on SHA b2955737f4fec307bacc7ca887fe486733ea4b1f; subsequent commits through 1bb7974 changed tests only, not worker.js, so that L3 evidence remains applicable to the Worker code. L4 was skipped because the change set did not include UI/device paths. PR #399 remains Draft and item 3 is not closed.


## 2026-12-04 PR #399 最新 PR-event 验收（覆盖此前旧状态快照）

- 当前完整 PR head `fc09177dcc1e8f9491b9c2fab405141a456c2625` 的 PR Run `47385447871` 已 success。
- L1：879/879 PASS。L2_FILES=[]，因此 L2 为 NOT_REQUIRED（未单独执行，不得写成 L2 PASS）。L3：GitHub 生命周期与 Worker 合并 API E2E PASS。L4：因本次变更不涉及 UI/设备路径而 SKIPPED。
- 本次 PR Run 未执行 Build、依赖安装、隔离 Preview 或 Worker 部署。
- 早先 workflow_dispatch Run `47384651827` 是当前 PR-event 运行前的 fallback 记录；它只证明 L1 879/879 PASS，L2 未选取，L3/L4 未运行。当前 PR-event Run `47385447871` 才是当前完整 head 的 L1/L3 证据。
- PR #399 仍为 Draft；Workbench 第三项工具策略审计尚未完整核销。不得将当前范围测试成功等同于第三项完整验收。


## 2026-12-06 — 最终架构映射与避免返工的执行基线

权威跨架构台账：[ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)。新任务先从台账核对历史已核销成果和 G0/G1/G2 缺口，不重复实现 PR #377 共享认知上下文、PR #389 Feishu 身份映射、PR #385 已合并 Capability/Dify 门禁、Workbench Manifest/task lineage、既有模型池和 Actions/Preview 验收机制。上述能力只在原证据范围内标记可复用；未接入统一 Execution Context、UEAP、Policy、Audit Core、Workflow 或 Observability 的部分必须作为集成缺口继续推进。不得把文档同步视为代码整改完成，不改变既有验收分母。PR #399 的出网执行层分支在该记录时点为 Draft；Workbench 第三项仍未核销。该状态不构成成果回收或后续整合禁令。




### Evidence precision note — PR #399 current validation

Run 47384651827 on code/test SHA 1bb79749be402d4cab17a512ac4256078f405dce executed 879 Node tests: **L1 879/879 PASS**. Planner output had L2_FILES=[]; therefore **L2 was NOT_REQUIRED / not selected**, not a separately executed PASS. L3 Run 47383956951 passed on SHA b2955737f4fec307bacc7ca887fe486733ea4b1f; subsequent commits through 1bb7974 changed tests only, not worker.js, so that L3 evidence remains applicable to the Worker code. L4 was skipped because the change set did not include UI/device paths. PR #399 remains Draft and item 3 is not closed.


## 2026-12-04 PR #399 最新 PR-event 验收（覆盖此前旧状态快照）

- 当前完整 PR head `fc09177dcc1e8f9491b9c2fab405141a456c2625` 的 PR Run `47385447871` 已 success。
- L1：879/879 PASS。L2_FILES=[]，因此 L2 为 NOT_REQUIRED（未单独执行，不得写成 L2 PASS）。L3：GitHub 生命周期与 Worker 合并 API E2E PASS。L4：因本次变更不涉及 UI/设备路径而 SKIPPED。
- 本次 PR Run 未执行 Build、依赖安装、隔离 Preview 或 Worker 部署。
- 早先 workflow_dispatch Run `47384651827` 是当前 PR-event 运行前的 fallback 记录；它只证明 L1 879/879 PASS，L2 未选取，L3/L4 未运行。当前 PR-event Run `47385447871` 才是当前完整 head 的 L1/L3 证据。
- PR #399 仍为 Draft；Workbench 第三项工具策略审计尚未完整核销。不得将当前范围测试成功等同于第三项完整验收。


## 2026-12-06 — 最终架构映射与避免返工的执行基线

权威跨架构台账：[ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)。新任务先从台账核对历史已核销成果和 G0/G1/G2 缺口，不重复实现 PR #377 共享认知上下文、PR #389 Feishu 身份映射、PR #385 已合并 Capability/Dify 门禁、Workbench Manifest/task lineage、既有模型池和 Actions/Preview 验收机制。上述能力只在原证据范围内标记可复用；未接入统一 Execution Context、UEAP、Policy、Audit Core、Workflow 或 Observability 的部分必须作为集成缺口继续推进。不得把文档同步视为代码整改完成，不改变既有验收分母。PR #399 的出网执行层分支在该记录时点为 Draft；Workbench 第三项仍未核销。该状态不构成成果回收或后续整合禁令。
## 2026-12-06 — 最终架构映射与避免返工的执行基线

权威跨架构台账：[ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)。新任务先从台账核对历史已核销成果和 G0/G1/G2 缺口，不重复实现 PR #377 共享认知上下文、PR #389 Feishu 身份映射、PR #385 已合并 Capability/Dify 门禁、Workbench Manifest/task lineage、既有模型池和 Actions/Preview 验收机制。上述能力只在原证据范围内标记可复用；未接入统一 Execution Context、UEAP、Policy、Audit Core、Workflow 或 Observability 的部分必须作为集成缺口继续推进。不得把文档同步视为代码整改完成，不改变既有验收分母。PR #399 的出网执行层分支在该记录时点为 Draft；Workbench 第三项仍未核销。该状态不构成成果回收或后续整合禁令。


## 2026-12-06 产品核心认知更新：用户自有多品牌 AI 账户协作

聚合体的核心产品定位：用户登录/授权自己拥有或有权使用的不同品牌 AI 平台账户；聚合体在授权范围、Provider 条款和额度边界内，把这些 AI 组织成可分工、交接、互审、纠错和交付的团队。**不能把“多模型 API 路由”误当成“多品牌用户账户接入”，也不能把多个模型调用误当成真实多 Agent 协作。**

统一概念：Provider、ProviderAccount、AuthGrant、CredentialRef、Model、Agent、Runtime。账户归属由聚合体服务端认证身份决定；不信任请求体 user_id/account_id。逐 Provider 区分官方 OAuth/API、API Key、CLI/订阅认证和本地 Runtime；网页订阅不自动等于 API 权限。禁止抓取/复用 Cookie、网页会话或密码，禁止绕过供应商访问控制。凭据秘密只存受控 Secret/Credential Store，任务/事件只存非秘密引用。重要源码发现：Feishu fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时回退明文，不能复用作 AI 凭据存储；新凭据层必须强制加密、密钥版本化并 fail-closed。

Orchestrator 必须在同一用户授权账户集合内选择和回退，保留账户/授权/模型/Agent/task/correlation 关联与额度归因；跨 Provider handoff 仅传递最小必要且经过权限裁剪的上下文。跨用户账户串用、撤销后调用、未授权 fallback 和秘密泄露均为默认拒绝。

权威映射位于 ARCHITECTURE-VERIFIED-GAP-REGISTER.md 第 9 节；产品/验收契约位于 ACCEPTANCE.md 的 COG-PROVIDER-ACCOUNT-TEAM-20261206-001。本次是认知同步，不表示账户生命周期或 AI Team 真实协作已实现/核销。不得改变 Workbench、AgentOS UCK、Audit Core 既有验收分母。


源码证据基线：PR #667 base/main commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47。codeLLM() 约第 450 行使用环境级供应商 Key；fsLLMMsgs() 约第 8248 行使用全局模型计划；runWorkChat() 约第 9735 行是单 Agent 循环；Feishu fsUSeal() 约第 9326 行在 FEISHU_TOKEN_KEY 缺失时退回明文。后续 ProviderAccount 整改须先复核这些入口和调用者，不复制可明文降级的凭据存储实现。



## OpenAI 官方 ChatGPT 账户接入补充：Sign in with ChatGPT（SIWC）

OpenAI ChatGPT 账户登录必须纳入聚合体 Provider 官方接入矩阵，不能因为它不是通用 OpenAI API Platform OAuth 就将其遗漏。SIWC 有两个独立授权面：



## 2026-12-06 产品核心认知更新：用户自有多品牌 AI 账户协作

聚合体的核心产品定位：用户登录/授权自己拥有或有权使用的不同品牌 AI 平台账户；聚合体在授权范围、Provider 条款和额度边界内，把这些 AI 组织成可分工、交接、互审、纠错和交付的团队。**不能把“多模型 API 路由”误当成“多品牌用户账户接入”，也不能把多个模型调用误当成真实多 Agent 协作。**

统一概念：Provider、ProviderAccount、AuthGrant、CredentialRef、Model、Agent、Runtime。账户归属由聚合体服务端认证身份决定；不信任请求体 user_id/account_id。逐 Provider 区分官方 OAuth/API、API Key、CLI/订阅认证和本地 Runtime；网页订阅不自动等于 API 权限。禁止抓取/复用 Cookie、网页会话或密码，禁止绕过供应商访问控制。凭据秘密只存受控 Secret/Credential Store，任务/事件只存非秘密引用。重要源码发现：Feishu fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时回退明文，不能复用作 AI 凭据存储；新凭据层必须强制加密、密钥版本化并 fail-closed。

Orchestrator 必须在同一用户授权账户集合内选择和回退，保留账户/授权/模型/Agent/task/correlation 关联与额度归因；跨 Provider handoff 仅传递最小必要且经过权限裁剪的上下文。跨用户账户串用、撤销后调用、未授权 fallback 和秘密泄露均为默认拒绝。

权威映射位于 ARCHITECTURE-VERIFIED-GAP-REGISTER.md 第 9 节；产品/验收契约位于 ACCEPTANCE.md 的 COG-PROVIDER-ACCOUNT-TEAM-20261206-001。本次是认知同步，不表示账户生命周期或 AI Team 真实协作已实现/核销。不得改变 Workbench、AgentOS UCK、Audit Core 既有验收分母。


源码证据基线：PR #667 base/main commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47。codeLLM() 约第 450 行使用环境级供应商 Key；fsLLMMsgs() 约第 8248 行使用全局模型计划；runWorkChat() 约第 9735 行是单 Agent 循环；Feishu fsUSeal() 约第 9326 行在 FEISHU_TOKEN_KEY 缺失时退回明文。后续 ProviderAccount 整改须先复核这些入口和调用者，不复制可明文降级的凭据存储实现。



## OpenAI 官方 ChatGPT 账户接入补充：Sign in with ChatGPT（SIWC）

OpenAI ChatGPT 账户登录必须纳入聚合体 Provider 官方接入矩阵，不能因为它不是通用 OpenAI API Platform OAuth 就将其遗漏。SIWC 有两个独立授权面：

- **身份登录**：OIDC + PKCE，身份 scopes 为 `openid profile email`，用于验证 ChatGPT 身份和关联聚合体本地账户；不授予 ChatGPT 对话访问，也不授予通用 API 权限。
- **ChatGPT Plan Usage**：可选的独立 Responses API scope/consent，仅适用于符合资格的请求和用户额度；不能从身份登录或 Plus/Pro 订阅状态推断已获授权。

**强制运行与凭据边界：** SIWC access/refresh token 的持久化存储必须位于用户控制的本地环境；Plan Usage 请求必须由用户本地 Runtime 或仅由该用户控制的远程 Runtime 发出。禁止把 SIWC token 写入聚合体共享 Cloudflare Worker KV/DO、禁止云端共享代理/跨用户触发、额度池化/转移/转售/分享、账号轮换规避限额。用户后台自动化需明确授权。开源/本地集成路径不自动授权收费或远程托管 SaaS；后者须先取得 OpenAI 对应批准/资格。

**当前状态：** 官方 SIWC 能力已确认；聚合体身份登录和 Plan Usage 均尚未实现。现有 ProviderAccount API Key 路径继续并行，不得将 SIWC token 塞入 API Key credential store。代码整改必须由用户控制的 Local Runtime 持有 token，并通过受限任务桥接与云端 AgentOS 协作。

官方依据：
- https://developers.openai.com/siwc/quickstart
- https://developers.openai.com/siwc/token-sharing-open-source
- https://openai.com/policies/sign-in-with-chatgpt-terms/（2026-11-04 生效）


## Meta AI brand coverage and Meta Model API authorization boundary (2026-12-06)

Meta AI is included in the supported-brand inventory, with two distinct products/paths:

1. **Consumer Meta AI:** users access meta.ai and Meta apps with an existing Meta Account. Public official materials do not document a third-party OAuth grant for an external AgentOS to consume a user's Meta AI entitlement, saved history, or app session. Do not equate Facebook Login with Meta AI model authorization; do not collect passwords, scrape cookies, or reuse browser sessions.
2. **Meta Model API:** Meta separately offers a developer API for designated Meta models (including Muse Spark). It uses a Meta/Managed Account plus billing and API key; it is not the consumer Meta AI login/subscription.
3. **Terms gate:** Meta Model API Terms restrict key sharing and prohibit providing the Services/keys through a model aggregator, API gateway, proxy or similar service unless Meta expressly authorizes it in writing. Thus 聚合体 must not accept Meta Model API keys into the shared ProviderAccount/Gateway until written Meta authorization explicitly covers aggregator/gateway use.
4. Meta's AUP restricts automated agents that evade oversight or safeguards; any future approved integration must retain user authorization and human oversight.

**Current gap/status:** consumer Meta AI account connection and model access are not implemented; Meta Model API is officially documented but gated on written aggregator authorization. No Meta key/session is accepted by the current Gateway.

Official sources:
- https://ai.meta.com/meta-ai/assistant/
- https://dev.meta.ai/help
- https://dev.meta.ai/help/accounts-and-login/sign-up
- https://dev.meta.ai/legal/terms-of-service
- https://dev.meta.ai/legal/acceptable-use-policy


## 2026-12-06 Provider 多品牌接入范围同步

- 聚合体最终目标是用户自有多品牌 AI 账户协作；官方账号授权与用户自有 API Key 并行，不将任何一种设为唯一入口。
- 统一官方接入矩阵见 PR #721 的 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`。按 Provider/API surface 区分消费者账户、开发者 API Key、OAuth、订阅计划 Key、WIF、Local Runtime 和条款限制。
- 当前 PR #721 的十个 API-Key adapter entry 是代码层清单，不是十个模型所有者品牌或十家真实账户验收结果。OpenRouter 属聚合器；Groq/NVIDIA/Cerebras 属聚合/推理平台。Cerebras 真实账户/模型调用验收尚未完成。
- 下一批官方 API 文档候选：Alibaba Cloud Model Studio/Qwen、Cohere、MiniMax；Perplexity、Together AI、Fireworks AI、Cerebras、Moonshot/Kimi 仍需官方资料/条款核验。
- Google Gemini CLI OAuth 禁止第三方复用，Gemini Developer API Key 与 Vertex AI ADC（用户控制 Local Runtime）分开处理；OpenAI SIWC、Meta Model API、Anthropic Claude.ai session 限制也分别独立处理。不得把消费者订阅、开发者 API、服务账号/WIF、订阅 Key 和 Local Runtime 凭据互相推断。
- 本轮只是研究矩阵和架构文档更新；未启用新 Provider，未声称真实账户或端到端接入通过。下一项实施应先完成候选供应商的官方条款核验，再选一个独立 adapter 进入代码整改。


### 2026-12-06 Provider hosted Gateway terms gate

Do not treat Alibaba Cloud Model Studio/Qwen, Cohere or MiniMax as immediately implementable merely because official API keys and endpoints exist. Alibaba Model Studio terms restrict resale without written permission; Cohere's located public Terms prohibit timesharing/service-bureau use absent prior written permission (check current Subscription Agreement); MiniMax terms restrict sublicensing/distribution and transfer of paid entitlements absent written consent. The PR #721 matrix records source links. Keep shared hosted Gateway modes disabled until applicable terms and written authorization are verified. Local Runtime is a separate possible path, not a blanket exemption. No new Provider implementation/acceptance is claimed.


### Google Gemini authorization correction (2026-12-06)

Do not implement or reuse Google Gemini CLI Google-account OAuth in 聚合体. It is the Gemini Code Assist login, and Google's published terms prohibit third-party software/tools/services from directly accessing the Gemini Code Assist backend through this OAuth. The earlier "Google Gemini Developer API OAuth" claim was based on a misidentified Gemini cryptocurrency-exchange OAuth page and is false. Gemini Developer API uses the user's AI Studio API Key. Vertex AI ADC is a separate Google Cloud API surface, tied to the user's GCP project/IAM/billing; user ADC belongs in user-controlled Local Runtime. PR #721 now denies Gemini CLI OAuth and cloud-stored user ADC; see PACC-G0-056/057 (Actions verification pending).


### Google Gemini boundary verification (2026-12-06)

Google Gemini CLI OAuth must not be reused by third-party tools/services; Gemini Developer API uses API Key; Vertex AI user ADC is Local-Runtime-only. PR #721 code/test SHA `01ad177d764376d009bce61f8fe8329e9519a59a`, Run [47576252627](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576252627): L1 912/912 PASS including PACC-G0-056/057, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED. This is negative-guard verification, not real provider integration.


### Cerebras API-Key adapter and exact test evidence (2026-12-06)

PR #721 contains ten API-Key adapters; Cerebras is an inference platform, not a separate model-owning brand. Cerebras API uses Bearer auth, `/v1/models`, `/v1/chat/completions`, and `max_completion_tokens`. Current Gateway exposes text chat/model discovery only; function calling, streaming and multimodal are not exposed. Exact code/test SHA `d8113260b183fe43573f3938761bff5620e5b7d0`, Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628): L1 915/915 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. No live Cerebras key/model call. Google Gemini CLI OAuth remains prohibited for third-party tools; Vertex user ADC is Local-Runtime-only. Overall G0 remains OPEN.


### Z.ai / GLM Developer API — next direct model-brand candidate (2026-12-06)

Z.ai's official Terms of Use (last updated 2026-04-14) and Additional Terms for API Services expressly permit developers to integrate the API into customer applications/downstream systems for End Users. This is a promising direct model-brand API route, separate from consumer Z.ai chat login and the GLM Coding Plan.

However, the API Terms require the application developer to establish End User agreements and provide user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side; model outputs must not be used to train/optimize competing models; high-risk decision-making is prohibited. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official Standard API Quick Start documents `https://api.z.ai/api/paas/v4/chat/completions` with Bearer authentication. The published OpenAPI currently does not document a `GET /models` operation, while the existing ProviderAccount verifier expects model discovery. Therefore Z.ai remains disabled and unimplemented: the Additional API Terms also prohibit any use for decision-making activities, which may conflict with AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written clarification covering those exact agentic uses before considering it for AI Team. Separately, design a transparent verification strategy because no official GET /models operation is published and a chat probe may incur charges. Full source and status are in PR #721's `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### PR #667 architecture branch verification (2026-12-06)

Docs HEAD `5394f7ae1b5bc0668676d1159b769a1149593612`, Run [47578222061](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47578222061): L1 831/831 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. L3 cleaned disposable refs and left main SHA unchanged. This validates the docs branch's test scope and GitHub lifecycle, not real Provider credentials/model calls. PR #667 remains Draft.


### Z.ai AgentOS terms correction — 2026-12-06

The official Additional Terms for API Services include a broad prohibition on **any employment of Z.ai for decision-making activities**, in addition to the separately enumerated high-risk decision restrictions. This is a material fit issue for 聚合体: AgentOS may use a model to plan tasks, select tools, orchestrate executors, review outputs or recommend next actions. The terms do not define the phrase narrowly, and the general downstream-app integration grant does not clearly override this restriction.

**Architecture disposition:** Z.ai/GLM remains disabled and unimplemented in the shared ProviderAccount/Gateway and AI Team until Z.ai provides written clarification or express authorization covering these specific agentic uses. Do not treat the downstream integration grant alone as sufficient. Also retain the no-GET-/models gap: any future model verification probe may incur usage charges and must be clearly disclosed with explicit user confirmation.

Official source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional Terms for API Services, §1(f)(iv)); OpenAPI: https://docs.z.ai/openapi.json.


### Provider authorization correction — exact-SHA regression evidence (2026-12-06)

PR #721 code/test SHA `2766aa5e17a151f50ee239eb91d923b15c0a1121`, Actions Run [47578983456](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47578983456), overall SUCCESS:
- L1: 915/915 PASS, 0 failures; PACC-G0-050/051/052/053/054/055/056/057/058/059 and PACC-UI-010 passed.
- L2: NOT REQUIRED by impact selection.
- L3: PASS; GitHub lifecycle and Workbench merge transaction E2E passed, disposable refs cleaned, CAS race rejected safely, main SHA unchanged.
- L4: SKIPPED; no browser/device/real Cloudflare preview acceptance.
- Installation freeze: SUCCESS; no dependencies/browsers installed.

This verifies the Google Gemini CLI OAuth denial and Vertex ADC Local-Runtime boundary, along with existing OpenAI SIWC/Meta/Cerebras guards. It does not validate real Google/Cerebras accounts, SIWC Local Runtime, Meta authorization or overall G0. PR #721 remains Draft in this snapshot; its implementation had not yet been integrated into main or released to production. Subsequent commits on PR #721 are documentation-only; the current tested Worker/frontend/test blobs are unchanged. PR #667 itself is a separate documentation-only Draft and has no separate Actions acceptance.
- Installation freeze: SUCCESS; no dependencies/browsers installed.

This verifies the Google Gemini CLI OAuth denial and Vertex ADC Local-Runtime boundary, along with existing OpenAI SIWC/Meta/Cerebras guards. It does not validate real Google/Cerebras accounts, SIWC Local Runtime, Meta authorization or overall G0. PR #721 remains Draft in this snapshot; its implementation had not yet been integrated into main or released to production. Subsequent commits on PR #721 are documentation-only; the current tested Worker/frontend/test blobs are unchanged. PR #667 itself is a separate documentation-only Draft and has no separate Actions acceptance.


### Additional hosted BYOK terms findings — 2026-12-06

The PR #721 official capability matrix now records a terms review of four additional API providers:

- **Perplexity Sonar/Agent API:** its API Terms grant use inside Customer Applications for End Users, but the licence is non-sublicensable/non-transferable; Authorized User accounts cannot be made accessible to third parties and API keys are Perplexity Confidential Information. A hosted BYOK Gateway that stores and uses each end user's key needs written confirmation.
- **Together AI:** ToS updated 2026-05-19 prohibit using the Service to develop a competitive product and prohibit transferring/reselling/licensing the Service or offering it standalone; API keys are personal/non-transferable. A multi-provider AgentOS/Gateway needs express written permission.
- **Fireworks AI:** published terms limit use to personal/internal business purposes, make API keys personal/non-transferable and restrict service transfer/sublicensing/resale. Hosted multi-tenant BYOK requires applicable enterprise terms or written permission.
- **Moonshot/Kimi OpenPlatform:** terms positively grant API integration into Customer Applications and offering to End Users, but also prohibit potentially competitive applications and API-key transfer to/from/with third parties. Kimi API, Kimi Code and Kimi Membership are separate products; API region and key must match. Hosted BYOK custody/AgentOS use requires written clarification.

**Disposition:** these are documented API candidates, not enabled integrations. Do not infer permission for a third-party operated multi-tenant Gateway from OpenAI-compatible endpoints or API-key availability. The exact source URLs and clause details are in PR #721 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Superseding provider coverage verification — 2026-12-06

- **PR #721 implementation evidence:** code/test SHA `527f3682712a6aec4831d00e4cc9eccc334b87e1`; [Actions Run 47579368661](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579368661) overall SUCCESS. L1 915/915 PASS; L2 NOT REQUIRED; L3 PASS (GitHub lifecycle and Workbench merge transaction E2E, disposable refs cleaned, CAS conflict rejected, main unchanged); L4 SKIPPED; installation freeze SUCCESS. This supersedes the older PR #721 code/test SHA `2766aa5...` evidence.
- **PR #667 documentation evidence:** SHA `bb31f0e0a9d74ce081a853ef8849e6eb96eb4695`; [Actions Run 47579259257](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579259257) overall SUCCESS. L1 831/831 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED; installation freeze SUCCESS.
- Subsequent changes on PR #667 are documentation-only across architecture, product vision, AI Team roadmap, acceptance, memory and handoff files. No Worker/frontend/test implementation changed. The latest docs-only head has not received a separate Actions run.
- Neither PR was merged to main or deployed to production. These runs do not establish real Provider account acceptance or overall G0 completion.



### Additional hosted BYOK terms findings — 2026-12-06

The PR #721 official capability matrix now records a terms review of four additional API providers:

- **Perplexity Sonar/Agent API:** its API Terms grant use inside Customer Applications for End Users, but the licence is non-sublicensable/non-transferable; Authorized User accounts cannot be made accessible to third parties and API keys are Perplexity Confidential Information. A hosted BYOK Gateway that stores and uses each end user's key needs written confirmation.
- **Together AI:** ToS updated 2026-05-19 prohibit using the Service to develop a competitive product and prohibit transferring/reselling/licensing the Service or offering it standalone; API keys are personal/non-transferable. A multi-provider AgentOS/Gateway needs express written permission.
- **Fireworks AI:** published terms limit use to personal/internal business purposes, make API keys personal/non-transferable and restrict service transfer/sublicensing/resale. Hosted multi-tenant BYOK requires applicable enterprise terms or written permission.
- **Moonshot/Kimi OpenPlatform:** terms positively grant API integration into Customer Applications and offering to End Users, but also prohibit potentially competitive applications and API-key transfer to/from/with third parties. Kimi API, Kimi Code and Kimi Membership are separate products; API region and key must match. Hosted BYOK custody/AgentOS use requires written clarification.

**Disposition:** these are documented API candidates, not enabled integrations. Do not infer permission for a third-party operated multi-tenant Gateway from OpenAI-compatible endpoints or API-key availability. The exact source URLs and clause details are in PR #721 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Superseding provider coverage verification — 2026-12-06

- **PR #721 implementation evidence:** code/test SHA `527f3682712a6aec4831d00e4cc9eccc334b87e1`; [Actions Run 47579368661](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579368661) overall SUCCESS. L1 915/915 PASS; L2 NOT REQUIRED; L3 PASS (GitHub lifecycle and Workbench merge transaction E2E, disposable refs cleaned, CAS conflict rejected, main unchanged); L4 SKIPPED; installation freeze SUCCESS. This supersedes the older PR #721 code/test SHA `2766aa5...` evidence.
- **PR #667 documentation evidence:** SHA `bb31f0e0a9d74ce081a853ef8849e6eb96eb4695`; [Actions Run 47579259257](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579259257) overall SUCCESS. L1 831/831 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED; installation freeze SUCCESS.
- Subsequent changes on PR #667 are documentation-only across architecture, product vision, AI Team roadmap, acceptance, memory and handoff files. No Worker/frontend/test implementation changed. The latest docs-only head has not received a separate Actions run.
- Neither PR was merged to main or deployed to production. These runs do not establish real Provider account acceptance or overall G0 completion.


### Z.ai additional third-party-system restriction — 2026-12-06

A full read of Z.ai's official Terms (last updated 2026-04-14) shows an additional restriction: Additional API Terms §1(f)(x) prohibit access to or use of Z.ai services through unauthorized third-party software, plugins, add-ons or systems, while §1(a) allows integration into the developer's own applications/downstream systems. The terms do not clearly settle whether a third-party-operated hosted AgentOS/Gateway is an authorized integration. §1(f)(iv) also prohibits any employment for decision-making activities.

**Disposition:** keep Z.ai disabled until explicit written authorization covers the hosted third-party Gateway, each end user's own API key/account, and AgentOS planning, tool selection, orchestration and review. No Z.ai provider code, UI or model route is enabled.

Source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional API Terms §1(a), §1(f)(iv), §1(f)(x), §1(f)(xii)).


### Google Vertex AI Express Mode / API-key nuance — 2026-12-06

Google documents a Vertex AI Express Mode API-key path, but it is Preview/Pre-GA and intended for rapid prototyping/testing; Google's own API-key guide recommends ADC for production. Express Mode is a separate Google Cloud billing/quota surface, not Google AI Pro/Ultra consumer subscription usage, and does not provide customer-accessible Data Access audit logs. Standard Cloud API keys do not identify a principal; Vertex AI API-key use requiring IAM identity uses service-account-bound authorization keys, which are a distinct cloud workload principal. Production disposition: keep user ADC in user-controlled Local Runtime; treat service accounts/WIF as a separately administered cloud identity. Do not treat Express Mode keys as a production hosted Gateway OAuth alternative.

Sources: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview ; https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys ; https://docs.cloud.google.com/docs/authentication/api-keys.


## 2026-12-06 — 最终架构与审计映射权威入口

聚合体 P0–P7 最终架构、历史成果复用位置、集成缺口、AG-01～AG-10 逐项映射、ProviderAccount/Local Runtime 相关 PR 的依赖关系及验收标准，统一以 [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md) 为跨账本索引。新任务必须先定位其 P 阶段、AG 审计项、前置依赖、代码入口和既有验收证据，再实施真实缺口。该台账是映射，不是实现完成声明；任何状态以精确 SHA、代码、测试和真实运行证据为准。


## 2026-12-06 — Local Runtime partial execution status (supersedes prior no-bridge note)

PR #978 now has a partial local execution path: encrypted Ed25519 runtime identity and pending acknowledgement in vault; CLI `pair` with explicit `--account` selection; CLI `serve` with signed claim/ack and SIWC model execution; idempotent DO acknowledgements; lease/consent expiry and revocation cancellation events. Exact code/test SHA `6c5ef57d967d41edebaa3ee3f214a1345865f746`, Run #47588693227: L1 254/254, L2 723/723, L3 PASS, L4 ENVIRONMENT_BLOCKED (prepared Wrangler/Playwright cache absent; no install attempted; secret-canary scan passed), installation freeze SUCCESS.

Remaining: Workbench pairing UI; AgentOS/Model Gateway dispatch; UEAP task/project/correlation/agent-run binding; server-authoritative approvalRef/fingerprint; unified Audit Core/Evidence Ledger; lease heartbeat; process supervision/install/recovery; Google user ADC/Vertex; real Worker Preview/account/device acceptance. PR #978 remains Draft in this snapshot; mainline integration and production release were outside the recorded scope.
PR #978 now has a partial local execution path: encrypted Ed25519 runtime identity and pending acknowledgement in vault; CLI `pair` with explicit `--account` selection; CLI `serve` with signed claim/ack and SIWC model execution; idempotent DO acknowledgements; lease/consent expiry and revocation cancellation events. Exact code/test SHA `6c5ef57d967d41edebaa3ee3f214a1345865f746`, Run #47588693227: L1 254/254, L2 723/723, L3 PASS, L4 ENVIRONMENT_BLOCKED (prepared Wrangler/Playwright cache absent; no install attempted; secret-canary scan passed), installation freeze SUCCESS.

Remaining: Workbench pairing UI; AgentOS/Model Gateway dispatch; UEAP task/project/correlation/agent-run binding; server-authoritative approvalRef/fingerprint; unified Audit Core/Evidence Ledger; lease heartbeat; process supervision/install/recovery; Google user ADC/Vertex; real Worker Preview/account/device acceptance. PR #978 remains Draft in this snapshot; mainline integration and production release were outside the recorded scope.

## 2026-12-07 — GitHub developer supply chain is part of the existing P7 vision

GitHub is the initial upstream source/collaboration integration for P7, not the Agent runtime and not the exclusive publisher path. The platform boundary is: GitHub manages source repositories, Issues/PRs, CI evidence and releases; 聚合体 owns source validation, isolated build, dependency/permission review, immutable artifact provenance/signing, Registry/Agent Store publication, consent-bound installation, governed execution, updates, revocation and takedown.

GitHub Marketplace (GitHub Apps/Actions) is separate from 聚合体 Agent Store (portable Scenario Agent packages). A future GitHub App listing is optional and subject to GitHub's rules; it is neither an Agent Store listing nor an Agent security certification. Do not imply an official partnership.

Repository contents and build scripts are untrusted. Never execute imported code in a user's runtime or expose ambient/provider secrets to build jobs. A Manifest requests capabilities; it never grants them. P0/P5 re-check identity, user-owned provider grants/API-key grants, task/project/resource scope and approval at install/run. P6 preserves source-to-artifact-to-run provenance. P7 must retain local SDK/CLI and other authorized Git-provider paths.

Detailed lifecycle and acceptance criteria are maintained only in ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12.8–§12.12 on PR #667. This is architecture mapping only; no importer, isolated builder, signer, Registry, Agent Store, GitHub App, Marketplace listing or creator payout is claimed implemented or accepted. No P8 or new acceptance denominator.


## 2026-12-09：本地 Node 运行时成果迁入 main（未验收）
- 已从 `preview/validated-local-runtime-20261208` 将 main 原先缺失的 `server.js`、`.env.example`、`metadata.json`、`tests/local-runtime.test.cjs` 迁入 main。
- `server.js` 提供 Node HTTP 本地入口、MemoryKV、Durable Object 内存适配、静态文件服务及 Worker API 转发；默认监听地址调整为 `127.0.0.1`，避免默认暴露到局域网。
- `package.json` 增加 ESM 配置、Node >=22、dev/start/lint/build 脚本；`package-lock.json` 版本同步至 1.1.0。
- 迁移提交：`30f22a358a2a051f6ef2dbbc2f43c33ecded1248`、`98354181a21d77231fbed5651e03d4ef28973b8a`、`cfcbeb7c8f00ffc002e6e1f70c671c8cef4a0013`、`179fd0910d9a07813782b66d39c68ed508ea1139`、`3c2373f018352b6bf6bd8349bc52ced4493ceb11`、`fb42f213b958982b7174a87ea46b3cbba40b6324`。
- 状态：文件已写入 main 并回读核实；本轮未能在本地 Node 沙箱执行 `npm test` / `npm run build`，不得标记为测试通过或验收完成。GitHub Actions 未触发。
- 未迁移旧分支的整份 `package.json` / `package-lock.json`、前端/Worker 差异及工作流变更；这些需逐项核实，不能随本地运行时一并覆盖。

## 2026-12-09 — Workbench 安全策略与本地 runtime 整合

## 2026-12-07 — GitHub developer supply chain is part of the existing P7 vision

GitHub is the initial upstream source/collaboration integration for P7, not the Agent runtime and not the exclusive publisher path. The platform boundary is: GitHub manages source repositories, Issues/PRs, CI evidence and releases; 聚合体 owns source validation, isolated build, dependency/permission review, immutable artifact provenance/signing, Registry/Agent Store publication, consent-bound installation, governed execution, updates, revocation and takedown.

GitHub Marketplace (GitHub Apps/Actions) is separate from 聚合体 Agent Store (portable Scenario Agent packages). A future GitHub App listing is optional and subject to GitHub's rules; it is neither an Agent Store listing nor an Agent security certification. Do not imply an official partnership.

Repository contents and build scripts are untrusted. Never execute imported code in a user's runtime or expose ambient/provider secrets to build jobs. A Manifest requests capabilities; it never grants them. P0/P5 re-check identity, user-owned provider grants/API-key grants, task/project/resource scope and approval at install/run. P6 preserves source-to-artifact-to-run provenance. P7 must retain local SDK/CLI and other authorized Git-provider paths.

Detailed lifecycle and acceptance criteria are maintained only in ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12.8–§12.12 on PR #667. This is architecture mapping only; no importer, isolated builder, signer, Registry, Agent Store, GitHub App, Marketplace listing or creator payout is claimed implemented or accepted. No P8 or new acceptance denominator.


## 2026-12-09：本地 Node 运行时成果迁入 main（未验收）
- 已从 `preview/validated-local-runtime-20261208` 将 main 原先缺失的 `server.js`、`.env.example`、`metadata.json`、`tests/local-runtime.test.cjs` 迁入 main。
- `server.js` 提供 Node HTTP 本地入口、MemoryKV、Durable Object 内存适配、静态文件服务及 Worker API 转发；默认监听地址调整为 `127.0.0.1`，避免默认暴露到局域网。
- `package.json` 增加 ESM 配置、Node >=22、dev/start/lint/build 脚本；`package-lock.json` 版本同步至 1.1.0。
- 迁移提交：`30f22a358a2a051f6ef2dbbc2f43c33ecded1248`、`98354181a21d77231fbed5651e03d4ef28973b8a`、`cfcbeb7c8f00ffc002e6e1f70c671c8cef4a0013`、`179fd0910d9a07813782b66d39c68ed508ea1139`、`3c2373f018352b6bf6bd8349bc52ced4493ceb11`、`fb42f213b958982b7174a87ea46b3cbba40b6324`。
- 状态：文件已写入 main 并回读核实；本轮未能在本地 Node 沙箱执行 `npm test` / `npm run build`，不得标记为测试通过或验收完成。GitHub Actions 未触发。
- 未迁移旧分支的整份 `package.json` / `package-lock.json`、前端/Worker 差异及工作流变更；这些需逐项核实，不能随本地运行时一并覆盖。

## 2026-12-09 — Workbench 安全策略与本地 runtime 整合

本轮从 `origin/main` `7ad5e6487943bd6952abea0e6c97846dc878b9fe` 出发，逐分支审查 `audit/workbench-item3-isolated-20261208`、六个指定历史分支的差异，没有整体合并落后分支。已将 audit 分支中可验证的 Worker 仓库 ACL、任务 Manifest/资源范围策略、统一工具策略和受控 egress 代码及测试移植到整合树，同时保留 main 已有 Agent Registry、Node local runtime 和 Workbench UI。

整合树本地证据：`node --test tests/*.test.cjs` 为 1058/1058，通过 0 失败、0 跳过；`npm run lint` 和 `npm run build` 通过；WorkBench policy/egress 定向集为 177/177。Node runtime `/healthz` HTTP 200，前端 `/` HTTP 200，未登录 Agent Registry HTTP 401。记录文件为 `INTEGRATION-VALIDATION-2026-12-09.md`。

本轮将 `.github/workflows/*.yml` 全部改名为 `.disabled`，不依赖 GitHub Actions。Cloudflare 部署尚未完成：当前沙箱没有 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`，Wrangler 未认证；仓库工作流引用这些 Secret，但 Secret 值不能从 GitHub Actions 反向导出。不得把本地测试或历史 Preview URL 写成当前线上部署证据。


## 2026-12-13 — Restore historical acceptance and project-memory records

Remote `fix/p0-agent-execution-chain` was at `21a192d8bdf73befb54193d22476b27a3b4e2c3f`; `main` was `1093ad5363363bce12a01ecc07522bfb2f6a9f2b`. The latest docs commit had unintentionally truncated `ACCEPTANCE.md` and this file. Their full contents were restored from parent `07a43df3411f486d83eb1b3cb9eec4ac256739cd`, then this correction was appended. The valid Evidence Ledger record in the P0 execution matrix remains. This is documentation repair only; it adds no test/Actions evidence and does not change P0/S5 acceptance status. No `main` merge or production operation occurred.


## 2026-12-13 Evidence Ledger 窗口滚动缺项恢复补充

在 `5029f2476f5bebec67d1652c9c6859489e6ae62c` 工作树上发现 Ledger 序号 1 写入失败后，序号 2 的成功事件可能错误地将主记录置为 complete；当主记录最近 100 条事件窗口滚动后，早期缺项可能失去恢复材料。当前未提交改动让主记录保留 pending 事件，后续追加时先恢复并检查 Ledger 序号连续性、上下文绑定和 KV cursor 多页结果；正式查询遇到 complete 主记录缺行时尝试恢复，无法恢复则拒绝返回完整证据。KV 多 key 写入不具备跨 isolate 原子保证，不得描述为事务原子性。

本次当前工作树实测：`node --test tests/evidence-ledger-runtime.test.cjs tests/evidence-ledger-api-runtime.test.cjs` 16/16 通过，`npm run lint` 与 `git diff --check` 通过；此前同一修复迭代已有完整 `npm test` 1122/1122、0 failed/0 skipped 记录，但属于未提交工作树，需提交前重跑并在最终 SHA 触发 Actions。现有精确 SHA Actions `49107163161` 只绑定 `5029f247…`，不能验证本轮代码。P0/S5 仍未完成，当前没有提交、推送或集成状态更新。


本轮提交前工作树全量 `npm test` 已重新执行并通过 `1122/1122`，0 failed、0 skipped，日志 `/tmp/p0-ledger-npm-test.log`。该结果不绑定最终提交 SHA；仍须依赖最终 SHA Actions 记录。


### Actions 实测补录（绑定 `cb8fd06d04417d65ae599ebfd34b95871b0c34ed`）

Run [49109072494](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49109072494) 总体 success。L1 实际执行通过；L2 未执行，workflow 明确标注 `L2_NOT_REQUIRED`；L3 两项 GitHub API E2E 实际通过；L4 Pages Preview readiness、Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9th generation 均实际执行通过，Secret Canary 扫描与 artifact 上传成功。job IDs：L1/L2 `151064403664`、L3 `151064601492`、L4 `151064601465`。Node.js 20 弃用为 warning。该 Actions 只验证上述精确 SHA；后续如产生新 SHA，须另行验证。

## 2026-12-13 — Manual scheduled task execution envelope

- Commit `9d6317aa9f4cb8fb383662960aca9bff2adad68c` on `fix/p0-agent-execution-chain` repairs `/api/tasks/schedules/:id/run`: pass authenticated owner to `execTaskPrompt`, carry the channel execution envelope into `agentContextBuild`, and persist started/intent/owner-scope authorization/terminal events through the existing execution-record and Evidence Ledger helpers.
- Three real `Worker.fetch` tests cover two-owner isolation and correlated events, start-audit fail-closed before provider invocation, and terminal Ledger failure without success reporting. The AI provider is controlled by the runtime fixture; these are Worker handler tests, not live model-service acceptance.
- At code SHA `9d6317aa9f4cb8fb383662960aca9bff2adad68c`: targeted Scheduled context/envelope/runtime tests `19/19`; `npm test` `1125/1125`, 0 failed/0 skipped; `npm run lint`, test-file syntax, and `git diff --check` passed. Run `49113311976` is exact-SHA success: L1 executed/passed; L2 `L2_NOT_REQUIRED`; L3 skipped; L4 skipped because `authorize_l4=no`. This sub-item is `IMPLEMENTED_NOT_INTEGRATED`; overall S5/P0 remain incomplete.
- Correction to earlier environment wording: the prior statement that the sandbox had no local `CLOUDFLARE_API_TOKEN` or Wrangler login described only the shell environment. It was not evidence that GitHub repository Secrets/Variables were absent. Repository secret/variable listing is blocked by HTTP 403 for this GitHub Connector; `workbench-preview` Environment metadata is readable and empty. Workflows reference repository names `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; values and permissions were not read. A prior exact-SHA Actions run deployed isolated Pages Preview, proving only that workflow's Pages deployment path worked.
- Historical unauthenticated MCP initialize/tools-list/get_file success is recorded separately from the later HTTP 1010 `browser_signature_banned`. The endpoint was not retried; `update_file` was never invoked. Target Worker source, binding repository, deployment config, and server-side write authorization remain `GAP_NOT_VERIFIED`. No Secret value, Cloudflare write, production deployment, or production KV operation was performed.


## 2026-12-13 — KV read-failure protection and local main candidate

The branch commit `c0a91565d7915c90f28bba1f2ccc2c3299708a70` (parent `aa2bb855279c4dc527cfe8712a70df817ae635b2`) adds failure protection for project and long-term chat memory KV reads. Read failures stop the write-back path, and malformed stored data is not overwritten. `tests/memory-read-failure-runtime.test.cjs` exercises the actual `Worker.fetch` handler. No dependencies or API contracts changed.

Evidence at the exact code SHA: targeted real-runtime tests `24/24`; `npm test` `1127/1127`, zero failures and zero skipped; lint, build, syntax and diff checks passed. Actions Run [49119145251](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49119145251) is bound to `c0a91565…` and overall succeeded. L1 ran and passed. L2 was skipped as `L2_NOT_REQUIRED`. The plan marked L3 required, but L3 and L4 jobs were skipped. Do not report L3/L4 as passed.

A detached local candidate `1f8f9b31b6f255e18d631b256aae01cc97236667` was created with parents `c0a91565…` and `1093ad5363363bce12a01ecc07522bfb2f6a9f2b` (`main`). Candidate tree `1ae9171b15049d066250d713f7f6b884f2a83049` equals the code parent's tree. Candidate is not pushed or merged and has no exact-SHA Actions result. Its local exact-SHA `npm test` passed `1127/1127` with no failures or skips; lint/build/syntax/diff checks passed. Main-only Slack and prepared-tooling deployment behavior were retained. `wrangler.toml` and `.github/workflows/deploy-worker.yml` match main. Overlapping files retained the branch's security/audit fixtures and `worker.js` fixes. State: `IMPLEMENTED_NOT_INTEGRATED`; await explicit approval before main integration.

GitHub MCP remains `GAP_NOT_VERIFIED` for Worker source/deployment provenance and server-side authentication, repository allowlist, path boundary and write authorization. Historical unauthenticated protocol discovery/read success and the later Cloudflare 1010 are separate observations. `update_file` was not invoked. No secret values or production data were accessed.

S1–S5 remain separate P0 work items; S5 and P0 overall are not complete. The candidate is not integrated or deployed. See `ACCEPTANCE.md` for the per-run evidence and exact status.

## 2026-12-13 — Exact-SHA validation of append-only documentation update

Docs-only commit `243bb1785165fed30e8e61647c940d8a7464ffab` appends the preceding memory-read and candidate evidence to `ACCEPTANCE.md` and `PROJECT-MEMORY.md`. Local `npm test` at this SHA passed `1127/1127` with zero failures and zero skipped; `git diff --check` passed. Relay comment `7673850379` triggered Relay Run `49119982730`, which validated the request and received HTTP 204 from GitHub's workflow-dispatch API. Exact-SHA Actions Run [49119994521](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49119994521) succeeded with this SHA as `head_sha`. L1 executed and passed `1127/1127`; L2 was `L2_NOT_REQUIRED`; L3 and L4 jobs were skipped. These docs-only results do not alter S1–S5, MCP, candidate integration, or P0 acceptance states.


## 2026-12-14 — merged-branch cleanup Connector path

- PR #1425 added the manual-only `.github/workflows/cleanup-merged-branches.yml`; main merge SHA: `16d5fb933fc13f7a42e36313e0a25492c9d88db4`.
- PR #1431 added the dedicated narrow Relay exception and regression contract tests; main merge SHA: `d481ef06ad332405806f63645193ab60b01a5380`.
- Canonical operating instructions and exact safety rules live in [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md), section 8. GPT entrypoint: [GPT-START-HERE.md](./GPT-START-HERE.md).
- On-demand flow only: Connector → PR #77 comment → controlled Relay → cleanup workflow. Preview is mandatory before deletion. Review the exact candidate branch/PR/SHA list and obtain a fresh explicit confirmation before delete mode; delete requires `confirm=DELETE`. Never use direct delete-ref to bypass the workflow.
- Verified preview: PR #77 comment ID `7695481342`; Relay Run `49265034526` success with HTTP 204; cleanup preview Run `49265052418` success on main SHA `d481ef06ad332405806f63645193ab60b01a5380`; 276 branches and 141 closed PRs scanned, 0 eligible, 0 deleted.
- No scheduled or unattended deletion is enabled. A preview request does not authorize deletion. The first run changed no refs.

## 2026-12-14 — Repository-wide reconciliation policy and E2E ref ownership

- The single duplicate-work/branch/PR authority is `BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md`; GPT and engineering-agent entry points route through it. `ENGINEERING-DEPENDENCY-ISOLATION.md` retains only external dependency and test-tier responsibilities; its PR/evidence deduplication rule points back to the single policy.
- Recovered the historical 15 × 20 acceptance taxonomy into `AGENT-ACCEPTANCE-TEST-PLAN.md`. It is a partial evidence inventory; original case definitions remain `NEEDS_RECOVERY` unless sourced. Do not combine its 300 denominator with Workbench 14 or the separate unmerged 541 proposal.
- Current governance work remains in PR #1464 on `docs/repository-wide-no-repeat-work-20261214`; latest main is `7753ea9017245a7a667f2c5b9b16068191a4327a` (a README-only navigation commit beyond the scanned `3164cf9a0e499383934e936c4ae2a536c2b09bff`). Do not describe this unmerged work as mainline behavior.
- The workflow changes constrain deletion to exact, run-owned temporary refs or separately confirmed manual candidates; legacy E2E refs without owner markers/parent-chain proof remain protected. This task has not deleted historical remote branches or merged main.
- Exact historical PR, Actions, and branch scan evidence is kept in `ACCEPTANCE.md` and the P0/architecture ownership note in `ARCHITECTURE-VERIFIED-GAP-REGISTER.md`. The separate P0 task-correlation/Event Envelope status is unchanged.


---
