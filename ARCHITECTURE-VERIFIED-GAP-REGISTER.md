# 聚合体最终架构：历史核销成果映射与集成缺口台账

> **当前架构不变量（2026-12-06）**：聚合体支持两种并行 Provider 接入路径——(1) Provider 官方明确支持的账户授权协议；(2) 用户自有、官方 API Key。两者统一纳入用户隔离的 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在真实授权、模型能力和额度范围内统一调度。API Key 不会被 OAuth 替代，OAuth 也不能被 API Key-only 实现冒充；网页订阅不等于 API 权益。没有官方依据的授权方式标记 unsupported，禁止模拟登录或复用 Cookie/session。本文若记录单一接入方式或环境级 Key，只描述相应历史/当前代码切片，不代表最终架构或已验收。权威定义：[双接入架构基准](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。


- 日期：2026-12-06
- 基线 main：`3cd5adc96314b7090d05c47539213338ee278361`
- 本文状态：架构映射与整改入口；不是代码验收或整体架构完成声明
- 对应目标：AI Team Orchestrator 主产品 + AgentOS 认知内核 + Model/Runtime Gateway + Tool Hub + Workbench + Workflow Engine + Trust/Governance + Knowledge/Observability + 统一基础设施
- 关联权威文档：[CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)、[AGENTOS-COGNITIVE-ARCHITECTURE.md](./AGENTOS-COGNITIVE-ARCHITECTURE.md)、[AGENTOS-AUDIT-GOVERNANCE.md](./AGENTOS-AUDIT-GOVERNANCE.md)、[ACCEPTANCE.md](./ACCEPTANCE.md)、[WORKBENCH-HARD-CONSTRAINT-AUDIT.md](./WORKBENCH-HARD-CONSTRAINT-AUDIT.md)

## 1. 本轮架构纠偏结论

历史已通过的功能和审计项不推倒重做，也不把旧验收结果扩大成整套架构已完成。后续统一按三种状态管理：

1. **VERIFIED_REUSABLE**：已有明确代码、测试和合并证据，可作为目标架构的复用底座；只有接口不兼容或新威胁模型变化时才补测。
2. **IMPLEMENTED_NOT_INTEGRATED**：局部功能已经存在，但尚未接入统一协议、跨模块事件链、策略决策或最终交付链；不能重复实现功能本身，应补接入适配和集成测试。
3. **GAP_NOT_VERIFIED**：实现缺失、覆盖不完整，或只有文档/Mock/旧 SHA/Skipped 证据；必须建立唯一整改任务并取得当前 SHA 证据。

状态不是新的验收分母。Workbench 十项硬约束、Workbench 14/17 项（以各自权威账本当前分母为准）、AgentOS UCK、Audit Core 十个审计模块及十二个质量领域继续独立维护。本文只做跨账本映射，不相加、不重置、不替代原有核销。

## 2. 已核销/已合并成果：迁移到最终架构的位置

| 历史成果（按现有仓库记录） | 可复用实现/证据 | 最终架构归属 | 不能据此推断 |
|---|---|---|---|
| PR #377 统一认知上下文已合并，merge SHA `90e5113ef83fc1264dfae59f3e9ce7f21c60431a` | `agentContextBuild()`；Web Chat、Code Mode、Code Assist、OpenAI-compatible API、Scheduled Tasks 的有限接入；用户/仓库隔离、预算、脱敏测试；Run `46976555366` 及合并后记录 | AgentOS、P1 Orchestrator 上下文输入、P6 Knowledge | 不代表所有入口都统一；Issue/Cron 的 task lifecycle、Feishu/Dify 全链路和跨 Agent 共享上下文不因此完成 |
| PR #389 Feishu 身份绑定已合并，merge SHA `d9478757eb752efb511f172945d2da39bb0ae8fe` | 一次性绑定码、DO transaction、双向唯一性、并发/过期/重放/解绑/故障 fail-closed；FEISHU-ID-001～009；Run `46986315583` | P0 身份映射底座、AgentOS 入口适配、P5 Trust | 不代表所有外部渠道身份协议已统一；不可把渠道 user 字段当可信身份 |
| PR #385 工具 Capability 与 Dify 信任边界已合并，merge SHA `48baf5f27e503c0c17d0d221f81226b7070b38c3` | `fsToolPolicyCheck()`、`AGENT_TOOL_CAPABILITIES`、Bearer 身份、参数契约和 Dify adapter 服务端门禁 | P0 Trust 基础、P3 Tool Hub 执行门禁、Workbench 工具执行 | 不代表通用 Tool Hub 生命周期完成；不代表所有工具执行面/嵌套 schema/资源 scope/Runtime 隔离和统一审计全部核销 |
| Workbench 第 1 项 Manifest/任务清单（PR #367 已合并，详见 Workbench 专项账本） | 任务目标、Manifest、allowed_paths 和相应服务端约束及测试 | Workbench、P0 任务资源边界、UEAP Task Envelope | 不代表所有入口都显式确认资源范围；手动入口 UX 和跨模块 task/correlation 接入仍须按当前代码核对 |
| PR #333 Secret Canary 基线已合并，merge SHA `5c19f6d7279f2dd24d062d6c6fd6b24e98801923` | main 已有扫描脚本与测试 | P0 秘密泄露防护、P6 证据治理 | 不代表所有日志/事件/Artifact/外部 Provider 输出路径均已完成秘密隔离；Workbench 硬约束第 7 项仍需按全链路标准核销 |
| Workbench 十项硬约束中已核销的两项（独立账本当前明确为 2/10） | 第 1 项 Manifest（PR #367，merge SHA `c6956564a85342a39775a4b875e5fc25aaee7500`）；第 2 项结构化输出（PR #376，merge SHA `5d75fcc4965e00cfc5814788b4e8a812edd3ae3c`） | Workbench、P0 task/resource contract | 只核销原定义范围；第 3 项工具策略仍未核销，其余 7 项仍按专项账本状态逐项核对 |
| Workbench 第 2 项结构化输出契约已合并（详见 ACCEPTANCE.md 对应合并记录） | 结构化输出/编辑提案契约及对应测试 | Workbench Agent 执行协议、AgentOS 输出边界、P1 验证流程 | 不代表所有 Agent/模型/工具都遵循统一输出 Schema 或具备独立验证 |
| Workbench 既有任务生命周期与 task lineage 能力 | `codeTaskRecord/codeTaskLoad`、task_id、父子任务关联、任务事件历史、checkpoint、Manifest、Verification Result、Delivery Evidence 等已存在实现与测试（以当前 main 文件/测试为准） | P0 统一任务身份、P1 Orchestrator、P4 Workflow、Workbench | 不代表 UEAP 已全入口接入；不另建任务存储或重复 task_id 系统 |
| Workbench 权限/资源隔离和危险操作保护 | CODE_REPOS、owner/user+repo ACL、Manifest/allowed_paths、破坏性审批持久化、部分 KV/DO 隔离与 fail-closed 测试 | P0 Trust、P3 Tool Hub、Workbench | 不代表所有租户/项目/任务/资源访问路径均完成同一策略引擎强制 |
| 现有模型调用与故障控制 | `codeLLM()`、既有模型池/路由、请求级 timeout/fallback、有界循环及相关测试 | P2 Model/Runtime Gateway、P4 Workflow | 不另建模型列表；不代表跨模型能力发现、统一适配契约、全局预算/成本/延迟治理或 Runtime 隔离完成 |
| 现有 Actions/Preview/Playwright/Cloudflare Runtime 验收机制 | 分层 workflow、PR/Relay、Node/Playwright、Pages/Worker Preview、GitHub lifecycle 与专用 Runtime 测试 | P0 证据与交付基础、Workbench、P4 Workflow、P6 Observability | 历史某次全绿不代表当前 head 全绿；Skipped/Not required 不等于 Pass；L3 GitHub API 不等于真实 Worker Runtime |

**核销原则：** 上表的历史合并/测试证据只证明对应切片。实际重用前，仍须检查当前 main 中的实现是否存在、是否被后续提交改变、测试是否仍适用。不得把本文列入“可复用”当成新一轮核销通过。

## 3. 目标架构链路与现有覆盖

| 目标链路层 | 现有基础 | 主要集成缺口 | 状态 |
|---|---|---|---|
| P0 统一身份、租户、项目与授权上下文 | 用户认证、Feishu 映射、CODE_REPOS、owner guard、Manifest、Capability 已有分散实现 | 统一可信 Actor/Tenant/Project/Task Context；身份与授权决策分离；跨入口一致传递；服务端资源范围校验 | IMPLEMENTED_NOT_INTEGRATED |
| P0 UEAP / Task Envelope | task_id、task lineage、任务历史、部分 checkpoint/Manifest 已有 | 全入口 task_id、parent_task_id、correlation_id、agent_run_id、deadline、budget、cancel、approvalRef、evidenceRefs 一致；状态机由服务端校验 | IMPLEMENTED_NOT_INTEGRATED |
| P0 Audit Event Core / Evidence Ledger | 任务事件、工具/模型记录、Actions、Verification Result、Delivery Evidence 分散存在；Audit Governance 已定义事件 Schema | 统一版本化事件写入、审计先写后执行、跨模块 correlation 查询、证据引用不可变性、存储故障 fail-closed、Actor/授权/结果归因 | GAP_NOT_VERIFIED |
| P0 Trust/Governance | Capability、Bearer、Manifest、危险操作审批和部分 fail-closed 已有 | 统一 policy decision、任务/租户/资源 scope、approval 与精确参数摘要绑定、撤权传播、所有执行面反绕过、密钥隔离 | IMPLEMENTED_NOT_INTEGRATED |
| P1 AI Team Orchestrator | Agent 单体执行、模型轮换、上下文、工具循环、只读 Planner 设计素材存在 | 两个以上独立 Agent/模型/Runtime 的真实分工、任务图、依赖/并行、handoff、互审、冲突裁决、预算、停止、取消/恢复和最终交付 | GAP_NOT_VERIFIED |
| P2 Model & Runtime Gateway | 既有 codeLLM()/模型池、部分 provider adapter 和模型调用入口 | 统一 ModelRequest/Response/Capability/Runtime Adapter；统一身份、预算、超时、限流、重试、降级、成本/延迟与审计；支持本地/远程 Runtime | IMPLEMENTED_NOT_INTEGRATED |
| P3 Tool Hub | 工具 API、OpenAPI 描述、Capability 门禁、Connector/MCP 相关素材 | 通用目录/Registry、来源/许可证/版本/制品校验、安装/连接/启停/升级/撤权生命周期、跨 Runtime 兼容和用户管理面 | GAP_NOT_VERIFIED |
| P4 Workflow Engine | Cron/Issue Agent、Actions、task status、timeout、checkpoint/rollback 的局部实现 | 通用队列/Scheduler、持久化状态机、幂等键、全任务 deadline、取消传播、失败恢复、重试预算、补偿动作和跨 Agent 子工作流 | IMPLEMENTED_NOT_INTEGRATED |
| P5 Trust/Governance 控制平面 | 现有身份/Capability/Manifest/审批门禁 | 统一策略服务、租户策略适配器、审批服务、密钥服务、运行时隔离和跨模块策略审计 | IMPLEMENTED_NOT_INTEGRATED |
| P6 Knowledge & Observability | 用户/项目记忆、任务记录、运行日志、测试证据与文档 | 统一事件/证据查询、质量/成本/延迟/失败归因、跨项目知识引用、保留/脱敏/访问控制、审计回放 | IMPLEMENTED_NOT_INTEGRATED |
| P7 Agent 生态与标准协议 | 已有 API/工具 schema/外部 Agent adapter 的局部基础 | 标准 Agent Manifest/Capability 版本、ACP/A2A/MCP 边界、Registry/发现、签名/信任/兼容性与生态治理 | GAP_NOT_VERIFIED |

## 4. 统一跨模块契约（必须复用，不各自发明）

所有执行入口和模块围绕同一个逻辑 Execution Context / UEAP Envelope 传递以下字段；按需可选，但身份、授权和资源范围不得由下游自行补造：

- 身份：`tenantId`、`userId`、`actorId`、`actorType`、`authnMethod`
- 项目与任务：`projectId`、`taskId`、`parentTaskId`、`correlationId`、`agentRunId`
- Agent：`agentId`、`parentAgentId`、`role`
- 授权：`authorizationContext`、`policyDecisionId`、`capabilitySet`、`resourceScope`、`approvalRef`
- 执行控制：`deadline`、`budget`、`cancelSignal`、`idempotencyKey`
- 证据与协议：`traceId`、`eventId`、`schemaVersion`、`evidenceRefs`

强制区分：
1. 身份认证证明“是谁”，授权判定证明“允许做什么”；身份字段不能替代策略结果。
2. Audit Event Core 记录事实；UEAP 定义任务/交接契约；Orchestrator 决定分工；Workflow Engine 管理可恢复状态；不得混成一个模块。
3. 执行器只能消费可信上游授权结果和 scope，不能自行扩权、推断租户策略或用请求体身份字段覆盖认证主体。
4. 事件记录不等于业务状态；Observability 不作为任务状态数据库。
5. 同一 tenant/user/project/task 的数据隔离必须由服务端适配器和资源访问层强制，不依赖前端过滤或调用方自律。
6. 各模块不维护自己的租户白名单/模型清单/任务存储/审计数据库；通过版本化接口接入统一 Registry、Policy、Model Adapter、Task Store 和 Audit Core。

## 5. Workbench 第三项与 P5 的正确边界

Workbench 第三项工具策略审计仍按 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` 的独立核销标准处理，不因本架构映射而提前销项。

PR #399 是出网执行层整改分支。当前已记录的租户感知出网切片要求：
- 上游传入可信 `authContext`（tenantId、userId、allowedDomains）；缺失则拒绝。
- 可替换 `getTenantPolicy(tenantId)` 提供租户策略；执行器只消费 allowedDomains，不自建全局租户权限规则。
- `rpEgressFetch()` 只负责执行边界：HTTPS/443、拒绝 IP literal、DNS 地址检查、逐跳重定向校验、敏感头过滤、GET/no body、无 EGRESS binding 默认拒绝、无 global fetch fallback。
- A 租户访问 B 租户域名必须以 403 `TENANT_DOMAIN_DENIED` 拒绝，记录 `tenant_isolation/deny_tenant_domain_scope`；不能误报为 SSRF。
- 日志必须带 tenantId 并可按租户查询；真实租户授权由未来 P5 Trust/Governance 决定。
- Gateway 策略保持创建但未激活；不作为 Worker 出网安全证据。不绑定 `cf1:network`，不改 Cloudflare 资源、不部署、不合并，PR #399 保持 Draft。

PR #399 当前查询到的 head 为 `20e33d219768c9140c48728316c03975b9df2120`。PR 分支文档记录的租户出网代码/测试 SHA 为 `3bc6e42f666f965a7ee83fafb01eac794b5113d9`，Run `47544981854` 的 L1 911/911、L2 124/124、L3 PASS；该证据只证明对应分支切片的测试范围，真实 EGRESS resolver/transport 与连接时 DNS pinning 尚未完成，且此分支尚未合并 main。必须在本次执行时重新核对精确 HEAD 与 Run，不可沿用此快照冒充最新证据。

## 6. 首批真实集成缺口（按避免返工优先级）

| 优先级 | 缺口 | 必须核销的代码/测试证据 | 归属 |
|---|---|---|---|
| G0 | 统一 Execution Context / UEAP 贯穿 | 各入口到 Worker/Agent/Tool/Model/Workflow 的字段契约、缺失/篡改拒绝、父子任务关联与跨模块 correlation 测试 | P0 + P1/P2/P3/P4/P5 |
| G0 | 统一服务端 Policy Decision 与 resource scope | tenant/user/project/task/repo/ref/path/network 资源边界；默认拒绝；跨租户/跨项目/跨任务越权与旁路测试 | P0 + P5 |
| G0 | Audit Core 真实事件写入和证据关联 | 事件 Schema 版本、先审计后副作用、拒绝/失败/取消/重试记录、evidenceRefs、查询和审计存储故障 fail-closed | P0 + P6 |
| G0 | 任务状态与事件状态分离 | 服务端状态机、幂等、deadline、cancel、checkpoint/recovery；事件只记录状态迁移事实 | P0 + P4 |
| G0 | ProviderAccount 身份归属与 AuthGrant 生命周期 | 服务端认证身份绑定账户；同品牌多账户；OAuth/API Key/CLI/Runtime 授权登记；scope、过期、刷新、撤销、跨用户拒绝 | P0 + P5 |
| G0 | AI Credential Store 强制加密 | 凭据只存受控加密存储；密钥版本/轮换；缺密钥、密文损坏、解密失败 fail-closed；秘密扫描 | P0 + P5 + P6 |
| G1 | ProviderAccount-aware Model Gateway 与额度治理 | provider capability、auth source、账户级模型选择、计费/额度归属、同一用户授权集内有界 fallback、撤销传播和审计 | P2 + P5 + P6 |
| G1 | 跨品牌 AI Team Orchestrator | Planner/Executor/Reviewer 使用不同已授权 ProviderAccount；handoff 上下文裁剪、互审、冲突、预算、停止和交付 | P1 + P2 + P5 |
| G1 | 模型/Runtime Adapter 统一 | provider capability、auth source、预算、超时、限流、降级、取消传播、结果审计 | P2 |
| G1 | Tool Hub Registry 与生命周期 | 目录/来源/许可证/版本/制品校验/安装连接撤权；调用仍由 P5 policy 门禁 | P3 + P5 |
| G1 | 两 Agent/两 Runtime 的真实团队闭环 | Planner→Executor→Reviewer，独立角色、交接、互审、冲突、停止、证据和交付 | P1 |
| G1 | Knowledge/Observability 统一查询 | 按 tenant/project/task/correlation 查询事件、成本、质量、失败和交付证据 | P6 |
| G2 | Agent 生态协议与注册 | Manifest/Capability 版本、互操作、信任、发现和兼容性验证 | P7 |

## 7. 整改与验收方法

每个 G 项必须建立稳定 `cognition_id` / `remediation_id`，复用现有 Audit Core 事件 Schema，不建立第二套审计系统。流程为：

`COGNITION_SYNCED → IMPLEMENTATION_MAPPED → REMEDIATION_IN_PROGRESS → EVIDENCE_PENDING → VERIFIED → MERGED_AND_RECORDED`

- 先核对 main、所有相关 PR/分支和历史测试，标记复用、缺口、重复、依赖和风险。
- 每个真实缺口只设一个主整改任务；跨模块以子任务/关联 ID 管理，不复制同一功能。
- 覆盖正向、拒绝、越权、绕过、故障注入、并发/重放和恢复场景。
- 失败先读取完整 Job/Step 日志，定位根因再集中修复；不得盲目重复旧 SHA 的 Run。
- 每层记录完整 SHA、测试范围、Run/Job、真实 Runtime/Preview、审批和剩余风险。
- 文档、Mock、静态分析、SKIPPED、旧 SHA 和单项 L1/L3 均不能替代整项核销。
- 通过后按授权合并并更新 ACCEPTANCE 与本台账；未经明确授权不合并 main、不生产部署、不修改真实 Cloudflare 资源。

## 8. 当前状态

- 本文完成：架构映射与缺口基线建立。
- 代码实现：本文不代表任何新代码已实现。
- 测试：本文不产生新测试通过结论。
- PR #399：保持 Draft、未合并；Workbench 第三项仍未核销。
- 下一步执行应从 G0 的实现入口映射开始，优先检查已有 task/actor/Manifest/Capability/Approval/Event 代码，避免重建；先做真实缺口，不从文档直接开新框架。


## 2.1 已核销项目的分母校准（防止架构映射误计数）

- Workbench 十项硬约束：权威专项账本明确记录 **2/10 已核销**，分别为第 1 项 Manifest（PR #367）和第 2 项结构化输出（PR #376）；第 3 项工具策略仍未核销。其余项目不能因其他 PR 的相关子能力合并而自动销项。
- PR #385 虽已合并并通过完整验收，但它是 AgentOS/Tool Capability/Dify trust-boundary 的已实现子集，不是 Workbench 硬约束第 3 项的销项证据。
- PR #333 Secret Canary 已合并，属于可复用的秘密扫描基线；不能因此将 Workbench 第 7 项或全链路秘密隔离自动标记为完成。
- AgentOS UCK、Workbench 14/17 项与 Audit Core 另有独立验收记录。本台账当前只引用可从 main 权威记录明确确认的合并成果；其余项目必须逐项从对应账本抽取最新核销结论，不能根据旧快照或 PR 标题推断。


## 9. 产品主语纠偏：用户自有多品牌 AI 账户协作

### 9.1 正式产品定义

聚合体的核心价值是：**用户绑定自己有权使用的不同品牌 AI 平台账户，由聚合体在账户授权和资源边界内编排不同品牌 AI，形成可分工、交接、互审、纠错和交付的 AI 团队。** “多模型 API 调用”是底层能力，不是完整产品能力。不得把 Provider、ProviderAccount、AuthGrant、Model、Agent、Runtime 混为同一对象。

- Provider：品牌/服务方；ProviderAccount：当前聚合体用户绑定的该平台账户；AuthGrant：供应商授权及 scope/生命周期；CredentialRef：秘密保管系统中的非秘密引用；Model：账户授权范围内可调用模型；Agent：角色化执行主体；Runtime：执行环境。
- 网页订阅、官方 API、供应商 OAuth、官方 CLI/订阅认证和本地 Runtime 是不同授权路径。必须逐 Provider 验证正式支持、条款、费用、scope、刷新/撤销和额度语义；不得推断网页订阅自动包含 API 权限。
- 禁止浏览器 Cookie/网页会话令牌/密码抓取与通用复用，禁止绕过登录、订阅、验证码或访问控制。凭据值只进入受控 Credential/Secret Store；文档、任务信封、事件和日志仅保留非秘密引用及脱敏元数据。不得复用 Feishu 的可选加密/明文 fallback 路径保存 AI Provider 凭据；加密密钥缺失、密文损坏或密钥版本未知时拒绝读取/写入并提示重新授权，不得降级明文。
- Agent 只能使用当前已认证 user/tenant 拥有且策略允许的账户；请求体不得指定或覆盖账户归属。跨 Provider handoff 仅传递当前任务所需、经过资源权限裁剪的上下文；不得自动转发私有会话历史。

### 9.2 新增架构映射（不重置既有分母）

| 能力/缺口 | 架构层 | 现有基础 | 真实缺口与核销标准 | 状态 |
|---|---|---|---|---|
| ProviderAccount 身份与归属 | P0 / P5 | 聚合体用户认证、Feishu 稳定身份映射 | 服务端绑定当前 user/tenant；同品牌多账户；解绑/撤销；跨用户/租户串用默认拒绝 | GAP_NOT_VERIFIED |
| AuthGrant 与授权生命周期 | P0 / P2 / P5 | 已有 Provider/model 配置和部分凭据路径（需按 main 核实） | 按 Provider 实现官方 OAuth/API Key/CLI/Runtime 授权；scope 最小化；过期、刷新、撤销、故障 fail-closed；不暴露秘密 | GAP_NOT_VERIFIED |
| ProviderAccount-aware Model Gateway | P2 | main 的 codeLLM() 使用 Worker 环境级 OPENROUTER_KEYS/GROQ_KEYS/NVIDIA_KEYS 等配置，执行 provider/model fallback | 当前未发现按用户绑定 ProviderAccount/AuthGrant 的服务端数据模型或账户级调用选择；需实现账户归属、授权解析、额度/计费归属、同用户授权集内有界回退；跨用户/未授权拒绝。worker.js 的 fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时退回明文 JSON，不能复用于 AI 凭据；新 Credential Store 必须在加密密钥缺失/解密失败时 fail-closed，并具备版本化密钥轮换 | GAP_NOT_VERIFIED |
| Account-aware Team Orchestrator | P1 | 单 Agent 工具循环、共享上下文和模型 fallback | Planner/Executor/Reviewer 可使用不同已授权品牌账户；交接上下文裁剪；账户选择、失败切换、互审与停止可追溯 | GAP_NOT_VERIFIED |
| ProviderAccount 审计 | P6 / AG-01/03/04/05/09/10 | AG 事件 Schema 已定义身份、模型和授权字段 | 当前未发现 account/grant 引用与 ProviderAccount 生命周期事件；增加非秘密 account/grant/auth_mode/billing_owner 引用，记录绑定、撤销、路由、额度、fallback；查询能回答调用账户归属 | GAP_NOT_VERIFIED |
| Provider 授权与成本验收 | P2 / P5 / P6 | 既有模型路由与请求级超时/fallback | 分开记录订阅权益/API 计费/CLI 授权；额度耗尽、撤销、过期和费用估算测试；不得跨用户自动借用额度 | GAP_NOT_VERIFIED |

### 9.3 UEAP / 事件字段扩展

在现有 UEAP 中增加可选但在模型调用事件中必填的非秘密引用：providerId、providerAccountRef、authGrantRef、authMode、credentialRef、billingOwnerRef、routingReason、fallbackFromAccountRef。字段由服务端从已验证授权上下文注入，不信任客户端提交的 owner/user/account 值；不得在 Envelope 中携带凭据秘密。所有 Provider 调用均关联 tenantId/userId/projectId/taskId/correlationId/agentRunId 和 policy decision。

### 9.4 必须核销的账户协作测试

1. 同一用户绑定两个不同品牌和同品牌多个账户，账户列表/选择只显示当前用户拥有的有效授权。
2. A 用户尝试读取、调用、切换 B 用户账户；伪造 user_id/account_id/providerAccountRef；全部在副作用前拒绝。
3. OAuth/API Key/CLI/Runtime 各按其官方能力测试；网页订阅未获官方 API 授权时不得伪装成 API 可调用。
4. 授权过期、刷新失败、撤销、scope 收缩、额度耗尽、Provider 429/5xx；行为有界、可解释、记录审计，不静默跨账户扩权。
5. Planner 使用品牌 A、Executor 使用品牌 B、Reviewer 使用品牌 C（在测试环境提供可用账户/Mock 授权时），验证 handoff、上下文最小化、账户归属、费用/额度和结果追踪。
6. 审计能回答“哪个用户授权的哪个账户，被哪个 Agent 在哪个任务中调用了哪个模型”，且日志扫描无 Token/API Key/Cookie/密码泄露。

以上新增的是架构缺口映射和验收场景，不改变 Workbench 10 项、14/17 项、AgentOS UCK、Audit Core 十模块/十二领域既有分母。文档映射完成不等于代码实现、测试、合并或产品验收完成。


### 9.5 main 源码初盘证据（2026-12-06）

对 PR #667 基线 main（仓库内容 ref 指向 3cd5adc96314b7090d05c47539213338ee278361）进行源码/文档核对：
- worker.js 当前模型池通过 Worker 环境变量配置供应商密钥（如 OPENROUTER_KEYS、GROQ_KEYS、NVIDIA_KEYS 等），codeLLM() 构建 Provider/Model 目标并执行 fallback；这是服务端共享配置，不是用户逐个绑定的 ProviderAccount/AuthGrant。
- worker.js 已有 Feishu OAuth 授权码、刷新令牌、scope 与用户令牌隔离实现，但它是 Feishu 外部协作平台授权，不能当作 OpenAI/Anthropic/Google 等 AI Provider 的 OAuth 接入。其 fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时返回明文 JSON，因此不能直接复制为 AI 凭据存储；AI Credential Store 必须强制加密且无明文 fallback。
- AI-TEAM-ROADMAP.md 已规划“用户连接自己合法拥有或获授权使用的 AI 模型、Agent 与 Runtime”，并区分官方 OAuth/API Key/CLI/本地 Runtime；本次将其细化为 ProviderAccount/AuthGrant 生命周期、账户级路由和审计验收。
- CORE-CAPABILITY-ARCHITECTURE.md 与 AI-TEAM-ROADMAP.md 均说明现有 codeLLM()/runWorkChat() 不是 Team Orchestrator；main 初盘未发现结构化多 Agent handoff 闭环。
- 因此：ProviderAccount 账户管理、AI Provider 授权生命周期、账户级路由/额度隔离、account-aware 审计，以及真实跨品牌账户协作均为未核销缺口。不得将现有 provider fallback、Feishu OAuth 或模型探针误记为上述能力完成。

源码映射属于初盘证据，不等于完整代码审计；后续整改必须继续检查所有入口、凭据持久化、租户 scope、直连路由和 fallback 旁路。


源码定位补充（main base commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47）：codeLLM() 位于约第 450 行，读取 env.CODE_MODELS / OPENROUTER_KEYS / GROQ_KEYS / NVIDIA_KEYS；fsLlmPlan()/fsLLMMsgs() 位于约第 8219/8248 行，按 Worker 环境级 key 选择供应商；runWorkChat() 位于约第 9735 行，单 Agent 循环调用 fsLLMMsgs()；Feishu fsCryptoKey()/fsUSeal()/fsUOpen() 位于约第 9326 行，FEISHU_TOKEN_KEY 缺失时 fsUSeal() 返回明文 JSON；Feishu fsOAuthToken() 位于约第 9343 行。以上定位用于后续整改从真实代码入口开始，不把 Feishu OAuth 当作 AI Provider OAuth，也不把环境级模型轮换当作用户账户路由。


## 10. ProviderAccount / Model Gateway / AI Team implementation status (2026-12-06)

A first integrated code slice exists on `feat/provider-account-g0-20261206`; it is not overall acceptance closure.

| Gap | Current code evidence | Status |
|---|---|---|
| G0 account identity / ownership | `providerAccountAuthUser`, `providerAccountsEndpoint`, owner-scoped KV keys, cross-user tests | Partial implementation |
| G0 AuthGrant lifecycle | local registration, provider model-list probe, local expiry, rotation reset, revoke; chat capability only after successful model call; per-owner/per-account DO serializes verify/rotate/revoke/record_chat_success (PACC-G0-042–049, code SHA b31073df791de3ad0d73292dc52bfe585d575d93, Run 47569847422) | Partial; no atomic transaction across KV/audit writes, no deployed DO runtime acceptance, OAuth/refresh/provider-side revoke/scope introspection open |
| G0 Credential Store | AES-GCM, versioned keyring, AAD, fail-closed, rotate/rollback tests | Partial; bulk re-encryption/retirement and durable orphan janitor open |
| G1 Model Gateway | `providerAccountChat`, explicit `provider_account_id` on web/OpenAI-compatible chat, provider adapters | Partial; other internal model routes still use legacy environment credentials |
| G1 budgets/fallback | per-call token cap, optional configured per-call USD ceiling, explicit same-owner fallback | Partial; no atomic daily/monthly quota or billing reconciliation |
| G1 Team Orchestrator | `aiTeamRun`: distinct provider Planner/Executor/Reviewer, bounded sequential handoffs | Partial; no durable queue/checkpoint/cancel/recovery/approval/parallel scheduling |
| G1 account audit | `providerAuditAppend/List`, account/model/task/agent event linkage | Partial; KV is not cryptographic/tamper-proof and Audit Core/UEAP integration remains open |

The 2026-12-06 implementation branch has targeted normal/exception/cross-user/bypass tests. Mock provider responses do not prove live vendor credentials or production secrets. Do not mark any of these five overall architecture items accepted until the remaining work and exact-SHA evidence are closed.

## Provider Account 双接入模式架构映射（2026-12-06）

**目标架构已统一：官方账户授权与用户自有 API Key 并行接入，不是二选一。** 两者统一进入用户隔离 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在账户实际授权、模型能力、额度和策略范围内调度。

| 子项 | 当前可复用实现 | 当前缺口/状态 | 核销要求 |
|---|---|---|---|
| 用户自有 API Key | PR #721 的 API Key ProviderAccount、验证能力、生命周期与主要模型入口绑定切片 | 当前分支实现状态需以最新 SHA 和测试复核；不能扩大成全入口或真实 Provider 验收 | owner isolation、加密、verify/rotate/revoke、能力校验、无静默共享 Key fallback；Mock 与真实 Provider 证据分开 |
| 官方账户授权 | 现有外部平台 OAuth 仅可作为协议实现经验，不能视为 AI Provider OAuth 已完成 | AI Provider 逐家官方授权支持矩阵、回调/设备授权适配器、state/PKCE、token lifecycle、scope 证据均未整体核销 | 每家 Provider 提供官方依据和独立适配/负向测试；不支持的方式标记 unsupported |
| 双路径统一调度 | 现有 Model Gateway / AgentOS 设计基础 | auth_mode、grant source、CredentialRef、scope evidence、model capability、budget 和审计字段需形成统一契约 | 两种路径均进入同一 Gateway policy 与事件链；不得跨用户/租户回退 |
| 内部与 Cron 模型入口 | 现有部分路径仍使用 Worker 环境级 Provider Key | 这些是历史服务主体路径，不等同用户 ProviderAccount；不得作为用户请求静默 fallback | 每个内部任务显式绑定服务主体与授权范围；用户任务迁移到 ProviderAccount 并独立验收 |

本节不新增或重置任何既有审计分母；G0 仍 OPEN。完整对象、安全和验收规范见 [PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。

## 2026-12-06 — ProviderAccount lifecycle concurrency gap update

The post-chat capability promotion bypass found during G0 second-batch work is now routed through the same per-owner/per-account Durable Object queue as verify, rotate and revoke. The DO rechecks active verified grant state before promoting `chat:completions`; queued revoke/rotation cannot be overwritten by a late model response. Missing coordinator binding fails closed. Audit failure after the metadata write attempts rollback and reports rollback failure explicitly.

Evidence: code SHA `b31073df791de3ad0d73292dc52bfe585d575d93`; PACC-G0-042–049 PASS; Run [47569847422](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47569847422), L1 903/903 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED.

This is a partial G0 gap closure only. L1 uses a mocked DO namespace/in-memory KV; no deployed DO runtime, real Provider credentials, OAuth/official-account authorization or L4 device evidence was produced. Do not mark the entire G0 row complete or change any unrelated audit denominator. The Workbench tool-policy audit remains separately OPEN.

## 2026-12-06 — Provider auth capability discovery

The Worker now exposes per-Provider auth capability metadata and rejects explicitly requested but unimplemented auth modes. The official-source matrix distinguishes Google Gemini's documented OAuth authorization-code flow (not yet implemented), OpenAI API WIF / Codex workspace WIF, Anthropic service-account WIF / App Attest, and prohibited third-party Claude.ai credential/session reuse. Other Provider OAuth modes remain unverified and disabled.

Evidence: PACC-G0-050/051 PASS; code/test SHA `a91bd9277a8f04a7ce0c15516805d693bca74cd1`; Run [47570846792](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47570846792), L1 905/905 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED. The registry does not implement any OAuth flow and does not close the official-account authorization gap. See [PROVIDER-AUTH-CAPABILITY-MATRIX.md](./PROVIDER-AUTH-CAPABILITY-MATRIX.md).


## 2026-12-06 — G0 implementation progress after baseline mapping

**New verified slice:** Provider Gateway / AI Team correlation binding.

- Code/test SHA `b24b99b8730b2aa8b0b316be31e650ae2b20d381`; Run [47597914058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47597914058): L1 917/917 PASS; L2 NOT REQUIRED; L3/L4 SKIPPED.
- Implemented: shared task-level `correlation_id`, per-Agent `agent_run_id`, explicit handoff edge identity, schema-v2 correlated model/audit events, and malformed-ID rejection before Provider dispatch.
- Classification: **IMPLEMENTED_NOT_INTEGRATED**, not VERIFIED_REUSABLE and not overall G0 acceptance. Only the ProviderAccount Model Gateway / current three-provider AI Team helper are covered.
- Preserve the existing G0 records and PRs: #679 (encrypted owner-scoped ProviderAccount lifecycle), #721 (provider verification and primary Model Gateway enforcement), #951/#952/#953/#978 (Local Runtime vault, execution core, and SIWC bridge stack). They remain Draft/stacked; do not treat their local validation as main-merged or overall G0 completion.
- Remaining P0 gaps: end-to-end UEAP Task Envelope with server-derived project/repo/ref/path scope; unified server-side Policy Decision and approval linkage; correlation propagation through every internal model/tool entrypoint; Audit Core/Evidence Ledger integration and high-impact fail-closed persistence; complete lifecycle/refresh/revoke/scope and real-runtime acceptance.


## 2026-12-06 — UEAP correlation propagation across existing model entrypoints

- Code/test SHA: `b3bd41b8dd23923cb7a42eb07479dfc1795c9869`.
- Exact-head test-project Run [47598425188](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47598425188): **SUCCESS**; L1 **918/918 PASS**; L2 **NOT REQUIRED**; L3 **SKIPPED**; L4 **SKIPPED**.
- Server-generated `correlation_id` and per-agent `agent_run_id` now propagate through the current Web Chat `runWorkChat` → `providerAccountPrompt` path, repeated Code Agent `codeLLM` calls, Feishu `fsLLMMsgs` loops, and translation/Riva/fallback/summary Provider calls.
- Provider context objects retain their IDs across repeated model calls in the same execution. Separate translation sub-agents receive distinct run IDs while sharing the parent correlation.
- PACC-G0-062 adds regression contracts for these propagation paths. The first run, 47598339534, exposed a test-harness mismatch: the isolated `runWorkChat` VM omitted the Worker runtime `crypto` global. The harness now injects Node `webcrypto`, matching the Worker runtime contract; the final run passed 918/918. This was a test-harness fix, not a relaxation of product behavior.

**Still not G0-complete:** this propagation does not yet create a server-derived project/repo/ref/path resource scope or unified Policy Decision, does not bridge every Dify/connector/scheduled/automation route, and does not provide a complete tamper-evident Evidence Ledger. Overall G0 remains OPEN; this is IMPLEMENTED_NOT_INTEGRATED.


## 2026-12-06 — server-authoritative execution identity on public model routes

- Code/test SHA: `01bcb42c2565827478b461e0cf59943733d41506`.
- Exact-head test-project Run [47599150226](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47599150226): **SUCCESS**; L1 **920/920 PASS**; L2 **NOT REQUIRED**; L3 **SKIPPED**; L4 **SKIPPED**.
- The direct `/api/provider-accounts/:id/chat/completions` route now constructs a strict allowlisted model input. The server generates canonical task, agent, correlation, and agent-run IDs; caller-supplied identity/resource/policy/approval claims are not forwarded. A caller task label is returned only as `client_task_ref`.
- `/api/chat`, `/api/file/ai`, `/api/translate`, and the account-aware `/v1/chat/completions` route now use server-generated execution IDs and fixed server-side Agent labels. Translation model/fallback/summary calls share the server task and correlation while using distinct Agent-run IDs.
- `aggTranslate`, `tryAllFree`, `rivaTranslate`, `fsLLMMsgs`, `codeLLM`, and Web Chat Provider prompts propagate the execution context rather than independently trusting client labels.
- PACC-G0-063 dynamically verifies the direct ProviderAccount route ignores spoofed task/agent/correlation/run IDs and drops forged project/resource/policy/approval claims. PACC-G0-064 protects the other public route contracts.
- Failed-run triage: Run 47599069690 failed because the new static contract test used the wrong route path (`/api/file-ai`); the actual route is `/api/file/ai`. The test anchor was corrected; final run above passed. No product assertion was weakened.

**Remaining G0 gaps:** Workbench task/repository/ref/path ownership still needs a single server-derived UEAP resource scope and Policy Decision; Local Runtime approval references still need the common approval contract; Dify, connector, scheduled and other service-principal paths still need end-to-end actor/resource binding; the Evidence Ledger is not yet a unified tamper-evident event chain. Overall G0 remains OPEN.


## 2026-12-06 — server-owned task/Agent identity across public Provider routes

- Code/test SHA: `01bcb42c2565827478b461e0cf59943733d41506`.
- Exact-head Run [47599150226](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47599150226): **SUCCESS**, L1 **920/920 PASS**, L2 **NOT REQUIRED**, L3/L4 **SKIPPED**.
- Direct ProviderAccount chat no longer forwards caller-supplied task/agent/correlation/run IDs or project/resource/policy/approval claims. It creates a server-owned task, fixed `provider-account-api` actor label, correlation and Agent-run IDs; the old client task label is returned only as `client_task_ref`.
- Web Chat, File AI, Translate and OpenAI-compatible Provider routes also use server-generated execution IDs. Translation subcalls share one task/correlation and receive distinct Agent-run IDs. The response exposes trace IDs where the API contract supports it.
- PACC-G0-063 verifies the direct route dynamically with forged task/agent/correlation/run IDs and forged project/resource/policy/approval claims. PACC-G0-064 protects server-derived IDs and Agent labels across the other public route implementations.
- Failed-run triage: Run 47599069690 failed because the new test used `/api/file-ai`, but the actual route is `/api/file/ai`; corrected the test anchor. Final exact-head Run 47599150226 passed all 920 tests.

**Still open:** Provider model invocation and WorkChat/Feishu tool execution now have action-specific default-deny policy slices, and dangerous-tool approval is bound to the current user and execution context. These are not yet one shared cross-action UEAP policy engine. Per-tool resource ownership still relies on individual tool handlers; Local Runtime enqueue/approval, service-principal, connector, Dify and scheduled paths still need the same actor/resource/policy contract. Audit Core/Evidence Ledger remains incomplete. G0 is not accepted or closed.


## 2026-12-06 — G0-1: server-authoritative Workbench resource scope reaches Provider Gateway

- PR #721 remains **Draft/open**, based on `feat/provider-account-g0-20261206`; no main merge and no production deployment.
- Code/test SHA: `6fb66ca772e01b930936914fac56b506699927ab`.
- Exact-head test-project Run [47602614751](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47602614751): **SUCCESS**; L1 **921/921 PASS**; L2 **NOT REQUIRED**; L3 **SKIPPED**; L4 **SKIPPED**. No Browser/Preview/real Worker Runtime result is claimed.
- Workbench `codeProject` persists the immutable task Manifest, reloads it through owner/repository/task-scoped `codeTaskLoad`, and only then attaches the project/ref/allowed-path scope to Provider model calls. The scope carries no caller-asserted `verified` trust flag.
- Provider Gateway requires an explicit resource scope for the `code-project` and `code-auto-repair` Agent identities; missing scope fails with `EXECUTION_RESOURCE_SCOPE_REQUIRED` before Provider dispatch. The caller-asserted `verified` marker is rejected.
- `providerPolicyEvaluateModelCall` implements policy version `g0-provider-policy/1`: only the explicit server Agent allowlist and action `provider.model.invoke` can be allowed; unsupported actions and unregistered Agent identities default deny. The allow/deny `policy.decision` event is persisted before model intent and Provider dispatch; policy-audit storage failure stops the call.
- The server-issued `policy_decision_id` and version are carried by model intent/dispatch/result/failure and capability events. The serialized capability writeback reloads the owner-scoped decision and checks decision effect, action/version, user, task, Agent, account, model, correlation, Agent-run, project/resource scope and a five-minute freshness window before updating account capability.
- `providerExecutionScopeResolve` independently reloads the authoritative task record and requires exact owner, repository, task, base ref, and sorted allowed-path equality before Provider dispatch. The serialized post-call capability writeback repeats the same authoritative check; a widened or changed scope cannot be written back as verified capability.
- PACC-G0-065 covers missing task manifest, forged `verified:true`, valid owner-scoped manifest, normalized audit fields, and path widening. Invalid scope is rejected before the Provider request; the accepted call's `model_call.intent` and `provider_account.capability_verified` events carry the normalized project/resource scope.
- Failed-run triage (no failures hidden): Runs **47600223449** and **47601171969** exposed stale auto-repair VM dependencies and an obsolete model-call contract assertion; the test harness now supplies the task-manifest dependencies and asserts the current provider-context call. Run **47601322253** exposed an outdated assertion naming the previous scope normalizer. Runs **47601539882** and **47601616564** exposed old tests still expecting the caller-controlled `verified` marker; those contracts and the PACC-G0-065 fixture were corrected to test the marker's rejection and manifest-backed acceptance separately. Run 47602509939 exposed two stale test expectations: PACC-G0-063 incorrectly rejected the newly server-issued policy decision ID, and PACC-G0-066 counted only model POSTs but expected the GET verification probe too. The assertions now distinguish server-issued from client-forged IDs and count the model POST correctly. The final exact-SHA Run above passed all 922 L1 tests.
- State: **G0-1 partial integration improved; IMPLEMENTED_NOT_INTEGRATED.** This does not close shared Policy Decision, common approval linkage, cross-entrypoint actor/resource coverage, or the Audit Core/Evidence Ledger. Overall G0 remains **OPEN**.


## 2026-12-06 — G0-2: WorkChat/Feishu tool policy and approval binding

- Code/test SHA: `f24d80ebf35bcd017ed4fdf6f6c14ceeedac7a4f`; exact-head Run [47604347964](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47604347964) **SUCCESS**; L1 **925/925 PASS**; L2 **NOT REQUIRED**; L3/L4 **SKIPPED**.
- The Worker no longer trusts the model's `confirmed` output. A dangerous-tool pending approval is bound to actor user, chat, task, correlation ID, Agent-run ID, Agent identity, project/repository context, tool name, exact argument SHA-256 fingerprint, approval ID and five-minute expiry. On the confirmation turn the Worker restores the original execution context and executes only the stored arguments; model-rewritten arguments, context mismatches, expiry or a non-explicit user response do not authorize execution.
- Explicit confirmation is derived from the current user message using a narrow confirmation phrase allowlist. The model cannot self-approve by returning `confirmed:true`; pending operations are cancelled when the current message is not an explicit confirmation.
- `g0-agent-tool-policy/1` writes an owner/task/Agent/correlation-bound `policy.decision` before `tool.read` or `tool.write` execution. It records the tool name, project context and exact argument fingerprint; policy-audit write failure prevents the tool call. `feishuAgentPlan` read tools now use the same execution gate. `tool.execution.completed/failed` events link back to the policy decision.
- Regression evidence: TOOL-POLICY-009 rejects model self-approval; TOOL-POLICY-010 checks user/chat/task/correlation/Agent-run/project and argument binding; TOOL-POLICY-011 checks default deny and audit fail-closed; FEISHU-ADMIN-004 covers the read-only plan path.
- Failed-run triage: Run **47603330377** exposed a stale static execution-order assertion and a test harness reference to a removed variable; Run **47603433729** exposed a pending-approval test using a placeholder instead of the actual SHA-256 fingerprint; Run **47603570663** exposed an incorrectly escaped VM source newline; Run **47604147204** exposed the Feishu plan test harness missing the new `fsToolPolicyExecute` dependency. These were corrected; the final exact-SHA Run above passed all 925 L1 tests.
- Residual boundary: this policy binds exact tool arguments and project metadata, but it does not yet replace per-tool resource authorization with a shared server-side resource-policy registry. Tool-specific owner/resource checks still need a full inventory and adversarial bypass audit. The current audit store is not yet the unified hash-chained Evidence Ledger. Overall G0 remains **OPEN**.
