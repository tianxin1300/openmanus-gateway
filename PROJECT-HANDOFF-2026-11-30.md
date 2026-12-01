# PROJECT HANDOFF — 2026-11-30

## 仓库与主线
- Repository: tianxin1300/openmanus-gateway
- Product: 聚合体（AI 驱动的多项目开发、管理、验证与交付工作台）
- Main code baseline verified in this handoff: bedc0f80504421f7316cd0594bd6a1cf92cc4971（随后 main ref 14cf55202387f433ab0e51397bd5debf76ce520f 为 diag-report 自动记录提交）
- Production deployment: 未执行。main 上代码提交触发的是 GitHub Actions 测试，不等于 Cloudflare 生产部署。

## 本轮实际整合
1. 将 task identity 与 workflow lineage 作为 main 的增量代码整合，而不是整体合并 #210/#175。
2. 任务 ID 使用 task- 前缀并做格式校验；聊天任务、编辑重试、pending、确认、临时分支、逐文件审核、提交历史、预览/丢弃审计、verify/deploy/both run index 与 durable task record 共享任务身份。
3. 共用 codeWorkflowContext 检查授权 repo、ref 与当前活动分支的 task_id；错配或 task_id 缺失时拒绝 task-bound workflow dispatch；旧分支可先补链。
4. Pages 与 Worker 并行任务的父/子 run 继承同一 task_id。
5. 修复 /api/code/both 路由丢失 repo/task_id 的参数截断；前端请求携带当前工作台 task ID。
6. 新增 GET /api/code/tasks，按认证用户、CODE_REPOS 授权项目和 task_id 隔离读取任务记录；查询时可刷新 Pages Preview 的运行元数据。
7. 保留生产安全边界：codeDeployStart 和 codeBothStart 仍只允许 ref === main。

## 来源 PR 的处理
- PR #175：当前 Open + Draft。Draft/冻结只描述 PR 流程状态，不排除其代码作为功能素材。main 已有 RUN-LIFECYCLE-01～22 的部分任务阶段/取消/刷新/持久化核心与对应测试标识；不能据此推断其全部 18 个改动文件均已覆盖。必须按当前 base/head 逐文件比较，提取 main 缺失且依赖完整的功能并验证。
- PR #210：仍保持 Draft，不合并。其 3 个改动文件（worker.js、task-id-workflow-context.test.cjs、workbench-acceptance.test.cjs）对应的 task_id workflow binding/child lineage 已在 main。
- PR #32：保持 closed + Draft，不重开、不合并。其 16 个文件已逐项对照：501 个 Worker 函数名全部在 main；49 个 Workbench Node 测试、10 个 Playwright 场景均被 main 覆盖，main 分别扩展为 56 与 13 项。Cloudflare Runtime E2E workflow 保持 manual-only（commit 2b1aff9），这是为避免每个 PR 反复创建/清理 Cloudflare 资源的有意边界。\n- 冻结 PR 是功能素材，不是功能排除项；后续仍按功能差异逐个审计。

## 最新验证证据
- Actions test-project Run: 46490827960
- Tested code SHA: bedc0f80504421f7316cd0594bd6a1cf92cc4971
- Node TAP: 408 tests, 408 pass, 0 fail, 0 skipped
- Task lineage suites: `tests/task-id-lineage.test.cjs` 12/12; `tests/task-id-workflow-context.test.cjs` 11/11
- Build checks: success
- Pages Preview / Playwright iPhone 14 / iPhone 13 Pro / iPad 9th generation / GitHub lifecycle E2E / Workbench merge E2E: skipped on this main push. These are not passed.
- A prior intermediate run had 14 harness failures; these were traced to stale source markers, old task ID format assumptions and missing VM stubs. The harnesses were corrected without removing tests; the final run above is clean.

## 下一步
1. 继续扫描 #32 的完整差异，按功能单元与 main 对照；只提取 main 缺少且依赖完整的独有能力。
2. 继续检查 #111/#114/#210 的 task lineage 相关代码是否还有未覆盖边界，特别是 real Actions child run correlation and durable record refresh.
3. 对任务生命周期补真实 Cloudflare Worker Runtime E2E，验证 KV/DO 绑定、远端取消/刷新/重试；不得把 Node mocks 当真实线上验收。
4. 单独触发受控 Pages Preview 与 iPhone/iPad Playwright，核验 UI 和 task ID 贯通；不部署生产。
5. 每批代码后更新本文件、ACCEPTANCE.md、PROJECT-MEMORY.md，记录精确 commit/run 与 skipped 项。

