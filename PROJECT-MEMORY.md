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
> # **仓库已授权 GitHub Actions 使用 Cloudflare API Token 与 Account ID Secrets，且 Cloudflare 构建权限已授权。** 凭据位于 GitHub → Settings → Secrets and variables → Actions，由指定工作流按步骤注入；Token 明文不得进入源码或日志。工作流位置、用途和作用范围统一见 [CLOUDFLARE-ACTIONS-AUTHORIZATION.md](./CLOUDFLARE-ACTIONS-AUTHORIZATION.md)。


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

- PR #399 最新代码测试 SHA 1bb79749be402d4cab17a512ac4256078f405dce 的 Run 47384651827：L1 879/879 PASS；该次 workflow_dispatch fallback 的 L2 文件列表为空，故 L2 NOT RUN，L3/L4 SKIPPED。之后仅有文档提交与 main 文档合并；本轮 Worker resource-policy 改动尚未获得当前完整 SHA 的 PR-event L1/L2/L3 证据。第三项工具策略审计仍未核销。 PR #403 当前 head Run 47351840402 已成功；PR #418、#415 已合并，旧失败属于历史提交。


- PR #399 code/test SHA 684618d58ca67bf1b27de51f01b1193caef94090 Run 47386215285：887/887 PASS，覆盖全部 49 个 L1 测试文件；workflow_dispatch fallback 的 L2_FILES 为空，L2 NOT RUN，L3/L4 SKIPPED。FSP-028…031 验证 Feishu API origin/path allowlist、redirect:error、搜索/翻译固定 API host/path allowlist 及执行面调用点。Build 未执行。

### 2026-12-05 — PR #399 operation-aware policy evaluator implementation

- Added `workbenchPolicyDecision` as the shared server-side decision contract. It requires a recognized operation (`workbench.workflow.verify|deploy|both` or a registered `fs_tools.*` operation), enforces operation/mode/access constraints, delegates identity/session/task/repo/ref checks to the common scope resolver, and validates required resource claims including non-empty exact resource types.
- Workbench verify/deploy/both now pass explicit operation identifiers and, for task-bound requests, require the server-validated task claim to match the exact repository/ref.
- FS_TOOLS now collects operation-specific resource requirements and sends them through the same evaluator; persisted resource claims remain the authority. Existing denial reason codes are preserved for compatibility.
- Added TOOL-POLICY-010/011 coverage for missing/mismatched typed claims and unsupported operation/access combinations; TOOL-POLICY-009 now checks shared evaluator use.
- This is implementation progress only. Exact-head L1/L2 validation is pending; no Build, installation, Preview, Worker deployment, or production operation was run. Item 3 remains open and Workbench hard-constraint count remains 2/10 verified, 8/10 in remediation.

### 2026-12-05 — PR #399 first exact-head test findings and corrections

- Exact-head Run `47390281184` on SHA `7f9cfc2de12f3837dd5d6100ae36379e07dc0e6b`: L1 executed 906 tests, 902 passed and 4 failed; L2 was NOT_REQUIRED. The complete failing test logs were inspected.
- Root causes: (1) TASK-WORKFLOW-07 expected the former three-argument workflow-context call and was updated to assert explicit operation identifiers; (2) FSP-024 expected a literal `drive_file` claim despite the existing folder/file conditional and was corrected to assert the actual conditional; (3) FSP-042 used a source boundary preceding `fsTMinutes` and was corrected to the next function; (4) FSP-041 exposed that a user-supplied Feishu minute URL must bypass persisted-resource selection, so the evaluator now requires a persisted minute claim only when the URL is not the current user's message link.
- These are focused compatibility/logic corrections based on full logs, not test suppression. The next exact-head L1/L2 run is pending. No Build, dependency installation, Preview, Worker deployment or production operation was run.

### 2026-12-05 — PR #399 second exact-head validation and final test correction

- Run `47390649706` on SHA `3fcf51b1f55e193cd5fa3349e874f8810422c6e2`: 905/906 L1 tests passed; the only failure was TASK-WORKFLOW-07's new regex assertion, which had one extra escaping layer. The full log confirmed the Worker call sites had the correct explicit operation strings; the test expression was corrected without changing runtime behavior.
- The prior three failures (FSP-024, FSP-041, FSP-042) passed after the focused fixes. L2 was NOT_REQUIRED; L3/L4 were skipped by the workflow_dispatch branch conditions. No Build, dependency installation, Preview or deployment ran.
- Revalidation is pending on the next exact full SHA. Item 3 remains open.

### 2026-12-05 — PR #399 exact-head L1 recovery

- Run `47390875115` on exact full SHA `17625aab1a30b8f0150b8e1ecdfe57677941cb03`: **906/906 L1 PASS, 0 failed**. The planner selected 49 L1 test files; the run output confirms all 906 tests passed.
- L2: `NOT_REQUIRED` (planner selected no affected L2 files; no L2 test execution is claimed). L3 and L4 were skipped by this workflow_dispatch run's branch-specific conditions. Installation-freeze status job was skipped; no install, Build, Preview, Worker deployment or production operation ran.
- This confirms the shared evaluator implementation against the current code/test SHA, but does not close item 3. Because `worker.js` changed, a pull_request-event run is still needed for the applicable L3 GitHub lifecycle E2E; no real Worker runtime bypass proof is claimed.

### 2026-12-05 — PR #399 model-provider origin and redirect boundary

- Continued the third tool-policy audit downstream into shared model routing. Added `modelProviderUrl` / `modelProviderFetch`: provider calls now require HTTPS, reject credentials, ports, fragments, IP literals, localhost/private-style hostnames and unapproved origins; all wrapped requests force `redirect: "error"` so credentials cannot follow a provider redirect to another origin.
- Static provider hosts are explicitly enumerated. The configured Toter/Toter2/Coze endpoint overrides are allowed only as public HTTPS DNS hosts and remain subject to the same redirect and local/private target rejection.
- Routed Workbench `codeLLM`, shared OpenAI-compatible chat/stream paths, Gemini, Claude, Coze, provider model discovery/probes, OpenRouter image generation, Groq transcription, HuggingFace inference, and Pollinations image requests through the shared transport. FS_TOOLS `ask` and `translate` inherit this transport through the shared model router.
- Added MODEL-PROVIDER-001..004 for origin validation, configured-host boundaries, redirect rejection and cross-surface call-site coverage. Exact-head L1/L2 validation is pending. No Build, dependency installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 provider transport test-harness correction

- Run `47392255347` on SHA `aa2795fd37458eaae736ffbfe8eeb94f1cbc80c6`: L1 had 910 tests, 901 passed and 9 failed. All 9 failures were in `tests/code-mode-providers.test.cjs`'s isolated `codeLLM` VM harness: the harness extracted `codeLLM` but not its newly shared `modelProviderFetch` dependency, so its mock never received requests. The production implementation was not the failure source.
- Updated the harness to load the real provider transport helper and added an assertion that OpenRouter requests set `redirect: 'error'`. This preserves the real security boundary in tests rather than stubbing it away. New MODEL-PROVIDER tests cover HTTPS/origin restrictions, configured public Toter/Coze hosts, local/private rejection and redirect behavior.
- Exact-head revalidation is pending. No Build, dependency installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 codeLLM VM harness syntax fix

- Run `47392545986` on SHA `d892ce1d939a9303ff14cefe590c31029af46e2d`: 817/818 L1 test files passed; `tests/code-mode-providers.test.cjs` failed to parse because the test edit inserted a literal `\\n` sequence into a JavaScript statement. The test harness also needed the `URL` global injected for the real provider URL validator.
- Corrected the newline and VM context setup. This is a test-harness-only correction; no production code behavior was changed in response to this failure. Exact-head L1 revalidation is pending.

### 2026-12-05 — PR #399 inline codeLLM test harness alignment

- Run `47392797746` on SHA `15fa7adf03e86b50c6ae75fec235e1eca006fce3`: L1 had 910 tests, 908 passed and 2 failed. The remaining two were separate inline VM tests in `tests/code-mode-providers.test.cjs` that extracted only `codeLLM`, not its new shared provider transport helper. The main `loadCodeLLM` harness had already been corrected; these two inline harnesses were missed.
- Updated both inline harnesses to include the real URL/redirect helper and assert that every provider request sets `redirect: 'error'`. No production behavior was changed in response to these test failures. Exact-head L1 revalidation is pending.

### 2026-12-05 — PR #399 expanded shared Workbench operation coverage

- Extended the shared operation catalog beyond verify/deploy/both. Workbench branch create/diff/reject/save/preview/discard/merge, code completion, auto-debug repair/rollback, pending accept/discard, and history rollback now have explicit operation/access entries.
- Added `codeWorkbenchPolicyEvaluate` to bind each task operation to the authenticated owner, exact repo/ref, persisted task record, immutable manifest, checkpoint and selected file paths. Branch creation is the only allowed unpersisted-task operation and uses the server-normalized manifest; save/complete can select an allowed manifest path before its first checkpoint, while other write/restore/merge operations require checkpointed paths.
- Routed the corresponding high-impact Workbench execution paths through the helper, while retaining their existing one-time confirmations, lock, SHA and GitHub host/repo guards. FS_TOOLS and model-provider requests remain on the same shared policy/transport contracts.
- Added TOOL-POLICY-012..014 for operation access mapping, task/checkpoint/path binding, and shared evaluator call-site coverage. Exact-head L1/L2 validation is pending; item 3 remains open. No Build, installation, Preview, deployment or production operation was run.

### 2026-12-05 — PR #399 expanded policy harness failures and fixes

- Run `47394654915` on SHA `e4fbc280eaeb313d512ea26145e53008471dc9ae`: L1 executed 913 tests; 815 passed and 98 failed. Full logs were inspected by failure class.
- Root causes and corrections: the new operation-specific policy calls exposed isolated VM harnesses that did not provide the shared policy evaluator (Workbench acceptance/phase1, completion and auto-debug tests); those harnesses now inject an explicit permissive policy stub for behavior tests, while TOOL-POLICY-012..014 exercise the real evaluator directly. The completion harness also now supplies the task context it previously omitted. The auto-debug rollback closure had a real duplicate `const taskId` declaration in one scope; renamed the terminal-state variable. TOOL-POLICY-011 was updated to the unified access-mismatch reason.
- No test was removed or skipped to hide a failure. Exact-head L1 revalidation is pending. L2 was NOT_REQUIRED; L3/L4 skipped in workflow_dispatch. No Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 policy integration compatibility corrections

- Run `47395389176` on SHA `cd2e41232c881d91a1b75fe4c3fff0eca367a997`: L1 had 913 tests, 870 passed and 43 failed. Full failure logs showed most failures were isolated test harnesses missing the newly shared policy functions; updated permission, Workbench behavior, rollback, acceptance, completion and auto-debug harnesses to inject explicit policy stubs while the dedicated TOOL-POLICY-012..014 tests continue to execute the real evaluator.
- The logs also exposed an actual compatibility case: legacy user-owned branch records may predate `task_id`. Added a narrowly scoped discard decision based on the server-stored repo/branch record for those legacy branches; task-bound branches still require the owner-bound task manifest and checkpoint. This preserves explicit discard without weakening save/merge/preview/rollback gates.
- The auto-debug duplicate declaration was fixed in the preceding commit. Exact-head L1 revalidation is pending; no Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 merge-path task binding and fixture correction

- Run `47396205152` on SHA `39f34647f96d2294c0a2acc64c9abf3fcc6d466b`: L1 had 913 tests, 896 passed and 17 failed. All 17 were merge-path fixtures that represented branches without a persisted task ID/checkpoint; the new merge preflight correctly denied those unbound branches before GitHub compare/merge operations.
- Updated normal merge fixtures to include explicit owner/repo/task IDs and checkpointed manifests. Added WB-MERGE-TASK-01 to prove legacy unbound branches fail closed before GitHub calls. The separate legacy discard path remains available only against the authenticated user's server-stored branch record, because cleanup must remain recoverable for pre-task-ID branches.
- Added coverage that only branch creation may use the unpersisted-task exception; all other task operations require a persisted task. Exact-head L1 revalidation is pending. No Build, installation, Preview, deployment or production operation ran.

### 2026-12-05 — PR #399 merge request task-id fixture alignment

