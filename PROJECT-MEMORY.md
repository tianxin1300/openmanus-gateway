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

# PROJECT-MEMORY
## Cloudflare Actions 权限：**已授权**
> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。本节是 Cloudflare Actions 授权与 Secret 注入规则的唯一权威来源；每个 workflow 的 permissions、Secret 注入步骤和目标环境仍须逐个核验。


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
5. 验证与整合：在目标 PR 最新 head 上完成适用的测试、构建、预览和端到端验收；失败则读取日志、修复后复验。验证通过后及时将独有成果整合到指定工作主线；main 合并与生产发布分别依据当前用户授权、风险和仓库门禁执行。测试通过不自动等于获得 main 合并或生产发布授权，也不得以历史临时限制阻断已授权的成果整合。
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

## 2026-12-03 历史战略讨论：Agent Protocol Layer 长期愿景（已被后续主次关系确认细化）

**历史口径，不再单独定义当前主产品或全局优先级。** 本节提出的“Agent 世界的 Git + GitHub Protocol Layer”保留为聚合体的长期基础设施愿景：让不同开发者、模型和 Runtime 的 Agent 能被描述、发现、授权、调用、协作与验证。它不是与 AI Team Orchestrator 并列的第二个主产品。用户于 2026-12-04 确认：**AI Team Orchestrator 是当前唯一主产品；Agent Protocol Layer/Agent Infrastructure 是由真实协作需求驱动的长期底层能力，映射全局 P7。** 后续五阶段仅作为该长期底座的技术演进内容，执行优先级服从 CORE-CAPABILITY-ARCHITECTURE.md 的 P0–P7。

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

## 2026-12-04 用户确认：AI Team 全局 P1 双门槛核销

全局 P1 必须同时通过 P1-A 与 P1-B，缺一不可：
- P1-A：至少两个不同 model ID 的 Agent 完成真实 Planner → Executor → Reviewer → Orchestrator 只读协作闭环，具备结构化 handoff、独立 Reviewer 拒绝能力、有限停止和真实模型证据；不得调用写工具、修改仓库或部署。
- P1-B：P1-A 通过后，在用户明确授权、Workbench Manifest/allowed_paths、服务端权限和审批门禁范围内，完成至少一个真实任务变更，并由独立 Reviewer/Tester 验证，保留 Diff、测试与交付证据。
- 只通过 P1-A 只能记为“协作规划能力通过”，不能记为“AI Team P1 完成”。
- P1-B 复用 P0 已验收的 Workbench 14 项，不重复计算或更改其分母；合并和生产部署继续遵循独立人工审批。
- UEAP-U1（Workbench 端到端试点）为 P1-B 提供执行契约与证据链基线；UEAP-U2 将 UEAP 接入 Team Orchestrator。UEAP 专项编号与全局 P1-A/P1-B 分开核销。

## 2026-12-03 战略纠偏：AI Team 是主产品，Agent Infrastructure 是长期底座

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 AI Team Orchestrator：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

全局建设优先级唯一服从 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的 P0–P7：P0 既有底座收尾；P1 AI Team Orchestrator（连接能力盘点为必要前置/并行工作）；P2 Model & Runtime Gateway；P3 Tool Hub；P4 Workflow Engine；P5 Trust & Governance 产品化；P6 Knowledge & Observability；P7 开放基础设施与生态。此为用户于 2026-12-03 明确确认的唯一全局路线。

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

## 2026-12-04 全仓统一规则：外部依赖与基础设施阻塞隔离

本文件与全仓统一规范 [ENGINEERING-DEPENDENCY-ISOLATION.md](./ENGINEERING-DEPENDENCY-ISOLATION.md) 同步生效。**非必要外部服务和基础设施不得成为 P0–P7 架构建设的总开关**：整体闭环前，Cloudflare KV 真实配额、Durable Objects 真实命名空间/远程资源及非必要远程部署统一延期；开发优先使用本地 Runtime、可替换 Adapter、确定性 Mock/Fake 和本地持久化。模型供应商限流、第三方 API 凭据/配额、GitHub Actions 额度、网络/VPN、远程 Preview/设备环境等也按 L0 核心逻辑、L1 模拟集成、L2 真实服务集成、L3 最终远程/生产验收分级处理。外部条件受阻只标记对应验收为 BLOCKED_EXTERNAL_DEPENDENCY（可细分 BLOCKED_QUOTA 等），必须继续所有独立可推进任务，不得反复消耗额度重试。

