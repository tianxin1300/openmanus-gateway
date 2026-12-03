# 聚合体核心能力架构（权威蓝图）

- 版本：2026-12-03
- 状态：目标架构与推进路线；不是实现/测试/验收声明
- 产品主线：AI Team Orchestrator 优先
- 从属文档：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)、[TOOL-HUB-ROADMAP.md](./TOOL-HUB-ROADMAP.md)

## 1. 产品定义

**聚合体 AI Team：让用户拥有的多个 AI，第一次像一个团队一样工作。**

聚合体不是模型列表、聊天窗口集合或单一 Agent，而是把用户合法连接的模型、Agent、Runtime 与工具组织成可规划、可分工、可交接、可互审、可恢复、可验收、可交付的团队工作系统。

## 2. 八大核心能力模块

### 1) AI Team Orchestrator｜AI 团队指挥中心
理解用户目标和验收标准；拆解任务、分配角色、管理依赖与并行；选择合适模型/Agent/Runtime；组织上下文共享、结构化交接、互审、冲突协调、取消、恢复和最终交付。必须具备停止条件、预算与权限边界，不能无限循环或无界重试。

### 2) AgentOS｜智能体认知内核
提供单个 Agent 的理解、推理、规划、短期/长期/项目记忆、上下文管理、反思、自我纠正与经验沉淀。AgentOS 是 Agent 的认知能力，不等同于团队编排器；团队级任务状态和角色协作由 Orchestrator 负责。

### 3) Tool Hub｜开源工具中心
提供工具发现、分类、搜索、来源/许可证/版本/依赖/兼容性/权限说明，以及下载、安装、连接、授权、启停、升级、撤权和卸载生命周期。下载不等于信任，安装不等于授权，连接成功不等于允许调用。详见 TOOL-HUB-ROADMAP.md。

### 4) Workbench｜智能工程工作台
承载真实项目执行：仓库理解、自然语言改码、文件编辑、Git/分支/PR、构建、测试、日志诊断、修复、独立预览、多设备 E2E、合并验证和线上健康检查。既有 Workbench 14 项与硬约束审计保持独立分母和历史证据，不因新架构重新计数。

### 5) Model & Runtime Gateway｜模型与执行环境网关
统一接入经用户授权的模型、供应商 OAuth/API Key、官方支持的 CLI 认证和本地/远程 Agent Runtime；提供能力描述、路由、超时、限流、故障切换、成本/延迟观测和执行适配。复用现有 Gateway/Router/model list，不维护第二套模型清单。

### 6) Workflow Engine｜自动化工作流引擎
支持定时、事件、Webhook、任务队列、多步骤编排、暂停/恢复/取消、检查点、断点续跑、有限重试、失败补偿和可追踪日志。调度执行必须受权限、预算、幂等键和停止条件约束。

### 7) Trust & Governance｜安全治理中心
贯穿所有模块：身份、用户/项目/Agent/工具权限、最小权限、默认拒绝、密钥安全注入、隔离执行、人工审批、审计、成本配额、速率限制、防死循环/重复副作用、熔断、撤权和恢复。高影响外部操作必须有审批门槛。

### 8) Knowledge & Observability｜知识与运行观测中心
管理项目知识、团队记忆与个人记忆边界、来源追踪、任务历史、Agent 轨迹、模型/工具调用、成本/延迟、成功率、失败原因、质量验证、交付物与版本关联。记忆必须可纠正、可追踪、按权限隔离，不能把未经授权的数据跨项目共享。

## 3. 底层基础设施能力

- Agent / Tool Manifest：声明身份、版本、输入输出、依赖、能力、权限与运行要求。
- Capability Registry：以可验证能力描述供 Orchestrator 选择；不靠名称猜能力。
- Agent / Runtime Registry：登记用户已连接且可用的执行端点及其授权状态。
- Scheduler：有限并发、队列、优先级、超时、取消与公平调度。
- Interoperability：工具互操作优先 MCP；Agent-to-Agent 协作优先评估 A2A；只有真实缺口才定义聚合体扩展或 ACP，不为协议而造协议。
- Event Bus：传递任务状态、交接、审批、工具结果和审计事件。
- Runtime Isolation：隔离文件、网络、命令、资源和凭据访问。
- Storage：任务状态、配置、审计、记忆与交付物分层存储，明确保留期限和数据边界。
- API Gateway：统一认证、授权、限流、租户隔离与请求审计。

这些底座按真实业务需求逐步沉淀，不在 P0 阶段一次性建设通用平台。

## 4. 模块协作关系

用户目标与验收标准 → Team Orchestrator 规划与分工 → AgentOS 提供认知能力 → Model/Runtime Gateway 提供执行端 → Tool Hub 提供受控工具 → Workflow Engine 管理任务生命周期 → Workbench 承载代码/项目类真实工作 → 独立验证与交付。

Trust & Governance 与 Knowledge & Observability 横切所有环节。任何模块都不得绕过权限策略、审计、停止条件和独立验收。

## 5. 推进顺序与里程碑

| 优先级 | 阶段 | 目标 | 验收重点 |
|---|---|---|---|
| P0 | 既有底座收尾 | AgentOS、Gateway/Router、Worker Runtime、Workbench 14 项和既有承诺 | 历史验收、SHA、Actions、Preview、真实运行逐项核实 |
| P1 | AI Team Orchestrator | P1-A 双模型只读协作 + P1-B 用户授权下的真实任务交付 | 两道门槛均有当前 HEAD 测试与真实运行证据；只通过 P1-A 不算 P1 完成 |
| P2 | Model & Runtime Gateway | 合法连接、能力发现、统一调用、路由与故障处理 | 官方授权矩阵、真实调用、限流/超时/撤权测试 |
| P3 | Tool Hub | 目录、工具生命周期和受控调用 | H0 现状盘点后逐步实现 H1-H3 |
| P4 | Workflow Engine | 可恢复、可取消、可审计的任务自动化 | 检查点、幂等、失败恢复、停止条件 |
| P5 | Trust & Governance | 全链路安全与审批治理 | 越权负向测试、凭据安全、审批、审计与撤权 |
| P6 | Knowledge & Observability | 团队记忆、轨迹、质量、成本和交付追踪 | 来源/权限隔离、纠错、成本与质量证据 |
| P7 | 开放基础设施与生态 | Manifest、Capability、Registry、联邦与生态 | 由真实互操作需求驱动，不预先承诺规模 |