- Run `47397012397` on SHA `b178584c291f61d8cdcf4f80190c7be5f2c8702f`: L1 had 914 tests, 899 passed and 15 failed. The failures were merge tests still submitting the pre-task-binding request shape without `task_id`; the current Workbench UI already sends `activeBranchRecord.task_id`, so these fixtures did not represent the live request contract.
- Updated merge fixtures to carry the persisted task ID and owner/repo/ref checkpoint. Added an explicit unbound-legacy merge rejection test; taskless legacy discard remains separately scoped to the user's server-owned branch record. No frontend code change was required because the UI merge request already includes `task_id`.
- Exact-head L1 revalidation is pending. No Build, installation, Preview, deployment or production operation ran.

## 2026-12-05 — Workbench hard-constraint item 3 status snapshot

- PR #399 remains Draft; do not merge it.
- Branch: `audit/tool-policy-task-scope-20261203`. The current code/test evidence is on SHA `f99272dc24bf48bd9454ebcc3250d62a6f7d8583`; later commits in this sequence update documentation only.
- Three additional real gaps were fixed: FS_TOOLS `read_minutes` URL/token authorization mismatch; task-bound workflow dispatch not revalidating all checkpoint paths against the persisted manifest; and Workbench `codeGetFile`/`codeUpdateFile` bypassing `codeGhApi`.
- Exact L1 evidence: Run `47404390332`, **923/923 PASS** on the code/test SHA above. L2 was `NOT_REQUIRED`; it was not a PASS claim.
- L3 is still required for `worker.js` changes and was skipped on manual dispatch because the frozen `test-project.yml` permits manual L3 only on `code/workbench-acceptance-phase1-20261128`. L4 is not required for this server-only change.
- No Build, dependency installation, Preview, Worker deployment, or production operation was run.
- Item 3 remains OPEN. The owner-confirmed legacy workflow path and remaining cross-entry-point/resource-ownership review must be resolved, and L3 evidence must be obtained, before closure or merge.
- Authoritative details and evidence: `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` and `docs/TOOL-POLICY-TASK-SCOPE-FOLLOWUP.md`.

## 2026-12-05 — Workbench item-3 URL-reader security follow-up

- Additional real gaps fixed on the PR #399 branch: `readPage` no longer follows redirects automatically; each redirect is validated against protocol/credentials/public-host policy and unsafe chains are denied before Jina fallback. Shared `rpPrivate` covers private/reserved IPv4, IPv6 local ranges and mapped private IPv4. Screenshot connector now manually validates redirect hops before delegating the final validated URL to Microlink/thum.io.
- Regression tests TSP-026–029. Exact code/test SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`, Run `47407300977`: **927/927 L1 PASS**.
- L2 was `NOT_REQUIRED`; L3 remains required for `worker.js` and was skipped by manual dispatch; L4 not selected. No Build/install/Preview/Worker deployment/production operation.
- DNS rebinding is not proven mitigated by hostname checks. Provider-side Microlink/thum.io fetch behavior is also outside Worker control. Keep both as explicit residuals for isolated Worker runtime evidence/egress controls.
- Item 3 remains OPEN; PR #399 remains Draft and must not be merged. Authoritative details: `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` and `docs/TOOL-POLICY-TASK-SCOPE-FOLLOWUP.md`.

## 2026-12-05 — Item-3 FS resource cross-check (avoid duplicate work)

A fresh implementation/test inventory shows earlier notes saying chat/group and Bitable resource binding were outstanding are stale at the L1 level. Bitable table claims bind exact table_id+app_token and write/clear require the claim (FSP-032/033). Chat/group gates bind selected chat IDs and directory-selected member IDs; server-resolved chat claims are persisted (FSP-026, FSP-034–037). FS_TOOLS ask/translate use shared model routing/provider transport (FSP-031, MODEL-PROVIDER-004). Do not rebuild these paths absent a reproducible regression/new bypass. These are unit-level findings, not real Worker runtime proof. Item 3 remains OPEN pending isolated runtime/L3 evidence and explicit DNS-rebinding/provider-side residual assessment. See the latest sections in WORKBENCH-HARD-CONSTRAINT-AUDIT.md and docs/TOOL-POLICY-TASK-SCOPE-FOLLOWUP.md.


## 2026-12-05 — Mandatory execution anti-regression rule

The repository's dependency-isolation and execution constraints are binding operational rules, not suggestions to reconsider in every conversation. Cloudflare Workers Builds are intentionally disabled during the current development phase; do not trigger builds/deployments. KV and Durable Objects remote resources are deferred to final remote closure and are not development-wide gates. Their absence in local/isolated environments is expected; use local Fake/Mock adapters to test semantics. A configured binding that throws during access is a separate failure case and must not be conflated with an absent binding.

Before reporting any blocker, agents must read the current branch's AGENTS, PROJECT-MEMORY, AGENT-CONTINUITY-AND-HANDOFF, ACCEPTANCE and relevant audit document; verify connector/permission availability using existing authorized tools; classify the dependency as available, intentionally disabled, deferred to L3/L4, or genuinely unavailable; identify the affected acceptance level; and continue independent work. Never repeatedly claim “no permission/no connector/need KV/build/Preview” when repository records already establish the authorized path or intentional deferral. Reopen a closed/deferred blocker only when new, concrete evidence changes its state. Keep L0/L1, L2, L3 and L4 evidence distinct; missing remote evidence is not PASS, but it does not stop local implementation.


## 2026-12-05 — Tool Policy Audit latest verified facts

PR #399 code/test SHA `0ecf337d34e6fa698b77168d84e7f5c5ab15e20d` has L1 Run 47433514871 **947/947 PASS** and L3 Run 47433858510 **PASS** for GitHub lifecycle and Workbench merge transaction (CAS conflict rejection, competing-commit preservation, disposable-ref cleanup; main SHA unchanged). L2 was NOT_REQUIRED; L4 was SKIPPED. The designated L3 branch was restored to original SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`. No Build/install/Preview/Worker deployment/production operation occurred.

New verified implementation:
- Every one of the 27 registered FS_TOOLS has an explicit typed argument schema. Missing schemas fail closed; parameter prose is no longer a fallback. Current tool arguments are flat; nested object argument support must be added before any future nested argument is registered.
- Task-bound workflow context now returns 503 when a persisted task-record KV read fails; missing KV binding and missing task state remain distinct fail-closed/legacy-compatible cases. TSP-030..034 pass.
- Read-only `/api/code/file` and `/api/code/tree` are authenticated and repo-allowlisted/protected-path-filtered, intentionally distinct from task-manifest-bound writes.
- No-task-ID legacy workflow dispatch remains owner-guarded and explicit-confirmation-gated, not a task-bound PASS.

Do not repeat these fixed L1 checks absent regression. Item 3 remains OPEN pending connection-time DNS/egress enforcement, third-party screenshot-provider fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence. PR #399 remains Draft/unmerged.


## 2026-12-05 — later Workbench policy gate closure

The latest code/test SHA superseding `0ecf337d...` is `364c85f89fbb0433c400572183474f7c487bdf44`.

AI code mode `codeProject()` now runs unified `workbench.branch.create` policy before GitHub temp-branch creation and `workbench.branch.save_file` policy before every staged file write, using the persisted task checkpoint and exact path. A denied create policy stops before model invocation/branch creation. `TASK-MANIFEST-06` and `P2-OVERVIEW-010` cover the gates.

L1 Run 47435022803: **949/949 PASS**. L2 NOT_REQUIRED. L3 Run 47435149843: **PASS** for GitHub lifecycle and merge transaction, including CAS conflict preservation and cleanup. L4 SKIPPED. Designated L3 branch restored to original SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`; no Build/install/Preview/Worker deployment/production operation.

Cloudflare VPC `cf1:network` routing through Gateway is a candidate for controlled public egress but is not configured and is not yet a proven DNS-rebinding defense. Remaining gaps: connection-time DNS/egress enforcement, provider-side screenshot fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence. Item 3 remains OPEN; PR #399 remains Draft/unmerged.


## 2026-12-05 — latest exact-head verification (supersedes prior 364c checkpoint)

Current PR #399 head and L1 code/test SHA: `a81bb80fc812cad13478558bf04305f99bac711f`. PR remains Draft and unmerged.

### Latest exact evidence

- L1 [Run 47435958717](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435958717), exact head `a81bb80fc812cad13478558bf04305f99bac711f`: **951/951 PASS, 0 failed**.
- L2: `NOT_REQUIRED`; no affected module integration suite was selected.
- L3 [Run 47435149843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435149843), executed on code SHA `364c85f89fbb0433c400572183474f7c487bdf44`: **PASS** for GitHub branch/PR lifecycle and Workbench merge transaction, including full Worker merge, two-parent/history verification, non-fast-forward CAS rejection, competing-commit preservation and disposable-ref cleanup; main SHA unchanged.
- L3 equivalence check: comparing `364c85f89fbb0433c400572183474f7c487bdf44` to `a81bb80fc812cad13478558bf04305f99bac711f` shows only Markdown records and test files changed; `worker.js` is unchanged. Its exact blob SHA on the current head is `3d086c867bc28e3f68d987bcd63513270699dbe6`, so the L3-tested Worker implementation is identical. This is code-equivalent L3 evidence, not a claim that the full commit SHA was identical.
- The designated L3 branch `code/workbench-acceptance-phase1-20261128` was restored and re-read at `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- L4: `SKIPPED`. No dependency installation, Build, Preview, Worker deployment or production operation occurred.

### Failure-log correction trail

- Run `47434853406`: 947 passed / 1 failed. The project-task VM harness did not provide the newly required policy evaluator.
- Run `47435255646`: test harness regex syntax was invalid; replaced with the actual Worker path contract.
- Run `47435486699`: source-boundary extraction used the wrong newline escape; corrected source boundaries and separated the manifest helper from policy code.
- Runs `47435700759` and `47435705347`: VM source assembly used a literal backslash-n instead of a newline. The final harness now uses a deterministic policy stub specifically to test the codeProject call-site's deny-before-model/branch ordering (`P2-OVERVIEW-010`); the actual evaluator remains exercised by `TOOL-POLICY-009..015` and the typed-schema tests.
- Final exact-head Run `47435958717` is the accepted L1 evidence; failed attempts above are not counted as PASS.

### Item-3 status remains OPEN

The current 27-tool typed-schema inventory, task/manifest/checkpoint binding, FS resource claims, AI branch creation/staging gates, authenticated read-only project-context scope, and owner-confirmed legacy workflow separation have L1 coverage. The remaining closure gates are:
1. Connection-time DNS rebinding protection / enforceable outbound egress control.
2. Independent assurance for delegated Microlink/thum.io provider-side fetch and DNS behavior; screenshot route remains fail-closed with `SCREENSHOT-EGRESS-001/002`.
3. Real isolated Cloudflare Worker runtime bypass evidence. GitHub API lifecycle/merge L3 is not a real deployed Worker runtime test.

Do not merge PR #399 or mark Workbench hard-constraint item 3 complete. The overall audit denominator remains 2/10 verified, 8/10 in remediation.


## 2026-12-05 — controlled outbound URL reads and latest exact-head evidence

Current PR #399 head: `02ad579370bb58d3e0b3de7c61d7418c88223c32` (Draft, unmerged).

### Implemented

- Arbitrary URL reads in `readPage()` and Search Pool source retrieval in `codeSearchReadSource()` now use the shared `rpEgressFetch(env, target, options)` adapter. Neither path falls back to global Worker `fetch()`.
- Missing `env.EGRESS.fetch` is fail-closed. Search evidence records the unavailable-egress error without calling Search Pool or global fetch; page reads return `read_ok:false`.
- The adapter forces `redirect: "manual"` even if a future caller requests automatic redirects. Each redirect is re-parsed, revalidated and sent through EGRESS as a separate request.
- Expanded literal IPv4 special-purpose blocking to cover TEST-NET-1, AS112, AMT, 6to4 relay anycast and other non-global ranges; positive cases ensure adjacent public ranges are not overblocked.
- Screenshot provider fallback remains disabled; no Microlink/thum.io/Jina arbitrary fetch is enabled.

### Deliberate VPC safety gate

The default `cf1:network` VPC binding was **removed** from `wrangler.toml`. Cloudflare documents that it can reach the account's default virtual network, including Mesh nodes, Tunnel/WAN routes and private services, as well as public Internet through Gateway. Binding an arbitrary URL reader to that broad network before isolating it would expand its reach into private infrastructure.

