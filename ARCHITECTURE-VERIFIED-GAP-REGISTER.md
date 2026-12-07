# 聚合体最终架构：历史核销成果映射与集成缺口台账

- 日期：2026-12-06
- Original source-inspection baseline main: `3cd5adc96314b7090d05c47539213338ee278361` (historical; used for the initial 2026-12-06 code scan). The refreshed repository-wide PR inventory baseline is recorded in §13 and supersedes this SHA for current branch comparisons.
- 本文状态：架构映射与整改入口；不是代码验收或整体架构完成声明
- 对应目标：Total Agent orchestration 主产品 + AgentOS 认知内核 + Model/Runtime Gateway + Tool Hub + Workbench + Workflow Engine + Trust/Governance + Knowledge/Observability + 统一基础设施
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
| P1 Total Agent orchestration | Agent 单体执行、模型轮换、上下文、工具循环、只读 Planner 设计素材存在 | 两个以上独立 Agent/模型/Runtime 的真实分工、任务图、依赖/并行、handoff、互审、冲突裁决、预算、停止、取消/恢复和最终交付 | GAP_NOT_VERIFIED |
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
| G1 | 跨品牌 Total Agent orchestration | Planner/Executor/Reviewer 使用不同已授权 ProviderAccount；handoff 上下文裁剪、互审、冲突、预算、停止和交付 | P1 + P2 + P5 |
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
| Account-aware Total Agent orchestration | P1 | 单 Agent 工具循环、共享上下文和模型 fallback | Planner/Executor/Reviewer 可使用不同已授权品牌账户；交接上下文裁剪；账户选择、失败切换、互审与停止可追溯 | GAP_NOT_VERIFIED |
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
- CORE-CAPABILITY-ARCHITECTURE.md 与 AI-TEAM-ROADMAP.md 均说明现有 codeLLM()/runWorkChat() 不是 Total Agent orchestration；main 初盘未发现结构化多 Agent handoff 闭环。
- 因此：ProviderAccount 账户管理、AI Provider 授权生命周期、账户级路由/额度隔离、account-aware 审计，以及真实跨品牌账户协作均为未核销缺口。不得将现有 provider fallback、Feishu OAuth 或模型探针误记为上述能力完成。

源码映射属于初盘证据，不等于完整代码审计；后续整改必须继续检查所有入口、凭据持久化、租户 scope、直连路由和 fallback 旁路。


源码定位补充（main base commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47）：codeLLM() 位于约第 450 行，读取 env.CODE_MODELS / OPENROUTER_KEYS / GROQ_KEYS / NVIDIA_KEYS；fsLlmPlan()/fsLLMMsgs() 位于约第 8219/8248 行，按 Worker 环境级 key 选择供应商；runWorkChat() 位于约第 9735 行，单 Agent 循环调用 fsLLMMsgs()；Feishu fsCryptoKey()/fsUSeal()/fsUOpen() 位于约第 9326 行，FEISHU_TOKEN_KEY 缺失时 fsUSeal() 返回明文 JSON；Feishu fsOAuthToken() 位于约第 9343 行。以上定位用于后续整改从真实代码入口开始，不把 Feishu OAuth 当作 AI Provider OAuth，也不把环境级模型轮换当作用户账户路由。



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


## 2026-12-06 — 多品牌 Provider 官方接入覆盖基线

产品接入范围不再以“API Key provider 数量”代表“AI 品牌数量”。统一官方能力矩阵维护在 PR #721 的 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`（当前研究分支：`feat/provider-g0-gateway-guard-20261206`），按品牌/API surface 分开登记：消费者账户、官方 OAuth、开发者 API Key、订阅计划 Key、Workload Identity、本地 Runtime、条款/书面授权和聚合器限制。

本轮核对后的边界：
- 当前 PR #721 代码切片包含十个 API-Key adapter entry；这是代码清单，不是十个品牌已完成真实账户验收。OpenRouter 是聚合器，Groq/NVIDIA/Cerebras 是推理平台，不应全部计作模型所有者品牌。Cerebras adapter 的真实账户/模型调用验收仍待完成。
- 下一批有官方 API Key 文档证据、但尚未实现聚合体 adapter 的候选为 Alibaba Cloud Model Studio/Qwen、Cohere、MiniMax；各自区域、工作区、API Key/订阅 Key 和托管网关条款必须独立审查。
- Perplexity、Together AI、Fireworks AI、Cerebras、Moonshot/Kimi 在本轮仍是待补官方证据的候选，不得计入已验证可接入数。
- OpenAI SIWC Plan Usage 属用户控制 Local Runtime 的独立授权面；Anthropic Claude.ai 订阅/session 不能冒充 Developer API；Google Gemini CLI Google-account OAuth 是 Gemini Code Assist 专用授权，Google 条款禁止第三方工具/服务复用该 OAuth；Gemini Developer API 使用 API Key，Vertex AI ADC 是独立 Google Cloud API/Local Runtime 路径；Meta Model API 在获得明确书面聚合器授权前保持 Gateway fail-closed。
- 不将兼容 OpenAI API 格式当作认证、条款或模型能力完全兼容的证据。

架构决策：继续采用“云端 AgentOS + Provider Model Gateway + 用户 Local Runtime + Provider 官方服务”的混合架构。Provider adapter 按授权面扩展，所有路径汇入 owner-scoped ProviderAccount/AuthGrant/CredentialRef/Model contract；本地专属凭据不得迁入共享云端 credential store。

**状态：研究矩阵已扩展；没有新增 Provider 被启用或真实账户验收通过。** 每家品牌必须通过官方授权、真实调用、能力一致性、额度/错误处理、撤销/隔离、审计和条款核验，才可进入 end-to-end accepted 清单。


### Provider terms gate update — shared hosted gateway (2026-12-06)

The expanded PR #721 brand matrix now includes a separate terms gate for Alibaba Cloud Model Studio/Qwen, Cohere and MiniMax. API documentation alone is not sufficient to enable these providers in a multi-tenant hosted Model Gateway:

- Alibaba Cloud Model Studio Service Agreement (effective 2026-07-19) permits application/service development but prohibits resale of the service/platform models without written permission. A commercial shared Gateway must be assessed against this restriction; obtain written confirmation where the model constitutes resale.
- Cohere's located public Terms of Use (last updated 2022-09-07) apply to the API and prohibit making the Cohere Solution available for timesharing/service-bureau use or commercial exploitation without prior written permission. A current enterprise/API Subscription Agreement may supersede; obtain the governing agreement and written confirmation before hosted multi-tenant enablement.
- MiniMax public Open Platform/Paid Services terms restrict sublicensing/distribution of service/access keys and lending/renting/transferring paid entitlements absent written consent. Named DIY tool support does not establish approval for a shared hosted multi-tenant Gateway.

**Architecture disposition:** these three remain documented API candidates but disabled/unimplemented for the shared hosted Gateway pending applicable contract review and written permission/confirmation. A user-controlled local runtime is a separate possible deployment model, not an automatic terms exemption. Do not start provider code or enable capability registry entries based only on API-key quickstarts.


### Google Gemini authorization boundary — implementation evidence (2026-12-06)

PR #721 now has a server-side denial for Gemini CLI Google-account OAuth and for cloud-stored user Vertex ADC. Exact code/test SHA `01ad177d764376d009bce61f8fe8329e9519a59a`, Run [47576252627](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576252627): L1 912/912 PASS including PACC-G0-050/056/057, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. This verifies the negative guards only; it does not implement Gemini Code Assist subscription integration or Vertex Local Runtime transport, and does not close overall G0. PR #721 remains Draft; no main merge/deployment.


### Cerebras inference platform adapter — exact-SHA evidence (2026-12-06)

PR #721 now contains a tenth API-Key adapter for Cerebras Inference. Cerebras is an inference platform, not a distinct model-owning brand. Its official API uses Bearer API Key, `GET /v1/models`, `POST /v1/chat/completions`, and `max_completion_tokens`; current Gateway support is text chat/model discovery only. Function calling, streaming and multimodal payloads are not exposed by this adapter.

Exact code/test SHA `d8113260b183fe43573f3938761bff5620e5b7d0`, Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628): L1 915/915 PASS (PACC-G0-050/056/057/058/059 and PACC-UI-010), L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. L3 cleaned disposable refs and left main SHA unchanged. No live Cerebras key/model request or Google OAuth/Vertex credential was used. PR #721 remains Draft; no main merge/deployment; overall G0 remains OPEN.


### Z.ai / GLM Developer API — next direct model-brand candidate (2026-12-06)

Z.ai's official Terms of Use (last updated 2026-04-14) and Additional Terms for API Services expressly permit developers to integrate the API into customer applications/downstream systems for End Users. This is a promising direct model-brand API route, separate from consumer Z.ai chat login and the GLM Coding Plan.

However, the API Terms require the application developer to establish End User agreements and provide user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side; model outputs must not be used to train/optimize competing models; high-risk decision-making is prohibited. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official Standard API Quick Start documents `https://api.z.ai/api/paas/v4/chat/completions` with Bearer authentication. The published OpenAPI currently does not document a `GET /models` operation, while the existing ProviderAccount verifier expects model discovery. Therefore Z.ai remains disabled and unimplemented: the Additional API Terms also prohibit any use for decision-making activities, which may conflict with AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written clarification covering those exact agentic uses before considering it for AI Team. Separately, design a transparent verification strategy because no official GET /models operation is published and a chat probe may incur charges. Full source and status are in PR #721's `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Architecture documentation branch verification — 2026-12-06

PR #667 HEAD `5394f7ae1b5bc0668676d1159b769a1149593612`, Run [47578222061](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47578222061): L1 831/831 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. This confirms the architecture/documentation branch's selected test and GitHub lifecycle scope only; it does not claim real Provider account acceptance or overall project completion.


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

This verifies the Google Gemini CLI OAuth denial and Vertex ADC Local-Runtime boundary, along with existing OpenAI SIWC/Meta/Cerebras guards. It does not validate real Google/Cerebras accounts, SIWC Local Runtime, Meta authorization or overall G0. PR #721 remains Draft; no main merge or production deployment. Subsequent commits on PR #721 are documentation-only; the current tested Worker/frontend/test blobs are unchanged. PR #667 itself is a separate documentation-only Draft and has no separate Actions acceptance.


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
- Historical snapshot (2026-12-06): neither PR had yet been merged to main or deployed to production. This is superseded by the 2026-12-07 documentation merge record; no production deployment occurred. These runs do not establish real Provider account acceptance or overall G0 completion.


### Z.ai additional third-party-system restriction — 2026-12-06

A full read of Z.ai's official Terms (last updated 2026-04-14) shows an additional restriction: Additional API Terms §1(f)(x) prohibit access to or use of Z.ai services through unauthorized third-party software, plugins, add-ons or systems, while §1(a) allows integration into the developer's own applications/downstream systems. The terms do not clearly settle whether a third-party-operated hosted AgentOS/Gateway is an authorized integration. §1(f)(iv) also prohibits any employment for decision-making activities.

**Disposition:** keep Z.ai disabled until explicit written authorization covers the hosted third-party Gateway, each end user's own API key/account, and AgentOS planning, tool selection, orchestration and review. No Z.ai provider code, UI or model route is enabled.

Source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional API Terms §1(a), §1(f)(iv), §1(f)(x), §1(f)(xii)).


### Google Vertex AI Express Mode / API-key nuance — 2026-12-06

Google documents a Vertex AI Express Mode API-key path, but it is Preview/Pre-GA and intended for rapid prototyping/testing; Google's own API-key guide recommends ADC for production. Express Mode is a separate Google Cloud billing/quota surface, not Google AI Pro/Ultra consumer subscription usage, and does not provide customer-accessible Data Access audit logs. Standard Cloud API keys do not identify a principal; Vertex AI API-key use requiring IAM identity uses service-account-bound authorization keys, which are a distinct cloud workload principal. Production disposition: keep user ADC in user-controlled Local Runtime; treat service accounts/WIF as a separately administered cloud identity. Do not treat Express Mode keys as a production hosted Gateway OAuth alternative.

Sources: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview ; https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys ; https://docs.cloud.google.com/docs/authentication/api-keys.


## 10. Audit 十项 × P0–P7 × 验收证据逐项映射（2026-12-06）

本节把 AGENTOS-AUDIT-GOVERNANCE.md 的 AG-01～AG-10 映射到 CORE-CAPABILITY-ARCHITECTURE.md 的 P0～P7。它是跨账本索引，不改变任何审计分母；“主要归属”表示责任模块，“横切归属”表示必须消费同一事件/策略契约，不表示相关代码已完成。