安全治理不是等到 P5 才开始；默认拒绝、最小权限、密钥保护、审计、停止条件和反重复执行从 P0 起就是每项功能的强制门槛。Tool Hub 的 H0 是当前可立即执行的只读盘点任务，不代表 P3 已实现。连接能力盘点是 P1 的必要前置/并行工作，为 P1 协作闭环和 P2 Gateway 提供接入事实，不另设全局优先级。

## 5.1 编号命名空间与全局优先级约束

全局建设优先级只有本文件第 5 节的 P0–P7。专项文档中的局部阶段、成熟度和验收 ID 不得冒充或覆盖全局优先级：
- Agent Infrastructure 的 P7.a–P7.e 是 P7 内部子阶段。
- Tool Hub 的 H0–H3 是专项成熟度/实施阶段；H0 盘点可提前进行，不代表 P3 产品化已完成。
- Audit Core 的 AUDIT-A0–A2 与 UEAP 的 UEAP-U0–U3 是各自专项实施层级。
- Workbench 的 14 项、十项硬约束及 P2-*/P1-* 测试 ID 是既有专项验收命名空间；编号保留，不映射为全局 P1/P2。
- ACCEPTANCE.md 中历史测试 ID、PR 编号和 Run ID 均为历史标识，不因全局路线调整而重编号或改变既有验收分母。

所有专项文档必须在首次出现局部编号时说明其命名空间，并链接回本文件；不得另设一套全局 P0–P7。

## 6. 连接合规边界

网页订阅、官方 API、供应商 OAuth、CLI 订阅认证和本地 Runtime 是不同授权路径。不得把 ChatGPT Plus、Claude Pro、Gemini 等网页订阅等同于第三方 API 权限。逐家核实供应商官方支持、授权范围、费用、服务条款和撤销机制。禁止把浏览器 Cookie、网页会话令牌或密码作为通用接入方式，禁止绕过登录、订阅或访问控制。

## 7. 状态与验收纪律

每个模块分别记录：规划、已有实现、部分实现、缺失、代码实现、单测、集成测试、真实运行、合并、生产部署。不得把规划写成实现，不得把构建通过写成端到端通过，不得把 skipped 写成 passed。

执行顺序固定为：历史验收记录 → main 已有实现 → 相关 PR/分支差异 → 真实缺口 → 最小实现 → 测试 → 独立预览/真实运行 → 合并 → main 验证 → 更新权威文档。通过的工作及时合并，不堆积重复 PR；生产部署需明确授权。

## 8. 当前状态与下一步

截至 2026-12-03，本文件是目标架构，不表示八大模块全部存在。当前执行顺序以用户确认的 P0–P7 为唯一全局路线：先核销 P0 既有承诺，同时推进 P1 的连接能力只读盘点与 AI Team 协作设计；Tool Hub H0 只读盘点可并行开展，为 P3 做准备。第一份盘点产物应逐模块列出 main/PR/分支中的现有代码、测试和真实运行证据，标注已有/部分具备/缺失/不可安全复用，禁止先开发再查重。


## 9. H0 仓库现状初盘（main 代码检索，2026-12-03）

> 这是基于 main 代码与测试文件的初步证据盘点，不等于完整代码审计或真实运行验收；后续仍需逐个入口核对实现、权限边界、分支差异和实际运行。

**成熟度状态（统一口径）：**

| 状态 | 定义 | 允许的证据 |
|---|---|---|
| `PLANNED` | 只有规划/设计，未证明存在可运行实现 | 架构/产品文档 |
| `PARTIAL` | 已有部分代码或局部入口，但目标能力未闭环 | 代码位置 + 局部测试/历史记录 |
| `IMPLEMENTED` | 目标范围代码已实现，但尚未完成独立验证或真实场景验收 | 代码审查与实现提交 |
| `VERIFIED` | 对明确范围、精确 SHA、规定测试和必要运行场景均有证据 | 测试/Actions/Preview/运行证据 |
| `ARCHITECTURE_ACCEPTED` | 模块目标、接口、治理、跨模块集成、失败恢复、观测与交付均通过架构验收 | 完整追踪矩阵 + 独立验收签署 |
| `BLOCKED_EXTERNAL_DEPENDENCY` | 仅对应 L2/L3 验收受外部条件阻塞；不阻断独立任务 | 错误/配额/凭据证据 + 可继续工作清单 |

`ARCHITECTURE_ACCEPTED` 不可由 PR 合并、单次 CI 绿灯或负责人主观判断直接赋予。允许同一模块不同子能力处于不同状态；模块总状态按最关键的未完成目标披露，不以平均值掩盖缺口。

### H0 代码与证据差距初判（main SHA: `2d567169d886009aaacc7e5a644d92264b0ecb0d`）

> 以下继承 main 代码与测试检索、历史验收记录及本轮只读盘点；不是逐文件完整审计或真实运行验收。未经当前 SHA 复核的内容保持“初判/待审计”，不得升级为代码事实或通过状态。

