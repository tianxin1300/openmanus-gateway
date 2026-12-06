# 聚合体 AI Team：产品路线图

- 版本：2026-12-03
- 状态：主产品战略与规划；不代表功能已实现或验收
- 仓库：tianxin1300/openmanus-gateway

## 1. 主产品定位

**聚合体 AI Team：让用户拥有的多个 AI，第一次像一个团队一样工作。**

用户连接自己合法拥有或获授权使用的 AI 模型、Agent 与 Runtime；聚合体负责把任务拆解、分工、交接、协作、互审、恢复和交付组织起来。产品价值不是把多个模型放进同一个聊天窗口，而是让它们围绕同一个目标形成可控、可追踪、可验收的工作团队。

面向用户：连接自己的 AI，让它们协同工作。
面向技术：Gateway + Router + Team Orchestrator + Scheduler。
面向长期：从真实协作中沉淀 Agent Manifest、Capability、互操作协议、Registry 与开放 Agent Network。

**当前主线是 AI Team Orchestrator，不是先建设 Agent Infrastructure 平台或 Agent Marketplace。** Agent Infrastructure 不被放弃，而是后置为支撑 AI Team 扩展的长期技术底座。

## 2. 产品价值闭环

用户已有 AI / Agent / Runtime → 通过受支持的官方授权方式或本地 Runtime 接入 → 统一能力描述与任务上下文 → Orchestrator 拆解任务并分配角色 → Agent 间交接、协作与互审 → 统一汇总、验证、交付与审计 → 用户获得可复用的团队工作成果。

核心差异是“协作工作流”，不是“模型数量”。每项任务都应有明确目标、角色、输入上下文、权限范围、交接记录、验收标准和最终交付物。

## 3. 分阶段路线

### P0.5：Tool Hub 工具供给与治理入口（规划）
在 AI Team 主线中并行定义 Tool Hub：先做 H0 仓库现状盘点，再做精选目录、受控安装/连接/授权，最后让 Orchestrator 按 Capability 与权限策略选择工具。详细范围、安装生命周期和验收门槛见 [TOOL-HUB-ROADMAP.md](./TOOL-HUB-ROADMAP.md)。Tool Hub 是团队工具层，不是开放 Agent Marketplace；下载、安装、连接、授权必须分开处理。

### P0：收尾当前底座与既有承诺
继续完成现有 AgentOS、Gateway/Router、Worker Runtime、Workbench 14 项及既有 PR 的核验。历史验收必须按 SHA、Actions、Preview 和真实运行分别记录；取消、跳过、外部配额阻塞不能算通过。新战略不推翻已完成实现，也不改变现有硬约束。

### P1：连接能力盘点与接入验证
盘点当前 Gateway、Router、模型适配器、账号授权、本地 CLI/Agent Runtime。建立供应商接入矩阵，逐项标注官方 OAuth、官方 API Key、本地 CLI/Runtime、模型可用性、权限范围、计费/订阅差异、条款和失效风险。优先复用现有实现，不维护第二套模型清单。

### P2：最小可用 AI Team
先完成至少两个不同模型或不同 Agent/Runtime 的真实协作闭环：
1. 用户给出具体任务和验收标准；
2. Orchestrator 生成有限、可审查的任务计划；
3. 不同 Agent 按角色执行并共享被授权的上下文；
4. Agent 之间结构化交接，记录状态、结果和错误；
5. 至少一次独立互审或验证；
6. Orchestrator 汇总并交付，失败时有限重试或请求用户决策。

验收必须是真实端到端调用与任务交付，不以静态架构图、模拟响应或单纯多模型并列展示代替。

### P3：团队运行治理
补齐统一任务状态、团队记忆、权限与上下文隔离、可取消、检查点、有限重试、失败恢复、人工审批、成本/延迟观测、审计与可复现验收。默认最小权限；高影响外部操作必须有审批门槛。

### P4：从协作中沉淀基础标准
根据 P2/P3 的真实工作流抽象 Agent Manifest、Capability Schema、Invocation、Lifecycle、Trust 与互操作契约。优先复用 MCP、A2A 等已有标准；只有发现真实互操作缺口才定义聚合体扩展或 ACP 工作草案。