| 审计项 | 主要架构阶段/模块 | 必须接入的模块 | 代码核查入口/证据对象 | 最低验收标准（独立测试不可互相替代） |
|---|---|---|---|---|
| AG-01 身份与授权 | P0 身份/租户/项目上下文；P5 Trust | 全部 P0–P7 | ProviderAccount/AuthGrant、登录身份映射、CODE_REPOS、Manifest、服务端 Actor/Policy | 正向认证；匿名/伪造 user_id/跨租户/跨项目/跨账户拒绝；撤权立即生效；入口与直连 API 一致 |
| AG-02 任务与决策 | P0 UEAP；P1 Orchestrator；P4 Workflow | AgentOS、Workbench、Gateway、Tool Hub | task_id/parent_task_id/correlation_id/agent_run_id、Task Envelope、任务状态机、计划/交接 | 任务父子关系和计划版本可追踪；乱序/重放/非法状态迁移拒绝；取消/恢复/超时与幂等正确；多 Agent handoff 证据完整 |
| AG-03 模型调用 | P2 Model & Runtime Gateway | Orchestrator、AgentOS、Workflow、Trust、Observability | ProviderAccount/AuthGrant、Model Adapter、账户级路由、调用 intent/outcome | 只能调用当前用户获授权账户与 scope；模型/账户归因准确；超时/限流/费用/降级记录；撤权、跨用户和未授权 fallback 拒绝 |
| AG-04 工具与外部连接器 | P3 Tool Hub；P5 Policy | Orchestrator、Workbench、Workflow、Observability | AGENT_TOOL_CAPABILITIES、MCP/Connector registry、工具参数 schema、resourceScope | 服务端白名单与完整参数校验；任务/项目/网络 scope 强制；匿名、别名、嵌套参数和直连绕过拒绝；调用结果可追踪 |
| AG-05 人工审批 | P0 审批引用契约；P5 Trust | Orchestrator、Tool Hub、Workbench、Workflow、Gateway | approvalRef、operation_fingerprint、nonce、策略版本、审批记录 | 审批绑定 actor/action/resource/参数/SHA/环境/有效期；参数变化、过期、重放、重复消费、撤回均拒绝；审批后仍核验实际执行结果 |
| AG-06 代码与 Git | P0 Task/Manifest；P4 Workflow；Workbench | Orchestrator、Trust、Observability | CODE_REPOS、Manifest/allowed_paths、Git diff、CAS、PR、Actions、merge SHA | 仓库/分支/路径和 base/head SHA 服务端绑定；越权写/主分支写/TOCTOU 拒绝；Diff、测试、review、merge 证据闭环 |
| AG-07 Runtime 与执行环境 | P2 Gateway/Runtime；P5 Trust | AgentOS、Tool Hub、Workbench、Workflow | Local Runtime enrollment/owner、runtime identity、sandbox、egress policy、credential boundary | Runtime owner 与任务/项目/账户绑定；未配对/伪造/撤权 Runtime 拒绝；网络/文件/命令隔离；取消、超时、崩溃恢复；秘密不跨边界 |
| AG-08 记忆与知识变更 | P6 Knowledge & Observability；P0 Actor/Project scope | AgentOS、Orchestrator、Workbench | 用户/项目记忆 API、source/version/ref、纠正记录、context builder | 来源、作者、项目范围、版本和引用可追踪；跨项目读取/写入拒绝；读失败不得覆盖旧数据；用户纠正后回忆一致 |
| AG-09 系统配置与治理 | P5 Trust；P2/P3/P4 配置面 | Gateway、Tool Hub、Workflow、Orchestrator | provider capability registry、tool policy、workflow config、budget/quota、审批策略版本 | 配置变更有授权/审批/版本/回滚；未授权变更拒绝；策略版本变更使旧审批失效；运行时实际策略与审计记录一致 |
| AG-10 审计日志自身完整性 | P0 Audit Core；P6 Knowledge & Observability | 全部 P0–P7 | Audit Event Core、Evidence Ledger、查询/导出/保留/备份/恢复 | 事件先写后执行；拒绝/失败/未知/取消也留痕；查询/导出/策略修改可审计；访问隔离、篡改检测、备份恢复和存储故障 fail-closed |

### 10.1 与 Workbench 十项硬约束的交叉关系

Workbench 十项仍由 WORKBENCH-HARD-CONSTRAINT-AUDIT.md 独立判定；AG-01～AG-10 只提供控制/证据映射，不改变其核销状态。权威交叉表见 AGENTOS-AUDIT-GOVERNANCE.md 第 8 节。特别是 Workbench 第 3 项工具白名单仍需独立完成服务端授权、资源范围、任务绑定、默认拒绝和绕过防护；PR #385 的 Dify/Capability 子集、PR #399 的出网子集均不能单独销项。

### 10.2 Provider / Local Runtime 工作的架构定位

- PR #667：架构认知、历史核销映射与缺口台账；不实现运行时功能。
- PR #679：ProviderAccount 加密凭据与账户生命周期底座，归 P0/P5，并为 P2 提供 owner-scoped account contract。
- PR #721：官方认证适配、API Key 双入口、授权验证与账户绑定 Model Gateway，归 P0/P2/P5；Provider 条款不允许的接入必须 fail-closed。
- PR #978：SIWC 本地授权与 Local Runtime 部分执行链，归 P0/P2/P5/P6；现已实现加密 Ed25519 Runtime 身份、显式账户 pairing CLI、签名任务 claim/ack、DO 任务队列、幂等 ack、加密 pending-ack 恢复和部分本地事件。仍未接入 AgentOS/Model Gateway/UEAP，缺少 project/task/correlation/agent-run 绑定、服务端 approvalRef/操作指纹、统一 Audit Core、lease heartbeat、Workbench pairing UI、Runtime supervision 与真实 Preview/账户/设备验收。
- PR #399：Workbench 工具/出网执行边界，归 P0/P3/P5/P6；仍按 Workbench 第 3 项独立验收。

这些 PR 形成依赖关系而非平行功能清单：P0 身份/账户/任务/策略契约 → P2 ProviderAccount-aware Gateway 与用户控制 Runtime → P1 Orchestrator 真实跨品牌协作；P3 Tool Hub 与 P4 Workflow 提供受控工具和可恢复执行；P5 Trust 横切每个副作用；P6 Audit/Evidence 为每个阶段提供可复核证据。P7 生态协议只能在真实协作闭环后抽象。

### 10.3 当前状态纪律

本次建立的是逐项映射，不自动提升实现状态。PR #679/#721/#978/#399 仍须以当前 HEAD、代码入口、专属正负向测试和真实运行证据分别判定；PR #978 的 Mock/L1 PASS 或 L3 SKIPPED 不能核销 AG-07、AG-03 或 Local Runtime 整体。PR #721 的 API Key adapter 数量不能当作品牌真实账户端到端验收数量。Workbench 十项、AgentOS UCK、Audit Core 十项和 Workbench 14/17 项分母继续互相独立。


## 2026-12-06 — PR #978 Local Runtime 部分执行链状态更新

PR #978 当前已从“仅本地凭据底座”推进到“本地账户 pairing + 签名任务执行”子链。精确代码/测试 SHA `6c5ef57d967d41edebaa3ee3f214a1345865f746`，Run #47588693227：L1 254/254 PASS、L2 723/723 PASS、L3 PASS；L4 因 prepared Wrangler/Playwright cache 缺失 ENVIRONMENT_BLOCKED，拒绝安装；secret-canary 扫描通过；installation freeze SUCCESS。

新增实现证据：
- `provider-local-runtime/vault.cjs`：加密持久化 Ed25519 Runtime 私钥、公钥及 pending acknowledgement receipt。
- `provider-local-runtime/cli.cjs`：`pair` 要求显式选择一个或多个 Plan Usage 账户；`serve` 执行签名 claim/ack、SIWC 模型调用及 pending ack 恢复。
- `provider-local-runtime/bridge-worker.mjs`：DO 任务队列、签名运行时认证、ack 幂等、lease/consent expiry 和 revoke cancellation 事件。
- 测试：PLR-VAULT-017..018、PLR-CLI-008..009、LRTB-004/008，CI planner 纳入 CLI 与 bridge suites。

架构核销状态仍为部分实现：
- P0/AG-01/AG-07：owner/runtime/account/model 绑定已覆盖；UEAP task/project/correlation/agent-run 和 runtime grant 绑定未完成。
- P2/AG-03：Local SIWC 传输与任务执行子链存在；AgentOS/Model Gateway 尚未调用 Local Runtime。
- P5/AG-05：当前是 owner-authenticated `user_approved` + 短期 consent ID；缺 server-authoritative approvalRef、操作指纹和策略版本绑定。
- P6/AG-10：本地 DO event ledger 有部分事件；未接统一 Audit Event Core/Evidence Ledger、完整查询/保留/完整性和跨模块关联。
- Local Runtime 整体仍 OPEN；L4 Preview、真实账户、真实模型调用和设备验收未完成。PR #978 仍 Draft，未合并 main，未生产部署。


---

## 11. Global Product Architecture GPA-01–GPA-10 implementation crosswalk (2026-12-06)

This section extends the existing P0–P7 / AG-01–AG-10 map to the product-owner-confirmed global architecture in PR #1080. It does not create a replacement acceptance denominator. Main baseline checked: `3cd5adc96314b7090d05c47539213338ee278361`.

| Gate | Main baseline evidence | Current implementation / PR evidence | Current status and remaining acceptance |
|---|---|---|---|
| GPA-01 Product subscription vs BYOA usage | Main Worker has environment-key model routing and user login, but no product billing/order/entitlement subsystem was found in the main source scan. Provider model usage is not product subscription billing. | PR #1095 introduces product-order and entitlement contracts only; it is not wired to Worker or durable storage. | **IMPLEMENTED_NOT_INTEGRATED** for the first domain-contract slice; no subscription lifecycle, entitlement persistence, or production feature gate. |
| GPA-02 Email / Google / Apple identity | Main has password-based `/api/register` and `/api/login` using KV user records and PBKDF2. No Google/Apple OIDC account-linking or recovery flow was found in the inspected route. | No current identity adapter PR is included in this execution slice. | **GAP_NOT_VERIFIED** for the global identity requirement. Email/password login is a reusable legacy entry, not proof of verified email, account recovery, Google/Apple sign-in, account linking, session revocation or entitlement restoration. |
| GPA-03 Provider-neutral billing adapters | No payment/billing adapter or shared billing domain was found in main (`worker.js` contains no Stripe/payment/entitlement implementation). | PR #1095: `billing/contracts.cjs`, `billing/service.cjs`, `billing/mock-adapter.cjs`; channel families and phases are represented. | **IMPLEMENTED_NOT_INTEGRATED**. Mock contract only; no durable store, Stripe, crypto processor, Alipay, WeChat Pay or App Store/Play adapter. |
| GPA-04 Payment integrity | Main has no payment webhook signature, payment-event idempotency or entitlement state machine. | PR #1095 adds HMAC Mock verification, exact owner/order/session/amount/currency binding, atomic duplicate-event handling, event-ID conflict detection, state transition checks and verified refund-driven revocation. | **IMPLEMENTED_NOT_INTEGRATED** for Mock/L1 contract semantics. Vendor signature verification, provider ordering/reconciliation, subscription renewal/grace/expiry, partial refund policy and durable replay store remain open. |
| GPA-05 Local-first provider secrets | Main Feishu OAuth storage uses `fsUSeal()`, which returns plaintext JSON if `FEISHU_TOKEN_KEY` is absent; it is not safe to reuse for AI credentials. Main has no verified local Provider vault. | PR #679 adds an encrypted Worker-side ProviderAccount store; PR #953 / #951 add local vault foundations; PR #978 adds local SIWC token custody and refresh lifecycle. | **IMPLEMENTED_NOT_INTEGRATED** across Draft branches only. Cloud Worker credential storage in #679 is not the local-first default. Local vault, Gateway and task execution are not yet one accepted integrated flow. |
| GPA-06 Local-first project, memory and task data | Main Workbench/task/memory surfaces primarily use Worker KV and remote GitHub/Cloudflare resources. | PR #952 adds an owner-bound local execution core; PR #978 adds a local task bridge and pending-ack recovery. | **PARTIAL / NOT ACCEPTED**. Local project/memory/task custody and opt-in sync semantics are not yet integrated across product entrypoints. |
| GPA-07 Local Total Agent | Main `runWorkChat()` is a Worker-side single-Agent tool loop; it is not a local Total Agent. | PR #952 local runtime core and PR #978 SIWC/local task bridge are partial building blocks. | **GAP_NOT_VERIFIED** for a complete local orchestrator. Local Runtime is not yet integrated with AgentOS, Model Gateway, UEAP, shared policy and durable task lifecycle. |
| GPA-08 English-first localization | Main UI and many API error/display strings are Chinese-first; the inspected source did not establish a stable localization-key/error-code framework. | No verified English-first localization implementation is included in the current PR set. | **GAP_NOT_VERIFIED**. Needs English default, Simplified Chinese secondary, stable machine-readable error codes/localization keys, API/log/docs conventions and mobile regression evidence. |
| GPA-09 Cloud minimization and data governance | Main uses cloud Worker/KV for identity, task and project surfaces; a complete field-level purpose/retention/access/export/delete inventory was not established by this scan. | Local Runtime PRs introduce local custody pieces, but do not yet define the complete cloud data inventory and retention policy. | **GAP_NOT_VERIFIED** pending a field-level data map, retention/access controls, export/delete behavior, opt-in sync and telemetry minimization tests. |
| GPA-10 Cross-platform onboarding | Main has mobile Workbench UI and password login, but no verified Apple/Google identity linking, local-device enrollment or purchase entitlement restoration flow. | PR #952/#978 add runtime pairing and CLI paths; these remain Draft and do not provide full mobile/desktop onboarding. | **IMPLEMENTED_NOT_INTEGRATED** for partial local runtime pairing only; identity, entitlement restoration, device lifecycle and mobile/desktop end-to-end acceptance remain open. |

### 11.1 Active branch dependency and duplication findings

- PR #667 is the architecture mapping/documentation workstream; its current head at this check is `43275b6ea284303157a1366a95d3c947bb3687d3`. Exact-head Run `47589080533`: L1 PASS, L3 GitHub lifecycle/merge API E2E PASS, L2 SKIPPED as not required, L4 SKIPPED. It is not merged.
- PR #1080 is the later global product architecture decision workstream, current head `69a339e71a44919a717ed941b95a28b6045cfdf8`; OPEN / DRAFT / UNMERGED. It overlaps several normative documents with #667. Do not treat either Draft branch as main.
- PR #679 is the ProviderAccount first code slice, current head `53d382ba2d8d41248c16b30485a851fc62e5bd0b`; its recorded exact-head Run `47586515777` passed L1 and L3, with L2/L4 skipped by impact policy. It is still Draft and not main.
- PR #721 is stacked on an older #679 base (`c5624e4...`, while #679 current head is `53d382b...`). The branches are not a clean fast-forward stack at this snapshot; reconcile before integrating. The latest #721 head is `6161301c3de08ddbf1b8579188b96a295a3571bd`; its implementation record contains earlier exact-SHA evidence, not proof for this later head.
- PR #953, #951 and #952 are stacked on an older #721 base `74404022238945bf2c475ae6a0ad00d34a135acd`, not the current #721 head. PR #978 is stacked on #953. These Local Runtime branches must be reconciled and deduplicated before integration; do not cherry-pick whole branches or infer that their separate features compose safely.
- PR #1095 is the first Billing & Entitlements contract/Mock Adapter implementation, current head `5a5f949d910fe8b80a377e34b257e89119f5b9b9`; OPEN / DRAFT / UNMERGED. Exact-head Actions evidence was not yet returned at this check. No payment adapter is live.
- PR #399 remains a separate Workbench tool/egress policy branch; it is not a substitute for the Manifest reverse-authorization acceptance of Workbench hard-constraint item 3.

### 11.2 Required next actions from this crosswalk

