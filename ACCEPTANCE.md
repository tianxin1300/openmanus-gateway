# OpenManus Gateway — 代码自动化验收规程

> 本文件是代码工作台验收索引，区分 Node.js 自动化测试、Playwright UI E2E 和尚未具备专属自动化测试的待验项。最近一次完整 main test-project Run ID 46490827960（代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971）为 408 项通过、0 项失败、0 项跳过；npm run build 成功。该次 main push 的独立 Pages Preview、四组移动端 Playwright、GitHub lifecycle E2E 与 Workbench merge E2E 均为 skipped，不能算通过。Playwright UI 文件当前有 13 个场景，分别在 Chromium · iPhone、WebKit · iPhone、WebKit · iPhone 13 Pro、WebKit · iPad 9th generation 四个项目执行；不计入 Node TAP 项数。

## 1. 唯一执行入口与判定规则

在仓库根目录执行：

```bash
npm test
```

该命令运行 `node --test tests/*.test.cjs`，包括 `tests/code-mode-providers.test.cjs` 与 `tests/workbench-acceptance.test.cjs`。它不运行 `tests/workbench-ui.spec.cjs`；UI E2E 由 PR 工作流分别执行 Chromium 与 WebKit 的 iPhone 14 项目。AUTO-01～04、CHAIN-01～06 均有专属测试。WORKBENCH-01～15 的验收映射见下文。任何已声明专属测试失败、跳过、未执行或测试进程异常退出，对应项均不得判为通过。

- **通过**：该项对应的专属 Node.js 自动化测试本次执行成功。
- **未通过**：该项测试失败、被跳过、未执行，或测试无法完成。
- **未执行**：尚未运行本次 `npm test`。它不是通过。
- 每项测试必须直接验证对应源代码行为/逻辑，不以文档文字、Actions 绿灯或其他项目的测试结果替代。
- Actions 负责自动执行同一条 `npm test` 命令并保存日志；Actions 状态不能把失败测试改成通过。

## 2. 自动验收项目（10 项均有专属测试）

### AUTO-01 — 独立预览从当前编辑器内容生成

**自动化测试：** `ACCEPTANCE AUTO-01: independent preview is built from the current editor source`

**测试覆盖：**
- 开发台脚本可解析。
- 独立预览使用当前编辑器的 `ed.get()` 内容生成 iframe/srcdoc。
- 独立预览通过独立窗口打开。
- 不依赖 WebContainer 或其旧启动逻辑。

**通过条件：** 对应测试通过。

**失败条件：** 任一断言失败，或测试未执行。

### AUTO-02 — 独立预览同步运行结果、状态链和日志

**自动化测试：** `ACCEPTANCE AUTO-02: independent preview synchronizes results, status chain and run logs`

**测试覆盖：**
- 同步函数存在并处理预览 iframe、运行结果、状态链和日志区域。
- 编辑器当前内容同步到预览。
- 运行结果与状态链使用当前页面结果节点的克隆内容。
- 运行日志同步当前终端输出。
- 运行结果按钮操作能转发到原始结果按钮。

**通过条件：** 对应测试通过。

**失败条件：** 任一同步对象或同步逻辑缺失，或测试未执行。

### AUTO-03 — 编辑器长行换行配置完整

**自动化测试：** `ACCEPTANCE AUTO-03: Monaco and textarea fallback both wrap long lines without horizontal overflow`

**测试覆盖：**
- Monaco 启用 `wordWrap: on` 和 advanced wrapping。
- textarea fallback 使用软换行。
- textarea 样式启用 pre-wrap/anywhere，并隐藏横向溢出。
- Monaco 横向滚动条隐藏。

**通过条件：** 对应测试通过。

**失败条件：** 任一编辑器实现缺少换行/横向溢出约束，或测试未执行。

### AUTO-04 — 终端与运行日志标签页互斥切换及视口自适应

**自动化测试：** `ACCEPTANCE AUTO-04: terminal and run-log tabs switch exclusively and follow visual viewport changes`

**测试覆盖：**
- 终端与运行日志使用 `tablist`/`tab` 语义，并核对 `aria-controls`、初始 `aria-selected` 与面板关联。
- 切换标签时只显示选中的面板；进入运行日志标签时加载运行历史。
- 切回终端时恢复终端面板，运行日志面板隐藏。
- `visualViewport` 的 resize/scroll 及 window resize 事件同步工作台高度与顶部偏移量。

**通过条件：** 对应专属测试通过；测试同时验证标签切换状态、ARIA 状态、运行历史触发和视口变量更新。

### CHAIN-01 — 已生成状态与后续阶段隔离

**自动化测试：** `ACCEPTANCE CHAIN-01: generated state exists before any downstream delivery state`

**测试覆盖：** 空任务运行数据只显示“已生成”；已提交、已验证、部署中、已部署、线上健康不得提前点亮。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 任一后续阶段在没有对应事件时显示成功，或测试未执行。

### CHAIN-02 — 已提交状态必须有提交/关联标识

**自动化测试：** `ACCEPTANCE CHAIN-02: submitted state requires a commit or correlated run identifier`

**测试覆盖：** 无 SHA/提交标识/关联 run 时不显示已提交；存在有效关联标识时显示已提交。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 空数据误显示已提交，或有效标识不能点亮该阶段。

### CHAIN-03 — 已验证状态严格服从验证结论

**自动化测试：** `ACCEPTANCE CHAIN-03: verified state follows the verification conclusion only`

**测试覆盖：** 验证运行中不提前成功；success 显示成功；failure 显示失败。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 验证失败/未完成却显示成功，或成功结论没有正确反映。

### CHAIN-04 — 部署中状态只对应活动部署

**自动化测试：** `ACCEPTANCE CHAIN-04: deploying state appears only while deployment runs are active`

**测试覆盖：** queued/running 或关联部署 run 尚未结束时显示进行中；无活动部署时不显示部署中。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 无部署任务却显示部署中，或活动部署未显示进行中。

### CHAIN-05 — 已部署要求 Pages 与 Worker 都成功

**自动化测试：** `ACCEPTANCE CHAIN-05: deployed state requires both Pages and Worker deployment success`

**测试覆盖：** Pages 单独成功、Worker 失败或未完成均不得显示已部署；两者都 success 才显示已部署。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 任一服务失败/未完成仍显示已部署，或双成功未正确显示。

### CHAIN-06 — 线上健康要求当前部署真实 HTTP 200 状态

**自动化测试：** `ACCEPTANCE CHAIN-06: online health requires successful deployment and HTTP 200 for its run`

**测试覆盖：** 健康状态必须关联当前部署 run；checking 显示进行中；HTTP 200 显示健康；非 200 显示失败；其他 run 的旧健康结果不得串入。

**通过条件：** 对应渲染逻辑测试通过。

**失败条件：** 非 200/未探测/错误 run 的结果显示健康，或 HTTP 200 未正确显示。

## 3. 自动验收结果汇总

每次执行以本次 `npm test` 输出为准，不手动填写设备信息或线上证据。

| 编号 | 自动化测试名称 | 自动判定规则 |
|---|---|---|
| AUTO-01 | 独立预览从当前编辑器内容生成 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| AUTO-02 | 独立预览同步运行结果、状态链和日志 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| AUTO-03 | 编辑器长行换行配置完整 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| AUTO-04 | 终端与可展开运行日志互斥且视口自适应 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-01 | 已生成状态与后续阶段隔离 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-02 | 已提交状态必须有提交/关联标识 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-03 | 已验证状态严格服从验证结论 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-04 | 部署中状态只对应活动部署 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-05 | 已部署要求 Pages 与 Worker 都成功 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |
| CHAIN-06 | 线上健康要求当前部署真实 HTTP 200 状态 | 对应专属测试通过 = 通过；失败/跳过/未执行 = 未通过 |

**本次执行记录：**
- commit SHA：由 Actions 本次运行自动确定。
- 命令：`npm test`
- 总测试数 / 通过 / 失败 / 跳过：以 Node TAP 输出为准。
- Actions run：由对应提交的 test-project 运行记录提供。
- 10 项最终结论：只有 10 个专属测试全部通过才为“通过”；否则为“未通过”。

## 4. 范围边界

本文件只负责代码自动化验收索引。Playwright UI E2E 单独计数；人工设备操作、真实账号权限和生产环境验证不因本文件中的模拟测试通过而自动通过。

## 5. 最终交付结论

- **代码自动验收：** AUTO-01～04、CHAIN-01～06 共 10 项均有专属测试，按本次执行结果逐项判定；WORKBENCH-01～17 按各自列出的专属测试判定。不得将未执行或失败项计为通过。
- **最终交付：** 代码自动验收通过后，仍需按项目流程完成部署。

## 6. 开发工作台行为验收（WORKBENCH-01～05）

新增测试文件：tests/workbench-acceptance.test.cjs。这 5 项调用实际 Worker 函数，并以隔离的 GitHub API/KV 模拟器检查分支指针、请求参数、提交树和最终文件差异；不会写入真实 GitHub 仓库或真实 main。它们是自动化行为测试，不等同于真实 GitHub 账号/权限/网络条件下的端到端验收。

### WORKBENCH-01 — 临时分支隔离

自动化测试：ACCEPTANCE BRANCH-01: temp branch creation and edit leave main unchanged

测试覆盖：临时分支从 main 当前 SHA 创建；对临时分支提交变更后，main ref SHA 保持不变；临时分支 ref 指向新提交，main 仍指向原提交。

通过条件：对应测试通过，且 main SHA 未变化。

### WORKBENCH-02 — 主分支直接写入拦截

自动化测试：ACCEPTANCE MAIN-01: direct main write is rejected by the workbench write guard

测试覆盖：在没有活动临时分支、目标仍为 main 时调用开发台写入函数；写入必须在触发 GitHub 写工具前被拒绝。

通过条件：对应测试通过，并确认抛出“已阻止直接写入 main”。

### WORKBENCH-03 — 失败重试与局部回滚

自动化测试：ACCEPTANCE RETRY-ROLLBACK-01: retry reuses failed run and rollback restores only listed paths

测试覆盖：失败的 Actions run 重试必须调用同一个 run ID 的 rerun-failed-jobs，不能创建新的 run；重试计数增加，记录仍关联原 run ID；回滚创建以当前 SHA 为 parent 的新 commit，不 force 移动历史；回滚 tree 只包含历史记录列出的文件路径，其他当前文件继续由 current tree 保留。

通过条件：对应测试通过，且同一 run ID 被重试、回滚只覆盖指定路径。

### RUN-LIFECYCLE-01～22 — 任务身份、阶段、远端取消与失败重试

自动化测试：`tests/code-run-index-isolation.test.cjs` 中的 `RUN-LIFECYCLE-01～19`。

测试覆盖：
- 任务历史具备稳定 task_id、明确 phase / phase_label；状态转换追加有界阶段历史，最多保留最新 30 条，旧事件不能被等长替换记录抹掉。
- 终态 Actions 结果覆盖过期活动阶段；跨用户、未知任务和已结束任务不得被取消。
- 取消只对归属当前用户和授权仓库的活动 Actions run 发起；重复取消在 GitHub 确认前保持幂等，不提前显示“已取消”。
- 刷新任务时读取 GitHub Actions 真实状态并持久化；并行任务中任一子任务取消，不得被错误归类为整体成功；并行重试只重跑失败子任务并保留成功子任务。
- 单独验证任务和 Pages 部署任务均可从历史详情发起失败重试；验证重试必须明确确认命令执行，Pages 重试必须明确确认再次触发生产部署；两者均复用原 Actions run ID。
- 单独工作流重试使用共享 Durable Object 运行锁，并在获得锁后重新读取权威 KV 状态；并发重复请求最多只允许一个请求向 GitHub 发送 rerun-failed-jobs。
- 单独工作流重试无论 GitHub 拒绝派发还是本地持久化抛错，都必须释放运行锁；派发失败时保留原失败状态和重试计数。
- 并行 Pages/Worker 子任务重试使用独立操作锁，获得锁后重新读取权威 KV；并发重复请求最多一个能向 GitHub 发送 rerun-failed-jobs，且 GitHub 已接受后任何本地异常都必须释放锁。
- 远端取消按用户、仓库、Actions run 独立串行化；锁内重新读取记录，避免并发请求同时通过旧状态检查并重复发送 GitHub cancel；所有返回/异常路径均释放操作锁。
- 工作台任务详情展示阶段历史、远端刷新、取消入口，以及符合终态条件的重试入口。

通过条件：`RUN-LIFECYCLE-01～19` 全部通过；`npm test`、`npm run build`、四组移动端 Playwright 和独立 Pages Preview 检查通过。重试只允许针对已结束且失败、取消、超时或 action_required 的真实 Actions run；不得自动触发生产部署。

测试边界：Node 测试使用隔离 KV 与 GitHub API 模拟验证 Worker 函数；Playwright 验证移动端界面。独立 Preview 验证临时分支页面 HTTP 200 和页面打开。以上不代表生产环境已部署本次代码，也不代表真实生产部署已执行。

### PROJECT-CONTEXT-01～03 — 项目全景生成、脱敏与完整性

自动化测试：`tests/code-auto-debug.test.cjs` 中的 `P2-CONTEXT-001～003`。

测试覆盖：
- 每次代码项目任务读取授权仓库文件树，读取 README、package.json 和架构/验收文档，生成带用途、脚本、顶层目录及完整安全文件清单的 `PROJECT_CONTEXT.md` 内容。
- 排除 .env、密钥目录、凭据文件等敏感路径；文档中的 GitHub token、Bearer token、API key 等值必须脱敏。
- GitHub 文件树被截断或项目结构超过上下文上限时，停止调用 Agent，不允许以残缺结构继续修改。
- 项目全景内容持久化到用户授权项目对应的 KV 项目上下文记录，并在模型修改前注入任务提示。

实现边界：当前 `PROJECT_CONTEXT.md` 是带文件路径标识的 KV 持久化上下文工件，不是自动提交到 GitHub 仓库根目录的跟踪文件；它不会混入用户代码变更或临时分支合并差异。

通过条件：`P2-CONTEXT-001～003` 全部通过。

### WORKBENCH-04 — 文件级审核

自动化测试：ACCEPTANCE REVIEW-01: rejected file is absent from the final merge diff

测试覆盖：模拟两个文件均有改动，只接受其中一个；合并前重新读取 compare 文件清单；被拒绝文件恢复为基线内容，不进入最终合并文件集合。

通过条件：对应测试通过，最终合并差异不包含被拒绝文件，main 中该文件内容保持基线值。

### WORKBENCH-05 — 并发修改冲突保护

自动化测试：ACCEPTANCE CONFLICT-01: concurrent same-file edit blocks merge and preserves main

测试覆盖：临时分支创建后，main 的基线 SHA 前进，代表另一方已提交变更；合并必须检测旧基线并返回 conflict；不得调用成功合并路径，不得静默覆盖 main 内容。

通过条件：对应测试通过，冲突被拒绝且 main 文件内容保持并发提交版本。

### 新增行为验收结果

| 编号 | 自动化测试 | 通过条件 |
|---|---|---|
| WORKBENCH-01 | 临时分支隔离 | 临时分支变化，main SHA 不变 |
| WORKBENCH-02 | 主分支直接写入拦截 | main 写入在调用 GitHub 前被拒绝 |
| WORKBENCH-03 | 失败重试与局部回滚 | 重试复用原 run；回滚仅恢复清单内路径 |
| WORKBENCH-04 | 文件级审核 | 拒绝文件不进入最终合并差异 |
| WORKBENCH-05 | 并发修改冲突保护 | 旧基线触发冲突，main 不被覆盖 |


## 7. 权限、幂等、多文件审核与失败清理（WORKBENCH-06～09）

新增测试位于 `tests/workbench-acceptance.test.cjs`。这些测试执行 Worker 中的实际工作台函数，GitHub/KV 操作使用隔离模拟，不修改真实仓库。

### WORKBENCH-06 — 权限边界与操作者审计

**自动化测试：** `ACCEPTANCE PERMISSION-01: unauthorized identities cannot create, save, review, merge, discard, preview, or roll back; authorized actions are attributed`；`ACCEPTANCE WORKBENCH-AUTH-ROUTE-01: workbench HTTP routes reject missing, invalid and expired tokens before dispatch`

**测试覆盖：**
- 非授权用户及自动化身份尝试创建临时分支、编辑器保存、审核文件、合并推送、丢弃分支、触发预览和历史回滚。
- 七类受保护写入/部署操作均必须在任何 GitHub 写请求前拒绝。
- 授权创建记录 `created_by`。
- 授权保存记录 `last_saved_by` 与 `save_events.actor`；预览触发记录 `preview_started_by` 与 `preview_events.actor`。
- 历史回滚写入 `actor`；丢弃临时分支写入带操作者的 `workbench_discard` 历史事件，并在工作台历史区显示为不可回滚的操作记录。
- 文件拒绝审核记录 `last_reviewed_by` 与 `review_events.actor`。
- 合并历史记录 `actor`。

**通过条件：** 未授权操作没有 GitHub 写调用；授权操作的创建、审核和合并历史均可追溯到认证用户。

**边界：** HTTP 路由测试执行 Worker 中真实的 `userFromReq` 与工作台路由分支，覆盖缺失、无效、过期和有效 Bearer token；GitHub/KV 仍使用隔离模拟，不代表真实 Cloudflare 网络、真实登录账号或 GitHub 权限的生产端到端验收。

### WORKBENCH-07 — 重复执行与幂等性

**自动化测试：** `ACCEPTANCE IDEMPOTENCY-01: repeated create reuses one branch and repeated merge cannot create a second commit`；`ACCEPTANCE IDEMPOTENCY-CONCURRENT-CREATE-01`

**测试覆盖：**
- 同一用户/项目连续创建两次，第二次复用已有活动分支，不再创建新分支。
- 同一项目并发创建两次，第二个请求被锁拦截；首个创建完成后重试，复用同一分支。
- 同一临时分支合并成功后再次提交相同合并请求，不能再次创建提交或重复写入历史。

**通过条件：** 分支创建调用一次、合并调用一次、历史只增加一条。

**边界：** 本项覆盖顺序重复请求；尚不代表并发请求在 KV 竞态下已具备原子去重保证。

### WORKBENCH-08 — 多文件审核及重命名/删除边界

**自动化测试：** `ACCEPTANCE MULTI-REVIEW-01: mixed file review keeps accepted files and rejects rename/delete side effects`；`ACCEPTANCE WORKBENCH-RENAME-DIFF-01`、`ACCEPTANCE RENAME-REJECT-MERGE-01`；Playwright `rejecting a renamed file sends the previous filename so the source path can be restored`；`failed renamed-file rejection keeps the row retryable after restoring its source path`；`ACCEPTANCE RENAME-REJECT-MERGE-01: real rename rejection restores the source and excludes both paths from merge`；`ACCEPTANCE RENAME-REJECT-RESTORE-FAIL-01: failed source restoration never deletes the renamed destination or records a completed review`

**测试覆盖：**
- 一次包含修改、新增、删除、重命名的多文件变更。
- 只接受指定文件，其余文件不得进入最终比较结果。
- 拒绝重命名时同时恢复 `previous_filename` 源路径，并移除目标路径；集成回归测试将真实拒绝处理函数接入合并协调器，拒绝后重新计算 GitHub 差异，确认最终合并列表只剩接受文件。
- 拒绝删除时恢复基线文件；拒绝新增时删除新增文件。
- 审核人写入审核事件。
- Diff API 必须把 GitHub 的 `previous_filename` 映射为 `previous_path`，前端拒绝重命名时必须把旧路径传回 Worker；Node 与 Playwright 分别验证数据映射和实际按钮请求。
- 重命名拒绝出现部分失败（旧路径已恢复、目标路径删除失败）时，改动行必须保留、拒绝按钮恢复可用；重试仍传递 `previous_path`，成功后才移除改动行。
- 重命名拒绝时若旧路径恢复失败，必须在任何目标路径删除之前返回失败；新路径保持不变，审核事件不得记为成功，恢复成功后允许重试。

**通过条件：** 最终合并差异只包含接受的文件；被拒绝文件的旧路径、新路径及删除/新增副作用均不能漏进合并。

### WORKBENCH-09 — 失败后的状态清理

**自动化测试：** `ACCEPTANCE CLEANUP-01: failed deletion retains recoverable state; successful cancel clears branch and state for the next task`；`ACCEPTANCE LOCK-CLEANUP-01: failed or cancelled claim releases its operation lock and permits the next task`

**测试覆盖：**
- GitHub 删除临时分支失败时，不能假装取消成功或清除 KV 分支记录。
- 重试删除成功后，临时分支记录与审核状态清除。
- 清理完成后，同一项目可以创建新的任务分支。
- Durable Object 审核 claim 在失败完成后释放操作锁；取消清空后旧 claim 不残留，下一任务可重新创建。

**通过条件：** 删除失败保留可恢复状态；成功取消后旧状态清空，下一任务创建成功。

**边界：** 当前自动测试覆盖分支记录与审核状态清理；真实 Durable Object 锁在断网、进程中断和过期告警下的恢复仍需单独端到端验收。


## 8. 工作台写操作并发互斥（WORKBENCH-10）
 
### WORKBENCH-10 — 同一项目写操作互斥与无锁失败关闭

**自动化测试：** `ACCEPTANCE WORKBENCH-CONCURRENCY-01`、`ACCEPTANCE WORKBENCH-LOCK-FAIL-CLOSED-01`、`ACCEPTANCE WORKBENCH-SAVE-CAS-01`、`ACCEPTANCE WORKBENCH-LOCK-SCOPE-01`、`ACCEPTANCE WORKBENCH-LOCK-CASE-01`，并由 `ACCEPTANCE LOCK-CLEANUP-01` 检查 Durable Object 锁释放。

**测试覆盖：**
- 同一仓库跨授权用户的分支创建、编辑器保存、文件审核、合并、丢弃、预览触发和历史回滚共用同一把 Durable Object 锁；仓库名大小写变体映射到同一锁身份。
- 创建期间发起合并，第二个操作必须返回 busy，不得进入 GitHub 写操作；编辑器保存、文件审核、预览触发、丢弃和回滚也必须经过同一把锁。
- 锁只能由持有正确 token 的操作释放。
- 操作结束释放锁，后续操作可重新获取。
- 未绑定 `CODE_CLAIMS` 时，创建、编辑器保存、预览触发和合并均失败关闭，不得退回 KV/MCP 无锁写入。

**通过条件：** 并发写操作最多一个进入临界区；错误 token 不能解锁；缺少 Durable Object 绑定时不执行 GitHub 写操作。

**边界：** 当前自动测试模拟 Durable Object storage 与请求互斥；Cloudflare 生产 Durable Object 在部署配置、真实并发网络请求和进程中断场景仍需部署后 E2E 验收。


## 9. 分支创建记录持久化失败清理（WORKBENCH-11）

### WORKBENCH-11 — 创建分支后记录保存失败的补偿清理

**自动化测试：** `ACCEPTANCE CREATE-CLEANUP-01`

**测试覆盖：**
- GitHub 临时分支创建成功，但 KV 分支记录写入失败。
- 补偿删除 GitHub 临时分支成功时，返回失败但明确报告已清理，不留下无主分支。
- 补偿删除也失败时，返回失败并明确标记 `orphaned: true`，保留分支名供后续人工/自动重试清理。

**通过条件：** 记录持久化失败不能返回创建成功；补偿清理结果必须如实返回，不得隐藏遗留分支。


## 10. 文件审核拒绝路径与失败边界（WORKBENCH-12）

### WORKBENCH-12 — 文件审核的路径、权限、读取和写入失败保护

**自动化测试：** `ACCEPTANCE REVIEW-GUARD-01`、`REVIEW-GUARD-02`、`REVIEW-READ-01`、`REVIEW-READ-02`、`REVIEW-WRITE-01`、`REVIEW-WRITE-02`。

