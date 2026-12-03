# 聚合体全局架构差距矩阵与核销账本

- 版本：2026-12-04
- 状态：全局审计工作底稿（持续更新）；**不是八大模块已完成声明**
- 架构上位依据：[CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)
- 产品路线依据：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)、[AGENTOS-COGNITIVE-ARCHITECTURE.md](./AGENTOS-COGNITIVE-ARCHITECTURE.md)、[AGENTOS-AUDIT-GOVERNANCE.md](./AGENTOS-AUDIT-GOVERNANCE.md)
- 工程边界：[ENGINEERING-DEPENDENCY-ISOLATION.md](./ENGINEERING-DEPENDENCY-ISOLATION.md)
- 主支基线：`2d567169d886009aaacc7e5a644d92264b0ecb0d`（2026-12-03 14:23:38Z；本账本建立时 GitHub 最近提交检索结果）
- 本账本维护分支：`docs/dependency-isolation-policy-20261204`；本次文档更新不得改写 main。

> 本账本把总体规划与真实代码/测试/运行证据连接起来。初判来自主支既有 H0 盘点、架构文档、历史验收记录和本轮 GitHub 检索；凡尚未逐文件核验的内容均明确标记“待审计”。不得把文档初判升级为代码事实或验收通过。

## 1. 全局规则

1. **规划不是实现，存在代码不是完整能力，CI 通过不是架构验收，合并不是阶段完成。**
2. 先复用 main 已有实现和已合并 PR；只有证据证明存在真实缺口，才新建整改任务。
3. 每个差距必须有唯一 workstream owner；未认领事项标记 `UNCLAIMED`。同一缺口不得由多个对话分支重复实现。
4. 既有 Workbench 14 项、Workbench 十项硬约束、AgentOS UCK、UEAP 与八大模块保留各自独立验收分母；本矩阵只负责关联，不混并或重置历史分母。
5. 每项核销必须记录：目标要求、代码路径/函数、测试名称、覆盖边界、完整 SHA、Actions Run/Job、真实运行证据、剩余缺口和下一步。
6. 历史 PR/关闭 PR/冻结 PR 均可作为素材参与差异审计；PR 状态不等于功能价值。不得重开或合并冻结项，除非用户明确授权。
7. 不以静态文档、模拟响应、单元测试或旧 SHA 的成功代替真实集成验收。

## 2. 成熟度状态（统一口径）

| 状态 | 定义 | 允许的证据 |
|---|---|---|
| `PLANNED` | 只有规划/设计，未证明存在可运行实现 | 架构/产品文档 |
| `PARTIAL` | 已有部分代码或局部入口，但目标能力未闭环 | 代码位置 + 局部测试/历史记录 |
| `IMPLEMENTED` | 目标范围代码已实现，但尚未完成独立验证或真实场景验收 | 代码审查与实现提交 |
| `VERIFIED` | 对明确范围、精确 SHA、规定测试和必要运行场景均有证据 | 测试/Actions/Preview/运行证据 |
| `ARCHITECTURE_ACCEPTED` | 模块目标、接口、治理、跨模块集成、失败恢复、观测与交付均通过架构验收 | 完整追踪矩阵 + 独立验收签署 |
| `BLOCKED_EXTERNAL_DEPENDENCY` | 仅对应 L2/L3 验收受外部条件阻塞；不阻断独立任务 | 错误/配额/凭据证据 + 可继续工作清单 |

`ARCHITECTURE_ACCEPTED` 不可由 PR 合并、单次 CI 绿灯或负责人主观判断直接赋予。允许同一模块不同子能力处于不同状态；模块总状态按最关键的未完成目标披露，不以平均值掩盖缺口。

## 3. 八大核心模块差距矩阵（初判）