## 当前限制
- 408/408 Node tests 只证明本地隔离模拟与源代码断言通过。
- 真实 Cloudflare Runtime、Pages Preview、移动端 Safari/WebKit、本地 iPad/iPhone 设备操作均尚未由本次 run 验证。
- 不要因为 main 测试通过而声称任务生命周期已完成生产级端到端验收。


## 2026-11-30 19:36 补记：Worker Preview task API 隔离验收

- main 当前整合已包含 #175/#210 的任务身份链；#175（HEAD `a2996734`）相对 main behind 107 / ahead 0，#210（HEAD `af065a30`）的 task lineage 核心差异已在 main，不整支合并、不改 Draft 状态。
- 从 #210 的独立 Worker Preview 测试素材提取出 main 尚缺的真实 API 隔离验收：显式限定 Preview `CODE_REPOS`，使用独立 KV fixture 测试任务 API 的 200/404/403/401。
- 已更新 `.github/workflows/deploy-worker-preview.yml` 并新增 `tests/deploy-worker-preview-task-api.test.cjs`。提交：`7f874f0a`、`32d98cde`、`3b050c73`。
- 最新验证 Run `46497023573` / SHA `3b050c730ee7e636211a3f416f828a7cfbaa38e5`：616/616 Node tests、0 skipped、Build success。
- Preview、Playwright、GitHub lifecycle E2E、Workbench merge E2E 在该 main push 上 skipped；Worker Preview 新增真实 API smoke test 尚未手动 dispatch；没有生产部署。
- 下一步：受控执行 Worker Preview create → 四种 task API 身份隔离检查 → Preview/KV delete → 删除后 HTTP/API 资源不存在验证；然后继续下一个未覆盖的 PR 功能素材。


## 2026-11-30 19:45 补记：110 项 Cloudflare Runtime 矩阵

- main 现在将真实 Runtime E2E task ID 与工作台 live matrix 对齐：Worker branch/create 返回自动生成 task ID；E2E helper 在同一活动分支的 duplicate create、merge、discard 请求中继承该 ID；运行脚本读取 task API，断言 committed stage/event。
- 新增 110 项真实场景矩阵：Online 30、Race 20、Recovery 15、Project 25、Security 20。场景经隔离 Worker HTTP、SQLite-backed DO、专用 KV 和 GitHub API 执行；Workflow 保持手动触发。
- 静态契约失败的 5 项已按真实脚本/工作流修正，没有删除 live cases。
- 最新验证 Run `46498528673` / SHA `f95ac6939e033280c3da1953dcd1acf985d7951a`：624/624 Node tests pass、0 skipped、Build success。
- Pages Preview、Playwright、GitHub lifecycle E2E、Workbench merge E2E skipped；110 项 Cloudflare Runtime 场景尚未手动执行。无生产部署。
- 下一步：手动运行隔离 Cloudflare Runtime workflow，验收 110 项逐项结果与资源清理，再继续其他 PR 独有功能审计。

## 2026-11-30 20:25 补记：真实 Cloudflare Runtime 110/110 通过

- 当前 main：`01b0f83084d8f0dc696e647b26478e0146433ade`。
- 最新 Node/Build：run `46504828410`，代码 SHA `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`，664/664 tests pass，0 fail，0 skipped，Build success。该 push run 的 Pages Preview、Playwright、GitHub lifecycle E2E 和 Workbench merge E2E skipped。
- 真实 Cloudflare Runtime：run `46505108217` success，110/110 L4 live cases pass；真实 Worker HTTP、SQLite DO、KV、GitHub 临时分支创建/合并/清理均通过。
- Runtime 运行前后 main SHA 保持 `01b0f83084d8f0dc696e647b26478e0146433ade`；一次性合并提交 `0600f8f5621e7986d20811031a14f1a67ba82a60` 不在 main；临时 Worker、DO、KV 与本次 refs 清理成功。
- 修复了运行脚本漏传 `confirm_delete`/`task_id` 导致的 46 项级联失败，并将 `README.md` 测试样本替换为实际存在的 `package.json`。未放宽业务权限和 task_id 校验。
- 中间 Cloudflare retry `46504967709` 在创建 KV namespace 时收到 HTTP 404，未部署 Worker、未创建持久资源；后续 `46505108217` 成功。
- 从 PR #144 提取 workflow trigger contract test；PR #175 保持 Draft/冻结且未修改。#148/#153/#157/#165/#167/#170 无 main 缺失的独有提交；#132 的 SearXNG UI 不移植，main 保持 Search Pool。
- 仍有一个历史取消运行留下的临时分支 `e2e-workbench-runtime-46208325955`（来源 run `46208325955`，无 PR 引用）；当前 connector 没有删除 ref 操作，需单独清理。当前运行没有留下新的 refs。
- 下一步：清理历史孤儿 ref；之后继续对有独有提交的 PR 做文件树/依赖审计。Pages Preview、移动端 Playwright 与实体设备验收仍未完成；不部署生产。

