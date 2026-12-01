# PROJECT-MEMORY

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


## 2026-12-01 06:42 新对话执行状态
- 当前仓库真实 PR 状态快照、14项进度、PR #213失败证据、下一步任务与不可重复事项以 `ACCEPTANCE.md` 第32节和 `PROJECT-HANDOFF-2026-11-30.md` 本次补记为准；不要沿用更早的过期 PR 数量/SHA。
- 当前 main base SHA（本次 PR API）：`8cc5c063f2955a1d74b5a24dc486deaed86c18fb`。
- PR #213 Open + Draft，head `e3ccf5bf937d0dd26a89e9aac9ba5bbd1370ce7b`；Actions Run `46527383008` failure。Playwright个人偏好保存测试被 `#auth-mask` 拦截，11 pass/1 fail/1 flaky；后续 WebKit/iPad/GitHub lifecycle/Workbench merge E2E skipped。禁止称全量验收通过或合并。
- 第10项不冻结；所有 PR/分支（Draft/Closed/冻结/历史暂停）都参与素材审计、补充、测试和整合。只对 main 已有且有验收证据的相同功能去重，不重复搬运；110/110 Cloudflare Runtime Run `46505108217` 在未影响测试矩阵时不无故重跑。
- 下一任务：定位 auth-mask 的真实原因；然后补齐 PR #213 manifest 原子并发保护、手动编辑所有写入口与退出条件门禁；验证后再进入第2项。


- 2026-12-01 用户明确纠正：第10项没有特殊冻结地位。所有分支不论标记状态都是待审计、查缺、测试、合并的素材；“不可重复”只指不重复实现 main 已有且已验收的同一功能，不得据此冻结阶段或跳过独有增量。


## 用户反复确认的分支整合与 main 合并规则（2026-12-01，优先级高）

这是用户此前多次明确纠正、必须跨对话持续遵守的项目决策，不得再按旧文档或助手自行推断改回去：

- **所有分支和 PR 都是待审计的功能素材**：无论 Open、Draft、Closed、历史暂停或曾被称为“冻结”，都必须纳入分支/PR清点、代码差异审计、功能查缺、去重、补充、测试和整合。状态标签不是排除理由；不存在第10项或任何其他阶段的特殊冻结豁免。
- **防重复不等于冻结**：只跳过 main 中已经存在、且有对应验收证据的相同实现。若素材分支包含 main 缺失的独有功能、未覆盖入口、真实缺陷或测试缺口，必须提取、补齐并验证；不能因为以前做过、曾经测试通过或文档写过就停止检查。
- **用户允许在验收通过后直接合并 main**，不需要逐个 PR 再向用户申请一次许可。合并门槛是：先核对 main 当前基线和 PR head；确认不是重复实现；检查冲突、依赖、接口、工作流及安全边界；受影响测试全部通过且无未解释红叉；审查变更范围与合并方式。满足这些条件即可合并 main，并在合并后对 main 实际状态做必要回归验证。
- **不得轻易合并，但也不得把谨慎变成禁止合并**：存在重复、冲突、测试失败、权限/秘密风险、影响范围不明或证据不足时，先修复或暂停该项并说明具体阻塞；只有无法安全解决的实质风险才需要用户决策。不能把每个正常 PR 都留在 Draft 等待用户重复授权。
- **合并与生产上线是两个独立门槛**：本条明确授权的是满足门槛后合并 main；生产部署仍按项目既定部署权限、发布门禁和用户明确要求执行，不得把“允许合并”擅自扩大解释为任何情况下都可跳过发布验证。
- **执行记录必须写入仓库文档**：每次整合记录来源分支/PR、原始及目标 SHA、差异/去重结论、冲突处理、测试与 Actions run、合并 SHA、合并后验证结果。没有证据不得标记完成。

**纠错来源**：用户在此前多轮对话中反复强调“分支尽量全部合并、但不要重复合并”“所有分支无论冻结与否都是待补充合并的素材”，并于 2026-11-30 23:00 再次明确：“测试通过后可以直接合并 main；只是不能轻易合，要防重复、防冲突”。此前文档中“保持第10项冻结”“不能合并 main/每个 PR 需另行授权”等表述均属于助手误读，已由本规则取代。后续交接必须引用本规则，不得恢复旧表述。

## 2026-12-01 全量盘点与合并执行规则补充

- 最新全量GitHub快照：213 PR（Open 22，Closed 191，Merged 47，Draft标记33；Open PR目前22条全部Draft），130远端分支。完整名单见 `ACCEPTANCE.md` 第33节。
- 所有分支/PR无论Draft、Closed、Merged、冻结或历史暂停都作为素材纳入审计；只允许对main中已有且有验收证据的相同实现去重，不允许把防重复变成冻结。
- 用户明确允许：去重、冲突/依赖/安全检查通过且受影响测试全部通过后，直接合并main，不需逐个PR再次申请授权。失败或风险才暂停；合并后必须验证main。
- 当前PR #213 head `ffc3585cd4acbda39791fa72c4c6f1997da5f1cf`，Actions run `46537715405` 在查询时仍在执行，未验收、未合并。
- PR #213当前改动覆盖任务manifest原子DO锁、AI与手动Workbench路径范围、当前head验证和Preview门禁；测试结果未完成前不能记为完成。