| 模块 | 规划目标 | main 已知基础（非完整清单） | 初判 | 主要差距 / 待核销项 | 首要验收方向 |
|---|---|---|---|---|---|
| AI Team Orchestrator | 目标理解、计划拆分、角色分配、依赖/并行、结构化交接、互审、冲突协调、取消/恢复、停止条件与交付 | 有单 Agent `runWorkChat()` 工具循环、`codeLLM()` provider/model fallback、`fsLLMMsgs()` 多供应商尝试 | `PARTIAL`（团队编排主体尚未证实） | H0 初查未发现 Team Orchestrator、团队任务状态或结构化 Agent handoff。不得把单 Agent 工具循环/多模型轮换计作多 Agent 团队 | P1-A 双模型只读 Planner → Executor → Reviewer → Orchestrator；不同 model ID、明确 handoff、Reviewer 可拒绝、有限停止；再完成 P1-B 受控真实交付 |
| AgentOS | 统一身份、上下文、记忆、规划、工具策略、反思恢复与跨入口一致行为 | `agentContextBuild()`、`lmLoad()`、`codeMemoryLoad()`；Web/Feishu 共用部分执行链；Code Mode、OpenAI API、Scheduled Tasks 等有不同程度接入；PR #377/#389 等已合并 | `PARTIAL` | 入口覆盖不等价；记忆读取失败保护、跨入口任务状态/预算/trace/recovery、真实模型纠错保持、Issue/Cron 生命周期仍需核验 | 逐入口映射 Request Envelope、Context、Memory、Tool Policy、Task/Correlation ID、恢复与真实模型验收 |
| Tool Hub | 工具发现/目录、来源/许可证/版本/制品校验、下载/安装/连接/授权/启停/升级/撤权/卸载 | `AGENT_TOOL_CAPABILITIES`、Dify/Agent Tool API、`openmanus_tools.yaml` OpenAPI 描述、工具策略门禁已存在 | `PARTIAL`（工具调用基础存在；Tool Hub 产品生命周期未证实） | 统一目录、跨 Runtime 连接生命周期、安装/升级/卸载、来源信任、许可证/制品验证、用户授权 UI、统一 Capability Registry 未确认 | H0 对 MCP Server、Connector Registry、安装/连接代码逐项定位；安装操作受 GLOBAL_INSTALLATION_FREEZE 限制 |
| Workbench | 仓库理解、任务 Manifest、编辑/Git/PR、构建测试、日志诊断、修复、独立预览、多设备 E2E、合并验证和健康检查 | 项目白名单、task_id、Manifest、审核、checkpoint、Preview/验证链及大量 Node/Playwright/E2E 测试；历史 14 项和十项硬约束独立维护 | `PARTIAL`（已有较强基础，不等于全部核销） | 14 项与十项硬约束必须逐项看当前 main 证据；手动任务目标/allowed_paths 的前端显式确认、任务级 scope、UEAP 接入和各项精确 SHA 证据需分别核销 | 只按原验收分母逐项查证；优先审 #355/#399/#403/#319 的独有增量，不重做 main 已有能力 |
| Model & Runtime Gateway | 合法模型/CLI/OAuth/API 接入、统一能力描述、路由、超时/限流/故障切换、成本延迟观测、Runtime 适配 | `codeLLM()`、`fsLLMMsgs()`、provider/fallback 测试和现有 Gateway/Router | `PARTIAL` | 官方 OAuth/API/CLI 授权矩阵、本地/远程 Runtime Registry、能力发现、统一预算/trace/撤权及真实多 Runtime 调用仍待审计 | 复用现有模型列表与密钥；建立授权矩阵；先 L0/L1 契约测试，再按里程碑做 L2 真实连接 |
| Workflow Engine | 定时/事件/Webhook、队列、多步状态机、暂停/恢复/取消、checkpoint、幂等、有限重试、补偿与追踪 | Cron Issue Agent、GitHub Actions 调度、Workbench task lifecycle/Manifest/checkpoint 有局部实现 | `PARTIAL` | 特定 Cron/Workbench 工作流不等于通用引擎；跨 Agent Scheduler、统一取消/恢复、幂等键、失败补偿和事件投递边界未闭环 | 统一任务生命周期与 UEAP；以本地确定性测试核验状态/锁/幂等/恢复，不依赖真实 Cloudflare 额度 |
| Trust & Governance | 身份/租户/项目权限、默认拒绝、密钥安全、隔离执行、审批、审计、成本/速率限制、反死循环、撤权/恢复 | owner guard、工具参数/身份/Capability 门禁、路径/项目隔离、生产/删除/合并确认、secret-canary、审计治理规范 | `PARTIAL` | 全局授权上下文、精确审批绑定、Runtime 隔离、任务级 repo/ref/path/network scope、跨 Agent 撤权、统一 Audit Core/查询/完整性仍需逐项核销 | UEAP/Audit Core 与服务端 fail-closed；越权/绕过/重复副作用负向测试；不能只以文档定义认定运行时已接入 |
| Knowledge & Observability | 项目/团队记忆、来源追踪、任务历史、Agent 轨迹、模型/工具调用、成本延迟、质量验证、交付物与版本关联 | 用户记忆、项目记忆、偏好、task record、运行日志、Verification Result/Delivery Evidence 与文档记录已有分散基础 | `PARTIAL` | 跨入口事件链/关联 ID 覆盖、统一 Evidence Ledger、成本/延迟归因、质量评分、权限隔离查询、记忆纠错/保留策略尚未闭环 | 以 UEAP 事件字段和证据引用做覆盖率审计；逐入口标记 `LEGACY_UNBRIDGED`，不得虚报统一 |

**初判约束：** 上表是 main 已有 H0 盘点的结构化继承与扩展，不是新一轮逐文件完整审计的最终结论。当前八大模块均不得标为 `ARCHITECTURE_ACCEPTED`。后续只在取得新的代码与测试证据后调整状态。共享 Agent/Capability Registry 属于底层基础设施，不作为第九个业务模块单独计数。

### H0 下一步检查清单

1. 读取 `worker.js` 的模型路由、Agent 工具注册、工具执行、授权检查、记忆、任务状态与 API 路由完整实现；只读审计，不因盘点而改动 Worker。
2. 扫描所有 `tests/*agent*`、`tests/*tool*`、`tests/*memory*`、`tests/*workflow*` 和相关 Playwright 用例，映射到上述能力矩阵，记录真实测试覆盖与未覆盖项。
3. 对比 main 与全部相关开放 PR/分支，区分已经合并、重复实现、独有未合并和冻结内容；不重复搬运已在 main 的能力。
4. 逐个验证现有连接器/MCP/CLI/Runtime 的授权方式、权限范围、凭据生命周期和实际调用；网页订阅不等于 API 权限。
5. 形成带文件路径、函数名、测试名、SHA、Actions/真实运行证据的 H0 完整盘点，再提出最小实现任务。

**本轮初盘不触碰 Worker、Secrets、Workflow、KV/DO 或生产资源；不合并 PR #396。**


## 10. H0 初盘补充：已合并能力与工具策略（2026-12-03）

- **PR #377 已合并**（merge SHA `90e5113ef83fc1264dfae59f3e9ce7f21c60431a`）：共享认知上下文 `agentContextBuild()` 已进入 main，覆盖网页主聊天、Code Mode/Code Assist 的共享上下文切片；测试覆盖上下文预算、脱敏、身份/仓库隔离。它不代表 Dify、Feishu、Issue/Cron 等所有入口已统一，也不代表全入口真实模型验收通过。
- **PR #385 已合并**（merge SHA `48baf5f27e503c0c17d0d221f81226b7070b38c3`）：main 已有 `fsToolPolicyCheck()` 与 `AGENT_TOOL_CAPABILITIES`，对登记工具、参数契约、Bearer 身份和 Dify adapter 信任边界执行服务端门禁。最新 PR head `a3076e351049111d1a5bb44c6fc253dfab7c4fae` 的 `test-project` Run `46999065895` 全部 required steps 成功，包括 Node、Build、Pages Preview、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、GitHub lifecycle、Workbench merge transaction 和 secret-canary。此前 code head `5cd0a98475256ce9eac620f7fb415af3f8c57ac5` 的 Run `46996760865` 记录 818/818 Node tests。
- **Tool Hub 状态校正**：main 已有 Dify/Agent 工具 API、`AGENT_TOOL_CAPABILITIES` 与 `openmanus_tools.yaml` OpenAPI 工具描述；这些属于可调用工具面与能力门禁，不等于通用 Tool Hub。当前仍未确认用户可浏览的统一工具目录、跨 Runtime 安装器、版本/许可证/制品校验、连接生命周期管理和统一撤权 UI。
- **Trust & Governance 状态校正**：已具备一部分工具参数/身份/能力门禁；仍需核实完整嵌套 schema、任务级 repo/ref/path/network scope、运行时隔离、一次性破坏性动作授权、统一审计查询和跨 Agent 撤权。
- **下一步**：继续 H0 对所有开放 PR/分支做去重和状态核验，再进入 P1 最小双 Agent/Runtime 协作闭环。PR #371 已由 #377 替代，不独立搬运；不要重复合并已进入 main 的 #377/#385 能力。