### 文档同步说明
- 后续 docs-only commit `bfae4ce719cf02ef8f1302d3d79d22d9a24e7dd6` 是当前 main HEAD，仅更新三份项目记录；不改变 Runtime 验收代码。
- Runtime 验收代码 SHA 为 `01b0f83084d8f0dc696e647b26478e0146433ade`；Node/Build 验收代码 SHA 为 `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。


## 2026-12-01 校准补记：Draft / 冻结 PR 的功能整合规则

本补记优先于本文件中任何可能被理解为“冻结 PR 不合并其功能”的旧表述。

- 用户明确要求所有分支和 PR（包括 Draft、关闭、冻结项）都作为功能素材参与整体查重与整合。冻结状态不是功能排除条件；Draft 也不是拒绝审计的理由。
- 正确区分：不把未经核验的 PR 历史整包覆盖到 main；但必须逐文件审查其功能增量，main 已有则去重，main 缺失且依赖、安全边界、测试条件满足则提取进 main 并验证。
- main ref（本次读取）：`ea9f4f267e630bfde088df7a527c8076875c49a8`。当前 21 个 Open PR 全部为 Draft，清单与 PR #175 的精确状态见 ACCEPTANCE.md 第30节。
- PR #175 当前 head `a2996734d732ea1fb00b74645274ae0741444d7f`，base `code/permission-boundaries-20261129`，18 个改动文件均需参与素材审计。main 当前可见任务阶段、取消、刷新、持久化函数和 RUN-LIFECYCLE-01～22 测试标识，仅能证明部分核心已覆盖，不能据此宣布整支 PR 无独有价值。
- 本次只校准三份项目记录，没有提交功能代码，没有把 PR #175 解冻/合并，也没有生产部署。下一步继续对所有开放 PR 按 base/head SHA、changed files、patch、main 实际实现做功能级去重和提取。


## 2026-12-01 补记：PR #203 功能已在 main，按重复项关闭

- 对照 PR #203 的 5 个文件与当前 main：Worker 自动化令牌管理路由、omcron_ 专用认证限制、前端个人中心管理 UI 均已存在；`tests/automation-token.test.cjs` 与 main blob 完全相同；main 的测试脚本已覆盖全部 `tests/*.test.cjs`。
- PR #203 没有 main 缺失的独有功能；分支落后 main 776 commits，无独有功能；其项目记忆改动带有过期状态。已关闭 PR #203（未合并），功能继续保留在 main。
- 当前开放 PR 数量 20；其余所有 Draft/冻结 PR 继续参加素材审计。
- 文档提交 `6d56b68707926e2dc84cf893b17e7892234ccfa1` 的 test-project Run `46520220977`：664/664 Node pass、0 skipped，Build success；Preview/Playwright/GitHub lifecycle/Workbench E2E skipped。
- 无生产部署。


## 2026-12-01 06:42（UTC+8）新对话交接：真实状态与执行锁定

- 事实源：本节与 `ACCEPTANCE.md` 第32节、`PROJECT-MEMORY.md` 本次补记配套；所有状态以本次 GitHub API/Actions 查询为准，旧节中的 main SHA、PR 数量可能过期。
- 当前 main base SHA：`8cc5c063f2955a1d74b5a24dc486deaed86c18fb`（来自 PR #213 base）。当前 PR 列表共 100 条 API 记录；Open 20、Closed 80。完整 PR 状态表见 ACCEPTANCE.md 第32节。
- 14 项进度：见 ACCEPTANCE.md 第32节表格。总原则是已有基础不等于完整验收；第10项与其他阶段一样，所有分支素材都必须查缺、去重、测试和整合，不能因冻结标签跳过。
- 已合并主要 PR：#32/#58/#59/#77/#82/#105/#208；关闭未合并重复项：#203/#65/#67。所有 Open PR 继续待审待整合，不因 Draft/冻结排除。
- PR #213 当前 Open + Draft，head SHA `e3ccf5bf937d0dd26a89e9aac9ba5bbd1370ce7b`。Run `46527383008` failure；Node/Build/Pages Preview步骤通过，Chromium iPhone 11 pass/1 fail/1 flaky；失败测试为个人偏好设置保存按钮被 auth-mask 拦截，具体行见 ACCEPTANCE.md 第32节。WebKit、iPad、GitHub lifecycle、Workbench merge E2E skipped。
- 不可重复执行：只禁止重复搬运/重跑已证明完成且未受本次改动影响的相同功能与测试。第10项不冻结，所有分支素材仍须逐项查缺补漏；110/110 Cloudflare Runtime（Run `46505108217`）在未影响该矩阵时不无故重跑；已合并功能只提取 main 缺失增量。
- 下一步唯一当前任务：先修复或证明 auth-mask 失败的根因；再补 PR #213 manifest 并发原子性、所有手动编辑入口覆盖和 exit_checks 机器门禁；完成完整验证后才可合并该功能单元。随后进入第2项结构化输出。
- 所有 PR/分支都是功能素材。每个 PR 必须按当前 base/head、文件差异和 main 实现去重；重复部分不搬运，main 缺失的独有功能必须提取、测试、验证。
- 本次未合并 main、未生产部署。PR #213 保持 Draft。


### 快照后的文档交接 PR
- 本节 PR 状态表生成后，新建文档同步 PR #214：Open + Draft，head `docs/project-handoff-20261201`，当前 head SHA `9e9fc341f64ea2112542ee3153593f2ee632c838`；仅修改三份 MD（ACCEPTANCE、PROJECT-HANDOFF、PROJECT-MEMORY），3 files changed，186 additions，0 deletions。PR #214 的 `test-project` Run `46530230904` 在记录时仍 in_progress；不得提前标记通过。
- PR #214 只负责把当前交接状态带回 main，不包含功能代码；PR #213 的功能验收仍独立阻断。


### 2026-12-01 用户纠正：第10项及所有分支均为整合素材
此前“第10项专项保持冻结”是错误的助手判断，不能作为项目约束。第10项与其他13项一样继续推进；所有 PR/分支不论 Draft、Closed、冻结或历史暂停状态，均需审查其代码、测试和工作流，提取 main 尚缺的功能并验证整合。禁止的是重复实现已被 main 实际覆盖且有验收证据的相同功能，不是禁止触碰某个阶段或分支。后续交接必须沿用此规则。


## 用户反复确认的分支整合与 main 合并规则（2026-12-01，优先级高）

这是用户此前多次明确纠正、必须跨对话持续遵守的项目决策，不得再按旧文档或助手自行推断改回去：

- **所有分支和 PR 都是待审计的功能素材**：无论 Open、Draft、Closed、历史暂停或曾被称为“冻结”，都必须纳入分支/PR清点、代码差异审计、功能查缺、去重、补充、测试和整合。状态标签不是排除理由；不存在第10项或任何其他阶段的特殊冻结豁免。
- **防重复不等于冻结**：只跳过 main 中已经存在、且有对应验收证据的相同实现。若素材分支包含 main 缺失的独有功能、未覆盖入口、真实缺陷或测试缺口，必须提取、补齐并验证；不能因为以前做过、曾经测试通过或文档写过就停止检查。
- **用户允许在验收通过后直接合并 main**，不需要逐个 PR 再向用户申请一次许可。合并门槛是：先核对 main 当前基线和 PR head；确认不是重复实现；检查冲突、依赖、接口、工作流及安全边界；受影响测试全部通过且无未解释红叉；审查变更范围与合并方式。满足这些条件即可合并 main，并在合并后对 main 实际状态做必要回归验证。
- **不得轻易合并，但也不得把谨慎变成禁止合并**：存在重复、冲突、测试失败、权限/秘密风险、影响范围不明或证据不足时，先修复或暂停该项并说明具体阻塞；只有无法安全解决的实质风险才需要用户决策。不能把每个正常 PR 都留在 Draft 等待用户重复授权。
- **合并与生产上线是两个独立门槛**：本条明确授权的是满足门槛后合并 main；生产部署仍按项目既定部署权限、发布门禁和用户明确要求执行，不得把“允许合并”擅自扩大解释为任何情况下都可跳过发布验证。
- **执行记录必须写入仓库文档**：每次整合记录来源分支/PR、原始及目标 SHA、差异/去重结论、冲突处理、测试与 Actions run、合并 SHA、合并后验证结果。没有证据不得标记完成。

**纠错来源**：用户在此前多轮对话中反复强调“分支尽量全部合并、但不要重复合并”“所有分支无论冻结与否都是待补充合并的素材”，并于 2026-11-30 23:00 再次明确：“测试通过后可以直接合并 main；只是不能轻易合，要防重复、防冲突”。此前文档中“保持第10项冻结”“不能合并 main/每个 PR 需另行授权”等表述均属于助手误读，已由本规则取代。后续交接必须引用本规则，不得恢复旧表述。

## 2026-12-01 完整 PR/分支盘点与当前执行快照

- 已通过 GitHub REST API 全部分页枚举：PR **213** 条（Open 22，且 Open 22 条全部为 Draft；Closed 191；Merged 47；Draft 标记总数 33，其中 Closed Draft 11），远端分支 refs **130** 条。
- 完整 PR 与分支名录已写入 `ACCEPTANCE.md` 第33节；第32节早期只取前100条的快照已由第33节全量快照取代。
- 130条分支全部进入素材审计，包括 E2E 临时分支、历史暂停分支、Closed/Draft PR 分支；状态不是排除条件。列入清单不等于已逐文件审计。
- PR #213 当前 head：`ffc3585cd4acbda39791fa72c4c6f1997da5f1cf`；当前 Actions run：`46537715405`，查询时仍在执行 Node 测试，尚未通过验收。
- PR #213 本轮代码已覆盖：DO transaction 原子任务清单、AI生成及待审核更新路径、手动 Workbench 创建/保存/拒绝/合并路径、当前head SHA验证门禁、精确head Preview门禁、显式接受路径检查。所有内容仍以 PR #213 最新 head 和 CI 证据为准，未通过前不合并。
- PR #214 文档分支已补充全量清单和用户明确的“测试通过、去重/冲突检查通过即可直接合并 main”规则；最新文档 Actions 仍需核验。
- 统一合并授权：满足去重、冲突、依赖/安全检查及受影响测试全部通过后直接合并 main，不逐个 PR 再问用户；生产发布仍需独立发布门禁。

## 2026-12-01 Open PR 依赖差异初筛

- 22个 Open PR 中，14个分支没有独立 ahead commits，内容已进入 main：#175、#170、#167、#165、#157、#153、#148、#144、#141、#136、#133、#111、#106、#102。这是“已整合去重”，不是冻结或跳过审计。
- 8个仍有独有增量：#213、#214、#210、#150、#155、#132、#61、#69。完整判断见 `ACCEPTANCE.md` §34。
- Stacked依赖：#210基于#111（main已包含#111，#210相对base仅3文件增量）；#150基于#148；#155基于#153；#69基于#61。先比较base→head再移植独有增量，不能把累计diff全归因于子PR。
- PR #210独有文件：`worker.js`、`tests/workbench-acceptance.test.cjs`、`tests/task-id-workflow-context.test.cjs`。与#213改动worker.js交叠，先验收#213，再整合#210。
- #132 SearXNG实现不整支采用；用户已淘汰只用SearXNG的方案，只审查通用搜索证据能力。
- PR #69旧Worker/Preview workflow不能整份覆盖main；重点核对60秒模型轮换/一轮耗尽等测试增量。
- PR #213当前 head `ffc3585cd4acbda39791fa72c4c6f1997da5f1cf`，Actions run `46537715405` Node测试阶段长时间未结束；独立诊断workflow run `46539787325` 正在运行，后续已改为每个测试文件独立矩阵定位。
- PR #214最新完整测试 run `46538352587`：Node/Build/Pages Preview通过，Chromium iPhone 12 passed、1 failed；失败仍是 `tests/workbench-ui.spec.cjs:618` 保存偏好时被 `#auth-mask` 遮挡。根因是测试未mock `/api/automation-token`；PR #213已加入对应fixture修复，但尚未合并main。PR214必须在#213合并后更新基线并重新跑完整矩阵。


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
