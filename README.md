# OpenManus Gateway / 聚合体

> **仓库最高执行门禁｜先核销历史成果，再开展任何工作。禁止重复开发、重复修复、重复测试和无休止堆积分支/PR。**
>
> **任何 GPT、Manus、Agent、自动化或贡献者，在创建分支、编写代码、修复缺陷、扩展测试、重构、整合或清理之前，必须先核对当前 main、全部远端分支、全部开放及已关闭 PR、提交历史、实际代码/测试差异和精确 SHA 的 Actions 证据。先回收已有成果，确认真实缺口；没有完成核销，不得开始重复工作。**
>
> 本页保留最高执行门禁；具体核销步骤和分类定义只在 [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) 维护，避免重复维护规则。

本 README 提供项目概览和权威文档导航。工程任务的强制入口是 [AGENTS.md](./AGENTS.md)；分支、PR 与成果核销规则见唯一政策文件 [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md)。

## 1. 项目架构总览

**产品定位：** 聚合体（OpenManus Gateway）是面向多项目的 AI Agent 开发、管理、执行、验证与交付工作台。它把用户目标转化为可追踪任务，在身份与权限边界内组织 Agent、模型和工具，完成执行、持久化、失败恢复、审计、验证和交付。

**整体逻辑链：**

`用户目标/需求 → 身份与项目上下文 → 规划与任务编排 → AgentOS / Total Agent → 模型与运行时网关、Tool Hub、外部连接器 → Tool Policy / Capability / 审批 → 执行与状态持久化 → checkpoint / cancel / recovery → Audit & Observability → 测试验证 → 交付与知识沉淀`

以上是目标架构链；每个环节是否已实现、已集成、已验证，必须以当前代码、差异和精确 SHA 的测试证据为准，不得把架构设计描述成实现完成。

### 核心子系统与边界

| 子系统 | 职责 |
|---|---|
| **AgentOS** | 智能体运行基础：上下文、认知/规划、任务生命周期、记忆、策略与执行治理；不得未经批准重写核心或状态机。 |
| **Total Agent** | 面向用户的多项目、多 Agent 总协调与工作入口，组织复杂任务和跨项目工作。 |
| **Workbench** | 项目工作区与工程执行面：代码任务、分支/文件操作、运行、预览、验证、交付及任务记录。 |
| **Tool Hub / UEAP** | 统一工具接入与执行适配，承载工具契约、能力描述、调用边界和跨执行面的适配。 |
| **Model & Runtime Gateway / BYOA** | 模型与运行时抽象、用户自带账号/密钥接入；凭据隔离，禁止客户端覆盖服务端身份或凭据。 |
| **Tool Policy & Governance** | 服务端 Default Deny、身份/用户/项目/任务范围、Manifest/Capability、审批、最小权限和安全策略。 |
| **Audit & Operations Control Tower** | 统一活动证据、运行状态、治理审计和运维控制入口；不以仪表盘替代真实执行链。 |
| **Validation & Delivery** | L1–L4 分层验证、精确 SHA/Actions 证据、交付验收与知识沉淀。 |

**关键技术与安全约束：** Cloudflare Workers + Durable Objects；前端原生 JavaScript；未经批准不新增依赖；身份认证、用户/项目/任务隔离、服务端 Default Deny、凭据隔离、任务状态/取消/恢复/审计必须保持闭环。生产部署、生产配置和破坏性远程操作遵循各自明确授权边界。

## 2. 开始工作

所有工程 Agent 先读 [AGENTS.md](./AGENTS.md)，再按任务需要读取治理政策、当前交接与验收记录，以及对应模块文档。核销范围、证据标准和分支/PR 门禁只在 [分支、PR 与交付成果核销政策](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) 维护，避免在首页复制规则。

README 是导航，不是状态账本。动态实现状态和验收结论以当前代码、对应 PR 与精确 SHA 证据为准。

## 3. 权威文档导航

文档各自保留职责；不要用 README 或新文件替代现有知识体系。

| 层次 | 权威文件 | 职责 |
|---|---|---|
| 仓库执行入口 | [AGENTS.md](./AGENTS.md) | 所有 Agent 的工作契约、安全边界和执行门禁。 |
| GPT 接手入口 | [GPT-START-HERE.md](./GPT-START-HERE.md) | 对话接手顺序、连接器和项目执行上下文。 |
| **产品架构总览** | [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md) | 产品使命、全局架构决策、模块边界与商业化方向。 |
| 核心能力架构 | [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) | 核心能力分层、系统关系与能力契约。 |
| AgentOS 治理 | [AGENTOS-AUDIT-GOVERNANCE.md](./AGENTOS-AUDIT-GOVERNANCE.md)、[AGENTOS-COGNITIVE-ARCHITECTURE.md](./AGENTOS-COGNITIVE-ARCHITECTURE.md) | 审计治理、认知与运行架构。 |
| 实现缺口账本 | [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md) | 区分已实现、待集成、未核实和已确认缺口。 |
| 当前交接与持久决策 | [AGENT-CONTINUITY-AND-HANDOFF.md](./AGENT-CONTINUITY-AND-HANDOFF.md)、[PROJECT-MEMORY.md](./PROJECT-MEMORY.md) | 交接记录按日期追加；项目记忆保存持久决策。核对动态状态时刷新 GitHub。 |
| 历史开发链记录 | [DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md](./DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md) | 保存早期技术交接快照；仅在需要对应历史背景时阅读。 |
| 验收证据 | [ACCEPTANCE.md](./ACCEPTANCE.md) | 验收项、精确 SHA、测试和 Actions 证据。 |
| 分支/PR 核销 | [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md) | 全仓库反重复开发、成果回收、整合和清理的唯一政策依据。 |
| GitHub 操作 | [GITHUB-CONNECTOR-OPERATING-CONTRACT.md](./GITHUB-CONNECTOR-OPERATING-CONTRACT.md)、[GITHUB-ACTIONS-LAYERED-TEST-STRATEGY.md](./GITHUB-ACTIONS-LAYERED-TEST-STRATEGY.md) | 连接器、Relay、Actions 与分层测试契约。 |

## 4. 当前状态的证据原则

README 和架构文档只负责导航、定义和约束，不代表所有模块已经闭环。当前实现状态以代码核查、PR 差异、验收账本和 exact-SHA Actions 证据为准。任何汇报必须区分：

- **Implemented**：代码中有可定位实现；
- **Integrated**：已接入目标调用链和权限/状态边界；
- **Verified**：对应测试在所报告 SHA 和环境真实通过；
- **Delivered**：成果已进入指定工作主线并更新权威记录。

分支整合、合并 main 和生产部署是不同操作，按当前用户授权和仓库门禁分别执行。不得把历史任务的临时限制扩大为长期禁令，也不得以生产部署尚未授权为由搁置已获授权的代码整合。

---

GPT 会话的连接器与工具操作补充见 [GPT-START-HERE.md](./GPT-START-HERE.md)。
