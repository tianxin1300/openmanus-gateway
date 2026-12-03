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

### 全局阶段映射（已由用户确认，取代本文件旧 P0.5/P0–P5 编号）

本文件是 AI Team 主产品专项路线，阶段内容必须映射到全局唯一 P0–P7。下列旧阶段编号停止作为全局优先级使用；历史提交和验收 ID 保留原样，不改写历史。

| 全局优先级 | 本路线中的工作 | 说明 |
|---|---|---|
| P0 | 收尾现有 AgentOS、Gateway/Router、Worker Runtime、Workbench 14 项及既有承诺 | 只核销已承诺范围，不借 P0 无限扩张 |
| P1 | AI Team Orchestrator 最小真实协作闭环 | 连接能力盘点是 P1 的必要前置/并行工作，不得成为延期理由 |
| P2 | Model & Runtime Gateway | 供应商授权、模型/Runtime 能力发现、统一调用、路由和故障处理 |
| P3 | Tool Hub | H0 现状盘点可在 P0/P1 并行；目录、安装、连接、授权和生命周期产品化属于 P3 |
| P4 | Workflow Engine | 任务队列、状态机、检查点、取消、幂等、恢复和调度 |
| P5 | Trust & Governance 产品化 | 安全底线从 P0 起横切所有阶段；P5 是治理能力系统化，不是安全起点 |
| P6 | Knowledge & Observability | 团队记忆、轨迹、质量、成本和交付追踪 |
| P7 | 开放基础设施与生态 | Manifest、Capability、ACP/A2A、Registry、联邦和 Marketplace 等长期方向 |

AI Team 最小协作闭环属于全局 P1：用户给出任务和验收标准；Orchestrator 生成有限可审查计划；至少两个不同模型/Agent/Runtime 按角色执行并结构化交接；完成独立互审或验证；汇总交付，失败时有限重试或请求用户决策。验收必须是真实端到端调用与任务交付，不能以静态图、模拟响应或多模型并列展示代替。

连接能力盘点（原本独立编号）并入 P1 的前置/并行工作，同时为 P2 提供接入事实：盘点 Gateway、Router、模型适配器、官方 OAuth/API Key、本地 CLI/Runtime；逐项记录供应商支持范围、权限、计费/订阅差异、条款和撤销机制。不得维护第二套模型清单。

Tool Hub 只把 H0 只读现状盘点作为可提前执行的准备工作；H1–H3 等工具目录、安装、连接、授权和生命周期能力统一归入全局 P3。不得把 H0 盘点完成误报为 P3 已实现。

团队记忆、权限、审计、取消、恢复、成本和审批分别按其实际能力映射到 P4/P5/P6；安全、默认拒绝、最小权限、密钥保护、审计和停止条件从 P0 起就是所有阶段的强制门槛。

Manifest、Capability 和互操作协议只在真实 P1–P6 工作流形成稳定需求后，作为 P7 长期底座抽象；Registry、开放网络、Agent Store 和 Marketplace 不得提前抢占主产品资源。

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

### P1 两道必过门槛

全局 P1 必须同时通过 P1-A 与 P1-B 才能核销。P1-A 通过只代表协作规划能力通过，不代表 AI Team P1 完成。

**P1-A：** 围绕一个用户任务，完成 **Planner → Executor → Reviewer → Orchestrator 汇总** 的只读闭环，至少调用两个不同模型（记录精确 provider/model），共享同一份经 `agentContextBuild()` 过滤的上下文，并将每一步输入/输出/状态/失败原因组成可追踪交接记录。只生成执行方案/补丁建议，不调用写工具、不改文件、不部署。

**P1-B：** P1-A 通过后，在用户明确授权、Workbench Manifest/allowed_paths 和服务端权限门禁内，完成至少一个真实任务变更；由独立 Reviewer/Tester 按用户验收标准验证，保留 Diff、测试和交付证据。复用 P0 已验收的 Workbench 14 项，不重复计算其分母；合并和生产部署仍受独立人工审批约束。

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

P1-A 通过后才进入 P1-B；P1-A 与 P1-B 均通过才可宣布全局 P1 完成。不得跳过独立验证与人工合并门槛。


---

## 2026-12-04 全仓统一规则：外部依赖与基础设施阻塞隔离

本文件与全仓统一规范 [ENGINEERING-DEPENDENCY-ISOLATION.md](./ENGINEERING-DEPENDENCY-ISOLATION.md) 同步生效。**非必要外部服务和基础设施不得成为 P0–P7 架构建设的总开关**：整体闭环前，Cloudflare KV 真实配额、Durable Objects 真实命名空间/远程资源及非必要远程部署统一延期；开发优先使用本地 Runtime、可替换 Adapter、确定性 Mock/Fake 和本地持久化。模型供应商限流、第三方 API 凭据/配额、GitHub Actions 额度、网络/VPN、远程 Preview/设备环境等也按 L0 核心逻辑、L1 模拟集成、L2 真实服务集成、L3 最终远程/生产验收分级处理。外部条件受阻只标记对应验收为 BLOCKED_EXTERNAL_DEPENDENCY（可细分 BLOCKED_QUOTA 等），必须继续所有独立可推进任务，不得反复消耗额度重试。

**不得忽略核心语义：** 身份授权、审批、关键状态持久化、并发锁、幂等与恢复、Manifest/Checkpoint、验证与交付证据、统一审计、隐私和密钥保护仍须实现并测试。本地/Mock 通过与真实远程通过严格区分；LOCAL_PASS/MOCK_PASS 不等于 REMOTE_PASS，SKIPPED 不算通过。本规则不改变既有安全门禁、验收分母、冻结项或生产部署授权。