**不得忽略核心语义：** 身份授权、审批、关键状态持久化、并发锁、幂等与恢复、Manifest/Checkpoint、验证与交付证据、统一审计、隐私和密钥保护仍须实现并测试。本地/Mock 通过与真实远程通过严格区分；LOCAL_PASS/MOCK_PASS 不等于 REMOTE_PASS，SKIPPED 不算通过。本规则不改变既有安全门禁、验收分母、冻结项或生产部署授权。


---

## 2026-12-04 — 全部开放 PR 分支统一 Agent 认知

- 根目录 `AGENTS.md` 是所有代码 Agent 的强制入口；`.github/copilot-instructions.md` 指向同一规则；`AGENT-CONTINUITY-AND-HANDOFF.md` 维护项目快照和统一交接格式。
- 已把三份文件同步到核对时全部 10 个开放 PR 分支（#296、#319、#324、#328、#355、#361、#363、#399、#403、#407），并逐个验证文件存在。不要盲目修改关闭/历史/自动生成分支。
- 所有 Agent 开工前必须查当前 main/branch SHA、开放 PR、历史验收和重叠实现；一个任务明确一个 owner；交接包含完整证据和单一下一步。
- 统一生命周期为 RECEIVED → CONTEXT_RECONCILED → PLANNED → ASSIGNED → EXECUTING → VERIFYING → APPROVAL_PENDING（如需）→ DELIVERED → RECORDED。
- 这只是统一指令与交接认知的文档/分支同步，不代表运行时 UEAP 已在全部入口实现。PR #397 已合并；PR #403 仍是 Workbench 试点，其他 AgentOS/Orchestrator/Tool/Model/Workflow/Knowledge 入口需逐项接入。
- 新分支应从已包含统一入口的 main 创建；旧分支恢复工作前同步根目录 Agent 指令与项目交接文件。外部依赖按 ENGINEERING-DEPENDENCY-ISOLATION.md 隔离，不能阻塞独立任务。


---

## 2026-12-04 — 主 GPT 跨 ChatGPT 对话分支工作交接

用户确认的统一对象是：主 GPT 在不同 ChatGPT 对话分支里分别推进同一个 GitHub 项目时，各工作进程必须共享项目认知、唯一任务 owner、进度账本、授权边界、验收证据和交接规范。不能把这项需求误解为仅统一 GitHub Copilot/代码 Agent。

权威规范为 `GPT-CONVERSATION-WORKSTREAM-PROTOCOL.md`。每个对话是同一项目的 bounded workstream；GitHub 仓库是持久化跨对话记忆/交接桥梁。对话开始或恢复前，先读取规范、AGENTS、handoff、ACCEPTANCE、PROJECT-MEMORY，刷新 main/PR/branch 完整 SHA、开放 PR、Actions 证据，并检查唯一 owner 和重复工作。统一活动 workstream register 只维护在 `AGENT-CONTINUITY-AND-HANDOFF.md`，不得再造平行台账。

跨对话不假设自动共享未写入的聊天上下文；接手方必须独立核验 GitHub 事实。任务完成、测试通过、合并、部署和线上健康分别记录。此协议是文档与操作规范，不代表平台已有跨聊天实时通信，也不代表运行时 UEAP 已完成。




### 开发与 Actions 继续运行的明确规则（优先于历史快照中的简写）

**GLOBAL_INSTALLATION_FREEZE 不是代码开发、提交、推送、PR 或所有 GitHub Actions 的总冻结。** 冻结期间仍可在获授权的临时分支正常编码、提交、推送和更新 PR；可运行仓库现有环境已具备、无需安装依赖/浏览器/系统组件的测试；可正常使用不触发安装步骤的针对性 Actions 验证。不能把“只读与 Markdown 治理”这类特定文档工作线的范围，扩大成所有 GPT 对话的项目级禁令。

执行节奏：把同一批相关改动合并成有意义的提交；先运行受影响范围的测试，再按验收要求集中运行必要 Actions；复用同一 SHA、同一范围、同一环境下仍然有效的证据；不得为节省额度而省略必要验证，也不得为制造进度重复提交或重复运行相同验证。失败先读取完整 Job 日志再修复。