### P5：开放生态
在真实第三方用户、Agent 和跨组织协作需求出现后，再推进 Registry、跨平台联邦、信誉/发布目录与商业化。Marketplace、Agent Store、10,000 Agent 注册量或并发压测均为长期选项，不是当前承诺。

## 4. 连接方式与合规边界

不得把 ChatGPT Plus、Claude Pro、Gemini 等网页订阅等同于第三方平台可直接调用的 API 权限。网页登录订阅、官方 API、供应商 OAuth、CLI 订阅认证和本地 Runtime 是不同接入路径，必须逐家验证官方支持范围、用户授权和服务条款。

优先使用供应商正式支持的 OAuth/授权连接、用户自行配置的官方 API Key，或用户本机已安装且获授权的 CLI/Agent Runtime。明确费用、权限和撤销方式。禁止将浏览器 Cookie、网页会话令牌、密码或其他非公开凭证作为通用接入方案；不得绕过供应商登录、订阅或访问控制。密钥必须安全存储、按需注入且不进入 URL、日志或模型上下文。

## 5. 团队协作架构边界

- Gateway：统一入口、认证、租户隔离与请求边界。
- Router：选择已连接的模型、Agent 或 Runtime；复用项目现有模型轮换/路由能力。
- Team Orchestrator：任务分解、角色分配、依赖与停止条件。
- Agent/Runtime Adapter：把不同供应商和本地执行环境映射到统一调用契约。
- Scheduler：有限并发、队列、取消、检查点和恢复；先满足真实团队场景，不提前做通用大规模调度平台。
- Memory/Context：按任务与授权范围共享必要上下文，支持来源追踪和纠正。
- Verification/Delivery：独立验证结果、保留证据并生成可交付成果。

AgentOS 是单个 Agent 的认知内核，不等于团队编排器；Workbench 14 项是首个重要的真实执行场景与用户价值载体，仍需独立验收。

## 6. 统一验收标准

每个里程碑必须提供：明确用户场景、实际连接方式、真实调用证据、任务分解与角色记录、上下文/权限边界、交接生命周期、失败与取消测试、独立验证结果、最终交付物、成本/延迟数据，以及对应 SHA/Actions/Preview 证据。

状态必须分开记录：规划、实现、单测、集成测试、真实运行、合并、生产部署。不能用一个“完成”标签掩盖差异。

## 7. 执行纪律

历史验收记录 → main 已有实现 → 相关 PR/分支差异 → 真实缺口 → 最小实现 → 测试 → 独立预览/真实运行 → 合并 → main 验证 → 更新权威文档。通过的工作及时合并，不堆积重复 PR；不为新路线重造已有能力；不把战略规划写成实现完成。生产部署仍需明确授权。

## 8. 当前状态边界（2026-12-03）

本路线图确认的是产品优先级，不代表 AI Team 多账号连接、官方 OAuth、跨 Runtime 团队编排或供应商授权能力已经实现。下一步先做仓库现状盘点与供应商接入矩阵，再选取最小真实协作闭环。Agent Infrastructure 五阶段保留为长期技术底座路线，见 [AGENT-INFRASTRUCTURE-ROADMAP.md](./AGENT-INFRASTRUCTURE-ROADMAP.md)。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

本文件涉及的产品/技术/验收内容统一服从 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的八大模块与分阶段路线：AI Team Orchestrator、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。AI Team Orchestrator 是当前产品主线；Agent Infrastructure 是由真实协作需求驱动的长期底层演进方向。

**状态纪律：** 核心架构属于目标规划，不代表相关功能已经实现或验收；各模块现状必须以 main 代码、测试、真实运行和 SHA/Actions 证据核实。安全治理从 P0 起横切所有模块。优先查历史验收、main 与现有 PR/分支，再补真实缺口；通过的改动及时合并，不重复造轮子，不改变 Workbench 14 项及既有硬约束分母。