**测试覆盖：**
- 路径非法或命中保护规则时，在任何 GitHub 文件读取/写入前拒绝。
- 基线文件读取失败、临时分支文件读取失败时，不得修改分支。
- 恢复基线文件失败、删除新增文件失败时，不得写入“审核成功”的审计记录。

**通过条件：** 失败路径均返回失败；不得在信息不完整或写入失败时误报审核成功。


## 11. 合并成功后的历史与清理恢复（WORKBENCH-13）

### WORKBENCH-13 — 合并后部分失败的可恢复状态

**自动化测试：** `ACCEPTANCE MERGE-HISTORY-RECOVERY-01`、`MERGE-CLEANUP-01`、`MERGE-RECORD-CLEANUP-01`；Playwright `merged history recovery remains retryable after reload without a second GitHub merge`。

**测试覆盖：**
- GitHub 合并已成功但历史记录写入失败：保留临时分支和可恢复记录；重试先补写历史，不得再次调用合并。
- 历史保存成功但临时分支删除失败：记录 `merged_cleanup_failed`；重试只清理分支，不重复合并。
- 分支删除成功但 KV 记录删除失败：记录 `merged_record_cleanup_failed`；重试只完成状态清理，不重复合并。
- UI 必须把 `merged: true` 的部分失败识别为“已合并、待恢复”，不能显示普通推送失败；刷新后仍允许对 `merged_history_failed` / `merged_cleanup_failed` 状态执行恢复重试。

**通过条件：** 合并成功后的历史写入、分支删除和 KV 清理分别可恢复；重复请求不得生成第二次合并。


## 12. 仓库锁原子性与租约续期（WORKBENCH-14）

### WORKBENCH-14 — Durable Object 仓库锁必须原子获取并支持续期

**自动化测试：** `ACCEPTANCE WORKBENCH-LOCK-ATOMIC-01`、`WORKBENCH-LOCK-RENEW-01`、`WORKBENCH-LOCK-HEARTBEAT-01`、`WORKBENCH-LOCK-HEARTBEAT-FAIL-01`、`WORKBENCH-SAVE-CAS-01`、`WORKBENCH-PREVIEW-AUDIT-01`、`WORKBENCH-ROLLBACK-LOCK-01`。

**测试覆盖：**
- 两个并发请求同时获取同一仓库锁，事务竞争后只能有一个成功。
- 锁持有者可续期；错误 token 不得续期或延长其他操作的租约。
- 工作台长操作每 60 秒续租，结束时清除心跳并释放锁。
- 续租失败时立即中止该仓库后续 GitHub 请求（包括在途请求的 AbortSignal），返回不确定状态与 GitHub 核验提示；释放锁未确认时也不得误报操作完全成功。
- 编辑器保存必须经 Worker 锁入口执行，并以当前文件 SHA 做 compare-before-write；旧 SHA 返回冲突，不得覆盖新内容。
- 历史回滚和预览部署触发属于项目状态写操作，必须与创建、保存、审核、合并、丢弃共用同一仓库锁，避免回滚与其他写入同时推进目标分支。

**通过条件：** 锁获取/续期/释放全部在 Durable Object storage transaction 中完成；不能再用分离的 get/put 作为互斥依据。

## 13. main 合并基线的 compare-and-swap（WORKBENCH-15）

### WORKBENCH-15 — 合并必须绑定审核时的 base SHA 与 head SHA

**自动化测试：** `ACCEPTANCE MERGE-CAS-01`、`MERGE-CAS-02`、`MERGE-CAS-03`、`MERGE-CAS-04`、`MERGE-CAS-05`、`MERGE-CAS-06`、`MERGE-CAS-07`。

**实现约束：**
- 合并前固定并核验 base SHA 与已审核 head SHA；任一发生变化，停止合并。
- 在以固定 base SHA 创建的隔离临时分支上计算三方合并树。
- 创建父提交固定为 `[expectedBaseSha, expectedHeadSha]` 的 merge commit。
- 最终只用 GitHub ref `PATCH force:false` 更新目标分支；若 main 在计算期间前进，非 fast-forward 更新必须失败，不得覆盖新提交。
- 隔离合并分支清理失败（包括请求抛异常）时，不得更新目标分支，并返回可追踪的遗留分支名。
- base/head SHA 格式非法时，任何 GitHub 写操作前拒绝。
- 隔离分支创建失败时，不执行后续 merge commit 创建或目标分支更新。

**通过条件：** main 在合并计算期间推进时，最终 ref 更新失败；只有目标分支仍处于预期基线时才可提交合并。


## 14. 实际测试文件与用例清单（核对基准）

以下清单按当前分支测试源文件逐项核对。测试名称是验收映射依据；如代码中的测试名称变化，必须同步更新本文件。

### 14.1 Node.js 工作台行为测试（49 个静态 test 声明）

文件：`tests/workbench-acceptance.test.cjs`

| 分组 | 专属测试名称 |
|---|---|
| 分支隔离与写入保护 | `ACCEPTANCE BRANCH-01`、`ACCEPTANCE MAIN-01`、`ACCEPTANCE CONFLICT-01` |
| 文件审核与重试回滚 | `ACCEPTANCE REVIEW-01`、`ACCEPTANCE RETRY-ROLLBACK-01`、`ACCEPTANCE MULTI-REVIEW-01`、`ACCEPTANCE MULTI-REVIEW-RECOVERY-01`、`ACCEPTANCE WORKBENCH-RENAME-DIFF-01` |
| 权限与幂等 | `ACCEPTANCE PERMISSION-01`、`ACCEPTANCE IDEMPOTENCY-01`、`ACCEPTANCE IDEMPOTENCY-CONCURRENT-CREATE-01` |
| 丢弃、失败清理与创建补偿 | `ACCEPTANCE CLEANUP-01`、`ACCEPTANCE DISCARD-AUDIT-RECOVERY-01`、`ACCEPTANCE LOCK-CLEANUP-01`、`ACCEPTANCE CREATE-CLEANUP-01` |
| 仓库写锁与租约 | `ACCEPTANCE WORKBENCH-CONCURRENCY-01`、`ACCEPTANCE WORKBENCH-LOCK-FAIL-CLOSED-01`、`ACCEPTANCE WORKBENCH-LOCK-SCOPE-01`、`ACCEPTANCE WORKBENCH-LOCK-CASE-01`、`ACCEPTANCE WORKBENCH-LOCK-ATOMIC-01`、`ACCEPTANCE WORKBENCH-LOCK-RENEW-01`、`ACCEPTANCE WORKBENCH-LOCK-HEARTBEAT-01`、`ACCEPTANCE WORKBENCH-LOCK-HEARTBEAT-FAIL-01`、`ACCEPTANCE WORKBENCH-SAVE-CAS-01`、`ACCEPTANCE WORKBENCH-PREVIEW-AUDIT-01`、`ACCEPTANCE WORKBENCH-ROLLBACK-LOCK-01` |
| 审核拒绝路径与失败保护 | `ACCEPTANCE REVIEW-GUARD-01`、`ACCEPTANCE REVIEW-GUARD-02`、`ACCEPTANCE REVIEW-READ-01`、`ACCEPTANCE REVIEW-READ-02`、`ACCEPTANCE REVIEW-WRITE-01`、`ACCEPTANCE REVIEW-WRITE-02` |
| 合并后恢复与清理 | `ACCEPTANCE MERGE-HISTORY-RECOVERY-01`、`ACCEPTANCE MERGE-CLEANUP-01`、`ACCEPTANCE MERGE-RECORD-CLEANUP-01` |
| 合并 CAS 与 Git ref 边界 | `ACCEPTANCE MERGE-CAS-01`～`MERGE-CAS-07`、`ACCEPTANCE GIT-REF-WRITE-01`、`ACCEPTANCE WORKBENCH-CAS-CONFLICT-01` |
| 多项目切换 | `ACCEPTANCE WORKBENCH-PROJECT-01`、`ACCEPTANCE WORKBENCH-PROJECT-02` |

**计数说明：** 上述分组对应文件内 49 个静态 `test(...)` 声明。实际运行数以 `npm test` 的 TAP 汇总为准；最近一次已核实的完整 PR 验收 `test-project #1485`（Run ID `46313537763`，SHA `a4bbae2685d7711f7360aee76cd96ef6c739ec08`）输出 357 项通过、0 项失败、0 项跳过。编号范围表达的是测试名称前缀，不代表每个数字只对应一个测试。特别是 WORKBENCH-15 的 CAS 验收由 7 个用例覆盖，另外还有 Git ref 写入端点和 422 冲突映射两个补充边界用例。

### 14.2 Playwright UI E2E（13 个场景 × 4 个浏览器/设备项目）

文件：`tests/workbench-ui.spec.cjs`

| 场景 | Chromium · iPhone | WebKit · iPhone | WebKit · iPhone 13 Pro | WebKit · iPad 9th generation |
|---|---|---|---|---|
| 文件审核：拒绝一个文件、接受另一个文件，只推送接受路径 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 文件重命名审核：拒绝时提交 previous_path，确保旧路径可恢复 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 重命名拒绝失败：恢复源路径后保留行并允许重试 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 终端/运行日志标签页互斥切换；检查移动视口尺寸变化后的布局变量 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 合并成功但历史记录失败：刷新后可重试恢复，且不重复 GitHub 合并 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 文件拒绝接口首次失败后，改动仍保留并允许重试 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 合并遇到 409 冲突时保留临时分支和已接受差异 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 分支已删除但审计/状态清理失败：界面保留重试入口 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 丢弃接口失败时保留活动分支并允许再次操作 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 丢弃保持 main 不变；历史回滚创建新的活动分支 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 手机工作台打开文件、编辑并只保存到临时分支，然后启动验证 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| AI 补全先预览，只有明确接受后才插入编辑器 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |
| 个人偏好与项目风格通过授权项目 API 编辑 | 独立执行 | 独立执行 | 独立执行 | 独立执行 |

浏览器缓存与安装约定（对应 `.github/workflows/test-project.yml`）：

- Playwright 浏览器二进制缓存目录：`~/.cache/ms-playwright`。
- 缓存键：`Linux-${runner.arch}-playwright-1.56.1-browsers-v2`（由工作流中的 runner OS、架构和 Playwright 版本共同确定）。
- 工作流先恢复 Actions 缓存，再检查 Chromium 与 WebKit 的可执行文件是否都存在；**缓存命中且两个浏览器均完整时，跳过 `npx playwright install chromium webkit`，不得重复下载浏览器二进制**。
- 只有缓存未命中或浏览器文件不完整时，才执行浏览器安装。不能把缓存命中后的测试步骤描述为重新安装浏览器。
- `npx playwright install-deps chromium webkit` 安装的是 Linux 系统级运行依赖，不是重新下载 Chromium/WebKit 浏览器本体；`npm install ... @playwright/test wrangler` 安装的是 Node 工具包，也不等于安装浏览器。
- 若日志显示浏览器本体仍被重复下载，应先核对缓存键、缓存恢复步骤和可执行文件检查结果，再处理；不要通过无条件执行 `playwright install` 绕过现有缓存。

工作流命令：
- `npx playwright test --project=chromium-iphone`
- `npx playwright test --project=webkit-iphone`
- `npx playwright test --project=webkit-iphone13pro`
- `npx playwright test --project=webkit-ipad9`

这些场景使用 Playwright API fixtures 模拟后端响应，验证前端交互与请求载荷；它们不是对真实 GitHub 仓库执行分支创建、合并或回滚的生产端到端测试。浏览器项目成功只代表该项目下的 UI 用例通过。

### 14.3 当前自动化覆盖边界

- `npm test` 不包含 Playwright UI E2E。
- Node.js Worker 行为测试使用隔离 GitHub API/KV/ Durable Object 模拟器，不会修改真实 main。
- UI E2E 使用浏览器路由 fixtures 模拟 API，不会真实调用后端写操作。
- 真实 GitHub 权限、真实 Durable Object 部署配置、真实网络故障恢复和生产 Pages/Worker 健康仍需独立环境验收。
- AUTO-04 已有专属测试；是否通过仍以本次 `npm test` 实际结果为准。

## 15. 工作台 UI 失败恢复验收（WORKBENCH-16）

### WORKBENCH-16 — 文件审核、合并冲突与丢弃失败必须保留可恢复状态

**自动化测试：**
- `failed file rejection keeps the diff visible and allows a successful retry`
- `merge conflict keeps the temporary branch and accepted diff available`
- `failed discard keeps the active branch and permits another attempt`

**测试覆盖：**
- 文件拒绝接口首次返回 HTTP 500：该文件仍留在改动列表，拒绝按钮恢复可用；再次操作成功后，文件才从列表移除。
- 合并接口返回 HTTP 409：显示冲突提示，保留活动临时分支、已接受文件和再次推送能力。
- 丢弃接口返回 HTTP 503：不能清除活动分支状态；丢弃按钮恢复可用，用户可以重试。
- 三个场景分别在 Chromium 与 WebKit 的 iPhone 14 项目执行。

**通过条件：** 任一失败响应均不能让前端误显示操作成功或丢失可恢复分支状态；重试入口必须恢复。

**边界：** 这三项 Playwright 测试使用浏览器 API fixtures 注入 500/409/503 响应，验证前端错误处理与状态保留；不代表真实 GitHub API 在生产网络中的端到端故障演练。
## 16. 多项目切换与未保存编辑保护（WORKBENCH-17）

### WORKBENCH-17 — 项目切换必须隔离临时分支并保护未保存修改

**自动化测试：**
- `ACCEPTANCE WORKBENCH-PROJECT-01: cancelling a dirty project switch preserves the current branch and edits`
- `ACCEPTANCE WORKBENCH-PROJECT-02: switching projects clears old branch state and loads the new project branch`

**测试覆盖：**
- 当前文件有未保存修改时，用户取消项目切换：项目选择器恢复原项目，当前临时分支、文件路径和审核决策保持不变，不触发新分支创建。
- 用户确认切换且当前无未保存修改时：更新目标项目 owner/repo，清除旧项目活动分支与文件审核决策，将文件路径重置到入口文件，重新创建/读取目标项目独立临时分支。
- 新项目分支建立后，重新加载编辑文件、文件树、改动差异与历史记录。

**通过条件：** 取消切换不污染当前项目状态；确认切换不沿用旧项目分支、SHA 或审核决策，且后续读取全部针对新项目。

**边界：** 测试在 VM 中执行真实前端切换函数并替换 API/DOM 依赖；不代表真实第二仓库的 GitHub 授权、网络访问或生产分支创建已完成验证。


## 17. 第一阶段扩展验收（P1-001～P1-087）

**完成情况：** P1-001～P1-087 共 87 项已纳入验收；当前完整 Node 测试集已扩展至 258 项，超过原定约 220 项目标。每项必须给出输入、操作、预期结果和失败判据；新增 P1 测试不修改 `worker.js`、前端业务代码、工作流或部署配置。

**测试类型边界：** P1-001～P1-078 调用从当前 `worker.js` 提取的真实函数，但 GitHub API、KV、Durable Object 均使用隔离模拟依赖；P1-079～P1-087 是对当前工作台前端源码入口/请求契约的静态存在性检查。它们属于 Node 自动化测试，不是实际 GitHub 分支/PR 操作，也不是真实 Durable Object 部署验收。真实 GitHub 与真实 DO 仍需单独环境验证，不计入本阶段模拟测试通过数。

### 权限边界与操作者审计（10）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-001 | 缺少 GH_PAT；调用 codePushGuard | 推送授权检查 | 拒绝并提示未配置令牌 | 未拒绝或提示可继续写入 |
| P1-002 | CODE_OWNER 为空；调用 codePushGuard | 推送授权检查 | 拒绝并提示未配置所有者 | 空所有者仍可推送 |
| P1-003 | 操作者为 intruder；目标 owner/repo | 检查操作者权限 | 拒绝非授权身份 | 越权身份获得空拒绝原因 |
| P1-004 | 目标仓库 other/repo 不在白名单 | 检查仓库白名单 | 拒绝仓库 | 非白名单仓库通过 |
| P1-005 | 绝对路径 /etc/passwd | 检查路径 | 拒绝非法路径 | 绝对路径通过 |
| P1-006 | 路径 src/../secret | 检查路径穿越 | 拒绝路径 | 路径穿越通过 |
| P1-007 | 路径 .git/config | 敏感路径检查 | 拒绝修改 Git 元数据 | 敏感文件通过 |
| P1-008 | 路径 config/.env.local | 敏感路径检查 | 拒绝环境文件 | 环境文件通过 |
| P1-009 | 路径 private_.key | 敏感路径检查 | 拒绝密钥文件 | 密钥文件通过 |
| P1-010 | 路径 deploy_token_prod | 敏感路径检查 | 拒绝令牌文件 | 令牌文件通过 |

### 幂等性与并发重复（12）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-011 | owner/repo 与 Owner/Repo | 检查仓库锁标识 | 大小写变体映射同一锁 ID | 同仓库绕过互斥 |
| P1-012 | CODE_REPOS=Owner/Repo，查询 owner/repo | 检查白名单 | 仓库白名单大小写不敏感 | 大小写导致合法仓库被拒 |
| P1-013 | CODE_CLAIMS 缺失 | 执行锁包装器 | 拒绝执行回调 | 无锁执行写操作 |
| P1-014 | DO claim 返回 busy=true | 执行锁包装器 | 返回 busy 且回调不运行 | 锁竞争仍执行写操作 |
| P1-015 | DO claim 成功，业务回调返回成功 | 执行锁包装器 | 回调一次并释放锁 | 锁未释放或重复执行回调 |
| P1-016 | 业务回调抛出 operation-failed | 执行锁包装器 | 释放锁后传播原异常 | 异常吞掉或锁泄漏 |
| P1-017 | DO unlock 失败 | 执行锁包装器 | 返回 lock_release_failed | 释放未确认仍报告成功 |
| P1-018 | 请求仓库 OWNER/REPO | 生成锁 ID | 规范化为 workbench:owner/repo | 大小写不同产生不同锁 |
| P1-019 | CODE_CLAIMS 未绑定 | 调用 codeWorkbenchLockCall | 返回 configured=false | 未配置 DO 被当作成功 |
| P1-020 | DO 响应 JSON 解析抛错 | 调用 codeWorkbenchLockCall | 返回无效响应失败对象 | 无效响应被当作获锁 |
| P1-021 | save/review/discard 作用于同仓库 | 逐项获取锁 | 三次都使用同一仓库锁 ID | 不同写操作使用不同锁域 |
| P1-022 | 业务回调返回 {ok:false,reason:stale} | 执行锁包装器 | 原样返回失败结果 | 业务失败被包装成成功 |

### 多文件审核（10）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-023 | src/app.js | 校验普通文件路径 | 通过 | 合法路径被拒 |
| P1-024 | frontend/studio.js | 校验嵌套路径 | 通过 | 嵌套路径被拒 |
| P1-025 | src/my-file.test.js | 校验连字符文件名 | 通过 | 连字符路径被拒 |
| P1-026 | src/my_file.js | 校验下划线文件名 | 通过 | 下划线路径被拒 |
| P1-027 | v2/2026/file.js | 校验多级目录 | 通过 | 正常多级目录被拒 |
| P1-028 | 空字符串 | 校验路径 | 拒绝 | 空路径通过 |
| P1-029 | /src/a.js | 校验前导斜杠 | 拒绝 | 绝对路径通过 |
| P1-030 | src//a.js | 校验重复分隔符 | 拒绝 | 空路径段通过 |
| P1-031 | src/./a.js | 校验当前目录段 | 拒绝 | 点路径段通过 |
| P1-032 | src/../a.js | 校验父目录段 | 拒绝 | 路径穿越通过 |

### 失败清理（12）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-033 | KV 中无活动分支记录 | 执行丢弃 | 幂等返回 already_absent，不删分支 | 误删其他分支 |
| P1-034 | 请求分支与 KV 分支不同 | 执行丢弃 | 拒绝且不调用 GitHub 删除 | 可删除其他活动分支 |
| P1-035 | GitHub 删除返回 503 | 执行丢弃 | 保留 KV，不写审计成功 | 删除失败仍清理记录 |
| P1-036 | 分支删除成功但审计写入抛错 | 执行丢弃 | 保存 discard_history_failed 恢复状态 | 审计失败后无恢复记录 |
| P1-037 | 审计成功但 KV delete 抛错 | 执行丢弃 | 保存 discard_record_cleanup_failed | 状态清理失败仍报告完成 |
| P1-038 | KV 无分支记录 | 读取当前分支 | 返回 active=false | 空记录误报活动分支 |
| P1-039 | GitHub ref 返回 404 | 读取当前分支 | 清理陈旧 KV 并标记 stale_branch_record | 404 后保留失效活动记录 |
| P1-040 | GitHub ref 返回 503 | 读取当前分支 | 返回失败并保留 KV | 网络错误导致恢复记录被删 |
| P1-041 | discard_history_failed 记录且 GitHub 404 | 读取当前分支 | 保留 discard_recovery 活动恢复入口 | 恢复入口丢失 |
| P1-042 | 尝试删除 main | 调用 codeDeleteBranch | 拒绝且不请求 GitHub | main 可被删除 |
| P1-043 | 删除 code/task-1 | 调用 codeDeleteBranch | DELETE 请求指向 git/refs/heads/code/task-1 | 使用错误的 refs API 路径 |
| P1-044 | 删除 code/../main | 调用 codeDeleteBranch | 拒绝且不请求 GitHub | 路径穿越删除被允许 |

### 分支隔离（8）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-045 | 读取 main ref 返回 404 | 创建临时分支 | 失败且不创建 ref | 无基线仍创建分支 |
| P1-046 | main 返回 SHA a…a | 创建 code/p-1 | 新分支 ref 指向该 SHA | 分支指向错误 commit |
| P1-047 | base=main;delete | 创建临时分支 | 在 GitHub 请求前拒绝 | 注入 ref 被请求 |
| P1-048 | 创建 ref 返回 422 | 创建临时分支 | 返回创建失败 | 创建失败仍报告成功 |
| P1-049 | 项目名 My Project | 生成临时分支名 | 规范化为 code/my-project-* | 分支名不安全 |
| P1-050 | 项目名 ../bad project | 生成临时分支名 | 去除路径穿越并规范化 | 生成可穿越分支名 |
| P1-051 | 项目名为空 | 生成临时分支名 | 使用 project 默认名 | 生成空项目分支名 |
| P1-052 | 项目名 UPPER_CASE | 生成临时分支名 | 规范化为小写且保留安全字符 | 大小写或字符清理错误 |

### 冲突保护（10）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-053 | 当前 base SHA 与审核 base 不同 | 执行 codeMergeTempBranch | 409 conflict，停止写入 | base 漂移仍合并 |
| P1-054 | 当前 head SHA 与审核 head 不同 | 执行 codeMergeTempBranch | 409 conflict，停止写入 | head 漂移仍合并 |
| P1-055 | expectedBaseSha 为空 | 执行合并 | 拒绝且不请求 GitHub | 空 SHA 进入合并 |
| P1-056 | expectedBaseSha 仅 3 位 | 执行合并 | 拒绝且不请求 GitHub | 短 SHA 进入合并 |
| P1-057 | expectedHeadSha 为空 | 执行合并 | 拒绝且不请求 GitHub | 空 head SHA 进入合并 |
| P1-058 | base ref 校验失败 | 执行合并 | 拒绝且不请求 GitHub | 非法 base ref 进入合并 |
| P1-059 | 合并源分支为 main | 执行合并 | 拒绝且不请求 GitHub | main 被当作临时源分支 |
| P1-060 | 检查最终 ref 更新实现 | 静态契约核验 | 必须 force=false 且绑定 expectedBaseSha | 允许 force push 覆盖基线 |
| P1-061 | 隔离 merge preview 返回 HTTP 409 | 核对合并冲突映射 | 返回 conflict=true | 冲突被误报成功 |
| P1-062 | scratch 临时分支删除失败 | 核对清理保护 | 返回 scratch_cleanup_failed，目标分支不更新 | 临时引用泄漏后仍更新目标 |

