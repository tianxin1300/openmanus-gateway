# PROJECT HANDOFF — 2026-11-30

## 仓库与主线
- Repository: tianxin1300/openmanus-gateway
- Product: 聚合体（AI 驱动的多项目开发、管理、验证与交付工作台）
- Main code baseline verified in this handoff: fcdf89eab93d273b5dacf7f9c092013d8476d923（随后 main ref 1b8f8f66b590572713283756485ec30335e7cea5 为 diag-report 自动记录提交）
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
- PR #175：仍保持 Draft/冻结，不解冻、不合并。RUN-LIFECYCLE-01～22 的任务阶段、阶段历史、远端取消、状态刷新、失败重试与详情 UI 已在 main；继续搬运会造成重复。
- PR #210：仍保持 Draft，不合并。提取其 #114 的 task_id workflow binding/child lineage 增量，并与 main 的 durable task lifecycle 接合。
- 冻结 PR 是功能素材，不是功能排除项；后续仍需检查 #32 等冻结项，确认 main 是否缺少独有能力。

## 最新验证证据
- Actions test-project Run: 46489267254
- Tested code SHA: fcdf89eab93d273b5dacf7f9c092013d8476d923
- Node TAP: 406 tests, 406 pass, 0 fail, 0 skipped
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
- 406/406 Node tests 只证明本地隔离模拟与源代码断言通过。
- 真实 Cloudflare Runtime、Pages Preview、移动端 Safari/WebKit、本地 iPad/iPhone 设备操作均尚未由本次 run 验证。
- 不要因为 main 测试通过而声称任务生命周期已完成生产级端到端验收。