| 模块 | 规划目标 | main 已知基础（非完整清单） | 初判 | 主要差距 / 待核销项 | 首要验收方向 |
|---|---|---|---|---|---|
| AI Team Orchestrator | 目标理解、计划拆分、角色分配、依赖/并行、结构化交接、互审、冲突协调、取消/恢复、停止条件与交付 | 有单 Agent `runWorkChat()` 工具循环、`codeLLM()` provider/model fallback、`fsLLMMsgs()` 多供应商尝试；路线文档明确可复用这些底座 | `PARTIAL`（团队编排主体尚未证实） | H0 初查未发现 Team Orchestrator、团队任务状态或结构化 Agent handoff。不得把单 Agent 工具循环/多模型轮换计作多 Agent 团队 | P1 最小双模型只读 Planner → Executor → Reviewer → Orchestrator 闭环；不同 model ID、明确 handoff、Reviewer 可拒绝、有限停止 |
| AgentOS | 统一身份、上下文、记忆、规划、工具策略、反思恢复与跨入口一致行为 | `agentContextBuild()`、`lmLoad()`、`codeMemoryLoad()`；Web/Feishu 共用部分执行链；Code Mode、OpenAI API、Scheduled Tasks 等有不同程度接入；PR #377/#389 等已合并 | `PARTIAL` | 入口覆盖不等价；记忆读取失败保护、跨入口任务状态/预算/trace/recovery、真实模型纠错保持、Issue/Cron 生命周期仍需核验 | 逐入口映射 Request Envelope、Context、Memory、Tool Policy、Task/Correlation ID、恢复与真实模型验收 |
| Tool Hub | 工具发现/目录、来源/许可证/版本/制品校验、下载/安装/连接/授权/启停/升级/撤权/卸载 | `AGENT_TOOL_CAPABILITIES`、Dify/Agent Tool API、`openmanus_tools.yaml` OpenAPI 描述、工具策略门禁已存在 | `PARTIAL`（工具调用基础存在；Tool Hub 产品生命周期未证实） | 统一目录、跨 Runtime 连接生命周期、安装/升级/卸载、来源信任、许可证/制品验证、用户授权 UI、统一 Capability Registry 未确认 | H0 对 MCP Server、Connector Registry、安装/连接代码逐项定位；在用户明确解冻前不执行安装 |
| Workbench | 仓库理解、任务 Manifest、编辑/Git/PR、构建测试、日志诊断、修复、独立预览、多设备 E2E、合并验证和健康检查 | 项目白名单、task_id、Manifest、审核、checkpoint、Preview/验证链及大量 Node/Playwright/E2E 测试；历史 14 项和十项硬约束独立维护 | `PARTIAL`（已有较强基础，不等于全部核销） | 14 项与十项硬约束必须逐项看当前 main 证据；手动任务目标/allowed_paths 的前端显式确认、任务级 scope、UEAP 接入和各项精确 SHA 证据需分别核销 | 只按原验收分母逐项查证；优先审 #355/#399/#403/#319 的独有增量，不重做 main 已有能力 |
| Model & Runtime Gateway | 合法模型/CLI/OAuth/API 接入、统一能力描述、路由、超时/限流/故障切换、成本延迟观测、Runtime 适配 | `codeLLM()`、`fsLLMMsgs()`、provider/fallback 测试和现有 Gateway/Router | `PARTIAL` | 官方 OAuth/API/CLI 授权矩阵、本地/远程 Runtime Registry、能力发现、统一预算/trace/撤权及真实多 Runtime 调用仍待审计 | 复用现有模型列表与密钥；建立授权矩阵；先 L0/L1 契约测试，再按里程碑做 L2 真实连接 |
| Workflow Engine | 定时/事件/Webhook、队列、多步状态机、暂停/恢复/取消、checkpoint、幂等、有限重试、补偿与追踪 | Cron Issue Agent、GitHub Actions 调度、Workbench task lifecycle/Manifest/checkpoint 有局部实现 | `PARTIAL` | 特定 Cron/Workbench 工作流不等于通用引擎；跨 Agent Scheduler、统一取消/恢复、幂等键、失败补偿和事件投递边界未闭环 | 统一任务生命周期与 UEAP；以本地确定性测试核验状态/锁/幂等/恢复，不依赖真实 Cloudflare 额度 |
| Trust & Governance | 身份/租户/项目权限、默认拒绝、密钥安全、隔离执行、审批、审计、成本/速率限制、反死循环、撤权/恢复 | owner guard、工具参数/身份/Capability 门禁、路径/项目隔离、生产/删除/合并确认、secret-canary、审计治理规范 | `PARTIAL` | 全局授权上下文、精确审批绑定、Runtime 隔离、任务级 repo/ref/path/network scope、跨 Agent 撤权、统一 Audit Core/查询/完整性仍需逐项核销 | UEAP/Audit Core 与服务端 fail-closed；越权/绕过/重复副作用负向测试；不能只以文档定义认定运行时已接入 |
| Knowledge & Observability | 项目/团队记忆、来源追踪、任务历史、Agent 轨迹、模型/工具调用、成本延迟、质量验证、交付物与版本关联 | 用户记忆、项目记忆、偏好、task record、运行日志、Verification Result/Delivery Evidence 与文档记录已有分散基础 | `PARTIAL` | 跨入口事件链/关联 ID 覆盖、统一 Evidence Ledger、成本/延迟归因、质量评分、权限隔离查询、记忆纠错/保留策略尚未闭环 | 以 UEAP 事件字段和证据引用做覆盖率审计；逐入口标记 `LEGACY_UNBRIDGED`，不得虚报统一 |