## 2026-12-03 — 核心架构 H0 执行快照

权威八大模块与底座见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)。H0 已确认 main 复用基础：PR #377 共享认知上下文、#385 工具策略/Dify 信任边界、#389/#387 Feishu 身份与记忆隔离、#298 provider 超时轮换、#314 Issue Agent 大文件上下文、#367 Workbench 不可变 Manifest、#376 结构化输出、#333 secret-canary 基线均已合并。不得重复建设这些能力。

当前 P0 待核缺口包括：Workbench 手动入口的目标/允许路径显式确认（#355 旧分支接口与 main 不兼容，不得原样合并）、Workbench secret isolation 硬约束 #7 的当前 head 完整核销（#319 仍 Draft）、Owner-only production deploy gate（#361 尚未进入 main）。这些项目均需先对照 main 和当前测试证据再决定最小提取范围。


## P1 首个垂直切片：双模型只读协作闭环（设计基线）

H0 main 源码初查尚未发现 Team Orchestrator、团队任务状态或结构化 Agent handoff 实现。现有 `runWorkChat()` 是单 Agent 工具循环；`codeLLM()` 是现有 provider/model 顺序轮换；`fsLLMMsgs()` 是多供应商并发尝试并返回首个有效结果。它们是可复用底座，不等于 AI Team。

### 首个可验收目标

围绕一个用户任务，完成 **Planner → Executor → Reviewer → Orchestrator 汇总** 的只读闭环，至少调用两个不同模型（记录精确 provider/model），共享同一份经 `agentContextBuild()` 过滤的上下文，并将每一步输入/输出/状态/失败原因组成可追踪交接记录。

### 强制边界

- 复用现有 `codeLLM()` provider/model 目标列表和超时/轮换实现；只扩展受控选择能力，不新增第二份模型清单、不复制 API keys。
- Executor 首期只产出方案/补丁建议，不执行写工具、不创建分支、不改文件、不部署；Reviewer 必须按用户验收条件独立判定通过/拒绝。
- 如果现有可用模型不足两个不同 model ID，明确返回“模型多样性不足”，不得把同一模型重复调用伪装成多 Agent 协作。
- 每个模型调用最多 60 秒；总步骤/重试有上限；无可用模型时结束本轮，不进入无限轮询。
- 第一切片不增加 KV/DO 写入，不保存未授权跨项目记忆；只返回结构化协作轨迹。后续持久化复用既有 task lifecycle。
- 安全治理强制默认拒绝、最小上下文、凭据不进入 prompt/log、无工具副作用；任何写操作以后续人工审批与 Workbench 权限为唯一执行门。

### 验收

1. Planner 输出结构化目标、步骤、依赖与验收标准；schema 无效 fail-closed。
2. Executor 收到 Planner handoff 而非原始无限上下文；输出明确引用计划步骤。
3. Reviewer 使用不同 model ID，逐条对照验收标准，能拒绝不合格结果。
4. 超时、限流、空回复、结构化输出错误均有限停止；不重复执行副作用。
5. 单测验证模型多样性、路由、上下文隔离、schema、停止条件；隔离 Preview 用两个可用模型做真实模型验收。
6. 首期只读，验证工具调用计数为 0、KV/DO 写入为 0、生产资源访问为 0。

此切片通过后，再进入 P1-B：在用户授权和 Workbench scope 内执行一个真实任务；不得跳过独立验证与人工合并门槛。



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


## 9. 2026-12-06 产品定位细化：用户自有 ProviderAccount

第 1 节“用户连接自己合法拥有或获授权使用的 AI”具体落实为用户自有账户接入，而非仅由平台管理员在 Worker 环境变量中配置共享 API Key。产品统一对象为 Provider、ProviderAccount、AuthGrant、CredentialRef、Model、Agent、Runtime；同一用户可绑定多个品牌和同品牌多个账户，账户归属由聚合体服务端认证身份确定。

