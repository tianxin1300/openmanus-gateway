# GitHub Actions 分层测试执行策略

> 状态：PR 实施中。此策略定义测试选择、证据复用和失败归因；实际执行状态以对应完整 SHA 的 Actions 记录为准。

## 1. 四层测试

| 层级 | 目标 | 触发规则 | 结果含义 |
|---|---|---|---|
| L1 单元测试 | 函数、规则、数据结构与局部契约 | 日常优先；按变更文件映射到直接相关测试 | 只证明本层选定测试 |
| L2 模块集成测试 | AgentOS、Orchestrator、Workbench、Gateway 模块及接口协作 | 按影响模块执行，并扩展到受影响依赖模块 | 不得因 L1 通过而省略 |
| L3 端到端测试 | 输入→规划→执行→审查→交付完整链路 | 关键里程碑、核心执行链/权限/持久化/交付协议变化 | 受外部环境门禁时记录 BLOCKED/SKIPPED，不记 PASS |
| L4 完整设备矩阵 | iPhone、iPad、浏览器、Preview/部署环境 | 阶段验收，或 UI/浏览器/运行环境变化 | 只在实际设备与部署证据齐备时判通过 |

测试规划器无法可靠识别变更归属、基线不可用或变更范围未知时，必须退回完整 Node 测试集，不能用空测试集或“无影响”绕过验证。worker.js 属于共享执行入口，变更时执行全量 Node 测试；L1 先执行入口契约测试，L2 执行其余 Node 回归。模块映射必须将单元测试与集成测试分开，禁止同一组测试先放入 L1、再被去重逻辑从 L2 全部删除。

## 2. 五条防负担机制

1. **同一提交去重**：仅当完整 commit SHA、测试范围哈希、测试文件清单、Node 主版本、runner OS/架构均一致，且证据状态为 PASS 时复用。不同 SHA 不复用同一提交证据。
2. **并发控制**：并发组按 workflow + 实际被测试的完整 SHA（PR 使用 GitHub 合并测试 SHA）分组；同一 SHA 串行，避免重复 Run 同时执行；不同 SHA 使用不同并发组，不互相取消或覆盖。
3. **影响范围触发**：从 PR base 到 head 的文件差异生成 L1/L2 测试清单；共享入口、未知范围或依赖影响不明确时扩大回归，而不是缩小测试。
4. **验收证据复用**：证据必须记录完整 SHA、scope hash、测试清单、环境指纹、Run ID/Attempt、结束时间和 PASS 状态。源码树相同但 SHA 或测试范围不同，不构成同一提交证据。
5. **失败准确归因**：区分 CODE_TEST_FAILURE、ENVIRONMENT_BLOCKED、DEPENDENCY_FREEZE_BLOCKED、EXTERNAL_SERVICE_UNAVAILABLE、NOT_RUN、SKIPPED。环境阻塞不是代码失败，也绝不是代码通过。

## 3. 去重边界

去重是避免重复执行相同 SHA + 相同范围，不是跳过受影响回归的理由。任何变更导致 L2 依赖模块受影响时，必须执行对应集成测试；证据不匹配、失效、缺失或无法验证时必须重新运行。失败 Run 不得写入成功证据缓存。

## 4. 门禁与环境

- Build 开关独立于测试分层；本轮不启用 Build。
- 全局依赖安装冻结独立于 Actions；可使用 runner 已提供的 Node 环境运行无需安装的测试。
- 浏览器、Preview、真实 Runtime、Cloudflare 资源等环境不可用时，记录准确阻塞类别和原始证据，不得把 L3/L4 伪装成通过。Preview 是正常的隔离验收能力，允许在临时分支部署；安装冻结只禁止安装，不禁止使用已经准备好的 Wrangler/Playwright。
- L1/L2 不依赖 L3/L4 才能启动；某一层阻塞不能停止其他可执行层。

## 5. 验收证据字段

每条 PASS 证据至少包含：commitSha、scopeHash、levels、testFiles、nodeMajor、runnerOS、runnerArch、runId、runAttempt、completedAt、status。复用条件必须逐字段校验，不得只按 branch、PR 编号或源码树 SHA 命中。


## 6. L3 / L4 独立性
- L3 GitHub 生命周期与合并 API E2E 独立于 L4 浏览器/Preview 环境；L4 缺少浏览器缓存、Preview 凭据或依赖安装冻结时，不得阻断 L3。
- L4 仅在 UI/设备/浏览器范围受影响时执行；普通 Workbench 服务端策略改动不自动触发设备矩阵。测试规划器须使用路径分隔符精确识别 Workbench UI 子路径，并由单元测试覆盖 UI 命中与服务端不命中两种情况。L4 先检查已有 Wrangler、Playwright 与浏览器缓存：准备完整就部署隔离 Preview 并执行设备测试；缺失且不允许安装时记录 ENVIRONMENT_BLOCKED，不将其伪装成代码失败或 PASS。
- 当前工作流中的 L3 E2E 覆盖 GitHub 生命周期与合并 API；不能将其夸大为已覆盖完整产品任务链。完整输入→规划→执行→审查→交付链路仍需由对应真实任务 E2E 证据证明。

## 7. Cloudflare Pages Preview 边界
- 临时分支的隔离 Preview 是正常开发与验收能力，允许按 L4 影响范围部署；不得将 Preview 误解为生产部署。
- Cloudflare Pages Git 集成可能独立监听分支 push；GitHub Actions 内的 if 条件不能控制 Cloudflare Pages Git 集成。
- 本工作流也保留 Wrangler 显式部署隔离 Preview 的步骤，部署分支必须使用非 main 的临时名称，并验证返回的唯一部署 URL。
- 不假定任何 commit message 前缀能够跳过 Cloudflare Pages 自动 Preview；若需要避免重复 Preview，应依据 Cloudflare Pages 当前项目配置与实际部署证据调整，而不是使用未经验证的前缀。


## 8. Workflow YAML 解析失败与零 Job Run 处理

GitHub Actions Run 显示 failure 但 Jobs 数组为空、没有 Job 日志且 Run 日志下载返回 404 时，不得将其归因为 L1/L2 测试失败。优先检查 workflow YAML 是否解析成功、事件是否匹配、workflow 是否启用以及 job 是否被创建。特别注意：YAML plain scalar 不会把 shell 引号当作 YAML 引号；例如单行写成 run: echo "STATUS: detail" 会因冒号后空格被解释为 YAML mapping。包含冒号空格的命令必须写成块标量 run: |，再在块内使用 shell 引号。

PR #431 本轮已定位到该类根因：test-project.yml 的 L2_NOT_REQUIRED 汇总步骤曾使用含有冒号+空格的单行 run 标量，导致 workflow 无法正常解析并产生零 Job Run。修复提交 4950312b9bb38fd02a49e866b5dc002e37355349 已将其改为块标量；新增的 workflow-trigger-contract 测试会扫描仓库 workflow 文件中的单行 run 标量，防止同类 YAML 解析回归。该修复尚需由修复后真实 Actions Run 证明工作流成功加载及 L1/L2 实际执行。
