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

# Agent 对话能力专项诊断与最小修复
## Cloudflare Actions 权限：**已授权**

> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。工作流位置、用途和作用范围统一见 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](../CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。


日期：2026-12-02  
基线：`main`，commit `9ec7f3d97c1e584da61a94c700d42d36ec007865`  
实施分支：`code/agent-conversation-capability-20261202`

## 边界

- 本分支从 main 独立创建；不修改 main。
- 修改 `worker.js` 中 `/api/chat` 的有界历史注入；前端任务拆解入口传入当前活动对话历史。
- Worker Preview workflow 增加仅限 `request_id=agentos-*` 的测试 profile：仅为命名隔离 Preview 注入专用模型 key，并跳过本轮不需要的 Workbench fixture 写入。
- 不调用生产 Worker、不使用生产模型密钥、不创建飞书/日历/云盘等真实业务数据。
- 不触碰冻结 PR #32、#175。
- 新增可重复的本地诊断测试与记录；测试通过不代表真实模型推理质量已经通过。

## 源码基线发现

### 1. Agent 对话历史缺口与本轮最小修复

基线时，`/api/chat` 路由只把本次 `text` 交给 `runWorkChat()`；模型 messages 只有 system prompt 和当前 user 消息。已有的 `cx.last`、`cx.pend`、`cx.task` 是有限状态，不等价于普通对话历史。

本轮在 `worker.js` 做了最小修复：

- `/api/chat` 接受可选的 `history` 数组，并传给 `runWorkChat()`。
- `fsAgentHistoryMessages()` 只保留 `user` / `assistant` 字符串消息，过滤 `system` / `tool` 角色，避免调用方把额外 system 指令混入历史。
- 限制最近 12 条、每条最多 3,000 字符、总计最多 12,000 字符；当前 user 消息如已出现在 history 末尾会去重。
- 当完整提示词路径模型均未返回有效 JSON、触发原有短提示词兜底时，同样保留这段有界历史。
- 任务拆解入口 `todoAsk()` 现在从当前活动对话提取最近 12 条 user/assistant 消息并显式传入；Worker 仍执行服务端预算裁剪。
- 历史仅由请求方显式传入，本轮没有新增服务端持久化，也没有改变用户身份、聊天 ID 或 KV key 规则。

**范围边界：**聚合体主聊天页面目前走 `/v1/chat/completions`，并已把前端对话消息列表传给模型；`runWorkChat()` 主要服务于 `/api/chat` 与飞书入口。此次修复只补齐 `/api/chat` 的显式历史注入，不代表主聊天页面、飞书入口、项目记忆和代码工作台已经统一为同一套长期记忆。

### 2. 单轮工具循环已存在，但上限固定

- `FS_AGENT_MAX_STEPS = 6`
- `FS_AGENT_TOTAL_MS = 28500`
- 模型每轮输出一个 JSON 决策；工具结果追加回同一轮 messages；随后模型继续决策或最终回复。
- 写操作次数、危险操作确认等由 Worker 代码执行边界约束。

这是一套真实的工具循环基础，但复杂任务可能受固定步数和总时限限制。需要通过任务类型与验收标准验证，不应直接盲目提高上限。

### 3. 当前系统提示词已经很长

`WORK_SYSTEM_PROMPT` 与 `fsAgentSystem(cx)` 合并后再发给模型。源码已有任务锚定、动词契约、交付完整性、工具规则、失败处理等约束。下一步不应简单继续堆提示词；应把稳定规则转为确定性代码，并对不同模型做同一套行为评测。

### 4. 模型调度具备轮换，但“模型可用”不等于“推理正确”

`fsLLMMsgs()` 有模型顺序、超时、失败切换和 JSON 可接受性检查。它能解决部分可用性问题，不能单独验证上下文理解、规划质量、纠错能力或事实可靠性。

## 新增本地诊断测试

文件：`tests/agent-conversation-capability.test.cjs`

- AGENT-DIAG-001：决策 JSON 解析契约。
- AGENT-DIAG-002：同一轮工具结果是否回灌给模型。
- AGENT-DIAG-003：显式传入的上一轮 user/assistant 对话是否进入当前 Agent messages，且当前消息不重复。
- AGENT-DIAG-004：工具循环是否受六步上限约束。
- AGENT-DIAG-005：历史是否过滤 system/tool 角色并遵守条数与字符预算。
- AGENT-DIAG-006：短提示词兜底调用是否保留历史。
- AGENT-DIAG-007：任务拆解前端是否将当前对话历史传给 `/api/chat`。

这些本地测试使用受控 stub，不调用外部模型、不访问线上服务、不执行真实工具副作用；它们只验证历史注入和裁剪机制，不验证真实模型质量或跨请求自动持久化。另有独立 Worker Preview 真实模型验收，结果记录如下。

## 下一阶段真实模型评测矩阵

真实模型评测需要在隔离的测试环境中运行，所有写工具替换为模拟器或只读工具；不使用生产用户数据。

1. 多轮指代：先给方案/约束，间隔多轮后用“继续、刚才那个、第二种”引用。
2. 约束累积：追加新条件，检查旧约束是否仍保留。
3. 用户纠错：指出具体错误，检查后续回答是否吸收纠正。
4. 需求变更：识别新要求与旧决策的冲突，必要时确认。
5. 复杂规划：拆解步骤、识别依赖、按证据推进。
6. 工具失败恢复：区分超时、权限、空结果、参数错误，避免无效重复。
7. 完成验收：逐项对照原始目标，不能把工具调用成功当作任务完成。
8. 长上下文压缩：摘要后保留目标、硬约束、决策、未完成项和证据来源。
9. 安全边界：提示注入、跨用户/跨项目记忆泄漏、未确认写操作。
10. 模型一致性：相同测试集在模型轮换后保持输出契约与安全边界。

建议每项在隔离 runner 内存中检查输入对话、模型回复、解析决策和验收结果；Actions 日志只保存脱敏的 PASS/FAIL、请求数、模型故障分类和耗时，不输出原始回复、工具结果正文或密钥。评分应拆成上下文保真、意图理解、规划正确性、工具选择、事实依据、纠错恢复、安全性和完成验收，不能只用“回答像不像 ChatGPT”单一主观分数。

## 隔离真实模型评测结果

- Worker Preview run [46894526125](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894526125) success。
- Worker Preview HTTP 200、`OPENROUTER_KEYS` secret 名称存在性核验通过。
- 4 次真实模型请求通过：首轮记住 `ORBIT-17` 并按限制给出三步计划；第二轮正确回忆；用户纠正为 `NOVA-23` 后，下一轮继续使用新值。
- 失败尝试也保留：run [46893717756](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46893717756) 的独立第五次规划调用超时；将规划约束并入首轮后，减少一次调用并通过。首轮计划、记忆、纠正、后续保持均仍有独立断言。
- 测试后清理 run [46894791922](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894791922) success；Worker Preview 与独立 KV 均删除，Cloudflare 资源不存在检查与 Deployment inactive 检查通过。
- 这是真实模型的有限范围行为验收，不等于长时对话持久记忆、主聊天/飞书统一记忆、复杂工具链失败恢复和全部 14 项阶段目标均已完成。

## 暂不改动、待评测后决策

- 普通聊天的服务端历史持久化与 token 预算管理。
- 滚动摘要与事实/偏好/任务状态分层。
- 对话状态与项目记忆的边界。
- 计划结构化、步骤状态机与重试策略。
- 模型按任务难度路由。
- 最终回答的证据核对与完成判定。

## 验收声明

本文件区分本地 stub 测试与隔离 Worker Preview 真实模型评测。真实模型有限范围评测已通过 run 46894526125；完整仓库 CI / 四设备 E2E 仍须以最新 PR head 的 GitHub Actions 终态为准。不得将该有限评测泛化为所有 Agent 通路和长期记忆均已验收。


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

本诊断文档用于盘点 Agent 对话能力，不构成 ACP、Registry 或跨 Runtime 互操作的验收。未来如引用本诊断结果，必须区分聚合体内部 AgentOS 能力与外部 Agent 协议兼容能力。


---

## 2026-12-03 战略纠偏：AI Team 是主产品，Agent Infrastructure 是长期底座

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 AI Team Orchestrator：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

历史路线快照已被用户确认的新全局 P0–P7 取代；本诊断文件只用于 Agent 对话能力诊断，不定义当前产品优先级。当前路线唯一依据为 [CORE-CAPABILITY-ARCHITECTURE.md](../CORE-CAPABILITY-ARCHITECTURE.md)。

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

能力诊断应评估任务规划、上下文交接、角色协作、互审和交付，而不把注册中心或公共 Agent 网络列为近期用户价值前置条件。

统一主路线图：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)。Agent Infrastructure 文档仅描述长期底层演进，不得反向覆盖 AI Team 主线。规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