每个 Provider 必须建立官方接入矩阵：OAuth/授权 API、官方 API Key、官方 CLI/订阅认证、本地 Runtime 是否支持；scope、计费主体、额度查询、刷新/过期/撤销、条款和故障语义。网页订阅不自动授予 API 权限；禁止 Cookie/网页会话/密码抓取与绕过访问控制。当前 Worker 环境级 Provider keys 和 Feishu OAuth 均不能冒充用户自有 AI 账户体系。

AI Team 路由每次必须选择当前用户授权的 ProviderAccount/AuthGrant；账户切换、额度归属、失败回退、授权失效和调用成本必须可追溯。回退仅允许在同一授权主体、策略许可的账户集合内有界执行。Planner/Executor/Reviewer 可以跨不同品牌账户协作，但共享上下文必须按项目/任务/资源 scope 最小化，不能转发私有会话历史或秘密。

此节是 P1 接入矩阵和 P2 AI Team 的细化要求。ProviderAccount 生命周期、account-aware Model Gateway、跨品牌 handoff、AG-01/03 等审计均未因本路线图文字而完成；按 ACCEPTANCE.md 中 COG-PROVIDER-ACCOUNT-TEAM-20261206-001 的验收标准逐项核销。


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


## Provider 品牌覆盖路线（2026-12-06）

- **保留已实现底座：** PR #721 当前十个 API-Key adapter entry；不把 OpenRouter 聚合器、Groq/NVIDIA/Cerebras 推理平台计作独立模型品牌，也不将代码级 adapter 等同真实账户验收。Cerebras 新 adapter 仍需 Actions 与真实账户调用验收。
- **下一批官方 API 候选：** Alibaba Cloud Model Studio/Qwen、Cohere、MiniMax。先完成区域/Key 类型/订阅计划/数据处理/托管聚合条款核验，再各自实现独立 adapter 和真实账户测试。
- **待研究候选：** Perplexity、Together AI、Fireworks AI、Cerebras、Moonshot/Kimi。补齐官方认证文档和条款证据前不启用。
- **独立授权路线：** 不实施 Google Gemini CLI Google-account OAuth（官方条款禁止第三方工具/服务复用）；保留 Gemini Developer API Key，Vertex AI ADC 作为独立用户控制 Local Runtime/Google Cloud 项目路线评估；OpenAI SIWC Plan Usage 走用户控制 Local Runtime；Meta Model API 等待明确书面聚合器授权；Anthropic Claude.ai consumer session 不作为第三方 API 凭据。
- **团队协作验收：** 每个 Provider 通过账户归属、模型发现、真实推理、能力/工具调用、额度和限流、故障恢复、撤销、跨用户隔离、审计后，才可成为 AI Team 的可调度模型。

完整状态与官方来源见 PR #721 的 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`。这份路线不新增阶段验收分母，也不宣称候选品牌已经接入。


### Cerebras integration status (2026-12-06)

Cerebras Inference API-Key adapter is now implemented in PR #721 and passes exact-SHA Mock regression coverage (L1 915/915, L3 PASS; Run 47577424628). Count it as an inference platform, not a distinct model-owning brand. Current Gateway surface is text chat/model discovery only; tool calling, streaming and multimodal remain unexposed. No live account/model call has been performed; real Provider acceptance remains open.


### Z.ai / GLM Developer API — next direct model-brand candidate (2026-12-06)

Z.ai's official Terms of Use (last updated 2026-04-14) and Additional Terms for API Services expressly permit developers to integrate the API into customer applications/downstream systems for End Users. This is a promising direct model-brand API route, separate from consumer Z.ai chat login and the GLM Coding Plan.

However, the API Terms require the application developer to establish End User agreements and provide user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side; model outputs must not be used to train/optimize competing models; high-risk decision-making is prohibited. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official Standard API Quick Start documents `https://api.z.ai/api/paas/v4/chat/completions` with Bearer authentication. The published OpenAPI currently does not document a `GET /models` operation, while the existing ProviderAccount verifier expects model discovery. Therefore Z.ai remains disabled and unimplemented: the Additional API Terms also prohibit any use for decision-making activities, which may conflict with AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written clarification covering those exact agentic uses before considering it for AI Team. Separately, design a transparent verification strategy because no official GET /models operation is published and a chat probe may incur charges. Full source and status are in PR #721's `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Z.ai AgentOS terms correction — 2026-12-06