## 11. H0 相关 PR/分支去重快照（2026-12-03）

以下状态来自当前 GitHub PR 元数据与 main 源码/验收记录；只用于路线去重，不代表所有历史 PR 的每个提交都已逐行审计。

| PR | 当前状态 | 对核心能力路线的处理 |
|---|---|---|
| #377 | 已合并 | 共享认知上下文已在 main；不重复搬运 |
| #371 | 已关闭，明确由 #377 替代 | 不单独合并 |
| #385 | 已合并 | 工具参数/身份/Capability 门禁已在 main；继续做其未完成安全缺口，不重做基础门禁 |
| #389 / #387 | 已合并 | Feishu 身份绑定与 sender 记忆隔离已在 main；作为 AgentOS 现有能力 |
| #298 / #314 / #376 | 已合并 | 模型超时轮换测试、Issue Agent 大文件上下文、结构化 Workbench 契约已在 main；不重复实现 |
| #208 / #32 | 已合并 | Workbench 既有工程链已进入 main；不再重复整包合并 |
| #175 / #210 / #352 | 已关闭、未合并的历史 Draft | 仅作差异素材；不得因旧 PR 状态重开重复功能。先对照 main 的任务 Manifest、task_id、对话诊断测试与历史验收再决定是否有独有缺口 |
| #73 | 已关闭、未合并的历史 Draft | 动态项目注册表先以 main 的 CODE_REPOS/项目白名单/Workbench Registry 现状为准，禁止直接搬旧分支 |
| #132 | 已关闭、未合并 | 旧 SearXNG/web_search 分支不直接复活；搜索供应商选择按当前多源连接器现状重新核对，不回退到单一 SearXNG 路线 |

**H0 当前结论：** AgentOS 共享上下文、Feishu 身份/记忆隔离、模型 provider 超时轮换、Agent 工具策略、Workbench 任务/结构化输出与 Cron Issue Agent 已有大量 main 实现。下一阶段不是再搭一套 AgentOS/Workbench，而是完成这些既有能力的缺口核销，再做 AI Team 的最小双 Agent/Runtime 真实协作闭环。所有旧 Draft 均需按“main 是否已有、是否独有、是否安全、是否有当前测试证据”审计，不按 PR 数量搬运。


## 12. H0 当前开放 PR backlog 与去重判断（2026-12-03）

| PR | 主题 | 当前 main / 分支证据 | 处理决定 |
|---|---|---|---|
| #355 | 手动 Workbench 任务目标/路径采集与不可变 Manifest | main 已通过 #367 合并不可变 Manifest 生命周期；当前 main API 接收 `task_objective` + `allowed_paths`，而 #355 分支 Worker/UI 使用 `task_manifest` 对象，接口契约不一致 | 不合并旧分支；只保留 UI 显式采集目标/路径的需求，按 main 现有 API 契约重做最小补丁并补测试 |
| #319 / #333 | Workbench/Agent E2E secret isolation | #333 已合并；main 已存在 `scripts/secret-canary-scan.mjs`、`tests/secret-canary-scan.test.cjs`、`tests/workbench-secret-isolation.test.cjs`。#319 仍 Draft，77 ahead / 54 behind，历史最新验收存在 Cloudflare 429 与旧 head 检查 | 视为部分实现已进入 main；不整包合并 #319。逐项对照最新分支，只有 main 缺失且当前 head 重新验收通过的安全修复才提取。硬约束 #7 未核销前不得标完成 |
| #361 | Owner-only production deploy gate | 新增 `authorize-production-deploy.yml`；main 尚无该文件；PR 仅 2 ahead / 36 behind，Validation pending | 属 Trust & Governance 高价值候选；先 rebase/移植到当前 main，检查 owner 身份、精确 SHA、成功 test-project 绑定和无自动部署，再做只读/模拟验证；不得触发生产部署 |
| #363 | AgentOS 生产 Pages/Worker 只读健康检查 | Draft；新增只读 workflow；6 ahead / 7 behind | 保留为诊断素材，核实权限与只读性后单独验收，不作为 AI Team 功能实现 |
| #328 / #324 / #296 | Relay/安全诊断/14 项交接文档 | 均为文档 PR，分别落后 main 52/52/54 commits；内容与本 PR 新版权威文档有重叠 | 不整包合并旧文档快照；只提取仍有效且未记录的证据，避免旧状态覆盖新事实 |

**Workbench 手动入口的真实缺口**：main 服务端已要求任务目标与 allowed_paths，并把 Manifest 持久化；当前前端从聊天目标和选中文件自动提供值，没有显式让用户确认/编辑允许路径。#355 提供的提示框需求可复用，但它的旧 Worker API 契约不能原样合并。该缺口应在 P0 的 Workbench 14 项/硬约束账本中核对，不得误报整个 Manifest 功能缺失。

**H0 当前优先次序**：先处理 #396 文档分支与 main 的同步/验收；随后按 P0 核销 Workbench 手动入口的真实缺口和 #319 硬约束 #7；再审查 #361 owner-only 部署授权门禁。不得因为 PR 处于 open 状态就默认合并。


## 13. PR #396 最新验证与阻塞记录（2026-12-03）