1. Reconcile #667 and #1080 documentation overlap into one canonical mapping/decision path without overwriting newer global decisions or duplicating the same register.
2. Obtain exact-head verification for PR #1095, inspect all failed steps if any, and fix only evidenced failures.
3. Before Stripe/crypto implementation, extend the shared contract for subscription lifecycle, durable transaction semantics, reconciliation and provider-specific metadata without introducing vendor coupling.
4. Reconcile the ProviderAccount/Local Runtime stacked branches against current parent heads; inspect each diff and preserve only unique code with exact evidence.
5. Keep Workbench third-item Manifest reverse-authorization work separate; its prior pause is not silently lifted by this crosswalk.


### 11.3 Billing test-plan coverage correction (2026-12-06)

- The first billing PR run on head `b9e64c584d4b83b52cadffc762f82bd987b7abf0`, Run `47669925467`, completed L1 **855/855 PASS** and L3 **PASS**; L2 was skipped because the CI impact planner did not yet recognize the new `billing/` module, and L4 was skipped by impact policy.
- This was treated as a real test-selection gap, not accepted as sufficient integration coverage. PR #1095 now adds a billing-specific mapping in `scripts/ci-test-plan.mjs`: billing source/docs select `tests/billing-contracts.test.cjs` as L1 and `tests/billing-service.test.cjs` as L2. The mapping is covered by new planner regression tests in `tests/ci-test-plan.test.cjs`.
- PR #1095 current head after the correction: `2ab2b66e9762e52ae75ff8fe9390efa85382055c`. Exact-head Run `47670243159`: L1 PASS (24 targeted tests); L2 PASS (32 targeted integration/regression tests, including all 17 billing-service tests); L3 PASS (GitHub lifecycle and Workbench merge/CAS E2E, disposable refs cleaned, main SHA unchanged); L4 SKIPPED by impact policy. This is contract/mock slice evidence only, not live payment acceptance.


### 11.4 Billing contract exact-head verification (2026-12-06)

- The billing CI planner now routes source/docs changes to L1 contract tests and L2 service integration tests, with regression coverage proving the service suite is not accidentally folded into L1.
- PR #1095 exact head `2ab2b66e9762e52ae75ff8fe9390efa85382055c`, Run `47670243159`: L1 PASS (24 tests), L2 PASS (32 tests), L3 PASS (GitHub lifecycle and Workbench merge/CAS E2E), L4 SKIPPED by impact plan.
- The billing service slice is locally/mock verified only. No durable production persistence, Paddle/Coinbase Payments adapter, regional payment adapter, store billing, Worker route, or live payment is accepted.


### 11.5 Payment-provider and Credits rollout alignment (2026-12-07)

This register is an implementation crosswalk, not the authority for payment decisions. The current provider sequence and Credits scope are owned by [GLOBAL-PRODUCT-ARCHITECTURE.md §4](./GLOBAL-PRODUCT-ARCHITECTURE.md).

- **Phase 1 — first launch:** Paddle USD card subscriptions only. No Credits, top-ups, Alipay, or automatic recharge.
- **Phase 2 crypto target — approximately 2–3 weeks after first launch:** Coinbase Payments at https://payments.coinbase.com for USDT/USDC one-time top-ups. Intended wallet options: Coinbase Wallet, MetaMask, Phantom, Trust Wallet, Rabby, Solflare, Rainbow, OKX Wallet, and WalletConnect. Validate account eligibility, exact supported assets/networks, jurisdiction, payment verification, and end-to-end acceptance before live activation.
- **Later — WeChat Pay:** regional channel; not in the first launch.
- **No saved methods or automatic recharge** in either phase. Crypto and Alipay top-ups are one-time only.
- **Phase 2 Credits target — approximately 2–3 months after listing:** OpenRouter-style USD balance, initially $10 = 1,000 Credits, for Pro, plugins and templates. Paddle Alipay one-time top-ups launch with Credits, require separate approval, and are subject to China/CNY/location restrictions; they cannot be saved or automatically recharged. Credits do not pay BYOA model-provider usage. Use the same stable user ID as Phase 1 subscriptions.
- PR #1095's current code remains vendor-neutral contract + Mock Adapter only. It does not implement Paddle, any currently available crypto provider, Alipay, WeChat Pay, durable production persistence, or live payments. GPA-01/03/04 remain unaccepted.


---

## 12. Universal Agent Engine, Scenario Agents and P7 Developer Ecosystem crosswalk (2026-12-06)

**Decision status: USER-CONFIRMED PRODUCT DIRECTION. Implementation and acceptance remain open unless separately evidenced.** This section translates the existing P0–P7 final vision into a platform architecture. It does not add P8, create a second roadmap, or reduce any existing acceptance denominator.

### 12.1 Three product layers, one governed platform

| Product layer | Responsibility | P-stage ownership |
|---|---|---|
| Universal Agent Engine / Total Agent (one product; Total Agent is its root Agent) | The Total Agent is the single root orchestration Agent of the Universal Agent Engine: it understands intent, plans work, selects and coordinates all Scenario Agents, routes authorized models, invokes governed tools, supervises execution, recovers, verifies and delivers results. | P0 foundation + P1 orchestration, backed by P2–P6 |
| Scenario Agents | First-party and third-party domain packages such as healthcare information, legal information, learning, writing and software engineering. They declare domain behavior and required capabilities; they do not own a parallel model/tool/security stack. | Workloads executed by P1 on P0–P6; package interoperability and external distribution use P7 |
| Agent Developer Ecosystem / Agent Store | Developer authoring, validation, compatibility, signing/trust, publication, discovery, installation, versioning and package distribution. **Initial Store release is developer distribution only**; paid listings, seller onboarding, commissions, revenue share, split payouts and creator withdrawals are excluded. | P7, governed by P5; commercial marketplace capabilities are a later, separately accepted phase |

The Total Agent is a **policy-enforcing control point**, not an unrestricted super-agent. Agent selection, context access, model-account use, tool invocation, side effects, data export and delivery must all pass identity, ownership, scope, task binding, policy and approval checks. Default deny applies whenever the authorization evidence is absent, stale, mismatched or unverifiable.

### 12.2 P0–P7 responsibility mapping

- **P0 — Foundation:** AgentOS single-Agent cognition, identity/session and task foundations, Gateway/Runtime foundations, Workbench execution boundary and shared contracts.
- **P1 — Total Agent orchestration:** Total Agent and multi-Agent planning, delegation, handoff, review, recovery and delivery. Scenario Agents are orchestrated workloads, not a competing orchestration architecture.
- **P2 — Model & Runtime Gateway:** provider-neutral model/runtime capability routing. Official provider-account authorization and user-supplied API keys remain parallel BYOA connection modes; local runtimes remain a separate user-controlled execution path. A capability declaration never grants an account or model permission.
- **P3 — Tool Hub:** tool discovery, installation, provenance, permission declarations, user grants, execution and revocation. Tool Hub is not the Agent Marketplace.
- **P4 — Workflow Engine:** durable task lifecycle, dependency execution, retries, cancellation, compensation and recovery.
- **P5 — Trust & Governance:** developer and Agent identity, provenance/signatures, package review, user consent, tenant isolation, capability scopes, policy enforcement, human approval, abuse response and revocation across every layer.
- **P6 — Knowledge & Observability:** scoped knowledge/context, provenance, memory boundaries, run traces, evaluation evidence and audit/operational observability.
- **P7 — Open Infrastructure & Ecosystem:** Agent Manifest/Capability contracts, protocol interoperability (including appropriate MCP/A2A/ACP boundaries), Registry/discovery, developer tooling/SDK, validation, signing/trust metadata, publishing, distribution and the longer-term Agent Network.

P0–P6 form the governed execution engine. P7 opens that engine to independent implementations and developers. P7 contract design and compatibility research may proceed when needed by real P1/P2 integrations; a public catalogue/marketplace and commercial ecosystem rollout remain sequenced after the P0–P6 execution and governance foundations are accepted. This sequencing does not remove P7 from the final vision.

### 12.3 Scenario Agent package contract

First-party and third-party Scenario Agents MUST use the same versioned Agent Manifest and Capability schemas, validation rules, compatibility contract and runtime invocation contract. There is no privileged first-party Manifest dialect. A package's Manifest and Capability declarations are untrusted requests, never grants; the server/runtime independently authorizes every invocation against the authenticated user/tenant, ProviderAccount/AuthGrant or API-key ownership, project/task/resource scope, current policy, required approval and revocation state. Missing, stale, forged or unverifiable authorization is denied by default.

A Scenario Agent package should be declarative, versioned and portable. At minimum it must identify:
- stable Agent/package ID, publisher identity, version, provenance and compatibility range;
- purpose, domain, instructions/policy references, supported task types and explicit non-goals;
- input/output schemas, required context/data classes and retention expectations;
- capability requirements (model features, tools, runtime, network/data access) without embedding provider secrets;
- requested permission scopes, risk classification, side-effect declarations and human approval points;
- workflow/child-Agent composition and handoff contracts;
- localization, jurisdiction/data-residency constraints and accessibility requirements;
- evaluation suite, test evidence, known limitations and update/revocation metadata.

Package metadata is an untrusted request, not an authorization grant. The platform resolves each requested capability against the installing user's identity, owned ProviderAccount/AuthGrant or API-key grant, task/project scope, policy and explicit consent. Missing, overbroad, revoked or unverifiable grants fail closed. No package can read another user's data, enumerate secrets, silently widen scopes, bypass Workbench/Tool Hub gates, or authorize its own side effects.

### 12.4 P7 lifecycle and acceptance gates

1. **Author:** one documented versioned Manifest/Capability schema and a minimal SDK/reference package shared by first- and third-party Agents; no platform-specific secret embedded in the package.
2. **Validate:** schema/version compatibility, deterministic package validation, dependency and provenance checks, static security checks, evaluation suite and declared capability comparison.
3. **Trust:** publisher identity, signed immutable release artifacts, review/risk status, revocation and security-response path. A paid badge or sponsored placement must never be represented as a security approval.
4. **Publish/discover:** Registry metadata, version pinning, compatibility filters, transparent publisher and permission information, abuse reporting and takedown.
5. **Install/run:** explicit user consent, least privilege, per-task authorization, isolated execution, policy enforcement, audit trail and resource limits.
6. **Update/remove:** signed upgrade, diffed permission changes, rollback, uninstall, grant revocation and evidence retention.
7. **Commercialize (later; not in the initial Store release):** paid packages, seller onboarding, commissions/platform fees, revenue share, split payouts, creator withdrawals, refunds and subscription/usage entitlements only after separate legal, tax, payment-provider, seller-onboarding, dispute and accounting acceptance.

Minimum P7 acceptance must include independent third-party packages and publisher identities; malicious/forged manifest and signature rejection; version/dependency tampering; permission escalation and cross-tenant access denial; revoked/expired grant denial; tool/model routing bypass attempts; task/project binding; side-effect approval; audit/evidence completeness; rollback/takedown; and compatibility across at least two independently implemented Agents or runtimes. Internal first-party Agent-to-Agent calls alone do not prove an open ecosystem.

### 12.5 Monetization boundary and unverified assumptions

Potential revenue surfaces are (a) the user's 聚合体 subscription, (b) paid Scenario Agent/package purchases with a platform fee, and (c) optional developer services such as verification or enhanced distribution. These are **commercial hypotheses**, not approved prices, take rates, customer counts or revenue forecasts. Do not record 30% commission, USD 99/year certification, USD 19.90 package pricing or any subscriber count as a confirmed decision.

The user's product subscription and Agent/package entitlements remain separate from BYOA model-provider usage and charges. The current subscription-first and post-listing Credits sequence is defined only in GLOBAL-PRODUCT-ARCHITECTURE.md §4. Do not infer third-party seller onboarding or creator payout from platform subscription billing; those require separate provider capability, legal/tax, dispute and accounting acceptance. No live payment, seller payout, real charge or funds movement is authorized by this mapping.

### 12.6 First-party scenario boundary

A first-party scenario package (including a future healthcare-information companion) may reuse the AgentOS/Orchestrator/Model Gateway/Tool Hub/Workflow/Governance contracts, but it does not automatically share another product's repository, deployment, identity, data store, secrets or runtime authority. High-impact domains require domain-specific evidence, human review and escalation; a model consensus is not a professional diagnosis, legal opinion or other regulated decision.

### 12.7 Evidence and status discipline

This is architecture-to-code mapping, not implementation evidence. The current crosswalk must continue to point to real source files, exact PR/head SHAs, tests and runtime evidence. Keep existing P0–P7, AG-01–AG-10, GPA-01–GPA-10, AgentOS UCK, UEAP, Workbench and Audit Core denominators unchanged. Do not create a parallel completion ledger. P7 is not accepted merely because a Manifest draft, Registry endpoint or catalogue UI exists.
### 12.8 GitHub as an upstream Agent development and supply-chain source

GitHub is the preferred initial source-control integration for developer workflows, not the owner of Agent runtime authority and not the only permitted publisher source. The platform boundary is:

- **GitHub:** source repositories, developer collaboration, Issues/PR review, Actions-based CI evidence, tags/releases and source provenance.
- **聚合体 Universal Agent Engine:** runtime identity, user authorization, Agent selection/orchestration, model and tool access, task execution, isolation, audit, recovery and delivery.
- **聚合体 P7 Agent Registry / Store:** validated immutable Agent package releases, compatibility and trust metadata, discovery, developer publication/distribution, installation, version lifecycle and revocation. Initial launch is non-commercial developer distribution only; package commerce and creator payouts are later capabilities requiring separate acceptance.

This is a strategic integration boundary, not a claim of GitHub partnership, endorsement, Marketplace approval or an already implemented GitHub importer.

A GitHub repository or release is **untrusted source input**. Importing it must never execute repository code directly in the user's runtime or grant the package its requested capabilities. The intended supply-chain path is:

1. Link/import a repository or a pinned release/commit through an explicitly authorized GitHub connection; record repository identity, owner, source URL, commit SHA/tag and import actor.
2. Resolve a versioned Agent Manifest and package descriptor from a declared path; reject ambiguous, missing or unsupported manifests.
3. Build in an isolated, ephemeral, least-privilege environment with no ambient user secrets, no production credentials and no unrestricted network. Treat build scripts, dependencies, generated files and test output as untrusted.
4. Validate schema and compatibility; inspect dependency lock/provenance, licenses, dependency risks, requested capabilities, permissions, data classes, network destinations, side effects and declared runtime requirements.
5. Run deterministic tests, package evaluation and security checks. Record toolchain, inputs, logs, test results and source-to-artifact mapping as evidence.
6. Produce an immutable artifact digest and signed release statement binding publisher identity, source repository, exact commit, manifest digest, dependency/build provenance, evaluation evidence and artifact digest. A mutable branch name or Git tag alone is not an immutable release identity.
7. Publish the verified artifact and metadata to the P7 Registry. Installation pins an artifact digest/version and independently requests user grants; it never trusts the repository's own claims as authorization.
8. At run time, P0/P5 re-check the installing user's identity, owned ProviderAccount/AuthGrant or API-key grant, task/project/resource scope, policy and approvals. Developer packages never receive provider credentials; the runtime receives only narrowly scoped capabilities.
9. Updates are new immutable releases with a permission diff and revalidation. Revocation, publisher compromise, vulnerable dependencies, takedown and rollback must stop new installs and prevent revoked artifacts/grants from continuing to run.