### 历史与回滚（8）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-063 | 历史列表为空 | 执行回滚 | 拒绝无历史回滚 | 空历史触发写操作 |
| P1-064 | 历史记录无 previous_sha | 执行回滚 | 拒绝 | 缺失版本指针仍回滚 |
| P1-065 | 历史仓库不在白名单 | 执行回滚 | 拒绝 | 非白名单仓库回滚 |
| P1-066 | codePushGuard 返回 denied | 执行回滚 | 拒绝 | 无权限身份可回滚 |
| P1-067 | 历史记录 files=[] | 执行回滚 | 拒绝整仓回滚，仅允许有文件清单的局部回滚 | 缺失文件清单导致整仓回滚 |
| P1-068 | Git tree 返回 truncated=true | 执行回滚 | 拒绝创建回滚 commit | 不完整文件树仍提交 |
| P1-069 | 历史回滚创建新 commit | 核对 commit parents | 新 commit 以当前 SHA 为 parent | 回滚重写历史指针 |
| P1-070 | 历史文件路径包含非法项 | 构建回滚文件树 | 路径先经过 codePathOk 过滤 | 非法路径进入回滚树 |

### 预览与环境隔离（8）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-071 | CODE_PREVIEW_URL=https://preview.example/run/{run_id} | 生成预览 URL | run_id 空格编码为 %20 | URL 参数未编码 |
| P1-072 | PREVIEW_URL=http://preview.example/{run_id} | 生成预览 URL | 使用合法配置并编码 run_id | 配置回退或编码错误 |
| P1-073 | 预览仓库为 other/repo | 请求预览 | 拒绝未配置仓库 | 其他仓库触发 Pages 工作流 |
| P1-074 | GitHub workflow dispatch 返回 500 | 请求预览 | 返回失败 | 部署启动失败被报成功 |
| P1-075 | 预览发起用户为 user | 保存预览记录 | 记录 preview_started_by 和 actor | 预览操作无操作者审计 |
| P1-076 | 预览事件超过 100 条 | 追加预览审计 | 仅保留最近 100 条 | 审计事件无上限增长 |
| P1-077 | 目标仓库为 openmanus-gateway | 生成分支预览 URL | 只生成 branch- 前缀隔离 URL | 错误生成生产预览 URL |
| P1-078 | 活动分支为 code/project-1 | dispatch 预览 | workflow ref 使用 current.branch | 预览错误引用 main |

### 文件树、搜索、逐文件审核与提交一致性（9）

| 编号 | 输入 | 操作 | 预期结果 | 失败判据 |
|---|---|---|---|---|
| P1-079 | 加载活动项目文件树 | 调用 loadWorkbenchTree | 存在活动仓库/分支读取入口 | 文件树读取入口缺失 |
| P1-080 | 渲染文件树节点 | 调用 renderWorkbenchTree | 存在路径渲染入口 | 文件树渲染入口缺失 |
| P1-081 | 选中一个文件路径 | 调用 openWorkbenchFile | 按所选路径打开文件 | 逐文件打开入口缺失 |
| P1-082 | 输入搜索 query | 执行文件搜索 | 存在 searchQuery 过滤入口 | 搜索入口缺失 |
| P1-083 | 分支有文件差异 | 加载工作台树/差异 | 差异数据用于审核列表 | 审核列表未使用差异 |
| P1-084 | 重命名文件 old.js → new.js | 拒绝重命名 | 请求载荷携带 previous_path=old.js | 拒绝时旧路径无法恢复 |
| P1-085 | 当前活动分支 code/task | 执行合并 | 请求绑定 branch 身份 | 合并请求未绑定活动分支 |
| P1-086 | 用户明确点击丢弃 | 执行 discardWorkbenchBranch | 存在明确丢弃操作入口 | 丢弃入口缺失 |
| P1-087 | 从项目 A 切换到项目 B | 执行 switchWorkbenchProject | 清理旧活动分支上下文 | 旧项目分支状态泄漏 |

**通过判定：** 87 个新增 `node:test` 用例全部执行并通过；`npm test` 总数以 Actions TAP 实际输出为准；`npm run build` 必须通过。若测试失败，保留真实失败日志，先修复测试夹具/断言，不通过弱化预期或删除用例来变绿。模拟测试结果不得标记为真实 GitHub/DO 验收通过。

**本阶段安全边界：** 独立分支 `code/workbench-acceptance-phase1-20261128`；只允许改 `ACCEPTANCE.md` 与 `tests/workbench-acceptance-phase1.test.cjs`。PR #32、PR #60 不修改；不合并、不部署生产。

## 18. 第二阶段：动态项目注册表与 CODE_REPOS 唯一准入（P2-PROJECT-001～009）

**目标：** 工作台与代码模式项目选择器只能展示 Worker 环境变量 `CODE_REPOS` 明确授权的仓库；未授权仓库不得读取文件、创建分支或执行任何写操作。

**实现范围：**
- 新增登录保护的 `GET /api/code/projects`，只返回 Worker 的 `CODE_REPOS` 解析结果。
- `CODE_REPOS` 未配置或为空时，授权仓库列表为空；不再使用代码内置仓库作为默认授权。
- 工作台和代码模式选择器均从该 API 动态加载，不再把两个固定仓库写死为项目注册表。
- 工作台文件读取统一经 Worker 的 `/api/code/file`，并返回文件 SHA；不再通过独立 MCP 文件读取通道绕过 Worker 仓库白名单。
- 分支创建、保存、文件树、审核、合并、丢弃和代码助手项目解析继续由 `codeRepoOk` 执行白名单校验。

**测试：** `tests/workbench-project-registry.test.cjs`：
- `P2-PROJECT-001`：未配置 `CODE_REPOS` 时，授权列表为空。
- `P2-PROJECT-002`：只接受合法 owner/repo 项，大小写重复项去重。
- `P2-PROJECT-003`：项目注册表严格对应白名单输入。
- `P2-PROJECT-004`：未授权仓库不能进入代码助手项目注册表。
- `P2-PROJECT-005`：登录保护的 `GET /api/code/projects` 只返回白名单项目。
- `P2-PROJECT-006`：工作台项目选择器读取 `GET /api/code/projects`，不使用固定项目选项。
- `P2-PROJECT-007`：工作台文件读取使用 Worker 文件 API，并携带返回的 SHA。
- `P2-PROJECT-008`：代码模式项目选择器读取 `GET /api/code/projects`；空列表或读取失败时禁用代码模式。
- `P2-PROJECT-009`：Worker 仓库授权逻辑不包含默认仓库回退清单。

既有项目切换测试已更新为使用完整 `owner/repo` 标识。

**测试类型边界：** 这些测试验证真实源码函数与前端请求契约，但项目列表使用隔离环境变量，不读取线上 Worker Secret；不代表已核验生产环境实际配置了哪些仓库，也不代表对任意仓库执行过真实 GitHub 写操作。

**预览边界：** 本次仅完成动态授权仓库列表和读写准入收口。独立 Pages 预览仍需逐仓库确认部署工作流、Cloudflare Pages 项目和预览 URL 契约；不得因仓库进入 `CODE_REPOS` 就假定它已具备可部署预览。

## 19. 第二阶段：工作台文件读取白名单闭环（P2-READ-001～004）

**目标：** 工作台读取文件必须经过已登录的 Worker API，并由 Worker 的 `CODE_REPOS` 唯一准入规则授权；不允许前端通过独立 MCP 文件读取通道绕过仓库白名单。

**自动化测试：**
- `P2-READ-001`：`CODE_REPOS` 未配置时，文件读取在任何 GitHub 请求前被拒绝。
- `P2-READ-002`：目标仓库不在 `CODE_REPOS` 时，文件读取在任何 GitHub 请求前被拒绝。
- `P2-READ-003`：白名单内文件读取使用指定临时分支 ref，并返回文件 SHA 与内容。
- `P2-READ-004`：工作台 `mcpGet` 通过已登录的 `/api/code/file` 读取；路由先验证登录身份，再调用受 `codeRepoOk` 保护的 `codeGetFile`。

**通过条件：** 四项全部执行并通过；未授权仓库不得触发 GitHub 文件读取；合法读取必须返回 SHA，供后续保存时进行版本一致性校验。

**测试边界：** `P2-READ-001～003` 使用隔离 fetch 模拟验证 Worker 实际读取函数；`P2-READ-004` 核对前端读取入口与 Worker 路由契约。它们不代表线上 Worker Secret、真实 GitHub 令牌或生产环境配置已验收。


## 20. 第二阶段：多项目待处理修改与审核 claim 隔离（P2-PEND-001～007）

**目标：** 同一登录用户在多个 CODE_REPOS 授权仓库中同时存在待处理修改时，待处理记录、Durable Object claim、确认、拒绝、丢弃和清理必须严格按仓库隔离；切换项目不得读取或操作另一个项目的待处理内容。

**实现约束：**
- Durable Object 身份由规范化后的用户 ID 与 owner/repo 共同组成，不允许仅按用户 ID 共用一个待处理记录。
- 每次加载、创建、claim、finish、discard、clear 均必须携带并核验同一个白名单仓库作用域。
- Worker 必须验证待处理记录内的 repo 与当前仓库作用域一致；Durable Object 对跨仓库 claim/finish/discard/clear 请求失败关闭。
- 工作台项目切换时清除旧项目的待处理预览，并重新按新项目加载；确认/丢弃请求必须携带所选项目仓库。
- 不允许通过 KV 旧键或缺少 repo 的请求回退到跨项目共享状态。

**自动化测试：** `tests/code-pending-isolation.test.cjs`：
- `P2-PEND-001`：DO 身份按用户与规范化仓库隔离；不同用户或不同仓库使用不同 DO ID，非白名单仓库无 DO。
- `P2-PEND-002`：同一用户在两个授权项目分别创建待处理记录，读取结果互不覆盖。
- `P2-PEND-003`：对一个仓库创建的待处理记录，不能通过另一个仓库作用域 claim。
- `P2-PEND-004`：项目创建、替换清理和确认流程统一传递仓库作用域。
- `P2-PEND-005`：pending 查询与 force-clear API 必须提供明确仓库作用域。
- `P2-PEND-006`：工作台 UI 发送当前选择仓库，切换项目时刷新待处理预览。
- `P2-PEND-007`：丢弃清理只删除当前用户与当前仓库的 KV 待处理键，不触碰其他项目记录。

**通过条件：** 七项专属测试全部通过，且 `npm test` 与 `npm run build` 成功。任何缺少仓库作用域或仓库不匹配的操作必须拒绝，不得跨项目读取、覆盖或清理。

**测试边界：** Node 测试直接提取 Worker Durable Object 类与辅助函数，使用隔离 storage/fetch 模拟；它证明代码路径的仓库隔离逻辑，不等同于 Cloudflare 已部署 Durable Object 的真实网络并发验收。真实多项目部署仍需在隔离 Worker Preview 上验证，生产配置与生产数据不参与。


## 21. 第二阶段：工作台历史版本与回滚的多项目隔离（P2-HISTORY-001～006）

**目标：** 同一用户在多个 CODE_REPOS 授权仓库中的提交历史、丢弃审计和回滚入口必须按用户与仓库隔离；项目 A 的历史不能显示在项目 B，也不能通过 B 的回滚请求操作 A 的提交。

**实现约束：**
- 历史 KV key 由用户与规范化 owner/repo 共同组成。
- 读取、写入历史必须先验证仓库在 CODE_REPOS 白名单内，并过滤记录 repo。
- 旧版用户级历史迁移时，只把 repo 与当前项目匹配的记录复制到项目级 key；不把其他项目记录带入。
- 历史查询 API 必须要求 repo；回滚请求必须同时提交 repo 与历史记录 ID，并在同一项目作用域内解析记录。
- 工作台历史列表和回滚请求使用当前选中的项目仓库。

**自动化测试：** `tests/code-history-isolation.test.cjs`：
- `P2-HISTORY-001`：历史 key 按用户和规范化仓库隔离。
- `P2-HISTORY-002`：保存一个项目历史时，不写入另一个项目的记录。
- `P2-HISTORY-003`：旧版用户级历史迁移时，仅按当前仓库过滤。
- `P2-HISTORY-004`：非白名单仓库不能读取或保存历史。
- `P2-HISTORY-005`：前端历史查询与回滚请求均携带当前仓库。
- `P2-HISTORY-006`：兼容旧三参数历史写入调用时，从记录中推导仓库，并仍然执行白名单与仓库过滤。

**通过条件：** 六项专属测试全部通过；`npm test` 与 `npm run build` 成功。

**测试边界：** 历史 KV 使用隔离模拟；不读取或修改生产用户历史。迁移逻辑只复制匹配当前仓库的记录，旧 key 保留供其他授权仓库后续迁移，不会由某一项目的清理操作删除。


## 22. 第二阶段：项目聊天记忆的多项目隔离（P2-MEM-001～007）

**目标：** 同一用户在不同 CODE_REPOS 仓库中的代码助手记忆必须彼此隔离；项目 A 的用户上下文、AI 回复和确认记录不得注入项目 B 的模型提示词。

**实现约束：**
- 记忆 KV key 同时包含用户标识和规范化 owner/repo。
- 记忆读取、追加与保存均验证仓库属于 CODE_REPOS 白名单。
- 代码助手按本次解析出的目标仓库读取和写入记忆；未指定仓库时只使用当前允许的默认项目。
- 每个项目独立保留最近 20 条记忆。
- 项目聊天记忆不得复用工作台提交历史的共享 KV key。

**自动化测试：** `tests/code-memory-isolation.test.cjs`：
- `P2-MEM-001`：记忆 key 按用户和规范化仓库隔离。
- `P2-MEM-002`：项目 A 的记忆不会注入项目 B 的模型提示词。
- `P2-MEM-003`：同一仓库内不同用户的记忆也彼此隔离。
- `P2-MEM-004`：CODE_REPOS 白名单外的仓库不能读取或写入记忆。
- `P2-MEM-005`：每个仓库独立保留最新 20 条记忆。
- `P2-MEM-006`：代码助手确认、用户输入和 AI 回复记忆均写入解析后的目标仓库。
- `P2-MEM-007`：项目聊天记忆不再读取或写入工作台共享历史 key。

**通过条件：** 七项专属测试全部通过；完整测试集与构建成功。

**测试边界：** 使用隔离 KV 模拟验证跨项目、跨用户隔离；不读取生产用户记忆，不写入生产 KV。


## 23. 当前推进记录（2026-11-29）

### 最近一次真实 CI 验证