- 本轮 `test-project` Run `47102016828` 实际验证 SHA `2167144d57182d7ad409705fdeb399f936411622`，不是当前分支最新 head。Node tests、Build、Pages Preview 部署和 Chromium readiness 成功；iPhone 14 Chromium E2E 为 31 passed / 2 failed，后续 WebKit、GitHub lifecycle、Workbench merge transaction 因失败而 skipped。
- 两项失败都在 Workbench Profile Settings UI：登录弹窗 `#auth-mask` 拦截“清空当前偏好”“保存项目说明/清空项目说明”等点击，导致 60 秒超时。失败不是文档内容或构建错误。PR #385 后续已合并其 UI fixture authenticated settings mocks，但该修复不在上述旧 SHA 的测试基线上。
- 当前 PR #396 head 已继续更新到最新文档 SHA；后续只增加/合并文档，没有应用代码变更。该最新 head 尚无对应完整 test-project 结果。PR #396 相对 main 仍落后 2 commits，GitHub 当前 `mergeable=false`；不得合并或把旧 SHA 的结果冒充最新 head 验收。
- 下一步需先让 PR #396 与最新 main 完整同步，再对当前精确 head 运行一次完整 test-project；复核失败日志，只有 Node/Build/Pages/四设备/生命周期/Workbench merge/secret-canary 全部 required checks 成功才合并。


## 14. P1 完整核销：P1-A 只读协作 + P1-B 受控真实交付

H0 main 源码初查没有发现 Team Orchestrator、团队任务状态或结构化 Agent handoff。当前 `runWorkChat()` 是单 Agent 工具循环，`codeLLM()` 是 provider/model fallback，`fsLLMMsgs()` 是多供应商并发尝试并返回首个有效回复。它们可以复用，但不可被误记为团队编排。

**P1 必须分两道门槛，P1-A 与 P1-B 全部通过才能核销全局 P1。只通过 P1-A 只能记为“协作规划能力通过”，不得宣布 AI Team P1 完成。**

### P1-A：双模型只读协作闭环（第一道门槛）

采用 Planner → Executor → Reviewer → Orchestrator 汇总：
- Planner 结构化输出任务目标、依赖、步骤与验收标准。
- Executor 接收 Planner 的显式 handoff，只生成执行方案/补丁建议，不调用写工具。
- Reviewer 使用不同 model ID，独立按用户验收标准核验 Executor 输出，必须能拒绝并说明缺口。
- Orchestrator 记录每一步角色、模型/provider、输入摘要、输出、状态、耗时、失败原因与停止原因。

实施约束：复用 `codeLLM()` 已有 provider/model 列表、密钥和 60 秒单模型超时，不复制模型目录；允许受控排除已使用 model ID。可用模型少于两个不同 model ID 时明确失败，不伪造多模型协作。总调用/重试有限，超时/限流/空回复后有界停止。P1-A 不写 KV/DO、不调用工具、不修改仓库、不部署；只读复用 `agentContextBuild()`，按用户/项目权限裁剪上下文。

P1-A 验收：schema fail-closed、模型多样性、交接完整性、Reviewer 独立拒绝能力、超时/限流停止、上下文隔离，以及隔离 Preview 的双模型真实请求；同时证明工具副作用数=0、KV/DO 写入数=0、生产资源访问数=0。

### P1-B：用户授权下的真实任务交付（最终门槛）

P1-A 通过后，复用 P0 已验收的 Workbench 能力，在用户明确授权、项目 Manifest/allowed_paths、服务端权限和审批门禁范围内，完成至少一个真实任务：
- Orchestrator 将用户目标和验收标准分派给执行 Agent，产生可审查的真实变更，而非仅生成建议。
- 执行前验证身份、项目范围、允许路径、工具权限和审批绑定；任何缺失或不匹配均 fail-closed。
- 任务必须经过独立 Reviewer/Tester 按原验收标准验证，保留 Diff、测试结果、Preview/运行证据（适用时）、任务事件和交付记录。
- 任何合并、部署或生产动作仍需遵守既有人工审批与独立授权门槛；P1-B 不自动授予合并或生产部署权限。

P1-B 复用 Workbench 既有 14 项验收结果，不重新计算、不复制、不降低其验收分母。UEAP-U1 的 Workbench 端到端试点为 P1-B 执行与证据链提供契约基线；UEAP-U2 将同一契约接入 Team Orchestrator。UEAP 编号是独立专项命名空间，不改变 P1-A/P1-B 的全局顺序。

**P1 最终通过条件：** P1-A 与 P1-B 均有当前 HEAD 对应的测试和真实运行证据；P1-A 的只读副作用计数为零；P1-B 的授权、范围、独立验证与交付证据齐全。任何一项缺失、仅模拟、仅静态展示或依赖未验证，都不得标记 P1 完成。


---

## 2026-12-03 — Audit & Governance 统一审计架构

聚合体正式采用 **AGENTOS-AUDIT-GOVERNANCE** 作为横跨八大核心模块的统一审计与治理架构，详细规范见 [AGENTOS-AUDIT-GOVERNANCE.md](./AGENTOS-AUDIT-GOVERNANCE.md)。

审计不是单纯日志收集，必须能回答：谁（用户/Agent/系统/工具）在什么身份与授权下，对哪个项目/资源做了什么，调用了什么模型或工具，产生了什么结果，是否经过审批，以及能否关联到可复核证据。

架构分为三层：
1. **Audit Core**：统一事件 Schema、身份/授权上下文、Task/Correlation ID、审批引用、Evidence Ledger、脱敏、查询与完整性策略。
2. **十个审计模块**：身份与授权、任务与决策、模型调用、工具与外部连接器、人工审批、代码与 Git、Runtime 与执行环境、记忆与知识、系统配置与治理、审计日志自身完整性。
3. **十二个专业质量审计领域**：目标计划、Agent 行为、模型/Runtime、工具权限、代码变更、测试质量、安全隐私、工作流、记忆知识、成本资源、部署健康、交付结果。它们是横向规则集，不是新增十二套系统或进度分母。

实施顺序为 P0 统一事件/身份/任务/工具/审批/脱敏与高影响操作门禁；P1 模型、Runtime、Git、外部连接器、查询和导出；P2 记忆来源、配置治理、异常检测、完整性、备份与保留策略。安全要求从 P0 起生效，不等到 Trust & Governance 的后续产品化阶段。

现有 Workbench 十项硬约束、Workbench 14 项、AgentOS UCK 和核心架构模块保持各自独立分母与历史证据。审计架构只提供统一证据和治理能力，不自动核销既有项目。已有身份、Manifest、Capability、任务历史、Secret Canary 和 Actions 证据优先复用；未证明缺失前不得重复建设。

## 跨模块统一 Agent 执行协议

**UEAP（Unified Agent Execution & Audit Protocol）是八大核心模块共用的跨模块执行契约。** 它让不同入口、不同分支和不同 Agent 按同一任务身份、生命周期、交接、授权与证据节奏工作；不是第九个业务模块，也不是单独的调度器或审计数据库。