The pipeline must preserve provenance from source commit to artifact, install, execution and audit evidence. A successful GitHub Actions run is supporting evidence, not a platform trust decision; the platform must verify evidence origin and bind it to the exact source and artifact digest.

### 12.9 GitHub Marketplace is not the Agent Store

These are separate distribution surfaces with different products and trust boundaries:

| Surface | What is distributed | Primary execution / billing boundary |
|---|---|---|
| GitHub Marketplace | GitHub Apps, Actions and extensions to GitHub workflows | GitHub's marketplace listing, installation and billing rules |
| 聚合体 Agent Store | Portable Scenario Agent packages and Agent capabilities that run through the 聚合体 engine | 聚合体 Registry, user grants, P0–P6 runtime governance and its Billing & Entitlements contracts |

A GitHub App that connects repositories to 聚合体 may later be listed in GitHub Marketplace, subject to GitHub's current eligibility, publisher verification, organization and billing requirements. That does not make the Agent packages themselves GitHub Marketplace Apps, and a listing is not evidence that an Agent is safe or compatible. Conversely, an Agent Store package need not be a GitHub App and must support other authorized source/publishing paths over time (for example local SDK/CLI publishing and other Git providers).

Do not imply an official GitHub partnership, preferential API access, automatic Marketplace eligibility or a revenue arrangement. GitHub is an initial developer source integration, not a platform dependency or exclusive gatekeeper.

### 12.10 P7 GitHub-source acceptance gates

The GitHub integration is a P7 capability and must be evaluated against the existing P0/P5/P6 controls; it does not create a new acceptance denominator. Its gate sequence is:

- **Source-link gate:** OAuth/app installation scope is minimal; repository access is user-authorized; unlink/revocation is effective; cross-user and private-repository access is denied.
- **Import gate:** exact commit/release pinning, manifest discovery, malformed/hostile repository rejection, oversized archive and path traversal defenses, submodule/LFS handling policy, and no execution during import.
- **Build-isolation gate:** ephemeral sandbox, resource/time limits, no ambient credentials, controlled egress, dependency pinning, reproducibility/provenance and cleanup after success/failure/cancellation.
- **Validation gate:** schema compatibility, dependency/license/security checks, capability-to-permission comparison, evaluation evidence and explicit risk classification.
- **Artifact-trust gate:** immutable digest, publisher identity, signing-key lifecycle, signature verification, source-to-artifact attestation, tamper rejection and key revocation.
- **Install/run gate:** explicit consent, least-privilege grant, per-task reauthorization, tenant/project/task binding, secret non-disclosure, side-effect approvals, isolation, audit and resource budgets.
- **Lifecycle gate:** version pinning, upgrade permission diff, rollback, uninstall, grant revocation, publisher suspension, package takedown and evidence retention.
- **Portability gate:** at least one non-GitHub publishing/import path and at least two independently implemented Agents or runtimes must interoperate through the published contracts before claiming an open ecosystem.

Adversarial tests must include forged repository identity, unauthorized private repository, changed branch after pinning, malicious install/build hooks, dependency substitution, manifest privilege escalation, forged signature, revoked signing key, artifact digest mismatch, cross-tenant install/run, direct runtime invocation bypass, stale/revoked user grant, malicious update and takedown propagation. Each test must exercise the real server/runtime boundary rather than a helper mocked to return success.

### 12.11 Current implementation status — explicit non-claims

At this documentation snapshot, the GitHub-to-Agent supply-chain design is **MAPPED / NOT IMPLEMENTED / NOT ACCEPTED** unless a separate exact-SHA code and test record proves an individual slice. Existing GitHub Connector, repository/PR/Actions workflows and Workbench repository operations are reusable developer infrastructure; they do not prove an Agent package importer, isolated package builder, artifact signer, P7 Registry, Agent Store, or marketplace seller/payout lifecycle exists.

Do not mark GitHub source linking, import, build isolation, provenance attestation, signing, Registry publication, Agent Store installation, third-party runtime compatibility or creator payouts as implemented based only on GitHub repository access, Actions success, a Manifest schema, or documentation. No production GitHub App registration, new OAuth scopes, webhook installation, live Marketplace listing, vendor agreement or payment/payout integration is authorized by this mapping.

### 12.12 P7 execution order and non-duplication

1. Reuse existing GitHub Connector / repository admission / Workbench project boundary; inventory actual OAuth/app scopes and server-side repo authorization before adding a new integration.
2. Define versioned Agent package/Manifest and source-provenance contracts within the existing P7 schema work; do not create a second manifest or capability system.
3. Implement read-only source linking and pinned import with no code execution.
4. Implement isolated validation/build and evidence capture; reuse existing Actions only where their trust, isolation and exact-SHA evidence meet the contract.
5. Implement immutable artifact signing/verification and Registry publication.
6. Implement consent-bound install/run, upgrade/revoke/takedown through P0/P5/P6.
7. Only then evaluate Agent Store commercial surfaces and creator payouts through separate legal, tax, seller-onboarding, dispute, accounting and payment-provider gates.

The above is a P7 decomposition under the existing roadmap. P0–P6 execution/governance closure remains the prerequisite for broad third-party runtime and commerce rollout; narrowly scoped P7 contracts and source-link research may proceed in parallel where required by a concrete integration.


## 2026-12-07 — PR #667 / #1080 post-merge status (documentation only)

- PR #667 was merged first at `7a5dd2de6595e4ddc02c2bda6e85cb6b4a1e148a`; PR #1080 was merged second at `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`.
- The verified `main` HEAD at this check was `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`.
- Exact-head pre-merge workflow runs #47690148513 (#667) and #47690920200 (#1080) succeeded. No post-merge push workflow run, check-run or status context was returned for the merge SHA; post-merge CI is therefore NOT VERIFIED, not PASS.
- This records documentation integration only. It does not close Provider-account/G0, Agent Store, P0–P7, or any independent acceptance denominator. No production deployment or payment activation occurred.


## 12.13 P7 Agent commerce and dual-ledger economics — future commercial phase (2026-12-07)

**Decision:** The long-term P7 Agent ecosystem includes paid Scenario Agent products. Developers may price their Agent service; buyers pay the Agent-service fee; the developer receives a configurable contracted share and the platform receives a configurable commission. This is distinct from the initial P7 developer-distribution release. It does not change the P0–P7 roadmap, initial Store launch boundary, or any existing acceptance denominator.

| Economic surface | Architecture mapping | Required record / enforcement | Current status |
|---|---|---|---|
| Paid Agent product and entitlement | P7 Agent Store; P1 Scenario Agent workload; P0 identity/account; P5 Trust | Immutable package/version + publisher ownership, product/pricing, buyer order, payment verification, entitlement grant/expiry/revocation and task-time entitlement check | **PLANNED / NOT IMPLEMENTED / NOT ACCEPTED** |
| Developer revenue share and platform commission | P7 commercial marketplace; Billing & Entitlements; P6 accounting/observability | Configurable contractual share, gross/net calculation, platform commission, append-only ledger, refund/dispute adjustments, settlement and payout references; no fixed 70/30 assumption | **PLANNED / NOT IMPLEMENTED / NOT ACCEPTED** |
| BYOA model-provider usage | P2 Model & Runtime Gateway; P5 authorization; P6 usage evidence | Server-injected non-secret providerAccount/AuthGrant/API-key grant reference, model/provider, user/task/run linkage and provider-sourced usage/cost data where available; provider bills the user's own account | **Existing BYOA direction; per-invocation cost attribution depends on provider capability and is NOT universally verified** |
| Credits / stored value | Global Product Architecture §4; GPA-01/03/04 | Existing Credits remain restricted to Pro/plugins/templates. Agent purchases from Credits and any model-usage debit are excluded unless separately decided and accepted | **Current boundary unchanged** |
| Unified customer experience | Billing & Entitlements plus Agent commerce ledger | Consolidated invoice/receipt/usage view may present Agent fee and model usage together, while preserving separate payees, ledger entries, refund ownership and provider billing source | **PRODUCT DIRECTION; NOT IMPLEMENTED** |

### Required economic and authorization invariants

1. Agent-service revenue, platform commission, developer payable, refunds and payouts must be represented as separate attributable ledger entries. Never treat gross checkout receipts as developer earnings or platform revenue.
2. Provider model usage is not Agent revenue. BYOA API-key calls are billed by the provider to the user's own account. Official account/session modes must respect the provider plan and terms; do not invent per-call monetary costs when no trustworthy provider cost feed exists.
3. Every paid Agent invocation checks buyer entitlement and current publisher/package status, then independently re-authorizes provider grants, task/project/resource scope, tools and approvals. Purchase does not grant model, file, project, or tool permissions.
4. A refund, chargeback, subscription expiry, seller suspension, package revocation or takedown must trigger the defined entitlement and future-invocation behavior; already-running work must follow bounded cancellation/compensation policy.
5. The system must support configurable prices, currencies, billing periods, commission terms and payout rules. Illustrative prices and 70/30 examples are not product commitments.
6. Refunds, disputes, tax, seller KYC/eligibility, sanctions/jurisdiction restrictions, payout provider capabilities, settlement reconciliation, fraud and accounting controls require independent acceptance before live seller commerce.
7. Customer-facing consolidated balance/invoice display is a presentation layer only. It must not merge Agent stored value with BYOA provider billing or imply that the platform has paid a provider invoice.

**Non-goals for this decision:** no live checkout, merchant onboarding, seller payouts, custody of provider credentials, pooled model credits, automatic recharge, or real funds movement is authorized. Do not expand the current §4 Credits scope. The initial P7 Store remains non-commercial developer distribution.


## 13. Open-PR architecture and integration crosswalk — refreshed 2026-12-07

**Snapshot baseline:** main `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`; 21 open PRs enumerated at the time of this scan. This inventory is dated, not a live PR count. This is a repository-wide triage and integration map, not a declaration that all PR code has passed semantic/security review. GitHub's `mergeable` flag is only a textual mergeability hint, not an architecture or acceptance verdict. All candidate PRs remain unmerged pending owner approval.

### 13.1 P0–P7 and eight-module ownership

The P-stage names and module names below are copied from the canonical `CORE-CAPABILITY-ARCHITECTURE.md` and `AI-TEAM-ROADMAP.md`; a PR may cross several stages/modules. P0–P7 remains the only build-priority sequence.