- PR：[#175](https://github.com/tianxin1300/openmanus-gateway/pull/175)，Draft / Open，目标分支 `code/permission-boundaries-20261129`，工作分支 `code/task-lifecycle-20261130`。
- 验证提交：`a4bbae2685d7711f7360aee76cd96ef6c739ec08`。
- Actions：`test-project #1485`，Run ID `46313537763`。
- Node TAP：357 tests，357 pass，0 fail，0 skipped。
- Build checks：通过。
- Playwright：Chromium · iPhone 13/13；WebKit · iPhone 13/13；WebKit · iPhone 13 Pro 13/13；WebKit · iPad 9th generation 13/13。
- GitHub branch / PR lifecycle E2E：通过；Workbench merge transaction GitHub API E2E：通过。
- 浏览器缓存步骤成功；此记录不要求重新安装或重复下载已有浏览器缓存。
- 本次 CI 证明该提交在上述自动化测试和隔离 Preview 检查中通过；不代表已合并或已部署生产。

### 失败修复闭环核对

此前相邻失败运行暴露的测试隔离问题（测试沙箱缺少 `codeRunnerLockCall`、`CODE_PROJECT_CONTEXT_PATH`）以及项目全景测试夹具不一致，已在后续提交修正；#1485 原始日志中 `P2-CONTEXT-001`、Actions retry、`ACCEPTANCE RETRY-ROLLBACK-01` 均为 `ok`。因此这些旧失败不应再次重复提交修复。

### PR 范围与阶段边界

- 当前 PR #175 的 GitHub 元数据显示 16 个变更文件、99 个 commits；PR 描述目前写的是第 10 项的三文件最小增量。两者范围描述不一致，必须在后续阶段审查中逐文件核对，不能将整条 PR 自动视为仅包含第 10 项。
- 第 10 项任务生命周期元数据测试已随 #1485 通过；远端取消与中断恢复的真实运行行为仍不能仅凭模拟测试宣称已完成。
- 本次没有合并 PR、没有部署生产，也没有修改 `codeRetryRun` 或冻结工作流。
- 尚未完成：14 项目标的逐项源码盘点、PR #175 的 16 文件归属核验，以及尚无专属测试/真实 Preview 证据的功能验收。未完成项不得标记为通过。
- 后续推进原则：先对照仓库现有实现和本文件的验收映射查缺补漏；只修复有证据的缺陷；每次修复关联具体测试与验证 run；禁止为追求绿灯删除、跳过或弱化测试。


## 24. PR #175 变更范围复核（2026-11-30）

本节按 GitHub PR 文件清单复核，不把 PR 描述当作实际变更清单。

### 16 个变更文件的归属

| 文件 | 实际归属 | 复核边界 |
|---|---|---|
| `worker.js` | 个人偏好、任务运行索引/阶段映射、取消/刷新/重试、自动修复上下文、CodeRunnerDO 状态汇总 | 同一文件包含多个目标，不能整体归为第 10 项；取消与重试远端并发语义不能仅凭静态断言验收 |
| `frontend/index.html` | 工作台/任务生命周期界面接线 | 需结合 UI 测试和真实预览验收，不将 Node 静态契约等同手机实测 |
| `tests/code-auto-debug.test.cjs` | 项目全景、自动调试静态契约 | 沙箱提取 Worker 函数；不等于真实 GitHub Actions/Cloudflare 运行 |
| `tests/code-auto-debug-runtime.test.cjs` | 自动调试状态机运行测试 | GitHub API、KV 等由测试替身模拟 |
| `tests/code-auto-debug-cloudflare-e2e.mjs` | Cloudflare 隔离 Worker E2E 脚本 | 只有对应 workflow run 成功才可记为真实 Preview E2E 通过 |
| `tests/code-auto-debug-e2e-wrapper.mjs` | Cloudflare E2E Worker 导出包装 | 属于 E2E 支撑，不是独立产品功能 |
| `.github/workflows/code-auto-debug-cloudflare-e2e.yml` | Cloudflare E2E 自动化流程 | 需单独核对触发记录与真实执行结果 |
| `tests/code-user-preferences.test.cjs` | 个人偏好/项目风格隔离与兼容测试 | 当前包含 9 项偏好测试；KV 为内存替身 |
| `tests/code-run-index-isolation.test.cjs` | 任务运行索引隔离与状态摘要测试 | 需区分索引模拟与远端 Actions 状态真实性 |
| `tests/code-mode-providers.test.cjs` | 既有 Actions 重试行为回归 | #1485 已通过，不重复修复已通过断言 |
| `tests/code-permission-guard.test.cjs` | 权限/运行锁回归测试 | #1485 已通过，不把旧失败当成当前失败 |
| `tests/workbench-acceptance.test.cjs` | 工作台验收回归 | #1485 已通过；测试通过不替代设备手工验收 |
| `tests/workbench-ui.spec.cjs` | 移动端工作台 UI | #1485 四套浏览器/设备各 13 项通过 |
| `ACCEPTANCE.md` | 验收证据与阶段记录 | 本节为范围盘点记录 |
| `.github/workflows/test-project.yml` | 测试、构建、浏览器缓存及 E2E 编排 | 浏览器缓存已命中；不得重复安装已有浏览器 |
| `.github/workflows/deploy-branch-preview.yml` | 独立分支预览部署流程 | 变更涉及预览基础设施，不等于已部署生产 |

### 当前证据与明确缺口

- 代码祖先提交 `a4bbae2685d7711f7360aee76cd96ef6c739ec08` 的 `test-project #1485`（Run ID `46313537763`）已记录 357/357 Node 测试通过、构建通过，以及四套 Playwright 各 13/13 通过。文档提交 `f8c879c19db5a8419097106a977c2e75d5e2f318` 未触发新的 workflow run；不得把 #1485 说成验证了文档提交本身。
- 项目偏好测试明确覆盖个人偏好跨项目共享、项目风格按仓库隔离、清空个人偏好和旧键兼容；测试使用内存 KV，不代表生产 KV 迁移已验收。
- 自动调试测试覆盖项目全景生成、修复次数上限、失败分支回滚、匹配 Check Run 诊断和真实 Worker E2E 工作流契约；其中多数 Node 测试使用隔离 VM/KV/GitHub API 替身。真实 Cloudflare E2E 必须以独立 workflow run 为证。
- 此处此前识别的 codeCancelRun 并发取消风险已在第 25 节修复：按用户/仓库/run_id 使用独立操作锁，锁内重新读取记录，并在 finally 释放锁；新增 RUN-LIFECYCLE-22 覆盖并发取消。
- 并行子任务重试此前复用父任务 request_id，导致相同 ID 的幂等 claim 可能允许并发请求同时通过；已改为每次操作独立 token，并使用独立的 per-run retry 锁，避免与全局并行部署锁冲突。新增 RUN-LIFECYCLE-20/21 覆盖并发重复触发和异常释放。
- PR 描述与 16 文件实际范围不一致；本次完成了文件归属盘点，但尚未重写 PR 描述或改变 PR 状态。

### 下一步验收原则

1. 以 14 项目标为主索引，将每项拆成“源码入口、专属测试、真实预览/设备证据、未覆盖项”，不按 PR 文件数量推断完成度。
2. 对项目全景提取、自动修复、偏好存储和手机编辑等非第 10 项目标继续查缺补漏；只在确认真实实现缺陷后提交最小补丁。
3. 第 10 项本轮已针对取消与并行重试的真实并发漏洞完成最小修复；Run #1495 同一代码 SHA 的完整 CI 已通过，后续仅在出现可复现回归或新漏洞时重新打开。
4. 任何新修复先跑针对性测试，再按必要性跑完整验证；不重复安装浏览器、不盲目重跑已通过工作流。
5. 每次新增验证记录提交 SHA、Run ID、实际通过/失败数量和测试类型；模拟结果与真实 GitHub/Cloudflare/设备验收分开记录。


## 25. 第10项并发漏洞修复（2026-11-30）

本次针对可复现的并发风险重新打开第10项，仅修复任务取消/重试的操作锁边界：

- 并行 Pages/Worker 子任务重试此前复用父任务 request_id。CodeRunnerDO 对相同 request_id 的 claim 按幂等成功处理，因此两个并发重试可能同时通过锁并重复调用 GitHub rerun-failed-jobs。现改为每次重试使用独立操作 token，获得锁后重新读取 KV 权威状态，并在 finally 中释放锁。
- 单任务/并行任务取消此前在读取记录后才写入 cancel_requested_at；并发请求可能同时读到未取消状态并重复调用 GitHub cancel。现按用户、仓库、run_id 使用独立 Durable Object 锁，锁内重新读取记录，finally 释放锁；不占用并行部署的全局运行锁。
- 新增 RUN-LIFECYCLE-20：并行子任务并发重试只允许一个 GitHub rerun 请求。
- 新增 RUN-LIFECYCLE-21：GitHub 已接受重试但本地持久化异常时，操作锁仍释放。
- 新增 RUN-LIFECYCLE-22：并发取消请求只允许一个 GitHub cancel 请求。

代码提交：
- 并行重试锁修复：dcf89257dff67f73ca220c01861faac4b2456de0
- 取消操作串行化：b7cbe45ee2914bffc1588f2302d3777c1abf3793
- 并行重试锁与全局部署锁隔离：96d7cd39d3832d15eee4269a859a1a7417a2c05a
- 并行重试并发/异常清理测试：5b15685b1ff474837dee6d6949f544f18f9dc738
- 并发取消测试及测试夹具：ec41d98e9ff36d7643e0ec26965e05c27dbc3bf9

验收状态：已通过同一代码 SHA `96d7cd39d3832d15eee4269a859a1a7417a2c05a` 的完整 CI。`test-project #1495`（Run ID `46317959820`）：Node TAP 360/360 通过、0 失败；Build 通过；Chromium · iPhone 14、WebKit · iPhone 14、WebKit · iPhone 13 Pro、WebKit · iPad 9th generation 各 13/13 通过；GitHub branch/PR lifecycle E2E 与 Workbench merge transaction GitHub API E2E 均通过。独立 Preview `deploy-branch-preview #247`（Run ID `46318012680`）测试、构建、部署、curl HTTP 200 与 Playwright 打开检查均通过。Playwright 浏览器缓存命中，日志明确显示浏览器二进制下载跳过。\n\n**第10项状态：冻结。** 后续不再进行重复实现或常规重构；只有出现可复现的状态错误、取消/重试竞态、安全漏洞或回归测试失败，才重新打开第10项。未合并 PR、未部署生产。

## 26. 2026-11-30 推进记录补记：第10项冻结与后续失败核查

### 第10项冻结边界

- 第10项（任务状态、阶段、取消/重试生命周期）沿用第25节冻结结论；本补记不把后续安全审查重新归入第10项，也不新增第10项功能或重复执行其专项验收。
- 2026-11-30 后续提交中，历史回滚受保护路径校验、Diff 敏感文件内容脱敏、重命名前后路径保护，归属第8项 Diff/回滚安全与第9项权限边界；不得记为第10项进度。
- PR #175 为 Draft / Open 仅是 PR 流程状态，不构成排除其功能素材的理由。其当前 head/base 和逐文件独有差异以文末第30节校准记录为准；已覆盖部分不重复搬运，main 缺失的独有功能仍需提取、验证并整合。

### 最新真实 CI 结果（失败，不得标记通过）

- Workflow：`test-project #1505`，Run ID `46319846881`，对应上述 HEAD。
- Job ID：`141525182224`；`Execute tests` 失败。
- Node TAP：308 项，305 pass、3 fail、0 skipped；构建/其他步骤状态不能覆盖测试失败结论。
- 已从该 Job 日志确认的首个明确错误：`tests/workbench-acceptance.test.cjs:1787` 存在非法正则表达式，Node.js 报 `SyntaxError: Invalid regular expression flags`，导致该测试文件无法加载。日志中的表达式为 `/secret-value|\\\\.env\\\\.production|secrets\\\\/service\\\\.json/`；需要在统一检查测试源码与夹具后修正转义，不得删除或弱化安全断言。
- 该次失败不能归咎于第10项，也不能声称第8/9项已通过验收。修复前不重跑整套工作流；先整体核对受保护路径、Diff 脱敏、rename 两端校验及其测试，再一次性修复并提交。
- Run #1503（Run ID `46319731078`）此前也失败；其失败原因尚未在本补记中完成日志核实，不作推断。

### 防止重复消耗 CI 的执行约束

1. 第10项不是冻结项。其所有 PR/分支（包括标记为 Draft、冻结或历史暂停的素材）都必须参与差异审计、查缺补漏、测试和功能整合。已在 main 验收通过的具体功能/测试只做去重，不重复实现；发现 main 缺失的独有功能、未覆盖入口、真实缺陷或测试缺口，必须继续补充、验证。不得以“第10项已做过”或“分支冻结”为由跳过素材。
2. 同一安全问题的源码、测试夹具、静态断言和文档必须先整体核对，再作为一个修复批次提交；禁止逐文件拆成多次提交触发重复 CI。
3. 失败后先读失败 Job 日志，确认具体测试名、文件、行号和实际错误；不得盲目重跑或重复提交尚未修正的文件。
4. 本节记录的是失败事实和待修复项，不是验收通过声明。只有修复后同一代码 SHA 的验证结果全部通过，才能更新对应第8/9项状态。


## 15. 任务身份与工作流任务链（TASK-LINEAGE / TASK-WORKFLOW）

### TASK-LINEAGE-01～12 — 对话、代码修改与工作台任务身份连续性

自动化测试：tests/task-id-lineage.test.cjs。

覆盖：对话任务在模型执行前生成稳定 task_id，编辑消息生成新 ID；pending、确认、提交历史沿用同一 ID；临时分支创建/保存/审核/合并/预览/丢弃和审计事件绑定任务身份；verify/deploy/both 及 Pages/Worker 子任务共享 task_id，且与 request_id 分离。

通过条件：12 项专属测试全部通过；错配任务不得执行工作台写操作。

### TASK-WORKFLOW-01～11 — 工作流上下文与子任务关联

自动化测试：tests/task-id-workflow-context.test.cjs。

覆盖：task- 前缀与格式校验、repo 授权检查；活动分支缺失/错配 task_id 在 dispatch 前拒绝；匹配 ID 原样保留；legacy branch 安全补链；verify/deploy/both 共用 codeWorkflowContext；both 路由转发 repo/ref/task_id；前端同时启动请求携带当前工作台 task ID；父/子 run 与 durable task record 关联；GET /api/code/tasks 按登录用户、授权项目和 task_id 读取任务并刷新 Pages Preview 状态；生产部署入口固定 main。

通过条件：11 项专属测试全部通过；错配时不得触发 GitHub Actions dispatch。

**当前验证边界：** test-project Run 46489267254（代码 SHA fcdf89eab93d273b5dacf7f9c092013d8476d923）的 Node TAP 为 406/406、0 fail、0 skipped，Build checks 成功。该次 push 未执行 Pages Preview、Playwright 或真实 Cloudflare Runtime E2E；这些仍为未验收项。


## 27. Worker Preview 的任务 API 认证与隔离检查（2026-11-30）

### 本次查缺补漏
- 对照 PR #175（HEAD `a2996734`）与 main：#175 当前分支相对 main 已落后 107 commits，没有需要再次搬运的独有提交；PR 保持 Draft，不解冻、不合并。
- 对照 PR #210（HEAD `af065a30`）：任务 ID、任务记录、工作流上下文、子任务 run 关联和任务查询 API 的核心实现已经在 main；不重复复制 Worker/frontend。PR #210 保持 Draft，不合并。
- 找到一处仍缺少的真实验收：main 的 `deploy-worker-preview.yml` 只检查 Worker Preview 首页 HTTP 200，没有验证 `/api/code/tasks` 的认证与用户/仓库隔离；预览配置也没有显式设置该预览唯一授权的 `CODE_REPOS`。
- 已在 main 的独立 Worker Preview 工作流中补齐：预览配置将 `CODE_REPOS` 限定为输入仓库；在本次独立 KV namespace 内写入两个短期随机测试 token 和一个 `task-` 任务记录；部署后要求任务 API 正常用户 HTTP 200、跨用户 HTTP 404、未授权仓库 HTTP 403、匿名 HTTP 401，全部通过才会标记 Preview deployment ready。
- 测试 token 只写入临时预览 KV，使用 GitHub Actions mask；不写入生产 KV、不使用生产 Worker、不部署生产。

### 代码与验证证据
- 主要提交：`7f874f0ac9da062c44e049e0826e6da7484ac2d8`（加入预览任务 API 检查）；`32d98cde173acfa2ffdf13f5ada2e18831f00882`（修正 shell 换行转义）；`3b050c730ee7e636211a3f416f828a7cfbaa38e5`（修正静态测试的换行解析）。
- 新增 `tests/deploy-worker-preview-task-api.test.cjs`，4 项静态契约检查覆盖预览 repo scope、隔离 KV fixture、四种 API 身份响应以及 shell/GITHUB_ENV 换行边界。
- 最新完整 Node/Build 验证：`test-project` Run ID `46497023573`，测试代码 SHA `3b050c730ee7e636211a3f416f828a7cfbaa38e5`；Node TAP 616/616 pass、0 fail、0 skipped；Build checks success。
- 同一 run 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped。新增的 Worker Preview 真实 API smoke test 尚未执行，因为 `deploy-worker-preview.yml` 是受控的 workflow_dispatch 流程；静态契约通过不能替代真实 Worker Preview 验收。
- 本次没有生产部署。上一中间提交 Run `46496779236` 的 615 pass / 1 fail 是新测试把换行符当作字面反斜线解析，已在后续提交修正；没有删除或弱化断言。

### 后续动作
1. 在具备受控 Cloudflare Secret 的手动触发条件下运行独立 Worker Preview create，核验四种真实 HTTP 状态；完成后按 deployment metadata 删除 Preview 与专用 KV，并验证资源已消失。
2. 继续审计其他 PR 的独有功能，不再重复整合 #175/#210 已存在于 main 的任务链。
3. 每次推进都区分静态测试、Node 模拟、真实 Cloudflare Runtime、Preview、移动设备验收；未执行项不得标记通过。


## 28. 真实 Runtime task lineage 与 110 项工作台矩阵（2026-11-30）

### task_id 真实运行链
- main 的 Worker 在真实分支创建时生成 `task-` 格式 task_id。Runtime E2E 不再自造 ID，而是读取 `branch/create` 返回的 `created.task_id`。
- Runtime E2E helper 在同一活动分支的重复 create、merge、discard 请求中读取当前分支记录并自动转发 task_id；测试断言重复 create 不改变 ID，merge 返回同一 ID，随后 `GET /api/code/tasks` 能读取 `stage=committed` 和 `committed` 事件。
- 保留隔离 E2E Worker 的专用 secret 门禁；其 KV 历史检查只访问本次临时 Worker 专用 KV，不访问生产 KV。

### 110 项真实 Cloudflare Runtime 矩阵
- main 新增 `tests/workbench-live-unique-cases.mjs`，由 `workbench-cloudflare-e2e.mjs` 调用四个独立套件：Online 30、Race 20、Recovery 15、Project-name 25；另有 20 个安全/权限场景，总计 110 项真实 HTTP/DO/KV/GitHub 场景。
- 新增 `tests/workbench-live-e2e-contract.test.cjs`，验证矩阵套件、危险写操作确认参数、E2E DO/KV 路由 secret 门禁、手动触发和清理、main SHA 不变及临时分支清理契约。
- 当前 Cloudflare Runtime workflow 保持 `workflow_dispatch` 手动触发；矩阵的 110 项真实场景尚未实际运行。Node 静态契约通过不能替代真实 Worker/DO/KV/GitHub E2E。

### 最新验证
- task-lineage Runtime E2E 适配与矩阵静态契约修复提交：`6e70e9d966fc0029df1d0861276b4180151c8b3b`、`f95ac6939e033280c3da1953dcd1acf985d7951a`。
- 最新 test-project Run `46498528673`，代码 SHA `f95ac6939e033280c3da1953dcd1acf985d7951a`：Node TAP 624/624 pass、0 fail、0 skipped；Build checks success。
- Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；手动 Cloudflare Runtime 110 项矩阵未运行。
- 中间 Run `46497874893` 为 619 pass / 5 fail：3 项旧 task-lineage 静态断言未适配运行脚本的自动 task_id 继承；2 项矩阵契约断言错误假定项目用例有静态 ID 列表和不存在的 workflow 字段。现已改为检查 Worker 返回 task ID、自动继承逻辑、动态项目用例和实际工作流资源变量，没有删除 110 项 live cases。
- 本次没有生产部署。

### 后续
1. 在受控手动触发中运行 `workbench-cloudflare-e2e.yml`，取得 110 项真实场景的逐项结果，并核对临时 Worker、KV、DO、GitHub refs 全部清理。
2. 继续按功能差异审计其他 PR；不重复整合 main 已有的 #111/#175/#210 task lineage。

## 29. 真实 Cloudflare Runtime 110/110 验收完成（2026-11-30）

### 本批代码与 CI
- `tests/workbench-cloudflare-e2e.mjs` 与 `tests/workbench-live-unique-cases.mjs` 的真实运行脚本已按当前任务安全契约修正：破坏性 discard 显式传 `confirm_delete` 和当前分支 `task_id`；恢复套件复用同一安全清理 helper；项目名称矩阵清理也绑定当前 task_id。
- `WB3-ONLINE-005` 改用仓库实际存在的 `package.json`，不再假设仓库存在 `README.md`。
- `tests/workbench-cloudflare-task-lineage.test.cjs` 同步更新，静态断言现在检查清理调用同时携带确认参数和 task_id。
- 质量门禁从 PR #144 的素材提取 `tests/workflow-trigger-contract.test.cjs`，防止 `test-project.yml` 重复声明 `workflow_dispatch`。提交 `e8df2d36`。
- 运行 `46504828410`（代码 SHA `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`）：Node TAP **664/664 pass、0 fail、0 skipped**；Build checks success。Push 触发下 Pages Preview、Playwright、GitHub lifecycle E2E 和 Workbench merge E2E 均 skipped，不计为通过。
- 运行脚本修复提交：`5523397ed65c0b85d7d69edf1d4be4e3920be465`；静态契约更新提交：`c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。

### 真实 L4 Runtime 结果
- 运行 `46505108217`，工作流 head/main SHA `01b0f83084d8f0dc696e647b26478e0146433ade`，最终 conclusion success。
- **110/110 个真实 L4 场景通过，0 failed，0 not attempted**：Online 30、Security 20、Race 20、Recovery 15、Project-name 25。
- 覆盖真实 Worker HTTP 路由、SQLite Durable Object 锁竞争/续租/释放、KV 分支与历史记录、GitHub 临时分支创建/合并/清理。
- 真实测试产生的合并提交 `0600f8f5621e7986d20811031a14f1a67ba82a60` 位于一次性 E2E 目标分支，不是 main。
- 日志明确验证 main 在运行前后保持同一 SHA `01b0f83084d8f0dc696e647b26478e0146433ade`；临时 Worker、DO 类、KV namespace 和本次临时 GitHub refs 清理成功。
- 中间运行 `46503554296` 的 46 项失败是 E2E 测试清理漏传确认参数/task_id 导致活动分支残留，并且一个文件样本不存在；没有通过放宽权限或删除断言来修复。
- 重试 `46504967709` 在 Cloudflare KV namespace 创建阶段收到 HTTP 404，未进入 Worker 部署；清理步骤确认未创建临时资源。随后 `46505108217` 成功完成全量矩阵。
- 本批没有生产 Worker 部署或生产 Pages 发布。

### 分支素材去重结论
- #175/#210/#111/#114 的 task_id/task lineage 部分核心已在 main；这只代表对应功能不重复搬运，不代表这些 PR 的其他差异被排除。所有 PR（包括 Draft/冻结项）仍须逐文件审计其 main 缺失的独有功能。
- #148/#153/#157/#165/#167/#170 当前 head 相对 main 没有独有提交，不重复搬运。
- #141/#144 的项目概览与自动修复能力已在 main；#144 仅有一项 main 缺失的 workflow trigger contract test，本批已提取。
- #136 的 541-case 计划文档与旧移动预览测试不直接移植：旧 Playwright spec 使用 main 当前不存在的选择器（如 `#wb-open`、`#wb-preview`、`#wb-prev-refresh`、`#wb-runlogs-tab`），其独立浏览器 workflow 与现有 `test-project` 预览/Playwright 链重复；main 现有 13 项功能型 UI 测试及 110 项真实 L4 矩阵保留。
- #132 分支带有 SearXNG 相关 UI 痕迹；main 已通过现有 `runConnectors(["searchpool"])` 使用 Search Pool，不再引入 SearXNG。
- 发现一个历史取消运行遗留分支：`e2e-workbench-runtime-46208325955`（来源 run `46208325955`，状态 cancelled，无 PR 引用）。本次新运行没有遗留 refs；当前 GitHub connector 没有删除 ref 的写操作，旧分支仍需通过有权限的 GitHub 删除操作清理。

### 仍未验收
- 本次 Node/Build 成功不代表 Pages Preview 或 iPhone/iPad Playwright 成功；它们在 push 触发时 skipped。
- 没有进行实体 iPhone/iPad 操作，也没有生产部署。
- 下一步先处理上述历史 E2E 遗留 ref 的安全清理，再继续审计尚有独有提交的 PR 素材；每次只提取 main 缺少且依赖完整的功能单元。

### 文档同步说明
- 当前 main HEAD 为 docs-only commit `bfae4ce719cf02ef8f1302d3d79d22d9a24e7dd6`，仅修改本文件、`PROJECT-HANDOFF-2026-11-30.md`、`PROJECT-MEMORY.md` 三份记录；不改变 Worker、前端或测试代码。
- 真实 Runtime 验收所用代码 HEAD 仍是 `01b0f83084d8f0dc696e647b26478e0146433ade`；Node/Build 验收代码 SHA 为 `c037910c6dcd2000ea9f704cc1e90fb9a9d7f21a`。


## 30. 2026-12-01 当前状态校准：所有 PR 均作为功能素材

> 本节优先于本文档此前任何将 Draft/冻结 PR 描述为“不参与整合”或“不能合并”的旧表述。PR 状态只代表协作/审查状态，不代表功能价值或整合资格。

### 当前 GitHub 状态（读取时间：2026-12-01）
- main ref：`ea9f4f267e630bfde088df7a527c8076875c49a8`。
- 当前开放 PR：20 个，全部 Draft（PR #203 已因功能完全重复而关闭）。Draft 不能作为跳过审查的理由，也不能直接等同于可整包合并。
- 开放 PR 清单（编号 / 分支）：#210 `integration/task-id-lineage-consolidation-20261130`；#175 `code/task-lifecycle-20261130`；#170 `code/permission-boundaries-20261129`；#167 `code/workbench-permission-guards-20261129`；#165 `code/workbench-undo-safety-20261129`；#157 `code/mobile-workbench-quick-actions-20261129`；#155 `code/editor-ai-completion-20261129`；#153 `code/workbench-user-preferences-20261129`；#150 `code/mobile-workbench-edit-run-20261129`；#148 `code/chat-work-integration-20261129`；#144 `code/auto-debug-item2-20261129`；#141 `code/project-overview-20261129`；#136 `code/workbench-541-expansion-20261129`；#133 `code/workbench-behavior-tests-20261129`；#132 `feat/searxng-web-search-evidence-20261129`；#111 `code/unified-task-id-lifecycle-phase2-20261129`；#106 `code/phase2-acceptance-matrix-20261129`；#102 `code/run-index-repo-isolation-20261129`；#69 `code/dynamic-project-registry-preview-phase2-20261128`；#61 `code/workbench-acceptance-phase1-20261128`。

### 对 PR #175 的正确处理
- PR #175 当前为 Open + Draft，head `a2996734d732ea1fb00b74645274ae0741444d7f`，base 为 `code/permission-boundaries-20261129`。它的 18 个改动文件全部属于功能素材审计范围。
- 当前 main 的 `worker.js` 已存在 `codeTaskPhase`、`codeCancelRun`、`codeRefreshRun`、`codePersistRun`、`codeRunIndexSummary` 等任务阶段/取消/刷新/持久化逻辑；main 的 `tests/code-run-index-isolation.test.cjs` 已包含 RUN-LIFECYCLE-01～22 对应测试标识。这证明部分核心实现已在 main，不能据此推断 PR #175 的 18 个文件全部没有独有价值。
- 继续审计必须以 PR 的真实 base/head 和逐文件 patch 为准：把已存在的功能标记为“已覆盖”；把 main 缺少的独有功能、测试、修复或文档契约列出，检查依赖和安全边界后提取。若提取后的功能通过验证，就整合进 main；不因 Draft/冻结而排除。
- 不要求用户解冻 PR #175，也不把“保持 PR 原状态”误写成“不整合其功能”。是否整支合并与是否提取其功能是两件事；优先做可验证的功能级整合，避免把堆叠分支历史整体覆盖到 main。

### 后续统一执行规则
1. 21 个开放 PR 全部进入素材审计队列；关闭、冻结、Draft PR 以及已合并 PR 的历史差异，也按需用于查漏，不预设排除名单。
2. 每个 PR 先确认 base/head SHA，再读取完整 changed files / patch；对照 main 的实际代码、测试和工作流，建立“已覆盖 / 独有可整合 / 依赖未满足 / 重复 / 有风险”结论。
3. 先处理依赖链底层和可独立验证的功能；不得仅凭旧交接记录中的“已覆盖”标签跳过当前代码核验。
4. 每次功能整合必须对应代码提交和真实验证；Node、Build、Preview、Playwright、Cloudflare Runtime 分开记录，skipped 不算通过。
5. 第10项不重复造轮子，但其 PR 素材仍参与全局查重和功能补缺；只有发现 main 缺失的独有功能，或出现可复现缺陷，才作针对性修改。
6. 不做生产部署，除非用户另行明确授权。

### 当前工作状态
- 本次完成的是事实源校准与规则纠偏，尚未提交任何 PR #175 的新代码增量，也未声称 21 个 PR 已完成审计或整合。
- 最近一次读取到的 Actions：test-project Run `46506876175` success（head SHA `2d4e3c766d7d6c92fdc433cfb0654e1c2250a82b`）。该 run 的测试数量及各 skipped 步骤须以其 job 日志为准；不能仅凭 workflow conclusion 宣称全部端到端验收通过。
- 本节记录时 main ref 为 `ea9f4f267e630bfde088df7a527c8076875c49a8`；如 main 再前进，下一次工作必须重新读取 main ref 和 PR head，不沿用本节 SHA。


## 31. PR #203 去重关闭与文档提交验证（2026-12-01）

### PR #203 的功能级查重结果
- PR #203 原本改动 5 个文件：`worker.js`、`frontend/index.html`、`package.json`、`tests/automation-token.test.cjs`、`PROJECT-MEMORY.md`。
- 与当前 main 逐文件核对：main 已有相同的 `/api/automation-token` GET/POST/DELETE 管理路由、`omcron_` Bearer 认证范围限制、个人中心生成/复制/撤销 UI、专用 Preview Worker host 限定；`tests/automation-token.test.cjs` 与 PR 分支 blob SHA 完全相同；main 的 `package.json` 已用 `node --test tests/*.test.cjs` 覆盖该测试。
- 因此 PR #203 的功能增量已经全部在 main，分支没有需要再次搬运的独有功能。PR 分支相对当时 main 落后 776 commits，且其旧 PROJECT-MEMORY 修改会带回过期的项目状态，不应整包合并。
- 已将 PR #203 关闭为未合并的重复项（closed，merged=false）。这是去重清理，不是丢弃功能；长期自动化令牌功能仍保留在 main。

### 文档提交的真实验证
- 文档纠偏提交：`6d56b68707926e2dc84cf893b17e7892234ccfa1`。
- 对应 test-project Run `46520220977`：Node TAP **664/664 pass、0 fail、0 skipped**；Build checks success。
- 同一 push 的 Pages Preview、Playwright（iPhone/iPad）、GitHub lifecycle E2E、Workbench merge E2E 均 skipped；不得将其描述为端到端通过。diag-report Run `46520221030` success。
- 本次没有改动 Worker/前端功能代码，没有生产部署。

### PR 队列校准
- PR #203 已从开放队列移出，关闭原因是其全部功能增量已存在于 main。
- 当前开放 PR 数量由 21 降为 20；其余开放 PR 仍全部作为素材，不能因 Draft/冻结而排除。


## 32. 2026-12-01 06:42 UTC+8：真实 PR 状态快照与 PR #213 验收阻断

### GitHub 实时事实
- main base SHA（从 PR #213 base 读取）：`8cc5c063f2955a1d74b5a24dc486deaed86c18fb`。
- GitHub REST pulls state=all/per_page=100 本次返回 100 条 PR；当前 Open 20 条，Closed 80 条。以下表格逐条记录本次 API 返回的 PR，不将关闭状态误认为已合并。
- Open：#213 `workbench/task-manifest-20261201` (Draft)、#102 `code/run-index-repo-isolation-20261129` (Draft)、#144 `code/auto-debug-item2-20261129` (Draft)、#61 `code/workbench-acceptance-phase1-20261128` (Draft)、#141 `code/project-overview-20261129` (Draft)、#132 `feat/searxng-web-search-evidence-20261129` (Draft)、#136 `code/workbench-541-expansion-20261129` (Draft)、#210 `integration/task-id-lineage-consolidation-20261130` (Draft)、#69 `code/dynamic-project-registry-preview-phase2-20261128` (Draft)、#111 `code/unified-task-id-lifecycle-phase2-20261129` (Draft)、#175 `code/task-lifecycle-20261130` (Draft)、#155 `code/editor-ai-completion-20261129` (Draft)、#153 `code/workbench-user-preferences-20261129` (Draft)、#170 `code/permission-boundaries-20261129` (Draft)、#167 `code/workbench-permission-guards-20261129` (Draft)、#165 `code/workbench-undo-safety-20261129` (Draft)、#157 `code/mobile-workbench-quick-actions-20261129` (Draft)、#150 `code/mobile-workbench-edit-run-20261129` (Draft)、#148 `code/chat-work-integration-20261129` (Draft)、#133 `code/workbench-behavior-tests-20261129` (Draft)。
- 已合并（merged_at 非空）：#77、#208、#32、#105、#82、#58、#59。
- Closed 但未合并：#203、#114、#212、#211、#60、#67、#209、#207、#206、#205、#204、#65、#202、#201、#200、#199、#198、#197、#196、#195、#194、#193、#192、#191、#190、#189、#188、#187、#186、#185、#184、#183、#182、#181、#180、#179、#178、#177、#176、#174、#173、#172、#171、#169、#168、#166、#164、#163、#162、#161、#160、#159、#158、#156、#154、#149、#152、#151、#147、#146、#145、#143、#142、#140、#139、#138、#137、#135、#134、#130、#126、#129、#128。

| PR | GitHub 状态 | head 分支 | base 分支 | head SHA |
|---|---|---|---|---|
| #213 | open / Draft | workbench/task-manifest-20261201 | main | e3ccf5bf937d |
| #203 | closed / Draft | integration/pr60-automation-token-20261130 | main | 92503a74c1f3 |
| #77 | closed / merged | automation/dispatch-relay-20261128 | main | fdcfd8d2f9e4 |
| #102 | open / Draft | code/run-index-repo-isolation-20261129 | code/dynamic-project-registry-preview-phase2-20261128 | 74422984bff9 |
| #114 | closed / Draft | code/task-id-lineage-phase2-20261129 | code/run-index-repo-isolation-20261129 | f0f74a730c17 |
| #144 | open / Draft | code/auto-debug-item2-20261129 | code/project-overview-20261129 | f8794b3fd65d |
| #61 | open / Draft | code/workbench-acceptance-phase1-20261128 | main | 215d2fbd6e58 |
| #141 | open / Draft | code/project-overview-20261129 | code/run-index-repo-isolation-20261129 | 32887ca90a5a |
| #208 | closed / merged / Draft | integration/workbench-stack-main-20261130 | main | 2b1aff9202b8 |
| #32 | closed / merged / Draft | code/workbench-git-workflow-20261127-0920 | main | c154faec9526 |
| #132 | open / Draft | feat/searxng-web-search-evidence-20261129 | main | abe57e5505a3 |
| #136 | open / Draft | code/workbench-541-expansion-20261129 | code/workbench-behavior-tests-20261129 | 19320c7cd4fe |
| #210 | open / Draft | integration/task-id-lineage-consolidation-20261130 | code/unified-task-id-lifecycle-phase2-20261129 | af065a30e5f6 |
| #212 | closed | e2e/workbench-46456884398-2-head | e2e/workbench-46456884398-2-base | f53cdc3fd6fd |
| #211 | closed | e2e/workbench-46449687748-2-head | e2e/workbench-46449687748-2-base | b2c7d390ae2f |
| #69 | open / Draft | code/dynamic-project-registry-preview-phase2-20261128 | code/workbench-acceptance-phase1-20261128 | b7944cb87988 |
| #60 | closed / Draft | code/cron-automation-token-20261128 | main | 10ebd5e6791d |
| #111 | open / Draft | code/unified-task-id-lifecycle-phase2-20261129 | code/run-index-repo-isolation-20261129 | dd621f4f1461 |
| #67 | closed / Draft | code/phase2-gap-matrix-20261128 | code/workbench-acceptance-phase1-20261128 | 54d409ff4829 |
| #209 | closed | e2e/workbench-46391816899-1-head | e2e/workbench-46391816899-1-base | 51964ac4c84c |
| #175 | open / Draft | code/task-lifecycle-20261130 | code/permission-boundaries-20261129 | a2996734d732 |
| #155 | open / Draft | code/editor-ai-completion-20261129 | code/workbench-user-preferences-20261129 | 2783d9b14383 |
| #207 | closed | e2e/workbench-46386175113-1-head | e2e/workbench-46386175113-1-base | e0e49c65a1fd |
| #206 | closed | e2e/workbench-46386021616-1-head | e2e/workbench-46386021616-1-base | 54a72d324f8d |
| #153 | open / Draft | code/workbench-user-preferences-20261129 | code/mobile-workbench-edit-run-20261129 | cf43d2ae05d8 |
| #205 | closed | e2e/workbench-46382586769-1-head | e2e/workbench-46382586769-1-base | 1285ee5b4503 |
| #204 | closed | e2e/workbench-46332057418-1-head | e2e/workbench-46332057418-1-base | 7970360889fe |
| #105 | closed / merged | code/cron-issue-queue-fix-20261129 | main | 97868408d2fe |
| #82 | closed / merged | phase2/jiuyibanlv-isolated-preview-20261128 | main | c5b182e2d951 |
| #65 | closed / Draft | code/phase2-code-model-timeout-20261128 | code/workbench-acceptance-phase1-20261128 | 04497d7ce9fe |
| #58 | closed / merged | code/cron-issue-agent-20261128 | main | 91858021842f |
| #59 | closed / merged | code/account-token-display-20261128 | main | ba39c841db22 |
| #170 | open / Draft | code/permission-boundaries-20261129 | code/workbench-permission-guards-20261129 | 2f915d8484c0 |
| #202 | closed | e2e/workbench-46323334124-1-head | e2e/workbench-46323334124-1-base | 389ecd6e3c7b |
| #201 | closed | e2e/workbench-46322241389-1-head | e2e/workbench-46322241389-1-base | 0584cf054122 |
| #200 | closed | e2e/workbench-46321741483-1-head | e2e/workbench-46321741483-1-base | 6c686f2ad441 |
| #199 | closed | e2e/workbench-46318543028-1-head | e2e/workbench-46318543028-1-base | 3eff4272974d |
| #198 | closed | e2e/workbench-46317959820-1-head | e2e/workbench-46317959820-1-base | 7631a4670c12 |
| #197 | closed | e2e/workbench-46316558470-1-head | e2e/workbench-46316558470-1-base | c5de09c34cce |
| #196 | closed | e2e/workbench-46313537763-1-head | e2e/workbench-46313537763-1-base | c326fdd4bb83 |
| #195 | closed | e2e/workbench-46312570536-1-head | e2e/workbench-46312570536-1-base | ba62666aee9b |
| #194 | closed | e2e/workbench-46310525516-1-head | e2e/workbench-46310525516-1-base | fa749fd838c2 |
| #193 | closed | e2e/workbench-46309903788-1-head | e2e/workbench-46309903788-1-base | 1baa5bfd767f |
| #192 | closed | e2e/workbench-46309323231-1-head | e2e/workbench-46309323231-1-base | 3098cc9a3cce |
| #191 | closed | e2e/workbench-46308707999-1-head | e2e/workbench-46308707999-1-base | 527015754cb2 |
| #190 | closed | e2e/workbench-46307583659-1-head | e2e/workbench-46307583659-1-base | 725c3c54b0b6 |
| #189 | closed | e2e/workbench-46305670098-1-head | e2e/workbench-46305670098-1-base | a5f093a8c16d |
| #188 | closed | e2e/workbench-46304805148-1-head | e2e/workbench-46304805148-1-base | da2f0eca62cc |
| #187 | closed | e2e/workbench-46298719639-1-head | e2e/workbench-46298719639-1-base | 15cd05c3c9be |
| #186 | closed | e2e/workbench-46296202102-1-head | e2e/workbench-46296202102-1-base | f634786348f1 |
| #185 | closed | e2e/workbench-46294165490-1-head | e2e/workbench-46294165490-1-base | 39b8192cb5be |
| #184 | closed | e2e/workbench-46292587143-1-head | e2e/workbench-46292587143-1-base | 1fde8b0400ba |
| #183 | closed | e2e/workbench-46291588886-1-head | e2e/workbench-46291588886-1-base | 9358de0daea9 |
| #182 | closed | e2e/workbench-46290967620-1-head | e2e/workbench-46290967620-1-base | e3b5eec82130 |
| #181 | closed | e2e/workbench-46288528172-1-head | e2e/workbench-46288528172-1-base | d39ffa2ddbfd |
| #180 | closed | e2e/workbench-46287670984-1-head | e2e/workbench-46287670984-1-base | a0951388e768 |
| #179 | closed | e2e/workbench-46286711123-1-head | e2e/workbench-46286711123-1-base | d5cb243229cf |
| #178 | closed | e2e/workbench-46284803428-1-head | e2e/workbench-46284803428-1-base | 8c6a463f6357 |
| #177 | closed | e2e/workbench-46284067073-1-head | e2e/workbench-46284067073-1-base | 999d0acd9da2 |
| #176 | closed | e2e/workbench-46283443508-1-head | e2e/workbench-46283443508-1-base | bf2a53f7f2dc |
| #174 | closed | e2e/workbench-46281098932-1-head | e2e/workbench-46281098932-1-base | 15a98f658fdc |
| #173 | closed | e2e/workbench-46279301797-1-head | e2e/workbench-46279301797-1-base | 8eb599c6b104 |
| #172 | closed | e2e/workbench-46278391134-1-head | e2e/workbench-46278391134-1-base | 93e5ef353ec7 |
| #171 | closed | e2e/workbench-46277692012-1-head | e2e/workbench-46277692012-1-base | 9192ea316d97 |
| #167 | open / Draft | code/workbench-permission-guards-20261129 | code/workbench-undo-safety-20261129 | 08934f6c6340 |
| #169 | closed | e2e/workbench-46275969100-1-head | e2e/workbench-46275969100-1-base | a25af6d4d94d |
| #168 | closed | e2e/workbench-46271967181-1-head | e2e/workbench-46271967181-1-base | 6b3ffabaa40a |
| #165 | open / Draft | code/workbench-undo-safety-20261129 | code/mobile-workbench-quick-actions-20261129 | ce691e50d727 |
| #166 | closed | e2e/workbench-46270727470-1-head | e2e/workbench-46270727470-1-base | bb332316a7ae |
| #157 | open / Draft | code/mobile-workbench-quick-actions-20261129 | code/editor-ai-completion-20261129 | ff6f4446f915 |
| #164 | closed | e2e/workbench-46269863802-1-head | e2e/workbench-46269863802-1-base | b19584f99efc |
| #163 | closed | e2e/workbench-46269397607-1-head | e2e/workbench-46269397607-1-base | c167c64ff856 |
| #150 | open / Draft | code/mobile-workbench-edit-run-20261129 | code/chat-work-integration-20261129 | f78c02736c9d |
| #162 | closed | e2e/workbench-46267941705-1-head | e2e/workbench-46267941705-1-base | a9506dd4b499 |
| #161 | closed | e2e/workbench-46267419582-1-head | e2e/workbench-46267419582-1-base | f2886ddda1a8 |
| #160 | closed | e2e/workbench-46266144926-1-head | e2e/workbench-46266144926-1-base | 23e7250c4f18 |
| #159 | closed | e2e/workbench-46264966307-1-head | e2e/workbench-46264966307-1-base | 14ceec038c4f |
| #158 | closed | e2e/workbench-46263945053-1-head | e2e/workbench-46263945053-1-base | db109578fefa |
| #156 | closed | e2e/workbench-46263312101-1-head | e2e/workbench-46263312101-1-base | efd06aeb1eea |
| #154 | closed | e2e/workbench-46262481502-1-head | e2e/workbench-46262481502-1-base | e3006fe97085 |
| #149 | closed | e2e/workbench-46258525076-1-head | e2e/workbench-46258525076-1-base | 889e3885af85 |
| #152 | closed | e2e/workbench-46260367607-1-head | e2e/workbench-46260367607-1-base | 1d55db9fdb9d |
| #151 | closed | e2e/workbench-46259814957-1-head | e2e/workbench-46259814957-1-base | 08c7726e9a6c |
| #148 | open / Draft | code/chat-work-integration-20261129 | code/auto-debug-item2-20261129 | 9a04b6c0c62d |
| #147 | closed | e2e/workbench-46256106037-1-head | e2e/workbench-46256106037-1-base | 023e3ae81690 |
| #146 | closed | e2e/workbench-46255727115-1-head | e2e/workbench-46255727115-1-base | 9b5f9db0d07d |
| #145 | closed | e2e/workbench-46252056661-1-head | e2e/workbench-46252056661-1-base | 852dd749f551 |
| #143 | closed | e2e/workbench-46218895280-1-head | e2e/workbench-46218895280-1-base | c5d74a40d4ff |
| #142 | closed | e2e/workbench-46217556084-1-head | e2e/workbench-46217556084-1-base | 72d99e267318 |
| #140 | closed | e2e/workbench-46214329114-1-head | e2e/workbench-46214329114-1-base | 777b437655f4 |
| #139 | closed | e2e/workbench-46209315394-1-head | e2e/workbench-46209315394-1-base | da559029416e |
| #138 | closed | e2e/workbench-46208421126-1-head | e2e/workbench-46208421126-1-base | 262a5a5f0a4e |
| #137 | closed | e2e/workbench-46207887188-1-head | e2e/workbench-46207887188-1-base | 321b38a4fa45 |
| #133 | open / Draft | code/workbench-behavior-tests-20261129 | code/run-index-repo-isolation-20261129 | 64e5c7787d7b |
| #135 | closed | e2e/workbench-46205341386-1-head | e2e/workbench-46205341386-1-base | dd152773df15 |
| #134 | closed | e2e/workbench-46204908871-1-head | e2e/workbench-46204908871-1-base | 5b0d7027a0ca |
| #130 | closed | e2e/workbench-46191593654-1-head | e2e/workbench-46191593654-1-base | f313d3c0ec2c |
| #126 | closed / Draft | code/unified-task-id-lifecycle-phase2-20261129 | test/workbench-cloudflare-e2e-trigger-base-20261129 | 1dd06af35f30 |
| #129 | closed | e2e/workbench-46190217404-1-head | e2e/workbench-46190217404-1-base | 20eae2df92bd |
| #128 | closed | e2e/workbench-46190216186-1-head | e2e/workbench-46190216186-1-base | eda3e74d61a0 |

### 已合并、待整合、重复素材的当前分类
- 已合并的主要功能 PR：#32、#58、#59、#77、#82、#105、#208。注意 #208/#32 为 2026-11-30 同一合并时间，需按 merge commit/内容追溯，不能将两个 PR 当成两份独立功能重复计数。
- 当前待审/待整合：所有 Open PR（见上表），全部继续作为素材；Draft 不排除。必须按每个 PR 当前 base/head、changed files、patch 与 main 代码逐项核对。
- 已确认关闭的重复项：#203（专用 automation token 功能已在 main，关闭未合并）；#65（60 秒模型超时能力已由 #58/main 覆盖，关闭未合并）；#67（能力差距矩阵与 #106 重复，关闭未合并）。
- 有重叠、不能直接整支合并：#111/#114/#210（task_id/task lineage 有交叠，已在 main 覆盖的部分不再搬运，但仍要审计剩余独有文件）；#133/#136（Workbench 测试与覆盖计划重叠，保留一套真实有效测试）；#106/#67（矩阵文档重复）。这些是功能级去重提示，不等于相关 PR 所有文件都无价值。
- E2E cleanup PR（标题为 `[E2E cleanup]`）均为关闭未合并的临时清理记录，不是产品功能分支；不得把它们算作已合并功能。

### 14 项阶段目标当前进度（以 main 实际存在内容 + Open PR 素材为准）
| 项 | 阶段目标 | 当前判定 | 后续门槛 |
|---|---|---|---|
| 1 | 项目全景 | 部分已有；#141 素材待逐文件查缺，PR #213 原子任务 manifest 仅首版 | 补齐所有实际执行入口、不可变并发保护和退出条件机器门禁，完整回归后再标完成 |
| 2 | 自动调试 | 部分已有；#144 自动修复素材待核验 | 失败分类、有限修复、回滚与真实复测闭环 |
| 3 | 聊天与干活打通 | 部分已有；#148 待审 | 真实对话请求携带项目上下文并触发受控工作台动作 |
| 4 | 可工作的文件编辑器 | 部分已有；#150 待审 | 文件读写、保存、执行和错误路径真实验证 |
| 5 | 记住人（读取偏好） | 有基础；#153 偏好素材待查缺 | 跨会话/授权项目边界与可编辑性验收 |
| 6 | 编辑器代码补全 | 素材待审；#155 | 上下文、光标/选区、插入与不自动保存验收 |
| 7 | 手机更顺手 | 部分已有；#157 等素材待查重 | iPhone/iPad WebKit 与实体设备验收，不能用 Chromium 模拟替代 |
| 8 | 改动预览与撤销 | 部分已有；#165 undo 安全素材待查缺 | 不覆盖后续用户编辑、Diff/回滚真实验收 |
| 9 | 执行前确认与权限边界 | 部分已有；#167/#170 素材待查缺 | 工具白名单、路径/repo/分支限制、越权拒绝测试 |
| 10 | 任务状态与实时日志 | main 已有主要生命周期实现及历史专项测试证据；仍需完整审计所有分支素材 | 对照每个 PR 的实现/测试/工作流，提取 main 缺失能力；已覆盖部分去重，缺失部分补齐，按差异执行必要验证并合并，不因冻结标签跳过 |
| 11 | 测试结果闭环 | 有 Node/Build 与 110 项真实 Cloudflare Runtime 证据 | Preview、移动端、GitHub 生命周期和 Workbench merge E2E 分开补验；skipped 不算通过 |
| 12 | 项目与个人记忆可编辑 | 部分基础/状态文件存在；交互闭环待审 | 用户可查看、编辑、删除/版本化，冲突和权限边界测试 |
| 13 | 补全尊重上下文 | 与 #155 有关，尚未完整验收 | 不重复第6项引擎，专验上下文相关性、授权路径与范围约束 |
| 14 | 手机上的安全编辑体验 | 与 #150/#157/#165/#167 有交集，待整体验收 | 手机端保存、撤销、权限提示、键盘布局与真实 Safari/WebKit 验收 |

### PR #213 失败记录（必须先修再谈合并）
- PR：#213，Open + Draft；head SHA `e3ccf5bf937d0dd26a89e9aac9ba5bbd1370ce7b`；分支 `workbench/task-manifest-20261201`。
- Actions Run `46527383008` 最终 conclusion=failure；job `142231907749`。
- Node tests、Build checks、dispatch branch preview、隔离 Pages Preview 部署均通过；Playwright Chromium iPhone：11 passed、1 failed、1 flaky。失败项：`tests/workbench-ui.spec.cjs:590`，测试名 `profile settings edit personal preferences and project style through the authorized project API`。第618行保存按钮点击 60 秒超时，日志显示 `#auth-mask` 拦截 pointer events。该 UI 场景在 PR #213 未改动的文件中，不能归咎于 manifest 实现，也不能忽略。
- WebKit iPhone 14、WebKit iPhone 13 Pro、iPad 9th generation、GitHub lifecycle E2E、Workbench merge E2E 因前序 Playwright 失败 skipped；未验收。
- 本次 run 中 Chromium 另有一项 flaky：`merged history recovery remains retryable after reload without a second GitHub merge`。必须单独跟踪，不能算稳定通过。
- 目前不合并 PR #213，不将此 run 标记为完整验收通过。先检查 auth-mask 在该 UI 测试中的重新出现原因，确认是应用状态回归还是测试登录/fixture时序问题，再做最小修复。

### 下一步执行任务
1. PR #213：先定位上述 auth-mask 遮挡失败的根因，必要时仅修复真实 UI/fixture 问题；重跑受影响 Playwright，再补齐 WebKit/iPhone/iPad、GitHub lifecycle、Workbench merge E2E。
2. PR #213 manifest：检查 Worker task manifest 写入是否具备原子并发保护；覆盖 Workbench 手动编辑的 branch create/save/reject/merge 入口；把 exit_checks 变成真实机器门禁，而非只存字段。没有这些证据，第1项不能标完成。
3. 按第2项路线审计结构化交付输出，先扫 main 和所有 PR 素材，避免新增重复 schema。
4. 逐 PR 完成 base/head + changed files + patch + main 对照矩阵；优先检查 #69、#102、#111/#114/#210、#133/#136、#141/#144 及依赖链。
5. 每个功能单元验收完成后同步本文件、PROJECT-HANDOFF、PROJECT-MEMORY；通过后再合并该项并记录 merge SHA，不能围绕已完成项重复实现。

### 不可重复执行清单
- 第10项任务生命周期：不是冻结项。所有分支素材继续审计和整合；仅禁止重复搬运 main 已有且已验收的同一实现。若发现独有功能、未覆盖场景、缺陷或测试缺口，按差异补充并验证。
- 已通过的 Cloudflare Runtime 110/110（Run `46505108217`）：不得无故重复创建临时 Worker/DO/KV/refs；只有代码变更影响该矩阵或发现回归才重跑。
- 已合并 PR #32/#58/#59/#77/#82/#105/#208 的功能，不得再次整支搬运；只允许基于差异提取 main 缺失增量。
- 已在 main 的 Search Pool、codeLLM() provider rotation、automation token 管理、task_id 基础链、项目注册表、浏览器缓存配置不得重造；SearXNG 已淘汰。
- 已关闭重复 PR #203/#65/#67 不重新打开、不重复实现其功能。
- 不为追求绿灯删除测试、降低权限断言、把 skipped 记为 passed；失败先查日志并针对根因修复。

### 分支状态说明
- 当前 main base SHA 取自本次 PR API 快照；分支列表本次仅列出前100个 refs，不能据此宣称全仓库 branch refs 已完整枚举。所有 PR head 分支按上表逐一登记；无 PR 引用的历史临时分支需另行查找并清理。
- 本次仅做文档状态快照与交接，不修改 Worker/前端功能代码，不合并 main，不生产部署。


### 快照后的文档交接 PR
- 本节 PR 状态表生成后，新建文档同步 PR #214：Open + Draft，head `docs/project-handoff-20261201`，当前 head SHA `9e9fc341f64ea2112542ee3153593f2ee632c838`；仅修改三份 MD（ACCEPTANCE、PROJECT-HANDOFF、PROJECT-MEMORY），3 files changed，186 additions，0 deletions。PR #214 的 `test-project` Run `46530230904` 在记录时仍 in_progress；不得提前标记通过。
- PR #214 只负责把当前交接状态带回 main，不包含功能代码；PR #213 的功能验收仍独立阻断。


### 用户纠正规则（2026-12-01）
- 第10项任务生命周期没有特殊冻结地位。此前文档写“保持冻结/不触碰”属于错误约束，已撤销。所有分支无论 Draft、Closed、冻结标签或历史暂停，均为待审计、待补充、待测试、待整合的素材。
- “不重复执行”只针对已在 main 中有证据证明完成的相同功能/测试，不代表冻结整个阶段、PR 或分支。必须逐文件/逐功能核对 main，提取缺失增量；只运行与新增/修复差异相关的测试，完整验收后合并对应功能单元。


## 用户反复确认的分支整合与 main 合并规则（2026-12-01，优先级高）

这是用户此前多次明确纠正、必须跨对话持续遵守的项目决策，不得再按旧文档或助手自行推断改回去：

- **所有分支和 PR 都是待审计的功能素材**：无论 Open、Draft、Closed、历史暂停或曾被称为“冻结”，都必须纳入分支/PR清点、代码差异审计、功能查缺、去重、补充、测试和整合。状态标签不是排除理由；不存在第10项或任何其他阶段的特殊冻结豁免。
- **防重复不等于冻结**：只跳过 main 中已经存在、且有对应验收证据的相同实现。若素材分支包含 main 缺失的独有功能、未覆盖入口、真实缺陷或测试缺口，必须提取、补齐并验证；不能因为以前做过、曾经测试通过或文档写过就停止检查。
- **用户允许在验收通过后直接合并 main**，不需要逐个 PR 再向用户申请一次许可。合并门槛是：先核对 main 当前基线和 PR head；确认不是重复实现；检查冲突、依赖、接口、工作流及安全边界；受影响测试全部通过且无未解释红叉；审查变更范围与合并方式。满足这些条件即可合并 main，并在合并后对 main 实际状态做必要回归验证。
- **不得轻易合并，但也不得把谨慎变成禁止合并**：存在重复、冲突、测试失败、权限/秘密风险、影响范围不明或证据不足时，先修复或暂停该项并说明具体阻塞；只有无法安全解决的实质风险才需要用户决策。不能把每个正常 PR 都留在 Draft 等待用户重复授权。
- **合并与生产上线是两个独立门槛**：本条明确授权的是满足门槛后合并 main；生产部署仍按项目既定部署权限、发布门禁和用户明确要求执行，不得把“允许合并”擅自扩大解释为任何情况下都可跳过发布验证。
- **执行记录必须写入仓库文档**：每次整合记录来源分支/PR、原始及目标 SHA、差异/去重结论、冲突处理、测试与 Actions run、合并 SHA、合并后验证结果。没有证据不得标记完成。

**纠错来源**：用户在此前多轮对话中反复强调“分支尽量全部合并、但不要重复合并”“所有分支无论冻结与否都是待补充合并的素材”，并于 2026-11-30 23:00 再次明确：“测试通过后可以直接合并 main；只是不能轻易合，要防重复、防冲突”。此前文档中“保持第10项冻结”“不能合并 main/每个 PR 需另行授权”等表述均属于助手误读，已由本规则取代。后续交接必须引用本规则，不得恢复旧表述。


## 33. 完整 GitHub PR 与分支快照（2026-12-01）

本节以 GitHub REST API 全部分页结果为准，取代第32节中最初只取第一页的100条快照。采集基线仍为 main `8cc5c063f2955a1d74b5a24dc486deaed86c18fb`；PR/分支列表于 2026-12-01 UTC 重新分页枚举。

- PR 总数：**213**；Open **22**；Closed **191**；Merged **47**。
- Draft 标记总数：**33**（Open Draft **22**，Closed Draft **11**）。Draft 标记仅表示审查状态，不是功能冻结或素材排除条件。
- 分支 refs：**130**（含 main、功能分支、文档分支、临时 E2E/项目分支）。每条分支都要按实际 tree/diff 判断是否有独有价值；不能仅凭名字或状态认定已合并。
- 这份清单记录每个 PR 的当前 head SHA 和 base，后续差异审计必须以最新 ref 为准；分支若已删除会明确显示 `deleted`，不得猜测代码内容。

### 全部 PR（213）

| PR | 状态 | Draft | 合并 | 标题 | Head 分支 | Head SHA | Base |
|---:|---|---:|---:|---|---|---|---|
| #214 | open | 是 | 否 | [Draft] docs: synchronize project acceptance and handoff status | `docs/project-handoff-20261201` | `835d17ca00d41c349398f979829b4ef800fbf078` | `main` |
| #213 | open | 是 | 否 | [Draft] Enforce immutable atomic task manifests | `workbench/task-manifest-20261201` | `ffc3585cd4acbda39791fa72c4c6f1997da5f1cf` | `main` |
| #212 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46456884398-2 | `e2e/workbench-46456884398-2-head` | `f53cdc3fd6fd27cc214d264a48612c3615c3fd12` | `e2e/workbench-46456884398-2-base` |
| #211 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46449687748-2 | `e2e/workbench-46449687748-2-head` | `b2c7d390ae2fdc028ff6d0178f59fc63566d80e8` | `e2e/workbench-46449687748-2-base` |
| #210 | open | 是 | 否 | [Draft] Consolidate workflow task_id guards onto durable task lifecycle | `integration/task-id-lineage-consolidation-20261130` | `af065a30e5f6d6d39e172cf1a80177f526d121cc` | `code/unified-task-id-lifecycle-phase2-20261129` |
| #209 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46391816899-1 | `e2e/workbench-46391816899-1-head` | `51964ac4c84c418e7a4d805c610932e036b57384` | `e2e/workbench-46391816899-1-base` |
| #208 | closed | 是 | 是 | [Draft] Integrate verified workbench stack with main features | `integration/workbench-stack-main-20261130` | `2b1aff9202b8ad991cd39ab8e94497151d2b0721` | `main` |
| #207 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46386175113-1 | `e2e/workbench-46386175113-1-head` | `e0e49c65a1fd71f74481e0425729c24ba433b83e` | `e2e/workbench-46386175113-1-base` |
| #206 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46386021616-1 | `e2e/workbench-46386021616-1-head` | `54a72d324f8d11bdc3bd5a1301ea1b383a6c3b7c` | `e2e/workbench-46386021616-1-base` |
| #205 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46382586769-1 | `e2e/workbench-46382586769-1-head` | `1285ee5b4503405f5591fc6f2ccecd7525d70727` | `e2e/workbench-46382586769-1-base` |
| #204 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46332057418-1 | `e2e/workbench-46332057418-1-head` | `7970360889fefb4da538a3ddcc86b56622053c77` | `e2e/workbench-46332057418-1-base` |
| #203 | closed | 是 | 否 | feat: integrate scoped long-lived automation token | `integration/pr60-automation-token-20261130` | `92503a74c1f33b71b78f2905d7143343baa7ef26` | `main` |
| #202 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46323334124-1 | `e2e/workbench-46323334124-1-head` | `389ecd6e3c7bc0405ec446e5039d39ea8e3255c9` | `e2e/workbench-46323334124-1-base` |
| #201 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46322241389-1 | `e2e/workbench-46322241389-1-head` | `0584cf054122869446a2067732dceb5e3d602bc6` | `e2e/workbench-46322241389-1-base` |
| #200 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46321741483-1 | `e2e/workbench-46321741483-1-head` | `6c686f2ad441c3d6df7b132460c8d22bd60e8644` | `e2e/workbench-46321741483-1-base` |
| #199 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46318543028-1 | `e2e/workbench-46318543028-1-head` | `3eff4272974d93c0248f703bae5958814fef7f9c` | `e2e/workbench-46318543028-1-base` |
| #198 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46317959820-1 | `e2e/workbench-46317959820-1-head` | `7631a4670c129a94aac01e757559b19e1e069fd5` | `e2e/workbench-46317959820-1-base` |
| #197 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46316558470-1 | `e2e/workbench-46316558470-1-head` | `c5de09c34ccefe442a10019b87f7f0175e0320e7` | `e2e/workbench-46316558470-1-base` |
| #196 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46313537763-1 | `e2e/workbench-46313537763-1-head` | `c326fdd4bb8331f41b5d7a38c6980f87f4a2ce88` | `e2e/workbench-46313537763-1-base` |
| #195 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46312570536-1 | `e2e/workbench-46312570536-1-head` | `ba62666aee9b206703822990ffcd2989496a0c37` | `e2e/workbench-46312570536-1-base` |
| #194 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46310525516-1 | `e2e/workbench-46310525516-1-head` | `fa749fd838c2aa0899a65fb36c4095eeb05140ab` | `e2e/workbench-46310525516-1-base` |
| #193 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46309903788-1 | `e2e/workbench-46309903788-1-head` | `1baa5bfd767f1a3816cd2ed080c890003467c6ba` | `e2e/workbench-46309903788-1-base` |
| #192 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46309323231-1 | `e2e/workbench-46309323231-1-head` | `3098cc9a3ccedeb567e1dd10b1ce97fa62aac373` | `e2e/workbench-46309323231-1-base` |
| #191 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46308707999-1 | `e2e/workbench-46308707999-1-head` | `527015754cb2ffe288531c54fc485e9216043178` | `e2e/workbench-46308707999-1-base` |
| #190 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46307583659-1 | `e2e/workbench-46307583659-1-head` | `725c3c54b0b6e16ec42450eb14abf1671cfd5157` | `e2e/workbench-46307583659-1-base` |
| #189 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46305670098-1 | `e2e/workbench-46305670098-1-head` | `a5f093a8c16d1590c4f80197789a96ac5d4a5b3f` | `e2e/workbench-46305670098-1-base` |
| #188 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46304805148-1 | `e2e/workbench-46304805148-1-head` | `da2f0eca62ccce53701944dbca2a20048aae8e84` | `e2e/workbench-46304805148-1-base` |
| #187 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46298719639-1 | `e2e/workbench-46298719639-1-head` | `15cd05c3c9be4d3cde576c766fc358256010e064` | `e2e/workbench-46298719639-1-base` |
| #186 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46296202102-1 | `e2e/workbench-46296202102-1-head` | `f634786348f130542e29b7844822fc02e773c963` | `e2e/workbench-46296202102-1-base` |
| #185 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46294165490-1 | `e2e/workbench-46294165490-1-head` | `39b8192cb5bea3463cc136084d4b0c8e8f675146` | `e2e/workbench-46294165490-1-base` |
| #184 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46292587143-1 | `e2e/workbench-46292587143-1-head` | `1fde8b0400ba510f3ee00cc58dc0b8cf489f5309` | `e2e/workbench-46292587143-1-base` |
| #183 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46291588886-1 | `e2e/workbench-46291588886-1-head` | `9358de0daea9ab2e9de669b87507dd9e2d79686b` | `e2e/workbench-46291588886-1-base` |
| #182 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46290967620-1 | `e2e/workbench-46290967620-1-head` | `e3b5eec8213007b3d008e74d93c8b78009f5322c` | `e2e/workbench-46290967620-1-base` |
| #181 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46288528172-1 | `e2e/workbench-46288528172-1-head` | `d39ffa2ddbfddfdb28de218579f255e4670834e1` | `e2e/workbench-46288528172-1-base` |
| #180 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46287670984-1 | `e2e/workbench-46287670984-1-head` | `a0951388e768d26c2ec1d8d6df2bf252bfc9753b` | `e2e/workbench-46287670984-1-base` |
| #179 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46286711123-1 | `e2e/workbench-46286711123-1-head` | `d5cb243229cf5ee008a73c9c4a9613842d3ece40` | `e2e/workbench-46286711123-1-base` |
| #178 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46284803428-1 | `e2e/workbench-46284803428-1-head` | `8c6a463f6357805f4f1744b398c5dbcb06567b64` | `e2e/workbench-46284803428-1-base` |
| #177 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46284067073-1 | `e2e/workbench-46284067073-1-head` | `999d0acd9da2786dba25bc9f149fcb182cd5ae05` | `e2e/workbench-46284067073-1-base` |
| #176 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46283443508-1 | `e2e/workbench-46283443508-1-head` | `bf2a53f7f2dc51d4346dea2ad894a713cf8ddbe0` | `e2e/workbench-46283443508-1-base` |
| #175 | open | 是 | 否 | [Draft] 第10项：任务生命周期阶段元数据 | `code/task-lifecycle-20261130` | `a2996734d732ea1fb00b74645274ae0741444d7f` | `code/permission-boundaries-20261129` |
| #174 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46281098932-1 | `e2e/workbench-46281098932-1-head` | `15a98f658fdc6b500a75a729e53d93badbfa88fd` | `e2e/workbench-46281098932-1-base` |
| #173 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46279301797-1 | `e2e/workbench-46279301797-1-head` | `8eb599c6b10412d118aec7d2fd167ef24483877c` | `e2e/workbench-46279301797-1-base` |
| #172 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46278391134-1 | `e2e/workbench-46278391134-1-head` | `93e5ef353ec70c1fd6f64712c1a923b096f3afd5` | `e2e/workbench-46278391134-1-base` |
| #171 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46277692012-1 | `e2e/workbench-46277692012-1-head` | `9192ea316d9747999fd623a7c04913e44878bf12` | `e2e/workbench-46277692012-1-base` |
| #170 | open | 是 | 否 | [Draft] Enforce sensitive file read boundaries | `code/permission-boundaries-20261129` | `2f915d8484c0ee8bdf9d818b8eca6ec599489356` | `code/workbench-permission-guards-20261129` |
| #169 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46275969100-1 | `e2e/workbench-46275969100-1-head` | `a25af6d4d94d988942ce2d807ef4fb64906f4d42` | `e2e/workbench-46275969100-1-base` |
| #168 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46271967181-1 | `e2e/workbench-46271967181-1-head` | `6b3ffabaa40ac3c5736c48b8b82f4e2f6a28439b` | `e2e/workbench-46271967181-1-base` |
| #167 | open | 是 | 否 | [Draft] Enforce owner and confirmation gates for commands and production deploys | `code/workbench-permission-guards-20261129` | `08934f6c63408a1afdd4792c92d1d43757ced140` | `code/workbench-undo-safety-20261129` |
| #166 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46270727470-1 | `e2e/workbench-46270727470-1-head` | `bb332316a7ae480f79b3fc940095f96df4366c66` | `e2e/workbench-46270727470-1-base` |
| #165 | open | 是 | 否 | [Draft] Workbench undo protects later user edits | `code/workbench-undo-safety-20261129` | `ce691e50d727d64687df01a268c79d3462169d7f` | `code/mobile-workbench-quick-actions-20261129` |
| #164 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46269863802-1 | `e2e/workbench-46269863802-1-head` | `b19584f99efc8d5429a1f07607f29d5b44c8798c` | `e2e/workbench-46269863802-1-base` |
| #163 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46269397607-1 | `e2e/workbench-46269397607-1-head` | `c167c64ff85620ed0f46015b1ee03d7d13c3567c` | `e2e/workbench-46269397607-1-base` |
| #162 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46267941705-1 | `e2e/workbench-46267941705-1-head` | `a9506dd4b49912ad5a19ed02273585551172ab9d` | `e2e/workbench-46267941705-1-base` |
| #161 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46267419582-1 | `e2e/workbench-46267419582-1-head` | `f2886ddda1a874f1b02e47b3545161856f232dfc` | `e2e/workbench-46267419582-1-base` |
| #160 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46266144926-1 | `e2e/workbench-46266144926-1-head` | `23e7250c4f181050e8cbfdd21ce618692c98fee3` | `e2e/workbench-46266144926-1-base` |
| #159 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46264966307-1 | `e2e/workbench-46264966307-1-head` | `14ceec038c4fd5fcd8eeb4f137abbc4b5c578b0c` | `e2e/workbench-46264966307-1-base` |
| #158 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46263945053-1 | `e2e/workbench-46263945053-1-head` | `db109578fefa07390661e7801e636ad8fde7a513` | `e2e/workbench-46263945053-1-base` |
| #157 | open | 是 | 否 | [Draft] feat: add one-tap mobile workbench log shortcut | `code/mobile-workbench-quick-actions-20261129` | `ff6f4446f9159eaa0a762b7f3df1e0fd9efa4e7f` | `code/editor-ai-completion-20261129` |
| #156 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46263312101-1 | `e2e/workbench-46263312101-1-head` | `efd06aeb1eea665b5dd04f77767f30980a25036f` | `e2e/workbench-46263312101-1-base` |
| #155 | open | 是 | 否 | [Draft] feat: add contextual AI completion to mobile workbench editor | `code/editor-ai-completion-20261129` | `2783d9b14383cc431a7f54fa8e2e1ad3ff6edef2` | `code/workbench-user-preferences-20261129` |
| #154 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46262481502-1 | `e2e/workbench-46262481502-1-head` | `e3006fe9708546b045d1f4591d127fb0d2bf657a` | `e2e/workbench-46262481502-1-base` |
| #153 | open | 是 | 否 | [Draft] feat: persist user and project style preferences for Code Mode | `code/workbench-user-preferences-20261129` | `cf43d2ae05d85076d0086d1b011b0d2cdce000a0` | `code/mobile-workbench-edit-run-20261129` |
| #152 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46260367607-1 | `e2e/workbench-46260367607-1-head` | `1d55db9fdb9d338c3c1d235311232df564d5f179` | `e2e/workbench-46260367607-1-base` |
| #151 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46259814957-1 | `e2e/workbench-46259814957-1-head` | `08c7726e9a6cab0b115512a11faa7325e1417f83` | `e2e/workbench-46259814957-1-base` |
| #150 | open | 是 | 否 | [Draft] feat: verify mobile workbench file editing and execution | `code/mobile-workbench-edit-run-20261129` | `f78c02736c9dfbb81514212068121d81d44c4967` | `code/chat-work-integration-20261129` |
| #149 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46258525076-1 | `e2e/workbench-46258525076-1-head` | `889e3885af85fd2e35f6543ab78f48ef10060f15` | `e2e/workbench-46258525076-1-base` |
| #148 | open | 是 | 否 | [Draft] feat: connect homepage chat to project work mode | `code/chat-work-integration-20261129` | `9a04b6c0c62d0dc4b39974f1c6bdfa75ad0e331f` | `code/auto-debug-item2-20261129` |
| #147 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46256106037-1 | `e2e/workbench-46256106037-1-head` | `023e3ae816906193367070d2fb61c0cccf7e758d` | `e2e/workbench-46256106037-1-base` |
| #146 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46255727115-1 | `e2e/workbench-46255727115-1-head` | `9b5f9db0d07dba51a73bd98bf573bd4a1cb41423` | `e2e/workbench-46255727115-1-base` |
| #145 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46252056661-1 | `e2e/workbench-46252056661-1-head` | `852dd749f551d34a87b74088fe877c56af4924b6` | `e2e/workbench-46252056661-1-base` |
| #144 | open | 是 | 否 | [Draft] feat: bounded automatic repair after project verification failures | `code/auto-debug-item2-20261129` | `f8794b3fd65d77a1604722d880f8b6ac52150d5d` | `code/project-overview-20261129` |
| #143 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46218895280-1 | `e2e/workbench-46218895280-1-head` | `c5d74a40d4ff40bad252a42bd96ec7371e313bf6` | `e2e/workbench-46218895280-1-base` |
| #142 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46217556084-1 | `e2e/workbench-46217556084-1-head` | `72d99e26731888d6f3a3c616b3a7edaa9069816c` | `e2e/workbench-46217556084-1-base` |
| #141 | open | 是 | 否 | feat: add automatic project overview context | `code/project-overview-20261129` | `32887ca90a5a29cab69a617ec04ed59860ac4dd2` | `code/run-index-repo-isolation-20261129` |
| #140 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46214329114-1 | `e2e/workbench-46214329114-1-head` | `777b437655f41e6010324b2ceb75249a441fd4c9` | `e2e/workbench-46214329114-1-base` |
| #139 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46209315394-1 | `e2e/workbench-46209315394-1-head` | `da559029416e3869791cd74563ea2b37534dfe81` | `e2e/workbench-46209315394-1-base` |
| #138 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46208421126-1 | `e2e/workbench-46208421126-1-head` | `262a5a5f0a4ec20615475f9cc22a58c17eef5f6a` | `e2e/workbench-46208421126-1-base` |
| #137 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46207887188-1 | `e2e/workbench-46207887188-1-head` | `321b38a4fa454fbc623c7fb2ae835b026d224480` | `e2e/workbench-46207887188-1-base` |
| #136 | open | 是 | 否 | [Draft] Expand workbench acceptance coverage toward 541 cases | `code/workbench-541-expansion-20261129` | `19320c7cd4feb28fa0e2e40293c094953c5c2e82` | `code/workbench-behavior-tests-20261129` |
| #135 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46205341386-1 | `e2e/workbench-46205341386-1-head` | `dd152773df15b93bf856e49463ca8e144f9937a4` | `e2e/workbench-46205341386-1-base` |
| #134 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46204908871-1 | `e2e/workbench-46204908871-1-head` | `5b0d7027a0caa2116eb3755cfad659cc07eb0c0b` | `e2e/workbench-46204908871-1-base` |
| #133 | open | 是 | 否 | [Draft] Add 39 workbench behavior tests and coverage map | `code/workbench-behavior-tests-20261129` | `64e5c7787d7b949ce4b47e4b6a0364ced5685b2a` | `code/run-index-repo-isolation-20261129` |
| #132 | open | 是 | 否 | feat: share existing read-only web_search connectors with Code Mode | `feat/searxng-web-search-evidence-20261129` | `abe57e5505a38d457c2a4e341972b9e3b9485d23` | `main` |
| #130 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46191593654-1 | `e2e/workbench-46191593654-1-head` | `f313d3c0ec2cd4bf0458e810938e951c3d50604f` | `e2e/workbench-46191593654-1-base` |
| #129 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46190217404-1 | `e2e/workbench-46190217404-1-head` | `20eae2df92bd9165c744d0f5babbd35e044cff4c` | `e2e/workbench-46190217404-1-base` |
| #128 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46190216186-1 | `e2e/workbench-46190216186-1-head` | `eda3e74d61a03cac2fc335e23f4f057602f91d7a` | `e2e/workbench-46190216186-1-base` |
| #127 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46189640687-1 | `e2e/workbench-46189640687-1-head` | `664c57fdc545277db6a88d5f05377a08d4edfa0c` | `e2e/workbench-46189640687-1-base` |
| #126 | closed | 是 | 否 | test: validate task-id lifecycle in isolated Cloudflare Worker runtime | `code/unified-task-id-lifecycle-phase2-20261129` | `1dd06af35f30feb611bea3771793b04fd08bcc62` | `test/workbench-cloudflare-e2e-trigger-base-20261129` |
| #125 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46189161576-1 | `e2e/workbench-46189161576-1-head` | `4dec21ac9bb37bb8283526bf2ec5afa5a85df8b5` | `e2e/workbench-46189161576-1-base` |
| #124 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46188884276-1 | `e2e/workbench-46188884276-1-head` | `03fdde61b962f0cdfc1c950e01afe70627a384aa` | `e2e/workbench-46188884276-1-base` |
| #123 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46188423208-1 | `e2e/workbench-46188423208-1-head` | `d42571754f6d91e5c404cfbe9b12bb7be776fe9b` | `e2e/workbench-46188423208-1-base` |
| #122 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46187968721-1 | `e2e/workbench-46187968721-1-head` | `1d00a9ecb1a1e013c8d013f2c812d9f5e70fa70a` | `e2e/workbench-46187968721-1-base` |
| #121 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46185066106-1 | `e2e/workbench-46185066106-1-head` | `d27c6f713ead354689264853bd527a2c91057c63` | `e2e/workbench-46185066106-1-base` |
| #120 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46184480878-1 | `e2e/workbench-46184480878-1-head` | `25528cf28ce0a56b8cc1deb0ef6d8341dcb8f56d` | `e2e/workbench-46184480878-1-base` |
| #119 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46183833845-1 | `e2e/workbench-46183833845-1-head` | `ba4a554e87c1aebb42abc0df627b9cc129c09f7d` | `e2e/workbench-46183833845-1-base` |
| #118 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46182566918-1 | `e2e/workbench-46182566918-1-head` | `978bc2f4f275e6c5d95daa9caaee2e42f8d524ef` | `e2e/workbench-46182566918-1-base` |
| #117 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46181985299-1 | `e2e/workbench-46181985299-1-head` | `24e946e9039dee38f07dd8c68f65e225fe54a0c9` | `e2e/workbench-46181985299-1-base` |
| #116 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46181156088-1 | `e2e/workbench-46181156088-1-head` | `3befb0919100947da00e312fb47bbc37582955c3` | `e2e/workbench-46181156088-1-base` |
| #115 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46180969942-1 | `e2e/workbench-46180969942-1-head` | `baff6b21f1fb827504daa5ccd49cbb0e871de6e8` | `e2e/workbench-46180969942-1-base` |
| #114 | closed | 是 | 否 | feat(workbench): correlate development lifecycle with task_id | `code/task-id-lineage-phase2-20261129` | `f0f74a730c17cebe09f3f0c7984bdd2f7a3243f2` | `code/run-index-repo-isolation-20261129` |
| #113 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46179720713-1 | `e2e/workbench-46179720713-1-head` | `8df720309a6e2d824ea77352d31a40408b3eb90c` | `e2e/workbench-46179720713-1-base` |
| #112 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46179016773-1 | `e2e/workbench-46179016773-1-head` | `04ee2cd913ce299933d9735fdedc5e4239963683` | `e2e/workbench-46179016773-1-base` |
| #111 | open | 是 | 否 | feat: correlate workbench lifecycle with durable task IDs | `code/unified-task-id-lifecycle-phase2-20261129` | `dd621f4f14615ba99fc90c9924d01d431270f53a` | `code/run-index-repo-isolation-20261129` |
| #110 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46177013310-1 | `e2e/workbench-46177013310-1-head` | `8e87b958cb5265e3e1dbbec6cc46171dec37c9da` | `e2e/workbench-46177013310-1-base` |
| #109 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46176094995-1 | `e2e/workbench-46176094995-1-head` | `cd655da28d668fe437bdba4a226fe5537dcdf2b2` | `e2e/workbench-46176094995-1-base` |
| #108 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46172074496-1 | `e2e/workbench-46172074496-1-head` | `e9e52d916b75422c42491b178f89129c85872abd` | `e2e/workbench-46172074496-1-base` |
| #107 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46171507437-1 | `e2e/workbench-46171507437-1-head` | `6c6855e8a4f33d2b806cbc4032470f255b9e77e3` | `e2e/workbench-46171507437-1-base` |
| #106 | open | 是 | 否 | [Draft] Phase 2 acceptance matrix and evidence boundaries | `code/phase2-acceptance-matrix-20261129` | `a9c815195403d91c503170b0e34e9d55a47da96f` | `code/run-index-repo-isolation-20261129` |
| #105 | closed | 否 | 是 | [Draft] Fix Cron Issue Agent queue selection | `code/cron-issue-queue-fix-20261129` | `97868408d2fe2d483a31f3ac7713a198637e7d8b` | `main` |
| #104 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46164842866-2 | `e2e/workbench-46164842866-2-head` | `d77395137c14c7ae26909149f41eebcc9fe60b37` | `e2e/workbench-46164842866-2-base` |
| #103 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46164195261-1 | `e2e/workbench-46164195261-1-head` | `79abcb87caa81f394e6fdbab9dc48289b6728e88` | `e2e/workbench-46164195261-1-base` |
| #102 | open | 是 | 否 | [Draft] Fix repository-scoped run history and logs | `code/run-index-repo-isolation-20261129` | `74422984bff9d96d42fb08c63700c3600f53cba5` | `code/dynamic-project-registry-preview-phase2-20261128` |
| #101 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46159210395-1 | `e2e/workbench-46159210395-1-head` | `f41dc618b4fd824efacbfaf70adedcff52f45f79` | `e2e/workbench-46159210395-1-base` |
| #100 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46158892693-1 | `e2e/workbench-46158892693-1-head` | `686c5c97d36b2eeb64879deab5b6865b7884d1a9` | `e2e/workbench-46158892693-1-base` |
| #99 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46158528428-1 | `e2e/workbench-46158528428-1-head` | `95cbdeec2c6b4022a3a03c305b5aa2a8061ba5e9` | `e2e/workbench-46158528428-1-base` |
| #98 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46158155695-1 | `e2e/workbench-46158155695-1-head` | `0d3b16c95a9839a10456e239e9fc982f08015018` | `e2e/workbench-46158155695-1-base` |
| #97 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46157255162-1 | `e2e/workbench-46157255162-1-head` | `ff5a9b2c0f37eb9bca0e06f56d77dca7ca8727e3` | `e2e/workbench-46157255162-1-base` |
| #96 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46156967467-1 | `e2e/workbench-46156967467-1-head` | `74fbf3601e169a7a9703f539de049e080d43c989` | `e2e/workbench-46156967467-1-base` |
| #95 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46155533292-1 | `e2e/workbench-46155533292-1-head` | `84005f07bfa8c5a52c8dde43eabd2cceb087d79b` | `e2e/workbench-46155533292-1-base` |
| #94 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46152644239-1 | `e2e/workbench-46152644239-1-head` | `c35dda13c1e1b485b4720b8d85480766716fbbbd` | `e2e/workbench-46152644239-1-base` |
| #93 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46152269243-1 | `e2e/workbench-46152269243-1-head` | `05cd3b55b07786269fa25353f4ea17c9322fd5c9` | `e2e/workbench-46152269243-1-base` |
| #92 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46149606594-1 | `e2e/workbench-46149606594-1-head` | `73b663c01f6a0e73f6cd33a3dd1d3c278f0773cc` | `e2e/workbench-46149606594-1-base` |
| #91 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46149191023-1 | `e2e/workbench-46149191023-1-head` | `0c8892f6114be915c67e00864876dbed4730201e` | `e2e/workbench-46149191023-1-base` |
| #90 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46148165233-1 | `e2e/workbench-46148165233-1-head` | `0f255dd8e868c78aabbed92cf807fa8294cfb751` | `e2e/workbench-46148165233-1-base` |
| #89 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46147125430-1 | `e2e/workbench-46147125430-1-head` | `75017fb3da2461e3311d3a70e98b584a4b255305` | `e2e/workbench-46147125430-1-base` |
| #88 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46146888902-1 | `e2e/workbench-46146888902-1-head` | `64e63a8aeff4132d244d2a2976be747f7927c3e5` | `e2e/workbench-46146888902-1-base` |
| #87 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46146226536-1 | `e2e/workbench-46146226536-1-head` | `5e3514b3ef6a07a4544e0b32e2716e81199c0af1` | `e2e/workbench-46146226536-1-base` |
| #86 | closed | 是 | 否 | [Draft] Integrate CODE_REPOS authorization into Phase 2 Workbench | `code/phase2-dynamic-project-registry-20261128` | `ee0cb484742e251933cefb76b04c2ab3806abf01` | `code/dynamic-project-registry-preview-phase2-20261128` |
| #85 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46145513275-1 | `e2e/workbench-46145513275-1-head` | `17525f335fb24c0644cb693cbec02a218ded7b95` | `e2e/workbench-46145513275-1-base` |
| #84 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46145349433-1 | `e2e/workbench-46145349433-1-head` | `9c8c69bfe5bf2191cfcac3aa62fbb0e5a5fe8d12` | `e2e/workbench-46145349433-1-base` |
| #83 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46144919418-1 | `e2e/workbench-46144919418-1-head` | `a9991e1826273001122a008f3e84f93a730b6c1f` | `e2e/workbench-46144919418-1-base` |
| #82 | closed | 否 | 是 | [Draft] Add isolated Worker Preview for jiuyibanlv | `phase2/jiuyibanlv-isolated-preview-20261128` | `c5b182e2d95123b173b4fd85076d3c23b7880403` | `main` |
| #81 | closed | 否 | 是 | [Draft] Verify inactive Deployment status after cleanup | `fix/deployment-inactive-readback-placement-20261128` | `52ccbdc7d409fc10c34ff70e5c9c71efabb96e8d` | `main` |
| #80 | closed | 否 | 是 | [Draft] Verify Worker Preview cleanup after deletion | `fix/worker-preview-post-delete-verification-20261128` | `f3c90085072b4e89daf7f6ed78e68c405566c8b6` | `main` |
| #79 | closed | 否 | 是 | [Draft] Separate workflow dispatch ref from project preview ref | `fix/relay-workflow-ref-vs-project-ref-20261128` | `63f0734f71e5fcbf110641bf681e880c4a5e379d` | `main` |
| #78 | closed | 否 | 是 | [Draft] Expose safe GitHub dispatch API diagnostics | `fix/dispatch-relay-api-diagnostics-20261128` | `19d2a71ed8cf6a38d83eba378f1a21a592988877` | `main` |
| #77 | closed | 否 | 是 | [Draft] Add controlled GitHub workflow dispatch relay | `automation/dispatch-relay-20261128` | `fdcfd8d2f9e4c1ed215f39c7a4e23cc8b639abaa` | `main` |
| #76 | closed | 否 | 是 | [Draft] Fix isolated Worker Preview for openmanus-gateway | `fix/worker-preview-openmanus-isolation-20261128` | `fbc5eddaf9d05df6575841612e50b856f2ddb741` | `main` |
| #75 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46115333340-1 | `e2e/workbench-46115333340-1-head` | `bf1a8ad1bc8cbc1667c57c61712b14bf3b915c27` | `e2e/workbench-46115333340-1-base` |
| #74 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46114737627-1 | `e2e/workbench-46114737627-1-head` | `f0b4030d18ef3db3431b16c878546030e1702959` | `e2e/workbench-46114737627-1-base` |
| #73 | closed | 是 | 否 | [Draft] Phase 2: dynamic CODE_REPOS project registry | `code/phase2-dynamic-project-registry-20261128` | `ee0cb484742e251933cefb76b04c2ab3806abf01` | `code/workbench-acceptance-phase1-20261128` |
| #72 | closed | 否 | 是 | feat: add isolated Worker Preview workflow | `code/worker-preview-workflow-20261128` | `f2c6aae6da21a83cccc518cf3383d7de4ee3ba92` | `main` |
| #71 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46087348724-1 | `e2e/workbench-46087348724-1-head` | `89fef8a17f70b0c6b11717a5573a0e9630efa1ca` | `e2e/workbench-46087348724-1-base` |
| #70 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46086529418-1 | `e2e/workbench-46086529418-1-head` | `eb909c9ce1d9e9244778178cc785ce7779116934` | `e2e/workbench-46086529418-1-base` |
| #69 | open | 是 | 否 | [Draft] Phase 2: dynamic CODE_REPOS workbench registry | `code/dynamic-project-registry-preview-phase2-20261128` | `b7944cb87988e522400cb64606c49cff52564684` | `code/workbench-acceptance-phase1-20261128` |
| #68 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46084087756-1 | `e2e/workbench-46084087756-1-head` | `424a3f70a9c6389e3c2d02a129a2007dc7f33662` | `e2e/workbench-46084087756-1-base` |
| #67 | closed | 是 | 否 | [Draft] Phase 2 workbench capability gap matrix | `code/phase2-gap-matrix-20261128` | `54d409ff48295b1900a1187d67ab76b8300f8ed0` | `code/workbench-acceptance-phase1-20261128` |
| #66 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46083611287-1 | `e2e/workbench-46083611287-1-head` | `255969c181b5766d6a848a8dd6cc75ceb8bc62cd` | `e2e/workbench-46083611287-1-base` |
| #65 | closed | 是 | 否 | [Draft] Phase 2: cap code-model requests at 60 seconds | `code/phase2-code-model-timeout-20261128` | `04497d7ce9fecd44b8ac02a1e3a8a3b23936595e` | `code/workbench-acceptance-phase1-20261128` |
| #64 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 46082172376-1 | `e2e/workbench-46082172376-1-head` | `81a11eb9e7d549909980e97191ffb73579fd2dfc` | `e2e/workbench-46082172376-1-base` |
| #63 | closed | 否 | 是 | Enable workflow_dispatch for test-project | `code/workbench-e2e-workflow-dispatch-20261128` | `b6698bfd8881818360931116bd351b94d55ba2e3` | `main` |
| #62 | closed | 否 | 是 | Add manual trigger entry for Workbench E2E | `code/workbench-e2e-trigger-entry-20261128` | `9c0fc74afd27e4a8988254336a048a5b34baf3f4` | `main` |
| #61 | open | 是 | 否 | [Draft] Phase 1 workbench acceptance E2E verification | `code/workbench-acceptance-phase1-20261128` | `215d2fbd6e5813a4801c224631cd69f83dd6a6a7` | `main` |
| #60 | closed | 是 | 否 | Add scoped long-lived Cron Issue Agent token | `code/cron-automation-token-20261128` | `10ebd5e6791db793b16c8926f8236cabe1ff64c5` | `main` |
| #59 | closed | 否 | 是 | Add login token display to account profile | `code/account-token-display-20261128` | `ba39c841db22d50c37c6ae9baef287362bb599b4` | `main` |
| #58 | closed | 否 | 是 | Add external cron GitHub Issues code-mode agent | `code/cron-issue-agent-20261128` | `91858021842fdd99c197628108dd42d4345e6aac` | `main` |
| #57 | closed | 是 | 否 | [Temporary validation] renamed-file rejection recovery | `code/validate-rename-reject-20261127-2228` | `2aa845ec0e3b57d1c62bc7c516f70fef621f0ad3` | `main` |
| #56 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45999843633-4 | `e2e/workbench-45999843633-4-head` | `bba9f592808dfb0dc18cd9e7431cb3270703ac92` | `e2e/workbench-45999843633-4-base` |
| #55 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45999843633-2 | `e2e/workbench-45999843633-2-head` | `f10f3ba9ee311575ba668728c4ae6916130d1359` | `e2e/workbench-45999843633-2-base` |
| #54 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45999843633-1 | `e2e/workbench-45999843633-1-head` | `a5488455af1199fbe665d291fbb103e0d751bcef` | `e2e/workbench-45999843633-1-base` |
| #53 | closed | 否 | 是 | Add branch preview workflow | `code/add-branch-preview-workflow-20261127` | `f566f90bc63264e8d315087c3e4d4ca700c16b52` | `main` |
| #52 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45997483813-1 | `e2e/workbench-45997483813-1-head` | `730257c66d932c0bc86193b4c8efbe5b11de605c` | `e2e/workbench-45997483813-1-base` |
| #51 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45996607761-1 | `e2e/workbench-45996607761-1-head` | `e4b0abaa326d9836035e9e920efff1e3c683a003` | `e2e/workbench-45996607761-1-base` |
| #50 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45994438862-1 | `e2e/workbench-45994438862-1-head` | `b2048d3827ed1ae7d0e26fd430126afe9f04e5db` | `e2e/workbench-45994438862-1-base` |
| #49 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45994385174-1 | `e2e/workbench-45994385174-1-head` | `e769b096db87c948a9f2b3a2320016cddf1f2443` | `e2e/workbench-45994385174-1-base` |
| #48 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45991519875-1 | `e2e/workbench-45991519875-1-head` | `8da0497c5dfab4ebb3fd7db397053100cc6a828b` | `e2e/workbench-45991519875-1-base` |
| #47 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45991255489-1 | `e2e/workbench-45991255489-1-head` | `e85714eff239c796db6cfa404ec67e6768b7976b` | `e2e/workbench-45991255489-1-base` |
| #46 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45991141315-1 | `e2e/workbench-45991141315-1-head` | `669bdce95f012215aec83eb692ca5408a173658a` | `e2e/workbench-45991141315-1-base` |
| #45 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45990868504-1 | `e2e/workbench-45990868504-1-head` | `a166c88feed6a2868fdabdb55ed02642bf232e63` | `e2e/workbench-45990868504-1-base` |
| #44 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45990662749-1 | `e2e/workbench-45990662749-1-head` | `03c610a428eb0755c1f580b4285785259870f370` | `e2e/workbench-45990662749-1-base` |
| #43 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45990609580-1 | `e2e/workbench-45990609580-1-head` | `4a8bd5e786d929e4a32a6c1fa5f4cbedfc17d9d0` | `e2e/workbench-45990609580-1-base` |
| #42 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45990446378-1 | `e2e/workbench-45990446378-1-head` | `d7c2d277a3cf5921e5710557871dff1816511dd3` | `e2e/workbench-45990446378-1-base` |
| #41 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45990400693-1 | `e2e/workbench-45990400693-1-head` | `ceeb4689ab7e387dd44e02d38c32c78c252111aa` | `e2e/workbench-45990400693-1-base` |
| #40 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45988601660-1 | `e2e/workbench-45988601660-1-head` | `76c533bf0a0dd2acb8fe86f65d59b25c654291f4` | `e2e/workbench-45988601660-1-base` |
| #39 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45988385392-1 | `e2e/workbench-45988385392-1-head` | `d15525f992c0df2b6c358ce824b5fbe0ad3930e9` | `e2e/workbench-45988385392-1-base` |
| #38 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45988091547-1 | `e2e/workbench-45988091547-1-head` | `a4f2e6eae7228d1dd3e00ed780caf399a62171f4` | `e2e/workbench-45988091547-1-base` |
| #37 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45987634095-1 | `e2e/workbench-45987634095-1-head` | `944c80b61d1c0691460e47b8c08ff10c64f754ff` | `e2e/workbench-45987634095-1-base` |
| #36 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45987441179-1 | `e2e/workbench-45987441179-1-head` | `6564e463f4a08d352c8a18aef4893f35adcf44e5` | `e2e/workbench-45987441179-1-base` |
| #35 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45987233171-1 | `e2e/workbench-45987233171-1-head` | `da0fa390ebcfaca2a7a37f3b449cd44224dc44b9` | `e2e/workbench-45987233171-1-base` |
| #34 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45987156379-1 | `e2e/workbench-45987156379-1-head` | `895955d61333d6e86f9e5e5ebda4bf0bdf930c24` | `e2e/workbench-45987156379-1-base` |
| #33 | closed | 否 | 否 | [E2E cleanup] workbench GitHub API 45986121933-1 | `e2e/workbench-45986121933-1-head` | `6ff060027c7654b7b0dee742ec94f42c227a8c81` | `e2e/workbench-45986121933-1-base` |
| #32 | closed | 是 | 是 | Implement safe project-branch workbench workflow | `code/workbench-git-workflow-20261127-0920` | `c154faec9526372589179ca7eede3f4d07f46a85` | `main` |
| #31 | closed | 否 | 是 | Unify persisted details for every workbench history ID | `fix/workbench-unified-run-history` | `07c3a5ff08ab5615f01fa456991108dc8f31b270` | `main` |
| #30 | closed | 否 | 是 | Fix developer workbench Runner history | `fix/workbench-runner-history` | `f8f4d637401e15c042d087a0e2c5258f1a9f53eb` | `main` |
| #29 | closed | 否 | 是 | Mobile-first compact homepage layout | `ui/mobile-first-homepage-density` | `a2bdb168d4a86026fb7ac2f4dc86a2d36aa7ddb7` | `main` |
| #28 | closed | 否 | 是 | Add homepage simultaneous deploy event button | `feat/homepage-both-event-button` | `0c85b64ada4d6783ff27cd38647aebefd9ccb8ec` | `main` |
| #27 | closed | 否 | 是 | Make CodeRunnerDO monitor Actions after browser disconnect | `fix/persistent-runner-watchdog` | `18e0caf6cdb202577a7cc8ac3b617af71d415264` | `main` |
| #26 | closed | 否 | 是 | Normalize terminal toolbar button styling | `fix/terminal-toolbar-button-consistency` | `d7c6348a90def8dbf2e4fbbe119fb634eca6b8ec` | `main` |
| #25 | closed | 否 | 是 | Fix terminal command input auto-grow | `fix/terminal-command-autogrow` | `84f4f598cce70490932f3f8aca9f3f1234cf33b7` | `main` |
| #24 | closed | 否 | 是 | Keep terminal shortcut buttons without obscuring output | `fix/terminal-shortcuts-horizontal-toolbar` | `189508cacf66198c74a31e9aadc48fe700f51f99` | `main` |
| #23 | closed | 否 | 是 | Fix mobile composer growth and keyboard visibility | `fix/mobile-keyboard-composer-terminal` | `0891f726d9b2e2fcd8d1379048d0a64e0e3eb057` | `main` |
| #22 | closed | 否 | 是 | Fix voice input on iPhone and iPad Safari | `fix/ios-safari-voice-input` | `93fc22c6fe388d08cf17a4c14d42d2914cb267a6` | `main` |
| #21 | closed | 否 | 是 | Restore terminal touch shortcuts and CTRL modifier | `restore/terminal-pre-pr19` | `115239b80af9592abdb49672155e3a4a4ca31c5b` | `main` |
| #20 | closed | 否 | 是 | Revert PR #8 homepage visual refresh | `revert/homepage-visual-pr8` | `5fbfda7373259bf7b490e1b7d75bba0b974c8510` | `main` |
| #19 | closed | 否 | 是 | Revert terminal shortcut UI changes and restore prior input layout | `revert/terminal-shortcut-ui` | `5515a0eb437cf8273541ead1b9af524450b859a3` | `main` |
| #18 | closed | 否 | 是 | Make terminal CTRL shortcut modifier usable | `fix/terminal-ctrl-modifier-input` | `ee5d2a5e230c08b6a466a9266f6c76827a56b9b1` | `main` |
| #17 | closed | 否 | 是 | Keep terminal AUTO-04 acceptance status unpassed | `fix/keep-auto04-unpassed` | `cd81608cc6b5aeb52e01c7b519a9fbb2e12a8a1c` | `main` |
| #16 | closed | 否 | 是 | Restore terminal shortcuts and unify terminal blue styling | `fix/devbench-terminal-shortcuts-blue-theme` | `4840140e4f2a1015c11820d517b324fe8e53d223` | `main` |
| #15 | closed | 否 | 是 | Restore standalone terminal input and separate Pages/Worker logs | `fix/devbench-terminal-separated-from-runlogs` | `04bdccdf9ae12693a460064340921ade4ca2d4ad` | `main` |
| #14 | closed | 否 | 是 | Make acceptance summary derive from npm test results | `docs/acceptance-table-auto-result` | `b503dc0afb0d81f98b93c218cfebc2d559dc5737` | `main` |
| #13 | closed | 否 | 是 | Convert ACCEPTANCE.md to ten executable npm checks | `docs/automated-acceptance-10-items` | `dd9043de31dcfb9de12ab1f481c622bae1c65181` | `main` |
| #12 | closed | 否 | 是 | Separate devbench run logs from terminal with tabs | `fix/devbench-runlogs-terminal-tabs` | `faf086c2a6da562fe15f975140153591d2ca2807` | `main` |
| #11 | closed | 否 | 是 | Add strict iPad and delivery-chain acceptance protocol | `docs/strict-acceptance-checklist` | `35e5c328fb18a3eab6331370942234cbd5e5fa35` | `main` |
| #10 | closed | 否 | 是 | Restore independent preview results and expandable run logs | `fix/devbench-preview-results-and-log-expand` | `698ae8a6e2a3c957c27116c45e63969ee494e402` | `main` |
| #9 | closed | 否 | 是 | Fix devbench script syntax blocking the open button | `fix/devbench-script-syntax` | `0011acca5adb955a406461a3a0ca8a83f59791b0` | `main` |
| #8 | closed | 否 | 是 | Refresh homepage layout and responsive visual hierarchy | `ui/homepage-layout-refresh` | `4dc4875655834e4cf2909c4bd40434789cc88c1a` | `main` |
| #7 | closed | 否 | 是 | Fix deploy-worker short SHA checkout and summary quoting | `fix/deploy-worker-short-sha-ref` | `5258a7bd3d3ca43595020086a7fca1ce46c197b3` | `main` |
| #6 | closed | 否 | 是 | Remove WebContainer preview and fix iPad editor/terminal layout | `fix/ipad-editor-terminal-layout-remove-webcontainer` | `a99fcf113c7572178e4f4fda214f5eb9175e89d0` | `main` |
| #5 | closed | 否 | 是 | Fix simultaneous deployment runner lifecycle | `fix/bug-08-parallel-runner-management` | `e7bc8694c22afc3df2c0a21b6eaa2f78d4a83673` | `main` |
| #4 | closed | 否 | 是 | Fix verification error line navigation | `fix/bug-07-error-line-navigation` | `ee4789948e0c62e67f667e4aad371e960dae5439` | `main` |
| #3 | closed | 否 | 是 | test: harden live health probe assertions | `fix/test-health-probe-assertions` | `150a034f8ad5c5be35f08183767b1db62b7991ab` | `main` |
| #2 | closed | 否 | 是 | Globally replace brittle frontend assertions | `test/global-live-frontend-assertions-20261126` | `03f6f0c8a5ed8afd98d6a3407ff7e7f53378eaaa` | `main` |
| #1 | closed | 否 | 是 | Replace brittle workbench assertions with behavior tests | `test/live-assertions-20261126` | `9d2a1c1f19db3ddde29cb72de17e6199f1932a9b` | `main` |

### 全部远端分支（130）

| 分支 | Head SHA | 保护 |
|---|---|---:|
| `automation/dispatch-relay-20261128` | `fdcfd8d2f9e4c1ed215f39c7a4e23cc8b639abaa` | 否 |
| `backup/main-before-merge-20261201` | `abbe0cdc14497091f1018bfef55108a4569bb944` | 否 |
| `ci/test-project-entry-guard-20261130` | `d8ba91cebb0a2e7c12069dad782d1d714ca3882e` | 否 |
| `code/account-token-display-20261128` | `ba39c841db22d50c37c6ae9baef287362bb599b4` | 否 |
| `code/add-branch-preview-workflow-20261127` | `f566f90bc63264e8d315087c3e4d4ca700c16b52` | 否 |
| `code/agent-project-overview-20261129` | `f87d36ee0f145c23b32f8015d61023a44091af0c` | 否 |
| `code/auto-debug-item2-20261129` | `f8794b3fd65d77a1604722d880f8b6ac52150d5d` | 否 |
| `code/chat-work-integration-20261129` | `9a04b6c0c62d0dc4b39974f1c6bdfa75ad0e331f` | 否 |
| `code/cron-automation-token-20261128` | `10ebd5e6791db793b16c8926f8236cabe1ff64c5` | 否 |
| `code/cron-issue-agent-20261128` | `91858021842fdd99c197628108dd42d4345e6aac` | 否 |
| `code/cron-issue-live-test-20261129` | `64e767c5412e78315e45ffc8f22ebdc71af610a5` | 否 |
| `code/cron-issue-queue-fix-20261129` | `97868408d2fe2d483a31f3ac7713a198637e7d8b` | 否 |
| `code/dynamic-project-registry-preview-20261128` | `6e5cf8f16c6a472ae93d1144e1c46a19c2724f88` | 否 |
| `code/dynamic-project-registry-preview-phase2-20261128` | `b7944cb87988e522400cb64606c49cff52564684` | 否 |
| `code/e2e-workbench-cas-45991141315-1-head` | `55fccac40da48ed1a655ff853ed0982d52c67409` | 否 |
| `code/e2e-workbench-cas-46207887188-1-head` | `b82d9c14413dcff69b5bf21e21ee9cd9d08e21ab` | 否 |
| `code/e2e-workbench-merge-45990400693-1-head` | `22d5f7334ef1b711721d602f2f5781af9026c61e` | 否 |
| `code/e2e-workbench-merge-45990609580-1-head` | `e2f8367ff1b483581dd18deb5065cb4fc623f957` | 否 |
| `code/e2e-workbench-merge-45994385174-1-head` | `5055d2459f65f9ffbee9fa5baac1e20fd0e1ee7d` | 否 |
| `code/e2e-workbench-merge-45994438862-1-head` | `0a695527aaa8221512b94d90ea86cb5b5600270b` | 否 |
| `code/e2e-workbench-merge-46284067073-1-head` | `9d8efde441944b7b0f0680ddb9d382016b8322c6` | 否 |
| `code/editor-ai-completion-20261129` | `2783d9b14383cc431a7f54fa8e2e1ad3ff6edef2` | 否 |
| `code/merge-txn-1795780544124-385174-1` | `be5c3a6822982de2a483ad1faf85877500d95b85` | 否 |
| `code/merge-txn-1795969871442-067073-1` | `1d4254f9b6bf99aa56b40e13ede2685005eaf468` | 否 |
| `code/mobile-workbench-edit-run-20261129` | `f78c02736c9dfbb81514212068121d81d44c4967` | 否 |
| `code/mobile-workbench-quick-actions-20261129` | `ff6f4446f9159eaa0a762b7f3df1e0fd9efa4e7f` | 否 |
| `code/openmanus-gateway-1795912987256-f36bfee0e69f7f3f` | `786534fef6c37a6c018b111a8b18b806a55f4d60` | 否 |
| `code/openmanus-gateway-1795913123932-eb3691046b73cbc4` | `f05c0ae27fa21224e40788a1a1c78e75cc882955` | 否 |
| `code/openmanus-gateway-1795952447358-8321840ec067c5f8` | `2a01633e92834ff7220b26ed7de8ac8fe8494db2` | 否 |
| `code/permission-boundaries-20261129` | `2f915d8484c0ee8bdf9d818b8eca6ec599489356` | 否 |
| `code/phase2-acceptance-matrix-20261129` | `a9c815195403d91c503170b0e34e9d55a47da96f` | 否 |
| `code/phase2-code-model-timeout-20261128` | `04497d7ce9fecd44b8ac02a1e3a8a3b23936595e` | 否 |
| `code/phase2-dynamic-project-registry-20261128` | `ee0cb484742e251933cefb76b04c2ab3806abf01` | 否 |
| `code/phase2-gap-matrix-20261128` | `54d409ff48295b1900a1187d67ab76b8300f8ed0` | 否 |
| `code/project-mwwi03iv-dc5d476889a4884c` | `6fb94c1cedf42e6535ba2b9bde71e4b3d7cab1fd` | 否 |
| `code/project-mwwlgm0z-6678ec1bc95f8454` | `548251728de3365313c825c7f624b30f48a81dc5` | 否 |
| `code/project-mwwlttjf-2584e8577b5b84d3` | `d1cf0c3cbd8d8f10b3c266b8e8e587620149c424` | 否 |
| `code/project-mwwm3tgg-f426bb2a2798c130` | `b5dfe271fc96ff8214cb6cac3bf89c1afd24ace2` | 否 |
| `code/project-mwwm7211-a1e417eac6a160a2` | `81585d18d711da70a807785793b31390141f02b6` | 否 |
| `code/project-mwx0tjw5-fe2f23b6eb58da7c` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx0vfmg-58f52b26e87aac2f` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx0xg3v-2039e63890817176` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx0zaya-447f8f0ed0ad8287` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx3weeg-a66944961305b27a` | `9325a45ff879d68bf66bffeb28c85c722582b717` | 否 |
| `code/project-mwx10b4r-90748d300bdb63ed` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx113qe-557a67e2e6356282` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwx1364r-20fa0e22e44f33b0` | `6fd96410f662c4562c9b4fbd204e7d5ed90f85b5` | 否 |
| `code/project-mwzhlnvf-783066d00048b020` | `3f55aa8bf3b433d2ef5a8d859e7e623532013605` | 否 |
| `code/project-overview-20261129` | `32887ca90a5a29cab69a617ec04ed59860ac4dd2` | 否 |
| `code/run-index-repo-isolation-20261129` | `74422984bff9d96d42fb08c63700c3600f53cba5` | 否 |
| `code/task-id-lineage-phase2-20261129` | `f0f74a730c17cebe09f3f0c7984bdd2f7a3243f2` | 否 |
| `code/task-lifecycle-20261130` | `a2996734d732ea1fb00b74645274ae0741444d7f` | 否 |
| `code/test-project-workflow-dispatch-20261128` | `ae82507f9b182ad03b6b0ed5ffb41b0c3cb9a16e` | 否 |
| `code/unified-task-id-lifecycle-phase2-20261129` | `dd621f4f14615ba99fc90c9924d01d431270f53a` | 否 |
| `code/validate-rename-reject-20261127-2228` | `2aa845ec0e3b57d1c62bc7c516f70fef621f0ad3` | 否 |
| `code/verify-phase2-acceptance-20261128` | `a7466d1913f1ae1016b13b4b250fdea74269c29e` | 否 |
| `code/web-search-evidence` | `1eaa7647296a67ef7b3ec79904257fb5d0c90e49` | 否 |
| `code/workbench-541-expansion-20261129` | `19320c7cd4feb28fa0e2e40293c094953c5c2e82` | 否 |
| `code/workbench-acceptance-phase1-20261128` | `215d2fbd6e5813a4801c224631cd69f83dd6a6a7` | 否 |
| `code/workbench-behavior-tests-20261129` | `64e5c7787d7b949ce4b47e4b6a0364ced5685b2a` | 否 |
| `code/workbench-e2e-trigger-entry-20261128` | `9c0fc74afd27e4a8988254336a048a5b34baf3f4` | 否 |
| `code/workbench-e2e-workflow-dispatch-20261128` | `b6698bfd8881818360931116bd351b94d55ba2e3` | 否 |
| `code/workbench-git-workflow-20261127-0920` | `c154faec9526372589179ca7eede3f4d07f46a85` | 否 |
| `code/workbench-permission-guards-20261129` | `08934f6c63408a1afdd4792c92d1d43757ced140` | 否 |
| `code/workbench-undo-safety-20261129` | `ce691e50d727d64687df01a268c79d3462169d7f` | 否 |
| `code/workbench-user-preferences-20261129` | `cf43d2ae05d85076d0086d1b011b0d2cdce000a0` | 否 |
| `code/worker-preview-workflow-20261128` | `f2c6aae6da21a83cccc518cf3383d7de4ee3ba92` | 否 |
| `diagnostic/cloudflare-build-readonly-20261130` | `0e4d88a499548741c33e5d84494ac0c6cf647537` | 否 |
| `docs/acceptance-table-auto-result` | `b503dc0afb0d81f98b93c218cfebc2d559dc5737` | 否 |
| `docs/automated-acceptance-10-items` | `73926833428759638807ed1ec3d2b74c9d0707eb` | 否 |
| `docs/phase-2-workbench-charter-20261201` | `df7def3b3c846d68f9e4e14520888a95f1791035` | 否 |
| `docs/project-handoff-20261201` | `835d17ca00d41c349398f979829b4ef800fbf078` | 否 |
| `docs/strict-acceptance-checklist` | `35e5c328fb18a3eab6331370942234cbd5e5fa35` | 否 |
| `e2e/auto-debug-diagnostics/smoke-20261129` | `34aad5d4f07cbe41afe8b7ece1e14279551e69ee` | 否 |
| `e2e/code-chat-work/real-chat-api-20261129` | `7611390238baf8117189e8904cacf7e6c79595cf` | 否 |
| `e2e/workbench-45990589494-1-base` | `70b1c48ee3080375b98a376ce5633886053ed8f5` | 否 |
| `e2e-workbench-cas-45991141315-1-base` | `a36cd32858a83fe234e0549f2ea84b50a24bc8f3` | 否 |
| `e2e-workbench-cas-46207887188-1-base` | `80de4ce2d15c99876a7684b062d13910d823d196` | 否 |
| `e2e-workbench-merge-45990400693-1-base` | `467e589533b86e2614433c6b355ec44ba83a3a4f` | 否 |
| `e2e-workbench-merge-45990609580-1-base` | `2e735c85e8436f1cd6ca49b0421a6fd54aac9b4a` | 否 |
| `e2e-workbench-merge-45991141315-1-base` | `1497855528baca54586de6b1b5ba48cbcf6e62e1` | 否 |
| `e2e-workbench-merge-45994385174-1-base` | `e554d974492f96afd7d2b61c07880a2eb956cf7f` | 否 |
| `e2e-workbench-merge-45994438862-1-base` | `0a695527aaa8221512b94d90ea86cb5b5600270b` | 否 |
| `e2e-workbench-merge-46207887188-1-base` | `3f488f0476bb0dfac9197b7db2c918839e58d87d` | 否 |
| `e2e-workbench-merge-46284067073-1-base` | `fb3f9e43e2b71a601cc67c2ab27234590c99ce08` | 否 |
| `e2e-workbench-runtime-46208325955` | `6c10b880d3b53c561ae9af17625903d2d8e617aa` | 否 |
| `feat/homepage-both-event-button` | `0c85b64ada4d6783ff27cd38647aebefd9ccb8ec` | 否 |
| `feat/searxng-web-search-evidence-20261129` | `abe57e5505a38d457c2a4e341972b9e3b9485d23` | 否 |
| `fix/bug-07-error-line-navigation` | `ee4789948e0c62e67f667e4aad371e960dae5439` | 否 |
| `fix/bug-08-parallel-runner-management` | `e7bc8694c22afc3df2c0a21b6eaa2f78d4a83673` | 否 |
| `fix/cloudflare-e2e-build-cleanup-race-20261130` | `fa77a42a103ca24f30326746036320470b1284f0` | 否 |
| `fix/deploy-worker-short-sha-ref` | `5258a7bd3d3ca43595020086a7fca1ce46c197b3` | 否 |
| `fix/deployment-inactive-readback-placement-20261128` | `52ccbdc7d409fc10c34ff70e5c9c71efabb96e8d` | 否 |
| `fix/devbench-preview-results-and-log-expand` | `698ae8a6e2a3c957c27116c45e63969ee494e402` | 否 |
| `fix/devbench-runlogs-terminal-tabs` | `faf086c2a6da562fe15f975140153591d2ca2807` | 否 |
| `fix/devbench-script-syntax` | `0011acca5adb955a406461a3a0ca8a83f59791b0` | 否 |
| `fix/devbench-terminal-separated-from-runlogs` | `04bdccdf9ae12693a460064340921ade4ca2d4ad` | 否 |
| `fix/devbench-terminal-shortcuts-blue-theme` | `4840140e4f2a1015c11820d517b324fe8e53d223` | 否 |
| `fix/dispatch-relay-api-diagnostics-20261128` | `19d2a71ed8cf6a38d83eba378f1a21a592988877` | 否 |
| `fix/ios-safari-voice-input` | `93fc22c6fe388d08cf17a4c14d42d2914cb267a6` | 否 |
| `fix/ipad-editor-terminal-layout-remove-webcontainer` | `a99fcf113c7572178e4f4fda214f5eb9175e89d0` | 否 |
| `fix/keep-auto04-unpassed` | `cd81608cc6b5aeb52e01c7b519a9fbb2e12a8a1c` | 否 |
| `fix/mobile-keyboard-composer-terminal` | `0891f726d9b2e2fcd8d1379048d0a64e0e3eb057` | 否 |
| `fix/persistent-runner-watchdog` | `18e0caf6cdb202577a7cc8ac3b617af71d415264` | 否 |
| `fix/relay-workflow-ref-vs-project-ref-20261128` | `63f0734f71e5fcbf110641bf681e880c4a5e379d` | 否 |
| `fix/terminal-command-autogrow` | `84f4f598cce70490932f3f8aca9f3f1234cf33b7` | 否 |
| `fix/terminal-ctrl-modifier-input` | `ee5d2a5e230c08b6a466a9266f6c76827a56b9b1` | 否 |
| `fix/terminal-shortcuts-horizontal-toolbar` | `189508cacf66198c74a31e9aadc48fe700f51f99` | 否 |
| `fix/terminal-toolbar-button-consistency` | `d7c6348a90def8dbf2e4fbbe119fb634eca6b8ec` | 否 |
| `fix/test-health-probe-assertions` | `150a034f8ad5c5be35f08183767b1db62b7991ab` | 否 |
| `fix/workbench-runner-history` | `f8f4d637401e15c042d087a0e2c5258f1a9f53eb` | 否 |
| `fix/workbench-unified-run-history` | `07c3a5ff08ab5615f01fa456991108dc8f31b270` | 否 |
| `fix/worker-preview-openmanus-isolation-20261128` | `fbc5eddaf9d05df6575841612e50b856f2ddb741` | 否 |
| `fix/worker-preview-post-delete-verification-20261128` | `f3c90085072b4e89daf7f6ed78e68c405566c8b6` | 否 |
| `integration/branch-consolidation-20261130` | `b0b1dadd9fd417b6b919a9c09f1abe104529090e` | 否 |
| `integration/pr60-automation-token-20261130` | `92503a74c1f33b71b78f2905d7143343baa7ef26` | 否 |
| `integration/task-id-lineage-consolidation-20261130` | `af065a30e5f6d6d39e172cf1a80177f526d121cc` | 否 |
| `integration/workbench-stack-main-20261130` | `2b1aff9202b8ad991cd39ab8e94497151d2b0721` | 否 |
| `main` | `8cc5c063f2955a1d74b5a24dc486deaed86c18fb` | 是 |
| `phase2/jiuyibanlv-isolated-preview-20261128` | `c5b182e2d95123b173b4fd85076d3c23b7880403` | 否 |
| `restore/terminal-pre-pr19` | `115239b80af9592abdb49672155e3a4a4ca31c5b` | 否 |
| `revert/homepage-visual-pr8` | `5fbfda7373259bf7b490e1b7d75bba0b974c8510` | 否 |
| `revert/terminal-shortcut-ui` | `5515a0eb437cf8273541ead1b9af524450b859a3` | 否 |
| `test/global-live-frontend-assertions-20261126` | `03f6f0c8a5ed8afd98d6a3407ff7e7f53378eaaa` | 否 |
| `test/live-assertions-20261126` | `9d2a1c1f19db3ddde29cb72de17e6199f1932a9b` | 否 |
| `test/workbench-cloudflare-e2e-trigger-base-20261129` | `92e0fec0e9f290ecfda4f9206615e4aef831f0aa` | 否 |
| `ui/homepage-layout-refresh` | `4dc4875655834e4cf2909c4bd40434789cc88c1a` | 否 |
| `ui/mobile-first-homepage-density` | `a2bdb168d4a86026fb7ac2f4dc86a2d36aa7ddb7` | 否 |
| `validation/task-lineage-preview-20261201` | `09098d7b88759e8fc1a68ccddd0b79fa3556d257` | 否 |
| `workbench/task-manifest-20261201` | `ffc3585cd4acbda39791fa72c4c6f1997da5f1cf` | 否 |

### 使用规则

1. Open、Draft、Closed、Merged 都进入素材清点；Closed/ Draft 不是排除理由。
2. 对每个 PR/分支比较 tree/blob 与 main，分类为：main 已有且有验收证据、main 缺失独有功能、重复/过时实现、测试/文档素材、临时 E2E 清理分支、无法读取/需人工风险判断。
3. 只有确认 main 已有相同实现且有验收证据，才标记去重；旧 Worker/Workflow 不能整份覆盖 main，必须提取增量。
4. 通过去重、冲突检查和受影响测试后可直接合并 main；不需要逐个 PR 再申请授权。合并记录须含源/目标 SHA、差异结论、测试 run、合并 SHA 和合并后验证。
5. 此快照是完整枚举，不等于213个PR和130个分支已逐文件审计完成。逐文件差异矩阵仍按功能价值分批推进，不能把“已列入清单”冒充“已审计”。


## 34. Open PR 依赖关系与 main 差异初筛（2026-12-01）

本节用两种证据交叉判断，避免把“分支落后 main”误判成待合并删除：
- PR compare API 的 ahead/behind 与 merge-base 文件列表，用来识别分支提交是否已进入 main。
- Git tree 对比，用来核对指定路径的 blob SHA；分支树与 main 的整体差异会包含 main 后续新增文件，不能直接把所有缺失路径当成 PR 删除。
- 对 stacked PR，必须同时比较 PR head 与其 base branch，分离继承的上游内容和该 PR 自己的增量。

### 22 个 Open PR 的第一轮结论

**14 个 PR 没有独立 ahead commits，compare main→head 无新增文件差异**：#175、#170、#167、#165、#157、#153、#148、#144、#141、#136、#133、#111、#106、#102。它们的内容已通过后续合并/后代分支进入 main；不需要重复搬运，但仍保留为历史素材与来源证据。

**8 个 PR 仍有需要继续审计的增量**：

| PR | Base 依赖 | 相对 main 的初筛 | 下一步 |
|---:|---|---|---|
| #213 | main | 8个文件，当前原子任务清单实现 | 完成全矩阵测试；通过后 squash 合并 |
| #214 | main | 3个文档文件 | 当前头 CI 通过后合并；文档含完整 PR/分支清单与用户合并规则 |
| #210 | #111 分支 | 相对 main 有9个 merge-base 文件差异；但相对 #111 base 自身只有3个文件增量：`worker.js`、`tests/workbench-acceptance.test.cjs`、`tests/task-id-workflow-context.test.cjs` | 与 #213 先后整合，避免 worker.js 冲突；审查 task_id 来源、生命周期继承及E2E |
| #150 | #148 分支 | 相对 #148 base 有6个文件变化；相对 main 主要剩5个 workflow/测试文件，无新增 frontend/Worker 功能 | 评估移动端测试覆盖与 workflow 改动；不重复搬运 main 已有 UI |
| #155 | #153 分支 | 相对 main 仅1个独有测试文件变化：`tests/workbench-ui.spec.cjs` | 审查这一条补充断言是否覆盖真实缺口；属于测试增量，不是新编辑器实现 |
| #132 | main 旧基线 | SearXNG 搜索证据相关分支，Worker/frontend/provider tests/wrangler/README 有差异 | 用户已明确淘汰“只用 SearXNG”；不整支合并，只检查是否有与供应商无关、仍缺失的搜索证据/适配层价值 |
| #61 | main 旧基线 | 26个 merge-base 文件差异；其中 Cron Issue Agent、账户 token、部分 workflow 文件与 main blob 相同，另有旧 Worker/Preview/workbench 测试差异 | 逐文件提取 main 缺失增量；不以旧版 Worker 或旧 workflow 覆盖 main |
| #69 | #61 分支 | 累计31个 merge-base 文件差异；相对 #61 base 自身有16个文件增量。Cron Issue Agent 多个核心文件已与 main 相同；PR69 的 Worker/Preview workflow 版本明显旧于 main | 重点核对 codeLLM 60秒轮换/一轮耗尽测试、队列选择、项目注册/历史隔离测试；只提取仍缺的增量，不整支合并 |

### Stacked PR 的正确合并顺序

- #210 依赖 #111；#111 本身已无独立 ahead commits，因此把 #210 的3个独有文件增量移植到最新 main/PR213 后的集成分支，不重复合并 #111。
- #150 依赖 #148；#148 已在 main，无需重搬 #148，只审查 #150 的移动端测试与 workflow 增量。
- #155 依赖 #153；#153 已在 main，只审查 #155 的独有 UI 测试断言。
- #69 依赖 #61；先分别审查 #61 相对 main 的独有增量，再审查 #69 相对 #61 的16文件增量。不能把 #69 的累计差异误认为全是 #69 自己的新功能。
- #132 是旧 main 基线分支；即使 PR 仍 Open/Draft，也不能直接以旧 Worker 覆盖当前 main。

### 已知文件差异风险

- PR #69 的 `worker.js` 和 Preview workflows 比 main 旧；整文件合并会回退 main 已有功能。
- PR #150 的 `deploy-branch-preview.yml` 等文件在 base→head 有变化，但最终与 main 内容一致的路径不能重复搬运。
- PR #210 与 PR #213 都改动 `worker.js` 和 Workbench 测试；先合并 #213，再按 PR #210 的 base-relative 3文件增量移植和回归，避免直接合并产生重复/冲突。
- PR #132 的 SearXNG 供应商实现不作为目标架构；只允许提取与搜索供应商无关且经验证仍缺失的部分。

**状态声明**：以上是22个 Open PR 的第一轮依赖与差异初筛，不代表其余 Closed PR 已全部逐文件审计。所有 213 个 PR 和 130 条分支仍在完整素材池中；后续按同一套 tree/blob + merge-base 方法继续审计 Closed、Merged 与历史分支。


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