| 模块 | UEAP 接入职责 |
|---|---|
| AI Team Orchestrator | 真正控制规划拆分、Agent 分配、依赖/并发、交接、预算、审批等待、取消/恢复和停止条件 |
| AgentOS | 将各入口请求规范化为 Task Envelope，提供认知上下文、记忆引用和计划/决策事件 |
| Tool Hub | 工具发现/连接/调用携带 task、actor、correlation 与 authorization context，返回调用证据 |
| Workbench | 代码 Agent 首个试点；关联 Manifest、分支、Diff、checkpoint、测试、Preview、PR、merge/deploy |
| Model & Runtime Gateway | 模型路由、Runtime 执行和降级继承同一任务身份、预算、deadline 与审计上下文 |
| Workflow Engine | 执行状态机、调度、幂等、重试、取消、恢复和事件投递；不重复维护第二套任务状态 |
| Trust & Governance | 服务端授权、风险分级、精确审批绑定、拒绝策略、先审计后执行与 fail-closed |
| Knowledge & Observability | 关联记忆/知识引用、证据查询、质量/成本指标、覆盖率和审计完整性 |

**三层边界：** Audit Event Core 记录不可抵赖的执行事实；UEAP 定义 Agent 共同执行契约；Team Orchestrator 决定谁在何时执行什么。任何一层都不能冒充另外两层。仅增加审计日志不会自动让分支 Agent 统一节奏；只有入口适配、服务端状态机与 Orchestrator 控制接入后，才可逐步认定统一执行。

统一关联字段至少包括 project_id、task_id、parent_task_id、correlation_id、agent_run_id、稳定 Actor、authorization_context、审批引用和 evidence_refs。子任务继承 correlation_id；单次 request_id 不能替代端到端关联 ID。各模块保留专用 API，但不得另造不兼容的任务身份和状态机。

接入顺序：先复用现有任务记录、Manifest、checkpoint、Verification Result、Delivery Evidence 与权限门禁；完成 Workbench 代码 Agent 端到端试点，再扩展 AgentOS 其他入口、Model/Runtime、Tool Hub 和 Workflow Engine。未接入入口标记 LEGACY_UNBRIDGED 并披露覆盖率。UEAP 是跨模块架构与后续工程核销要求，不新增 Workbench 14 项、十项硬约束或 AgentOS UCK 的验收分母。


---

## 2026-12-04 全仓统一规则：外部依赖与基础设施阻塞隔离

本文件与全仓统一规范 [ENGINEERING-DEPENDENCY-ISOLATION.md](./ENGINEERING-DEPENDENCY-ISOLATION.md) 同步生效。**非必要外部服务和基础设施不得成为 P0–P7 架构建设的总开关**：整体闭环前，Cloudflare KV 真实配额、Durable Objects 真实命名空间/远程资源及非必要远程部署统一延期；开发优先使用本地 Runtime、可替换 Adapter、确定性 Mock/Fake 和本地持久化。模型供应商限流、第三方 API 凭据/配额、GitHub Actions 额度、网络/VPN、远程 Preview/设备环境等也按 L0 核心逻辑、L1 模拟集成、L2 真实服务集成、L3 最终远程/生产验收分级处理。外部条件受阻只标记对应验收为 BLOCKED_EXTERNAL_DEPENDENCY（可细分 BLOCKED_QUOTA 等），必须继续所有独立可推进任务，不得反复消耗额度重试。

**不得忽略核心语义：** 身份授权、审批、关键状态持久化、并发锁、幂等与恢复、Manifest/Checkpoint、验证与交付证据、统一审计、隐私和密钥保护仍须实现并测试。本地/Mock 通过与真实远程通过严格区分；LOCAL_PASS/MOCK_PASS 不等于 REMOTE_PASS，SKIPPED 不算通过。本规则不改变既有安全门禁、验收分母、冻结项或生产部署授权。


## 2026-12-04 — 全局架构差距账本与安装冻结

本文件同时是八大模块目标架构与全局差距/成熟度初判的唯一上位来源：第 9 节 H0 表格记录模块基础、主要缺口与首要核销方向；成熟度统一使用 PLANNED、PARTIAL、IMPLEMENTED、VERIFIED、ARCHITECTURE_ACCEPTED，外部依赖阻塞单独标记，不能算通过。逐项验收证据仍写入 ACCEPTANCE.md，活动任务 owner/PR 状态写入 AGENT-CONTINUITY-AND-HANDOFF.md。

自用户授权起，全仓库执行 GLOBAL_INSTALLATION_FREEZE：不运行依赖/浏览器/系统环境安装，不触发会隐式安装依赖的 Actions/CI/Preview，不新增依赖或 lockfile。只读代码/文档/PR/历史证据核对和 Markdown 文档治理继续进行。完整边界、例外和恢复条件以 PROJECT-MEMORY.md 中 GLOBAL_INSTALLATION_FREEZE 约束为准。此冻结不等于冻结文档盘点，也不授权修改 Worker、Secrets、冻结工作流或生产资源。


---

## 15. 2026-12-04 — 当前主线状态纠偏（覆盖历史快照，不改写历史）

本节用于校准第 10–13 节中的历史状态；历史记录保留为当时快照，不再作为当前 PR/分支状态依据。