| PR | Current change family | Architecture mapping | Integration disposition |
|---|---|---|---|
| #679 | ProviderAccount encrypted account lifecycle | P0 existing identity/security foundation; P2 Model & Runtime Gateway; P5 Trust & Governance; GPA-05 | Code candidate, but Worker-side encrypted account custody is not the local-first default. Its compare against main is diverged (49 ahead / 2 behind) and includes broad Worker, UI, governance-doc and test changes. Review account ownership, AuthGrant lifecycle, secret exposure and revoke paths; extract only the verified account lifecycle slice. |
| #721 | Bind model entrypoints to verified user accounts | P0; P2 Model & Runtime Gateway; P5 Trust & Governance; GPA-05 | Declares #679 as base, but compare #679 → #721 is diverged (380 ahead / 2 behind) and the diff spans Worker, UI, Issue Agent, many tests and canonical docs. This is not a narrow additive gateway patch. Reconcile current #679/main ancestry and extract/audit every model entrypoint plus negative/bypass paths; do not integrate as a clean stack today. |
| #953 | Local encrypted credential vault foundation | P0 local-first boundary; P2 Model & Runtime Gateway; P5 Trust & Governance; GPA-05/06 | Candidate local-vault implementation; stacked on an older #721 base. Compare against #951 before choosing or extracting a single implementation. |
| #951 | Alternative local Provider token vault | P0; P2 Model & Runtime Gateway; P5 Trust & Governance; GPA-05/06 | Competes with #953 on vault paths. Treat as an alternative implementation, not an additive layer. Security review must select one design or explicitly extract unique non-overlapping pieces. |
| #952 | Owner-bound local execution core | P0; P2 Model & Runtime Gateway; P4 Workflow Engine; P5 Trust & Governance; GPA-06/07/10 | Depends on an older #721 base and overlaps the local-runtime foundation. Preserve only after owner/device/task binding and local execution isolation are checked against the selected vault path. |
| #978 | Local SIWC OAuth authorization and runtime task bridge | P0; P2 Model & Runtime Gateway; P4 Workflow Engine; P5 Trust & Governance; P6 Knowledge & Observability; GPA-05/06/07/10 | Compare #953 → #978 is diverged (196 ahead / 1 behind); its diff includes broad test-project/installation workflow edits, CLI, SIWC, bridge, vault and many tests/docs. It is a later integration layer, not independently mergeable before selected vault/gateway dependencies. Existing evidence is scoped to older exact SHAs; re-audit workflow changes and current-head security tests. |
| #399 | Bind Workbench workflow actions to persisted task scope | P0 Workbench commitments; P4 Workflow Engine; P5 Trust & Governance; Workbench hard-constraint item 3 | High-priority but broad code candidate: compare against main is diverged (909 ahead / 2 behind) and includes ~1.6k Worker additions, extensive egress policy/tests, workflow changes and large historical docs. Isolate the task-scope/security diff from unrelated egress and documentation changes. Verify server-authoritative Manifest reload, repo/ref/path binding, default deny and every route/adapter bypass; earlier L3 is not full tool-policy closure. On 2026-12-07, TSP-034's test harness was corrected to execute real codeTaskLoad: exact SHA 5fdd5cc6581f995693d1dc2a1d2f071164926513, Run 47697761304 L1 1035/1035 PASS; L3/L4 SKIPPED on manual dispatch. This is one regression-test correction, not item-3 acceptance. |
| #355 | Manual Workbench task Manifest/UI path | P0 Workbench commitments; P4 Workflow Engine; P5 Trust & Governance | Do not merge whole branch: its older Worker/UI contract differs from the current main Manifest API. Extract only a proven missing UI capture or regression fix after comparing current main and #399. |
| #403 | UEAP Workbench event/audit pilot | P0 existing execution chain; P1 Total Agent orchestration evidence; P5 Trust & Governance; P6 Knowledge & Observability; UEAP | Broad cross-cutting code/workflow/doc branch. Relative compare with #399 is heavily diverged (48 ahead / 920 behind) and the unique diff includes worker events, UEAP tests and local-runtime/cloud E2E workflows. Audit exact event ordering, actor attribution, fail-closed persistence, redaction and workflow side effects; extract only unique UEAP code after checking current main. |
| #424 | Serialize controlled workflow-dispatch Relay requests | P4 Workflow Engine; P5 Trust & Governance; engineering delivery support | Narrow code candidate (Relay workflow + trigger contract test). Refresh against current main, preserve the non-FIFO concurrency caveat, then run exact-head contract and lifecycle evidence. No production dispatch is implied. |
| #361 | Owner-only production deployment authorization gate | P0 delivery safety; P5 Trust & Governance; Workbench delivery gate | Security-sensitive candidate. Rebase/extract only after verifying owner identity, exact current main SHA, exact successful test-project binding, allowlist, replay/race resistance and that merge alone cannot deploy. Does not authorize a production deployment. |
| #363 | Read-only Pages/Worker production health workflow | P0 delivery evidence; P6 Knowledge & Observability; P5 read-only authorization boundary | Broad branch contains unrelated workflow, Worker, UI, tests and docs. Extract only the read-only health-check workflow/tests after verifying no secret, write, model-call or deployment side effect. A health check is not deployment acceptance. |
| #1095 | Provider-neutral Billing & Entitlements contracts + Mock Adapter | GPA-01/03/04; P0 identity/entitlement foundation; P5 Trust & Governance; P6 accounting evidence. Future Agent commerce is separately mapped under P7 §12.13. | Independent billing-domain code candidate; not a P7 Agent Store implementation. Corrected stale provider rollout: Paddle USD card subscriptions first; Coinbase Payments USDT/USDC one-time top-ups later; Alipay one-time CNY with later Credits subject to approval; WeChat Pay later. Mock only, not live billing. Exact current head L1/L3 PASS; base is two commits behind/diverged and must be refreshed before merge consideration. |
| #455 | GPT entrypoint and Cloudflare Actions authorization records | P0 engineering governance; P5 Trust & Governance | Documentation-only candidate. Extract only still-current entrypoint and verified authorization facts; never invent token scopes. Overlaps AGENTS/PROJECT-MEMORY and newer handoff authority. |
| #407 | External dependency isolation policy and broad governance docs | P0 engineering process; P5 Trust & Governance | Documentation-only source material. Its AGENTS/dependency-freeze rules were incorporated into #1270, but its broad architecture and historical docs must not overwrite current canonical decisions. Extract only unique still-valid rules. |
| #430 | Disabled-build policy handoff correction | P0 engineering safety; P5 change authorization | Single-document historical correction. Superseded/overlaps current handoff and #1270; preserve only if a fact is absent from the current authoritative handoff. No Build/Preview/Deploy is authorized. |
| #428 | Disabled-build policy and blocker-removal evidence | P0 engineering safety; P5 change authorization | Documentation-only overlap with #430/#407/#1270. Reconcile exact evidence and preserve history; do not merge its older snapshots wholesale. |
| #296 | Legacy 14-phase acceptance/handoff snapshot | Historical acceptance context only; not a current P-stage definition | Do not merge as a current roadmap or acceptance authority. Preserve only historical evidence that is still absent from current ACCEPTANCE; current P0–P7 and separate denominators govern. |
| #328 | Controlled workflow dispatch Relay evidence | P4 Workflow Engine; P5 audit/authorization evidence | Documentation-only historical evidence. Extract exact run/authorization facts only if still missing; current Relay implementation belongs to #424 and the existing controlled path. |
| #324 | PR #314 Cloudflare diagnosis and secret-isolation history | P0 engineering evidence; P5 Trust & Governance | Documentation-only historical snapshot. Do not reintroduce stale PR/run statuses or superseded blockers; retain only verified facts missing from current acceptance/handoff. |
| #1270 | Canonical architecture/governance documentation integration | All P0–P7 as crosswalk; eight modules as taxonomy; GPA-01–10 and existing acceptance ledgers remain separate | Current documentation integration branch. It records #667/#1080 post-merge facts, P7 future dual-ledger economics, the refreshed PR map and §15 traceability contract. Exact verified head `622b5f1f64282cded987ecfef8e2720db9723f1d`; Run `47710795107` passed L1 831/831 and L3; L2 NOT_REQUIRED, L4 SKIPPED. Draft/unmerged; documentation/static-review evidence only, no merge or deployment. |

### 13.1.1 Current-main P0–P7 exit-evidence crosswalk (baseline-only, 2026-12-07)