The official Additional Terms for API Services include a broad prohibition on **any employment of Z.ai for decision-making activities**, in addition to the separately enumerated high-risk decision restrictions. This is a material fit issue for 聚合体: AgentOS may use a model to plan tasks, select tools, orchestrate executors, review outputs or recommend next actions. The terms do not define the phrase narrowly, and the general downstream-app integration grant does not clearly override this restriction.

**Architecture disposition:** Z.ai/GLM remains disabled and unimplemented in the shared ProviderAccount/Gateway and AI Team until Z.ai provides written clarification or express authorization covering these specific agentic uses. Do not treat the downstream integration grant alone as sufficient. Also retain the no-GET-/models gap: any future model verification probe may incur usage charges and must be clearly disclosed with explicit user confirmation.

Official source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional Terms for API Services, §1(f)(iv)); OpenAPI: https://docs.z.ai/openapi.json.


### Additional hosted BYOK terms findings — 2026-12-06

The PR #721 official capability matrix now records a terms review of four additional API providers:

- **Perplexity Sonar/Agent API:** its API Terms grant use inside Customer Applications for End Users, but the licence is non-sublicensable/non-transferable; Authorized User accounts cannot be made accessible to third parties and API keys are Perplexity Confidential Information. A hosted BYOK Gateway that stores and uses each end user's key needs written confirmation.
- **Together AI:** ToS updated 2026-05-19 prohibit using the Service to develop a competitive product and prohibit transferring/reselling/licensing the Service or offering it standalone; API keys are personal/non-transferable. A multi-provider AgentOS/Gateway needs express written permission.
- **Fireworks AI:** published terms limit use to personal/internal business purposes, make API keys personal/non-transferable and restrict service transfer/sublicensing/resale. Hosted multi-tenant BYOK requires applicable enterprise terms or written permission.
- **Moonshot/Kimi OpenPlatform:** terms positively grant API integration into Customer Applications and offering to End Users, but also prohibit potentially competitive applications and API-key transfer to/from/with third parties. Kimi API, Kimi Code and Kimi Membership are separate products; API region and key must match. Hosted BYOK custody/AgentOS use requires written clarification.

**Disposition:** these are documented API candidates, not enabled integrations. Do not infer permission for a third-party operated multi-tenant Gateway from OpenAI-compatible endpoints or API-key availability. The exact source URLs and clause details are in PR #721 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Z.ai additional third-party-system restriction — 2026-12-06

A full read of Z.ai's official Terms (last updated 2026-04-14) shows an additional restriction: Additional API Terms §1(f)(x) prohibit access to or use of Z.ai services through unauthorized third-party software, plugins, add-ons or systems, while §1(a) allows integration into the developer's own applications/downstream systems. The terms do not clearly settle whether a third-party-operated hosted AgentOS/Gateway is an authorized integration. §1(f)(iv) also prohibits any employment for decision-making activities.

**Disposition:** keep Z.ai disabled until explicit written authorization covers the hosted third-party Gateway, each end user's own API key/account, and AgentOS planning, tool selection, orchestration and review. No Z.ai provider code, UI or model route is enabled.

Source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional API Terms §1(a), §1(f)(iv), §1(f)(x), §1(f)(xii)).


## 2026-12-06 — 路线依赖与审计验收交叉索引

本路线图定义 AI Team Orchestrator 的产品推进目标；P0–P7 技术依赖、AG-01～AG-10 审计映射、历史核销成果和当前真实集成缺口统一以 [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md) 为交叉台账。产品里程碑优先级不因技术依赖表而重排，但每个里程碑必须先满足其身份、授权、任务、Runtime 和审计前置条件。ProviderAccount/API Key 与用户控制 Local Runtime 是并行接入路径，不能混用凭据边界；真实跨品牌协作必须通过不同品牌、已授权账户和实际模型调用验收。