## 2026-12-01 Open PR 去重结果

- 22个Open PR中，14个没有独立ahead commits且无新增文件差异，已包含在main：#175、#170、#167、#165、#157、#153、#148、#144、#141、#136、#133、#111、#106、#102。不要重复搬运，但仍作为历史素材保留。
- 8个仍需审计增量：#213、#214、#210、#150、#155、#132、#61、#69。详细依赖和文件清单在 `ACCEPTANCE.md` §34。
- PR210基于#111，独有增量为worker.js与两份Workbench/task-id测试；PR150基于#148；PR155基于#153；PR69基于#61。移植时必须分离上游与子PR独有改动。
- #132 SearXNG不整支合并；#69旧Worker/Preview workflow不覆盖main。
- PR213 Actions run 46537715405 Node测试长时间未结束；diagnostic run 46539787325用于定位具体测试文件。未通过前不合并。
- PR214 run 46538352587因profile settings测试中auth-mask拦截失败；PR213有对应测试fixture修复，需合并后更新文档分支基线再验收。


## 2026-12-01 执行认知更新：按路线文档重启、分支作为素材、三天第一轮交付

这是用户最新确认的执行方式，优先于此前临时排期和助手自行扩展的工作顺序：

### 核心工作方法
- **路线以仓库文档为准**：第二阶段以 `PHASE-2-WORKBENCH-CHARTER.md` 为总路线，以 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md` 为十项硬约束整改依据，以本文件、`ACCEPTANCE.md` 和交接文档记录进度与证据。执行前读取当前版本，不凭对话印象另造路线。
- **所有分支都是素材，不是路线**：Open、Draft、Closed、Merged、冻结、历史暂停分支都进入素材池。逐项对照当前 main 和路线目标，提取有价值且缺失的增量；不整支盲合，不因状态排除。
- **从干净 main 重新组织实施**：新工作从当前 main 基线开始，避免继承未验收的临时实现；这不表示推倒已有成果。先盘点 main 已有能力和验收证据，再从素材分支复用、提取、补缺。
- **按14项顺序推进**：严格按路线规定的 1→14 顺序推进，不跳项、不反复重做已完成项。已有功能经代码和证据确认后登记为复用/已覆盖；发现真实缺口才补充。
- **少做无价值测试，不牺牲关键验证**：不以测试文件数、测试总数或 Actions 运行次数作为成果；优先复用现有测试体系，删除/合并重复、只断言源码文本、放宽权限夹具或无法证明行为的测试。每批相关改动先集中完成，再做本地/针对性检查，合并为少量提交，避免每个小修复都触发全量 CI。涉及权限、安全、数据完整性和真实交付门禁的关键验证不得省略；失败必须查日志，不得靠跳过或删测试制造绿灯。
- **集中整合与合并**：按素材差异、依赖、冲突、接口、workflow、安全边界核验；满足项目既定验收门槛的成熟功能可直接合并 main，无需逐 PR 再向用户申请。合并与生产部署仍是两个独立门槛。
- **文档跟随事实更新**：每批记录基线 SHA、来源 PR/分支、提取/去重结论、实际改动、针对性验证、Actions run、合并 SHA 和未完成项。未验证的内容不得标完成。

### 三天目标的定义（目标，不是保证）
- 三天目标是交付**第一轮可用增量**，不是承诺完成全部14项、全部第二阶段或全部300项验收用例。
- 第一天目标：确认路线文档和 main 基线，整理 PR/分支素材与重复项，启动第1项“项目全景”的真实缺口整改。
- 第二天目标：完成第1项验收，按顺序推进第2项“自动调试”；同时只盘点第3项的现有实现，不越级实施。
- 第三天目标：整合已达到验收条件的增量，完成必要回归和合并后检查，更新验收/交接文档。第2项或后续项若未达到验收条件，明确列为未完成，不虚报。
- 三天是争取的第一轮交付窗口，不是对全部范围的时间保证。遇到真实构建/权限/外部服务阻塞，按证据调整，不跳过安全和交付门槛。

### PR #213 处置更正
- PR #213（`workbench/task-manifest-20261201`）已关闭，未合并；其分支保留为素材，不作为重启基线。此前关于该 PR “仍待验收/仍 Open Draft”的记录是历史快照，不代表当前状态。
- 不从 PR #213 直接继承未经验证的实现或测试；后续按总路线重新核对其每个有价值的功能增量。源码字符串断言、通配 allowed_paths 测试夹具和重复测试不得原样复用。
- PR #213 的反复提交曾造成密集 `test-project` 运行。后续采用批量修改、单次提交、按风险选择验证的节奏；先检查既有运行和日志，不为相同 SHA 或同一批改动重复触发无意义工作流。

### 当前执行原则
“分支是素材，文档是路线；按路线照章推进，先复用再补缺，集中修改和提交，必要测试查日志，达到门槛就整合合并。”这条原则在后续对话和交接中持续有效，不得再让用户重复解释。