**初判约束：** 上表是对 main 现有 H0 盘点的结构化继承与扩展，不是新一轮逐文件完整审计的最终结论。当前八大模块均不得标为 `ARCHITECTURE_ACCEPTED`。后续只在取得新的代码与测试证据后调整状态。

## 4. 跨模块强制核销项

以下不是第九个业务模块，而是所有模块共同遵守的架构约束：

- **UEAP**：统一 task_id、parent_task_id、correlation_id、actor、authorization_context、approval_id、risk、result、evidence_refs；子任务继承 correlation_id。未接入入口标记 `LEGACY_UNBRIDGED`。
- **Audit Core**：事件 Schema、脱敏、证据引用、查询与完整性策略；记录真实执行事实，不能用普通日志冒充。
- **权限与审批**：服务端强制、默认拒绝、精确资源/动作绑定、反绕过测试；高影响外部操作必须审批。
- **任务语义**：持久化、并发锁、幂等、取消、checkpoint、恢复、有限重试与停止条件。
- **交付证据**：代码 SHA、测试结果、Preview/真实运行、PR、合并和部署健康分层记录。
- **隐私与密钥**：凭据不进入源码/URL/日志/普通模型上下文；数据按用户、项目、任务隔离。

## 5. 已合并实现如何处理

已经进入 main 但低于总体规划目标的实现，不回退、不重复造轮子，也不因合并就宣告完成。统一走以下决策：

1. **保留并扩展**：实现方向正确，接口/安全语义成立，只缺局部能力。
2. **整合**：多个入口/模块存在重复实现，收敛到同一契约，不复制第二套状态或模型清单。
3. **重构**：核心语义正确，但边界/结构妨碍跨模块复用。
4. **替换**：只有证明当前实现存在根本性不兼容或安全缺陷，才提出替换方案；必须给出迁移和回滚证据。
5. **暂缓**：仅 L2/L3 外部依赖受阻，保留接口和本地语义继续推进。

每个整改任务都必须引用本矩阵行、具体代码路径和已合并提交；不得只写“完善 AgentOS”这类无验收边界的大任务。

## 6. 开放 PR 统一登记（2026-12-04 快照）

以下为本轮 GitHub 实际刷新到的 10 个开放 PR。HEAD 为本轮查询时的完整 SHA；owner 未在仓库登记表中得到明确证明，故统一标记 `UNCLAIMED`。PR base SHA 明显分散且多数落后，不得直接把旧 base 当成当前 main。