---

## 2026-12-06 — Scenario Agents and third-party publishing are part of the existing P0–P7 vision

This is a clarification of the existing roadmap, not a new roadmap or P8. The platform has three product layers:
1. **Universal Agent Engine / Total Agent:** the governed orchestrator that understands intent, plans, delegates, routes authorized models, invokes tools, supervises execution, recovers and verifies delivery.
2. **Scenario Agents:** first-party and third-party domain packages running as workloads on the same engine. A package declares purpose, schemas, capability requirements, requested scopes, risk, approvals, workflows, compatibility and evaluation evidence.
3. **Agent Developer Ecosystem:** P7 authoring, validation, signing, Registry/discovery, publishing, distribution and later commercial marketplace surfaces.

P0–P6 deliver the reusable execution and governance engine: P0 foundation; P1 AI Team Orchestrator; P2 Model & Runtime Gateway; P3 Tool Hub; P4 Workflow Engine; P5 Trust & Governance; P6 Knowledge & Observability. P7 opens the ecosystem through Agent Manifest/Capability, protocol interoperability, independent Agent compatibility, developer tooling, trust metadata, publication and distribution.

Scenario Agents are P1 workloads, not separate platform stacks. First-party packages and third-party packages use the same runtime contracts, while third-party publication and distribution are P7 responsibilities. P5 remains mandatory for both: publisher provenance, package signatures, least-privilege grants, tenant/task/project isolation, human approvals, audit, revocation and abuse response. A package manifest is a request for capabilities, never proof of authorization.

**Sequencing:** continue the existing P0–P6 execution/governance closure first. P7 standards and interoperability work may be pulled forward only where required by a real integration; broad developer marketplace rollout follows demonstrated independent Agent interoperability and accepted security controls. This does not defer P7 out of the final vision.

**Commercialization hypotheses (not decisions):** platform subscription, paid Agent packages/revenue share, and optional developer verification/distribution services are possible revenue surfaces. Prices, take rate, certification fees, user counts and revenue projections are unvalidated. Billing must reuse the existing provider-neutral Billing & Entitlements contract; do not assume the selected Lemon Squeezy first-launch SaaS checkout can perform marketplace seller onboarding or split payouts. Creator payout capability requires its own provider, tax, legal, dispute and accounting gate.

See ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12 for the authoritative P0–P7/package/security/monetization crosswalk. Do not create a duplicate acceptance matrix or change any existing denominator.
## 2026-12-07 — GitHub developer supply chain mapped into the existing P7 vision

GitHub is the initial upstream source-control and developer-collaboration integration for P7, not the Agent runtime, not the Agent Store, and not an exclusive publisher path.

- GitHub supplies repositories, Issues/PR collaboration, CI evidence, tags/releases and source provenance.
- 聚合体 owns the governed Agent lifecycle: pinned source import → isolated validation/build → dependency and permission review → immutable signed artifact → P7 Registry publication → consent-bound install/run → version/revoke/takedown.
- A repository is untrusted input. Never execute imported repository code in a user's runtime, expose ambient secrets to build scripts, or treat a Manifest's capability request as an authorization grant.
- P0/P5 must re-check user identity, owned provider grants/API-key grants, task/project/resource scope and approval at execution. P6 records source-to-artifact-to-run provenance and evidence.
- GitHub Marketplace distributes GitHub Apps/Actions under GitHub's own rules; 聚合体 Agent Store distributes portable Scenario Agent packages under 聚合体's P0–P6 governance. A future GitHub App listing is optional and is not an Agent Store listing or a security certification.
- GitHub is the first source integration, not the only one. P7 must retain local SDK/CLI and other authorized Git-provider publishing paths.

The detailed source/build/sign/publish/install/revoke lifecycle and adversarial acceptance gates are in [ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12.8–§12.12](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md). This is an architecture mapping only: no importer, sandbox builder, signer, Registry, Agent Store, GitHub partnership or commercial payout flow is claimed implemented or accepted. No P8 or duplicate roadmap is created.