冻结仅阻止依赖/浏览器/系统安装、新增依赖或 lockfile，以及会执行这些安装行为的 workflow/dispatch。**Build 开关是独立门禁**，按项目当前明确设置执行，不能从安装冻结推导出 Build 或所有 Actions 一律允许/禁止。每项未运行或受阻验证仍须如实标记 BLOCKED / SKIPPED / NOT RUN，不得写成 PASS。

## 2026-12-04 — 全局架构差距矩阵与 GLOBAL_INSTALLATION_FREEZE

用户确认：本轮只推进文档，不运行安装；全局冻结安装/环境变更，但继续只读代码与历史证据盘点及 Markdown 治理。

- `CORE-CAPABILITY-ARCHITECTURE.md` 是八大模块目标架构及全局差距/成熟度初判的唯一上位文档；`ACCEPTANCE.md` 记录逐项验收证据；`PROJECT-MEMORY.md` 记录长期决策/约束；`AGENT-CONTINUITY-AND-HANDOFF.md` 是唯一活动 workstream register。不得再维护平行的全局架构差距矩阵。
- 当前八大模块均不能仅凭已有代码/PR 合并宣称 ARCHITECTURE_ACCEPTED。成熟度必须按 PLANNED → PARTIAL → IMPLEMENTED → VERIFIED → ARCHITECTURE_ACCEPTED 逐级核销；外部阻塞独立记录。
- **GLOBAL_INSTALLATION_FREEZE（2026-12-04 起生效，直到用户明确解除）：** 不执行依赖/浏览器/系统安装，不新增依赖/lockfile，不触发会隐式安装依赖的 Actions/CI/Preview。只读源码、GitHub 历史、PR、Actions 历史核对和 Markdown 文档治理允许继续。安装依赖型验收标记 BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE，不得记为 PASS。
- 冻结对所有 ChatGPT 对话分支、Agent、PR、工作流生效；任何局部分支不得自行解除。此冻结不等于停止架构盘点，也不授权改 main、Worker、Secrets、冻结工作流、生产资源或合并。
- 本轮矩阵的初判继承主支 H0 盘点与历史证据；没有逐文件核验的内容必须标记待审计，不得写成代码事实。


## 2026-12-04 — AI Team 架构文档合并与全局安装冻结执行口径

- PR #397 的核心能力架构与 AI Team/UEAP 设计文档已进入 main，merge SHA `2c46e8838bfc5dc8b6cb91649eec8a6ec62a4710`。PR #396 的旧状态仅保留历史记录，不再作为当前工作项。
- 当前全仓文档治理工作由 PR #407（`docs/dependency-isolation-policy-20261204`）承载；基线 main SHA `2d567169d886009aaacc7e5a644d92264b0ecb0d`，核对时 102 ahead / 0 behind。PR 保持 Draft，不把分支领先误报为合并。
- PR #407 Run `47149945175` 已取消，已执行步骤的成功结果仅限于各自步骤；iPhone 13 Pro WebKit 取消，iPad 9、GitHub lifecycle、Workbench merge transaction 跳过，整体不通过完整验收门槛。
- 当时 PR #407 文档治理工作线的范围是只读源码/历史/PR/测试映射和 Markdown 文档治理；这不是全项目或所有 GPT 对话的代码开发禁令。全局安装冻结只禁止依赖/浏览器/系统安装、新增依赖或 lockfile，以及会执行这些安装行为的 Actions/CI/Preview。无安装步骤的正常编码、提交、推送、PR 更新、已有环境测试和必要的针对性 Actions 仍可继续。安装依赖型验证记为 `BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE`，不能记 PASS。
- 外部 KV/DO 配额及远程 Worker/Preview 资源在整体架构接近闭环前按 L2/L3 延后；继续实现并验证本地核心语义，尤其身份、权限、审批、持久化语义、锁、幂等、恢复、Manifest/Checkpoint、审计和密钥保护。
- P1-A 双模型只读协作、P1-B 授权下真实交付尚未完成；必须先核对现有 PR/分支和 main，避免重复创建 Orchestrator、模型目录、任务存储或审计存储。