- **main 基线：** `2d567169d886009aaacc7e5a644d92264b0ecb0d`。
- **核心架构文档：** PR #397 已合并，merge commit 为 `2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`。八大模块、AI Team 主线、UEAP 设计和 Tool Hub 路线已进入 main；这只代表设计/治理文档进入 main，不代表八大模块或 UEAP 运行时已完成。
- **旧 PR #396：** 其测试失败/落后状态只作为历史记录保留；不要再按第 13 节的“当前 PR #396 待同步”行动。该文档工作已由 #397 取代并合并。
- **当前文档治理任务：** PR #407（`docs/dependency-isolation-policy-20261204`）是独立文档分支，基于上述 main SHA，比较结果 102 commits ahead / 0 behind。其目标是全仓统一依赖隔离、Agent 指令、历史验收入口和跨对话交接；仍为 Draft，不等于已合并。
- **PR #407 验证边界：** Run `47149945175` 已取消。Job 中 Node tests、Build、Pages Preview、Chromium readiness、iPhone 14 Chromium/WebKit 和输出扫描步骤成功；iPhone 13 Pro WebKit 步骤取消，iPad 9、GitHub lifecycle、Workbench merge transaction 步骤跳过。故该 Run 不是完整验收通过，不能将跳过/取消步骤记为 PASS。该 Run 执行过依赖、浏览器及系统依赖安装步骤；GLOBAL_INSTALLATION_FREEZE 生效后不得再次触发此类验证。
- **P1 状态：** Planner → Executor → Reviewer → Orchestrator 目前是验收设计，不是已实现功能。P1-A 双模型只读协作和 P1-B 授权下真实交付均未因文档合并而核销。不得把 `codeLLM()` 的 provider fallback、`runWorkChat()` 单 Agent 工具循环或 UEAP 文档定义描述为多 Agent 团队闭环。
- **继续推进方式：** 在安装冻结期间只做只读源码/历史/PR/测试映射与 Markdown 治理；逐模块补充可追溯的文件路径、函数、测试名、SHA 和运行证据。安装依赖型验证统一标记 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`。不得改 main、Worker、Secrets、Workflow、Cloudflare 资源或生产环境；不得创建重复架构差距账本。




## 15. 2026-12-04 当前主线状态校正（覆盖旧快照，不删除历史）

本节是当前路线状态快照；第 11–13 节保留为 2026-12-03 的历史记录。若旧快照中的 PR 状态、优先次序或待办与本节冲突，以本节和 GitHub 当前证据为准。验收分母、历史失败和旧 Run 事实不因此删除或改写。

### 文档主线与架构认知

- PR #397 已合并，merge SHA：`2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`。AI Team 八大核心能力、Audit & Governance、UEAP 设计及认知同步—整改闭环规则已进入 main；不得重复创建同一份架构文档或重新搬运。
- PR #407 是当前跨对话协调与外部依赖隔离文档工作项，Draft，head：`2fbcdd82f626591de86ab91bce032a1d3fcd8861`，base/main：`2d567169d886009aaacc7e5a644d92264b0ecb0d`。仅 Markdown；当前不触发安装型 CI/Preview，不能把缺少当前 head 测试结果写成 PASS。
- `GLOBAL_INSTALLATION_FREEZE` 已生效：不得运行依赖、浏览器或系统安装，不得触发会隐式安装的 Actions/CI/Preview。只读代码、历史、PR、Actions 与 Markdown 治理继续；安装依赖型验收记为 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`。

### P0 既有 Workbench / Trust & Governance 缺口

- PR #399（Workbench task-scope / permission binding）仍为 Draft；head `f26822392bc19d2aeef6d7c0ca03a99cd3467629`，基于 `a6b5ac55901a7f0812c3640adb8904480c36da76`，相对当前 main 为 49 ahead / 2 behind。精确 head 的 `test-project` Run [47151601541](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47151601541) 为 success，Node/Build、Pages Preview、四设备 Playwright、GitHub lifecycle 与 Workbench merge transaction 步骤均成功。该 Run 不等于真实 Cloudflare Worker/DO 运行验收。
- PR #399 自身记录的隔离 Worker 运行 [47111538839](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47111538839) 在资源创建前被 Cloudflare error `10067`（Durable Objects namespace 上限）阻断，110-case 远程矩阵未执行；因此对应真实运行验收仍为外部阻塞，不得记为 PASS。Workbench 硬约束第 3 项仍开放，不能因 PR #385 或上述 test-project 成功而核销。
- PR #403（UEAP Workbench 单一垂直试点）仍为 Draft；head `bdfd0ceb42857be909f7046ccb2a4213c6b3ad1e`，同样基于 `a6b5ac55901a7f0812c3640adb8904480c36da76`，相对当前 main 为 27 ahead / 2 behind。精确 head 的 `test-project` Run [47151577794](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47151577794) 为 success，Node/Build、Pages Preview、四设备 Playwright、GitHub lifecycle 与 Workbench merge transaction 步骤均成功。它证明的是该 PR head 的测试链结果，不证明所有 AgentOS 入口或 Team Orchestrator 已统一接入 UEAP；真实 Cloudflare DO 运行及授权上下文/审批状态机仍须单独核销。
- #399 与 #403 均落后当前 main 2 commits，且仍为 Draft；其 Worker/Workflow 变更属于各自工作流，不由文档协调任务代为改写、rebase、合并或接管。先由各自 owner 在安装冻结允许的范围内完成差异审计和状态交接；冻结解除后再评估最小必要验证。

### P1 AI Team Orchestrator

- P1-A 与 P1-B 双门槛保持第 14 节定义，不因 #403 的 UEAP Workbench 单一试点而改变。
- 当前没有证据证明通用 Team Orchestrator 的真实双模型 Planner → Executor → Reviewer → Orchestrator 闭环已经实现或验收；多模型 provider fallback、单 Agent 工具循环和 UEAP 事件记录都不能单独算作团队协作。
- 在 P0 既有承诺和相关 owner PR 差异核对完成前，不重复建设 AgentOS、Workbench、工具策略或模型目录；连接能力盘点与 P1 设计可继续只读推进。真实模型集成按 L2 单独核销，不得将模型限流/凭据问题扩展为全局阻塞。

**本节证据纪律：** Run success、PR open/mergeable、设计文档合并、真实 Worker/DO 运行和生产部署是不同状态。以上 Actions Run 是已存在的历史记录，本次没有重新派发工作流；其中包含安装步骤，不构成在 GLOBAL_INSTALLATION_FREEZE 下继续运行安装型工作流的授权。


## 16. 2026-12-04 — P0 Workbench / UEAP main 实现映射

本节将 UEAP / P0 设计映射到 main 的真实 Worker 函数和测试入口。基线为 main `2d567169d886009aaacc7e5a644d92264b0ecb0d`；源码定位只证明代码存在，不代表运行时或全链路验收通过。

### main 已有、应直接复用的实现