This table instantiates the §15 traceability contract against **main only** at `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`. Branch-only candidates (#399, #721, #951/#953/#978, etc.) are not counted as current-main implementation. `TRACE-P0`…`TRACE-P7` are crosswalk row IDs, not new acceptance items or a changed acceptance denominator.

| Trace ID / Stage | Current-main implementation anchors | Existing tests / workflow evidence | Exit gap and disposition |
|---|---|---|---|
| TRACE-P0 — Existing foundations and commitments | `userFromReq` (worker.js:3809), `codeOwnerGuard` (1840), `codeTaskRecord` (2156), `codeTaskLoad` (2231), `codeWorkflowContext` (2134), `codeVerifyStart` (2239), `codeLLM` (450), `codeMemoryLoad` (1343). | `automation-token`, `code-permission-guard`, `task-manifest`, `task-id-lineage`, `task-checkpoint-rollback`, `workbench-acceptance`, `workbench-secret-isolation`. | Existing identity, model routing, task and Workbench foundations exist, but P0 is a closure stage across historical commitments. Workbench item 3 and Provider Account/Local Runtime are not in main; historical passes do not close them. **PARTIAL**. |
| TRACE-P1 — Total Agent orchestration | `agentContextBuild` (9657), `runWorkChat` (9735), `FS_TOOLS` (top-level registry), `fsAgentExec` (9845), `fsLLMMsgs` (8248). | `agent-context-unification`, `agent-conversation-capability`, `agent-tool-policy`, `structured-output-contracts`, `issue-agent-context`. | Main contains a single model-driven tool loop and shared context foundation; this is not evidence of two independent specialist Agents/models with structured handoff and independent review. P1-A real collaboration and P1-B an authorized real Workbench task independently verified remain separate required exits. **PARTIAL**. |
| TRACE-P2 — Model & Runtime Gateway | `codeLLM` (450), `fsLLMMsgs` (8248), code-mode provider/fallback routing and provider diagnostics. | `code-mode-providers`, `code-mode-web-search`, `agent-conversation-capability`. | Existing env-configured model routing is not user-owned Provider Account authorization. Current main has no `providerAccountRouteContext`, verified AuthGrant/credential vault lifecycle or local Provider Runtime gateway; #721 is a branch candidate with PA-07 integration risk. Official auth/API-key/local-runtime matrix and cross-user/revoke tests remain open. **PARTIAL**. |
| TRACE-P3 — Tool Hub | `FS_TOOLS`, `fsToolPolicyCheck` (9829), `fsAgentExec` (9845), plus existing Feishu/Dify adapters. | `agent-tool-policy`, `feishu-tool-policy-boundary`, `dify-agent-trust-boundary`. | Main has a bounded first-party tool table and adapter-specific trust checks, but the current-main tree contains no verified generic Connector/Tool Registry, discovery/install/connect/upgrade/uninstall lifecycle or typed capability catalog. These adapters do not satisfy the Tool Hub exit contract. **NOT_IMPLEMENTED / NOT_VERIFIED**. |
| TRACE-P4 — Workflow Engine | `codeTaskRecord` (2156), `codeTaskLoad` (2231), `codeWorkflowContext` (2134), `codeRunnerLockCall` (1517), `codeVerifyStart` (2239), `.github/workflows/cron-issue-agent.yml`. | `task-manifest`, `task-id-workflow-context`, `workflow-cache-coordination`, `workflow-trigger-contract`, `code-verify-targeted-rerun`, Cron Issue Agent workflow tests. | Main has task metadata, project verification dispatch, runner lock and one scheduled Issue Agent workflow; it does not yet prove a generic durable cross-Agent task graph with dependency scheduling, cancellation, crash/restart recovery, idempotency and compensation. **PARTIAL**. |
| TRACE-P5 — Trust & Governance | `userFromReq` (3809), `codeOwnerGuard` (1840), `fsToolPolicyCheck` (9829), `codeWorkflowContext` (2134), adapter-specific Dify/Feishu trust boundaries. | `code-permission-guard`, `feishu-identity-binding`, `feishu-tool-policy-boundary`, `dify-agent-trust-boundary`, `workbench-secret-isolation`, `secret-canary-scan`. | Current main has scattered owner/route/tool checks, but no unified `workbenchPolicyDecision`/Manifest-bound policy engine across actual Workbench entrypoints; #399 contains candidate hardening but is not merged. Provider policy/DO lifecycle is also branch-only. Server-side resource/task binding, default-deny and bypass closure across every route remain open. **PARTIAL**. |
| TRACE-P6 — Knowledge & Observability | `agentContextBuild` (9657), `codeMemoryLoad` (1343), `lmLoad` (10443), task events/history and diagnostic report paths. | `code-memory-isolation`, `code-project-memory-crud`, `feishu-memory-isolation`, `agent-context-unification`, `diag-report`. | User/project memory and operational records exist, but a unified provenance-preserving audit query, model/tool cost and latency attribution, quality/evaluation telemetry and complete privacy/deletion lifecycle are not verified as one system. **PARTIAL**. |
| TRACE-P7 — Agent Developer Ecosystem | No current-main generic Agent Manifest/Capability registry, SDK/authoring package, publisher registry, signed package pipeline or Agent install/update/revoke lifecycle was identified in the repository tree at this baseline. | No current-main end-to-end interoperability, signed-package, install/run authorization or takedown test suite was identified. | P7 remains a planned future developer ecosystem. Initial non-commercial distribution and later commercial Agent commerce remain separate gates; neither is an implemented or accepted capability. **NOT_IMPLEMENTED**. |

**Crosswalk limit:** these are source/test anchors and explicit exit gaps, not stage acceptance. P1–P7 do not become complete because a related lower-level test passes. The next work item must be selected from the owning specialist ledger and this table, with exact current-main baseline, one owning branch, route-level negative tests and independent exit evidence.

### 13.2 Conflict families and dependency-aware integration order

These are technical dependency families, not a replacement for the P0–P7 product priority order.

1. **Workbench task authorization first:** reconcile #399 with current main and #355's unique UI requirements. #403's UEAP event work is a separate cross-cutting slice; it must not be used as a substitute for #399's server-side authorization acceptance. Each requires real positive, negative, cross-user, wrong-repo/ref/path, stale-manifest, missing-manifest and bypass tests.
2. **Provider identity and local runtime:** #679 → #721 is the intended account/gateway dependency, but #721's base is stale. Choose between #953 and #951 after a direct code/security comparison; only then evaluate #952 and #978 against that chosen vault and refreshed gateway. No branch should be merged wholesale based on stack ancestry or historical run evidence.
3. **Billing contracts independently:** #1095 is a separate Billing & Entitlements domain. Refresh its base to current main, verify CI planner routes service changes to L2, then keep GPA-01/03/04 open until durable storage, live provider adapters, Worker integration and payment lifecycle acceptance exist. It does not implement paid Agent listings, developer payout or P7 commerce.
4. **Delivery and workflow safety:** #424 Relay serialization, #361 owner-only deploy authorization and #363 read-only health checks are distinct controls. Reconcile and verify each independently; no production workflow dispatch or deployment is authorized by this map.
5. **Documentation extraction last:** #455/#407/#430/#428/#296/#328/#324 contain overlapping or historical snapshots. #1270 is the consolidation surface; take only unique current facts, preserve historical records as historical, and reject stale phase models or duplicated authorities.

### 13.2.1 Refreshed compare evidence (2026-12-07)

The following are GitHub compare results for the current branch refs; `ahead/behind` is commit-graph information, not a count of semantically unique features. A diverged result means the branches must be reconciled, not automatically merged.

| Comparison | Result | Integration consequence |
|---|---|---|
| #679 vs main | diverged, 49 ahead / 2 behind | Refresh base; isolate ProviderAccount implementation from broad docs/UI/test changes. |
| #679 → #721 | diverged, 380 ahead / 2 behind | #721 is not a small clean child patch; its changed files include Worker, UI, Issue Agent, many tests and architecture docs. Rebuild the dependency chain on current main. |
| #721 → #953 | diverged, 19 ahead / 151 behind | #953 adds a vault implementation but its history is far from current #721; treat as extraction, not fast-forward stack. |
| #721 → #951 | diverged, 15 ahead / 151 behind | Alternative vault is also heavily diverged; compare implementation and security properties directly with #953. |
| #953 vs #951 | diverged, 15 ahead / 19 behind | They are competing vault implementations, not two sequential additive PRs. |
| #721 → #952 | diverged, 7 ahead / 151 behind | Local runtime core is small in file count but based on a stale ancestry; port only after the selected gateway/vault foundation is established. |
| #953 → #978 | diverged, 196 ahead / 1 behind | #978 contains extensive SIWC/CLI/bridge code and workflow changes; review the workflow delta as well as runtime code. |
| #399 vs main | diverged, 909 ahead / 2 behind | The task-scope branch is broad; isolate its authorization implementation from egress-policy and documentation changes before integration. |
| #355 vs main | diverged, 16 ahead / 74 behind | Stale Manifest/UI branch; do not merge wholesale. |
| #399 → #403 | diverged, 48 ahead / 920 behind | UEAP's workflow and event changes are a separate extraction from #399's task-scope implementation. |
| #1095 vs main | diverged, 30 ahead / 2 behind | Billing code is isolated by domain but requires base refresh and exact-head retest before merge. |

These results strengthen the disposition above: do not use PR ancestry as a proxy for dependency correctness, and do not merge broad stale branches simply because GitHub reports mergeable.

### 13.2.3 Workbench task-store failure test correction — PR #399 (2026-12-07)

A source-level test review found that the previous TSP-034 harness extracted codeWorkflowContext but omitted the real codeTaskLoad function. Its ReferenceError was caught by the same fail-closed catch and produced HTTP 503, so the test did not prove the named KV outage behavior.

Main's current codeTaskLoad at worker.js (main blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47) catches KV read errors and converts them to null, conflating a storage outage with a genuinely absent task. The #399 branch adds strictRead behavior and uses it from task-bound codeWorkflowContext, which returns 503 rather than downgrading authorization. The test now executes the real Worker source slice containing codeWorkflowContext, codeTaskKey and codeTaskLoad, with three distinct cases:
- Task-record KV read throws: strictRead propagates the actual KV error and codeWorkflowContext returns 503.
- Task record is absent: codeTaskLoad returns null and codeWorkflowContext returns 403.
- Valid owner/repo/task/manifest/checkpoint record: context resolves successfully.

Exact code/test SHA `5fdd5cc6581f995693d1dc2a1d2f071164926513`; controlled test-project Run `47697761304`: L1 1035/1035 PASS, L2 NOT_REQUIRED, L3 SKIPPED, L4 SKIPPED. This manual-dispatch run did not attempt dependency/browser/system installation. PR #399 remains Draft/diverged; the correction improves one test's evidence quality and does not close Workbench hard-constraint item 3 or the full server-side tool-policy audit.

### 13.2.2 Local vault and runtime source review — static findings, not acceptance

A direct source/test comparison was performed for #953, #951 and #952 to avoid selecting a vault solely from branch age or test count.

| Candidate | Source-level strengths | Unresolved review items |
|---|---|---|
| #953 — provider-local-runtime/vault.cjs | Passphrase-derived scrypt key; AES-256-GCM authenticated document; strict credential/auth-mode allowlists; metadata-only list; POSIX 0700/0600; directory realpath check; file open with O_NOFOLLOW and fstat inode/device comparison; atomic same-directory write and fsync; rollback of in-memory mutation on persistence failure. | One encrypted document is keyed by local credential ID rather than an operation-time trusted principal; confirm single-owner process boundary and caller isolation. No explicit inter-process mutation lock was identified in the inspected implementation; concurrent whole-document writers could overwrite each other's updates. Review close/unlock lifecycle and memory-copy behavior. |
| #951 — runtime/local/provider-token-vault.mjs | Owner is derived through injected trusted resolveOwner(principal); caller-supplied ownerId is rejected; per-owner/provider/grant file ID; AAD binds owner/provider/grant/key version; keyProvider supports key-version selection; put/delete use exclusive per-record lock files; tokens reject browser-cookie/arbitrary fields. | readSafeFile performs lstat followed by readFile(path), without O_NOFOLLOW or post-open inode/device verification, leaving a symlink-swap/TOCTOU hardening gap. Directory validation checks only the final path component and does not canonicalize the full path. In get(), malformed decrypted JSON can throw before the plaintext Buffer is wiped. Lock files have no demonstrated stale-lock recovery after process termination. Add targeted tests/fixes before selecting this as the shared implementation. |
| #952 — runtime/local-runtime-core.mjs | Requires a trusted authorizationVerifier; checks local execution target, principal/runtime owner equality, user-controlled runtime identity, active user/runtime/provider/auth-mode grant, and user/approved-automation initiator before credential lookup or provider transport. Tests cover cross-user, cloud-target, revoked/mismatched grant and missing credential denial. | This is an orchestration boundary contract, not the verifier, grant store, credential vault, transport or real runtime. Tests stub the verifier/store/transport; they do not prove cryptographic proof validation, persistence, replay resistance, process isolation or real provider invocation. |

**Selection rule:** #953 currently has stronger filesystem race defenses and simpler single-local-user unlock semantics; #951 has a more explicit principal/owner-scoped per-grant storage contract and mutation lock. Neither is accepted as-is. The correct choice depends on the final local-runtime trust model (single OS-user vault versus multi-principal local service). If #951 is selected, first harden safe file opening, directory canonicalization, plaintext zeroization and stale-lock recovery. If #953 is selected, bind credential operations to the authenticated local principal and add safe multi-process mutation semantics. Do not combine both vaults or create a third abstraction before resolving this decision.

These are static code-review findings only. No exploit reproduction or new security regression test was run for these findings in this mapping update; GPA-05/06 and Local Runtime remain OPEN / NOT ACCEPTED.

### 13.3 Exact-head evidence and status limits

- Historical PR #1270 head `0ed3ff96156fd408f2598f968e1354b36e9ab1ac`, Run `47694996741`: L1 831/831 PASS, L2 NOT_REQUIRED, L3 PASS, L4 SKIPPED. Superseded by latest exact-head evidence at this update: PR #1270 head `622b5f1f64282cded987ecfef8e2720db9723f1d`, Run `47710795107`: L1 831/831 PASS, L2 NOT_REQUIRED, L3 PASS, L4 SKIPPED. Both runs validate documentation/static-review scope only, not every PR mapped above.
- PR #1095 head `865f665640bdf7c77b9a97d50e2969af989c54ec`, Run `47695710226`: L1 857/857 PASS, L2 NOT_REQUIRED for this contracts/tests/docs-only delta, L3 PASS, L4 SKIPPED. This is Mock contract evidence only. PR base remains at `3cd5adc96314b7090d05c47539213338ee278361`, while the current main snapshot is `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`; refresh and revalidate before merge consideration.
- PR #721/#679/#953/#951/#952/#978 and #399/#403/#355 have not been accepted by this crosswalk. Their current heads and base relationships were re-read on 2026-12-07; historical run results do not prove the current head.
- All other listed PRs remain open. No merge, branch deletion, production dispatch, Build, Preview, production deployment, secret change, live payment or funds movement was performed.

### 13.4 Owner confirmation gate

The next merge proposal must list exact PR numbers, exact current head SHAs, refreshed base SHAs, selected code slices, tests and evidence, plus explicitly excluded stale/duplicate files. This map itself does not authorize merging any PR. The owner will be asked to confirm only after the remaining code-level comparisons and exact-head verification are complete.


## 14. 持续整改与交接核对清单 — 发现项登记（2026-12-07）

**用途：** 本节是 §13 PR crosswalk 的可执行缺口索引，不新增架构阶段或验收分母。每项必须按“发现 → 代码整改 → 针对性测试 → 精确 SHA 证据 → 对应专项账本核销”推进。状态定义：OPEN=缺口/审计未闭合；PARTIAL=局部修复或测试完成、整体未验收；DEPENDENCY=需先选择/刷新依赖；NOT_STARTED=尚未完成代码级审计。

### 14.1 P0/P4/P5 — Workbench 第 3 项：服务端工具策略与任务范围

| ID | 已发现的问题 / 影响 | 代码位置 / PR | 已有证据（边界） | 尚需整改与核销标准 | 状态 |
|---|---|---|---|---|---|
| WB3-01 | main 的 codeTaskLoad() 默认仍把 KV 读取异常转成 null；#399 已在所有识别出的授权关键调用点启用 strictRead，默认吞错只保留在 post-mutation checkpoint evidence helper。 | main worker.js；#399 worker.js | 当前精确测试头 `61126b7b530fa89fbb06bf0a30311878198fb1c4`；Run `47703888620` L1 1040/1040 PASS；TSP-068/070 为真实 Worker.fetch 路由。 | 核验 `codeTaskCheckpointSnapshot()` 在 GitHub mutation 后的证据缺失状态如何报告/修复；扩展真实 Worker.fetch 到其他任务/分支/审批路由；main 仍未整合此修复。 | PARTIAL |
| WB3-02 | 旧 TSP-034 harness 曾未加载真实 codeTaskLoad，ReferenceError 被 catch 转成 503，未证明 KV 故障。 | #399 tests/workbench-tool-scope-policy.test.cjs、tests/workbench-worker-runtime-acl.test.cjs | TSP-034 真实 loader 修复 Run `47697761304`；TSP-066/067 strictRead 调用点；TSP-068 branch-current Worker.fetch；TSP-069 禁止隐式 legacy task promotion；TSP-070 verify Worker.fetch。最新 Run `47703888620` 精确头 `61126b7b530fa89fbb06bf0a30311878198fb1c4` L1 1040/1040 PASS。 | 保留这些回归；继续扩展真实 Worker.fetch 到其余路由和绕过路径，不把局部路由覆盖当整体验收。 | PARTIAL |
| WB3-03 | 尚未证明所有任务绑定入口都从服务端权威存储重载 Manifest/checkpoint，并一致校验 owner、repo、ref、task、allowed_paths/resource scope。 | #399 worker.js；Workbench route/adapter tests | 目前只有局部 context 测试，不代表所有调用入口。 | 枚举 branch create/save/verify/preview/merge/discard、provider adapter、自动修复/多模态入口；拒绝客户端伪造或陈旧 Manifest。 | OPEN |
| WB3-04 | 全路由默认拒绝和绕过审计未完成；一个 helper/route 通过不能证明其他入口、别名或 adapter 无旁路。 | #399/#403/#355；worker.js、Workbench tests | #399 broad/diverged；#403 UEAP/event 分支不能代替授权审计；#355 是旧 Manifest/UI 分支。 | 覆盖无身份/无任务、缺失/损坏 Manifest、错误 owner/repo/ref/path、跨用户、撤销 grant、过期 checkpoint、直接 adapter/provider 调用和 route alias 绕过。 | OPEN |
| WB3-05 | KV binding 缺失（开发环境预期）与 binding 存在但读取失败，必须区分测试语义。 | Worker route tests / #399 | 有 strictRead 局部测试，无完整故障矩阵。 | absent binding 按开发契约处理；configured binding read failure 必须 fail closed/503；不得混写成同一种 KV unavailable。 | OPEN |
| WB3-06 | Workbench 第 3 项整体仍未核销；当前真实 Worker.fetch 只覆盖 branch-current 与 verify 两条路由，L3/L4 仍未运行。 | Workbench 专项账本、ACCEPTANCE.md、#399 | TSP-068：`/api/code/branch/current` task KV outage→503、task missing→403、0 KV writes/deletes；TSP-070：POST `/api/code/verify` task KV outage→503、0 GitHub dispatch/0 KV writes。Run `47703888620` L1 1040/1040 PASS；L3/L4 SKIPPED。 | 覆盖 branch create/diff/reject/save/preview/merge/discard、deploy/both、pending/confirm/rollback/auto-debug 等真实 HTTP 路由 × principal × task/resource × failure/bypass；补 L3 runtime。 | OPEN |
| WB3-07 | auto-debug repair/rollback、confirm discard/apply、task detail 的授权关键读取已 strictRead；checkpoint snapshot 是 post-GitHub-mutation history evidence，不是授权前置读取。 | #399 worker.js：`codeAutoDebugRepair`、`codeAutoDebugTick`、`codeConfirm`、`/api/code/tasks`、`codeTaskCheckpointSnapshot` | TSP-067 Run `47702550713` L1 1037/1037；TSP-068 Run `47702827033`、TSP-070 Run `47703888620` 真实 Worker.fetch；最新 Run `47703888620` 精确头 `61126b7b530fa89fbb06bf0a30311878198fb1c4` L1 1040/1040 PASS。 | 明确 post-side-effect checkpoint evidence 缺失时的 warning/repairable 状态，不伪造 GitHub mutation 失败或完成；为 evidence repair 补测试。 | PARTIAL |
| WB3-08 | 旧版无 task_id 分支的非只读 current resolver 曾尝试自动创建 task/checkpoint，却没有有效 Manifest，可能留下 orphan task record；隐式 task promotion 不应作为授权迁移。 | #399 `codeWorkbenchBranchCurrent()`、TSP-069、P1-039/P1-041 | 已删除隐式 promotion；read-only 旧分支默认拒绝且不触发 GitHub；非只读 stale cleanup 保留只读 ref GET/404 清理，live unbound branch 返回 409；显式 branch-create 才可用 validated Manifest 重新绑定。TSP-069 最终 Run `47703476532`；最新 Run `47703888620` L1 1040/1040 PASS。 | 增加真实 Worker.fetch 的 live legacy branch save/preview 拒绝测试；核实显式 branch-create 重新绑定路径对 owner/repo/base/Manifest/task collision 的全部约束。 | PARTIAL |

### 14.2 P0/P2/P4/P5 — Provider Account 与 Local Runtime

| ID | 已发现的问题 / 影响 | 代码位置 / PR | 已有证据（边界） | 尚需整改与核销标准 | 状态 |
|---|---|---|---|---|---|
| PA-01 | Provider 分支祖先关系严重分叉；#721 不是 #679 的窄增量，不能整体堆叠或合并。 | #679/#721 | PR 声明 #721 以 #679 为 base，但 compare #679→#721 diverged 380 ahead/2 behind；跨 Worker、UI、Issue Agent、测试和架构文档。#679 先提供 owner-scoped encrypted account CRUD；#721 进一步包含 Workbench scope、Provider policy、tool approval 等多主题。 | 以当前 main 为基线逐文件/逐功能提取，不以 PR base 关系当作可合并依赖；每个入口核验服务端 actor/account ownership 与 AuthGrant。 | DEPENDENCY |
| PA-02 | 尚未证明所有模型调用入口均绑定当前登录用户拥有的 ProviderAccount/AuthGrant；旧入口可能未纳入同一授权链。 | #721/#679；Worker chat/code/Issue/Cron/API adapters | 在 #721 `worker.js` 观察到 providerAccountRouteContext 被用于 probe、Cron、Cron 配置变更、文件 AI、翻译、`/api/chat`、code completion、code assistant、OpenAI-compatible/Dify 等 9 个业务入口；helper 通过 Bearer→userFromReq、body.provider_account_id、owner-scoped providerCredentialLoad 检查 verified/active/expiry。Feishu/image/audio 走独立 providerServiceBindingLoad。当前只是静态入口映射，无完整 HTTP 路由负向/跨用户测试矩阵证据。 | 逐入口补真实 Worker.fetch 测试：跨用户 account、伪造 owner/account/grant、过期/撤销、KV 故障、模型/服务不匹配、Dify/工具/流式/音频/图像绕过；核对模型调用后 capability writeback 的并发撤销竞争。 | OPEN |
| PA-03 | #953 与 #951 是竞争 Vault 设计：#953 文件 race 防护较强但缺少明确多进程锁及操作时 principal isolation；#951 owner/grant scoped 与 per-record lock 较强，但有文件打开 TOCTOU、路径 canonicalization、明文 Buffer 清零时序和 stale-lock recovery 缺口。 | #953 provider-local-runtime/vault.cjs；#951 runtime/local/provider-token-vault.mjs | 源码复核：#953 使用 scrypt→AES-256-GCM、AAD、realpath、O_NOFOLLOW、fstat inode/device、同目录原子写/fsync/rollback；#951 按 owner/provider/grant 分记录、AAD 绑定、keyProvider、per-record lock，但 readSafeFile 仍 lstat→readFile，未见 open 后 inode recheck。均未做 exploit reproduction。 | 明确 single-OS-user vault 或 multi-principal local service trust model；只选择一套。按选择结果修复并测试 symlink-swap、路径逃逸、并发写、崩溃锁恢复、跨 principal 访问和 plaintext zeroization。 | DEPENDENCY |
| PA-04 | #952 只证明 orchestration contract；授权 verifier、grant store、vault、transport 均为 stub，不能证明真实凭据验证、持久化、重放防护或进程隔离。 | #952 runtime/local-runtime-core.mjs | 源码复核确认依赖注入的 authorizationVerifier、grantStore、credentialStore、transport；PR 描述的 7 个隔离 harness cases 不是 repository full L1，L1/build/L2/L3/L4 均未执行。 | 与选定 Vault/Provider Gateway 集成；测试证明真实验证、grant 生命周期、并发撤销、replay、transport 前授权和本地执行隔离；补完整仓库 L1。 | OPEN |
| PA-05 | #978 混合 SIWC OAuth、CLI、bridge、vault、workflow 和大量测试/文档，不能按 OAuth patch 直接接受；相对 #953 diverged。 | #978 | PR 声明 stacked on #953；compare #953→#978 diverged 196 ahead/1 behind。源码/PR body确认含 dynamic client registration、loopback callback、state/nonce/PKCE、OIDC JWKS 验签、refresh rotation、CLI、signed runtime pairing、Worker prepare/approve/enqueue DO bridge；PR 声称 L1/L2/L3/L4 均通过，但证据针对旧 code/test SHA `147c042...`，不代表当前 head。 | 逐项核实 OAuth callback/state/PKCE、session→local task binding、bridge、CLI 与 workflow delta；审计 CSRF/replay/state fixation、redirect allowlist、token audience/expiry/revoke、origin/egress、secret redaction，并在当前精确 head 重跑对应层。 | OPEN |
| PA-06 | Provider lifecycle 串行化还必须覆盖模型调用成功后的授权能力写回；仅保护创建/删除或 token refresh 不足。 | #721/#978 Provider lifecycle | #721 `providerAccountMutationDispatch` 把 rotate/verify/revoke/record_chat_success 交给 `PROVIDER_ACCOUNT_MUTATIONS` 协调器；`providerAccountRecordChatSuccess` 重载 verified/active account、校验五分钟内 policy decision、task/agent/account/model/correlation/project/resource scope，再写 capability 和审计。静态路径存在，但当前未见并发模型成功→capability persistence 与 revoke/rotate 竞争的完整测试证据。 | 增加并发模型成功→capability persistence 与 revoke/rotate 竞争测试，确保旧请求不能复活或覆盖已撤销/换代 grant；验证 audit write/rollback failure 和 DO serialization。 | OPEN |
| PA-07 | Provider #721 的 `/api/code/complete` 已加 ProviderAccount 身份/账户门禁，但其 Workbench 子路径仍是旧实现：`codeWorkbenchBranchCurrent()` 不支持只读拒绝并会自动补链 legacy task；`codeTaskLoad()` 将 KV 读取异常吞成 null；`codeCompleteSuggestion()` 未复用 #399 的 strictRead、readOnly、task_id 显式匹配和统一 `codeWorkbenchPolicyEvaluate`。这是跨 PR 的授权契约回退风险，不等于已证明可利用的越权漏洞。 | #721 `worker.js` (`providerAccountRouteContext`、`codeCompleteSuggestion`、`codeWorkbenchBranchCurrent`、`codeTaskLoad`) 对照 #399 `worker.js` 同名入口 | 静态源码对照：#721 在模型入口先验证用户 ProviderAccount，但 Workbench 任务边界仍旧；#399 的同一补全路径先检查 repo ACL、readOnly branch、显式 task_id、strictRead 和统一策略，再调用模型。#721 exact head `58598d5cd590207d41de4e34b53aa90b779dcd8a` Run `47708735325`：L1 920/941 PASS、21 FAIL，L3/L4 SKIPPED；其中 PACC-G0-045/046/047/048/066 在该次 L1 中 PASS，Workbench auto-debug/task-lineage/Manifest/merge 测试因 worker helper/行为与测试契约不匹配而失败。 | 不得整支合并 #721。以已加固 Workbench 路径为安全基线，移植 Provider-aware `codeLLM` 上下文时保留 `readOnly`、Manifest/checkpoint/task_id、strictRead、统一策略和真实 Worker.fetch 负向测试；另补 KV absent vs configured-read-failure、跨用户/错任务/越权路径与 legacy promotion 拒绝。完成后刷新 Provider 分支并对精确 SHA 重新跑 L1/L2/L3。 | OPEN |

### 14.3 GPA-01/03/04 — Billing & Entitlements

| ID | 已发现的问题 / 影响 | 代码位置 / PR | 已有证据（边界） | 尚需整改与核销标准 | 状态 |
|---|---|---|---|---|---|
| BILL-01 | #1095 仅有 provider-neutral contracts + Mock Adapter，未接 Worker route、production persistence 或真实支付 provider。 | #1095 billing/* | SHA 865f665640bdf7c77b9a97d50e2969af989c54ec，Run 47695710226：L1 857/857 PASS、L3 PASS、L4 SKIPPED；Mock only。 | 刷新 main base 后复验；按 GPA 分阶段接 durable store、Worker routes、Paddle subscriptions/webhooks、续费/取消/宽限/过期/退款/对账；真实支付须另行授权。 | PARTIAL |
| BILL-02 | Payment lifecycle 缺续费、grace/expiry、cancel-at-period-end、partial refund、durable replay/reconciliation 等完整语义。 | #1095 contracts/service/mock | Mock 覆盖签名、owner/order/session/amount/currency、重复事件和部分退款基础切片，不代表真实 provider 行为。 | 对合法/非法状态转移、乱序/重放/冲突、原子幂等与恢复建测试；真实 provider webhook 独立验收。 | OPEN |
| BILL-03 | Agent 商业化账本、卖家资格、佣金、开发者结算与退款争议尚未实现；不得混入首发 Agent Store 或 BYOA 模型账单。 | P7 future commercial phase；GPA；#1095 之外 | 架构决策已记录；无实现证据。 | 后续独立商业阶段定义 seller/KYC/tax/refund/dispute/payout acceptance；Credits 不得支付 BYOA 模型账单。 | NOT_STARTED |

### 14.4 P0/P4/P5/P6 — Relay、交付授权与健康证据

| ID | 已发现的问题 / 影响 | 代码位置 / PR | 已有证据（边界） | 尚需整改与核销标准 | 状态 |
|---|---|---|---|---|---|
| DEL-01 | Relay #424 变更窄，但分支落后/分叉；旧证据不足以证明当前基线串行化与非 FIFO caveat。 | #424 workflow + tests | 此前 compare main→#424 落后 17 commits；未在当前 main 刷新。 | 提取最小 workflow/test delta，验证并发 dispatch、重复评论、取消/重试和非 FIFO 语义；先查明旧事件再考虑触发。 | DEPENDENCY |
| DEL-02 | owner-only production deployment authorization 的主体身份、精确 SHA、成功 test-project 绑定、allowlist、重放/竞态和“merge 不等于 deploy”尚未全链路证明。 | #361 | 当前仅有 PR crosswalk；本轮未完成代码级审计。 | 用真实 handler/workflow 验证非 owner、错误 SHA、旧 run、重复/并发审批、错误分支及 merge-only 不部署；不执行生产部署。 | NOT_STARTED |
| DEL-03 | read-only production health workflow 需证明无 secret 写入、部署、模型调用或其他副作用；HTTP 200 不能替代部署/功能验收。 | #363 | 仅有 broad branch/文件重叠识别。 | 提取最小 workflow，审查 action/脚本权限与网络副作用；用 mock/只读测试证明零写入并验证结果来源。 | NOT_STARTED |
| DEL-04 | #403 UEAP event/audit 与 #399 task authorization 目标不同；事件链不能替代授权门禁，且需证明事件写入失败时的 fail-closed/可靠性。 | #403 | 分支高度分叉；尚未完成精确代码路径审计。 | 审计 actor attribution、事件顺序、持久化失败、脱敏、幂等/重放、取消/恢复；证明 event 不会反向授予 capability。 | OPEN |

### 14.5 分支整合与证据卫生

| ID | 已发现的问题 / 影响 | 涉及 PR / 文档 | 尚需动作与核销标准 | 状态 |
|---|---|---|---|---|
| INT-01 | Historical #1270 head/run snapshots once diverged across PR body, register and branch handoff. | #1270 body, branch ref, §13.3, Actions | RESOLVED for the current snapshot: re-read PR #1270 metadata and branch HEAD `622b5f1f64282cded987ecfef8e2720db9723f1d`, confirmed base `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`, compare 56 ahead / 0 behind, verified exact-head Run `47710795107`, and synchronized the PR body. Older SHAs/runs remain explicitly historical; repeat this read-back after every subsequent branch update. | RESOLVED |
| INT-02 | #1270 §13 是 21 个开放 PR 的初步 crosswalk，不等于 21 个 PR 都完成代码语义/安全审计。 | #1270 §13 | 按本清单分族逐个完成代码审查；历史文档 PR 只做事实去重。 | OPEN |
| INT-03 | 分支祖先关系/文件重叠不代表可安全整体合并；#399/#721/#978/#1095 均存在大范围 divergence。 | #399/#721/#978/#1095 等 | 基于当前 main 做最小代码切片提取与依赖顺序验证；记录排除的旧文件/重复实现。 | OPEN |
| INT-04 | handoff 含部分历史状态和阶段目标快照，可能与当前权威 P0–P7/Global Product Architecture 有过时表述。 | handoff、PROJECT-MEMORY、ACCEPTANCE | 仅更新当前快照并保留历史来源；架构决策回链唯一权威文档；验收分母保持独立。 | OPEN |

### 14.6 下一轮固定核对顺序

1. **锁定证据基线：** 读取 main SHA、#1270 branch/PR 最新 head、#399/#679/#721/#951/#952/#953/#978/#1095 当前 head/compare；核对 Actions run 实际 head_sha。旧 SHA/run 只作为 dated evidence。
2. **Workbench 第 3 项优先：** 以 #399 已有的 Manifest/checkpoint/strictRead/统一策略实现作为候选安全基线，但不整体合并其 926-ahead/2-behind 分叉分支。当前真实 Worker.fetch task-policy 负向覆盖只有 branch-current 与 verify 两条；先补其余实际入口/adapter/bypass 路由，再提取最小可移植代码切片。
3. **Provider 接入不得回退 Workbench：** #721 当前 432-ahead/2-behind 分支包含有效 Provider G0 实现，但其 `/api/code/complete` 仍使用旧 Workbench task resolver（PA-07），并且当前精确 L1 Run `47708735325` 为 920/941 PASS、21 FAIL，L3/L4 SKIPPED。不得整支合并。先建立基于当前 main + 已确认 Workbench 安全基线的集成分支，再逐段移植 Provider 身份、AuthGrant、Model Gateway、DO lifecycle 和模型路由；每个入口同时保留 task Manifest、readOnly、strictRead、统一策略和真实 Worker.fetch 测试。
4. **Vault 与 Local Runtime 先决决策：** #951 与 #953 是竞争实现，不是叠加层。先确定 single-OS-user vault 或 multi-principal local service trust model；#953 的 open/O_NOFOLLOW/fstat race 防护与 #951 的 owner/provider/grant 记录隔离/per-record lock 各有优势和残余缺口。完成 symlink-swap、跨 principal、并发/崩溃锁恢复与 plaintext zeroization 测试后只选一套；#952 的注入式 orchestration stub 必须接入所选真实 Vault/Grant/Transport 后才有整合价值。
5. **SIWC/bridge 后置：** #978 基于 #953 且包含 OAuth、CLI、signed pairing、Worker bridge、workflow 多主题改动；其旧 SHA L1–L4 证据不代表当前 head。只有 Provider G0 与 Vault trust model 稳定后，才按 OAuth callback/state/PKCE、token audience/expiry/revoke、origin/egress 和 task binding 分片审计。
6. **独立控制面：** 刷新 #1095、#424 基线；分别审计 #361、#363、#403，不把 Billing、UEAP 或健康检查混成 Workbench 授权验收。
7. **更新证据：** 每项只记录精确 SHA、测试范围、run ID、PASS/SKIPPED/NOT RUN；局部测试修正标为 PARTIAL；完整核销回写原有专项账本与 ACCEPTANCE.md。
8. **合并门禁：** 代码切片审计、依赖刷新、精确头测试和集成顺序整理完毕后，才提交包含 PR、SHA、文件切片、测试证据与排除项的合并清单；本节不授权合并或生产部署。

**本节状态声明：** 这是已发现问题的交接索引，不代表已完成整改。Workbench 第 3 项、Provider Account/Local Runtime、Billing live integration、Relay/deployment authorization、UEAP event/audit 均未整体核销。

## 15. End-to-end objective → implementation → evidence → feedback traceability contract

This section closes the planning/engineering traceability gap. It is a governance and indexing contract, not a new roadmap, P-stage, acceptance denominator or claim that the mapped capabilities are implemented. P0–P7 remains the only global priority sequence; the eight capability modules remain the only internal module taxonomy; existing AG, GPA, UCK, UEAP, Workbench and Audit Core denominators remain independent.

### 15.1 Required traceability chain

Every material product objective or architecture exit criterion must be traceable through this sequence:

1. **Product objective:** user outcome and explicit non-goals, owned by GLOBAL-PRODUCT-ARCHITECTURE.md.
2. **Architecture capability:** one or more P0–P7 stages and eight-module owners, with the normative contract and security boundary.
3. **Verified starting point:** current-main code entrypoints, reusable merged work, relevant tests, exact SHA, and existing PR/branch material. Distinguish reusable, implemented-not-integrated, and unverified gap.
4. **Engineering work item:** one stable work-item ID, one owning branch/PR/workstream, bounded changed paths, explicit dependencies, and a named completion/stop condition. Do not create a second work item for an already-owned gap.
5. **Verification contract:** observable positive, negative, unauthorized, bypass, failure, concurrency/replay, recovery and side-effect assertions as applicable; state which layers are required and which are not applicable.
6. **Delivery evidence:** exact full commit SHA, changed paths, test inventory, workflow/run/job, outcome, environment and evidence limitations. A run must actually target the stated SHA and scope.
7. **Acceptance disposition:** update the original specialist acceptance ledger and this crosswalk without changing its denominator; keep partial work partial and skipped/blocked/not-run distinct.
8. **Feedback:** post-merge/runtime/incident findings either close the mapped gap with evidence or create a new linked gap/decision; update roadmap dependencies only when the architecture decision itself changes.

### 15.2 Minimum fields for each tracked work item

| Field | Required content |
|---|---|
| work_item_id | Stable unique ID from the owning gap/acceptance ledger; no duplicate IDs across conversations or branches |
| objective | User outcome and measurable acceptance result |
| architecture_map | P-stage(s), module(s), and relevant GPA/AG/UEAP/Workbench/UCK/Audit mapping |
| source_baseline | Current main SHA plus exact source paths/entrypoints and reusable implementation evidence |
| owner | One active PR/branch/workstream; linked dependencies and conflict families |
| scope | Allowed changed paths, explicit non-goals, authorization and external-side-effect boundaries |
| verification | Required assertions and L1/L2/L3/L4 applicability; no blanket green status |
| evidence | Full tested SHA, run/job IDs, logs/results, cleanup and post-merge evidence where applicable |
| disposition | VERIFIED_REUSABLE, IMPLEMENTED_NOT_INTEGRATED, GAP_NOT_VERIFIED, or a precisely scoped accepted state |
| residual_risk | Unverified routes, environments, providers, devices, policy bypasses or operational conditions |
| feedback_action | Close, continue, split only for an independent boundary, or return to product/architecture decision |

### 15.3 State and closure rules

- DECIDED and PLANNED describe intent only. IMPLEMENTED requires code. UNIT_TESTED and INTEGRATION_TESTED require matching test evidence. REAL_RUN_VERIFIED requires the relevant real runtime/provider/environment evidence. MERGED, DEPLOYED and PRODUCTION_HEALTHY require their own independent GitHub/deployment/health evidence.
- PARTIAL is never a closure state. One successful test, L1/L3 alone, a Mock, a documentation change, an open/mergeable PR, or an older SHA cannot close a broader security or architecture item.
- Required negative tests must cover identity/owner, tenant/project, task, resource/ref/path, stale/missing Manifest, revoked grant, forged client fields, direct-route and adapter bypass, persistence failure, and pre-side-effect ordering where relevant.
- NOT_REQUIRED must include an impact-based reason. SKIPPED, NOT_RUN, ENVIRONMENT_BLOCKED, EXTERNAL_DEPENDENCY_BLOCKED and AUTHORIZATION_BLOCKED remain separate outcomes.
- An item closes only when its own acceptance contract is satisfied, the full-SHA evidence is current, the owning specialist ledger is updated, and residual risks are either resolved or explicitly accepted by the authorized owner.

### 15.4 Planning and delivery feedback loop

GLOBAL-PRODUCT-ARCHITECTURE decision → AI-TEAM-ROADMAP priority/exit criterion → this register architecture/code crosswalk → one engineering work item and owning branch → targeted verification and exact evidence → original acceptance ledger → merge/deploy/health evidence when authorized → runtime/incident feedback → refreshed gap and dependency map.

A newly discovered implementation fact may update the crosswalk without changing product direction. A change to user outcome, product boundary, commercial rule, provider permission or phase priority must first be recorded in the document that owns that decision; downstream architecture, tasks and tests then follow it. No downstream PR body, historical snapshot or acceptance note may silently redefine a product decision.

### 15.5 Current governance status

- The document authority map and P0–P7 roadmap are defined; this does not mean every objective has complete code-level traceability or acceptance.
- §13 remains a dated PR/dependency snapshot and must be refreshed before integration decisions.
- §14 remains the active issue/evidence register for the existing Workbench/Provider execution line; do not duplicate it under §15.
- Each P0–P7 exit criterion must be checked against this contract during execution. Unmapped criteria remain GAP_NOT_VERIFIED until assigned and evidenced.


## 16. Historical merged-PR audit — current-main baseline and first inventory (2026-12-07)

**Disposition: PARTIAL INVENTORY / NOT A CODE ACCEPTANCE.** This section records the first bounded audit pass over the 100 most recently returned merged-PR records and the exact current-main source fingerprints. It is not a claim that the entire repository history, every historical PR, or every frontend/backend path has been semantically reviewed.

### 16.1 Current main source fingerprints

- Main baseline at this audit: `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`.
- `worker.js` blob: `98930ccf9d18c474d8570cf85fc7a44e64e7aa47` (1,058,983 characters).
- `frontend/index.html` blob: `9c122d8361397ecd62f264a3bd851c37e506e1c5` (646,835 characters).
- `frontend/studio.js` blob: `34d526f8e0c9f9d771eacb333ba650ec800e3cae`.
- `frontend/functions/_middleware.js` blob: `f76a4bd4223542cf5038bb8b5713a112c860be91`.
- Static source fingerprint on this exact main: `worker.js` contains the legacy `codeLLM()`, `runWorkChat()`, `codeTaskLoad()`, `fsToolPolicyCheck()` and `AGENT_TOOL_CAPABILITIES` paths, but no `ProviderAccount`, `AuthGrant`, `providerAccountRouteContext` or `strictRead` identifiers. The inspected frontend entry has no Provider-account API/UI identifiers and retains the Code Mode `/api/code/complete` surface.
- This is evidence that the current main runtime has not yet integrated the ProviderAccount/AuthGrant architecture present in unmerged Provider work. It is not evidence that every frontend/backend file is obsolete; each contract and entrypoint must be checked against its owning PR and current callers.

### 16.2 Merged-PR change families identified from the recent history window

- **Architecture/product documentation:** #667 and #1080 are documentation/governance changes (with #667 also adjusting the test-project workflow fixture); neither implements ProviderAccount runtime integration.
- **Agent identity/context/tool boundaries:** #389 changes `frontend/index.html`, `worker.js` and identity/context tests; #387 changes `worker.js` and Feishu memory-isolation tests; #385 changes `worker.js`, AgentOS/Dify/Feishu policy tests and the Workbench UI test.
- **Agent context and Workbench task contracts:** #377 changes `worker.js`, Cron workflow/docs and context/memory tests; #376 changes `worker.js`, Workbench acceptance/runtime tests and structured-output contracts; #367 changes `worker.js`, `frontend/index.html` and Manifest/task-lifecycle tests; #348 changes `worker.js` and Manifest/project-overview tests.
- **Workbench authorization, task checkpoints and runtime:** #340, #259, #239 and #255 modify `worker.js` and associated permission/checkpoint/rollback tests. These are high-priority source families for a current-main route-by-route audit, not proof that all later Workbench routes are covered.
- **Frontend/mobile and project context:** #333, #307, #297, #293, #283, #224, #219 and #215 include frontend entry changes and/or Workbench UI tests. Their final behavior must be evaluated on the current combined `frontend/index.html` + `frontend/studio.js` + Worker API contract, not by treating each merged PR as an isolated final UI.
- **Cross-cutting workflow/test infrastructure:** #431/#435, #418–#422, #350, #333 and #290 modify workflow definitions, test planning, cache/freeze behavior or preview readiness. Do not equate their historical green runs with current exact-head validation.

### 16.3 Confirmed scope gaps and audit rules

1. The #667/#1080 merges updated architecture documents; they did not update the current Worker/Frontend runtime to the new ProviderAccount/AuthGrant model. The gap is an integration backlog, not a reason to rewrite unrelated UI or discard reusable merged code.
2. Current main still exposes legacy Code Mode and single-Agent entrypoints. The Provider/Local Runtime stack (#679/#721/#951/#952/#953/#978) remains a separate unmerged dependency family and must be reconciled against the current Workbench authorization/task contract before integration; no whole branch is accepted by ancestry or green subset tests.
3. For each merged code PR family, inspect the merge commit and surviving current-main implementation, enumerate all callers and API/UI contracts, compare later overrides/reverts, then add real Worker/API tests for positive, negative, cross-owner, cross-project, stale-task, missing-binding, failure and bypass paths. UI changes additionally require current mobile Chromium/WebKit coverage where applicable.
4. Historical PR runs are provenance only. Current acceptance requires exact current-main or exact candidate SHA evidence. Skipped L2/L4, mocked helpers, stale branch runs and docs-only validation cannot close runtime acceptance.
5. The initial 100-PR window is not the complete history. Continue with paginated merged-PR inventory and targeted source-family review; do not mark this audit complete until the full relevant merged history and surviving source paths are reconciled.

**Current result:** architecture-document consolidation is being validated separately in PR #1270. The historical merged-code audit remains **OPEN / PARTIAL**. No production deployment or main merge is authorized by this record.


### 16.4 Cross-branch source verification — Workbench task reads × Provider integration

The first code-level comparison confirms that the historical merge audit must reconcile *surviving implementation contracts*, not simply replay merged PRs:

- **Current main:** `worker.js` `codeTaskLoad(env, user, repo, taskIdValue)` performs `env.KV.get(...).catch(() => null)`. A KV read exception is collapsed into the same `null` result as a missing record. Current-main task authorization callers therefore cannot distinguish “no task” from “task store unavailable” at this helper boundary.
- **Workbench #399 candidate:** PR head `61126b7b530fa89fbb06bf0a30311878198fb1c4` resolves to Worker blob `3ddecf26fe2bc59da457c5fffc7da309641b9e8c`. Its helper adds an explicit `{ strictRead: true }` mode and 16 strict callsites covering authorization-critical routes/helpers, including task detail, branch/task binding and auto-debug repair. One remaining non-strict call is in a post-GitHub-mutation checkpoint/history snapshot helper; it must retain explicit recoverable evidence-gap semantics and must not be mistaken for an authorization read. The full Worker.fetch route × principal × task/resource × failure/bypass matrix remains OPEN.
- **Provider #721 candidate:** PR head `58598d5cd590207d41de4e34b53aa90b779dcd8a` resolves to Worker blob `92383a81c4763b47e1b847c91622f8343cd5217c`. It contains `providerAccountRouteContext`, but its `codeTaskLoad` still collapses KV exceptions with `.catch(() => null)` and does not include #399's `strictRead` contract.
- **Dependency conflict:** compared with current main `bc3f95c6b26414c346198db3d6d456dd0be0c8e6`, #399 is 926 ahead / 2 behind (46 changed files); #721 is 432 ahead / 2 behind (48 changed files). Their shared Worker changes are not safely composable by merging either branch wholesale. The integration must preserve ProviderAccount-aware model context while porting the newer Workbench strict task-read, repo ACL, Manifest binding and unified policy behavior.
- **Acceptance implication:** this is a confirmed current-main gap and a concrete cross-branch incompatibility, not a completed remediation. The next code slice must add/verify real KV failure injection through Worker.fetch for every authorization-critical caller, prove that read failure returns an explicit unavailable/deny result before GitHub or other side effects, and separately test the post-mutation evidence-snapshot path. Provider identity, revocation and model-success writeback tests remain separate requirements.

This finding is attached to the existing Workbench item-3 and Provider G0 acceptance scopes; it creates no new acceptance denominator and does not authorize merging #399 or #721.


### 16.5 Frontend/backend version drift confirmed at the Provider × Tool Policy boundary

- **Current main frontend:** `frontend/index.html` blob `9c122d8361397ecd62f264a3bd851c37e506e1c5` has no ProviderAccount/Provider-connection UI identifiers in the inspected source. The Provider #721 candidate frontend blob `595f706ae21a48cddf536c5f5e05d28754c0f5f2` contains `renderProviderAccountSettings()`, account creation/verification, and owner-bound service-binding calls; its `provider-account-settings-ui.test.cjs` defines PACC-UI-001..004. Thus the user-facing account-connection capability is not integrated into current main.
- **Current main Worker:** blob `98930ccf9d18c474d8570cf85fc7a44e64e7aa47` has no Provider-account route context or ProviderAccount model identifiers. Provider #721 Worker candidate blob `92383a81c4763b47e1b847c91622f8343cd5217c` contains `providerAccountRouteContext`; its candidate branch adds provider-account security and settings tests. This is a candidate implementation, not a main capability or completed acceptance.
- **Tool schema drift:** current-main `fsToolPolicyCheck(tool, args)` verifies registered object identity, object-shaped arguments and declared top-level keys, but does not implement the typed executable schema gate present in #399's Worker. The #399 branch adds shared policy evaluation and TOOL-SCHEMA-001..005 tests for required fields, wrong types, conditional/resource selectors and fail-closed behavior when a registered tool lacks a schema. Current main therefore remains behind this candidate contract.
- **Provider ingress limitation:** the #721 settings UI tests explicitly describe the current connection as user-owned official API-key-first; Google account OAuth is limited to Gemini Code Assist CLI, while Vertex AI user ADC is not integrated and remains in Local Runtime. Therefore the #721 candidate does not prove a generic official-account OAuth path for every Provider. Preserve the dual-ingress architecture, but only expose each Provider's formally supported OAuth/CLI/API-key mode after its own authorization and terms verification.\n- **Policy contract difference:** #721 contains a shared `fsToolPolicyDecision()` path and task context fields, but its `fsToolPolicyCheck(tool, args)` remains the legacy declared-top-level-key parser. #399 upgrades this boundary to executable typed schema validation (`fsToolArgsValidate`) and shared resource/task policy; integration must preserve the typed-schema and resource-selection gates, not just copy the Provider routes.\n- **Integration rule:** do not replace the entire frontend or Worker with either candidate branch. Preserve existing mobile Workbench, chat, Feishu, project and delivery behavior; extract Provider account UI/API slices from #721 and typed tool/task policy slices from #399, then reconcile their shared API, identity, task, resource and audit contracts. The Provider branch must inherit the newer task-read and tool-policy guarantees before it is eligible for integration.
- **Acceptance boundary:** these findings establish concrete current-main integration gaps. They do not prove #721's Provider account lifecycle is fully accepted, do not close Workbench item 3, and do not establish end-to-end OAuth for every provider. Provider-specific official OAuth/CLI/API-key support must be evaluated against the provider capability/terms matrix, not inferred from a generic account form.