The Worker code therefore expects EGRESS but fails closed while it is absent. Before enabling it, provision a dedicated virtual network with no private routes and bind EGRESS to that network (not `cf1:network`), then configure and verify a Gateway DNS policy using the **Resolved IP** selector to block non-global IPv4/IPv6 answers. The selector is evaluated after DNS resolution. A Gateway Network/HTTP Block policy alone is not a pre-connect barrier: Cloudflare documents that Gateway sends the TCP SYN before policy evaluation; pre-SYN packet blocking requires Enterprise Network Firewall. See:
- [Workers VPC Networks and public egress](https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/)
- [Gateway DNS policies — Resolved IP](https://developers.cloudflare.com/cloudflare-one/traffic-controls/dns-policies/)
- [Gateway order of enforcement and TCP SYN behavior](https://developers.cloudflare.com/cloudflare-one/traffic-controls/order-of-enforcement/)

No Cloudflare Gateway policy or VPC resource was created or changed in this task. Account-side network isolation, DNS policy scope, DNS/Network log evidence and a real Worker runtime bypass test remain open. Until those gates are met, arbitrary page/search source reading remains unavailable by design.

### Latest exact evidence

- L1 [Run 47438497924](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47438497924), exact code/test SHA `02ad579370bb58d3e0b3de7c61d7418c88223c32`: **957/957 PASS, 0 failed**.
- L2: `NOT_REQUIRED`.
- L3 [Run 47438053461](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47438053461), SHA `556c9eb5c2c11f602d1efaaa035b86d9b1489a3d`: **PASS** for GitHub lifecycle and Workbench merge transaction (branch/PR lifecycle, full Worker merge, two-parent/history verification, non-fast-forward CAS rejection, competing-commit preservation and disposable-ref cleanup; main SHA unchanged).
- L3 equivalence: compare `556c9eb5c2c11f602d1efaaa035b86d9b1489a3d` to `02ad579370bb58d3e0b3de7c61d7418c88223c32` shows only `wrangler.toml` and `tests/third-party-egress-boundary.test.cjs` changed. `worker.js` is unchanged at blob SHA `c52973c22c6b91ad400a378c25ad930201c58f0e`; therefore L3 validates the identical Worker implementation, though not the identical full commit SHA.
- The designated L3 branch was restored to `7631a8a1655df2db804bdc7fa744bae9169ddf40`.
- L4: `SKIPPED`; no install, Build, Preview, Worker deployment or production operation.

### Explicit shared repository read scope

`CODE_REPOS` is currently a global allowlist. Any authenticated registered account can read the allowlisted repository through the repo-level read endpoints and can initiate its own task-scoped Workbench flow. This is a shared-workspace policy, not per-user repository ACL. Because account registration is enabled, this must be an explicit product/security acceptance if allowlisted repositories are private; otherwise a per-user repository membership policy is required. Do not silently describe this as tenant-isolated read access.

**Workbench hard-constraint item 3 remains OPEN.** The current code/L1/L3 evidence does not close account-side Gateway policy, real Worker runtime bypass evidence, screenshot provider assurance, or the shared-repository access decision. Keep PR #399 Draft/unmerged.


## 2026-12-05 — Workbench branch authorization-store fail-closed regression

- Code fix commit: `a76e16ce942f63b73c3ad8f08057b24d15e8ebc9`.
- Test harness correction commit: `534dd53a6a97c6edf28d477ad289318d827b8472`.
- Current tested PR head: `534dd53a6a97c6edf28d477ad289318d827b8472`.
- Finding: `codeWorkbenchBranchCreateUnlocked()` treated a failed read of the per-user/repository branch authorization record as if no branch record existed, potentially allowing branch creation to proceed without knowing the existing task binding. `codeWorkbenchBranchCurrent()` made the same error-to-absence conversion.
- Fix: both resolvers now return HTTP 503 on KV read failure and reject malformed non-object/array records. The branch-create path performs no GitHub branch inspection/creation after a failed authorization-record read.
- Regression tests: `TSP-035` proves branch creation stops before GitHub side effects on KV read failure; `TSP-036` distinguishes KV outage, malformed record and a genuinely absent record.
- Initial L1 run `47440770834` on `66aa8cb509b76bf5dc9d22b7e36ed4ef03a5c602` failed 2/960 because the newly added test harness used an incorrectly escaped source-boundary delimiter. Complete logs were inspected; this was a test-harness defect, not a product assertion failure. The delimiter was corrected in `534dd53a6a97c6edf28d477ad289318d827b8472`.
- L1 [Run 47440893572](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47440893572): **960/960 PASS, 0 failed** on the exact current head.
- L2: `NOT_REQUIRED`. L3: not run for this change. L4: `SKIPPED`; no dependency installation, Build, Preview, Worker deployment or production operation.
- Workbench hard-constraint item 3 remains OPEN. This closes only the identified branch-authorization KV error-to-absence gap; it does not close connection-time DNS rebinding/egress, provider-side screenshot fetch assurance, real isolated Worker runtime bypass evidence, or the shared-repository read-scope decision. PR #399 remains Draft and unmerged.


## 2026-12-05 — malformed persisted branch-binding rejection and exact L1 closure

- Follow-up code hardening: `codeWorkbenchBranchCreateUnlocked()` and `codeWorkbenchBranchCurrent()` now reject a non-null malformed branch record, missing/invalid branch ref, traversal segments, and a non-empty malformed task ID with HTTP 503. A genuinely absent KV record remains distinguishable from a failed read; legacy records with a valid `code/*` branch and no task ID retain the explicit migration path.
- This closes the newly identified malformed-record downgrade/relink edge at the branch-current boundary. It does not broaden legacy authorization; task-bound actions still require the persisted owner/repo/task/manifest/checkpoint binding.
- Final tested code/test SHA: `516096d87b025527ef85c59d930676586f3c8f59`.
- L1 [Run 47441590919](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47441590919): **960/960 PASS, 0 failed**. TSP-035 and TSP-036 passed, including KV outage, malformed records and absent-record distinction.
- Failure-log trail: Run `47441480726` initially exposed that older VM test harnesses did not inject `codeVerifyRef`; TSP-035/036 themselves passed. The resolver was adjusted to retain production validation when the helper exists and to keep the same strict `code/*`/path-segment checks in isolated harnesses. The corrected exact SHA is the only accepted PASS.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Workbench hard-constraint item 3 remains OPEN. Remaining gates: account-side isolated Gateway/VPC and connection-time DNS/egress evidence; independent provider-side screenshot-fetch assurance (screenshot route stays fail-closed); real isolated Worker runtime bypass evidence; explicit shared-repository read-scope acceptance or per-user ACL.


## 2026-12-05 — strict persisted task ID shape

- Further hardening on top of the branch-record fail-closed change: a persisted `task_id` is now either truly absent/null/empty (the explicit legacy state) or a valid string task ID. Falsey non-strings such as numeric `0`/boolean `false`, whitespace-only strings, objects and malformed strings are rejected instead of being treated as an unbound legacy record.
- Both branch creation and branch-current resolution enforce this distinction. TSP-035/036 include numeric/boolean/whitespace malformed cases.
- Final exact code/test SHA: `47ea7aa3cda7356e4282672db5ce203d916a9242`.
- L1 [Run 47441990815](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47441990815): **960/960 PASS, 0 failed**; TSP-035 and TSP-036 passed.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN; outstanding egress/Gateway runtime evidence, third-party screenshot fetch assurance, real isolated Worker bypass evidence and shared CODE_REPOS read-scope decision remain unchanged.


## 2026-12-05 — pending discard, cron expiry and branch-delete authorization closure

- New finding: authenticated `/api/code/force-clear` reached `codePendingDiscard()`, which deleted a user's pending temporary branch without revalidating its persisted task Manifest/checkpoint through the unified policy.
- Fix: task-bound pending discard now strictly loads the exact user/repo/task record, validates Manifest, branch, base ref/SHA and every edited path, then requires `workbench.branch.discard` policy approval before acquiring the DO discard lock or calling GitHub. Missing/corrupt/cross-task/read-failed records default-deny. Legacy records without task IDs use the explicit user/repo/branch-scoped legacy policy and also default-deny if that policy rejects.
- New finding: the scheduled KV pending-expiry sweep previously treated KV read failure as absence and could delete records without verifying the key's user/repo scope, task checkpoint or policy. It now distinguishes read failure from absence, derives user/repo from the exact key, verifies allowlisted repo equality, validates task/manifest/checkpoint/path bindings and discard policy, then deletes the branch and key. Failures retain the record.
- Defense in depth: `codeDeleteBranch()` now independently enforces `CODE_REPOS` allowlisting in addition to the `code/*` ref constraint, protecting every caller including cleanup paths.
- Regression tests: TSP-037 (force-clear cross-task, task-record read failure, out-of-scope path, policy denial, legacy denial and authorized cleanup); TSP-038 (cron key/repo mismatch, KV read failure, task mismatch, policy denial and authorized cleanup); TSP-039 (repo allowlist and code/* branch constraints).
- Final exact code/test SHA: `ca74020cf9431cb5ee098f7389f9611fe3380840`.
- L1 [Run 47443614068](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47443614068): **963/963 PASS, 0 failed**. TSP-037/038/039 all passed. Test harnesses for older branch deletion tests were updated to inject the repository guard; the prior run `47443476652` failed only because those isolated harnesses omitted the new helper.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN. Outstanding gates: account-side Gateway/VPC and connection-time DNS/egress evidence; third-party screenshot provider fetch assurance (route remains fail-closed); real isolated Worker runtime bypass evidence; explicit shared CODE_REPOS read-scope acceptance or per-user ACL.


## 2026-12-05 — branch discard/merge authorization-record failure closure

- `codeWorkbenchBranchDiscardUnlocked()` no longer treats a failed KV authorization-record read as an absent branch and false-success. It returns 503; malformed branch refs and falsey/non-string task IDs are rejected; task-bound discard uses strict task-record reads and verifies owner/repo/task/Manifest/checkpoint branch/base ref/base SHA before policy approval.
- `codeWorkbenchBranchMergeUnlocked()` now also distinguishes KV read failure (503), absent branch (404), malformed record (503), and invalid task/checkpoint binding (403). It uses strict task-record reads and verifies exact owner/repo/task/branch/base ref/base SHA before merge policy evaluation.
- Regression tests TSP-040/041 cover KV outage, malformed task IDs, absent record distinction, and no accidental legacy downgrade.
- Final exact code/test SHA: `0b9fa93f86a4ce02217a14183487c9be2a0037e6`.
- L1 [Run 47444075975](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47444075975): **965/965 PASS, 0 failed**. The first run `47443942986` exposed five existing acceptance fixtures using placeholder base SHAs; complete logs showed the new exact checkpoint-SHA validation was working. Fixtures were corrected to valid 40-character SHAs, and the corrected exact SHA passed.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN; outstanding gates are connection-time DNS/egress enforcement and Gateway/VPC evidence, provider-side screenshot-fetch assurance, real isolated Worker runtime bypass evidence, and shared CODE_REPOS read-scope acceptance or per-user ACL.


## 2026-12-05 — branch discard/merge KV failure and binding validation

- Manual discard now returns 503 when the branch authorization record cannot be read; it no longer reports success as if the branch were absent. Malformed branch/task bindings are rejected, and task-bound discard validates strict task record identity plus checkpoint branch/base ref/base SHA before policy approval.
- Manual merge now returns 503 for KV read failure, 404 only for a genuinely absent record, and rejects malformed branch/task bindings. It performs strict task-record reads and validates exact owner/repo/task/branch/base ref/base SHA before merge policy evaluation.
- TSP-040/041 cover the discard and merge fail-closed paths.
- Final exact code/test SHA: `0b9fa93f86a4ce02217a14183487c9be2a0037e6`.
- L1 [Run 47444075975](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47444075975): **965/965 PASS, 0 failed**. The first run `47443942986` exposed five existing acceptance fixtures using placeholder base SHAs; logs confirmed the exact SHA validation was correct. Fixtures were corrected to valid 40-character SHAs before the passing run.
- L2: `NOT_REQUIRED`; L3: not run; L4: `SKIPPED`. No install, Build, Preview, Worker deployment or production operation.
- Item 3 remains OPEN: shared CODE_REPOS read scope is still global across authenticated users and requires a product decision (shared access vs per-user ACL); connection-time DNS/egress and Gateway/VPC evidence, provider-side screenshot-fetch assurance, and isolated Worker runtime bypass evidence remain outstanding.

## 2026-12-05 — Per-user Workbench repository read ACL selected and implemented

The product decision is **per-user repository isolation** (the user's option 2). This supersedes the earlier open decision and the historical description of global shared CODE_REPOS reads; those entries remain as historical snapshots, not current behavior.

- CODE_OWNER can read every repository in the global CODE_REPOS allowlist.
- Every other authenticated user is denied by default. Access requires an explicit owner-issued read ACL for the exact user and exact repository.
- ACL records use the code:repo-acl:v1: KV namespace and are included in the hard-KV write-failure boundary. Read/write failures, malformed records, repo/user mismatches and unsupported permissions fail closed (503/403/400 as applicable).
- PUT and DELETE /api/code/repo-acl are owner-only grant/revoke operations. Only read can be granted; repository write authority remains owner-only.
- /api/code/repos and /api/code/projects expose only repositories readable by the authenticated user. File/tree reads, AI completion, project context, preferences, memory, branch current/diff, logs, runs, tasks and history enforce the same user/repository ACL. Direct codeGetFile and codeFileTree helpers enforce it too.
- The tree endpoint now preserves ACL 403/503 statuses instead of flattening them to 400.
- TSP-042..048 cover owner access, non-owner default deny, exact user+repo grant/revoke, KV outage and malformed-record fail-closed behavior, direct helper denial before GitHub network calls, and route/helper wiring.
- Exact tested code/test SHA: 9114fa5fa48713f984015359bf2635297d4e816c.
- L1 Run 47447906200: **972/972 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-042..048 are tests 848–854 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED (not run). L4: SKIPPED. No dependency installation, Build, Preview, Worker deployment or production operation.
- Current PR #399 head at this evidence point is 9114fa5fa48713f984015359bf2635297d4e816c; it remains Draft and unmerged.
- This closes the repository read-scope product decision and the local ACL implementation/test gate only. Workbench hard-constraint item 3 remains OPEN pending connection-time DNS/egress and Gateway/VPC evidence, independent screenshot-provider fetch assurance, and real isolated Worker runtime bypass evidence.

## 2026-12-05 — ACL HTTP route status and principal propagation regression

- Added TSP-049 to execute the real /api/code/file and /api/code/tree HTTP route branches with an isolated authenticated principal and controlled read-helper responses.
- Verified that the authenticated principal is passed into both read helpers, file ACL denial remains HTTP 403, and tree ACL-store failure remains HTTP 503 at the HTTP response boundary.
- L1 [Run 47448456886](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47448456886): **973/973 PASS, 0 failed, 0 skipped** on exact code/test SHA e7608ae0aac2a03f30f249257518dc6a41d532e2. TSP-049 is test 855 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.
- The previous attempt Run 47448289810 failed only in the newly added VM test harness due to source assembly syntax. The full log was inspected; the test was simplified to inject the authenticated-principal stub while executing the real route branches. The corrected SHA above is the only PASS evidence.
- PR #399 remains Draft and unmerged. This adds HTTP-boundary unit evidence; it does not substitute for the still-open real isolated Worker runtime bypass evidence.

## 2026-12-05 — actual Worker.fetch ACL lifecycle integration

- Added TSP-050 using the imported Worker module's real default fetch handler, not a VM-extracted helper or static source assertion.
- The test executes authenticated HTTP requests against a mock KV binding and controlled GitHub API transport: guest default deny before network I/O; CODE_OWNER read; owner grant; guest read after grant; non-owner grant rejection; owner revoke; guest denial after revoke; ACL KV read failure returns 503 before GitHub I/O.
- L1 [Run 47448768156](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47448768156): **974/974 PASS, 0 failed, 0 skipped** on exact code/test SHA 58992178879b3394a796785d6b6eb0a1d1dbe25f. TSP-050 is test 967 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.
- This is actual Worker.fetch/module-level integration with mocked bindings and network, stronger than isolated helper tests; it is **not** a deployed Cloudflare edge runtime test and does not close the real isolated Worker bypass gate.

## 2026-12-05 — close code-task and confirmation entry-point ACL bypasses

A further entry-point audit found that the internal codeProject path created task state and could clean an older pending branch before reaching the already-protected file/tree helpers. Direct codeConfirm could also load/claim a pending operation before checking the repository ACL. Both now check the exact user/repository ACL before those side effects.

- codeProject returns 403/503 before task creation, pending load/discard, repository reads, model invocation or temporary-branch creation when ACL is denied/unavailable.
- codeConfirm returns 403/503 before pending load, operation claim, branch deletion or merge when ACL is denied/unavailable.
- TSP-051 and TSP-052 verify both denial and KV-unavailable paths and assert zero downstream side effects.
- L1 [Run 47449564766](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47449564766): **976/976 PASS, 0 failed, 0 skipped** on exact code/test SHA c791b85c92be3fcd8dcd724091259f71e88ab76c. TSP-051/052 are tests 856–857 in the run log.
- The preceding run [47449449367](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47449449367) exposed one stale TSP-021 test harness missing the new ACL dependency. The full log was inspected; the fixture was updated to inject an explicit allow result. The corrected SHA above is the only PASS evidence.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.

## 2026-12-05 — pending endpoint ACL and owner-only mutation boundary

- /api/code/pending was another repository-scoped read surface that previously loaded pending diffs and could advance automatic repair before a repository ACL check. It now checks the exact user/repository ACL before loading pending state or reading the branch.
- Pending auto-debug advancement and expired-branch cleanup are owner-only. Read ACL users may inspect their own pending view, but cannot trigger repair or destructive cleanup.
- codeProject and codeConfirm now require both repository read ACL and owner identity before task creation, pending cleanup, confirmation, or shared project-context writes. /api/code/force-clear and expired-pending cleanup also enforce owner-only operation.
- TSP-050 now additionally verifies a guest without ACL receives 403 from /api/code/pending before the private code:pend KV record is read.
- TSP-051/052 verify revoked/unavailable ACL and read-only non-owner denial before code task or confirmation side effects. TSP-053 verifies owner-only pending advancement and destructive cleanup route ordering.
- L1 [Run 47450229807](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47450229807): **977/977 PASS, 0 failed, 0 skipped** on exact code/test SHA bad6b6ae236e6417faec1d97e3233e2f04f06373. TSP-051..053 are tests 856–858 in the run log.
- L2: NOT_REQUIRED. L3: SKIPPED. L4: SKIPPED. No install, Build, Preview, Worker deployment or production operation.

## 2026-12-05 — Workbench read-only side-effect and write-route authorization closure (local L1)

New code-level gaps found during the continued audit and fixed:

- A read-only user's /api/code/pending request could enter the legacy KV expiry fallback, which previously deleted an expired temporary GitHub branch and cleared the KV record. codePendingLoad now supports an explicit cleanup gate; /api/code/pending disables expiry cleanup for read-only ACL users. The actual Worker-fetch regression verifies the expired record remains and no GitHub request is issued.
- Chat confirmation previously loaded pending state before the owner check. codeChatEntry now rejects non-owner confirmation before any pending read.
- /api/code/confirm previously flattened helper ACL 403/KV 503 into HTTP 400. It now preserves the helper status.
- codeWorkbenchWithLock now checks owner and CODE_REPOS scope before branch-current reads, preview refreshes, or lock side effects. Non-owner attempts are rejected before those side effects.
- Workbench code/chat, branch create/reject/save/preview/merge/discard, rollback and parallel-start routes now preserve helper authorization/policy status instead of flattening it to generic 400/502.

Regression evidence:
- TSP-050 actual Worker fetch() test now covers owner access, non-owner default deny, explicit grant/revoke, ACL KV outage, read-only expired-pending non-destructive lookup, read-only confirm denial and confirm 503 propagation, plus branch-create denial before GitHub I/O/task writes.
- TSP-055 chat confirmation owner check ordering.
- TSP-056 confirm route HTTP status propagation.
- TSP-057 branch write authorization before branch-current reads and lock side effects.
- TSP-058 write-route status propagation.
- Exact tested code/test SHA:  ac9f22953f54852cc142c5c62c13b5cb6021bdff.
- L1 [Run 47460895809](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47460895809): **982/982 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-055..058 are tests 860–863; TSP-050 is test 975.
- L2: NOT_REQUIRED. L3 and L4: SKIPPED, not passed. No package/browser installation, Build, Preview, Worker deployment, Cloudflare resource mutation or production operation.
- Current PR #399 head at the tested point: ac9f22953f54852cc142c5c62c13b5cb6021bdff; keep Draft and unmerged.

The per-user repository read ACL product decision is closed (CODE_OWNER reads all allowlisted repos; other users default deny and require an exact user+repo read grant; write remains owner-only). This does NOT close Workbench hard-constraint item 3 as a whole.

Remaining item-3 proof gates:
1. Connection-time DNS rebinding prevention and Gateway/VPC egress enforcement. Worker EGRESS remains intentionally unbound; hostname and redirect checks plus L1 mocks do not prove DNS resolution is pinned at connection time.
2. Independent provider-side fetch/DNS assurance for Microlink/thum.io. Screenshot endpoint remains fail-closed and does not forward target URLs.
3. Real isolated Cloudflare Worker runtime bypass evidence. The local actual-Worker fetch() tests are L1, not L3. The separate Cloudflare E2E workflow provisions/deploys a temporary Worker/KV/DO and is not equivalent to local evidence; do not run it or mutate Cloudflare resources without the applicable explicit authorization and enabled isolated test conditions.

**Workbench hard-constraint item 3 remains OPEN.** Continue independent L0/L1 implementation and tests; do not merge PR #399 or claim the full audit item complete.

## 2026-12-05 — Read-only branch inspection and outbound URL guard follow-up

Further read-only and outbound URL audit results:

- codeWorkbenchBranchCurrent now accepts a readOnly mode. Read-only callers do not delete stale branch metadata, auto-create task/checkpoint records for legacy branches, or refresh pending previews. Legacy branch records without a task binding return a controlled 409 and require owner-controlled repair.
- /api/code/branch/current, branch diff, and AI completion use the readOnly mode. Branch diff preserves the helper's 409 status.
- TSP-050 actual Worker fetch test now verifies read-only branch current/diff on legacy state cause no KV puts/deletes and no GitHub requests.
- TSP-059 verifies all read-only call sites and the helper's side-effect guards.
- EGRESS-010 verifies the search-evidence reader uses EGRESS, forces manual redirects, and rejects private redirect destinations before a second request.
- EGRESS-011 verifies WHATWG URL normalization canonicalizes decimal, hexadecimal, octal and shortened IPv4 literals to private IPv4 before the host guard; all are rejected before EGRESS.
- Exact tested code/test SHA: 09dd663edfb4b063c89e2eb2746d77bc04e8178f.
- L1 [Run 47461982988](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47461982988): **985/985 PASS, 0 failed, 0 skipped** on that exact SHA. TSP-059 is test 866; TSP-050 is test 978; EGRESS-010/011 are tests 417/418.
- L2: NOT_REQUIRED. L3/L4: SKIPPED, not passed. No package/browser installation, Build, Preview, Worker deployment, Cloudflare resource mutation or production operation.
- Keep PR #399 Draft and unmerged. Workbench hard-constraint item 3 remains OPEN.

Connection-time DNS rebinding and Gateway/VPC egress enforcement still require evidence from the actual isolated EGRESS gateway/network. The Worker adapter's manual redirect policy, IP-literal checks and L1 mocks do not prove DNS resolution is pinned at connection time. The third-party screenshot proxy remains fail-closed; independent Microlink/thum.io provider-side fetch assurance is still absent. Local Worker fetch tests are L1, not isolated Cloudflare Worker runtime L3 evidence.

## 2026-12-05 09:42 +08 — current-head ACL/egress regression and Cloudflare read-only diagnosis

- Current PR #399 head and exact code/test SHA: `06697ecc5e19131cb86d20b696d126f0cfc48d6a` (the L1 run's `head_sha` is this exact commit).
- L1 [Run 47463046364](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47463046364): **986/986 PASS, 0 failed, 0 skipped**. The complete job log confirms TSP-049 (authenticated file/tree route status propagation) and TSP-050 (actual Worker `fetch()` lifecycle: owner read, non-owner default deny, exact grant/revoke, ACL KV outage, no GitHub I/O on denial, read-only pending/branch no-side-effect checks, and write/confirm denial) both pass. EGRESS-001..012 are included in this L1 run.
- L2: `NOT_REQUIRED` for the impact plan. L3 and L4 jobs were `SKIPPED`, not PASS. The existing Cloudflare runtime E2E workflow is currently gated by `GLOBAL_INSTALLATION_FREEZE`; no attempt was made to override the freeze or install dependencies.
- Read-only Cloudflare diagnosis [Run 47463053841](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47463053841) completed successfully using GET-only requests and did not deploy a Worker or mutate Cloudflare resources. It confirms deployed Worker settings are readable (HTTP 200) and **no `EGRESS` VPC binding is present**. Gateway account/configuration/rules, virtual-network and VPC-service endpoints returned HTTP 403 (the diagnostic token lacks those read permissions); private-routes endpoint returned HTTP 200. Therefore Gateway/VPC policy configuration and connection-time DNS enforcement remain **unverified**, not absent and not passed.
- The new isolated Worker-runtime test is local L1 evidence only. It does not substitute for the real Cloudflare isolated runtime L3. DNS rebinding at connection time is not proven by URL/IP-literal checks or mocked EGRESS calls.
- Screenshot proxy execution remains deliberately fail-closed (`SCREENSHOT_EGRESS_UNVERIFIED`); no claim is made about Microlink/thum.io provider-side fetch guarantees.
- No Build, dependency/browser installation, Preview, Worker deployment, production operation, or Cloudflare resource mutation occurred.

**Workbench hard-constraint item 3 remains OPEN.** Local authorization and regression coverage has materially advanced, but real isolated Worker L3, connection-time DNS/Gateway egress evidence, and independent screenshot-provider fetch assurance remain outstanding. Keep PR #399 Draft and unmerged.


## 2026-12-05 13:38 +08 — PR #399 exact L1/L2 evidence classification correction

- Latest tested code/test SHA: `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`; [Run 47484568360](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484568360) completed **987/987 PASS, 0 failed, 0 skipped**.
- This was a controlled `workflow_dispatch` run, not a PR-event run. The job log explicitly records `fallbackReason=invalid-or-missing-base-sha`; no PR base SHA or `github.event.before` was supplied. The planner therefore selected all 55 Node test files as the complete L1 fallback and produced `L2_FILES=[]`.
- Correct classification: the full 987-test Node suite passed; L2 was **not separately selected or executed** because this manual dispatch lacked a base SHA. Do not describe L2 as `NOT_REQUIRED by impact analysis`. The fallback still ran the complete Node suite, so no Node tests were omitted.
- L3/L4 were SKIPPED, not PASS. No Build, Preview, Worker deployment, production operation or Cloudflare resource mutation occurred.
- This note supersedes earlier PR #399 entries that inaccurately described this run's L2 status as NOT_REQUIRED by impact analysis. For separate L1/L2 evidence, a PR-event run with a valid base SHA is required.


## 2026-12-05 13:42 +08 — latest PR-event validation on synchronized PR #399 head

- Current PR head tested by PR event: `14cf1f7117d4f3535b84ed6f395858fc2460183c`; PR base is current main `3cd5adc96314b7090d05c47539213338ee278361`. The remediation branch is now 0 commits behind main.
- PR [Run 47484980527](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484980527) completed successfully: L1 full-suite fallback **987/987 PASS**; L2 not separately selected/executed; L3 GitHub branch/PR lifecycle and Workbench merge transaction E2E **PASS**; L4 **SKIPPED** because no UI/device paths changed.
- The L1 planner explicitly records `fallbackReason=unmapped-change:.github/copilot-instructions.md`, selects all 55 Node test files as L1, and leaves L2 empty. This is a conservative full-suite fallback, not an impact-based L2 NOT_REQUIRED result. All Node tests ran; no Node tests were omitted.
- L3 job log confirms disposable GitHub branch/PR lifecycle E2E passed and the Workbench merge transaction created a temporary target merge commit, verified history/two parents/merged file, tested non-fast-forward CAS rejection, cleaned all disposable refs, and verified the production `main` SHA remained unchanged.
- The tested code/test content is unchanged from `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`; comparison from that code/test SHA to the current PR head contains documentation-only changes.
- This L3 result is GitHub lifecycle/Worker merge API evidence only. It is not Cloudflare isolated Worker runtime, DNS rebinding or Gateway/VPC egress evidence. L4 is not PASS.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. No production merge/deploy or Cloudflare resource mutation occurred.


## 2026-12-05 13:46 +08 — corrected layered planner and exact PR-event PASS

- Planner fix: Markdown files are ignored when mixed with runtime changes so they do not force a full-suite fallback; docs-only changes still fall back to the complete Node suite. `wrangler.toml` changes select L1/L2 and L3, but do not trigger the unrelated Pages/iPhone/iPad device matrix; Playwright/browser configuration still selects L4.
- Regression tests cover mixed Markdown + `worker.js` retaining separate L1/L2, docs-only full-suite fallback, and Wrangler Worker config not selecting L4.
- First validation attempt [Run 47485204747] failed for two diagnosed reasons: the new planner test fixture asserted against test names not present in its local `allTests` fixture, and the old planner treated `wrangler.toml` as an L4 trigger, causing prepared-tooling restore to fail before any Preview/browser action. Fixed the fixture to use declared test files and narrowed L4 to Playwright/browser config. The stale follow-up run 47485313984 still used the pre-fix test SHA and is superseded.
- Corrected PR-event [Run 47485360631](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47485360631) on code/test SHA `4e71e5fd8f228a36021a0e20d65e5e17af7ab4f7`: **L1 866/866 PASS; L2 124/124 PASS; L3 GitHub branch/PR lifecycle and Workbench merge transaction E2E PASS; L4 SKIPPED by scope**. Total Node tests: 990. No failure or skip within L1/L2.
- L3 disposable GitHub API evidence confirms branch/PR lifecycle, Worker merge helper two-parent history and merged-file behavior, non-fast-forward CAS rejection, disposable ref cleanup, and unchanged main SHA. This is not Cloudflare isolated Worker runtime or DNS egress evidence.
- Current PR head `4c4901ae12a3d3cedc118771e55d60be94693453` differs from tested code/test SHA only by the documentation update to this strategy file; no source or test files changed after the tested SHA. PR base remains current main `3cd5adc96314b7090d05c47539213338ee278361`; branch is 0 commits behind main.

**Workbench hard-constraint item 3 remains OPEN.** This closes the local L1/L2 and GitHub lifecycle validation for the current source changes, not the Cloudflare DNS/Gateway/VPC or isolated Worker runtime proof gates. Keep PR #399 Draft and unmerged; no Pages Preview, Worker deployment, production merge or Cloudflare resource mutation occurred.


## 2026-12-05 14:02 +08 — selected Feishu chat resource boundary verified

- Latest source/test SHA: `9352a5c33ad83aea41df44df4421c1184bf78208`; latest PR-event [Run 47486680451](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47486680451): **L1 872/872 PASS; L2 124/124 PASS; L3 GitHub branch/PR lifecycle + Workbench merge transaction E2E PASS; L4 SKIPPED by scope**. Total Node tests: 996 passed, 0 failed, 0 skipped across L1/L2.
- PR head `568cba3f2c9827d6ff2c6608d11da02080ecbaa9` differs from tested source/test SHA only by this documentation update; no source or test files changed after the tested SHA. PR base is current main `3cd5adc96314b7090d05c47539213338ee278361`; branch is 0 commits behind main.
- Fixed group-member identifier validation: arbitrary email/malformed/short strings now fail at the policy layer; valid Feishu open_id characters/length are aligned across the dangerous-operation matcher, policy check and executor normalizer. FSP-035 covers the boundary.
- Fixed chat-target binding: `find_chat` returns typed chat candidates; exact unique user-named matches are selected, ambiguous candidates are persisted as `selected:false`, and only a user reply naming a candidate chat_id promotes it to `selected:true`. Shared `workbenchPolicyDecision` rejects unselected claims.
- `search_messages` now reads only the bound current chat or a selected `feishu_chat/chat_id`; name-only chat arguments are rejected. `add_to_group` requires a selected chat_id and selected member open_ids; its confirmation includes the exact chat_id and its executor does not re-resolve a group name after confirmation.
- FSP-036..039 and TOOL-SCHEMA-006 cover name-only denial, current-chat binding, missing/mismatched/unselected resource claims, ambiguous candidates, explicit user chat_id promotion and executor target binding. No Feishu API calls or group/member state changes were performed.
- The immediately preceding failed L1 run `47486437615` was caused by stale tests still asserting the removed name-only chat alias, old resource claim shapes, and one incorrect expected shared-policy reason. Those assertions were updated to the new selected-chat contract; the corrected Run 47486680451 is the PASS evidence. L2 and L3 were successful in the failed run as well, but only the corrected run is the accepted full result.
- This closes additional local service-side resource binding gaps; it does not establish Cloudflare DNS pinning, Gateway/VPC egress enforcement or isolated Worker runtime behavior.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. No production merge/deploy, Pages Preview, Feishu mutation or Cloudflare resource mutation occurred.

## 2026-12-05 14:23 +08 — FSP-056 hyphenated open_id regression and exact-head validation

- The current Worker implementation uses the same Feishu open_id contract across the dangerous-operation matcher, policy gate and member parser: `ou_[A-Za-z0-9_-]{6,128}`. Added FSP-056 in `tests/workbench-tool-scope-policy.test.cjs` to execute the actual extracted Worker identity/member helpers and policy evaluator: hyphen/underscore IDs are accepted only with a typed selected directory claim; `selected:false`, email, arbitrary text and short IDs are denied.
- Two initial attempts failed only in the new test's source-extraction delimiters. Full L1 logs for Runs 47488464580 and 47488539621 identified the exact bad newline escape. The fixture was corrected; no production logic was weakened, no assertion was removed, and no test was skipped.
- Exact current branch commit/test SHA: `7d8715403c712c62a4aef6138c24e2c7cddecfef`. PR-event Run [47488595264](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47488595264): **L1 874/874 PASS; L2 124/124 PASS; L3 PASS** (disposable GitHub branch/PR lifecycle and Worker merge transaction/CAS E2E); **L4 SKIPPED by scope**. FSP-056 passed as L1 test 868. No failures or skips within L1/L2.
- L3 verified disposable branch/PR cleanup, two-parent Worker merge history, merged file, non-fast-forward CAS rejection, and unchanged main SHA. This is GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime evidence.
- No Build, dependency/browser installation, Pages Preview, Worker deployment, production operation or Cloudflare resource mutation occurred. Installation-freeze status remained active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding/Gateway egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. `wrangler.toml` still intentionally has no EGRESS binding. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:31 +08 — tuple-array HeadersInit credential bypass fixed and verified

- Review of the shared `rpEgressFetch` boundary found that arrays also expose `forEach()`; checking for a Headers-like `forEach` before `Array.isArray` treated tuple-array `HeadersInit` as a Headers object and enumerated numeric indexes rather than header names. That could miss credential headers supplied as `[['Authorization', ...]]`.
- Fixed the shared adapter to inspect tuple arrays first, validate every [name, value] pair, and reject malformed header entries; actual Headers objects and plain records retain their supported handling. Added EGRESS-013 for Authorization, Proxy-Authorization, Cookie, Cookie2, X-API-Key and X-Auth-Token tuple headers. Every denied request asserts zero EGRESS calls; a safe Accept tuple remains allowed.
- First exact-head Run 47489070389 failed L1 with `Missing expected rejection`. The complete log identified the array-`forEach` branch ordering as the cause. Reordered the branches; no test was removed or skipped.
- Exact source/test SHA: `0a239635406ae94c66b3120e930297d693e8c427`. Corrected PR-event Run [47489170320](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47489170320): **L1 875/875 PASS; L2 124/124 PASS; L3 PASS** (disposable GitHub branch/PR lifecycle and Worker merge transaction/CAS E2E); **L4 SKIPPED by scope**. EGRESS-013 passed as L1 test 336. No failures or skips within L1/L2.
- L3 verified disposable PR/branch cleanup, Worker merge history and two-parent commit, merged file, non-fast-forward CAS rejection, and unchanged main SHA. It is GitHub API/merge-helper evidence, not isolated Cloudflare Worker runtime proof.
- The 14:23 Feishu record's `7d871...` SHA is superseded as the latest source/test SHA by this EGRESS change. No Build, dependency/browser installation, Pages Preview, Worker deployment, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding/Gateway egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. `wrangler.toml` still intentionally has no EGRESS binding. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:49 +08 — EGRESS response streaming memory bound fixed and verified

- Found a concrete response-memory exhaustion gap: both `readPage` and Code Mode `codeSearchReadSource` previously called `response.text()` (buffering the entire untrusted response) and only then sliced the resulting string to 1.5 MB. The post-buffer slice did not bound memory consumed by an oversized remote response.
- Added shared `rpReadLimitedText(response, 1_500_000)`: validates declared Content-Length when present, consumes the response as a byte stream, counts actual bytes independently of headers, cancels the reader immediately on overflow, and decodes incrementally with `TextDecoder`. Both user URL reads and Search Pool evidence reads now use this helper. No global fetch fallback was introduced.
- Added EGRESS-014 for an oversized chunk crossing the byte limit, immediate reader cancellation, and an oversized declared Content-Length. Updated EGRESS-004 and SEARCH-CODE-01 fixtures to exercise real ReadableStream bodies; TSP-028 retains its redirect-focused stub with the new reader dependency supplied.
- First validation Run 47490559398 failed L1. Full log identified two test-fixture incompatibilities, not a production defect: SEARCH-CODE-01 still returned a legacy `text()` mock, and TSP-028's isolated sandbox lacked the new reader/query helper. Updated those fixtures without weakening assertions. The new EGRESS-014 itself passed in the first run.
- Exact tested PR head/source+test SHA: `2262fd0c95b2bbd6c9c7a070a883701203babfaf`. PR-event Run [47490688675](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47490688675): **L1 876/876 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. L1/L2 total 1,000 passed, 0 failed, 0 skipped. EGRESS-014 passed as L1 test 337; SEARCH-CODE-01 and TSP-028 also passed on this exact head.
- L3 verified disposable PR/branch create-close-delete, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, cleanup of disposable refs, and unchanged main SHA. This is GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime proof.
- No Build/deploy workflow, dependency/browser installation, Pages Preview, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Connection-time DNS rebinding prevention and actual Gateway/VPC egress enforcement, independent Microlink/thum.io provider-side fetch assurance, and real isolated Cloudflare Worker runtime bypass evidence remain unproven. Screenshot execution remains fail-closed. Keep PR #399 Draft and unmerged.

## 2026-12-05 14:53 +08 — third-party screenshot fetch risk removed by permanent fail-closed path

- Re-audited the screenshot connector route and the full `worker.js`: the only remaining Microlink/thum.io strings are the historical header comment; the executable route authenticates the caller and returns HTTP 503 `SCREENSHOT_EGRESS_UNVERIFIED` before any provider call. It does not forward the submitted target URL and contains no `fetch()` call.
- This closes the current-release third-party provider SSRF boundary by non-use, not by claiming Microlink/thum.io themselves are safe. Runtime route tests `SCREENSHOT-EGRESS-001/002` prove authenticated requests fail closed and unauthenticated requests return 401, both with zero outbound fetches. `TSP-029` and `EGRESS-001` independently preserve the no-provider-call contract. These tests passed within exact code/test SHA `2262fd0c95b2bbd6c9c7a070a883701203babfaf`, Run 47490688675 (L1 876/876).
- Provider-side DNS assurance is therefore **not applicable while screenshot provider execution remains disabled**. Any future attempt to re-enable a provider must reopen this gate and prove provider-side DNS/IP pinning and redirect isolation before release.

**Remaining Workbench item-3 proof gates:**
1. Connection-time DNS rebinding prevention and actual Gateway/VPC egress enforcement.
2. Real isolated Cloudflare Worker runtime bypass evidence (not GitHub lifecycle/merge API simulation).

The item remains OPEN. Do not enable screenshot execution, add provider fallbacks, bind broad VPC egress, deploy, or mutate real Cloudflare resources to close these gates.

## 2026-12-05 15:12 +08 — explicit resource-selection default-deny migration verified

- Found and fixed a real fail-open path in shared FS_TOOLS/Workbench policy: resource claims were accepted whenever `selected !== false`, and `fsResourceRemember` treated a missing selection flag as selected. Thus legacy/malformed records and server search/list candidates could silently become authorized.
- Shared `workbenchPolicyDecision` now requires `selected === true`. Workbench's own task/path/history/branch claims explicitly mark their server-derived claims selected. FS resource persistence defaults missing flags to false; calendar, table, Drive, Wiki, minute and personal-drive search/list outputs are explicitly unselected candidates. Successful create/add/upload/read results and exact unique directory selections carry explicit selected markers.
- Added `fsResourceUserSelected`: a candidate may be promoted for the current tool call only when the current user message contains its exact opaque token with token boundaries, or an exact unique candidate name. Duplicate names remain denied. Feishu chat/person paths retain their explicit exact-ID selection flow; group member/chat executors independently require `selected === true`.
- Added a versioned KV migration: old v1 records are invalidated because they were written under default-allow semantics; v2 records are accepted only with valid, non-expired, non-future timestamps. Missing flags in v2 normalize to false. Explicit selected records remain selected across ordinary candidate refreshes. This prevents historical KV entries from carrying the old implicit grants forward.
- Regression coverage: TOOL-POLICY-010 now proves missing `selected` is denied; FSP-057 covers v1 invalidation, malformed/future timestamps, v2 default-deny, exact unique user selection, duplicate-name denial and token-prefix collision; FSP-058 ensures all search/list sources remain unselected candidates. Existing FSP-035..058 and full tool-policy suites pass.
- Exact tested source/test SHA: `77e88be225cac1bad18a462ef6f33a3ece744895`. PR-event Run [47492660577](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47492660577): **L1 878/878 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. L1/L2 total 1,002 passed, 0 failed, 0 skipped.
- L3 verified disposable PR/branch lifecycle, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, disposable-ref cleanup and unchanged main SHA. This remains GitHub API/merge-helper evidence, not isolated Cloudflare Worker runtime proof.
- No Build/deploy workflow, dependency/browser installation, Pages Preview, production operation or Cloudflare resource mutation occurred; installation freeze remains active.

**Workbench hard-constraint item 3 remains OPEN.** Current-release screenshot provider risk is closed by non-use (fail-closed route, no third-party URL forwarding). Remaining proof gates are connection-time DNS rebinding/Gateway-VPC egress enforcement and real isolated Cloudflare Worker runtime bypass evidence. Keep PR #399 Draft and unmerged.


## 2026-12-05 — EGRESS-015: non-global Cloudflare route classification

- Read-only Cloudflare egress diagnostics previously classified route CIDRs using `is_private / is_reserved / is_loopback / is_link_local`. Python's `ipaddress` treats shared address space such as `100.64.0.0/10` as neither private nor reserved, so the report could label a non-globally-routable route as safe.
- Changed the diagnostic to use `not ipaddress.ip_network(network, strict=False).is_global`, reporting the broader `non_global` property. This covers shared, private, loopback, link-local, reserved and other non-global ranges; it does not assert that any Cloudflare policy is configured or effective.
- Added EGRESS-015 to lock the diagnostic's global-routability classification. Python spot checks confirmed `100.64.0.0/10`, RFC1918 and ULA are non-global while public IPv4/IPv6 examples are global.
- Exact PR head/source+test SHA: `e567e1c542ddb3f5b108e8d691ee56b0d571c145`. PR-event Run [47520951760](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47520951760): **L1 879/879 PASS; L2 124/124 PASS; L3 PASS; L4 SKIPPED by scope**. Total L1/L2: 1,003 passed, 0 failed, 0 skipped. EGRESS-015 passed as L1 test 741.
- L3 verified disposable GitHub branch/PR lifecycle, full Worker merge helper/two-parent history/merged file, non-fast-forward CAS rejection, preservation of the competing base commit, disposable ref cleanup and unchanged main SHA. This remains GitHub API/merge-helper evidence, not Cloudflare isolated Worker runtime or Gateway/VPC egress evidence.
- The diagnostic workflow itself has **not** been dispatched in this run; no Cloudflare API read result is claimed. No Build/deploy workflow, Worker deployment, Pages Preview, production operation or Cloudflare resource mutation occurred.

**Workbench hard-constraint item 3 remains OPEN.** Remaining proof gates are account-side Gateway/VPC configuration and connection-time DNS/egress enforcement evidence, plus real isolated Cloudflare Worker runtime bypass verification. Keep PR #399 Draft and unmerged.


## 2026-12-05 — Cloudflare egress account read-only inspection

- Used the repository's existing PR #77 controlled dispatch Relay (not a direct/unavailable Connector workflow-dispatch action). The completed diagnostic is [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590), event `workflow_dispatch`, workflow `verify-cloudflare-build-incident.yml`, diagnostic mode `egress`, target branch `audit/tool-policy-task-scope-20261203`, workflow SHA `89c700c288ba9cbfda0b41bb18dd7a3b6bcc31f4`.
- All seven Cloudflare read surfaces returned HTTP 200 with `success=true`: Worker Settings, Gateway account, Gateway configuration, Gateway rules, Virtual Networks, private routes, and VPC Services. No read-permission failure was observed.
- Actual account result: Worker Settings reported `WORKER_VPC_BINDINGS=[]` and `WORKER_EGRESS_BINDING_PRESENT=False`; Gateway rules, Virtual Networks, routes and VPC Services all returned empty lists. Gateway configuration fields for DNS TTL/TLS decrypt/activity/protocol detection were absent or unknown in the returned shape. No account-side VPC/Gateway egress policy can therefore be evidenced as configured.
- The workflow was GET-only. Logs contained no token or account ID, and explicitly recorded no Worker deployment or Cloudflare resource mutation. This is a read-only configuration inventory, not a DNS rebinding attack test or proof of runtime packet behavior.
- EGRESS-015 subsequently corrected CIDR classification to use `ipaddress.ip_network(...).is_global`, because the earlier private/reserved-only test could miss shared address space. The latest code/test validation is Run 47520951760 on `e567e1c542ddb3f5b108e8d691ee56b0d571c145`: L1 879/879, L2 124/124 and L3 PASS; L4 skipped by scope. The remote inventory run predates this diagnostic-only classification refinement and found no routes to classify.

**Workbench hard-constraint item 3 remains OPEN.** Cloudflare read permissions are verified; account-side isolated VPC/Gateway DNS policy and Worker EGRESS binding are absent. Do not create or modify Cloudflare resources without explicit write authorization. Keep EGRESS fail-closed and PR #399 Draft/unmerged.


## 2026-12-05 12:45 +08 — EGRESS-015 exact-head Cloudflare read-only recheck

- Dispatched through the existing controlled Relay: PR #77 comment [7438195066](https://github.com/tianxin1300/openmanus-gateway/pull/77#issuecomment-7438195066); Relay Run [47521363704](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521363704) completed successfully and logged GitHub API HTTP 204.
- Target diagnostic Run [47521371596](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521371596) completed successfully, event `workflow_dispatch`, exact branch head SHA `58c969e6dca254c5e21f2f57e906d709d1325243`.
- All seven read surfaces again returned HTTP 200 with `success=true`. Worker VPC bindings and EGRESS binding remained absent; Gateway rules, Virtual Networks, private routes and VPC Services remained empty. The EGRESS-015 `is_global` classifier executed on the exact latest workflow revision; there were no route CIDRs to classify.
- This reconfirms the account-side egress configuration is absent rather than unreadable. The workflow remained GET-only; no Cloudflare resource, Worker, Pages deployment or production state was changed.

**Status unchanged:** Workbench hard-constraint item 3 remains OPEN pending an authorized isolated VPC/Gateway DNS policy and EGRESS binding, plus real isolated Worker runtime bypass verification. EGRESS remains fail-closed; PR #399 remains Draft/unmerged.


## 2026-12-05 12:54 +08 — EGRESS-016 NAT64 local-use hardening

- **Code commit:** `0c9c703950e59323f400155cd426ddecd1b3ba31`; shared URL egress guard `rpPrivate()` now rejects the IPv6 NAT64 local-use prefix `64:ff9b:1::/48` before calling the EGRESS binding.
- **Test/head commit:** `58df0ec4986a9d6862a523d9033f29acfec9979f`; EGRESS-016 covers `64:ff9b:1::/48`, IPv4 `192.0.0.170/31` (already covered by the existing `192.0.0.0/24` rejection), and ordinary public-address controls. An initial test-fixture error was traced from the L1 log and corrected; no production assertion was weakened.
- **Exact-head Actions Run:** [47521997796](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47521997796) on `58df0ec4986a9d6862a523d9033f29acfec9979f`: L1 **880/880 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle/Workbench merge transaction **PASS**, L4 **SKIPPED by change scope**. L1/L2 total: **1,004 passed, 0 failed, 0 skipped**.
- This is local URL-classification hardening only. It does **not** prove connection-time DNS pinning, Gateway DNS policy, VPC egress enforcement or isolated Cloudflare Worker runtime bypass resistance. Latest read-only inventory still found no EGRESS binding / isolated VPC / Gateway rules / routes / VPC Services.
- **Workbench hard-constraint item 3 remains OPEN.** Keep EGRESS fail-closed; PR #399 remains Draft/unmerged. No Cloudflare resource mutation, Worker deployment, production deployment or main merge occurred.


## 2026-12-05 12:57 +08 — EGRESS-017 actual Worker route fail-closed regression

- Added EGRESS-017 in `tests/third-party-egress-boundary.test.cjs`: imports the actual Worker module and exercises `worker.fetch()` for `POST /api/fetch`. It proves unauthenticated requests return 401; authenticated arbitrary-URL reads without the EGRESS binding return an explicit failed-read result; and no global `fetch` fallback is invoked.
- **Exact tested commit:** `62d8dbb2966c92e7dac16e2cdcef0d0708a209b4` (Worker implementation remains at `0c9c703950e59323f400155cd426ddecd1b3ba31`; this commit adds the actual-route regression test).
- **Exact-head Actions Run:** [47522356606](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47522356606): L1 **881/881 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle / Workbench merge transaction **PASS**, L4 **SKIPPED by scope**. L1/L2 total: **1,005 passed, 0 failed, 0 skipped**.
- This proves the actual Worker route's authentication and missing-binding fail-closed behavior in the test runtime. It does not prove connection-time DNS rebinding prevention or actual Cloudflare Gateway/VPC enforcement.
- **Workbench hard-constraint item 3 remains OPEN.** No Cloudflare resource mutation, Worker/Pages deployment, main merge or production deployment occurred; PR #399 remains Draft/unmerged.


## 2026-12-05 continued item-3 security remediation — exact tested SHA 74cd2c549ced8b3eded0bdfc5e68f9d39e01d7c8

### Code-level defects found and corrected
- **FSP-059 — approval target re-authorization:** a destructive confirmation previously re-ran the policy check against the model's fresh tool-call arguments while executing the persisted approval arguments. The executor now validates the persisted approval digest first, then re-authorizes the exact persisted payload before any side effect. Regression simulates the approved resource claim disappearing while another resource remains selected; execution is denied.
- **FSP-060 — empty resource selectors:** typed-schema `anyOf` now requires a non-empty selector, preventing empty `file_token` / `token` / ID fields from satisfying presence-only validation.
- **FSP-061 — table scope expansion:** a table named `All Tasks` previously matched the broad `/^all/i` shortcut and could expand a write/clear request to every configured table. Global selection now requires exact `all` / `all_N` or explicit all-table wording; table-name selection remains scoped to the named table.
- **TSP-042 — sensitive repository paths:** Workbench path protection now blocks common secret-bearing files and credential stores, including `secrets.json`, credential/token/API-key files, service-account/client-secret files, `.aws/`, `.ssh/`, `.docker/`, `.kube/`, `.npmrc`, `.pypirc`, `.netrc`, and `kubeconfig`, while retaining ordinary source/document paths.
- **EGRESS-016 — NAT64:** the RFC 6052 well-known `64:ff9b::/96` prefix is decoded and its embedded IPv4 target is checked against the IPv4 special-use policy; the local-use `64:ff9b:1::/48` and embedded private/link-local targets are denied while public NAT64 targets remain eligible.
- **EGRESS-005 — DNS names:** single-label hostnames and special-use suffixes (`.local`, `.internal`, `.test`, `.invalid`, `.example`, `.onion`, `.svc`, `.cluster`, `.alt`, `.arpa`, `.home.arpa`) are rejected. IPv6 literals remain handled by the IPv6 classifier.
- **EGRESS-018 — actual Worker route with EGRESS present:** exercises authenticated `POST /api/fetch` through `Worker.fetch()` with a mocked EGRESS binding, verifies public content uses only EGRESS, and verifies a redirect to loopback is rejected before a second request. Global-fetch fallback remains unused. EGRESS-017 separately covers missing-binding fail-closed behavior and authentication.

### Exact validation evidence
- **Source/test SHA:** `74cd2c549ced8b3eded0bdfc5e68f9d39e01d7c8`.
- **Actions Run:** [47524599790](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47524599790) on that exact SHA — L1 **886/886 PASS**, L2 **124/124 PASS**, L3 GitHub lifecycle and Workbench merge transaction **PASS**, L4 **SKIPPED by change scope**. L1+L2: **1,010 passed, 0 failed, 0 skipped**.
- A preceding test run exposed fixture/source-assembly errors and a regex escaping error during this remediation; those roots were corrected, and only the exact-head successful run above is the current evidence.

### Remaining hard gate — item 3 stays OPEN
- Cloudflare read-only diagnostics still show no isolated VPC network, Gateway rules, private routes, VPC Services, or Worker EGRESS binding.
- Actual DNS-resolution/rebinding behavior under an isolated Cloudflare Worker + Gateway policy is still unverified. The EGRESS mock verifies route behavior and redirect revalidation, not account-side DNS enforcement.
- Keep EGRESS missing => deny. PR #399 remains Draft/unmerged. No Cloudflare account resource mutation, Worker/Pages deployment, main merge, or production deployment occurred.

### 2026-12-05 — approval persistence fail-closed and exact-head verification

- Worker change: configured KV is now authoritative for destructive-tool approval records. A cached isolate-local approval cannot override a missing, expired, or unreadable KV record; KV read errors fail closed. A failed KV write cannot create an in-memory-only approval. A failed KV delete blocks confirmation execution, preventing a still-replayable approval from authorizing a side effect.
- Confirmation continues to execute the exact persisted arguments only, after validating principal/session/task/channel and the argument digest, then re-authorizes those same arguments against the current resource claims.
- Regression coverage: FSP-062 verifies KV/cache precedence, read failure, write failure and delete failure; FSP-063 verifies that a failed durable approval deletion prevents the destructive tool runner from being called. Existing FSP-021/022/023/059 fixtures were updated to assert explicit successful persistence/deletion results.
- Failure-log triage: Run 47527217840 L1/L2 initially had 2 failures in existing FSP-021 and FSP-059 because their test stubs returned undefined after the new explicit-success contract; FSP-062/063 themselves passed. The fixtures were corrected to return true for successful persistence/deletion. No production authorization assertion was weakened.
- Exact validated SHA: d2df0011036954900fecf284fe0bd588405ff9db.
- Actions Run 47527308718: L1 892/892 PASS, L2 124/124 PASS, L3 GitHub lifecycle and Workbench merge transaction PASS, L4 SKIPPED by scope. No Build, browser installation, Preview, Worker deployment, main merge, production deployment, or Cloudflare resource mutation.
- Prior failure triage for this validation window: Runs 47525788055, 47526668028, 47526764532 and 47526823051 exposed stale test harness dependencies/source boundaries around the shared provider transport, Tencent/Baidu/Shanghai bus/Coze helper moves. The final corrections make provider-rotation fixtures include the private-host predicate, align source boundaries to current Worker layout, and assert Coze uses the shared modelProviderFetch transport that enforces redirect:error. Final exact-head Run 47526959271 passed L1/L2 and L3 before the additional approval-persistence change; final Run 47527308718 validates the combined current head.
- WORKBENCH item 3 remains OPEN. This closes the local durable-approval persistence/replay gap only. Cloudflare account-side EGRESS VPC binding, Gateway DNS policy/private routes/VPC Services, connection-time DNS rebinding enforcement, and real isolated Cloudflare Worker runtime bypass evidence remain outstanding. Keep PR #399 Draft and unmerged.


## 2026-12-05 22:22 +08 — Workbench task-binding legacy-path closure and current Cloudflare inventory

### Code-level authorization gap corrected
- Found that codeWorkflowContext could reach the owner-confirmed legacy workflow path for a non-main ref without a persisted branch/task record when KV was configured. It also auto-generated a task ID for an old branch record that had no task ID, despite that record having no immutable Manifest/checkpoint.
- The policy now denies a non-main workflow ref when configured KV has no exact persisted branch/task authorization. A legacy branch record without a task ID is no longer upgraded into workflow authority: it must be recreated through the normal task flow with an immutable Manifest and checkpoint. The explicit owner-confirmed main path remains available; missing KV in isolated development remains a distinct expected environment, not a storage outage.
- Regression coverage: TSP-064 denies a new unbound non-main ref before synthetic task creation; TSP-065 denies an old branch record without task ID; TASK-WORKFLOW-04 now asserts that legacy branches without persisted task Manifest/checkpoint are rejected. TSP-032 still passes for the expected no-KV isolated environment.

### Exact validation and failure-log triage
- Initial exact-SHA Run 47529861916 on 5f9d0a5a9583cfb803f2365c242ea49250ddd6a1 failed 2/1017: TASK-WORKFLOW-04 (the new guard blocked the existing legacy-branch migration fixture) and TSP-032 (the guard incorrectly rejected the no-KV isolated-development path). Full job log was inspected; this was a compatibility-boundary defect, not an infrastructure failure.
- Intermediate correction Run 47529990916 on 47456dfb0d16ae4e020e8c78efa3584a76240b9d passed L1 1017/1017; L2 was not selected by impact analysis.
- After closing the unsafe legacy-record auto-upgrade path, exact-head Run 47530121513 on c2671168fa5b47e40e602026566ab7b886206b6e passed L1 1018/1018, 0 failed. L2 was not required by the changed-file impact plan; L3 and L4 were skipped by scope. This is L1 evidence only, not a full Workbench item-3 acceptance.
- Full test output confirms TASK-WORKFLOW-04, TSP-032, TSP-064 and TSP-065 all pass on the final SHA.

### Current read-only Cloudflare evidence
- Re-ran the allowlisted GET-only egress inventory at the then-current PR code SHA 585158f6f3e1cf27b9ddafe70a2102204f764d0a: Actions Run 47529689956 succeeded.
- Worker Settings, Gateway account, Gateway configuration, Gateway rules, virtual networks, private routes and VPC Services all returned HTTP 200. The returned inventory was empty: no Worker VPC/EGRESS binding, no Gateway DNS/egress rules, no virtual networks, no private routes and no VPC Services. The workflow explicitly performed GET-only inspection and no Worker deployment or Cloudflare resource mutation.
- Therefore API read permissions are working for these endpoints; the remaining issue is absence of configured EGRESS/VPC/Gateway resources, not the previously suspected read-permission gap.

### Item-3 status and safety boundary
- The non-main unbound workflow bypass is closed at the code level under configured KV, but Workbench hard-constraint item 3 remains OPEN pending complete L1/L2/L3/L4 coverage and end-to-end verification of all tool execution surfaces.
- Account-side DNS policy, connection-time DNS rebinding protection, isolated VPC/EGRESS binding and a real isolated Worker bypass test remain unverified. Keep EGRESS missing => deny.
- PR #399 remains Draft and unmerged. No main merge, Cloudflare resource mutation, Worker deployment, Pages deployment or production deployment occurred.
- Next: continue cross-surface route/operation audit and close remaining code-level bypasses with targeted regression tests before requesting any external write authorization.


## 2026-12-05 22:26 +08 — final non-main workflow fail-closed regression

- Tightened the previous guard: non-main workflow refs require persisted task/branch authorization even when KV is absent. Missing KV remains an expected isolated-development environment, but it does not authorize an external workflow dispatch or permit a synthetic task ID to substitute for durable state. The explicit owner-confirmed main path remains separate.
- Extended TSP-017 at the real codeVerifyStart handler boundary: missing branch record and legacy branch record without task_id both return 403 before task-ID generation, lock acquisition, GitHub API calls, KV writes or run persistence. The valid task-bound path still proceeds. TSP-032/064/065 and TASK-WORKFLOW-04 cover the absent-KV, unbound-ref and legacy-record cases.
- Final exact code/test SHA: 647e8d054745823628a84ec400db4870fd26991a. Actions Run 47530504335: L1 1018/1018 PASS, 0 failed. L2 was not selected by impact analysis; L3 and L4 were skipped by scope. This is L1 evidence only.
- Failure history: Run 47529861916 failed 2/1017 due to over-broad compatibility handling in TASK-WORKFLOW-04 and TSP-032; full logs were inspected. The compatibility edge was corrected, then the legacy auto-upgrade was removed and no-KV non-main workflow dispatch was also made default-deny. Intermediate Runs 47529990916 (1017/1017) and 47530121513 (1018/1018) passed before the final no-KV and actual-handler regression additions. The final Run 47530504335 validates the exact final source/test SHA.
- Cloudflare GET-only inventory Run 47529689956 remains the current account evidence: all seven queried read endpoints HTTP 200, but no Worker EGRESS/VPC binding, Gateway DNS/egress rules, virtual networks, private routes or VPC Services. No Cloudflare resources were mutated.
- Workbench hard-constraint item 3 remains OPEN. L1 does not close L2/L3/L4, full execution-surface bypass coverage, account-side DNS/egress enforcement or real isolated Worker runtime bypass evidence. PR #399 remains Draft/unmerged; no main merge or deployment occurred.

## 2026-12-05 16:40Z — EGRESS architecture pivot: Worker policy first, Gateway inactive

### Accepted direction and resource boundary
- Gateway DNS/HTTP policies remain created but are **not activated**: TLS decryption is **OFF**, policy is **not effective**, and neither policy is evidence of Worker outbound protection. Do not request Zero Trust activation, payment-card entry, or TLS enablement as a prerequisite.
- The previous `cf1:network` default-VPC binding was removed from `wrangler.toml`. No VPC/EGRESS network binding is configured. No deployment, merge, or Cloudflare resource mutation is authorized or performed.
- PR #399 remains Draft and unmerged.

### Worker shared egress policy implemented
- `rpEgressFetch()` is the shared boundary for arbitrary public URL reads and search-source retrieval. It enforces HTTPS only, port 443 only, rejects IP-literal hosts, requires an explicit `EGRESS_ALLOWED_DOMAINS` exact-domain/subdomain allowlist, and requires both `env.EGRESS.resolve` and `env.EGRESS.fetch`.
- Every DNS answer must be a valid public IP; empty, malformed, private, loopback, link-local, reserved, and other special-use answers fail closed. The validated DNS answer snapshot is passed to the transport as `resolvedAddresses`; the transport adapter must connect only to that snapshot and must not perform an independent DNS lookup.
- Requests are GET-only, with no request body. Only `Accept`, `Accept-Language`, and `User-Agent` headers are permitted; caller-provided credentials/cookies or arbitrary headers are rejected.
- Redirects are always manual. The caller must parse each Location and send the next hop back through the same shared boundary, which repeats URL, allowlist, DNS and transport validation.
- Missing EGRESS transport or DNS resolver is a hard deny. There is no global `fetch` fallback.
- Structured policy logs use `event=egress_policy`, recording only check, hostname and decision; they omit URL paths, query strings, headers and credentials.

### Regression evidence
- EGRESS-017: actual Worker `POST /api/fetch` authentication and no-binding default-deny; proves no global-fetch fallback.
- EGRESS-018: actual Worker route with a mocked policy transport; public read goes through EGRESS, and a redirect to a hostname resolving to a private address is blocked before a second transport request.
- EGRESS-019: allowlisted public HTTPS/443 target succeeds with validated DNS snapshot.
- EGRESS-020: private DNS answer is denied before transport.
- EGRESS-021: redirect hop resolving to a private address is denied before the next hop.
- Exact code/test SHA `7d8b76437e2bb2e72b81b7cddab7e6a61e568e99`, Actions Run [47543279503](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47543279503): L1 **900/900 PASS**, L2 **124/124 PASS**; three structured `WORKER_EGRESS_LOG_EVIDENCE` records were emitted for public allow, private DNS deny, and redirect/private-DNS deny. L3 failed in the separate GitHub Workbench merge CAS E2E (`CAS failure overwrote the competing base commit`); this is not counted as passed. L4 skipped by change scope. A preceding exact code/test SHA `43da16aa9acc25e569741130b968733c23b3f404`, Run [47543042692](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47543042692), had L1/L2 and L3 pass; later changes were limited to test log capture/cleanup and did not alter Worker policy code.
- The DNS resolver and transport are currently exercised through test doubles only. Because no production EGRESS binding/transport is configured and deployment is prohibited, this is code/test evidence, **not live Worker outbound or Cloudflare DNS-rebinding evidence**. The transport must implement the `resolvedAddresses` pinning contract before live enablement.

### Status and remaining boundaries
- Worker policy code: implemented; L1/L2 verified on the exact code/test SHA above.
- Runtime egress: unavailable by design until an authorized resolver/transport binding and allowlist are configured; default deny remains active.
- Gateway DNS/HTTP policy: created, inactive, TLS off, not effective; do not cite as a security control.
- Workbench hard-constraint item 3 remains OPEN overall; this change does not close the complete tool-policy audit.
- No main merge, PR merge, Worker/Pages deployment, Cloudflare account mutation, or production deployment occurred.

### Scope clarification — not yet a blanket transport for every Worker fetch
- The new `rpEgressFetch()` boundary currently covers arbitrary URL reads and search-source retrieval. It does **not** yet intercept every fixed-provider API request, model-provider request, Feishu/map connector call, or internal Durable Object service fetch in `worker.js`; these retain their existing dedicated call paths.
- Therefore this is a verified Worker URL-read security boundary, **not yet proof that every Worker outbound connection uses one universal transport**. A full outbound consolidation must preserve provider-specific authentication safely while applying fixed host allowlists, TLS/443, redirect policy and DNS/IP controls; it must not forward caller-supplied secrets.
- The production EGRESS resolver/transport is not attached. Tests use controlled doubles and verify that the transport receives the validated `resolvedAddresses` snapshot. Until a real adapter demonstrably pins connections to that snapshot, runtime egress remains unavailable and fail-closed.


## 2026-12-05 — Tenant-aware Worker egress execution boundary (Trust/Governance seam)

**Scope:** this is the Worker URL-read/search-source egress execution layer only. It is not a declaration that all Worker provider/API traffic, tenant data storage, or the complete Workbench hard-constraint item 3 is finished.

### Architecture boundary

- `rpEgressFetch(env, target, options, authContext)` receives an upstream-created `authContext` containing `tenantId`, `userId` and `allowedDomains`. It does not infer tenant identity or decide which tenant is entitled to a domain; it only enforces the supplied domain scope.
- Replaceable policy seam: `rpBuildEgressAuthContext()` calls `TENANT_CONTEXT_PROVIDER.resolveTenantContext(userId)` and `getTenantPolicy(tenantId)` (currently adapted through `TENANT_POLICY_PROVIDER.getTenantPolicy(tenantId)`). The test provider supplies tenant-specific fixtures. A missing identity/policy provider, malformed context, or empty policy fails closed. Trust & Governance can replace these provider adapters without changing `rpEgressFetch()`.
- No global `EGRESS_ALLOWED_DOMAINS` list remains in the egress execution boundary. Tenant A's allowed domain list is not reused for tenant B.
- `rpEgressFetch()` enforces HTTPS/default port 443 only, rejects IP literals and embedded URL credentials, validates public DNS answers, passes the validated `resolvedAddresses` snapshot to the transport, follows redirects manually with per-hop URL/domain/DNS checks (maximum four requests), permits only `Accept`, `Accept-Language` and `User-Agent` headers, permits GET without a body, and has no global `fetch()` fallback.
- Missing `authContext` or missing EGRESS transport/resolver is default-deny. The API route preserves the tenant-scope rejection as HTTP 403 with code `TENANT_DOMAIN_DENIED`.

### Tenant-scoped audit evidence

Structured Worker log events include `tenantId`, `check`, `host`, `decision` and redirect `hop`. They intentionally omit URL paths, query strings, request headers and credentials. Tenant-specific filtering is available from the `tenantId` field.

Verified test-log examples from the exact test run:

```json
{"event":"egress_policy","check":"outbound_request","tenantId":"tenant-a","host":"www.example.com","decision":"allow_https_443_tenant_policy_public_dns","hop":0}
{"event":"egress_policy","check":"dns_resolution","tenantId":"tenant-a","host":"internal.example.com","decision":"deny_private_or_invalid","hop":0}
{"event":"egress_policy","check":"dns_resolution","tenantId":"tenant-a","host":"admin.example.com","decision":"deny_private_or_invalid","hop":1}
{"event":"egress_policy","check":"tenant_isolation","tenantId":"tenant-a","host":"tenant-b.example.com","decision":"deny_tenant_domain_scope","hop":0}
```

### Regression and verification

- EGRESS-022: allowlisted public HTTPS/443 target succeeds and emits tenant-scoped allow evidence.
- EGRESS-023: private DNS answer is blocked before transport.
- EGRESS-024: redirect is manually followed hop-by-hop; private DNS on the next hop is blocked.
- EGRESS-025: tenant A authContext targeting tenant B's domain returns 403 `TENANT_DOMAIN_DENIED`; DNS and transport are never called; log is `tenant_isolation/deny_tenant_domain_scope`, not SSRF.
- EGRESS-026: tenant policy adapter creates distinct tenant-specific contexts and defaults to deny when provider is absent.
- EGRESS-027: actual authenticated Worker `POST /api/fetch` route returns HTTP 403 for tenant A's token targeting tenant B's domain and emits the tenant-isolation log.
- Exact source/test SHA: `3bc6e42f666f965a7ee83fafb01eac794b5113d9`.
- Actions Run [47544981854](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47544981854): L1 **911/911 PASS**, L2 **124/124 PASS**; L3 GitHub lifecycle E2E **PASS**; L4 skipped by impact scope. The complete test-project run concluded success. The three egress outcomes and the tenant-isolation outcome above were emitted as `WORKER_EGRESS_LOG_EVIDENCE` lines.
- These are controlled test-double/Worker test-harness results, **not live Cloudflare Worker outbound logs**. No production EGRESS binding is configured, so the real adapter's connection-time pinning of `resolvedAddresses` remains unverified.

### Explicit boundaries and safety state

- `wrangler.toml` has no EGRESS/VPC binding and no `cf1:network` binding. No Cloudflare account resources were changed.
- Gateway DNS/HTTP policies remain created but inactive, TLS decryption remains off, and these policies are not counted as Worker egress evidence.
- No deployment, merge or production operation occurred. PR #399 remains Draft/unmerged.
- This change does not consolidate fixed-provider/model/Feishu/map/DO service calls into the same egress adapter; it covers the existing arbitrary URL reader and search-source reader call paths. It also does not implement tenant credential storage or the full tenant-scoped KV/DO/R2 data-access layer; those belong to the wider Trust/Governance and tenant resource-boundary work.
- Workbench hard-constraint item 3 remains OPEN overall. This record closes only the egress execution-layer sub-scope once its code/test evidence is accepted; it does not waive other item-3 proof gates.


## 2026-12-07 — Provider identity / task Manifest audit checkpoint

The active Workbench item-3 follow-up is tracked in `docs/TOOL-POLICY-TASK-SCOPE-FOLLOWUP.md` and the latest handoff. Exact candidate SHA `2206fd6b3db1174925ed79a52f43fd454df8375d`, Run `47840275264`: L1 987/1015 PASS with 28 failures; L2 109/110 PASS with one failure; L3/L4 skipped. PACC-G0-065, P2-OVERVIEW-008/009/010 and TSP-050 pass; item 3 remains OPEN / NOT ACCEPTED. PR #399 remains Draft and its broad historical branch must not be merged wholesale.
