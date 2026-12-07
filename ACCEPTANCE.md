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

# OpenManus Gateway — 代码自动化验收规程

> 本文件是代码工作台验收索引，区分 Node.js 自动化测试、Playwright UI E2E 和尚未具备专属自动化测试的待验项。最近一次完整 main test-project Run ID 46490827960（代码 SHA bedc0f80504421f7316cd0594bd6a1cf92cc4971）为 408 项通过、0 项失败、0 项跳过；npm run build 成功。该次 main push 的独立 Pages Preview、四组移动端 Playwright、GitHub lifecycle E2E 与 Workbench merge E2E 均为 skipped，不能算通过。Playwright UI 文件当前有 13 个场景，分别在 Chromium · iPhone、WebKit · iPhone、WebKit · iPhone 13 Pro、WebKit · iPad 9th generation 四个项目执行；不计入 Node TAP 项数。

## AgentOS 大脑能力验收基线（独立于工作台 14 项）

**产品：聚合体 AgentOS — 多模型智能协作与自主交付平台。** 五层能力是对现有 UCK-01～12 的归类，不新增第二阶段 14 项工作台目标，也不以工作台按钮、状态机、部署门禁或单纯 CI 通过替代真实智能能力验收。

### 当前主支快照（2026-12-03，main ce241bed0fe19a09eae59665aef47efc9c77e6c5）

- PR #377 统一认知内核已合并，merge SHA 90e5113ef83fc1264dfae59f3e9ce7f21c60431a。完整验收 Run 46976555366：776/776 tests、Build、四设备、GitHub lifecycle、Workbench merge transaction 通过。该项完成共享 ContextBuilder，不代表五层全部完成。
- PR #389 Feishu 身份绑定已合并，merge SHA d9478757eb752efb511f172945d2da39bb0ae8fe。完整验收 Run 46986315583：793/793 tests、Build、四设备、GitHub lifecycle、Workbench merge transaction 通过。
- PR #353 隔离真实模型 Preview Run 46894526125 的 4 次请求通过初始信息记忆、多轮回忆、接受纠正、下一轮保持纠正值与三步只读规划；只证明当时验收的 /api/chat 与 runWorkChat 路径，不外推为所有入口都已通过真实模型验收。
- PR #385 Dify/工具策略仍开放、未合并。当前 head 5cd0a98475256ce9eac620f7fb415af3f8c57ac5 的 test-project Run 46996760865：818/818 tests、0 fail、0 skipped；Build、Pages Preview、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、GitHub lifecycle、Workbench merge transaction、22 个输出文件 secret-canary 均通过。Preview https://5aac705c.zhineng-et5.pages.dev HTTP 200。
- Workers Builds Build UUID 4a42e2da-abbb-427d-8e25-1863d0947dcc 与上一 head 60c19dec-82b2-421c-8dae-e6cf185e17ac 均在 npx wrangler preview 远程部署阶段失败。只读诊断 Run 46997369585 确认 npm run build 成功，错误码 10067 是 Workers Free 每账户 100 个 Durable Object namespace 上限；不是 JavaScript 编译错误，也不是 KV 配额。诊断仅使用 Cloudflare API GET，没有创建远程资源。远程 Worker Preview 受平台配额阻塞；本地 Workerd runtime E2E 尚待完成，不能记为远程 Worker runtime 已验收或生产健康通过。
- 未验证/不得宣称完成：全入口真实模型等价性、复杂规划质量、Dify 最终用户动态身份映射、完整工具类型 schema/任务级 scope/一次性破坏性审批、记忆 KV 读取失败恢复、Issue Agent 429 回队列、统一 task/checkpoint/trace/recovery 生命周期。

### 五层能力进度

| 能力层 | 当前状态 | 已有实现 / 证据 | 下一缺口 |
|---|---|---|---|
| 1. 理解与记忆 | 部分完成 | PR #377 ContextBuilder；PR #389 Feishu 身份绑定；PR #353 真实模型记忆/纠正验收 | KV 读取失败静默降级；记忆 append 可能在读失败后覆盖旧数据；跨入口真实模型等价性 |
| 2. 推理与规划 | 部分完成 | 三步真实模型只读规划；多步工具循环；Code Mode task Manifest | 跨入口统一计划、依赖、风险和状态契约；复杂任务评测 |
| 3. 行动与协作 | 整改中 | Code Mode 项目权限/审批/checkpoint；PR #385 工具登记门禁、Dify Bearer 与 capability 边界 | Worker runtime 反绕过、参数别名兼容、类型 schema、任务 scope 与审批 |
| 4. 反思与恢复 | 部分完成 | 有界模型循环、超时/池耗尽处理、Code Mode checkpoint/rollback | Issue Agent 直接 HTTP 429 回队列；统一错误分类、重试预算和恢复状态 |
| 5. 持续学习与交付 | 部分完成 | 用户/项目记忆、偏好、task_id、Verification Result、Delivery Evidence 与交付链 | 记忆读取/写入故障保护；Issue/Cron 统一任务生命周期；可编辑记忆反馈闭环 |

### 现有 UCK 对应关系（不新增验收编号）

- 理解与记忆：UCK-01～04、UCK-10。
- 推理与规划：UCK-05～06。
- 行动与协作：UCK-07、UCK-12。
- 反思与恢复：UCK-08～09、UCK-11。
- 持续学习与交付：UCK-09～11。

**执行约束：**先检查历史验收、main、相关 PR 与现有测试；只补可复现缺口；真实模型行为必须在隔离 Preview 验收；失败/未运行/skipped 不得记为 PASS；每项通过后按既定门槛合并并同步本权威清单。其他独立审计十项不属于 AgentOS 五层进度。

## 1. 唯一执行入口与判定规则## 1. 唯一执行入口与判定规则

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

1. 第10项保持冻结；除非出现新的、可复现的生命周期状态错误或取消/重试竞态，否则不触碰其实现与专项测试。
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


## 2026-12-01 第二阶段重启：第 1–3 项真实验收记录

- 工作分支：`restart/phase2-roadmap-20261201`，从 main 基线 `8cc5c063f2955a1d74b5a24dc486deaed86c18fb` 建立；本节记录不代表已经合并 main。
- 第 1 项「项目全景」：复用 main 已有 `codeProjectOverview`、安全路径过滤、凭据脱敏、截断/超限 fail-closed、KV 持久化和模型调用前注入。Node/Build run `46521259563`（SHA `ec23c202bbf8edb4b40026c2fe5032e818ffc3b9`）664/664 tests pass，0 fail；其中 `P2-CONTEXT-001～003` 与 `P2-OVERVIEW-001～007` 全部为 ok。真实 Worker E2E run `46544682773` 再次验证主页 Code Mode 任务在 Agent 执行前生成并读取 `PROJECT_CONTEXT.md`。该文件是用户/仓库作用域的 KV 上下文工件，不写入项目 Git 工作树。
- 第 2 项「自动调试」：同一真实隔离 E2E 对 `frontend/devrun.js` 注入初始化保护回归；真实 `verify-project` 首次失败，现有模型链在 1 次修复后恢复产品代码，原验收测试 blob SHA 保持不变；验证重跑通过，任务分支 Pages Preview 成功，随后临时分支被丢弃。修复上限仍为 2 次，没有新增模型列表或框架。
- 第 3 项「聊天与干活打通」：同一 E2E 通过真实 OpenAI-compatible `POST /v1/chat/completions`、`code_mode=true` 进入所选项目 Agent，并成功创建项目任务；不是直接调用内部代码任务 API 的 mock。
- 第 4 项「可工作的文件编辑器」目前仅确认后端闭环部分：真实临时分支创建、文件读取、保存、回读、Actions 验证和丢弃均通过；手机端文件树/编辑器 UI 的 iPhone/iPad Playwright 与实体设备验收尚未完成，不标记为完成。
- 最终真实 E2E：run `46544682773` success。日志明确包含项目全景生成、真实聊天交接、自动修复、原测试不变、Pages Preview success、工作台文件保存/回读、Run/Verify success、分支丢弃和 Worker/三个 Durable Objects 清理成功。触发分支已自动删除；main SHA 前后保持 `8cc5c063f2955a1d74b5a24dc486deaed86c18fb`。
- 测试脚本修复：前两次真实 E2E 暴露 `/api/code/confirm` 和 Workbench save/verify/discard 调用漏传 `task_id`。已只在重启分支的 `tests/code-auto-debug-cloudflare-e2e.mjs` 中修复，后续 run `46544682773` 完整通过；未修改 Worker 生产逻辑。
- 仍未合并 main、未部署生产。下一步按 14 项顺序进入第 4 项，先核对现有移动端文件树/编辑器实现和 Playwright 素材，再只补真实缺口。


## 2026-12-01 第 4–5 项盘点与验收更新

### 第 4 项：可工作的文件编辑器

- 当前 main 已有文件树、编辑器、软换行 fallback、临时分支保存和 Run/Verify；没有重复新增编辑器框架。
- PR #150 的历史 test-project run `46260367607`：296 tests pass、0 fail、Build pass；Playwright 四个配置（Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9）各 11/11，共 44/44。该 PR 仅保留工作流/测试素材，不应整包合并；main 与该分支的编辑器产品源码无差异。
- 当前 main 的 PR #214 test-project run `46541665667` 中，Chromium iPhone 14 的 13 项里 12 项通过，包含“移动端打开文件、编辑、保存到临时分支并启动验证”；失败的是偏好设置用例，不是编辑器用例，因此 WebKit 后续步骤被 workflow 顺序跳过。
- 真实 Worker E2E run `46544682773` 另行验证了临时分支创建、文件读取、保存、回读、Actions 验证和丢弃。
- 结论：第 4 项的代码与四配置 Playwright 验收已有通过证据；仍未完成实体 iPhone 13 Pro / iPad 9 的人工设备验收，不将浏览器模拟写成实体设备验收。

### 第 5 项：记住人（读取偏好）

- main 已有个人偏好与项目风格的 user/repo scoped KV、授权 GET/PUT API、敏感值拒绝、长度上限、模型提示注入；`tests/code-user-preferences.test.cjs` 的 `P2-PREF-001～009` 在 main test-project run `46521259563` 全部 ok；该运行 664/664 tests pass、0 fail，Build pass。
- PR #153 分支与 main 对比 ahead=0、behind=343、无差异文件，已关闭为重复项（merged=false），保留分支作为素材；没有把已在 main 的功能重复合并。
- UI 偏好设置用例在 run `46541665667` 失败。Playwright artifact 的 network trace 证明，测试使用合成登录令牌，却没有 mock `/api/automation-token` 和 `/api/location`；真实 Worker 对这两个请求返回 401，页面按预期重新显示登录失效遮罩，导致“保存”按钮不可点击。这是测试隔离缺口，不是偏好 API 或保存按钮的已证实产品缺陷。
- 已在重启分支的 `tests/workbench-ui.spec.cjs` 补上这两个认证端点的成功 fixture，避免合成令牌请求真实 Worker；需要本分支下一次完整 test-project / 四浏览器验证确认修复。
- 第 12 项“偏好可编辑、清空和删除”的完整交互仍按原顺序留待后续阶段，不提前宣称完成。

### 当前工作分支差异边界

- `restart/phase2-roadmap-20261201` 相对 main 只包含路线/审计文档、项目全景行为测试、真实 E2E 脚本 task_id 修正和移动端偏好 UI fixture 修正；未修改 `worker.js`，未改 main，未生产部署。
- 项目全景新增行为测试 `P2-OVERVIEW-008～009`：断言上下文先持久化再进入模型提示；项目树/概览不完整或 KV 写入失败时必须在模型调用前停止。
- 下一步先用一个完整 PR CI 验证当前批量改动；通过后整合，再进入第 6 项之前先按顺序处理第 5 项 UI 验收。


## 2026-12-01 PR #215 完整验证通过

- 最新 head `9c8dc0e2d303bc6bcf13e271a578a7ba8c1ec357` 的 test-project run `46548623753`：成功；Node 测试 666/666、0 fail，Build 通过。
- P2-OVERVIEW-008/009 与 P2-PREF-001～009 均在该 run 中逐项通过。
- 四套 Playwright：Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 均完成；之前三组成功、该轮最终 iPad 9 也完成且整个 job success。
- 真实 GitHub API Worker merge E2E 通过：临时目标分支生成正确双 parent merge commit、历史记录正确、目标 ref 指向合并提交、临时分支/记录清理；CAS 并发冲突被拒绝且保留竞争提交；main SHA 未变化。
- 同一 head 的 branch preview workflow_dispatch run `46548647124` 成功。此前 run `46547594372` 的失败根因是测试沙箱未注入 `codeTaskMatches`；已修正依赖装载并由新 run 实证通过。
- PR #215 当前仅改工作流、测试和路线/交接文档，未改 `worker.js`；main 尚未合并，未生产部署。

## 2026-12-01 第二阶段重启验收记录（PR #215）

- PR #215 已合并：merge commit 4ffafc3bef1646d972048190d4a9bda13f3bb8b0；PR head 6586bdd0a14a07d24c440566470e8056adc4adf6。
- PR head test-project run 46553352775：666/666 Node tests、Build、四组 Playwright（Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9）、GitHub branch/PR lifecycle E2E、Workbench merge transaction GitHub API E2E 全部成功。
- 同一 SHA 的 branch preview workflow_dispatch run 46553409949 成功；Pages Preview 已部署到独立预览地址。没有生产部署。
- 合并后 main run 46557515508：Node tests 与 Build 成功；push 事件条件下 Playwright、GitHub lifecycle 和 Workbench merge E2E 为 skipped，明确不计为本次合并后通过；PR head 上述全套 E2E 已通过。
- 合并后 Pages Preview check 成功；diag-report run 46557515334 成功并生成诊断报告提交 86b337b。
- 第 1～5 项的专属证据已记录于阶段章程；第 6 项代码补全仍在盘点/正式验收前，不标记完成。
- Cloudflare Workers Build 外部 check 在 PR head 上长期 pending；未声称通过。它不在当前可见活动 ruleset 中，branch protection 读取接口受限（403）。

## 2026-12-01 第 6 项合并与第 8 项任务检查点实施记录

### 第 6 项：编辑器代码补全撤销（PR #224）

- PR #224 已合并，merge commit：`0fe259424667712b15bad9074d585585d01e96f2`。
- 合并后 main 的 test-project run `46570601916` success；Node 测试、Build checks 成功。
- Cloudflare Pages 生产部署 check success。
- Cloudflare Workers 生产 Build `0e08e31d-acbd-4e5d-8bfb-a961637c383e` success，部署版本 ID：`fd286f38-37c7-4dff-ac86-43ccab130f34`。
- 本次只涉及前端和测试，没有改 `worker.js`。生产 Worker 构建/部署已由 Cloudflare check 确认成功；本记录没有独立的生产 Worker HTTP 200 探活证据，不将其写成已完成线上探活。

### 第 8 项：任务级不可变检查点与显式回滚状态（PR #230 已关闭未合并；唯一 hardening 候选为 PR #239）

- 分支：`workbench/task-checkpoint-rollback-20261201`。
- 最新已完整验证的代码 head：`9a6fc3c701a3e9fbec6c9fda37ca2711688a9d6e`。
- 为 AI 临时分支持久化任务检查点：基准 ref/SHA、任务分支、任务文件原始 blob SHA；手动 Workbench 文件在首次保存时记录原始 blob SHA，后续保存不得覆盖该值。
- 接受修改写入历史时携带检查点；回滚时校验检查点基准 SHA、文件路径和基线 blob SHA，校验不一致则在任何 GitHub 写入前拒绝。
- 显式回滚状态为 `rolling_back`、`rolled_back`、`rollback_failed`。开始状态无法持久化时不执行回滚；回滚结果终态无法保存时不得报告成功。
- 旧历史记录仍保留原回滚路径；不把缺少检查点的历史伪装成新格式。
- 本次尚未把模型超时、取消、验证失败、预览失败等所有失败类型自动接入回滚；这些触发器仍是后续独立工作，不标记已完成。

### PR #230 验收证据

- test-project run `46572099484` success：Node TAP **668/668 pass、0 fail、0 skipped**；Build checks success；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 四组 Playwright 均通过；GitHub branch/PR lifecycle E2E 和 Workbench merge transaction GitHub API E2E 均通过。
- 同一代码 head 的 branch preview run `46572138010` success：临时 Pages Preview 部署成功、curl HTTP 200、Playwright 打开预览成功。
- Cloudflare Pages PR Preview check success。
- Cloudflare Workers Builds 外部 Preview check 与仓库自己的 Build checks 分开记录；在确认其最终状态/原因前，不把它记为通过。
- PR #230 已 Closed + unmerged，其实现仅作为素材；不得重复搬运。当前唯一 hardening 候选是 PR #239，待本节当前 head 的验收记录与合并决策。