| PR | 分支 | 当前 HEAD | 状态 | 初步归属/处理方向 | Owner |
|---|---|---|---|---|---|
| #296 | `docs/authoritative-14-phase-handoff-20261202` | `a2d8beec843f66a1f351bd1285c2b76587819f93` | Open | 14 项验收/交接文档素材；与当前权威文档对照，只提取未记录证据 | `UNCLAIMED` |
| #319 | `hardening/secret-isolation-20261202` | `743a207d79ed20758204a0230c8f8b8b93b2ed2a` | Open Draft | Secret isolation；与 main secret-canary/隔离测试逐项比对，仅提取独有安全修复 | `UNCLAIMED` |
| #324 | `docs/record-pr314-cloudflare-diagnosis-20261202` | `adb18fd269bd39adedff92ee2c41844de0109a04` | Open Draft | Cloudflare 诊断文档；核对证据是否已在 main/ACCEPTANCE 记录 | `UNCLAIMED` |
| #328 | `docs/record-controlled-workflow-dispatch-20261202` | `d416be4ff5eb420a57b71b7bc80d26ee9bbaf4af` | Open Draft | 受控 Workflow Relay 证据；只提取仍有效且未记录的内容 | `UNCLAIMED` |
| #355 | `fix/workbench-task-manifest-scope-20261202` | `23b1091f845268508458262be22d54082984bb8c` | Open | 手动任务目标/路径采集素材；旧 Worker API 契约不能原样移植，核对 UI 独有增量 | `UNCLAIMED` |
| #361 | `code/production-deploy-owner-gate-20261202` | `afc33e592410fe15f178013a3720a7d07a996044` | Open | owner-only 生产部署门禁候选；只读审计/本地模拟，禁止触发生产部署 | `UNCLAIMED` |
| #363 | `ops/agentos-runtime-health-check-20261202` | `150a5d90cd69a1b5be87199e7a941c2315693524` | Open Draft | 生产 Pages/Worker 只读健康诊断素材；核实只读性，不代表产品功能 | `UNCLAIMED` |
| #399 | `audit/tool-policy-task-scope-20261203` | `f26822392bc19d2aeef6d7c0ca03a99cd3467629` | Open Draft | Workflow action 与持久化 task scope 绑定；优先审查其对 Trust/Workbench 的独有安全价值 | `UNCLAIMED` |
| #403 | `feat/ueap-workbench-pilot-20261203` | `bdfd0ceb42857be909f7046ccb2a4213c6b3ad1e` | Open Draft | UEAP Workbench 单一垂直试点；保留本地语义，不以此宣称全入口接入 | `UNCLAIMED` |
| #407 | `docs/dependency-isolation-policy-20261204` | `a838659aeb290e6bff91a215aebb4b0cb6dacb9c`（本账本更新前） | Open Draft | 跨对话协议、外部依赖隔离和本全局差距账本 | `GPT-COORD-407`（本对话） |

**刷新要求：** 以上 SHA 仅为本轮快照。任何对话恢复任务时必须重新查 PR 当前 HEAD、base、main SHA 和精确 SHA Actions；不得把这张静态表当作实时状态。

## 7. 全局安装与环境变更冻结（用户授权）

自 2026-12-04 起，聚合体全仓库进入 **GLOBAL_INSTALLATION_FREEZE**，直到用户明确解除：

- 不运行 `npm install`、`npm ci`、`pnpm install`、`yarn install`、`pip install`、`uv sync`、`playwright install`、浏览器/系统依赖安装或其他依赖安装命令。
- 不为文档任务启动会隐式安装依赖、浏览器或运行环境的 Actions/CI/Preview 工作流；不 dispatch 会执行安装步骤的 workflow。
- 不新增依赖，不改 lockfile，不重建 node_modules、浏览器缓存或远程运行环境。
- 不通过“测试”“预览”“诊断”名义绕过冻结。若已有工作流必然安装依赖，当前文档变更不触发该工作流。
- 允许：只读 GitHub 源码/文档/PR/Actions 历史检索；仅 Markdown 文档编辑；纯文本差异审阅；利用已存在且不需安装的能力做只读检查。
- 此冻结不等于冻结项目、停止架构盘点或停止文档治理；也不自动授权修改生产资源、Secrets、Worker、冻结工作流或合并 PR。
- 需要安装才能完成的验收统一标记 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`，不得记为 PASS；待用户明确解除后，只补跑受影响的最小必要步骤。

本冻结是用户授权的全局操作边界，所有 GPT 对话工作进程、代码 Agent、测试 Agent 和自动化执行者均须遵守。任何局部 PR/分支不得自行解除。

## 8. 下一步文档核销顺序

1. 把本矩阵设为全局差距账本，并在主认知入口、交接文档、项目记忆和验收记录中建立单一链接。
2. 完成现有架构文档的冲突/重复索引，明确 CORE 架构为八大模块目标上位文档，本矩阵为差距与核销状态账本，ACCEPTANCE 为证据账本，PROJECT-MEMORY 为决策/约束账本，handoff 为工作流登记账本。
3. 对已合并 PR 的实现只做只读代码路径/测试证据映射；优先复用 #377/#385/#389、Workbench task lifecycle、Cron Issue Agent 等已有能力。
4. 更新所有开放 PR 的 owner/范围/依赖/阻塞/下一步登记；未知 owner 不猜测。
5. 只有文档账本、边界和证据映射稳定后，才提交新的代码整改任务；每个整改任务必须有唯一 owner 和独立验收条件。

**当前结论：** 聚合体已有大量可复用实现，但八大模块整体尚未达到架构验收。后续目标是把现有成果组织成完整系统、核销真实缺口，而不是继续堆叠重复分支或把每个局部合并误报为项目完成。
