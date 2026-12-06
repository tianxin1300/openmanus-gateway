# 开发链路状态与跨对话交接基线

> **当前架构不变量（2026-12-06）**：聚合体支持两种并行 Provider 接入路径——(1) Provider 官方明确支持的账户授权协议；(2) 用户自有、官方 API Key。两者统一纳入用户隔离的 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在真实授权、模型能力和额度范围内统一调度。API Key 不会被 OAuth 替代，OAuth 也不能被 API Key-only 实现冒充；网页订阅不等于 API 权益。没有官方依据的授权方式标记 unsupported，禁止模拟登录或复用 Cookie/session。本文若记录单一接入方式或环境级 Key，只描述相应历史/当前代码切片，不代表最终架构或已验收。权威定义：[双接入架构基准](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。


> 更新时间：2026-12-06
> 权威基线：main `998283bf28118d6bb8a95ea8d85b3e54d7331ea7`  
> 用途：新对话、分支 Agent、代码执行 Agent 接手时，先读取本文件，避免把“日常开发可继续”误判为“所有验收/部署门禁已解除”，也避免因重复诊断造成返工。  
> 本文件记录可复核的工程状态，不替代代码、workflow、Actions 和真实运行证据。

## 1. 当前总判定

**日常项目开发链路可继续；全量验收、Preview、真实 Runtime、Cron 和 Cloudflare 资源验证并未全部解锁。**

可直接继续：
- 读取仓库、分析需求、查历史验收与现有 PR/分支；
- 在独立临时分支编码、提交、推送、创建/更新 Draft PR；
- 运行不依赖新增工具安装的 Node tests、依赖无关测试和 Build；
- 使用本地 mock / simulator / 可替换适配层推进功能与契约测试；
- 对已有失败读取真实 Actions Job/Logs，最小修复并在同一隔离分支复验。

不能据此推断：
- Browser / GitHub API E2E 已执行或通过；
- Pages Preview 已部署、HTTP 200 或浏览器 ready；
- Local Worker Runtime、真实 Cloudflare DO/KV 已验证；
- Cron Issue Agent 已获准执行真实 Issue 外部副作用；
- 所有项目阻塞已清零，或生产部署已完成。

**不得把 SKIPPED、BLOCKED、NOT RUN 写成 PASS。** 每项必须标注适用 SHA、workflow/run、job 结果和验证类型。

## 2. 当前可复核基线

### main
- main SHA：`998283bf28118d6bb8a95ea8d85b3e54d7331ea7`（本次文档更新的起点）。
- 仓库默认分支为 `main`。
- 日常开发不需要等待 PR #403 合并，也不需要为普通 Node tests / Build 打开全局安装冻结。

### PR #403（UEAP Workbench pilot）
- PR：[#403](https://github.com/tianxin1300/openmanus-gateway/pull/403)，Draft，未合并，未生产部署。
- head SHA：`9a148b3dcebefac36cb08da79b35d0b1f63f044b`。
- 与本次核对时 main 比较：48 commits ahead、0 behind；mergeable，状态 clean。后续状态必须重新查询，不能永久沿用该数字。
- 对应 Actions Run [47351840402](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47351840402)：Node tests 834 passed / 0 failed / 0 skipped，Build 成功，installation-freeze status 成功。
- 同一 Run 中 Browser / GitHub API E2E 为 skipped；因此不能宣称浏览器 E2E、Pages Preview E2E 或真实 Worker Runtime E2E 通过。
- PR #403 的 Cloudflare E2E workflow 已在分支中保留 main 的全局安装冻结保护，同时保留该试点所需 CODE_RUNNER DO binding / migration 配置；相关配置测试已纳入 Node tests。
- PR #403 还增加 UEAP Workbench 持久化 fail-closed 测试：task received、model call intent、model call result 任一持久化失败，必须在下一步之前停止。
- PR #403 包含 `worker.js` 的既有授权试点改动；这不构成后续对话修改冻结范围的通用授权。未经明确授权，不继续改动冻结文件或冻结 workflow。


### PR #721 — ProviderAccount G0 第二批（2026-12-06）
- PR #721：Draft，base `feat/provider-account-g0-20261206`，未合并 main、未部署生产。
- 最新已验收代码/测试 SHA：`4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`；test-project Run `47565009388`：L1 **891/891 PASS**、Secret Canary PASS、L2 NOT REQUIRED、L3 GitHub lifecycle + Workbench merge transaction PASS、L4 SKIPPED。
- 本轮增加 OpenAI GPT Image 图像生成、OpenAI/Groq 转写适配器及用户独立 `image_generation` / `audio_transcription` 服务绑定；服务端按 Provider 与模型能力双重校验。PACC-G0-033～037、PACC-UI-008 通过；转写还增加音频 MIME allowlist 与 20 MiB 上限，unsupported MIME 在 Provider 请求前拒绝。
- 账户生命周期已包括 API Key 添加、验证、撤销、轮换、可选本地授权截止时间；过期 grant 在 Provider 验证出站请求前拒绝，revoked grant 不可重新激活。
- Dify 固定 `AGENT_TOOL_KEY` 服务身份已收紧：`/api/translate` 只走机器翻译，不允许借用固定 `AGENT_USER` 的 ProviderAccount；Dify 动态最终用户→ProviderAccount 委派仍未实现。
- 真实 Provider 凭据 smoke、Feishu/Cron 真实运行、OAuth/scope/订阅权益、其他 Provider 多模态适配器、媒体费用/预算核算和 iPhone/iPad 真实设备验收仍开放。Workbench 第三项工具策略审计仍独立 OPEN。
- L3 临时分支/PR/merge refs 已清理，main SHA 未变化。本批没有合并 main、生产部署或 Cloudflare 资源变更。
## 3. 全局安装冻结：具体影响与非影响

全局安装冻结是对**安装新工具、依赖和真实外部执行环境**的保护，不是停止整个软件开发。

| 工作类型 | 冻结期间状态 | 正确做法 |
|---|---|---|
| 代码阅读、架构分析、文档更新 | 可继续 | 直接执行 |
| 临时分支编码、commit、PR | 可继续 | 隔离分支，先查历史和文件所有权 |
| 已有依赖可运行的 Node tests | 可继续 | 使用仓库现有环境 |
| 依赖无关 Build / verify | 可继续 | 记录准确 SHA 和 Run |
| 需要新安装工具的测试 | 受限 | 先判断是否可用现有 runner、mock 或本地工具；不要擅自解除冻结 |
| Browser / GitHub API E2E | 当前受冻结条件控制 | 记录 skipped，不得冒充通过；继续可运行的本地契约覆盖 |
| Pages branch Preview | 当前受冻结条件控制 | 不把“代码可构建”写成 Preview 已部署 |
| Local Runtime E2E | 双条件门禁 | 需 `GLOBAL_INSTALLATION_FREEZE=false` 且 `AUTOMATION_BUILD_ENABLED=true`，并由 workflow_dispatch 启动 |
| Cloudflare 真实 DO / KV / Worker E2E | 受真实资源与冻结保护 | 开发期用模拟/适配层；真实资源验收按用户既定阶段统一安排 |
| Cron Issue Agent | 真实外部副作用受门禁保护 | 不为普通开发擅自启动定时处理 |

### 关键 workflow 入口
- `.github/workflows/test-project.yml`：`fast-validation` 可执行 Node tests / Build；Browser + GitHub API E2E 的 `test` job 受 `GLOBAL_INSTALLATION_FREEZE == 'false'` 条件控制。冻结状态报告 job 不是 fast-validation 的前置阻断。
- `.github/workflows/verify-project.yml`：dependency-free tests / Build 路径；仍需 runner 已提供所需 Node 版本。
- `.github/workflows/deploy-branch-preview.yml`：Preview 部署受全局冻结条件保护。
- `.github/workflows/workbench-local-runtime-e2e.yml`：必须同时满足全局冻结关闭和 `AUTOMATION_BUILD_ENABLED=true`，并手动 dispatch。
- `.github/workflows/code-auto-debug-cloudflare-e2e.yml` / `.github/workflows/workbench-cloudflare-e2e.yml`：真实 Cloudflare 资源路径受保护；不能用 mock 测试结果替代。
- `.github/workflows/cron-issue-agent.yml`：schedule / dispatch 会处理真实 Issue、评论/标签并上传日志；这是有外部副作用的自动化，不是普通测试开关。
- `.github/workflows/installation-environment-prepare.yml`：环境准备/安装动作要求冻结关闭和单次明确授权；不得为方便开发自动开启。

> 每次执行前必须读取 main 当前 workflow 文件，因为门禁可能变化；以上是 2026-12-04 核对结论，不是永久不变的代码事实。

## 4. Cloudflare 资源配额的开发边界

- Cloudflare KV 配额与 Durable Objects namespace 上限不应阻塞架构开发。
- 开发期间优先使用本地存储、模拟 DO、契约测试和可替换 adapter；接口与持久化语义应保持可迁移。
- 真实 Cloudflare KV / DO namespace 启用、部署和远程验收，可以推迟到整体架构接近闭环时统一处理。
- 不得为让 CI 变绿而删除真实资源验证、绕过配额错误，或把模拟结果写成真实资源通过。
- 真实资源遇到配额错误时，记录原始错误码、Build UUID、Run、SHA 和影响范围；继续做不依赖该资源的工作。

## 5. 每次新对话 / 新 Agent 接手的强制步骤

1. **先读认知**：本文件、`AGENTOS-COGNITIVE-ARCHITECTURE.md`、`AGENTOS-AUDIT-GOVERNANCE.md`、`WORKBENCH-HARD-CONSTRAINT-AUDIT.md`，以及目标模块的路线图 / ACCEPTANCE / handoff。
2. **核对 main**：读取当前 main SHA 和相关 workflow 当前内容；不能只依赖聊天记忆或旧 Run。
3. **核对已有工作**：查 open PR、Draft PR、分支、commit、Actions 和历史验收；检查文件所有权及重叠修改，避免重复实现或覆盖新文档。
4. **定义本轮边界**：写清目标、非目标、允许修改文件、冻结文件、外部副作用和验收类型。
5. **只补真实缺口**：已有实现和有效证据不重复造轮子；旧记录与新证据冲突时，以当前 main / 精确 SHA / 新鲜 Actions 为准，并保留历史记录。
6. **先做可运行验证**：运行适用 Node tests / Build；能用本地模拟继续的，不因远程资源门禁停工。
7. **真实 E2E 分层**：明确区分 unit/contract/mock、Browser E2E、Pages Preview、真实 Worker Runtime、真实 Cloudflare DO/KV、生产健康检查。每一层单独记录 PASS / FAIL / SKIPPED / BLOCKED / NOT RUN。
8. **失败先查日志**：读取失败 Job 的完整日志和步骤，不得重复派发旧 Run、盲目重试或凭猜测连续修改 workflow。
9. **通过及时交付**：目标验收完成后按仓库规则更新 PR；满足合并条件就及时合并，不无故堆积。未满足门槛则保留 Draft 并明确唯一剩余阻塞。
10. **合并后闭环**：记录 merge SHA、主支验证 Run、部署 Run、线上 HTTP 200 / 健康探测和文档更新；未做的项目明确写未做。

## 6. 统一状态用语

- `IMPLEMENTABLE`：可继续编码。
- `FAST_VALIDATION_PASS`：适用的 Node tests / Build 已在精确 SHA 通过。
- `E2E_SKIPPED_BY_FREEZE`：E2E 因冻结条件未运行，不是失败，也不是通过。
- `PREVIEW_NOT_VERIFIED`：没有当前 SHA 对应的 Preview + HTTP/browser 证据。
- `RUNTIME_NOT_VERIFIED`：真实 Worker Runtime 未完成验收。
- `EXTERNAL_RESOURCE_DEFERRED`：真实 KV/DO 资源按架构阶段延后。
- `EXTERNAL_SIDE_EFFECT_REQUIRES_AUTHORIZATION`：Cron / Issue 等真实外部动作未获本轮明确授权。
- `MERGED_AND_DEPLOYED`：只有 merge SHA、部署证据和线上健康探测齐全时才能使用。

状态必须逐层表达；不能用单一“已完成”覆盖多层证据。

## 7. 不可违反的协作约束

- 不得因为某个远程 E2E 被门禁跳过，就停止所有普通开发。
- 不得为了让某个 Run 全绿而擅自解除全局安装冻结、打开自动化构建、启动 Cron 或创建真实 Cloudflare 资源。
- 不得让用户去找助手本应读取的 Actions 日志、分支差异或现有实现。
- 不得重复查询同一个旧 Run 冒充推进；每次新提交都绑定新的完整 SHA 和对应 Run。
- 不得把分支测试通过说成 main 已合并、生产已部署或线上健康。
- 不得覆盖比分支更新的 main 文档；先同步 main，再以最新版本为底追加。
- 不得擅自修改用户明确冻结的文件 / workflow；本文件不扩大任何既有授权。
- 不得因认知文档更新就宣称代码执行协议、统一审计链或全入口 UEAP 已实现。

## 8. 交接结论

截至本次核对，正确的工作方式是：**继续正常项目开发；在不打开高风险全局门禁的前提下，把本地实现、契约测试、Node tests 和 Build 推进到可合并状态；将 Browser / Preview / Runtime / 真实 Cloudflare 资源 / Cron 作为独立验证层，按授权与资源条件处理。**

新对话必须先读本文件并核对当前 main 与 PR 状态。若实际 workflow、SHA 或 Actions 证据已变化，以最新仓库事实更新本文件，不得照搬旧状态。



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


## 2026-12-06 — 架构缺口台账接手入口

新对话/执行 Agent 在读取本文件和 PROJECT-MEMORY 后，必须先读 [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)，按其“已核销可复用 / 已实现未集成 / 尚未实现或证据不足”映射选择真实缺口。先检查 main 与相关 PR 的实现、SHA、测试，再决定是否补接入；不得重建已有身份、记忆、Manifest、Capability、task lineage、模型列表、任务存储或验收机制。G0 优先项为统一 Execution Context/UEAP、服务端 Policy Decision/resource scope、Audit Core/Evidence Ledger、任务状态机；PR #399 仍按独立 Workbench 第三项标准推进，不因本台账提前核销。本文档更新不代表代码、测试、合并或部署完成。


## 2026-12-06 交接：ProviderAccount 与多品牌 AI Team 产品认知

当前产品主语已明确：用户绑定自己有权使用的多个品牌 AI 平台账户，由聚合体在授权/额度/条款边界内组织多品牌 AI 完成分工、交接、互审和交付。后续开发不能只完成 provider/model API 轮换就宣称完成多品牌账户接入或 AI Team。

先读 ARCHITECTURE-VERIFIED-GAP-REGISTER.md 第 9 节、CORE-CAPABILITY-ARCHITECTURE.md 第 16 节、AGENTOS-COGNITIVE-ARCHITECTURE.md 对应认知段、AGENTOS-AUDIT-GOVERNANCE.md ProviderAccount 审计映射及 ACCEPTANCE.md 的 COG-PROVIDER-ACCOUNT-TEAM-20261206-001。执行顺序：
1. 在 main 和所有相关 PR 中盘点 Provider/Account/AuthGrant/Credential/Model/Runtime 现有实现、调用路径和历史验收；严禁重复建设。
2. 先完成账户归属与授权生命周期（服务端身份、绑定/解绑、scope、过期/撤销、秘密引用与隔离）。注意：worker.js 的 Feishu fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时退回明文，不能复制到 AI Provider 凭据；必须实现强制加密、密钥版本/轮换和缺密钥 fail-closed。
3. 再完成 Account-aware Model Gateway（模型能力、账户选择、额度/计费归属、同用户授权集内有界 fallback）。
4. 再完成 Team Orchestrator 的跨品牌角色分工、handoff、上下文裁剪、互审、冲突处理和交付。
5. 同步 AG-01/03/04/05/09/10 事件与查询；测试覆盖跨用户、伪造 account ref、撤销、过期、额度耗尽、fallback 绕过和秘密泄露。

认知/文档状态不等于代码实现状态。每个整改必须记录完整 SHA、测试范围和 Run/Job；真实 Provider OAuth/额度或远程 Runtime 无法在开发环境使用时，只标记相应远程层级待验，继续推进本地 Adapter、Mock 授权、静态分析和隔离测试。保持 Draft/临时分支隔离，不合并 main、不生产部署，除非另有明确授权。


源码定位基线（PR #667 base commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47）：codeLLM() 约第 450 行、fsLLMMsgs() 约第 8248 行、runWorkChat() 约第 9735 行、Feishu fsUSeal() 约第 9326 行。先从这些现有入口与调用关系盘点，不重建模型池/聊天循环；先解决账户身份、强制加密与 ProviderAccount 授权路由。


## 2026-12-06 ProviderAccount / AI Team code handoff

Active isolated implementation PR: #679, branch `feat/provider-account-g0-20261206`. Do not merge main or deploy production without separate explicit confirmation.

Current code slice: ProviderAccount create/list/verify/rotate/revoke; mandatory AES-GCM Credential Store; provider-specific models-list verification; explicit account-aware Model Gateway for `/api/chat` and `/v1/chat/completions`; bounded same-user fallback; synchronous three-provider Planner/Executor/Reviewer; user-scoped model/account/task audit events.

Read `PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md` for exact implemented behavior and non-claims. Remaining required work includes official provider auth matrix/OAuth lifecycle, migrate every internal model call path, atomic aggregate quotas and billing, durable Team task state/recovery/approval, Audit Core/UEAP integration, UI and live provider verification. Workbench hard-constraint item 3 remains independent and OPEN.


## 2026-12-06 — AuthGrant operation capability proof correction

- Root cause: provider connection verification called only the provider model-list endpoint, but the verified AuthGrant previously declared both `models:list` and `chat:completions`. A successful model-list response is not evidence that the credential can invoke a model.
- Fix on PR #721: initial verification now grants only `models:list`. After a real provider chat-completion request succeeds, the server adds `chat:completions` to both `verified_capabilities` and `auth_grant.allowed_operations`. A provider rejection (including HTTP 403) does not promote the capability.
- Regression tests: PACC-G0-038 (successful model call promotes capability) and PACC-G0-039 (rejected model call does not promote capability).
- Exact code/test SHA: `d4193c27615cfbb2f09e4e9c64f5a981e561bb62`; test-project Run `47565956211`: L1 893/893 PASS, 0 failed, 0 skipped; L2 NOT REQUIRED; L3 GitHub lifecycle + Workbench merge transaction PASS; L4 SKIPPED. Main SHA unchanged and disposable E2E refs cleaned.
- This verifies observed chat-completion capability only after a successful call; it does not introspect provider key scopes, subscription entitlements, or rights for other APIs. OAuth and provider-side scope introspection remain OPEN. No real provider credentials were used.
- PR #721 remains Draft; no main merge, production deployment, or Cloudflare resource mutation.


## 2026-12-06 — Provider verification lifecycle recheck

- Root cause: provider model-list verification performs an outbound request after reading the account record and credential. A revoke or credential rotation during that request could otherwise be overwritten by the stale verification response.
- Fix on PR #721: after the provider probe returns, reload owner-scoped account metadata and the encrypted credential. Reject promotion if the grant is revoked, the account metadata version changed, the ciphertext changed, or the grant expired. Return `ACCOUNT_REVOKED_DURING_VERIFICATION`, `ACCOUNT_CHANGED_DURING_VERIFICATION`, or the expiry error without activating the stale credential.
- Regression tests: PACC-G0-040 simulates revocation during the probe; PACC-G0-041 simulates credential rotation during the probe and confirms the new credential remains unverified.
- Exact code/test SHA: `a19da22b008bcf89ef2435d0f2505c61c935d703`; test-project Run `47566344682`: L1 895/895 PASS, 0 failed, 0 skipped; L2 NOT REQUIRED; L3 GitHub lifecycle + Workbench merge transaction PASS; L4 SKIPPED. Main SHA unchanged; disposable branches, PRs and merge refs cleaned.
- Historical concurrency boundary at code SHA `a19da22b008bcf89ef2435d0f2505c61c935d703` (superseded by the per-account Durable Object work in PR #721 on 2026-12-06): that earlier slice had only a post-probe stale-state recheck, not a serialized mutation primitive. The later slice serializes verify/rotate/revoke and post-chat capability promotion, with PACC-G0-042–049 and exact-SHA evidence. Remaining limits are no atomic transaction across separate KV/audit writes and no deployed Cloudflare DO runtime acceptance; overall G0 remains OPEN.
- PR #721 remains Draft; no main merge, production deployment, or Cloudflare resource mutation. No real Provider credentials were used.

## 2026-12-06 — Provider Account 双接入认知同步

聚合体 Provider 接入的最终架构为两种并行路径：Provider 官方明确支持的账户授权协议，以及用户自有官方 API Key。二者统一进入用户隔离 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在真实授权、模型能力、额度和策略范围内统一调度。API Key 是一等路径，不会被 OAuth 替代；OAuth/官方授权也不能由 API Key-only 实现冒充。

本轮已新增 [PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)，并将同一架构不变量链接同步到仓库全部既有 Markdown 文档。G0 实现记录和架构缺口台账已明确区分当前 API Key 代码切片、尚未完成的 Provider OAuth/原生授权、以及历史 Worker 环境级共享 Key 路径。PR #721 仍为 Draft、未合并；本次文档提交不构成代码验收、真实 Provider 验收或整体 G0 完成。后续执行必须先核对 PR 最新 SHA 与实际代码，再逐 Provider 补齐官方授权适配器和测试。

## 2026-12-06 — G0 第二批生命周期旁路修复交接

**真实缺口**：Provider Chat Completion 成功后，`providerAccountChat` 原先直接 KV 写入 chat capability。此写回不经过 verify/rotate/revoke 的 per-account DO 串行队列，可能在 revoke/rotate 之后覆盖生命周期状态。

**整改**：新增 `record_chat_success` DO mutation；聊天请求成功后只通过 dispatcher 提交能力晋升。DO 内重读 owner-scoped account，必须仍是 verified + active 才写入；revoke/rotate 先排队执行时，迟到写回返回 `ACCOUNT_NOT_ACTIVE_AFTER_CALL`。能力晋升增加审计 intent/final event，final event 失败尝试回滚，回滚失败独立报错。缺少 DO binding 仍 fail closed。

**测试修复**：修复 CodeRunnerDO 测试源码截取范围；为旧撤销端点测试和成功 Chat/AI Team/fallback 测试补齐明确的 DO mock binding；允许 DO validator 接受 `record_chat_success`；增加 PACC-G0-047～049 覆盖聊天-撤销竞态、审计回滚和静态旁路防护。

**证据**：代码 SHA `b31073df791de3ad0d73292dc52bfe585d575d93`；Run [47569847422](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47569847422)：L1 903/903 PASS，L2 NOT REQUIRED，L3 PASS，L4 SKIPPED。

**限制与下一步**：Mock DO + 内存 KV 不等于真实 Cloudflare DO/KV runtime；真实 Provider 凭据、官方账户授权适配器、真实刷新/撤销、L4 iOS/iPad 验收仍 OPEN。PR #721 保持 Draft，不合并、不部署、不改真实 Cloudflare 资源。Workbench 第三项工具策略审计独立 OPEN。

## 2026-12-06 — Provider auth capability matrix handoff

Added `PROVIDER-AUTH-CAPABILITY-MATRIX.md` and a runtime `auth_capabilities` discovery field. The create endpoint now rejects explicitly requested auth modes that are not implemented instead of silently falling through to API Key. PACC-G0-050/051 pass.

Important next implementation boundary: Google Gemini Developer API has a documented OAuth authorization-code user flow and is the first verified candidate for a Provider-specific OAuth adapter; it requires Google Cloud project/API enablement, OAuth consent/client configuration, project permission/quota/billing, offline refresh and secure token lifecycle. The official quickstart is testing-oriented; production must follow Google's standard web-server OAuth guidance. OpenAI API WIF and Anthropic WIF are service-account/workload identities, not general consumer-account OAuth. Anthropic Claude.ai subscription credentials/session tokens must not be collected or intermediated by a third-party app. Other providers remain API-Key-only until their official methods are verified.

Evidence: code/test SHA `a91bd9277a8f04a7ce0c15516805d693bca74cd1`; Run [47570846792](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47570846792): L1 905/905 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED. OAuth adapters and real Provider acceptance remain OPEN. PR #721 remains Draft; no merge/deploy/real Cloudflare mutation.


## 2026-12-06 — OpenAI SIWC boundary correction in progress

- Current integration branch: `feat/provider-g0-gateway-guard-20261206` (PR #721 head is being advanced; no merge to main).
- OpenAI SIWC is now explicitly distinguished from API Platform OAuth/API Key: identity-only scopes and optional ChatGPT Plan Usage scopes are separate.
- Remote Worker KV/DO token persistence and shared cloud execution are disallowed for SIWC Plan Usage. A server-side create guard rejects `openai_chatgpt_siwc` before writes; API Key remains parallel.
- PACC-G0-052/053 are added; current Actions evidence must be refreshed against the final commit SHA before marking these tests passed.
- SIWC OAuth/local runtime is still not implemented: PKCE/callback, OIDC validation, dynamic client registration, stable host ID, local token storage, refresh/revoke, Responses API transport and user-controlled runtime bridge remain OPEN.
- The open-source/local guide does not authorize paid or remotely hosted Plan Usage automatically; applicable OpenAI approval/eligibility is a prerequisite.


- Settings copy now explicitly identifies OpenAI SIWC and its local-runtime Plan Usage boundary; PACC-UI-009 added. The first UI copy update exposed one stale PACC-UI-001 text assertion; it was corrected in commit `529e9cd314c57b957e49cdfdd11bbfbf151aba9d`. The follow-up exact-SHA Actions run is required before recording the UI disclosure test as passed.


## Meta AI and Meta Model API — separate account and API boundary (2026-12-06)

Meta AI must be included in the brand coverage, but **Meta AI consumer sign-in is not the same thing as Meta Model API access**.

- **Consumer Meta AI:** the official Meta AI product is accessed with an existing Meta Account across meta.ai and Meta apps. Meta's public product documentation does not establish a third-party OAuth grant that lets an external agent use the consumer's Meta AI entitlement, history, or app session. Facebook Login is not proof of such permission. Do not collect Meta passwords, scrape cookies, reuse browser sessions, or claim consumer-account model access.
- **Meta Model API:** Meta has an official developer API for designated Meta models (including Muse Spark). Its signup/login may use a Meta Account or Managed Account, then requires billing setup and a Meta Model API key. This is a separate developer product, not the consumer Meta AI subscription/login path.
- **Aggregator restriction:** Meta Model API Terms prohibit sharing/selling/transferring API keys without prior written permission and prohibit reselling or providing the Services/keys through a model aggregator, API gateway, proxy or similar offering unless Meta expressly authorizes it in writing. Therefore 聚合体 must keep Meta Model API disabled in its shared ProviderAccount/Model Gateway until written Meta authorization explicitly covers the aggregator/gateway model.
- **Agent safety:** Meta's AUP also restricts agentic/automated systems that evade human oversight or coordinate systems to evade safeguards. Any future approved integration must retain explicit user authorization, accountability and human oversight.
- **Current status:** Meta AI consumer account access through 聚合体 is not implemented and no public third-party model OAuth was verified; Meta Model API is officially documented but gated on written aggregator authorization. No Meta credentials are accepted by the current Gateway.

Official sources:
- [Meta AI official product and access FAQ](https://ai.meta.com/meta-ai/assistant/)
- [Meta Model API developer help center](https://dev.meta.ai/help)
- [Meta Model API signup and account requirements](https://dev.meta.ai/help/accounts-and-login/sign-up)
- [Meta Model API Terms of Service](https://dev.meta.ai/legal/terms-of-service)
- [Meta Model API Acceptable Use Policy](https://dev.meta.ai/legal/acceptable-use-policy)


### Verification evidence — OpenAI SIWC and Meta guard slice (2026-12-06)

- Tested source commit: `a5efbc42b8c26ee308c2c317fd5455401ec0fa25`.
- GitHub Actions run: [47573129948](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47573129948) — overall SUCCESS.
- L1: **910/910 PASS**, 0 failures. This includes PACC-G0-052/053 (OpenAI SIWC distinction and no remote credential persistence) and PACC-G0-054/055 (Meta product distinction and written-authorization deny-before-write).
- L2: NOT REQUIRED by the impact planner.
- L3: PASS (GitHub lifecycle and Workbench merge-transaction API E2E).
- L4: SKIPPED by change-impact selection; no browser/device/preview acceptance is claimed.
- Installation-freeze status job: SUCCESS; no dependency installation was attempted.
- Current branch head is `52448ad92ad7dc29479026ee250b5d511cacf5b4`; commits after the tested SHA only corrected/extended provider-matrix documentation, not worker.js or tests. Therefore code/test evidence applies to the tested source SHA; latest docs head itself has not received a separate Actions run.
- PR #721 remains Draft and based on `feat/provider-account-g0-20261206`; no merge to main or production deployment occurred.
- SIWC OIDC/local runtime and Meta API integration are still NOT IMPLEMENTED. These tests prove only capability boundaries and fail-closed guards, not real provider authentication or account acceptance.


### Google Gemini authorization correction handoff — 2026-12-06

The earlier claim that Google Gemini Developer API supports third-party user OAuth was incorrect. The referenced OAuth page was for Gemini cryptocurrency exchange. Google Gemini Developer API uses AI Studio API Keys; Gemini CLI Google-account OAuth is for Gemini Code Assist and Google's own terms prohibit third-party software/tools/services from accessing that backend with the CLI OAuth. Keep this OAuth path prohibited. Vertex AI ADC is a separate Google Cloud API surface; user ADC remains in user-controlled Local Runtime, and GCP project/IAM/billing apply. PR #721 Worker now rejects `google_gemini_cli_oauth` and cloud-stored `google_vertex_ai_adc`; PACC-G0-056/057 were added. Latest Actions verification is pending. Do not mark the new tests accepted until exact-SHA workflow logs are checked.


### Google Gemini policy correction — verified code/test evidence (2026-12-06)

- PR #721 code/test SHA: `01ad177d764376d009bce61f8fe8329e9519a59a`.
- Run [47576252627](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576252627): L1 912/912 PASS; PACC-G0-050/056/057 PASS; L2 NOT REQUIRED; L3 PASS (GitHub lifecycle and Workbench merge transaction E2E); L4 SKIPPED; installation freeze SUCCESS.
- Main SHA remained unchanged; disposable E2E refs were cleaned. No live Google OAuth/Vertex credential, Cloudflare resource or production deployment was exercised.
- Current PR #721 HEAD has three subsequent docs-only commits; Worker and test blobs are unchanged from the tested SHA. The latest docs-only head has no separate Actions run.
- Google Gemini CLI OAuth is prohibited for third-party tools/services; Gemini Developer API Key remains supported; Vertex AI user ADC is Local-Runtime-only until transport exists. Overall G0 remains OPEN.


### Cerebras Inference adapter handoff — 2026-12-06

- Current tested code/test SHA: `d8113260b183fe43573f3938761bff5620e5b7d0`.
- Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628): L1 915/915 PASS (including PACC-G0-050/056/057/058/059 and PACC-UI-010), L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS.
- Cerebras is the tenth API-Key adapter and an inference platform, not a distinct model-owning brand. Official endpoint/auth/model-list verified from docs; Cerebras-specific `max_completion_tokens` mapping is implemented. Current Gateway surface is text chat/model discovery only; function calling, streaming and multimodal are not exposed.
- Keys remain user-owned, encrypted and owner-scoped. No live Cerebras key/model call; real account acceptance remains open.
- L3 disposable GitHub refs cleaned; main SHA unchanged. No main merge or production deployment.


### Z.ai / GLM Developer API candidate — 2026-12-06

Z.ai Standard API Key is a documented general API credential; official Quick Start uses Bearer auth and `https://api.z.ai/api/paas/v4/chat/completions`. The current Terms of Use and Additional API Services Terms explicitly permit integration into customer applications/downstream systems for End Users, while requiring end-user agreements, user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official OpenAPI currently does not document a `GET /models` operation, but ProviderAccount verification currently expects model-list discovery. Do not assume an undocumented endpoint or silently bill a user during verification. Z.ai is a strong next direct model-brand API candidate, but remains unimplemented pending a no-surprise-billing verification/manual model selection design and confirmation that product End User obligations are covered. Full source and status are in `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Cerebras first-run failure triage and correction — 2026-12-06

Run [47576877803](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576877803) initially failed L1 with three assertion failures. Full log review established these were test expectations, not production-code regressions:

1. **PACC-G0-059:** the cross-user lookup intentionally masks account existence and returns `ACCOUNT_NOT_VERIFIED_OR_REVOKED`; the new test incorrectly expected `ACCOUNT_NOT_FOUND`. The test now asserts the privacy-preserving masked error and verifies no second Provider request occurs.
2. **PACC-UI-001:** the test expected the obsolete UI copy `当前仅实现官方 API Key`; the current UI correctly says `当前接入以用户自有官方 API Key 为主`. The assertion was updated.
3. **PACC-UI-009:** the same stale copy expectation remained in the SIWC settings test; it was updated to assert the current API-Key wording and the explicit Google Gemini Developer API Key vs Google AI Pro/Ultra subscription boundary.

The UI copy also now accurately explains that Gemini CLI Google-account OAuth cannot be reused by third-party tools and Vertex user ADC must remain in Local Runtime. The cross-user authorization behavior was not weakened.

**Corrected verification:** code/test SHA `d8113260b183fe43573f3938761bff5620e5b7d0`, Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628), L1 915/915 PASS and L3 PASS. The subsequent latest PR docs HEAD `57641184561232d63181abf806f8c5fb1086ab29` was also tested by Run [47578459033](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47578459033), L1 915/915 PASS and L3 PASS. No code change was made to weaken the security checks.


### Z.ai / GLM implementation hold — 2026-12-06

Z.ai Standard API Additional Terms grant downstream application integration but separately prohibit any employment for decision-making activities. This may conflict with AgentOS planning, tool selection, orchestration and review. Keep Z.ai disabled and unimplemented until written clarification/authorization expressly covers these agentic uses. No Z.ai provider code or UI is enabled in the current branch. Official OpenAPI lacks GET /models; any future chat-probe verification may incur charges and must require explicit consent. Coding Plan keys/endpoints remain separate. See `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.

### Superseding exact-SHA verification snapshot — 2026-12-06

This snapshot supersedes older Google/Cerebras code-test references above; historical runs remain historical evidence.

- **Code/test SHA:** `2766aa5e17a151f50ee239eb91d923b15c0a1121`.
- **Actions Run:** [47578983456](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47578983456) — overall SUCCESS; run head SHA exactly matches the code/test SHA.
- **L1:** 915 tests passed, 0 failed. The complete impact-selected L1 set ran; PACC-G0-050/051/052/053/054/055/056/057/058/059 and PACC-UI-010 passed.
- **L2:** NOT REQUIRED by the impact plan; do not count as passed.
- **L3:** PASS. GitHub branch/PR lifecycle E2E and Workbench merge transaction GitHub API E2E passed. Logs show disposable branches/PRs and merge refs cleaned; concurrent-base CAS protection passed; main SHA remained unchanged.
- **L4:** SKIPPED by impact selection; no browser/device/real Cloudflare Preview acceptance is claimed.
- **Installation freeze:** SUCCESS; no dependencies or browsers installed.
- Subsequent commits after this run are documentation-only. The compare from code/test SHA `2766aa5...` to the current PR head shows changes only in `ACCEPTANCE.md`, `DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md`, `PROJECT-MEMORY.md`, and `PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md`; `worker.js`, frontend and tests are unchanged. The latest docs-only head itself has not received a separate Actions run.
- **Acceptance boundary:** Google Gemini CLI OAuth remains prohibited; Gemini Developer API Key remains supported; Vertex AI user ADC remains Local-Runtime-only. Cerebras adapter remains code/Mock accepted only, with no live account request. OpenAI SIWC Local Runtime, Meta written authorization, real Provider credentials, and full G0 acceptance remain open. PR #721 remains Draft; no main merge or production deployment.

### Superseding exact-SHA verification snapshot — 2026-12-06

This snapshot supersedes the earlier `2766aa5...` verification snapshot for the current ProviderAccount code.

- **Code/test SHA:** `527f3682712a6aec4831d00e4cc9eccc334b87e1`.
- **Actions Run:** [47579368661](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579368661) — overall SUCCESS; run head SHA exactly matches the code/test SHA.
- **L1:** 915 tests passed, 0 failed. PACC-G0-050/051/052/053/054/055/056/057/058/059 and PACC-UI-010 passed.
- **L2:** NOT REQUIRED by impact selection.
- **L3:** PASS. GitHub lifecycle and Workbench merge transaction GitHub API E2E passed; disposable refs were cleaned, concurrent-base CAS protection passed, and main SHA remained unchanged.
- **L4:** SKIPPED by impact selection; no browser/device/real Cloudflare preview acceptance is claimed.
- **Installation freeze:** SUCCESS; no dependencies/browsers installed.
- Subsequent commits are documentation-only. The compare from this code/test SHA to the current PR head shows changes only in the Provider authorization matrix and acceptance/handoff/memory records; `worker.js`, frontend and tests are unchanged. The docs-only head itself has not received a separate Actions run.
- **Acceptance boundary:** Google Gemini CLI OAuth remains prohibited; Gemini Developer API Key remains supported; Vertex AI user ADC remains Local-Runtime-only. Cerebras has API-Key adapter code and Mock verification only; no live account request. OpenAI SIWC Local Runtime, Meta written authorization, Z.ai agentic-terms clarification, Perplexity/Together/Fireworks/Moonshot hosted-BYOK terms clarification, real Provider credentials and full G0 acceptance remain open. PR #721 remains Draft; no main merge or production deployment.


## 2026-12-06 — G0 continuation handoff

- Current G0 working branch: `feat/provider-g0-gateway-guard-20261206` (PR #721, Draft, stacked on PR #679).
- Latest exact code/test SHA: `b24b99b8730b2aa8b0b316be31e650ae2b20d381`.
- Run [47597914058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47597914058): SUCCESS; L1 917/917 PASS; L2 NOT REQUIRED; L3/L4 SKIPPED.
- First UEAP slice: correlation ID + distinct Agent run IDs across the current three-provider AI Team and Provider model audit chain. State: IMPLEMENTED_NOT_INTEGRATED.
- Next work must continue with server-derived project/task/resource scope and Policy Decision, then propagate UEAP through Web Chat, Feishu, Code Assist/auto-repair, translation, Dify, scheduled and connector paths; connect Local Runtime approvalRef to common approval/audit events; unify Evidence Ledger and high-impact fail-closed behavior.
- Do not merge main or deploy production. Before additional changes, inspect current PR #721/#679/#951/#952/#953/#978 heads and any dependent branch movement. Preserve the two fixed failed-run test-order records; do not blindly rerun them.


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


## 2026-12-06 — Workbench tool-policy audit, batch 1 (PR #721)

- Static review found a concrete scope gap in `codeWorkbenchBranchRejectFileUnlocked`: unlike save and merge, it checked repository/path/task identity but did not reload the owner-scoped task Manifest or require both the rejected destination and rename source to belong to `allowed_paths` before reading/writing GitHub content.
- The Worker now requires a valid server task ID, reloads the task through owner/repository/task-scoped `codeTaskLoad`, validates the stored owner/repository/task identity and normalized Manifest, and rejects any out-of-scope destination or previous path before GitHub access.
- Regression test `WB-TOOL-SCOPE-REJECT-001` covers an out-of-scope target, an out-of-scope rename source, and an allowed in-scope review; it asserts zero GitHub reads/writes and zero completion-audit writes on denial.
- This is one repaired Workbench path, not a complete tool-policy audit. Remaining inventory includes every Workbench API route, project/repository selection, task/ref binding, preview/verification dispatch, auto-repair, rollback/discard, merge and any direct helper/route bypass. Item 3 remains OPEN pending adversarial route-by-route verification and exact-head test evidence.
- No main merge, production deployment, Cloudflare resource mutation or secret change.


## 2026-12-06 — Workbench 工具策略审计 batch 2（仍 OPEN）

- 当前 PR #721 Draft head / code-test SHA：`2afa4d44d592e314d197413804d072e4388d4a73`；Actions Run [47659760781](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47659760781) SUCCESS，L1 929/929 PASS，L2 NOT REQUIRED，L3/L4 SKIPPED。未合并 main，未部署生产。
- 修复 `codeAutoDebugRepair` 的授权顺序：先执行 owner/repo/path guard，再加载并核对服务端任务 owner/repo/task_id 与 Manifest allowed_paths，再确认活动临时分支仍绑定同一 task_id，最后才读取 GitHub 文件。P2-AUTO-012 覆盖越界路径和错误活动分支，两种拒绝都要求 GitHub 文件读取数为 0。
- 共享项目上下文是 repo 级 KV：`codeProjectContextUpdate` / `codeProjectContextClear` 现在在 helper 边界执行 CODE_OWNER 校验；路由显式传入认证 user。P2-PERM-019 覆盖非 owner 零 KV 读写及 owner 正常更新/清空。
- 发现并封堵直接 helper 绕过：`codeProject` 曾在后续文件写入权限检查前直接覆盖 repo 级 `code:project-context:`。现在在任务创建、文件树读取、项目全景生成和共享 KV 写入前执行 owner guard；P2-PERM-020 验证顺序。
- 测试失败均已按日志修正测试 harness，没有放宽产品授权：Run 47658582916 暴露 runtime harness 缺少活动分支依赖；Run 47659342318 暴露 project-context CRUD harness 缺少 owner guard；Run 47659642819 暴露 codeProject harness 缺少 owner guard。最终精确 SHA Run 47659760781 通过 929/929。
- **Workbench 第三项仍 OPEN**：本批只核实并整改上述路径，不代表全 Workbench 工具策略已完成。尚需完成所有路由/内部 helper 清单、每个动作的服务端 policy decision/审计覆盖、task/ref/path/network-host 资源范围、默认拒绝和绕过矩阵，以及适用的 L3/L4/真实运行时验证。PR #721 仍 Draft。

**下一批执行入口**：继续从 Workbench handler/helper inventory 入手，按 route → service helper → GitHub/KV/Provider side effect 绘制调用图；先找出未走 owner/task/Manifest/policy gate 的真实路径，再做单点修复与零副作用拒绝测试。不要重复本批已核销的 auto-repair 读取顺序、共享 context helper owner gate 和 codeProject 直接写入入口。

## 2026-12-06 — Workbench tool-policy audit batch 3 handoff (PR #721; still OPEN)

- PR #721 is still Draft/open on `feat/provider-g0-gateway-guard-20261206`. Code/test SHA before these docs-only commits: `1a3a1496393e5dd397f89c5f79be6262db6a3293`.
- Auto-repair now checks persisted checkpoint version/branch/base_ref/base_sha against the server Manifest and active branch before GitHub reads or model calls. P2-AUTO-012 consolidates duplicate IDs and tests 14 denial cases plus an allowed positive control.
- AI completion now binds the file path and Provider call to the server-owned task ID, exact owner/repo/task record, immutable allowed_paths and matching checkpoint. A caller-supplied task_id is only checked for equality; it is not used as authority. P2-COMPLETE-007/008 cover out-of-scope path, forged task, wrong owner and checkpoint drift; P2-COMPLETE-003 covers traversal/protected paths.
- Isolated dynamic harness against the current Worker source: 8 completion tests PASS and P2-AUTO-012 PASS. This is not official Node L1 evidence. Run 47659760781 is for the earlier SHA 2afa4d4 and must not be reused for current code. Current SHA 1a3a149 has no retrievable PR-event Actions run: L1 PENDING; L2 NOT DETERMINED; L3/L4 NOT RUN.
- First-pass route scan found 35 literal method/path matches but did not include compound-method routes or all internal helper entrypoints; do not treat it as the final denominator.
- Next work: continue handler → helper → side-effect mapping and adversarial checks for project/task selection, file read/write, branch create/diff/preview/merge/discard, verify/deploy/retry/cancel/refresh/logs, rollback, confirm/approval, auto-repair, completion, context/memory, and direct helper paths. Keep item 3 OPEN until every applicable operation has code evidence, denial/positive tests, audit linkage and appropriate L1-L4 evidence.
- No main merge, production deployment, Cloudflare resource mutation or Secret change.