### Cloudflare Worker Preview 外部检查归因（只读诊断，2026-12-01）

- 只读诊断工作流 run `46573086558` 检查 Build ID `eeead3dc-a6e7-477c-8cc6-67ddc9319831`，artifact 为 `cloudflare-build-eeead3dc-readonly-diagnostic`。
- Cloudflare 返回 `status=stopped`、`build_outcome=cancelled`。日志证明 `npm run build` 成功，随后开始执行 `npx wrangler preview`；没有看到编译失败，也没有生产部署。
- 该 Build 的来源分支是临时 E2E 分支 `e2e/workbench-46572099484-1-base`，对应临时 trigger `e2e/workbench-46572099484-1-base`；trigger 在 E2E cleanup 时于 `2026-12-01T04:01:44.369Z` 被删除。因此这是临时 E2E trigger 被清理导致的取消，不是 PR #230 的 Worker 代码构建失败。
- Cloudflare Worker Preview 设置显示 PR 分支 `workbench/task-checkpoint-rollback-20261201` 已注册且 `auto_build=true`；但本次读取的最近 50 条 Worker-tag build history 中未找到该精确分支的 build 记录。因此不能声称该 PR 分支的 Worker Preview 已成功。
- PR #230 的仓库 Node/Build、四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 和独立 Pages Preview HTTP 200 均已通过；Cloudflare Worker Preview 仍单独标记为未验证。PR 保持 Draft，不合并、不生产部署。

### 第 8 项补充：检查点持久化失败关闭（本轮修复）

- `P2-CHECKPOINT-005`：新建 Workbench 临时分支后，如果任务检查点无法持久化，必须清理刚创建的 GitHub 分支并删除活动分支记录；清理失败时标记为 `checkpoint_cleanup_required`，后续读取/写入必须失败关闭。
- `P2-CHECKPOINT-006`：手动保存文件前，先把该路径首次读取到的原始 blob SHA 写入任务检查点；检查点写入失败时，GitHub 文件写入调用次数必须为 0。
- `P2-CHECKPOINT-007`：成功保存的调用顺序必须是“持久化原始 blob 检查点 → GitHub 文件写入 → 保存事件记录”；首个 blob SHA 在后续保存中保持不变。
- 重复保存不得覆盖首次记录的原始 blob SHA。保存后的任务事件若写入失败，不得丢失已持久化的原始检查点；结果需明确区分文件保存和事件记录状态。
- 本轮针对原始实现的两个真实缺口：分支创建路径未检查 `codeTaskRecord` 返回值；手动保存路径在 GitHub 文件写入之后才尝试记录检查点。
- PR #230 已关闭且未合并；其分支代码和测试继续作为素材。本轮在独立 hardening 分支修复，不复用关闭 PR 的状态作为验收结论。


## 2026-12-01 第 8 项 hardening 权威验收状态（PR #239）

### 当前代码与分支

