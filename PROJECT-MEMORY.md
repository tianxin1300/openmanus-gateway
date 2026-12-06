# 🚨 永久协作规则：GitHub Connector 与受控 Workflow Relay（必须遵守）

> **当前架构不变量（2026-12-06）**：聚合体支持两种并行 Provider 接入路径——(1) Provider 官方明确支持的账户授权协议；(2) 用户自有、官方 API Key。两者统一纳入用户隔离的 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在真实授权、模型能力和额度范围内统一调度。API Key 不会被 OAuth 替代，OAuth 也不能被 API Key-only 实现冒充；网页订阅不等于 API 权益。没有官方依据的授权方式标记 unsupported，禁止模拟登录或复用 Cookie/session。本文若记录单一接入方式或环境级 Key，只描述相应历史/当前代码切片，不代表最终架构或已验收。权威定义：[双接入架构基准](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。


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

# PROJECT-MEMORY
## Cloudflare Actions 权限：**已授权**
> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。工作流位置、用途和作用范围统一见 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](./CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。


## ProviderAccount G0 第二批执行状态（2026-12-06）

- PR #679 是 ProviderAccount 第一批基础实现，Draft、未合并；PR #721 是 G0 第二批 Draft，base 为 `feat/provider-account-g0-20261206`。当前已验收代码/测试 SHA：`4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`，test-project Run `47565009388`；文档提交可晚于此代码/测试 SHA。
- 已实现 owner-scoped service binding API：`/api/provider-account-bindings/feishu_agent`、`cron_issue_agent`、`image_generation`、`audio_transcription`。PUT/GET/DELETE 均由 Bearer 用户确定 owner；只存 account ID/model/fallback ID，不存凭据；绑定时验证账户归属、active/verified/未过期状态及模型 allowlist。图像服务仅允许 OpenAI GPT Image 模型；转写服务仅允许 OpenAI `gpt-transcribe` 或 Groq `whisper-large-v3(-turbo)`，不支持的 Provider/model 组合在绑定写入与读取时均拒绝。
- Feishu 复用已合并 PR #389 的 open_id→user_id 映射；`fsAgentRun`、内部 `fsAsk` 和管理诊断均加载 `feishu_agent` 绑定，无绑定即拒绝。Cron Issue Agent 先读取自己的 `cron_issue_agent` 绑定，再发带 account/model/task/agent/fallback 的 Model Gateway 请求；缺绑定时在 claim Issue 前退出。Worker 在每次 `omcron_` 模型请求中重新验证 account/model/fallback/agent/task 与服务端绑定一致，防止请求体换绑。自动化令牌只允许 GET 自身 Cron 绑定和 POST `/v1/chat/completions`，不能写绑定、读其他 service 或调用工具。
- Provider 验证保存模型 allowlist，Model Gateway 拒绝未在验证列表中的模型；credential rotation 清空旧模型列表并要求重新验证。设置页已支持 API Key 账户添加、官方验证、撤销、轮换密钥、可选本地授权截止时间，以及 Feishu/Cron/图像/转写服务账户和模型绑定。轮换后自动重新验证；密钥输入使用 password 控件、提交后清空、不写浏览器存储。过期授权在 Provider 验证出站请求前即拒绝；已撤销 grant 即使元数据状态不一致也不能被验证或轮换重新激活。
- 多模态适配器：`/api/generate/image` 从当前用户的 `image_generation` 服务绑定读取 OpenAI GPT Image 账户与模型，调用官方 Images API，返回 base64 data URL；`/api/transcribe` 从当前用户的 `audio_transcription` 绑定读取 OpenAI/Groq 账户与模型，使用 multipart 上传到官方转写端点。两者均校验模型能力、写入调用审计、不接受客户端覆盖 account/user/model、不回退共享环境密钥。转写只接受 OpenAI/Groq 支持的音频 MIME allowlist，超过 20 MiB 或不支持格式在 Provider 出站请求前拒绝。未列入 allowlist 的其他 Provider 多模态能力仍明确拒绝。
- Dify/n8n 的 `AGENT_TOOL_KEY` 是固定 `AGENT_USER` 的 tool-only 服务身份，不能调用 `/v1/chat/completions` 或 `/api/agent/chat`。该服务身份调用 `/api/translate` 时只走独立机器翻译，不能借用固定 `AGENT_USER` 的 ProviderAccount；普通用户翻译仍要求自己的已验证账户。Dify LLM 仍在外部 Dify runtime，`DIFY_APP_KEY` 仍是共享集成密钥；动态 Dify 最终用户→ProviderAccount 授权尚未实现。Connector API 仍是普通用户 Bearer 作用域的数据/工具路由，服务 key/Cron token 不能冒充 connector 用户。
- 当前精确验收：L1 **891/891 PASS**，0 fail/0 skipped；Secret Canary PASS；L2 **NOT REQUIRED**；L3 GitHub lifecycle + Workbench merge transaction **PASS**；L4 **SKIPPED**。Run `47565009388`，head SHA `4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`。L3 disposable branches/PR 与 Worker merge refs 均已清理，main SHA 未变化。测试使用 Mock KV/Provider HTTP，不代表真实 Provider 凭据 smoke；未运行浏览器/设备矩阵或隔离 Pages Preview。
- PR #721 仍为 Draft、未合并 main、未部署生产、未修改 Cloudflare 资源。G0 第二批仍未整体核销；OAuth/scope/订阅权益、Dify 动态用户绑定、其他 Provider 多模态适配器、真实 Provider/Feishu/Cron smoke、移动端真实设备验收仍开放。Workbench 第三项工具策略审计仍独立 OPEN。
## 项目与协作约定
- 仓库：tianxin1300/openmanus-gateway（项目名：聚合体）。
- 主线目标：按已约定的 14 项阶段目标推进 AI 驱动的多项目开发、管理、验证与交付工作台。
- 每个新任务/分支先读本文件和相关验收文档；先扫仓库现有实现，再决定是否补充，避免重复造轮子。
- 所有 PR/分支（包括 Draft、关闭、冻结项）都是功能素材，必须参与全局查重和差异审计。PR 状态不等于功能价值：main 已有的去重，main 缺失且依赖完整的独有功能提取整合并验证；不得整包覆盖未经核验的历史。
- 不部署生产，除非用户明确授权。合并 main 不等于授权生产部署。
- 不擅自修改无关 UI；不重复安装浏览器；谨慎改 worker.js，尤其避免任务循环与重复 Actions 消耗。
- SearXNG 已被用户淘汰。搜索能力方向是复用项目现有 Search Pool，不要重新引入 SearXNG。

## 本轮清理进度（2026-11-30）
### main 任务生命周期与 task_id 链整合（2026-11-30）

- 已从 #175 / #210 的素材中核对并整合任务身份链；PR #175、#210 保持 Draft 状态，没有解冻或合并 PR。
- main 具备 task- 前缀任务 ID 生成/校验、对话任务身份、编辑重试新 ID、pending/确认/提交历史关联、临时分支绑定、legacy branch 补链、逐文件审核/保存/预览/合并/丢弃审计、verify/deploy/both 共享上下文、父任务与 Pages/Worker 子任务关联、run-index 与 durable task record 持久化。
- 新增 GET /api/code/tasks，按认证用户与授权 repo 隔离读取 task record，并在查询时刷新待完成 Pages Preview 的运行元数据。
- 修复 /api/code/both 路由此前只传 ref、丢失 repo/task_id 的问题；现在转发 repo/ref/task_id。前端同时启动请求携带当前工作台任务 ID。生产 Pages 与 Pages+Worker 入口仍只允许 main。
- 主线最近完整验证：test-project Run 46490827960，代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971，408/408 Node tests pass、0 fail、0 skipped，Build checks pass；main 随后 ref 14cf5520... 是 diag-report 自动记录提交。
- 同一 run 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；Cloudflare Runtime、真实预览和设备验收不能标为通过。
- 本批代码相关提交：0eac7983、ca401f43、fb56c55c、c1e61f84、6bd94b7f、141baec4、d7a82fdd、86544965、71712523、fcdf89ea。

### PR #32 冻结素材审计（2026-11-30）

- PR #32 当前 closed + Draft，保持原状态，不重开、不合并。
- 已对照其全部 16 个改动文件：501 个 Worker 函数名在 main 全部存在；PR #32 的 49 个工作台 Node 测试名称在 main 全部存在，main 扩展为 56 项；PR #32 的 10 个 Playwright 场景在 main 全部存在，main 扩展为 13 项。
- branch preview workflow、middleware、Playwright config、Cloudflare Runtime E2E scripts、Workbench acceptance/UI tests 均已存在于 main；部分文件是 main 的增强版本。没有发现需要整支搬运的独有功能。
- 唯一重要触发差异：workbench-cloudflare-e2e.yml 在 commit 2b1aff9 被明确改为 workflow_dispatch 手动触发，以免每个 PR 重复创建/清理 Cloudflare 资源；保留此手动触发边界，不擅自恢复 pull_request 自动触发。
- PR #175、#210 继续保持 Draft；#175 的 RUN-LIFECYCLE-01～22 已在 main，#210 的 task_id workflow binding 已在 main。

### 已合并并验证
- PR #59：个人资料显示当前登录令牌。合并提交 `c87ccee8e9b30f11483f20f566cd27a26857e5a1`；合并后 test-project run `46326218145` 成功。
- PR #58：Cron Issue Agent。合并提交 `b50ca6c7df09c42de23ff183473a2e0ac47f7b3b`；合并后 test-project run `46326680292` 成功。
- PR #58 使用现有 codeLLM() 模型轮换，不维护第二套模型列表；单次模型请求 60 秒上限，全部限流/超时后 Issue 回到 bot:ready，等待下一轮。
- PR #105：Cron Issue Agent 队列选择修复。已将其 4 个差异文件安全移植到当时 main（移植前确认这些文件在 PR #58 base 与 main 中 blob 完全一致）；合并提交 `3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1`；合并后 test-project run `46327392127` 成功。
- PR #58 已合并不代表长期自动化令牌功能已合并或真实 Cron 端到端已验收。
- PR #82：就医伴侣独立 Worker Preview 工作流。合并提交 `ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424`；合并后 test-project run `46327076334` 成功。Preview 使用独立 KV/DO 配置，不部署生产。

### 仍待处理
- PR #60：独立长期自动化令牌。仍为 Draft；依赖 PR #59 的旧分支作为 base。其原始 head `45a2294beb5c8601f452f583345e55c5dc69ae58` 的 test-project 曾成功。修复预览清理对 GitHub 422（Reference does not exist）的判断后，commit `ad3ff4954f12524270066e3e860bf9dbe303338a` 的隔离 Worker + Pages Preview run `46326930547` 全部通过；自动修复真实故障烟测步骤仍为 skipped。直接改 base 到当前 main 会出现冲突/额外删除；需安全重放 PR60 对 worker.js、测试、package.json 等文件的增量后再合并。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 去重与冻结规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后只保留一套，不要同时维护两套重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后只保留一套。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：保持 Draft 状态不影响功能整合资格。其所有代码、测试和其他文件都必须参与素材审计；RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心及测试标识已在 main，已覆盖部分不重复搬运，但不得据此推断其余改动没有独有价值。逐文件比较后，main 缺失的独有功能仍应提取并验证。
- #32：历史冻结项，不解冻/重开；其代码仍作为功能素材参与全局对比，只有确认 main 缺少且依赖完整的独有功能才移植。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次合并后核对 main commit 和 test-project 结果，再继续。
2. 解决 #60 与当前 main 的分支历史/差异问题，保留其独立自动化令牌设计；不覆盖 main 上后续文件。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 重复测试与文档去重后再合并；冻结项保持冻结。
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
- PR #175 继续保持 Draft/冻结、无提交变更；其 task lineage 核心已在 main，不再重复整支移植。#111/#114/#210 相关 task lineage 也不重复搬运。
- #148/#153/#157/#165/#167/#170 的分支 head 相对 main 无独有提交；#141/#144 的主要能力已在 main。#136 的旧 mobile preview spec 有多个当前 UI 不存在的 selector，不移植；其独立浏览器 workflow 与现有 test-project 预览链重复。#132 带 SearXNG UI 痕迹，不移植；main 使用既有 Search Pool。
- 发现历史取消运行遗留分支 `e2e-workbench-runtime-46208325955`（run `46208325955` cancelled、无 PR 引用）。当前 connector 没有删除 ref 的写操作；需通过有权限的 GitHub ref 删除操作清理。
- Pages Preview/Playwright 和实体 iPhone/iPad 仍未由本批 push run 验收；无生产部署。

- 文档同步 commit `bfae4ce719cf02ef8f1302d3d79d22d9a24e7dd6` 仅更新三份项目记录，是当前 main HEAD；代码验证 SHA 仍分别为 Runtime `01b0f83084d8f0dc696e647b26478e0146433ade` 和 Node/Build `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。


## 2026-12-01 记忆纠偏：所有分支都参与功能素材整合

- 最高优先级规则：Draft、冻结、关闭状态均不构成功能排除条件。所有 PR/分支都要进入素材清单；先按当前 base/head 和逐文件 patch 对照 main，再决定已覆盖、独有可整合、依赖未满足、重复或有风险。
- “不解冻/不重开 PR”不等于“不合并其功能”；“不整支合并”也不等于“排除其独有代码”。成熟且通过验证的功能应进入 main，重复部分不搬运。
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
3. 检查所有相关 PR/分支：比较文件差异与提交关系，识别可复用实现、重复实现、冲突和冻结项；不重复合并同一改动。
4. 只补真实缺口：仅对证据证明缺失或不符合验收条件的部分做最小修改，不为了“推进”而增加重复功能。
5. 测试通过即合并：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读日志、修复后复验。验收通过后立即合并进 main，不继续围绕已完成项打转，不把已通过事项留作 Draft/待合并堆积。
6. 更新交接文档：合并后核对 main 的合并提交和状态，将完成清单、证据链接、未完成项及下一项同步到权威文档。

**记录原则：** `ACCEPTANCE.md` 是逐项完成状态与验收证据的唯一权威清单；其他 Markdown 保留本规则，并链接/引用权威清单，不另造互相冲突的进度表。历史记录不删除，但必须用最新带 SHA 的验收记录明确覆盖旧的“待验收/未合并”状态。冻结 PR 不因本规则自动解冻；合并前仍须核对范围、最新 head 和测试结果。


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

## 2026-12-03 战略方向同步（补充，不覆盖历史验收记录）

聚合体长期定位调整为 **Agent 世界的 Git + GitHub Protocol Layer**：让不同开发者、模型和 Runtime 的 Agent 能被描述、发现、授权、调用、协作与验证。执行原则是 **短期做标准、中期做协作、长期形成开放 Agent Network**，而不是先建 Agent 商店。

五阶段路线与验收门槛以 [AGENT-INFRASTRUCTURE-ROADMAP.md](./AGENT-INFRASTRUCTURE-ROADMAP.md) 为统一规划来源：
1. Agent Manifest 与 Capability Schema：统一身份、版本、能力、权限、输入输出和 Runtime 描述。
2. Agent Registry：先做注册、版本与能力发现，不做 Marketplace。
3. Agent-to-Agent：打通跨实现身份识别、授权、任务调用、生命周期、交接和结构化结果。
4. Agent Scheduler：在真实 A2A 交接成立后再做依赖规划、资源分配、并发与恢复。
5. Agent Network 生态：最后再评估发布市场、信誉、跨组织和商业化。

**ACP（Agent Collaboration Protocol）暂定为聚合体协作协议工作名称，不视为已发布标准。** 先调研并兼容现有协议与数据模型，再决定哪些跨 Agent 身份、能力、授权、任务生命周期和信任治理缺口值得由 ACP 定义；不得仅定义消息 JSON 就宣称互操作完成。

验收必须包含至少两个独立实现、不同模型或不同 Runtime 的 Agent，通过公开协议完成授权后的真实任务交接。聚合体内部两个自有 Agent 互调只能算内部集成测试。Marketplace、10,000 注册 Agent 和高并发规模化均为长期目标，不是当前阶段的功能承诺。

将“先标准、再协作、后网络生态”作为长期战略记忆；不得提前开发 Marketplace，不把注册 Agent 数量等同并发执行量，不强制外部 Agent 使用聚合体模型或 Runtime。所有路线调整必须复用已有实现并遵循历史验收→main/PR 对照→最小缺口→测试→合并→交接。


---

## 2026-12-03 战略纠偏：AI Team 是主产品，Agent Infrastructure 是长期底座

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 AI Team Orchestrator：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

当前路线：P0 收尾现有 AgentOS/Workbench 与既有承诺；P1 盘点现有连接器并验证官方 OAuth/API Key/本地 CLI 或 Runtime 接入；P2 做至少两个不同模型或 Agent/Runtime 的真实协作闭环；P3 补团队记忆、权限、审计、取消、恢复、成本和人工审批；P4 抽象 Manifest/Capability/互操作协议；P5 再评估 Registry、开放网络和 Marketplace。

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

新对话默认继承本战略主次关系，禁止再次把 Agent Infrastructure 五阶段误判为近期主产品。

统一主路线图：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)。Agent Infrastructure 文档仅描述长期底层演进，不得反向覆盖 AI Team 主线。规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


## 2026-12-03 产品记忆补充：Tool Hub

聚合体 AI Team 配套建设 **Tool Hub（开源工具中心）**，用于发现、下载、安装、连接、授权、启停、升级和卸载团队工具。它是 AI Team 的工具供给与治理层，不是先行建设的 Agent Marketplace。必须复用仓库已有 MCP/Connector/Tool Registry/权限/Runtime 能力，先完成 H0 盘点再实现。

永久边界：下载不等于信任；安装不等于授权；连接成功不等于允许所有 Agent 调用。目录条目要标注来源、许可证、版本、兼容性、依赖和权限；默认拒绝、最小权限、隔离执行、凭据安全注入、可撤权/卸载/回滚；高风险写入、删除、Shell、部署和外部副作用需要审批。不得因“开源”或进入目录而自动信任任意代码。

唯一详细路线与验收标准：[TOOL-HUB-ROADMAP.md](./TOOL-HUB-ROADMAP.md)。当前仅为规划，H0 盘点及 H1-H3 均未验收。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

本文件涉及的产品/技术/验收内容统一服从 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的八大模块与分阶段路线：AI Team Orchestrator、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。AI Team Orchestrator 是当前产品主线；Agent Infrastructure 是由真实协作需求驱动的长期底层演进方向。

**状态纪律：** 核心架构属于目标规划，不代表相关功能已经实现或验收；各模块现状必须以 main 代码、测试、真实运行和 SHA/Actions 证据核实。安全治理从 P0 起横切所有模块。优先查历史验收、main 与现有 PR/分支，再补真实缺口；通过的改动及时合并，不重复造轮子，不改变 Workbench 14 项及既有硬约束分母。


---

## 2026-12-03 — 核心能力 H0 合并状态

- PR #377 已合并：共享认知上下文 `agentContextBuild()` 进入 main；PR #371 为 superseded，不独立搬运。
- PR #385 已合并：`fsToolPolicyCheck()` 与 `AGENT_TOOL_CAPABILITIES` 进入 main；最新 head Run `46999065895` required steps 全部成功，merge SHA `48baf5f27e503c0c17d0d221f81226b7070b38c3`。
- main 已具备工具调用 API/能力门禁，但不等于通用 Tool Hub 目录、安装器、连接管理与 Agent Registry 已实现。
- 当前路线仍以 AI Team Orchestrator 为主线；先完成 H0 全局去重盘点，再开展最小双 Agent/Runtime 协作闭环。不得重复搬运 #377/#385 已合并能力。


---

## 2026-12-03 — H0 开放 PR 去重与待办

- 已确认合并并复用：#377、#385、#389、#387、#298、#314、#367、#376、#333、#208、#32；#371 被 #377 替代。不得重复搬运。
- #355 旧分支的 Worker/UI 以 `task_manifest` 对象为请求契约，而 main 当前 API 使用 `task_objective` + `allowed_paths`；后端 Manifest 已由 #367 合并，当前真正待补是 UI 显式确认目标/路径，需按 main 契约最小实现。
- #319 仍 Draft，77 ahead / 54 behind；secret-canary scanner 与测试已由 #333 等进入 main，但 #319 最新 head 的全链路硬约束 #7 尚未完成核销，禁止整包合并或标记通过。
- #361 Owner-only production deploy gate 尚未进入 main，2 ahead / 36 behind，验证 pending；后续先基于最新 main 审查，不触发生产部署。
- #363 是 Draft 只读健康诊断；#328/#324/#296 是明显落后的文档 PR。只提取仍有效且未记录的证据，不覆盖当前权威文档。
- H0 初盘/去重记录见 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md)；当前主线仍是 AI Team Orchestrator。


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

**下一步：** 待授权关闭冻结后，经 relay 调度 test-project / verify-project 复跑远程 818 项 Node 测试 + build + 四设备 Playwright，通过后再评估 PR #415 合并；在此之前不把冻结态标记为验收通过，不合并、不改 main、不部署生产。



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

PR #399 的历史红叉 47368872814 属于旧 SHA e3e97bad，已被后续提交覆盖。当前 head 1bb79749be402d4cab17a512ac4256078f405dce 的 Run 47384651827 已 success：L1/L2 PASS、L4 按非 UI 变更范围 SKIPPED；L3 Run 47383956951 在 SHA b2955737f4fec307bacc7ca887fe486733ea4b1f 上 PASS，之后到当前 head 的提交只调整测试、不改 worker.js，故 L3 证据仍适用。Build 未执行。PR #399 保持 Draft；第三项尚未完成，不得提前核销。PR #403 当前 head Run 47351840402 已成功；PR #418、#415 已合并，旧失败属于历史提交。


### Evidence precision note — PR #399 current validation

Run 47384651827 on code/test SHA 1bb79749be402d4cab17a512ac4256078f405dce executed 879 Node tests: **L1 879/879 PASS**. Planner output had L2_FILES=[]; therefore **L2 was NOT_REQUIRED / not selected**, not a separately executed PASS. L3 Run 47383956951 passed on SHA b2955737f4fec307bacc7ca887fe486733ea4b1f; subsequent commits through 1bb7974 changed tests only, not worker.js, so that L3 evidence remains applicable to the Worker code. L4 was skipped because the change set did not include UI/device paths. PR #399 remains Draft and item 3 is not closed.


## 2026-12-04 PR #399 最新 PR-event 验收（覆盖此前旧状态快照）

- 当前完整 PR head `fc09177dcc1e8f9491b9c2fab405141a456c2625` 的 PR Run `47385447871` 已 success。
- L1：879/879 PASS。L2_FILES=[]，因此 L2 为 NOT_REQUIRED（未单独执行，不得写成 L2 PASS）。L3：GitHub 生命周期与 Worker 合并 API E2E PASS。L4：因本次变更不涉及 UI/设备路径而 SKIPPED。
- 本次 PR Run 未执行 Build、依赖安装、隔离 Preview 或 Worker 部署。
- 早先 workflow_dispatch Run `47384651827` 是当前 PR-event 运行前的 fallback 记录；它只证明 L1 879/879 PASS，L2 未选取，L3/L4 未运行。当前 PR-event Run `47385447871` 才是当前完整 head 的 L1/L3 证据。
- PR #399 仍为 Draft；Workbench 第三项工具策略审计尚未完整核销。不得将当前范围测试成功等同于第三项完整验收。


## 2026-12-06 — 最终架构映射与避免返工的执行基线

权威跨架构台账：[ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)。新任务先从台账核对历史已核销成果和 G0/G1/G2 缺口，不重复实现 PR #377 共享认知上下文、PR #389 Feishu 身份映射、PR #385 已合并 Capability/Dify 门禁、Workbench Manifest/task lineage、既有模型池和 Actions/Preview 验收机制。上述能力只在原证据范围内标记可复用；未接入统一 Execution Context、UEAP、Policy、Audit Core、Workflow 或 Observability 的部分必须作为集成缺口继续推进。不得把文档同步视为代码整改完成，不改变既有验收分母。PR #399 的出网执行层分支保持 Draft；Workbench 第三项仍未核销。


## 2026-12-06 产品核心认知更新：用户自有多品牌 AI 账户协作

聚合体的核心产品定位：用户登录/授权自己拥有或有权使用的不同品牌 AI 平台账户；聚合体在授权范围、Provider 条款和额度边界内，把这些 AI 组织成可分工、交接、互审、纠错和交付的团队。**不能把“多模型 API 路由”误当成“多品牌用户账户接入”，也不能把多个模型调用误当成真实多 Agent 协作。**

统一概念：Provider、ProviderAccount、AuthGrant、CredentialRef、Model、Agent、Runtime。账户归属由聚合体服务端认证身份决定；不信任请求体 user_id/account_id。逐 Provider 区分官方 OAuth/API、API Key、CLI/订阅认证和本地 Runtime；网页订阅不自动等于 API 权限。禁止抓取/复用 Cookie、网页会话或密码，禁止绕过供应商访问控制。凭据秘密只存受控 Secret/Credential Store，任务/事件只存非秘密引用。重要源码发现：Feishu fsUSeal() 在 FEISHU_TOKEN_KEY 缺失时回退明文，不能复用作 AI 凭据存储；新凭据层必须强制加密、密钥版本化并 fail-closed。

Orchestrator 必须在同一用户授权账户集合内选择和回退，保留账户/授权/模型/Agent/task/correlation 关联与额度归因；跨 Provider handoff 仅传递最小必要且经过权限裁剪的上下文。跨用户账户串用、撤销后调用、未授权 fallback 和秘密泄露均为默认拒绝。

权威映射位于 ARCHITECTURE-VERIFIED-GAP-REGISTER.md 第 9 节；产品/验收契约位于 ACCEPTANCE.md 的 COG-PROVIDER-ACCOUNT-TEAM-20261206-001。本次是认知同步，不表示账户生命周期或 AI Team 真实协作已实现/核销。不得改变 Workbench、AgentOS UCK、Audit Core 既有验收分母。


源码证据基线：PR #667 base/main commit 3cd5adc96314b7090d05c47539213338ee278361；worker.js blob SHA 98930ccf9d18c474d8570cf85fc7a44e64e7aa47。codeLLM() 约第 450 行使用环境级供应商 Key；fsLLMMsgs() 约第 8248 行使用全局模型计划；runWorkChat() 约第 9735 行是单 Agent 循环；Feishu fsUSeal() 约第 9326 行在 FEISHU_TOKEN_KEY 缺失时退回明文。后续 ProviderAccount 整改须先复核这些入口和调用者，不复制可明文降级的凭据存储实现。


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

## 永久产品认知：Provider Account 双接入（2026-12-06）

聚合体允许用户使用自己已有的不同品牌 AI Provider 账户。官方账户授权（仅限 Provider 明确支持的 OAuth/原生授权协议）与用户自有官方 API Key 是**并行、可独立使用**的两种接入方式；不是互相替代。两者统一进入用户隔离的 ProviderAccount / CredentialRef / Model Gateway，由聚合体 AgentOS 统一理解任务、规划、分工、调度、交叉验证、修复和交付。

必须区分目标架构与当前实现：当前 G0/PR #721 代码切片主要实现 API Key 路径，不代表 OAuth/官方账户授权已实现；不能因 API Key 已实现就关闭官方账户授权缺口，也不能为了 OAuth 删除 API Key。网页订阅不等于 API 权益；CLI session、Admin API Token、服务账号密钥也不能冒充普通 API Key 或 OAuth。未获 Provider 官方支持的接入方式必须标记 unsupported，禁止模拟网页登录、抓取 Cookie/session 或逆向私有协议。

权威规范：[PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。后续所有产品规划、G0/G1 审计、Provider Adapter、Model Gateway、AgentOS、AI Team 与验收账本必须沿用此认知。

## G0 第二批最新代码事实 — 2026-12-06

已发现并修复一个真实生命周期旁路：`providerAccountChat` 在 Provider 返回成功后直接写入 `verified_capabilities` / `auth_grant.allowed_operations`，可能与同账户 revoke/rotate 并发，造成迟到的能力写回。现在 verify、rotate、revoke、record_chat_success 均通过 per-owner/per-account `ProviderAccountMutationDO` 串行化；聊天网络请求不占用 DO 队列，完成后再排队检查账户仍为 active+verified，才允许授予 `chat:completions`。撤销/轮换先完成时，迟到写回被拒绝。审计尾事件失败会尝试回滚能力元数据，回滚失败显式报错。

证据：PACC-G0-042–049 PASS；代码 SHA `b31073df791de3ad0d73292dc52bfe585d575d93`；Actions Run [47569847422](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47569847422)，L1 903/903 PASS，L2 NOT REQUIRED，L3 PASS，L4 SKIPPED。此前失败均已看日志定位并修复，不复用旧红叉作为通过证据。

限制：L1 DO 是 mock namespace + 内存 KV，不是真实 Cloudflare DO/KV 运行时；L3 是 GitHub/Workbench E2E，不是真实 Provider 联调；没有生产部署、真实 Cloudflare 资源变更或 L4 真机验收。整体 G0 仍 OPEN；双接入终态仍为官方账户授权与用户自有 API Key 并行，官方 OAuth/原生授权适配器仍未完成。

## Provider auth modes — source-checked status (2026-12-06)

Provider authentication must be capability-driven, not a universal OAuth assumption. The Worker now returns a non-secret per-Provider `auth_capabilities` registry; create requests explicitly specifying an unimplemented `auth_mode` fail with `AUTH_MODE_NOT_IMPLEMENTED` rather than silently becoming API-Key accounts. PACC-G0-050/051 pass.

Source-checked facts: Google Gemini Developer API has an official OAuth authorization-code path, but it is not implemented in this code slice and is project/API authorization rather than a Google AI Studio subscription entitlement. OpenAI API WIF maps to a project service account; Codex WIF is a separate managed ChatGPT workspace path. Anthropic WIF maps to an organization service account; third-party Claude.ai login/session collection or intermediation is prohibited. Other Provider OAuth modes remain disabled until their official support is verified. Full matrix: [PROVIDER-AUTH-CAPABILITY-MATRIX.md](./PROVIDER-AUTH-CAPABILITY-MATRIX.md).

Evidence: code/test SHA `a91bd9277a8f04a7ce0c15516805d693bca74cd1`; Run [47570846792](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47570846792), L1 905/905 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED. No OAuth flow or live Provider credential was exercised; G0 remains OPEN.


## 2026-12-06 — OpenAI official ChatGPT account path (SIWC)

OpenAI ChatGPT is explicitly included in the Provider account capability map. Distinguish:
- API Platform API Key / API WIF / Codex workspace federation;
- SIWC identity-only OIDC consent (`openid profile email`);
- optional ChatGPT Plan Usage consent for eligible Responses API requests.

SIWC identity and Plan Usage are not yet implemented in 聚合体. SIWC persistent tokens must not enter the remote Worker KV/DO ProviderAccount store; Plan Usage must execute from a user-controlled local runtime or remote runtime controlled only by that user. No quota pooling, cross-user subscription use, transfer/resale, or limit bypass. The remote API-key path remains available in parallel. See `PROVIDER-AUTH-CAPABILITY-MATRIX.md` and `PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md`.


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


### Google Gemini OAuth correction — 2026-12-06

An earlier capability-matrix statement that Google Gemini Developer API has a documented third-party OAuth authorization-code flow was incorrect: the cited "Gemini OAuth" page belonged to Gemini cryptocurrency exchange, not Google Gemini AI. Google Gemini Developer API's official quickstart uses an AI Studio API key. Google-account sign-in in Gemini CLI is for Gemini Code Assist (including eligible Google AI Pro/Ultra plans), and Google's Gemini CLI terms explicitly prohibit third-party tools/services from directly accessing the Gemini Code Assist backend through Gemini CLI OAuth. Never collect, copy, refresh, proxy or reuse those tokens in 聚合体. Vertex AI ADC is a separate Google Cloud API surface; user ADC must remain in a user-controlled Local Runtime and uses the user's GCP project/IAM/billing, not consumer Google AI subscription quota. PR #721 now fails closed for Gemini CLI OAuth and unimplemented Vertex ADC.


### Google Gemini policy guard test evidence — 2026-12-06

PR #721 code/test SHA `01ad177d764376d009bce61f8fe8329e9519a59a`, Actions Run [47576252627](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576252627): L1 912/912 PASS (PACC-G0-050/056/057 pass), L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. L3 used disposable GitHub refs and confirmed main SHA unchanged. Subsequent PR #721 commits are docs-only; current Worker/test blobs are unchanged. No live Google OAuth, Google account, Vertex credential or production resource was exercised. Overall G0 remains OPEN.


### Cerebras Inference adapter status (2026-12-06)

PR #721 now contains ten API-Key adapters. Cerebras is an inference platform (not a distinct model-owning brand) and is the tenth adapter. Its official API uses Bearer API Key, `GET /v1/models`, `POST /v1/chat/completions`, and `max_completion_tokens`; terms allow API integration within customer apps for end users with a valid key while prohibiting key transfer/sale. Keep keys owner-scoped, encrypted, and never pooled. Current Gateway adapter supports text chat/model discovery only; function calling, streaming and multimodal are not exposed. Exact code/test SHA `d8113260b183fe43573f3938761bff5620e5b7d0`, Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628): L1 915/915 PASS, L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. This is Mock/code verification only; no real Cerebras account/key/model call was performed. Overall G0 remains OPEN.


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


### Z.ai / GLM terms gate — 2026-12-06

Do not enable Z.ai in 聚合体 yet. Its Additional API Terms allow downstream applications for End Users but also prohibit any employment for decision-making activities. That broad clause may cover AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written Z.ai clarification/authorization covering these uses before ProviderAccount or AI Team enablement. The official OpenAPI has no GET /models endpoint; any future chat-probe verification may incur charges and must be explicitly consented to. Standard API Key and Coding Plan are separate. See PR #721 `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.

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


## 2026-12-06 G0 execution checkpoint

- G0 remains OPEN. Existing records/PRs #679, #721, #951, #952, #953, #978 are implementation素材 and must be checked before further work; do not rebuild account encryption, Provider verification, or Local Runtime SIWC work already present in those branches.
- New G0 UEAP first slice on PR #721 branch `feat/provider-g0-gateway-guard-20261206`: SHA `b24b99b8730b2aa8b0b316be31e650ae2b20d381`; Run `47597914058`; L1 917/917 PASS, L2 NOT REQUIRED, L3/L4 SKIPPED.
- Added shared `correlation_id` and per-Agent `agent_run_id` across the existing three-provider AI Team and Provider model audit chain. State is IMPLEMENTED_NOT_INTEGRATED, not G0 completion.
- Next G0 gap is server-derived project/task/resource scope and Policy Decision plus propagation through all other model/tool entrypoints and common Evidence Ledger. PR #721 remains Draft; no main merge or production deployment.
- Failure triage for this slice is recorded in PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md and ACCEPTANCE.md; do not repeat the two fixed test-order failures.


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


## 2026-12-06 — Workbench tool-policy audit batch 3 (PR #721; OPEN)

- Code/test SHA before docs-only updates: `1a3a1496393e5dd397f89c5f79be6262db6a3293`; PR #721 remains Draft/open.
- Fixed a second auto-repair boundary: the server-owned task checkpoint version/branch/base_ref/base_sha must match the immutable Manifest and active branch record before GitHub reads or Provider/model calls. P2-AUTO-012 now has 14 deny cases and an allowed-scope positive control; isolated dynamic harness PASS.
- Fixed AI completion Manifest bypass: `codeCompleteSuggestion` now derives task ID from the server-owned branch, checks any caller-supplied task ID, reloads exact owner/repo/task record, validates allowed_paths and checkpoint baseline, and validates the path before Provider dispatch. Provider context uses server-derived task ID.
- P2-COMPLETE-007/008 cover out-of-scope path, forged task ID, wrong owner and checkpoint drift; P2-COMPLETE-003 covers traversal/protected paths. Isolated dynamic harness: 8 completion tests PASS plus P2-AUTO-012 PASS. This is not official L1 evidence.
- Prior Run 47659760781 (929/929) applies only to SHA `2afa4d44d592e314d197413804d072e4388d4a73`; current code/test SHA `1a3a1496393e5dd397f89c5f79be6262db6a3293` has no retrievable PR-event Actions run yet. L1 PENDING; L2 NOT DETERMINED; L3/L4 NOT RUN.
- Workbench third item remains OPEN. Route/helper inventory and operation-by-operation policy, approval, path/ref/host, default-deny, bypass and audit verification remain. No main merge or production deployment.