| 能力 | main 代码入口 | 已有行为 | 当前边界 |
|---|---|---|---|
| 任务身份与工作流上下文 | `worker.js: codeTaskId()`, `codeNewTaskId()`, `codeWorkflowContext()` | 校验 task_id、repo allowlist、ref；将活动分支与 task_id 绑定，拒绝不匹配任务 | 没有证据证明跨入口统一创建/继承 `correlation_id`、`parent_task_id` 和 `agent_run_id` |
| 任务记录与事件历史 | `worker.js: codeTaskRecord()`, `codeTaskLoad()` | 以 user + repo + task_id 分区；保存 owner_user、repo、task_id、runs、events；读取时核对归属 | events 当前以 `type/at` 为主，未证实统一 `event_id`、稳定 Actor schema、authorization_context、审批引用和统一状态迁移校验 |
| 不可变 Manifest | `codeTaskManifestNormalize()`, `codeTaskManifestAllowsPath()`, `codeWorkbenchBranchCreateUnlocked()`, merge 路径 | 创建时锁定 objective/allowed_paths/expected_outputs/exit_checks；已有 Manifest 不允许替换；合并前校验新增/重命名路径 | 前端显式确认体验与所有 Agent 入口覆盖需单独核对；不得把单个 Workbench 入口扩大成全局策略 |
| Checkpoint / 回滚 | `codeTaskCheckpointSnapshot()`, `codeWorkbenchBranchCurrent()`, `codeRollback()` | 绑定 base_ref/base_sha/branch 与文件 blob SHA；检查点缺失或不匹配时拒绝继续；回滚有 rolling_back/rolled_back/rollback_failed 状态记录 | 所有失败类型是否统一进入状态机、取消/超时是否覆盖全入口仍未核销 |
| 验证与交付证据 | `codeVerificationResultNormalize()`, `codeDeliveryEvidenceNormalize()`, `codePersistRun()` | 保存版本化 Verification Result、Delivery Evidence、Actions run_id/head_sha/ref、phase_history，并关联回 task record | 证据完整性、当前 SHA 绑定、Preview HTTP 200 与所有交付路径的强制门禁仍需按既有验收逐项证明 |
| 并发与外部执行 | `codeRunnerLockCall()`, `codeRunnerId()`, `codeRunnerUpdate()` | 通过 CodeRunnerDO 按 repo + ref 共享互斥；记录 request_id、运行状态和日志索引 | 锁作用域和 DO 真实运行证据仍需单独核对；request_id 不是 UEAP correlation_id |
| 权限与高影响确认 | `codeOwnerGuard()`, `codeCommandConfirmation()`, `codeProductionConfirmation()`, `codeDeleteConfirmation()` | 生产部署、命令、删除/丢弃等入口有 owner 或显式确认检查 | 布尔确认字段不是带 task/action/resource/actor 绑定的一次性 approval_id；全链路授权上下文尚未证实 |

### main 测试证据入口

以下是当前 main 可定位到的测试文件，不代表在 GLOBAL_INSTALLATION_FREEZE 期间已重新执行：

- `tests/task-id-lineage.test.cjs`、`tests/task-id-workflow-context.test.cjs`：task_id、父子/工作流关联及上下文拒绝。
- `tests/task-manifest.test.cjs`：Manifest 创建、不可变性和路径范围。
- `tests/task-checkpoint-rollback.test.cjs`：检查点与回滚保护。
- `tests/workbench-behavior.test.cjs`、`tests/workbench-acceptance.test.cjs`、`tests/workbench-acceptance-phase1.test.cjs`：Workbench 行为和验收。
- `tests/workbench-secret-isolation.test.cjs`：秘密隔离相关测试；不能替代所有日志/Artifact/临时凭据路径的完整证明。

### 明确缺失或尚未证实的 UEAP P0 连接点

1. **统一身份信封：** 将 project/task/parent/correlation/agent_run ID、稳定 Actor、authorization_context、资源范围、预算/deadline/cancel token 和 evidence_refs 以版本化 schema 贯穿所有入口。当前 main 的 request_id/task_id 记录不能替代完整信封。
2. **服务端生命周期状态机：** 对允许迁移、终态、重试、取消、恢复、回滚和幂等作统一服务端校验；不能只依靠 `codeTaskPhase()` 对状态做显示归一。
3. **精确审批绑定：** 把 approval_id 绑定 actor、task、action、resource scope、policy version、expiry 与单次消费；现有 owner guard/布尔确认仅是部分门禁。
4. **统一审计事件：** 为创建、规划、授权、分配、交接、工具/模型调用、拒绝、失败、取消、审批、验证和交付写入带 event_id/correlation_id 的事件；审计写入失败时对高影响动作 fail-closed。
5. **覆盖率与反绕过：** 逐入口标记 LEGACY_UNBRIDGED/接入版本，证明 AgentOS、Workbench、Dify/Feishu、Cron/Issue、Model/Runtime 等路径不能绕过统一授权与生命周期。

### 执行顺序与状态

- 当前状态：`IMPLEMENTATION_MAPPED / REMEDIATION_IN_PROGRESS`（源码入口已映射，UEAP P0 统一契约和状态机未完成）；不能标为 VERIFIED。
- 唯一首个工程试点仍为 Workbench 代码 Agent，复用上述任务记录、Manifest、Checkpoint、Verification Result、Delivery Evidence 和现有权限门禁；不新建第二套任务数据库或审计日志。
- PR #403 是独立 UEAP Workbench 试点候选，Draft，head `bdfd0ceb42857be909f7046ccb2a4213c6b3ad1e`，test-project Run `47151577794` success；它不是 main 证据，也不是全局 UEAP 通过证明。其本地 Runtime workflow 可作为 L0/L1 设计素材，须由该 PR owner 在安装冻结允许的范围内自行维护。
- 安装依赖型验证受 `GLOBAL_INSTALLATION_FREEZE` 阻断；远程 Cloudflare KV/DO 资源验收按依赖隔离策略推迟。两类阻塞均不得阻止本地确定性逻辑、模拟 Runtime、契约与反绕过测试设计继续推进。

本节只更新架构差距账本和代码映射；不修改 Worker、测试、Workflow、Secrets、KV/DO 或生产资源，不改变 Workbench 14 项、十项硬约束和 AgentOS UCK 的验收分母。


## 17. 2026-12-04 — PR #407 文档分支最新状态校正

本节覆盖第 15 节中 PR #407 的旧 head/ahead 计数；旧数字作为历史快照保留。

- PR #407 当前文档分支为 `docs/dependency-isolation-policy-20261204`，本次校正前最新 head 为 `5e17bc8eddae565bad6e4c47a20ff3a29dd796af`，目标 main SHA `2d567169d886009aaacc7e5a644d92264b0ecb0d`，比较结果 118 ahead / 0 behind，21 files changed。
- PR #407 仍为 Draft；精确 head 的 Actions runs 为空。文档变更使用 `[skip ci]`，不构成测试 PASS，也不应触发安装型 CI。
- 已在本文件第 16 节补入 main Worker P0/UEAP 实现映射；在 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md`、`ACCEPTANCE.md` 和 `AGENT-CONTINUITY-AND-HANDOFF.md` 同步当前 PR #399/#403 证据、P0 缺口和跨对话交接。
- 文档分支仍只承载 Markdown 治理；不改 main、Worker、应用代码、Workflow、Secrets、KV/DO 或生产资源。不得因 mergeable=true 或 ahead/behind 计数而跳过冻结与验收门槛。