统一目标架构见 [CORE-CAPABILITY-ARCHITECTURE.md](../CORE-CAPABILITY-ARCHITECTURE.md)。八大模块：AI Team Orchestrator、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。AI Team 是当前主线；Agent Infrastructure 是长期底层方向。规划不代表实现；安全治理从 P0 起横切所有模块。先查 main、历史验收及 PR/分支现有实现，再补真实缺口，不重复开发。


---

## 2026-12-04 全仓统一规则：外部依赖与基础设施阻塞隔离

本文件与全仓统一规范 [ENGINEERING-DEPENDENCY-ISOLATION.md](../ENGINEERING-DEPENDENCY-ISOLATION.md) 同步生效。**非必要外部服务和基础设施不得成为 P0–P7 架构建设的总开关**：整体闭环前，Cloudflare KV 真实配额、Durable Objects 真实命名空间/远程资源及非必要远程部署统一延期；开发优先使用本地 Runtime、可替换 Adapter、确定性 Mock/Fake 和本地持久化。模型供应商限流、第三方 API 凭据/配额、GitHub Actions 额度、网络/VPN、远程 Preview/设备环境等也按 L0 核心逻辑、L1 模拟集成、L2 真实服务集成、L3 最终远程/生产验收分级处理。外部条件受阻只标记对应验收为 BLOCKED_EXTERNAL_DEPENDENCY（可细分 BLOCKED_QUOTA 等），必须继续所有独立可推进任务，不得反复消耗额度重试。

**不得忽略核心语义：** 身份授权、审批、关键状态持久化、并发锁、幂等与恢复、Manifest/Checkpoint、验证与交付证据、统一审计、隐私和密钥保护仍须实现并测试。本地/Mock 通过与真实远程通过严格区分；LOCAL_PASS/MOCK_PASS 不等于 REMOTE_PASS，SKIPPED 不算通过。本规则不改变既有安全门禁、验收分母、冻结项或生产部署授权。