- PR：[#239](https://github.com/tianxin1300/openmanus-gateway/pull/239)，Open + Draft，尚未合并。
- 当前 PR head：`b122758b7142b91f215e886a20e65ba11d56612a`。
- 当前 Worker 逻辑最近提交：`82b52aac5b9e3d9ba95a290b6379e92c0419ad89`；之后的提交只扩展 E2E readiness/回归测试。
- PR #230 已 Closed + unmerged；#233、#240 是同一检查点/撤销目标的重复素材，不分别合并。#239 是唯一 hardening 候选。

### 实际修复

- Workbench 分支创建后必须先持久化不可变任务检查点；持久化失败时拒绝继续，必要时保留 `checkpoint_cleanup_required` 状态。
- 活动分支读取、审核、预览、保存入口统一核对 checkpoint version、branch、base ref、base SHA；缺失或错配时 fail closed。
- 手动保存文件前记录第一次观察到的原始 blob SHA；后续保存不覆盖初始值。
- 回滚逐文件核验任务检查点和当前 blob SHA；用户后续编辑不被自动覆盖。
- 自动修复达到上限、验证 workflow cancelled/timed_out、模型修复停留 repairing 超过 120 秒时进入回滚状态；任务终态明确区分 `rolling_back`、`rolled_back`、`rollback_failed`。
- 自动回滚的分支 HEAD 校验和分支清理放在与 Workbench 文件保存共用的 `codeWorkbenchWithLock` 锁内，避免检查 SHA 与删除分支之间的并发保存竞态。锁不可用时 fail closed，不读取后续 HEAD、不删除分支。
- 清理失败保留 pending；任务终态持久化失败不报告回滚成功；检测到分支在验证后变化时保留分支并记录 `rollback_conflict`。
- 现有 Cloudflare Worker E2E 初始化加入 KV 创建后 HTTP 404 有界重试；Worker 部署后连续 3 次 readiness 成功才开始测试，并只对 Cloudflare edge 的 `Script not found` 做有限重试。没有使用生产 KV。

### 最新验证证据

- 当前 head test-project run [46640188979](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46640188979)：Node **682/682 pass、0 fail、0 skipped**；Build checks success；但该 run 在 Cloudflare Pages PR Preview deploy 步骤收到 `Unknown internal error occurred`，因此四设备 Playwright 和后续 E2E 步骤未运行。不能把该 run 标记为完整通过。
- 当前 head 独立 Pages branch preview run [46640238806](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46640238806) success：Build、临时 Pages Preview 部署、curl HTTP 200、Playwright 打开预览全部 success。
- Worker 逻辑 head `82b52aac` 的真实 Cloudflare Worker runtime E2E run [46640010376](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46640010376) success：**110/110 unique L4 live cases pass、0 fail**；真实 Worker HTTP routes、SQLite Durable Object 锁竞争/续租/释放、KV 分支/历史持久化、真实 GitHub merge/rollback 通过；main SHA 保持 `c95d41f046953fe2e32031753f332d91e5a1cfeb`；临时 Worker、DO、KV 和 Git refs 清理成功。
- 较早完整 UI 验收 run [46635623413](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46635623413) success：674/674 Node、Build、四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 全部成功。其后未改前端 UI；后续变更集中在 Worker 自动回滚安全和 E2E harness。
- 当前 head branch preview 已由 run `46640238806` 独立验证；不要把旧 SHA 的完整 Playwright 结果写成当前 head 的新结果。

### 失败与修复记录（保留，不抹除）

- run `46639446482`：Node tests 669 pass / 11 fail。根因是自动回滚锁代码块替换时遗留旧分支冲突处理代码，造成测试抽取的 Worker 函数片段出现非法 return；已由后续提交清除重复代码块，并在当前 head 重新通过 681/681。
- run `46639106132`：真实 Worker E2E 在首次 Durable Object 请求时遇到 Cloudflare edge 的 `Script not found`；临时资源清理成功。现已给 E2E 脚本加入稳定 readiness 和有界重试；当前 head 的 Node tests / Build 已验证脚本语法和静态约束，仍需最新 head 的真实 Worker E2E 再跑一次确认。
- run `46640188979`：Node/Build 成功，Pages preview deploy 返回 Cloudflare `Unknown internal error occurred`；不是应用编译错误。当前 head 的独立 branch preview run `46640238806` 已成功，但完整 test-project 仍需一次完整通过记录。
- run `46639616535` 被后续提交取消；取消前 Chromium 的一个 UI 用例因页面显示 Cloudflare Pages “Nothing is here yet” 而等待 `#wb-open` 超时。该Playwright error-context 显示当时 Preview edge 未提供应用内容，不能归类为产品代码断言失败，也不能算完整 Playwright 通过。
- Cloudflare Workers Builds 外部 Preview check Build ID `1d0cfef2-ccc7-4fc5-b6f4-4d11f74fec59` 仍失败。只读诊断 run [46636049660](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46636049660) 确认 `npm run build` 成功，失败在 Cloudflare Git Preview 的 `npx wrangler preview`：缺少 `previews.kv_namespaces`。现有 KV ID 是生产 KV，明确不复用；没有修改生产配置。真实 Worker E2E 使用隔离 KV 通过，不代表这个外部 check 已通过。

### 当前验收结论与下一步

- 检查点持久化、分支访问 fail-closed、用户后续编辑保护、自动修复失败/取消/超时终态、共享 Workbench 锁等核心逻辑已落地；Node/Build 当前 head 通过。
- 当前 head 独立 Pages Preview 通过；真实 Worker 110/110 已在 Worker 逻辑 head `82b52aac` 通过。
- **第 8 项仍未标记完成、未合并。** 合并门槛：最新 head 的 test-project 完整成功（四设备 Playwright、GitHub lifecycle、Workbench merge/CAS E2E）；最新 head 的真实 Worker E2E 再通过一次。Cloudflare Git Preview 的独立 KV 配置限制作为已归因的外部基础设施问题保留，不得把生产 KV 用作预览。
- 完整验收后合并 PR #239；合并后核验 main test-project、生产 Worker Build/部署和线上 HTTP 200，再在本文件及项目交接记录写入真实 merge SHA 并明确标记“已合并”。未取得 HTTP 200 前不标记线上健康。


## 2026-12-01 12:12 UTC：PR #239 失败根因核对与最新验收

### 当前已核验代码

- PR #239 当前 head：`1bf4fb9d3de069a74e1e5ebb284a6548135c6178`，仍为 Open + Draft，未合并。
- main 保持 `c95d41f046953fe2e32031753f332d91e5a1cfeb`。
- 当前 head 的 `worker.js` blob 与真实 Worker E2E 成功验证的 head `0e020373cc69a92a27f089a8c2e567d7011f0a7a` 完全相同：`8a5fdb50d86fa092464c6903b6f2e573597b5071`。之后仅修正测试静态断言，没有再改 Worker 业务代码。

### 已确认的失败原因和修复

- run `46639446482`：自动回滚函数替换时留下重复的旧冲突处理代码，导致函数片段出现 `Illegal return statement`，11 项测试失败。提交 `82b52aac` 清理重复块，并将 HEAD 检查和分支清理放在共享 Workbench 锁内。
- runs `46637200026`、`46637356853`：`P2-AUTO-003` 静态断言期待旧的回滚结果文案，与实际 `repair_limit` 返回文案不一致。随后修正结果文案，当前完整测试已通过。
- run `46640856264`：`ACCEPTANCE.md` 中误用了被自动化规程禁止的人工视觉材料表述，触发已有文档约束测试；后续改为 Playwright error-context 描述，不再把自动化失败误写为人工验收证据。
- run `46640953090`：Cloudflare Worker E2E 的临时 workers.dev 边缘路由返回 HTML 404。E2E 脚本加入仅针对 Cloudflare edge Page/Script not found 的有界重试和稳定 readiness；最新独立 Worker E2E 已成功。
- run `46641307263`：测试新增的 Cloudflare favicon 静态断言本身有非法正则转义，Node 报 `SyntaxError: Invalid regular expression flags`，620/621。先后两次修正中，提交 `c2fefc74` 仍多转义一层，导致 run `46642171948` 681/682；提交 `1bf4fb9d` 改为普通 JS 字符串断言，并在提交前按实际源码字符验证匹配。最新 run 已全绿。保留这些失败记录，不将中间失败 run 计为通过。

### 最新完整验证

- test-project run [46642496373](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46642496373)，head `1bf4fb9d`：**682/682 Node tests pass，0 fail，0 skipped**；Build checks success；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 四组 Playwright success；GitHub branch/PR lifecycle E2E success；Workbench merge/CAS E2E success。
- branch preview run [46642534367](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46642534367)：Pages Preview 部署 success，curl HTTP 200，Playwright page.goto HTTP 200。
- 真实 Cloudflare Worker runtime E2E run [46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762)，Worker blob 与当前 head 完全相同：**110/110 unique L4 live cases pass，0 fail**；真实 Worker HTTP routes、SQLite Durable Object 锁竞争/续租/释放、KV 分支/历史持久化、隔离 GitHub merge 均通过；main SHA 未变，临时 Worker、DO、KV 和 Git refs 清理成功。
- Cloudflare Pages 外部 check success。

### Cloudflare Workers Builds 外部失败的只读归因

- 当前 head 外部 Workers Builds check 对应 Build ID `c083d411-d1ad-4da0-b66f-a092a4820d39`。只读诊断 run [46643622942](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46643622942)，artifact `cloudflare-build-c083d411-readonly-diagnostic`。
- Build metadata 显示来源分支是临时 E2E 分支 `e2e-workbench-merge-46642496373-1-base`，commit 是当前 PR head `1bf4fb9d`；对应临时 trigger 在 E2E cleanup 时删除。
- Cloudflare 日志明确：`npm run build` 成功；失败发生在 `npx wrangler preview`，因为配置缺少 `previews.kv_namespaces`。Cloudflare 错误输出了 KV ID `b7af651ce05a42049c6da51921ccbcd7`。Build API 最终显示 `stopped/cancelled`，同时 trigger 的 `deleted_on` 与 E2E 临时分支清理时间吻合。
- Worker Preview 列表中 PR 分支已登记且 `auto_build=true`，但本次 Worker-tag build history 没有 PR 分支本身的匹配记录；本次失败 build 来自 E2E 临时分支，不是 PR 分支独立 Worker Build。
- **不得把上述 KV ID 直接写入 Preview 配置**：它可能是现有生产 KV；没有确认隔离 namespace 前，不得把生产数据绑定给 Preview。当前没有修改 Cloudflare 配置、生产 Worker 或生产 KV。
- 结论：该外部 check 的失败根因是 Cloudflare Git Preview 缺少独立 KV preview binding，且触发来源是临时 E2E 分支；不是 `npm run build` 或 PR Worker 代码语法失败。该外部 check 仍标记 failure，不得伪报通过。

### 当前结论

- PR #239 的仓库 Node/Build、四设备 Playwright、Pages Preview HTTP 200、真实 Worker 110/110 E2E 均通过。
- Cloudflare Workers Builds 外部 check 仍失败，已归因但未修复其 Preview KV 配置；没有把生产 KV 用作预览。
- PR #239 继续 Draft，不合并、不生产部署；main 未改变。后续若要修 Cloudflare Preview，必须先建立/确认独立 Preview KV namespace 或明确排除临时 E2E 分支自动构建，不能复用生产 KV。


### Cloudflare Workers Builds 进一步复核（2026-12-01 12:22 UTC）

- 当前 PR 分支的最新 Workers Builds check 对应 Build ID `446ab2a4-634f-4e29-a579-6aece100efa9`；只读诊断 run [46645364036](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645364036)，artifact `cloudflare-build-446ab2a4-readonly-diagnostic`。
- 与此前临时 E2E Build `c083d411` 不同，这次 Cloudflare Build metadata 明确显示 source branch 为 `workbench/task-checkpoint-rollback-hardening-20261201`，trigger 未删除，属于 PR 分支本身的 Worker Preview 构建。
- 日志再次确认 `npm run build` 成功；失败发生在 `npx wrangler preview`：缺少 `previews.kv_namespaces` block。
- 已比较 PR 分支与 main 的 `wrangler.toml`：blob SHA 完全相同，文件没有 `[previews]` / `[[previews.kv_namespaces]]` 配置；现有 `[[kv_namespaces]]` 的 ID 为 `b7af651ce05a42049c6da51921ccbcd7`。这是当前生产 Worker 配置引用的 KV ID，不能复制到 Preview。
- 因此，当前外部 Worker Preview check 失败的确定根因是：**PR 分支没有绑定独立的 Preview KV namespace**。不是 Worker JS 编译错误，也不只是临时 E2E trigger 清理。
- 修复选项需要 Cloudflare 资源/配置变更：建立独立 Preview KV namespace 并在 `wrangler.toml` 配置 `previews.kv_namespaces`，或明确关闭/排除此 PR 的 Cloudflare Worker Preview 自动构建。当前没有执行任何 Cloudflare 写操作，也没有改生产 KV/Worker。
- 当前 PR #239 仓库 test-project 仍为 682/682、四设备 Playwright、GitHub lifecycle、Workbench merge/CAS E2E 全通过；Pages Preview HTTP 200；真实 Worker runtime E2E 110/110。**但 Workers Builds 外部 check 仍 failure，PR 继续 Draft，不合并。**


## 2026-12-01 12:31 UTC：PR #239 当前 head 最终复核（以本节覆盖旧 head 状态）

- PR #239 当前 head：83ae3aee82dae831d154304f3d0d8fbc5cf4aa3b，Open + Draft，base main，未合并。
- main SHA：c95d41f046953fe2e32031753f332d91e5a1cfeb，本轮未变。
- 当前 head 完整 test-project run [46645624507](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645624507)：682/682 Node tests pass，0 fail，0 skipped；Build checks success；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 四组 Playwright success；GitHub branch/PR lifecycle E2E success；Workbench merge transaction GitHub API E2E success。
- 同一 head 独立 Pages Preview run [46645653736](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645653736)：Build、临时 Pages Preview 部署、curl HTTP 200、Playwright 导航 HTTP 200 均 success。
- 当前 head 的 worker.js blob SHA 为 8a5fdb50d86fa092464c6903b6f2e573597b5071，与真实 Cloudflare Worker runtime E2E 成功 run [46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762) 所验证的 Worker blob 完全相同；该 runtime run 110/110 live checks pass，覆盖真实 Worker routes、KV、Durable Object 锁竞争/续租/释放及隔离 GitHub merge，临时 Worker/DO/KV 清理成功，main SHA 未变。该证据覆盖相同 Worker 代码，但不是对文档/测试文件变更的重新 runtime 部署。
- 最近失败 run [46643933958](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46643933958)：Node 测试第 132 项 ACCEPTANCE.md: ten code acceptance items each map to an executable npm test and exclude manual iPad sign-off 失败；根因是验收文档内容触发既有人工设备证据约束正则，不是 Worker 功能回归。该文档断言问题在后续文档提交修正，当前 46645624507 的完整 682 项通过证明修正有效。
- 当前 PR #239 变更 12 个文件，核心 Worker 代码与真实 runtime 成功版本一致；当前完整仓库 CI 和独立 Pages Preview 已在最新 head 通过。
- Cloudflare Workers Builds 外部 Preview check 仍 failure：PR 分支 Build ID 446ab2a4-634f-4e29-a579-6aece100efa9；只读诊断 run [46645364036](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645364036) 确认 npm run build 成功，npx wrangler preview 因缺少独立 previews.kv_namespaces 配置失败。现有 KV ID 属生产绑定，不得复用；没有修改 Cloudflare 资源/生产配置。此项是单独的 Preview 配置阻塞，不得记为通过。
- 结论：PR #239 仓库完整 CI、四设备 Playwright、GitHub/Workbench E2E、Pages HTTP 200 和相同 Worker blob 的真实 runtime 110/110 均有证据；外部 Cloudflare Worker Preview check 仍失败。PR 继续 Draft，不合并、不生产部署，直到 Preview 隔离配置问题按安全方式解决或明确豁免其非阻断属性。


## 2026-12-01 第8项最终合并记录（覆盖此前尚未合并的旧状态文字）
- PR #239 已于 12:41:19 UTC 合并，merge SHA `897139675a5917665a26a623826857ca903985e6`。
- PR #255 已于 12:53:31 UTC 合并，merge SHA `d71e282cdeff5e9f29dd0cdb87ddba74390099af`。
- 第8项 immutable task checkpoint、rollback safeguards、KV read fail-closed 已进入 main；不再重复开发或合并 #233/#240 的同类功能。
- #255 head test-project `46649313532` 和 Pages Preview `46649391892` 均 success；合并后 main test-project `46650685433` success。
- #255 分支 Cloudflare Workers Builds 的失败根因由只读诊断 run `46650630389` 查明：`npm run build` 成功，`npx wrangler preview` 缺少独立 `previews.kv_namespaces` 配置。不可使用生产 KV ID。合并 SHA 的 Workers Builds 状态仍须记录最终结论。
- 手动 Cloudflare runtime E2E `46649244062` 的隔离 KV namespace 404 是单独的测试环境问题；未修改生产 Cloudflare 资源。


## 2026-12-01 13:02 UTC：权威交接同步（覆盖此前快照状态）

### 当前主线与验证
- PR #257（权威交接文档）已合并；merge SHA：`54e3f9c4b9c2b24ffc25b9d2e528bed00a84ab5e`。
- 该合并后的 main 验证 run `46651677063` 已完成，结论 `success`，验证 SHA 为上述 merge SHA。
- 随后 main HEAD 已前进到 `afd045d9091ccdc0d01bee0a877d9c2f77b12b12`；后续验证和 PR 比对以实时 main HEAD 为准，不把旧 SHA 当作当前 HEAD。
- PR #239（第8项检查点主实现）与 #255（KV 读取异常 fail-closed）均已合并；合并后 main test-project run #46650685433 success。第8项不再重复开发/合并 #233/#240 同类实现。

### PR 去重与状态修正
- PR #221 已添加 superseded 说明并关闭；旧交接内容由 #257 合并后的 `ACCEPTANCE.md` 与 `PROJECT-HANDOFF-2026-12-01.md` 取代。
- PR #245、#167、#170、#175 在本次核验时均已是 closed + unmerged；没有把 closed 误记为 merged。
- PR #257 已 merged；#239、#255、#224、#219、#215、#208 等已合并成果按各自 merge SHA 记录，不重复搬运。
- PR #111 与 #210 仍 open + Draft。#111 head `dd621f4f14615ba99fc90c9924d01d431270f53a` 相对当前 main 有 21 个独有提交；#210 head `af065a30e5f6d6d39e172cf1a80177f526d121cc` 在 #111 head 上再增加 5 个提交。#210 的增量触及 `worker.js` 与任务工作流测试；#111/#210 的分支历史还包含旧 Preview workflow 和前端改动。
- 不允许把 #111 或 #210 整支直接合入 main。先逐文件核验 main 缺失的行为，提取最小独立功能单元，确认现有测试/真实运行覆盖后再决定是否补丁。尤其不为“合并分支”而整包覆盖 `worker.js` 或旧 Preview workflow。

### 当前执行边界
- 第8项已完成；第9项权限边界素材 #167/#170 已关闭且不能重复搬运其旧分支；仍需从 main 当前入口核查真实权限缺口。
- 第10项任务生命周期仍为部分实现。优先核对 #111 的 durable task identity/lifecycle 与 #210 的 workflow task_id binding 增量，覆盖重复派发、分支归属、刷新/重连、取消/重试及子运行 lineage；模拟测试不能替代真实 Worker/Actions 验证。
- 所有状态以最新 GitHub PR 元数据、main SHA 和实际 workflow run 为准；本文件历史段落保留作时间线，不得将其中旧的“未合并/待合并”快照覆盖本节最新结论。


## 32. 2026-12-01 第9项权限边界补强：历史回滚前置授权

### 查出的真实缺口
- `codeRollback` 包装函数此前先读取用户的回滚历史，并可能先写入任务 `rolling_back` 事件，之后才进入 `codeRollbackUnlocked`；主人权限校验只在更深层的写入保护中执行。
- 这导致已登录但非主人的请求虽然最终不能完成 Git 回滚，却可能在被拒绝前触发历史读取和任务状态写入，违反“拒绝必须发生在任何副作用之前”的权限边界。

### 修复与测试
- 在 `codeRollback` 的第一段加入 `codeOwnerGuard`；非主人立即返回 HTTP 403，不读取历史、不写任务状态、不获取项目锁、不调用 GitHub。
- 扩展 `P2-PERM-014`：非主人请求携带回滚确认仍须在 history read / lock / rollback 之前被拒绝；主人请求缺少确认时仍在 history read 前返回 409。
- 新增 `P2-PERM-019`：从真实 `userFromReq` 与公开路由分支验证 verify、deploy、both、retry、branch merge、branch discard、rollback 七个入口的缺失/无效/过期令牌拒绝，以及认证用户身份向权限处理函数的传递。
- 测试夹具增加 `codeOwnerGuard` 默认依赖，保持只测试底层回滚算法的既有用例隔离；专门权限测试使用 Worker 的真实 guard。

### 验证状态（代码 head `52ceac03b800097a0e34253471f05c9a3411243d`）
- `test-project` Run `46655462197`：Node `Execute tests` 与 `Build checks` 已 success；四设备 Playwright 与后续 E2E 步骤仍在运行，未提前记为全流程通过。
- 独立 Pages Preview Run `46655495995`：测试、构建、临时 Pages Preview 部署、curl HTTP 200、Playwright 打开检查均 success。
- Cloudflare Workers Builds 外部检查 Build ID `a3fd7130-5efb-43a4-a0b1-459851b03f0d` 已失败。只读诊断 run [46656761233](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46656761233)，artifact `cloudflare-build-393eea59-readonly-diagnostic`，确认 `npm run build` 成功，失败发生在 `npx wrangler preview`：缺少 `previews.kv_namespaces`。Wrangler 建议的 KV ID `b7af651ce05a42049c6da51921ccbcd7` 与 `wrangler.toml` 现有生产 `[[kv_namespaces]]` ID 相同，不能复制到 Preview；没有创建资源或修改生产配置。当前没有可确认的独立 Preview KV namespace，因此外部 Worker Preview Build 仍是已知阻塞项。
- PR #259 保持 Open + Draft；本次未改 main、未执行生产部署、未改生产 Worker/KV/Cloudflare 配置。

### 后续
- 等待四设备 Playwright、GitHub lifecycle E2E、Workbench merge transaction E2E 和 Cloudflare Workers Builds 的最终状态。
- 如最终 head 全部必需检查通过，再由本 PR 进入第9项合并评估；未通过则先读取具体失败日志修复。


## 2026-12-01 13:39 UTC — PR #259 第9项完整设备与工作台 E2E 结果

- 验证对象：PR #259 分支 `fix/permission-bound-confirmation-20261201`，代码 head `27d9c969f700106a62bd08ff8e633a89e28ae961`。
- `test-project` run `46657097581`：job `142676580228` completed / success。Node `Execute tests`、`Build checks`、Playwright 浏览器安装与缓存、独立 Pages PR Preview 部署均 success。
- 四组移动端 UI E2E 全部 success：Chromium · iPhone 14、WebKit · iPhone 14、WebKit · iPhone 13 Pro、WebKit · iPad 9th generation。
- GitHub branch and pull-request lifecycle E2E success；Workbench merge transaction GitHub API E2E success。
- 此 run 的全部 job steps 均 completed / success；不是仅 Node 测试通过。Node suite 报告为 684 tests / 684 passed / 0 failed（该数字只代表 Node TAP，不包含 Playwright 场景数）。
- 本结果是 PR 分支的自动化与设备模拟验收，不等同于真实 iPhone/iPad 人工验收，也不代表生产部署。
- Cloudflare Workers Builds 外部 Preview check 仍有独立已知阻塞：`npm run build` 成功，但 Wrangler Preview 缺少独立 `previews.kv_namespaces`；生产 KV ID 不可复用。未创建 KV、未改生产资源/配置。该外部 check 不得标成通过。
- PR #259 仍 Open + Draft；main 未修改，未生产部署。第9项代码与本次 GitHub/Pages 自动化验收通过，但在独立 Worker Preview 环境阻塞解决/经授权接受前，不宣称全部交付完成。


## 2026-12-01 13:50 UTC — PR #259 文档 head 全量 CI 最终结果

- 验证 commit：`5451e4cdab918ce3bf1d35929ead247da532cadd`（仅更新验收/交接文档，Worker 代码与前一已验收代码 head 相同）。
- `test-project` run `46659674384`：completed / success，job `142685633263` 的全部步骤 completed / success。
- Node `Execute tests`、`Build checks`、隔离 Pages PR Preview deploy 全部 success。
- 四组 Playwright UI E2E 全部 success：Chromium · iPhone 14、WebKit · iPhone 14、WebKit · iPhone 13 Pro、WebKit · iPad 9th generation。
- GitHub branch and pull-request lifecycle E2E success；Workbench merge transaction GitHub API E2E success。
- Node TAP 684/684 passed、0 failed；该数字不含 Playwright UI E2E。
- Playwright 报告 artifact：`workbench-playwright-46659674384-1`（artifact ID `15492888996`）。
- 同一 commit 的独立 branch preview run `46659660203` completed / success：测试、Build、临时 Pages Preview 部署、curl HTTP 200、Playwright 打开检查均通过；Cloudflare Pages check success。
- Cloudflare Workers Builds 外部 check Build ID `e8c272ba-9b01-4372-8895-7c18a0716c8c` completed / failure。已知根因仍为 Wrangler Preview 缺少独立 `previews.kv_namespaces`；之前只读诊断 run `46656761233` 已证明 Wrangler 建议的 KV ID 与生产 KV ID相同，禁止复用。该外部 check 不计为通过；没有 Cloudflare 资源/生产配置变更。
- PR #259 仍 Open + Draft，未合并；本次没有 main 修改或生产部署。


## 2026-12-01 14:04 UTC — 第9项最终复验与第10项最小测试提取合入

- PR #259 最新代码/文档 head `136575e1e05e3830b7f6f9f0b2fd4ade716a4e50`，test-project run `46661172002` completed / success：684/684 Node tests passed、0 failed；Build checks passed；四设备 Playwright（Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9）全部 passed；GitHub branch/PR lifecycle E2E 与 Workbench merge transaction E2E passed。
- 同一 head 的独立 branch preview run `46661211793` completed / success：Node tests、Build、临时 Pages deploy、curl HTTP 200、Playwright 打开检查全部 passed。
- 之前文档 head `0de762b` 的一次失败由新增验收措辞触发既有文档 guard；在 `136575e` 修正文案后，上述完整复验通过。没有代码回归。
- 从 #111 提取的唯一明确测试覆盖差异通过 PR #262 合入：merge commit `d09bccbea014d00969d81a07692f846eac5e157d`，仅修改 `tests/code-run-index-isolation.test.cjs`，新增 RUN-ISOLATION-12，分别断言 durable task history 保留 `request_id`、Actions `run_id`、scope-bound `log_key` 和 `run_url`。
- main post-merge test-project run `46663063558` completed / success：684/684 tests passed、0 failed，Build checks passed。该 push run 的移动端 Playwright 与 GitHub/Workbench E2E 按工作流配置 skipped；它们在 PR #262 的完整 run `46661680016` 中全部 passed。
- PR #262 的独立 branch preview run `46661752182` completed / success，包含 curl HTTP 200 与 Playwright 打开检查。
- main 的 diag-report run `46663063677` completed / success，自动生成提交 `a4ba4554ba47aed0a6ad7f1c7ae1cba1aa36a7c1` 仅修改 `diag/report.txt`（164 additions / 164 deletions），不涉及产品代码；本次未观察到该自动提交继续触发 diag-report 循环。
- PR #111 与 #210 已在逐项去重后关闭（未合并）；其任务身份/工作流上下文功能已在 main，唯一 RUN-ISOLATION-12 覆盖差异已由 PR #262 提取并合入。不得重新合并这两个旧栈。
- Cloudflare Workers Builds 外部 Preview check 仍因缺少独立 `previews.kv_namespaces` 而失败；禁止复用生产 KV ID。未创建 Preview KV、未修改生产配置。
- PR #259 保持 Open + Draft；没有合并或生产部署。Worker Preview 外部配置阻塞仍未解决。


## 第10项 — 任务状态与实时日志（main 当前实现覆盖）
- 主实现包括稳定 task_id、用户/仓库/任务隔离的持久化记录、阶段标签与有界 phase_history、Actions 子运行 lineage、远端刷新、取消确认、失败任务重试及并发操作锁。
- 专属回归：`tests/code-run-index-isolation.test.cjs` 中 RUN-LIFECYCLE-01～22（含 05B 幂等取消）与 RUN-ISOLATION-12；`tests/task-id-workflow-context.test.cjs` 中 TASK-WORKFLOW-01～11。
- 覆盖重点：终态覆盖陈旧活动阶段、刷新读取远端 Actions 状态、取消未获 GitHub 确认前不报已取消、并行任务仅重跑失败 child、成功 child 保留、重复取消/重试只派发一次、持久化异常后锁释放、request_id/run_id/log_key/run_url 不混用。
- 判定：第10项实现及自动化验收已完成。仅当真实运行中出现可复现的新状态/日志缺陷时重开；不重复建设 task_id 或生命周期基础设施。


## 第11项专项验收补充：测试结果闭环

### 当前已具备的闭环行为

- **失败摘要：** `.github/workflows/verify-project.yml` 在 install/test/build 失败时生成 `OpenManus verification diagnostics` Check Run；按 `request_id` 写入 `external_id`，对 Bearer、GitHub token、API key 等敏感值脱敏，并限制摘要长度与日志片段数量。
- **关联测试重跑：** 自动修复写入任务临时分支后，使用新的 request_id 重新派发 `verify-project.yml`；`codeAutoDebugTick` 只读取与当前 request_id 对应的诊断 Check Run，不能误用其他任务的旧摘要。
- **重试上限：** 自动修复最多 2 次；达到上限后进入任务分支回滚/终态处理，不继续无限循环。
- **失败恢复：** 取消/超时可触发安全回滚；若分支 head 已被用户后续修改则保留分支并记录冲突；清理或锁获取失败时保留可恢复状态，不误报回滚成功。
- **派发失败闭环：** PR #267 增加 P2-AUTO-RUNTIME-013～015，验证文件写入失败不会继续派发验证、验证重派失败不会误报修复成功、Pages 预览派发失败会持久化 failed 状态和用户警告。

### 专属测试映射

- `tests/code-auto-debug.test.cjs`：P2-AUTO-002/003/004/008/009/012，覆盖失败摘要读取、修复次数上限、成功验证后才开放审批、request_id 关联诊断和 Check Run 脱敏输出。
- `tests/code-auto-debug-runtime.test.cjs`：P2-AUTO-RUNTIME-001～015，覆盖失败后修复并重新验证、预览顺序、达到上限回滚、诊断缺失时不盲目调用模型、取消/超时、用户后续编辑保护、清理失败、回滚锁失败，以及 PR #267 新增的三种派发/写入失败。
- PR #267 已 squash merge：`f9a0508c59262b6b66e9472aad88c79421dd0bb7`。合并前 test-project run `46666935232` completed/success：687/687 Node tests、0 failed、0 skipped；四组 Playwright 各 13/13；GitHub branch/PR lifecycle E2E 与 Workbench merge transaction E2E 均通过。

### 诊断报告口径纠正

`diag_v110.py` 原先把单文件命令 `node --test --test-reporter=spec tests/code-mode-providers.test.cjs` 标题写成“npm test（node --test tests/*.cjs）”。其 91/91 结果只是 code-mode-providers 单文件冒烟测试，不是完整测试集。修正后必须明确显示“聚焦冒烟测试”，不得用于替代 `npm test` 全量结果。本节对应的静态回归测试确保报告标题与实际命令一致。

### 尚未宣告完成的边界

PR #267 的完整 CI 是合并前分支证据；当前 main 合并后的完整 test-project run 尚需单独核实。diag/report.txt 的 91/91 单文件冒烟结果不计作 main 全量测试通过。在 main post-merge 全量测试结果确认前，第11项保持“主链与自动化覆盖已具备，主支后验收待核”，不提前标记完成。


### Playwright 浏览器缓存作用域

GitHub Actions 的 `pull_request` 与功能分支 `workflow_dispatch` 使用不同的缓存作用域；同名 key 并不保证这两类事件能读取对方分支写入的缓存。修复方式是在 `main` push 时也执行 Playwright 浏览器缓存恢复/安装步骤，使默认分支成为两类工作流共同可读的缓存来源。两条工作流继续使用相同的操作系统、架构和 Playwright 版本 key；后续 PR 与独立 Pages Preview 应优先恢复默认分支缓存。首次在 main 建立该缓存可能需要一次安装，之后不得每个 PR 重复下载。


## 2026-12-01 第11项/第12项重新核验（以 main 实际代码与运行记录为准）

### 第11项：精准相关测试重跑仍缺失

- 已合并 PR #267、#276；PR #276 head run `46674632176` 完整成功（691/691 Node、0 fail/skip、Build、四设备 Playwright、GitHub lifecycle E2E、Workbench merge transaction E2E）。
- main push run `46676060710` 完整成功（691/691 Node、0 fail/skip、Build）。这证明全量验证通过，不证明精准相关测试重跑已实现。
- `.github/workflows/verify-project.yml` 仅接收 `request_id` 和 `ref`，每次执行完整 `npm test` 与 `npm run build`；没有 test file/name filter 或失败测试定位输入。自动修复后重新派发的是全量验证。
- 因此第11项的失败摘要、重试上限、恢复保护已覆盖，但“只重跑相关测试”仍是明确缺口，不能标记全部完成。

### 第12项：现有能力与真实缺口

- P2-PREF-001～009 已覆盖个人偏好 API、授权、敏感值拒绝、长度上限、个人跨项目共享、项目风格 repo 隔离、个人偏好 API 清空与旧版迁移；Workbench UI 有读取/编辑/保存用例，但缺少清空 UI 专项验收。
- P2-MEM-001～007 已覆盖项目聊天记忆按 user + repo 隔离、白名单、最近 20 条保留、目标仓库读写和与 Workbench history key 隔离；当前是 Agent 自动追加，不具备用户管理 CRUD UI/API。
- P2-OVERVIEW-001～009 已覆盖项目全景生成、敏感值脱敏、安全路径、完整性、KV 持久化和失败关闭；`/api/code/project-context` 目前只有 GET，项目 `PROJECT_CONTEXT.md` 没有用户编辑/清空 API/UI。
- 第12项继续保持部分完成；不重复开发已存在的偏好读写和记忆隔离。

### 缓存与诊断报告

- main push run `46676060710` 保存默认分支 Playwright cache key `Linux-X64-playwright-1.56.1-browsers-v2`。
- branch preview run `46674727833` 明确 cache hit、browser downloads skipped，Pages HTTP 200 与 Playwright open 均通过。
- `diag/report.txt` 现明确把 91/91 标记为 code-mode-providers 单文件冒烟测试，不再混同完整 npm test。


## 2026-12-01 — 前后端修改授权与路线范围规则

- 用户明确授权：现在及以后，助手均可修改前端和后端代码；只要改动属于聚合体已经约定的项目路线规划/14项阶段目标及其必要的修复、测试、验收、文档，就不需要再逐次单独询问前后端文件修改许可。
- 授权覆盖 `worker.js`、前端文件、API/路由、工作流、测试及配套文档；仍必须先检查 main 与现有分支，优先最小差异，避免重复实现，不引入路线外功能或新框架。
- 执行规则：在临时分支实施；补充针对性回归测试；运行相关测试及项目要求的完整验证；检查失败日志并修复；CI/预览验收通过后再按既定流程合并 main。未经明确要求，不直接改 main、不做生产部署、不写入生产密钥或资源。
- 该授权不等于允许扩大功能范围；每项改动必须能对应路线目标、已确认缺口或修复测试所需的最小变更。若遇到不可逆外部操作、生产资源变更或超出路线范围的功能，仍需另行确认。



## 2026-12-01 22:30 UTC — Cron Issue Agent 大文件上下文修复（PR #314，验证进行中）

### 根因与最小修复

- 隔离诊断发现：Issue Agent 对仓库文件的读取依赖 GitHub Contents API 的 inline `content`；当大文件响应不包含可用正文时，文件可能被跳过，导致模型上下文缺失。
- 修复改为先从 Git Tree 获取文件路径与 blob SHA，再通过 Git Blob API 读取文件内容并按 base64 解码。
- Issue 正文明确点名的文件现在属于必需上下文；任何必需文件缺失或读取失败都会阻止任务进入完成态，不允许用不完整上下文标记 `bot:done`。
- 更新 `tests/code-mode-providers.test.cjs` 的 GitHub API Mock，使测试覆盖 Git Blob 读取路径；新增 `tests/issue-agent-context.test.cjs`，覆盖 blob 读取契约、必需文件识别和读取失败时禁止完成的保护。
- 本次不改 `worker.js` 业务逻辑、不改正式 `cron-issue-agent.yml` 调度/领取逻辑，不引入框架。

### 已有验证证据（隔离诊断分支）

- 诊断 run [46759130238](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46759130238) completed / success。
- 同一 run 的聚焦上下文测试：3/3 passed、0 failed；完整 `tests/code-mode-providers.test.cjs`：94/94 passed、0 failed。
- 真实 Cron Issue Agent 使用临时 Issue #313 执行；日志确认 `repo_context_loaded` 包含 `worker.js` 与 `tests/code-mode-providers.test.cjs`，模型回复引用 `worker.js` / `codeLLM`，Issue 成功标记 `bot:done` 并由诊断工作流自动关闭。
- 该诊断 run 仅为临时隔离 Issue 的真实流程验证；不等同于 PR #314 的全部 CI，也不等同于生产部署或真实用户任务长期运行。

### PR #314 状态与范围

- PR：[ #314 — fix: preserve required repository context in Cron Issue Agent ](https://github.com/tianxin1300/openmanus-gateway/pull/314)，分支 `fix/issue-agent-large-file-context-20261202`，head `eea335d7a2a55ed3b53cf24c60cf9a5312e886d5`。
- 仅包含三个文件：`.github/scripts/issue-agent.mjs`、`tests/code-mode-providers.test.cjs`、`tests/issue-agent-context.test.cjs`；未把只读生产诊断或临时 E2E 工作流带入 PR。
- 截至本记录：PR 保持 Open + Draft；PR test-project run [46759702885](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46759702885) 仍 in_progress。Node Execute tests 与 Build checks 已 success；Playwright/后续 GitHub 与 Workbench E2E 尚未完成。
- 同一 PR head 的 Cloudflare Pages Preview 与 Cloudflare Workers Preview checks 均已报告 success；这是隔离 PR Preview，不是 production 部署。
- main 未修改，PR 未合并，未执行生产部署。PR 全部必需检查通过前不得将此修复记为合并或交付完成。



### 2026-12-01 22:41 UTC — PR #314 全量 CI 复核补记

- 最新完整 test-project run [46760610394](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46760610394)：**709 tests / 709 pass / 0 fail**。
- Node 执行、Build checks、Playwright Chromium iPhone 14、WebKit iPhone 14 / iPhone 13 Pro / iPad 9th generation、GitHub PR 生命周期 E2E、Workbench merge transaction E2E 全部 success。
- Pages 临时预览 HTTP 200、Playwright readiness probe success；对应独立 branch preview run [46760701152](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46760701152) success。
- 同一 PR head 的 Cloudflare Pages check success，但 **Cloudflare Workers Builds check failure**，构建 UUID 为 `4f7e645b-eb24-4506-98f1-e666d8bf5c23`。此项尚未取得构建日志并查明原因，不能记为通过；需要只读查询该 build 的状态/日志后再判断是否为 PR Preview 构建配置问题或外部构建失败。
- 当前 PR #314 仍 Open + Draft，mergeable=true；main 未变更。GitHub test-project 与 branch preview 通过不覆盖 Cloudflare Workers Builds 红叉。
- 下一步：只读获取 Cloudflare build UUID 对应的构建详情和日志；确认失败原因后，若属 PR preview 配置则最小修复并复测。不得触发生产部署。


### 2026-12-01 22:44 UTC — Cloudflare Workers Builds 红叉根因核查更正

- 只读 Cloudflare Builds API 已成功返回 build UUID `4f7e645b-eb24-4506-98f1-e666d8bf5c23` 的详情和完整日志。
- 该 build 的 `build_outcome=cancelled`、`status=stopped`，不是代码构建失败；`npm run build` 明确输出 `Success: Build command completed`。之后才进入 `npx wrangler preview`，日志停在临时安装 `wrangler@4.170.0`。
- Cloudflare build 元数据明确指向临时分支 `e2e-workbench-merge-46760610394-1-base`、提交 `6e1321c9fd165b937df1d0d7175672a1d989646e`，并非 PR #314 head。
- GitHub test-project run [46760610394](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46760610394) 的 Workbench merge transaction E2E 日志确认：该测试创建 disposable base/head refs，在验证合并与 CAS 后于 22:40:19 清理这些 refs；Cloudflare build 于 22:39:52 开始、22:40:22 被标记 cancelled。时间顺序与临时分支在 Cloudflare preview 构建完成前被清理相吻合。
- **结论：该红叉是 Cloudflare 对 Workbench E2E 临时分支构建的取消记录，不是 PR #314 的源码构建失败，也不能视为 PR #314 的 Workers Preview 验收失败。** 这是基于 build branch/SHA、构建日志和 E2E cleanup 日志的证据判断；没有证据表明需要改 PR 代码或生产配置。
- PR #314 当前 head 为 `9391e067911ed1d627fb9c6e0f597fe19c84b7e0`，base 为 `6924365321b0c630ca5635408c4e723c8b849743`，保持 Open + Draft、mergeable=true。针对该最新 head 的 test-project run [46762444774](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46762444774) 已通过 Node tests 与 Build checks、Pages preview 和 readiness probe；四设备 Playwright 当时仍在执行，必须等完整 run 结束后再记最终结果。
- 不改代码、不触发生产部署、不合并 PR。临时 E2E 分支的 Cloudflare build 取消不应通过改业务代码“修复”；如需后续消除噪音，应在专门工作项中调整 E2E 临时分支与 Cloudflare Builds 的触发/清理协调。


## 2026-12-02 — 防止重复提交与重复 Actions 消耗（强制执行）

- PR #333 本轮出现逐文件连续提交；每个 commit 触发 `pull_request synchronize`，导致 test-project 多次启动、中间 SHA runs 被取消，并反复触发 branch-preview。该做法是执行错误，不是有效的增量验证。
- **禁止**同一修复批次逐文件提交、每次保存即 commit、在 CI 运行期间为同一目标连续追加小 commit，或重复 dispatch 已有验证。
- 多文件修改必须先全部读取、一次性完成 patch 与差异审查，再使用单个 Git tree / 单个 commit 原子提交。
- 每个提交 SHA 只启动并等待一轮必需验证；先等该 SHA 的必需 checks 终态。失败先查原始日志，按根因集中修复，再提交一个修复批次。
- 不重跑已成功 job；不把 cancelled run 当失败或成功；不为制造进度重复创建 PR/Issue/Preview。
- 提交前检查净差异，内容已存在或无差异时不提交。每批记录唯一 commit SHA、workflow run ID 和终态。
- 本轮最终 head `79f9af81a45ce78b9443c11e47badbe9a7e0fe02`：test-project [46799786446](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799786446) success；branch-preview [46799820755](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799820755) success。中间 SHA 的取消运行不计入验收。


## 2026-12-02 — Cron 预览响应禁止写入 Actions 日志

- 复核发现 Cron `preview-smoke` 原先会打印 HTTP 错误响应正文、成功原始 JSON 和意外模型回复片段。未确认发生实际凭据泄露，但这些远端响应不应直接发布到 Actions 日志。
- 修复为仅记录 HTTP 状态、响应字节数、回复字符数；响应内容只在 runner 临时文件/进程内用于判定，不输出、不上传 artifact、不写入 Issue。
- 已增加静态回归测试，防止重新引入原始响应打印。
- 修复前基线 PR #333 head `086390f`：test-project [46801480485](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46801480485) 25 步 success；Branch Preview [46801509853](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46801509853) success。
- 此项只关闭一个已识别的输出面风险；第 7 项整体仍待真实 Cloudflare runtime 验证。


## 2026-12-02 — 移动端未保存状态回归修复

- 最新 CI run [46803050713](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46803050713) 的 Chromium iPhone 14 UI E2E 失败；Branch Preview [46803072865](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46803072865) 成功。
- 修复 Monaco 降级到普通文本框时未保存状态提示被降级诊断遮蔽的问题；保留原诊断并追加“有未保存的修改”。
- Playwright 测试改为真实换行输入，并在验证测试中先确认未保存状态；保留原有确认次数、取消后不启动验证等行为断言。
- 仅在完整 CI 全绿后才允许合并 main；当前尚未合并。


## 2026-12-02 — PR #333 秘密隔离集成合并验收

- 完整 CI：[46852361800](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46852361800)，最终 success；设备测试覆盖 iPhone 14 Chromium、iPhone 14 WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit，均通过；秘密输出扫描、GitHub 生命周期 E2E、Workbench 合并事务 E2E 均通过。
- 独立 Branch Preview：[46852400248](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46852400248) success，HTTP 200 与页面 readiness 均通过。
- Playwright artifact `workbench-playwright-46852361800-1` 已成功上传，263146 bytes。
- PR #333 已合并至 main，squash merge SHA：`5c19f6d7279f2dd24d062d6c6fd6b24e98801923`；main 当前基线以该 SHA 为准。
- 真实 Cloudflare runtime 仍因此前 KV 配额 429 / Preview 服务异常未完成验证；第 7 项不可仅凭本轮 GitHub CI 绿灯宣告整体验收通过。


## 2026-12-02 — 第 8 项并发互斥新增验收契约（进行中）

### CONCURRENCY-DO-01 — Durable Object lease 过期恢复
自动化测试：`tests/code-mode-providers.test.cjs` — `CONCURRENCY-DO-01: CodeRunnerDO rejects live leases and recovers expired leases`。

覆盖：同一 scope 的有效 lease 阻止第二个 claim；touch 更新 lease；过期 lease 不再阻止新任务；非 owner request_id 不能释放当前锁。

### CONCURRENCY-DO-02 — repo/ref 作用域
自动化测试：`tests/code-mode-providers.test.cjs` — `CONCURRENCY-DO-02: runner lock identity is shared by repository and ref, not user-wide`。

覆盖：锁身份以规范化 repo 与 ref 构造，不再仅按用户共享；缺少 repo/ref 的请求 fail closed。

**当前限制：** 这两项只验收第一批锁粒度和租约恢复，不代表 FIFO 排队、Workbench/Preview/auto-debug 跨入口互斥或真实 Durable Object 并发 E2E 已完成。相关缺口仍为未通过/未验收。

- CONCURRENCY-DO-03（追加到 persistent runner watchdog 测试）：后台 watchdog 在不依赖浏览器轮询的情况下，必须释放与 repo/ref 作用域一致的 Runner DO 锁；断言核对 DO ID 与 request_id。

## 2026-12-02 — 第 8 项跨入口锁新增验收契约（进行中）

- `ACCEPTANCE WORKBENCH-RUNNER-LOCK-01`：验证 Workbench 写操作以活动临时分支作为 Runner lock ref，并在执行后释放同一 request_id。
- `ACCEPTANCE WORKBENCH-RUNNER-LOCK-02`：同 repo/ref 已有 workflow Runner lock 时，Workbench 操作不得进入回调或触发 CODE_CLAIMS 锁。
- auto-debug repair 通过既有 Workbench 锁 wrapper 执行；`tests/code-auto-debug-runtime.test.cjs` 为隔离单测提供透明的 lock stub，实际行为由 Workbench 锁专项测试覆盖。


# 项目正式名称与阶段进度

## 项目名称：聚合体 AgentOS

**定位：多模型智能协作与自主交付平台。**

“聚合体”作为产品品牌保留；“AgentOS”描述其核心方向：统一理解用户目标与项目上下文，复用现有模型池和工具体系，完成任务规划、执行、失败恢复、测试验证与交付。不是另起一个独立框架，也不是单纯聊天模型聚合器。

## 2026-12-02 — AgentOS 第一阶段：对话上下文闭环（进行中）

### 本阶段目标
让 Agent 在任务拆解与 Work Agent 路径中获得有界、可信的多轮上下文，并通过真实模型验证“记忆—纠正—后续保持”。

### 已完成的代码工作
- 独立分支：`code/agent-conversation-capability-20261202`。
- Draft PR：[#353 Agent 对话上下文注入与预算保护](https://github.com/tianxin1300/openmanus-gateway/pull/353)。
- `worker.js`：`/api/chat` 显式接收 history；只保留 user/assistant；最近 12 条、单条 3,000 字符、总计 12,000 字符；去重当前 user；完整提示词和短提示词兜底均注入历史。
- `frontend/index.html`：任务拆解入口从当前活动对话提取最近 12 条 user/assistant 消息传给 `/api/chat`，避免后端新增参数但前端调用方不传历史的空修复。
- `tests/agent-conversation-capability.test.cjs`：覆盖 Agent parser、同轮工具结果回灌、跨轮历史注入、六步上限、角色过滤/预算、兜底路径和前端任务拆解历史传递。
- 保留原模型池轮换、工具执行、危险操作确认和任务权限边界；未修改主聊天 `/v1/chat/completions` 的模型供应商顺序。

### 隔离真实模型验收
- 使用现有专用 GitHub Secret `PR60_PREVIEW_OPENROUTER_KEYS`，仅写入命名 Worker Preview 的 `OPENROUTER_KEYS`；通过 `wrangler preview secret list` 只核对 secret 名称存在，不读取或打印密钥值。
- Worker Preview 使用独立 KV namespace 与 Cloudflare Preview 隔离资源。AgentOS 测试 profile 使用合成 `who/chat` 标识，不写入 Workbench 测试 fixture，不访问生产 KV/DO。
- 真实评测覆盖：多轮回忆、用户纠正、下一轮保持纠正值，以及在只读/不访问生产/不提交代码约束下的三步规划。
- 最新成功 run [46894526125](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894526125)：Worker Preview HTTP 200、Preview 专用密钥名称验证、4 次真实模型请求全部通过；Actions 输出 PASS 与请求数，不输出模型原始回复或密钥。
- Preview URL：`https://wb-agentos-ctx4-20261202-openmanus-gateway.tianxinyuan881.workers.dev`（测试完成后已删除）。
- 清理 run [46894791922](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894791922) success：Worker Preview 删除、独立 KV namespace 删除、Cloudflare 资源 HTTP 404 复核、GitHub Deployment 状态 inactive 全部通过。

### 验收边界与状态
- 初始 stub/构建验证 run [46890966914](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46890966914) success；对应 Pages branch preview run [46891035503](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46891035503) success。它们只覆盖当时的代码 SHA，不等于后续改动或真实模型通过。
- 真实模型评测已通过 run [46894526125](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894526125)，隔离资源清理已通过 run [46894791922](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894791922)。最新完整仓库 CI / 四设备 E2E 仍待本 PR 最新 head 的 Actions 终态。
- **当前状态：真实模型对话验收通过；完整仓库 CI / 四设备 E2E 待验收；未合并 main，未部署生产。**
- 只有真实模型评测、全套仓库 CI、Pages/Worker Preview HTTP 200 与验收清单均通过后，才将 PR #353 合并 main 并执行生产 Worker 部署；部署后必须再验证线上 HTTP 200 与模型 API 健康。


### 隔离 Preview 首次运行故障记录（2026-12-02）
- Worker Preview 首次创建 run [46893369134](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46893369134)：独立 KV namespace 创建成功，但既有 Workbench 测试 fixture 写入返回 Cloudflare HTTP 429；真实模型步骤因此未执行。
- 失败清理流程已删除本次创建的隔离 KV namespace；没有创建 Worker Preview、没有写入生产 KV，也没有调用模型。
- 根因不是 Agent 代码：本轮 AgentOS 真实模型测试不需要 Workbench 认证 fixture。已调整 Preview workflow：request_id 以 `agentos-` 开头时跳过 Workbench fixture seed/API ownership 测试，使用独立 chat/who 标识运行只读 Agent 对话评测；其他 Worker Preview 仍保留原有 fixture 与认证隔离测试。
- 该调整不是忽略 HTTP 429：只移除本次不相关的 fixture 写入，AgentOS 真实评测仍必须通过实际 Worker Preview 与真实模型请求。


### 真实模型第一次有效对话评测记录（2026-12-02）
- Worker Preview run [46893717756](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46893717756)：Worker Preview 创建、专用密钥注入、密钥名称验证与 HTTP 200 均通过；Preview/KV 在失败后清理成功。
- 同一轮 Agent 真实模型评测中，多轮回忆、用户纠正、下一轮保持纠正值的四轮对话已通过；第五个独立规划请求超时（安全诊断分类 `timeout`，未执行工具）。
- 因为第五个请求超时，整组评测仍判失败，不能记为整体通过。已将规划约束合并到首轮记忆请求，减少一次模型调用；仍保留对三步格式、只读约束和不访问生产约束的断言。


### AgentOS 真实模型验收最终通过（2026-12-02）
- Worker Preview 创建与真实模型验收：[46894526125](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894526125) success。
- 专用 Preview 密钥存在性核验通过；Worker HTTP 200；真实模型 4 次请求通过多轮回忆、纠正、下一轮保持纠正值、三步只读规划。
- 此前 run [46893717756](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46893717756) 中，前四轮回忆/纠正通过，但第五次独立规划请求超时；因此将规划约束合并到首轮提示，减少一次模型调用后通过。失败尝试保留为证据，不覆盖为成功。
- Worker Preview 与 KV 清理：[46894791922](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46894791922) success；Cloudflare 资源已删除并复核，Deployment 状态 inactive。
- 本次只验证 `/api/chat` / `runWorkChat()` 的显式历史注入，不宣称整个主聊天、飞书、项目记忆和代码工作台已经统一为单一长期记忆系统。

## 2026-12-03 — 第 2 项首批回归失败分析与修复（待复验）

- 首轮完整 test-project 在旧 head 45b4969ce72ab89a1d147f9608476808da64f691 失败：Run [46928281172](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46928281172) 与后续受控 dispatch Run [46928960415](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46928960415)。Node 测试报告为 759 项、752 通过、7 失败；失败发生在 Execute tests，Build/Preview/设备 E2E 未执行。秘密扫描通过。
- 失败原因已定位：自动修复与项目任务测试的 VM harness 未注入新 codeEditProposalNormalize；TASK-MANIFEST-05 测试夹具把换行符多转义一层；P2-STRUCTURED-001 暴露出 10 字符分隔符可能被 5–9 字符正则从中间截取。
- 后续分支提交已修正两个测试 harness 和 Manifest 测试夹具；提交 cd193b9bf114e127211ebebadd1e0317f52a3202 为 SEARCH/REPLACE 起始、分隔、结束标记增加边界约束，并补充超长分隔符回归断言。
- **当前判定：修复已提交，尚未复验。** 旧 head 的失败不能覆盖新 head；必须对最新分支 head 重新运行完整 Node/Build/Preview/四设备 E2E 后再判断。未合并 main，未部署生产。


## 2026-12-03 — 第 2 项首批修复复验（代码测试通过，完整验收待补）

- 用户于 2026-12-02T16:55:37Z 在 PR #77 发布受控调度评论；Dispatch relay 成功识别并启动 `test-project`，Run [46929561420](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46929561420) 对应 PR #376 分支 `fix/structured-output-contracts-20261202` 的精确 head `69786240037a1dda517bb41ae3f87059c2c16c81`。
- Run 结果 success：Execute tests 共 759 项，759 pass、0 fail；Build checks success；秘密扫描通过。
- 本次事件为 `workflow_dispatch`，因此独立 Pages Preview、Chromium 预检、iPhone 14 Chromium/WebKit、iPhone 13 Pro、iPad 9 WebKit、GitHub branch/PR lifecycle E2E、Workbench merge transaction E2E 均 skipped。不能将其记为完整设备/预览验收通过。
- 本次确认旧 head 上 7 个失败已在最新代码 head 上清零；Node 测试与构建门禁通过。剩余完整 Preview/设备 E2E 需通过受控调度器的 PR 事件路径补验。
- 第 2 项剩余结构化契约仍未完成：Verification Result、Delivery Evidence、General Agent Tool Call schema。已检查现有实现：验证运行记录目前直接保存 GitHub Actions 状态字段，运行日志/phase_history 有持久化但无独立版本化验证结果 normalizer；交付历史目前是通用记录行；Agent Function Calling 已有 OpenAI 格式兼容映射，但未见统一严格 tool-call schema。后续必须在现有逻辑上最小补齐，不新建重复执行框架。
- PR #376 仍未合并；未改 main，未部署生产。

## 2026-12-03 — 第 2 项剩余三类结构化契约实现（待 CI 验证）

- 在现有 `worker.js` 任务记录、GitHub Actions 状态刷新和 Groq Function Calling 路径上增加严格 schema normalizer，没有引入新框架或新的执行循环。
- Verification Result：版本化 `version: 1` schema，校验 Actions run ID、workflow/ref、40 位 head SHA、状态/结论、HTTPS run URL、更新时间和有界 Job 列表；运行刷新后写入运行记录，并同步到对应任务记录。
- Delivery Evidence：版本化 `version: 1` schema，绑定 task_id、repo、Workbench 临时分支和 40 位合并 commit SHA，可记录预览状态/链接、PR 链接及验证 run IDs；Workbench 合并成功后写入任务记录。历史证据在后续任务更新时也会重新校验。
- General Agent Tool Call：校验 OpenAI 兼容工具定义、参数 schema、tool_choice、工具调用 ID/函数名和 JSON object arguments；无效模型调用不再返回给上游。
- 新增 `tests/structured-output-contracts.test.cjs`，覆盖三类 schema 的合法、非法、越界、未知字段和未声明工具等情况。
- 当前实现提交：`b261814`、`c9edd6a`、`1f6417f`、`687d231`；测试文件提交：`7550bf0`。上述新测试及 Worker 改动尚未由最新 head 的 CI 运行验证，不计为通过。
- 本次仍仅修改 PR #376 分支；未合并 main，未部署生产。

### 2026-12-03 补充：契约边界加固

- Verification Result 状态枚举补齐 GitHub Actions 的 requested/waiting/pending 等生命周期状态；历史任务记录中的既有 verification_result / delivery_evidence 在每次更新时也会重新严格校验。
- Agent Tool Call 进一步拒绝重复 call ID 和未知 envelope 字段；上下文转换时丢弃没有对应 assistant tool_call 声明的孤立 tool 消息，避免把损坏的工具往返交给模型。
- 新增测试覆盖重复 call ID、交付 PR 证据的未知字段等边界。
- 当前最新分支 head：`57d26c6cab9ca1c9cfbf993b817f2cab723bbf70`。以上新增测试尚未由此 head 的 GitHub Actions 执行；必须以最新 head 的 Run 结果为验收依据。

## 2026-12-03 — 第 2 项结构化契约最新 head 复验（Node/Build 通过，完整 E2E 待补）

- 最新 head：`9d005c7246badc06c789da77c5777c282ab0494f`。为修复 Delivery Evidence 新增逻辑对应的 Workbench VM harness 缺少真实 `codeDeliveryEvidenceNormalize` 依赖问题，测试 harness 现在从同一份 Worker 源码提取并注入该 normalizer；没有用宽松 stub 替代生产逻辑。
- 受控 relay Run [46939031139](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46939031139) success；精确 SHA 的 test-project Run [46939067354](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46939067354) success。
- Run 46939067354 的 Execute tests：763 项，763 pass、0 fail、0 skipped；Build checks success；secret canary 扫描通过（8 个输出文件未发现 canary）。
- 本次事件为 `workflow_dispatch`：Pages Preview 部署步骤、Chromium readiness、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、GitHub branch/PR lifecycle E2E、Workbench merge transaction E2E 均 skipped。不能将本次 Node/Build 通过记为设备或 GitHub 生命周期验收通过。
- Cloudflare Pages 自动分支预览评论报告最新提交 `9d005c7` 部署成功：`https://fix-structured-output-contra.zhineng-et5.pages.dev`。这只证明 Pages branch preview 部署成功；本轮 test-project 没有对该 URL 执行浏览器 readiness 或设备 E2E。
- **当前判定：结构化契约相关代码已在最新 head 通过 763 项 Node 测试与 Build；完整 Pages 浏览器/四设备/GitHub 生命周期/Workbench 合并事务验收仍待补。** PR #376 仍开放，未合并 main，未部署生产。


## 2026-12-03 — 第 2 项结构化输出契约：完整 PR 验收通过，准备合并

- 验收对象：PR #376，分支 `fix/structured-output-contracts-20261202`，测试 head `d8f6b80d5d6628e3c70f151e66e72505f39a6d76`；main 基线 `84b68614f22fac57f03f40ef39d712d88e9e126f`。
- PR 事件 test-project Run [46941760724](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941760724) success。21 个主要步骤全部 success：Execute tests、Build、独立 Pages Preview 部署与 Chromium readiness、iPhone 14 Chromium、iPhone 14 WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、secret canary 输出扫描、GitHub branch/PR lifecycle E2E、Workbench merge transaction E2E。
- GitHub lifecycle E2E 确认临时分支/提交创建并清理、临时 PR 创建后关闭且未合并、main SHA 不变。Workbench merge E2E 使用真实 GitHub API 验证 Worker 合并 helper、双 parent merge commit、历史记录、文件落树、临时 ref 清理；并验证 CAS 并发冲突被拒绝且竞争提交未被覆盖，main SHA 不变。
- 同一代码 head 的独立 Pages Preview Run [46941896254](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46941896254) success；预览 URL `https://bedf044d.zhineng-et5.pages.dev/` HTTP 200，Playwright Chromium readiness 连续两次通过。
- 本次是 PR 事件完整验收；四组设备、GitHub 生命周期和 Workbench merge transaction 均实际执行并通过。早先 763/763 的 workflow_dispatch 结果仅作为较早 head 的独立测试证据，不替代本次完整 PR head 验收。
- **结论：第 2 项结构化输出契约实现已在该 head 完成完整 PR 验收，具备合并条件。** 本记录写入时 PR 尚未合并；合并后补记 main merge SHA 与合并后状态，不得把预览部署称为生产部署。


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


---

## ### PR #346 — KV polling write amplification（2026-12-03）

**状态：已验收、已 squash 合并；主支代码检查通过。**

- PR: [#346](https://github.com/tianxin1300/openmanus-gateway/pull/346)
- PR head: `d926e26b121f608828df829a52f0e3b6bb7a79fb`
- squash merge: `b131e498b1b589bcf04add0fdd5e96390a9b4411`
- 当前 main 后续诊断报告提交：`93b8ac392d84ddc7df4b7a6c76bc5eae6d1f1eaa`（仅更新 `diag/report.txt`）
- 完整 PR 验收 run: [46970757226](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46970757226) — **success**
  - Node tests：764/764，0 failed
  - Build checks：success
  - Chromium 与 WebKit headless 实际启动及 data URL 页面导航：均 PASS
  - 独立 Pages Preview：部署成功；HTTP 200 与 Chromium readiness probe 通过
  - Playwright：Chromium · iPhone 14、WebKit · iPhone 14、WebKit · iPhone 13 Pro、WebKit · iPad 9；每组 33/33 passed
  - GitHub branch/PR lifecycle E2E：临时分支、提交和 PR 创建/清理通过；main SHA 未被测试改动
  - Workbench merge transaction E2E：真实临时目标分支合并、双父提交历史、非快进 CAS 拒绝及资源清理均 PASS；main SHA 未被测试改动
  - secret-canary：22 个输出文件扫描通过
- 同 SHA 分支预览 run: [46970793795](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46970793795) — success；HTTP 200 与 Playwright readiness probe 通过
- 合并后 main push run: [46972890660](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46972890660) — success；764/764 Node tests、Build、浏览器真实启动均通过。该 push 事件按触发条件跳过 PR-only 设备 E2E、GitHub lifecycle 和 Workbench merge transaction；这些项目已由上面的完整 PR run 验收，不将 skipped 记作 passed。
- Cloudflare Workers Builds check：success；Build ID `db44156d-7391-4b03-8865-0f0a6ea7f5d9`，Version ID `f1c50fa3-8b7f-4fd9-ac60-be92365b9859`。此 Build check 不等于独立 HTTP 200 健康探测；本记录不把它写成线上健康 HTTP 200。
- 失败修复记录：较早 run [46970581992](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46970581992) 的 2 个失败是旧测试仍断言 `ldd` 检查实现；按实际 headless 浏览器启动路径改为 Chromium/WebKit 真实 smoke test，并同步更新两处测试契约后，最终 run 764/764 通过。

**防重复结论：** PR #346 已销项。后续不重新实现、不重复跑这项已通过的 PR-only E2E；只有出现新的可复现缺口或相关代码发生变化时才重新开启。下一项先检查本记录、当前 main 和相关 PR，验收通过立即合并，不积压已通过 PR。


## 2026-12-03 — AgentOS 统一认知内核 PR #377 最新验收与合并记录

- PR：[#377](https://github.com/tianxin1300/openmanus-gateway/pull/377)，已合并；最终验收 head `4119319d1366baf58164052f544c731561c679f3`，squash merge commit `90e5113ef83fc1264dfae59f3e9ce7f21c60431a`。
- 完整 PR 验收 run [46976555366](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46976555366)：**success**。
  - Node tests：776/776，0 fail、0 skipped；Build checks success。
  - Chromium · iPhone 14、WebKit · iPhone 14、WebKit · iPhone 13 Pro、WebKit · iPad 9：每组 33/33 passed。
  - GitHub branch/PR lifecycle E2E：success。
  - Workbench merge transaction GitHub API E2E：success；真实临时分支合并、双父历史、非快进 CAS 拒绝和资源清理均通过，main SHA 未被 E2E 修改。
  - Secret-canary：22 个输出文件扫描通过。
- 独立分支 Pages Preview run [46976594896](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46976594896)：**success**；Preview `https://7acd92f7.zhineng-et5.pages.dev`，HTTP 200，Playwright readiness probe 通过。
- PR head Cloudflare checks：Pages success；Workers Builds check failure（Build UUID `aaedd5cc-6af3-465a-8ca1-a49772e98fde`）。较早 PR #377 诊断 run [46959616591](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46959616591) 曾确认 Cloudflare Free 100 Durable Object namespaces 错误码 `10067`；当前该 PR preview build 的完整原始日志未重新取得，因此不把当前失败根因写成已再次确认。
- 合并后 main commit `90e5113ef83fc1264dfae59f3e9ce7f21c60431a` 的 Workers Builds check：**success**；Build ID `b8eb45ca-8e5f-4533-94f4-503b0f70c8ec`，Version ID `0353c54d-faaf-426b-a78c-3db1d085470b`。
- 合并后 main push run [46979098198](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46979098198)：**success**；Node tests、Build checks、Chromium/WebKit 真实启动 smoke 均通过。该 push 事件按条件跳过 PR-only 四设备 E2E、GitHub lifecycle 和 Workbench transaction；这些项目以同一 PR head 的完整 run [46976555366](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46976555366) 为验收证据，不能把 skipped 写成 passed。
- Cloudflare Pages 对 merge commit `90e5113` 的生产构建检查在本记录生成时仍为 in_progress；没有取得该 Pages 部署的独立 HTTP 200 探测，也没有取得 Worker 独立 HTTP 健康探测。因此只记录 Worker Build check success，不宣称 Pages/Worker 已完成线上健康验收。
- 认知入口状态：Web Chat、Code Mode、Code Assist、OpenAI-compatible `/v1/chat/completions`（tool_calls 与 plain-text）、Scheduled Tasks 已复用共享 ContextBuilder；Issue/Cron Agent 通过 OpenAI-compatible API 复用用户上下文并附带只读仓库快照，但结构化 task/checkpoint/budget/trace 生命周期仍未统一；Feishu 因缺少 open_id→稳定账号 user_id 显式映射继续 fail-closed；Dify 仍是外部 Agent adapter。
- **防重复结论：** PR #377 已销项，不重开、不重复实现 ContextBuilder。下一阶段依架构顺序处理 Feishu 身份映射与跨入口纠正，再处理 Dify trust/capability/user mapping，最后统一 Issue/Cron Agent task/checkpoint/budget/trace 生命周期。每项先查历史验收、main 和相关 PR，只补真实缺口；通过即合并并同步文档。


## 2026-12-03 — AgentOS Feishu 身份绑定（PR #389）已合并

- **状态：完成并已合并 main。** PR [#389](https://github.com/tianxin1300/openmanus-gateway/pull/389) squash merge commit：`d9478757eb752efb511f172945d2da39bb0ae8fe`；验收代码 head：`44d562ca7a29029e9e47482eaf4f30efc4704b0c`；main 合并前基线：`9526ad329e6ab1e564a769715a48ccffe26d1e70`。
- **完整 PR 验收：** test-project Run [46986315583](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46986315583) success。Node TAP：793/793 pass、0 fail、0 skipped；Build checks success；secret canary 扫描通过；Pages Preview 部署及 Chromium readiness 成功；iPhone 14 Chromium、iPhone 14 WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit 全部 success；GitHub branch/PR lifecycle E2E 与 Workbench merge transaction GitHub API E2E success。
- 独立分支预览 Run [46986352825](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46986352825) success；Preview `https://876d6af4.zhineng-et5.pages.dev`，HTTP 200，Playwright readiness 通过。
- **合并后状态：** main push test-project Run [46988519519](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46988519519) 在记录时仍运行；Execute tests 与 Build checks 已成功，PR-only Preview/四设备/lifecycle 阶段按 push 事件条件跳过或尚未运行，不将 skipped 计为 passed。diag-report Run [46988519529](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46988519529) 也在运行。
- **Cloudflare 外部检查：** PR head 的 Workers Builds check [Build UUID 69633f93-1260-48f9-86eb-b43eb327e465](https://dash.cloudflare.com/09ed899db903b3657d82a62425f6afec/workers/services/view/openmanus-gateway/production/builds/69633f93-1260-48f9-86eb-b43eb327e465) 为 failure；GitHub check 摘要仅提供 Build ID，没有具体错误日志，根因未确认。PR head Pages check 当时仍 in_progress；独立 Pages Preview 已成功。不得把 Workers Build failure 推断为 DO namespace 配额，也不得宣称 Worker/Pages 生产线上健康已验证。
- **实现范围：** Profile 一次性 5 分钟绑定码；只存 SHA-256 hash；复用现有 `CODE_CLAIMS` Durable Object transaction 原子维护 open_id↔user_id 双向唯一关系；冲突/过期/重放/解绑/DO 不可用 fail-closed；飞书绑定命令仅接受私聊，群聊绑定码作废；绑定码日志脱敏；Feishu 仅在显式验证绑定后才共享稳定账号长期记忆，短期会话继续隔离；绑定 API 仅接受 Authorization Bearer。
- **下一项：** Dify external-agent adapter 的 trust boundary、capability declaration、user mapping 与 Worker-side tool authorization。开始前检查 main 与所有相关 PR，复用现有策略入口；不把外部 Dify 的上下文或工具权限直接信任为内部权限。

**防重复结论：** PR #389 已销项；不重做 Feishu identity mapping。仅在出现新可复现缺陷时重开。


## 2026-12-03 — Dify 外部 Agent 信任边界整改（PR #385，待验收）

- 代码审计 main `ce241bed0fe19a09eae59665aef47efc9c77e6c5` 确认：旧 `/api/agent/tool/*` 在 `AGENT_OPEN` 未设为 `0` 且配置 `AGENT_USER` 时存在匿名固定账号回退；`/api/translate` 也存在匿名 2000 字回退；旧 Agent route 允许 GET cron/run。该问题属于 Dify 外部工具的认证/身份/能力边界，不是新增功能需求。
- PR #385 `audit/tool-allowlist-hardening-20261203` 正在合并通用 FS_TOOLS 参数门禁与 Dify 适配器加固：精确工具对象与参数字段校验、显式 route capability map、Bearer-only、移除匿名回退、固定服务主体 `AGENT_USER`、账号级 destructive 限制、OpenAPI Bearer 安全声明。
- Dify 的 `AGENT_TOOL_KEY` 是固定服务主体凭据，不代表 Dify 最终用户；Dify Chat 入口使用聚合体账号 Bearer，服务端身份决定 conversation scope。不得从 body 的 `user_id` 选择账户。
- 新增 `tests/dify-agent-trust-boundary.test.cjs`（11 个场景）；当前 PR head 的 Actions 尚待触发和验证。此处只记录代码整改范围，不记录测试通过、Preview 通过或生产 Worker 已部署。
- **状态：** 十项约束已核消 2/10；第 3 项工具白名单仍整改中。验收门槛：当前 head Node tests/Build、独立 Preview、真实 Worker 未授权拒绝/服务身份验证；通过后合并并更新最终 SHA/Run 证据。


### 2026-12-03 — PR #385 首轮 CI 失败根因与修复

- Run `46989977493` / Job `143853994331` 的唯一测试失败为 `TOOL-POLICY-007`：`fsAgentExec is not defined`。根因是测试夹具错误地从 executor 函数内部查找实际位于其前面的 `const fsIsWrite` helper，造成 VM 代码切片起点为 -1。Worker 业务代码并非此次失败原因。
- 已修正测试夹具切片边界和 VM stub；待新 head CI 验证。失败 SHA 不重跑。

- 第二轮新 head CI 暴露出修复提交本身的转义错误：VM 拼接字符串写成双反斜线 `'\\n'`，导致 `Invalid or unexpected token`。已定位为测试源码转义问题，继续只修测试夹具，不动 Worker 业务逻辑。


### 2026-12-03 — PR #385 中间验收与身份字段补强

- head `6127278d659a3e292eb20f50c048db8c5b273dcf` 的 Node suite **811/811 pass、0 fail、0 skipped**，Build checks success（Run [46990919167](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46990919167)）。但同一完整 PR workflow 随后因分支新提交被取消，系统依赖安装阶段取消；Pages/device/lifecycle E2E 为 skipped，不构成完整验收。
- 并行 branch preview Run [46990991333](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46990991333) 已完成 Pages 部署及 curl HTTP 200，Playwright readiness probe 当时仍在运行。
- 审查 11 个 Dify 测试后，额外拒绝请求体中的 `user_id` / `account_id` / `owner_id`，避免即使业务函数当前忽略身份字段，未来也产生身份混淆。此补强的新 head 尚待完整测试，不能把 811/811 继承为新 head 通过。


### 2026-12-03 — PR #385 当前 SHA 验证进展（第 3 项仍整改中）

- 被测代码 SHA：`6529436f33237865df9fe306b244c237785d1301`。通过受控 Relay Run [46991598257](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46991598257) 派发 `test-project.yml`；目标 Run [46991616137](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46991616137) success：Node **811/811 pass、0 fail、0 skipped**，Build checks success，secret-canary 检查通过。
- 同一 SHA 的独立 Pages Preview Run [46991615509](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46991615509) success：部署 URL `https://9bb9d1c9.zhineng-et5.pages.dev`，curl HTTP 200，Playwright readiness probe 通过（2 次尝试）。该 URL 是临时 Pages 预览，不是 Worker 生产部署。
- 失败闭环：前一 SHA `de049fc092810f0d3795fcd6655a247c28150d4b` 的 Run [46991395828](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46991395828) 为 810/811，唯一失败 DIFY-BOUNDARY-006。日志证实测试夹具仍携带已被新策略拒绝的 body.user_id；已移除该字段，伪造身份仍由 DIFY-BOUNDARY-003 单独验证为 400 且无副作用。新 SHA 的 811/811 通过覆盖了该修复。
- **未执行 / 不得记为通过：** 本次 `workflow_dispatch` 下 test-project 的四设备 E2E、GitHub lifecycle E2E、Workbench merge transaction E2E 均 skipped；Pages Preview 不是 Worker API 运行时验证。真实隔离 Worker 对 Dify 未授权拒绝、服务主体身份及越权调用的运行时验证仍未完成。
- **状态：** 第 3 项仍为整改中；任务级 repo/ref/path/network-host policy、嵌套参数 schema、破坏性动作独立一次性批准和真实 Worker 反绕过证据仍未齐备。当前 PR #385 未合并、未生产部署。


### 2026-12-03 — PR #385 合并与验收状态校准

- PR [#385](https://github.com/tianxin1300/openmanus-gateway/pull/385) 已合并，merge commit `48baf5f27e503c0c17d0d221f81226b7070b38c3`。此前记录中“未合并”的状态作废。
- 代码 SHA `5cd0a98475256ce9eac620f7fb415af3f8c57ac5` 的 Run [46996760865](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46996760865)：818/818 tests、0 fail、0 skipped；Build、Pages Preview、iPhone 14 Chromium/WebKit、iPhone 13 Pro WebKit、iPad 9 WebKit、GitHub lifecycle、Workbench merge transaction 均 success。
- 合并后文档同步 SHA `a3076e351049111d1a5bb44c6fc253dfab7c4fae` 的 Run [46999065895](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46999065895) 同样全绿（818/818、0 fail、0 skipped，完整 E2E 全部 success）。
- 旧 Run [46992972658] 的 iPhone 14 Chromium timeout 保留为历史失败；后续新 SHA 完整验收通过，不抹除旧失败记录。
- PR #385 合并只代表已实现的 AgentOS 工具策略 / Dify 信任边界子集进入 main；Workbench 十项硬约束审计仍为 2/10 已核消、8/10 整改中，第 3 项未核销，任务级 repo/ref/path/network-host policy 与隔离 Worker runtime 反绕过证据仍待完成。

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

新增五阶段路线只建立规划与验收门槛，不将任何阶段预先标记为完成。AgentOS、Worker Runtime、Workbench 14 项与 Agent Infrastructure 必须分账验收；阶段完成必须有真实跨实现证据。


---

## 2026-12-03 战略纠偏：AI Team 是主产品，Agent Infrastructure 是长期底座

本节明确覆盖本文件此前追加的“Agent Infrastructure 是产品主线/近期首要战略工作”表述；此前内容保留为历史讨论记录，不再作为当前执行优先级。

**聚合体当前主产品是 AI Team Orchestrator：让用户合法连接自己拥有或获授权使用的多个 AI、Agent 与 Runtime，并让它们围绕同一任务完成规划、分工、上下文交接、协作、互审、验证和交付。** 不是先建设通用 Agent Registry、开放网络或 Marketplace。

主次关系：AI Team 是面向用户的价值与产品主线；AgentOS 是单个 Agent 的认知内核；Gateway/Router/Runtime 是接入与执行底座；Workbench 14 项是首个真实执行场景并独立验收；Agent Manifest、Capability、ACP/A2A 互操作、Registry、Scheduler 与 Agent Network 从真实协作需求中逐步沉淀，属于长期基础设施路线。

当前路线：P0 收尾现有 AgentOS/Workbench 与既有承诺；P1 盘点现有连接器并验证官方 OAuth/API Key/本地 CLI 或 Runtime 接入；P2 做至少两个不同模型或 Agent/Runtime 的真实协作闭环；P3 补团队记忆、权限、审计、取消、恢复、成本和人工审批；P4 抽象 Manifest/Capability/互操作协议；P5 再评估 Registry、开放网络和 Marketplace。

连接边界：网页订阅（如 Plus/Pro）不自动等于第三方 API 权限。必须区分官方 OAuth、官方 API、CLI 订阅认证和本地 Runtime；逐供应商验证支持方式、计费、权限与条款。不得把浏览器 Cookie、网页会话或密码当通用 API。

新增 AI Team 里程碑必须进入权威验收矩阵，但不得虚构已完成状态；已有 AgentOS/Workbench 验收项保持原分母和证据。

统一主路线图：[AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md)。Agent Infrastructure 文档仅描述长期底层演进，不得反向覆盖 AI Team 主线。规划、实现、测试、真实运行、合并和生产部署状态继续分开记录；既有历史验收不因战略调整而被改写。


---

## 2026-12-03 — Tool Hub（开源工具中心）纳入 AI Team 路线

- **状态：产品规划已同步；未实现、未测试、未验收、未合并 main。** 本记录不新增已完成代码验收项，不改变 Workbench 14 项或既有验收分母。
- **产品边界：** Tool Hub 是 AI Team 的工具发现与治理入口，负责目录、来源/许可证/版本/依赖/权限信息、下载、安装、连接、授权、启停、升级和卸载；不是 Agent Marketplace，也不替代 AgentOS、Team Orchestrator 或 Workbench。
- **下一步 H0：** 先盘点 main 与所有相关 PR/分支中的 MCP、Connector、Tool Registry、工具调用接口、Runtime、权限策略和现有 UI，输出已有/部分具备/缺失/不可安全复用矩阵，避免重复开发。
- **规划阶段：** H1 精选可浏览目录；H2 受控安装与连接管理；H3 Orchestrator 按 Capability 与授权策略选择工具并形成可审计调用链。详细定义见 [TOOL-HUB-ROADMAP.md](./TOOL-HUB-ROADMAP.md)。
- **强制安全验收：** 下载不得暗中执行；安装不得自动授权；连接成功不得默认开放调用；来源、许可证、固定版本与制品校验需可追溯；默认拒绝、最小权限、隔离运行、凭据安全注入、负向越权测试、撤权/禁用/卸载/回滚和审计必须覆盖；高影响外部操作需人工审批。
- **验收纪律：** 只有真实工具完成发现→下载/安装→连接→最小授权→调用→独立验证→撤权/卸载闭环，并具备 SHA、Actions、Preview 和真实运行证据，才可将对应阶段标记为完成。


---

## 2026-12-03 — 聚合体核心能力架构统一索引

本文件涉及的产品/技术/验收内容统一服从 [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md) 的八大模块与分阶段路线：AI Team Orchestrator、AgentOS、Tool Hub、Workbench、Model & Runtime Gateway、Workflow Engine、Trust & Governance、Knowledge & Observability。AI Team Orchestrator 是当前产品主线；Agent Infrastructure 是由真实协作需求驱动的长期底层演进方向。

**状态纪律：** 核心架构属于目标规划，不代表相关功能已经实现或验收；各模块现状必须以 main 代码、测试、真实运行和 SHA/Actions 证据核实。安全治理从 P0 起横切所有模块。优先查历史验收、main 与现有 PR/分支，再补真实缺口；通过的改动及时合并，不重复造轮子，不改变 Workbench 14 项及既有硬约束分母。


---

## 2026-12-03 — 核心架构 H0 初盘：合并状态校准

- PR #377 共享认知上下文已合并（`90e5113ef83fc1264dfae59f3e9ce7f21c60431a`）；`agentContextBuild()` 已在 main，PR #371 已被替代，不重复搬运。
- PR #385 工具策略与 Dify 信任边界已合并（`48baf5f27e503c0c17d0d221f81226b7070b38c3`）；`fsToolPolicyCheck()`、`AGENT_TOOL_CAPABILITIES` 已在 main。Run `46999065895` 对应最新 PR head，Node/Build/Pages Preview/四设备 E2E/GitHub lifecycle/Workbench merge transaction/secret-canary 全部成功。
- 以上是既有 AgentOS 能力的状态校准，不新增 Workbench 14 项验收分母，不代表全入口真实模型行为、Tool Hub、通用 Scheduler 或 Agent Registry 已完成。
- H0 继续检查现有 PR/分支，避免重复开发；后续每项以代码路径、测试、SHA 和真实运行证据核销。


---

## 2026-12-03 — H0 PR 去重快照

- 已合并并应复用：#377（共享认知上下文）、#385（Agent 工具策略/Dify 信任边界）、#389/#387（Feishu 身份与记忆隔离）、#298（模型超时/轮换测试）、#314（Issue Agent 大文件上下文）、#376（结构化 Workbench 契约）、#208/#32（Workbench 既有工程链）。
- 已关闭、被替代或仅作历史素材：#371 被 #377 替代；#175/#210/#352/#73 为关闭的历史 Draft，先对照 main 现有任务 Manifest、项目注册、对话诊断和验收证据，不重开重复功能；#132 是关闭的旧 SearXNG/web_search 分支，不直接复活单一 SearXNG 方案。
- 以上清单不替代逐文件差异审计；新增工作必须先查 main 和 PR/分支，只有确认 main 缺失且有独有价值时才提取实现。


---

## 2026-12-03 — H0 开放 PR 去重补充

- #367 已合并不可变 Workbench Manifest；#355 旧分支使用的 `task_manifest` 请求体与当前 main 的 `task_objective` + `allowed_paths` 契约不一致，不得原样合并。仅保留前端显式采集目标/路径的独有需求，按 main 契约重做。
- #333 已合并 Secret Canary 基线；main 已有 scanner 脚本和隔离测试。#319 仍 Draft 且明显落后 main，历史验收有 Cloudflare 429/旧 head 限制；不整包合并，硬约束 #7 仍须按当前 head 证据核销。
- #361 Owner-only production deploy gate 是尚未进入 main 的 Trust & Governance 候选，当前验证 pending；不得部署生产，先基于最新 main 重新审查并验证。
- #363 是 Draft 只读健康诊断；#328/#324/#296 是明显落后的文档 PR，只提取有效新证据，不覆盖当前权威文档。


---

## 2026-12-03 — PR #396 当前 CI 状态

- Run `47102016828` 验证旧 head `2167144d57182d7ad409705fdeb399f936411622`：Node tests、Build、Pages Preview 与 Chromium readiness 成功；iPhone 14 Chromium 31 passed / 2 failed，WebKit/后续 E2E skipped。
- 根因：Profile Settings UI 两项场景被登录弹窗 `#auth-mask` 遮挡点击，触发 60 秒超时。PR #385 随后合并了 authenticated settings endpoint fixture 修复；该 Run 早于该修复，不能作为最新 main 基线的最终判断。
- PR #396 当前 head 在上述 SHA 之后又增加了文档提交，尚无精确 head 的完整验收；且分支相对 main 落后 2 commits、当前 `mergeable=false`。不合并，先同步 main 再跑当前 head 全量验收。


---

## 2026-12-03 — 审计架构索引（不新增验收分母）

统一审计与治理的长期产品蓝图见 [AGENTOS-AUDIT-GOVERNANCE.md](./AGENTOS-AUDIT-GOVERNANCE.md)。该文件定义十个审计模块、十二个横向质量审计领域、事件 Schema、审批绑定、证据与 P0–P2 实施顺序。

**本索引不新增 ACCEPTANCE 项、不改变 Workbench 14 项、Workbench 十项硬约束或 AgentOS UCK 的分母与当前状态。** 架构文档不作为实现/测试/运行通过证据；未来每个实现项仍须在本文件按既有规则登记专属测试、完整 SHA、Actions 和真实运行结果。
## 2026-12-03 — 新增认知同步—工程整改联动核销门槛

- **新增跨模块治理门槛，不新增既有工程验收分母。** 新增/修订产品、架构、安全或工程认知后，不得止步于 MD；必须完成 main/PR/分支历史去重、代码入口映射、真实缺口清单、唯一整改任务、代码修复、正向/负向/反绕过测试、真实运行、当前完整 SHA 证据、合并及权威记录回写。
- 统一状态：COGNITION_SYNCED → IMPLEMENTATION_MAPPED → REMEDIATION_IN_PROGRESS → EVIDENCE_PENDING → VERIFIED → MERGED_AND_RECORDED；因权限/环境/依赖/证据缺失可标记 BLOCKED。SKIPPED、Mock、旧 SHA 和文档描述不构成通过。
- 每项记录认知 ID、权威文档、main 基线 SHA、已检查 PR/分支、实现入口、测试矩阵、当前 head SHA、Actions Run/Job、真实 Preview/Runtime 证据、合并 SHA 和剩余风险。
- **本次审计治理认知状态：COGNITION_SYNCED；代码审计与整改尚未核销。** PR #397 当前已知移动端文件切换测试失败必须按失败日志修复并对当前 head 完成适用验收，不能以文档同步替代。
- 本门槛不改变 Workbench 十项硬约束、Workbench 14 项或 AgentOS UCK 的既有分母和历史核销状态。
## 2026-12-03 — 认知核销流程接入统一审计链路（设计补齐，代码待核）

- 认知整改工作流状态不是第二套审计系统；所有节点必须复用 AGENTOS-AUDIT-GOVERNANCE.md 的统一 Audit Event Schema 和 Audit Core。
- 每项认知变更使用稳定 cognition_id，每次整改使用 remediation_id，全链路 correlation_id 连续关联；通过 evidence_refs 绑定文档 commit、main 基线 SHA、实现入口、PR/head SHA、Actions Run/Job、测试矩阵、真实 Runtime、审批和 merge SHA。
- 必须记录 cognition.created/updated、cognition.implementation_mapped、remediation.started/updated、remediation.verification_completed、remediation.approval_decided、remediation.merged、cognition.recorded、remediation.blocked/reopened 等事件；统一复用 AG-01/02/05/06/07/09/10，不另建审计模块。
- 生命周期状态与单次测试结果分离；SKIPPED 不满足 VERIFIED；高影响动作仍须精确授权/审批、先审计后执行，审计不可用时 fail-closed。
- **状态：设计级事件契约已补入文档；main 代码是否已有完整事件写入、correlation_id 贯穿、状态迁移校验和查询能力尚待逐项核实。** 不得把文档补齐写成 Audit Core 工程接入完成。

## 2026-12-03 — UEAP 统一 Agent 执行与审计协议认知同步

- **认知 ID：** COG-UEAP-20261203-001
- **整改 ID：** REM-UEAP-20261203-001（代码整改尚未启动；本次只完成架构/验收契约同步）
- **状态：** COGNITION_SYNCED。统一协议已写入 Audit Governance、AgentOS Cognitive Architecture、Core Capability Architecture 与 Product Vision；不代表 main 代码已接入。
- **协议分层：** Audit Event Core 记录事实；UEAP 规定共同任务信封、生命周期、Agent 交接和状态迁移；Team Orchestrator 负责真实调度、分工、并发、预算、审批等待、取消、恢复和停止条件。三者不得混为一谈。
- **统一节奏：** 接收 → 上下文/权限绑定 → 规划 → 授权 → 分配/接受 → 执行/交接 → 独立验证 → 审批 → 交付或明确失败/阻断/取消。
- **关联契约：** 顶层任务创建 task_id/correlation_id；子任务独立 task_id、继承 correlation_id、关联 parent_task_id；Agent 执行生成 agent_run_id。request_id 不替代 correlation_id。任务信封必须携带稳定 Actor、授权上下文、资源范围、取消/预算/截止时间和证据引用。
- **首个试点：** Workbench 代码 Agent 端到端流程；优先复用 main 已有 codeTaskRecord/codeTaskLoad、任务事件历史、task lineage、Manifest、checkpoint、Verification Result、Delivery Evidence、Actions Run 关联和现有权限门禁。未接入入口标记 LEGACY_UNBRIDGED 并披露覆盖率。
- **实施核销顺序：** 先做实现入口/分支去重映射，再完成 P0 事件契约与 ID 贯穿、服务端状态机、审批绑定、fail-closed、拒绝/失败/取消记录及反绕过测试；随后完成 Workbench 端到端试点，再逐入口扩展 Orchestrator、Model/Runtime、Tool Hub、Workflow 与 Knowledge。
- **边界：** 本次仅文档认知同步，不新增或改变 Workbench 14 项、Workbench 十项硬约束、AgentOS UCK 的验收分母；不表示代码、测试、真实运行、合并或生产部署完成。
- **验收纪律：** 必须以 main 基线 SHA、实现映射、唯一整改 PR、当前 head 完整 SHA、Actions Run/Job、真实 Preview/Runtime、审批记录和 merge SHA 逐阶段核销。旧 SHA、Mock、SKIPPED、文档描述均不算通过。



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

### 2026-12-05 — PR #399 shared operation-aware policy evaluator

- Implemented a shared `workbenchPolicyDecision` contract for Workbench workflow dispatch and FS_TOOLS execution, including operation allowlisting, mode/access constraints, identity/session/task scope and typed resource-claim enforcement.
- Added/updated TOOL-POLICY-009/010/011 regression coverage. Validation is pending on the exact resulting PR head; no PASS claim is made here.
- PR #399 remains Draft/unmerged. Workbench hard-constraint item 3 remains in remediation; overall count remains 2/10 verified, 8/10 in remediation. No Build, dependency installation, Preview, Worker deployment or production operation was run.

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


## 2026-12-05 — PR #399 Workbench tool-policy exact-SHA evidence

- Code/test SHA: 58576ef1035a08d6e157b2f4ad5cd09308a9f166.
- L1 Run [47412254123](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47412254123): **934/934 PASS, 0 failed**. Includes Wiki parent ownership FSP-051..055 and Feishu download origin/redirect FEISHU-TOOL-001/002.
- L3 Run [47412719228](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47412719228): **PASS**. GitHub branch/PR lifecycle E2E and Workbench merge transaction E2E both passed; concurrent-base CAS conflict was rejected; temporary refs were cleaned; main SHA remained unchanged.
- Earlier L3 Run [47412422554](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47412422554) failed due GitHub API HTTP 500 with incomplete JSON during disposable CAS ref setup. Full logs were inspected, all temporary refs were confirmed absent, and one bounded retry on the same SHA passed. Do not treat the first failed attempt as a code assertion failure or omit it from history.
- L2: NOT_REQUIRED. L4: SKIPPED by change scope. Installation-freeze status passed. No dependency installation, Build, Preview deployment, Worker deployment, or production operation ran.
- Dedicated L3 branch code/workbench-acceptance-phase1-20261128 was restored and verified at original SHA 7631a8a1655df2db804bdc7fa744bae9169ddf40.
- **Important:** these results validate the listed code/test SHA only. Workbench hard-constraint item 3 remains OPEN due outstanding DNS rebinding/third-party provider egress proof, real isolated Worker runtime evidence, complete nested tool schema validation, and explicit separation of read-only repo browsing and the owner-confirmed legacy workflow path. PR #399 remains Draft/unmerged.


### 2026-12-05 — tighten Drive resource type argument contracts

- `read_drive_file.type` and `my_drive.type` now accept only the documented server result types `file`, `docx`, and `wiki`; arbitrary strings are rejected before resource authorization or tool execution.
- Added positive and negative regression assertions to `TOOL-SCHEMA-001` for both tools.
- This closes the identified free-form type-field gap for these two operations only. It does not claim the entire 27-tool schema inventory or runtime egress audit is complete.
- Exact updated PR head: `9f07638596e1f217d4b8167a2e0ef290867cedc5` before this documentation-only follow-up. Actions validation for the new code/test SHA is pending; no PASS claim is made.


### 2026-12-05 — fail closed when Workbench branch-policy storage is unavailable

- `codeWorkflowContext()` previously converted a failed KV read of the per-user/repository branch record into `null`. For requests without an explicit task ID, this could erase the distinction between an existing task-bound branch and the owner-confirmed legacy workflow path.
- The resolver now returns HTTP 503 on branch-record KV read failure and rejects malformed non-object records. It never silently downgrades a policy-store outage into legacy authorization.
- Added `TSP-030`, which injects a KV read failure and asserts the resolver denies before returning a workflow context.
- This is a local contract regression test; Actions validation for the exact current head is still pending. No runtime or remote Worker PASS is claimed.


### 2026-12-05 — reject malformed persisted Workbench branch bindings

- Extended the branch-record fail-closed handling: a persisted non-empty `task_id` that does not satisfy the task ID contract, or a persisted branch ref that fails the ref contract, now returns HTTP 503 rather than falling through to the legacy owner-confirmed workflow path.
- Added `TSP-031` for a malformed stored task identity. Together with `TSP-030`, this covers policy-store read failure and malformed identity data at the Workbench workflow-context boundary.
- Implementation/test commits: `fda601488cac9551cedc30b6f0df5dbb2fa36d6d` and `14193600a36615a35b19a9d2708e6ee5c9bbcde4`. These are not yet Actions-validated; do not report PASS.


## 2026-12-05 — Execution blockers: canonical interpretation

For all ongoing Workbench audits and development tasks, intentionally disabled/deferred dependencies are not blockers to independent implementation:
- Cloudflare Workers Builds are disabled by project decision; do not trigger build/deployment.
- KV and Durable Objects remote provisioning, plus remote Preview, are deferred to final remote closure. Their absence in local/isolated development is expected; use local Fake/Mock adapters for L0/L1.
- A configured binding that throws is a distinct failure mode and may be tested with an injected fake. Do not conflate it with a missing binding or demand real KV provisioning to run local tests.
- Existing GitHub Connector, repository permissions and documented PR #77 Relay path must be checked before claiming there is no access/connector.

Every blocker report must cite its current repository source/evidence, identify the affected L0-L4 acceptance level, and state what independent work continues. Reopen a resolved/deferred blocker only with new evidence. Skipped remote checks remain NOT VERIFIED, never PASS, but do not stop lower-level work. This clarification does not close any Workbench audit item by itself.


## 2026-12-05 — PR #399 Tool Policy Audit continuation

Exact tested code/test SHA: `0ecf337d34e6fa698b77168d84e7f5c5ab15e20d`.

- L1 [Run 47433514871](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47433514871): **947/947 PASS, 0 failed**.
- L2: `NOT_REQUIRED`.
- L3 [Run 47433858510](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47433858510): **PASS** for GitHub branch/PR lifecycle and Workbench merge transaction, including non-fast-forward CAS rejection, preservation of the competing commit, and disposable resource cleanup. Main SHA remained unchanged.
- L4: `SKIPPED`. No install, Build, Preview, Worker deployment, or production operation.

Code changes on this SHA:
- All 27 registered FS_TOOLS now require an explicit typed argument schema; missing schema is denied with `tool_schema_missing`, with no fallback to parsing parameter prose. Current tool arguments are flat; nested object arguments are not present.
- Task-bound workflow resolution distinguishes task-record KV read failure (503) from missing task state/absent binding (fail closed). TSP-030..034 pass.
- Read-only `/api/code/file` and `/api/code/tree` remain authenticated, repository-allowlisted, protected-path-filtered read-only context endpoints, separate from task-manifest-bound writes.
- The no-task-ID legacy workflow path remains owner-confirmed and explicitly confirmed; it is not counted as task-bound authorization.

The designated L3 branch was temporarily pointed to the tested SHA under prior authorization and restored to original SHA `7631a8a1655df2db804bdc7fa744bae9169ddf40`.

**Workbench hard-constraint item 3 remains OPEN.** DNS rebinding/connection-time egress, provider-side screenshot fetch behavior, and real isolated Cloudflare Worker runtime bypass evidence remain outstanding. PR #399 remains Draft/unmerged.


## 2026-12-05 — superseding PR #399 acceptance evidence

Latest tested code/test SHA: `364c85f89fbb0433c400572183474f7c487bdf44` (supersedes the earlier `0ecf337d...` section).

- L1 [Run 47435022803](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435022803): **949/949 PASS, 0 failed**.
- L2: `NOT_REQUIRED`.
- L3 [Run 47435149843](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47435149843): **PASS** for GitHub lifecycle and Workbench merge transaction; verified full Worker merge, history/two-parent state, CAS rejection with competing commit preserved, disposable resource cleanup, and unchanged main SHA.
- L4: `SKIPPED`; no dependency install, Build, Preview, Worker deployment, or production operation.
- Designated L3 branch restored to `7631a8a1655df2db804bdc7fa744bae9169ddf40`.

AI `codeProject()` now invokes unified policy before branch creation and before each staged file write. `TASK-MANIFEST-06` and `P2-OVERVIEW-010` cover ordering and default-deny behavior. Earlier 27-tool schema, TSP-030..034, read-only repo scope, and legacy owner-confirmation results remain valid on this code/test head.

Cloudflare VPC `cf1:network` egress through Gateway is a candidate for future controlled egress, but has not been configured or verified as DNS-rebinding protection. See https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/ . Real connection-time DNS/egress enforcement, provider-side screenshot fetch assurance, and isolated Cloudflare Worker runtime bypass evidence remain open.

**Workbench hard-constraint item 3 remains OPEN.** PR #399 remains Draft/unmerged.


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


## 2026-12-05 13:30 +08 — centralized EGRESS URL default-deny boundary

- Found a defense-in-depth gap: both current arbitrary-URL readers validated URLs before calling `rpEgressFetch`, but the shared adapter itself did not validate its target. A future/new caller could therefore invoke the VPC binding without inheriting the caller-side URL checks.
- Updated `rpEgressFetch` to parse and normalize the target URL at the shared outbound boundary, reject invalid URLs, non-HTTP(S) schemes, embedded credentials, and private/reserved/local host literals via the existing `rpPrivate` policy, then invoke only `env.EGRESS.fetch` with `redirect: "manual"`. There is still no global-fetch fallback.
- Added EGRESS-012 regression coverage proving FTP, credential-bearing URLs, localhost, loopback and private IPv4 targets are rejected before the EGRESS binding is invoked. Existing EGRESS-009 still verifies automatic redirects cannot be enabled by callers.
- Exact code/test SHA: `c632064509fd158baa439c7a080690bd5a0bb6fd`.
- L1 [Run 47484042937](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484042937): **987/987 PASS, 0 failed, 0 skipped**. The run executed the full 987-test L1 suite; EGRESS-012 is included. L2 was `NOT_REQUIRED` by impact analysis. L3 and L4 were `SKIPPED`, not PASS, under the existing installation/remote-test freeze.
- New Cloudflare GET-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590): Worker Settings, Gateway Account, Gateway Configuration, Gateway Rules, Virtual Networks, Private Routes and VPC Services all returned HTTP 200 using the updated read-only token. No Worker deployment or Cloudflare resource mutation occurred. The same diagnostic reports `WORKER_VPC_BINDINGS=[]`, `WORKER_EGRESS_BINDING_PRESENT=False`, and empty Gateway rule/network/route/service inventories; HTTP 200 proves read permission, not that egress policy/resources are configured.
- This central guard closes a local caller-bypass gap only. It does **not** pin DNS resolution at connection time or prove Cloudflare Gateway/VPC enforcement. Screenshot execution remains fail-closed (`SCREENSHOT_EGRESS_UNVERIFIED`) pending independent provider-side assurance.
- No Build/deploy workflow, dependency/browser installation, Preview, production operation or Cloudflare resource mutation was performed.

**Workbench hard-constraint item 3 remains OPEN.** Keep PR #399 Draft and unmerged. Next: continue auditing all side-effecting tool entry points and the exact task/repo/ref/path binding; separately obtain authorized evidence for actual isolated EGRESS runtime/DNS policy without overriding the freeze or creating real Cloudflare resources.


## 2026-12-05 13:32 +08 — EGRESS request-method and credential-header restrictions

- Extended the shared `rpEgressFetch` policy after the URL-boundary fix: arbitrary user-supplied URL reads now permit GET only, reject any request body, and reject caller-supplied `Authorization`, `Proxy-Authorization`, `Cookie`, `Cookie2`, `X-API-Key` and `X-Auth-Token` headers before invoking the VPC binding.
- EGRESS-012 now covers unsafe URL targets, POST/body attempts, and authorization/cookie header attempts; all must result in zero EGRESS calls. Existing manual-redirect and no-global-fetch fallback protections remain.
- Exact code/test SHA: `2c603797872dce6e98ec92b399cb8acd75cd6540`.
- L1 [Run 47484252437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484252437): **987/987 PASS, 0 failed, 0 skipped**. L2: `NOT_REQUIRED` by impact analysis. L3/L4: `SKIPPED`, not PASS.
- Cloudflare read-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590) continues to establish that the diagnostic token can read all seven inspected APIs (HTTP 200). It does not establish configured egress: Worker has no EGRESS VPC binding and the inspected Gateway/network/route/service inventories are empty.
- This closes a local outbound-adapter method/body/credential-header bypass class only. It does not resolve connection-time DNS rebinding, create or prove Gateway/VPC enforcement, or close isolated Worker runtime L3. Screenshot execution remains fail-closed.

**Workbench hard-constraint item 3 remains OPEN.** No deployment, Cloudflare mutation, dependency/browser installation or production operation occurred. Keep PR #399 Draft and unmerged.


## 2026-12-05 13:34 +08 — latest EGRESS boundary regression evidence

- The shared EGRESS adapter's final local guard now enforces URL target validation, GET-only semantics, no request body, and rejection of caller-supplied authorization/cookie/API-key headers before the VPC binding is invoked. Manual redirects remain mandatory; no global fetch fallback exists.
- EGRESS-012 covers unsafe schemes/hosts/credentials, POST/body, Authorization and Cookie headers; rejected requests must cause zero EGRESS calls.
- Exact tested code/test SHA: `2c603797872dce6e98ec92b399cb8acd75cd6540`.
- L1 [Run 47484252437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484252437): **987/987 PASS, 0 failed, 0 skipped**. L2: NOT_REQUIRED. L3/L4: SKIPPED, not PASS.
- Commits after the tested SHA are documentation-only; confirm with the branch compare before reusing this evidence.
- Cloudflare read-only diagnosis [Run 47483775590](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47483775590) confirms seven API reads return HTTP 200, but also confirms no Worker EGRESS binding and empty Gateway/network/route/service inventories. Read permission is not egress configuration or runtime enforcement.

**Item 3 remains OPEN.** Remaining proof gates are connection-time DNS rebinding prevention and Gateway/VPC egress enforcement, independent screenshot-provider fetch assurance, and real isolated Worker runtime bypass evidence. PR #399 stays Draft/unmerged; no deployment or Cloudflare mutation occurred.


## 2026-12-05 13:36 +08 — standard-port restriction on arbitrary URL reads

- Tightened the shared `rpEgressFetch` boundary to reject explicit non-standard ports. Public URL reads now use only the protocol's default HTTP/HTTPS port; custom service ports such as 8080/8443 are denied before the EGRESS binding.
- EGRESS-012 now covers HTTP/HTTPS custom-port attempts in addition to unsafe schemes/hosts, URL credentials, POST/body, Authorization and Cookie headers. All denied cases assert zero EGRESS calls.
- Exact code/test SHA: `3f1e4051b782b2ac1a983ce18e15425fc4ded7f4`.
- L1 [Run 47484568360](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47484568360): **987/987 PASS, 0 failed, 0 skipped**. L2: NOT_REQUIRED. L3/L4: SKIPPED, not PASS.
- This is local outbound-adapter hardening only. It does not prove connection-time DNS pinning or Cloudflare Gateway/VPC policy enforcement. The latest read-only Cloudflare diagnosis still shows no EGRESS VPC binding and empty inspected network/service inventories.

**Item 3 remains OPEN.** Keep PR #399 Draft/unmerged. No Cloudflare resource mutation, Worker deployment, Preview, dependency/browser installation or production operation occurred.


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


## 2026-12-07 — Workbench item 3: task-store failure propagation regression (PR #399)

- **Code:** `codeWorkbenchWithLock()` now preserves the status and security flags returned by `codeWorkbenchBranchCurrent()`; a configured task-store outage remains HTTP 503 rather than being rewritten to 409. Added actual Worker.fetch regression `TSP-071` for save-file, reject-file and merge routes. The test injects task KV read failure and asserts no KV write/delete or GitHub write side effect.
- **Exact candidate head:** `bf54ce2d34bbe72d79d24a115359ecd1b146efc9`.
- **Actions Run [47724298740](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47724298740):** L1 **1041/1041 PASS**; L2 NOT_REQUIRED; L3 SKIPPED; L4 SKIPPED. This is L1 test evidence only, not full item-3 acceptance.
- A separate L3 workflow-dispatch attempt [47723746935](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47723746935) was blocked by GitHub API HTTP 403 `Resource not accessible by integration` when creating a disposable ref; it did not reach the Workbench merge E2E assertion. The temporary dispatch eligibility edit was restored to the original workflow blob. No main ref, Cloudflare resource or production deployment was changed.
- **Status remains OPEN / NOT ACCEPTED.** The added regression closes one error-propagation defect only. Full service authorization, task/manifest/resource binding, default deny, all execution-surface bypasses, real isolated Worker runtime and account-side egress gates remain required. PR #399 remains Draft/unmerged.


### Exact final candidate head after evidence-record updates

- Final PR #399 candidate head for this audit slice: `6c1667ec3c7ff0e3aeedfdb5bea67eeea3c4fd07`.
- Exact-head Run [47724609582](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47724609582) completed SUCCESS: L1 **1041/1041 PASS**, 0 failures, 0 skipped; L2 NOT_REQUIRED; L3 SKIPPED; L4 SKIPPED. This run includes the evidence-record updates and the Worker/test source unchanged from the preceding 1041/1041 pass.
- L3 remains separately blocked by the earlier workflow_dispatch GitHub API 403; do not treat it as PASS or as a code assertion failure.

## 2026-12-07 — PR #399 checkpoint read-failure follow-up (PARTIAL)

- Exact candidate SHA: `556a48f9e879f2161a4d7be236488f12d8c22b72`; Worker implementation commit: `af2f59002dbc0398c14afe148c14f4902e4d358a`.
- `codeTaskCheckpointSnapshot()` now uses strict task-record reads. Post-merge callers persist an explicit unavailable checkpoint marker on read failure and continue the merge-history/cleanup path. `/api/code/tasks` no longer performs a redundant non-strict task reread after preview refresh.
- Regression cases: P2-CHECKPOINT-011 and P2-CHECKPOINT-012.
- Exact-head Run [47784969917](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47784969917): L1 **1043/1043 PASS**, 0 failures, 0 skipped; L2 NOT_REQUIRED; L3 SKIPPED; L4 SKIPPED. Installation-freeze status job SKIPPED for this workflow_dispatch ref. The earlier red Run [47784641964](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47784641964) was triaged: 10 failures shared one harness-extraction root cause (`codeTaskCheckpointSnapshotSafe` was outside the extracted function); the implementation was revised inline and the final exact-head run passed.
- Status: this persistence/evidence slice is L1-verified only. It does not accept Workbench hard-constraint item 3, Provider integration, full Workbench route/bypass coverage, L3 or L4. PR #399 remains Draft/unmerged; main and production remain unchanged.

## 2026-12-07 — pending-state and delivery-state persistence follow-up (PARTIAL)

- Latest exact code/test SHA: `ba4bdd22475d63c2d1a5fe53e15e9a941c289bb8`; Worker implementation commits `8c9d10ce43de62a97b0a80ec6f943090e3aa7581`, `aeef07180f67fecf2aa3d64dadc3c2d478ae3eeb`, `a5245e6ceba6d16eeb259a4bd40a0164458ff216`.
- Fixed pending KV outage semantics (TSP-072), reject-file partial audit reporting after irreversible GitHub restore (TSP-073), and retryable merge task-state persistence (WB-MERGE-09/10). Successful merge history/branch deletion is no longer reported as fully complete if the task commit state did not persist; recovery retains the commit SHA and avoids a second merge.
- Exact-head Run [47786718839](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47786718839): L1 **1047/1047 PASS**, 0 failures, 0 skipped; L2 NOT_REQUIRED; L3/L4 SKIPPED. Run [47786039180] was inspected: 19 failures came from a legacy unit fixture returning null for a successful task-record write; the fixture now models a successful persisted task event, while TSP-073 tests the real failure path.
- Status remains PARTIAL. This does not accept Workbench hard-constraint item 3, Provider integration, complete route/bypass coverage, L3 or L4. PR #399 remains Draft/unmerged; no main merge or production deployment.


## 2026-12-07 — Workbench item 3 Provider identity / task Manifest follow-up (PARTIAL)

- Exact candidate SHA: `2206fd6b3db1174925ed79a52f43fd454df8375d`; Run [47840275264](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47840275264).
- L1: 987/1015 PASS, 28 FAIL. L2: 109/110 PASS, 1 FAIL. L3/L4: SKIPPED. No layer is declared fully passing.
- Focused cases passing: PACC-G0-065, P2-OVERVIEW-008/009/010, TSP-050. Code changes include server-fixed `code-assistant` identity for `POST /api/code`, strict persisted task Manifest reload before Provider scope attachment, duplicate Worker declaration removal, and deterministic owner-scoped repo ACL key generation.
- Workbench item 3 remains OPEN / NOT ACCEPTED. The full run still contains 28 L1 failures and one L2 failure; Provider/Agent identity coverage and other call entry points remain incomplete. PR #399 remains Draft/unmerged. No production deployment or Cloudflare mutation.
