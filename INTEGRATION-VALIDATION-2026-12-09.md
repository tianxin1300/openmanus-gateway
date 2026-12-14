# 2026-12-09 integration validation

## Scope

This integration is based on `origin/main` at `7ad5e6487943bd6952abea0e6c97846dc878b9fe`. The following historical branches were audited without whole-branch merging:

- `audit/workbench-item3-isolated-20261208` at `6a261e393cc446f19eba091c8ebac67d23591382`
- `docs/unified-engineering-principles-20261208` at `00447a9b8251491e93fda2f7160fe4f78cd8170c`
- `preview/disable-github-actions-20261208` at `8b237cb00dc1b6d91826cecdf0c99c3bd65e6358`
- `preview/google-ai-studio-build-workspace-20261208` at `35b9fc4ed59bfd3c618e2119cd0940cc6441267e`
- `preview/node-local-runtime-20261208` at `dc93d1c14aeca0c4f93e5e4be18985ac7d087ccc`
- `preview/validated-local-runtime-20261208` at `a0a98b7d3ab5dec34f4c9fd48f220f3e30369e94`

The main implementation slice taken from the audit branch adds the Worker-side repository ACL, task/Manifest and resource-scope policy gates, controlled provider egress, redirect and private-host rejection, and the corresponding regression tests. The main branch Agent Registry and local Node runtime were retained when resolving the Worker conflict.

## Local evidence

- `node --test tests/*.test.cjs`: **1058 tests, 1058 passed, 0 failed, 0 skipped**.
- `npm run lint`: passed.
- `npm run build`: passed.
- Targeted Workbench policy and egress suite: **177 passed, 0 failed**.
- Local runtime `GET /healthz`: HTTP 200, `{"ok":true,"runtime":"node-local"}`.
- Local runtime `GET /`: HTTP 200; the HTML title is `聚合体 · AI 工作空间`.
- Local runtime unauthenticated `GET /api/agents/registry`: HTTP 401.

## Deployment status

The local environment has no `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID`. Repository workflows reference those names, but GitHub Actions Secret values cannot be read back into the sandbox. `wrangler whoami` therefore reports that the environment is not authenticated. No Cloudflare deployment or online HTTP health check is claimed from this run.

All repository workflow files are renamed to `.disabled`; local tests, build, and controlled deployment remain independent of GitHub Actions.

## Acceptance boundary

The local security and regression gates above pass. Workbench third-item acceptance, live Cloudflare deployment, live provider-account interoperability, and full-device/browser acceptance remain separate gates and are not marked complete by this record.

## Current main correction

本次重新核对确认当前 `main` 初始 SHA 为 `24d354db33ef3d8ca1dd439f232dd10f17e2c86e`，用户提供的 `7ad5e6487943bd6952abea0e6c97846dc878b9fe` 已是其祖先。Workbench ACL、任务 Manifest、资源范围和 egress 代码已在当前主线；Agent Registry、Total Agent 工作区和 Node 本地 runtime 也已保留。

原始回归测试依赖 `.github/workflows/*.yml` 的静态配置。此前将这些文件改名为 `.disabled` 导致 24 个读取失败。本次只恢复 16 个既有 workflow 的文件名，未改 workflow 内容，未执行 dispatch，也未依赖 GitHub Actions。

复验结果：`npm test` 为 **1058/1058 passed, 0 failed, 0 skipped**；`npm run build` 通过；本地 `/healthz` 为 HTTP 200；首页为 `聚合体 · AI 工作空间`；未登录 Agent Registry 为 HTTP 401；路径穿越请求为 HTTP 404。

当前仍未完成真实 Cloudflare 部署、线上 HTTP 健康检查、浏览器/设备矩阵、Workbench 第三项远程 runtime 审计、provider-account 互操作和 P0–P7 全量验收。

## 2026-12-09：六分支有效成果实际整合
- 从本地完整镜像逐文件审计六个历史分支；未覆盖 main 中更完整的 Worker 安全实现。
- 从 `preview/google-ai-studio-build-workspace-20261208` 整合 Build Studio 三栏工作台、移动端面板切换、样式和 `tests/workbench-studio-layout.test.cjs`。
- 从 `preview/validated-local-runtime-20261208` 整合 Agent Registry 的 Bearer token 请求头，覆盖读取、创建和删除。
- Node local runtime、Workbench ACL、Manifest、资源范围和 egress 测试主体已经存在于 main，未重复覆盖。
- 首次整合测试发现前端样式误插入内嵌预览字符串，导致 4 个既有脚本解析测试失败；已改为仅在文档末尾挂载样式并复测通过。
- `npm test`：1060/1060 通过，0 失败，0 跳过。`npm run build`、`node --check frontend/workspace-home.js`、`node --check worker.js`、`node --check server.js` 均通过。


---

## Current repository-wide branch reconciliation rule (2026-12-14)

This dated record remains historical evidence for its original scope/date; it must not be treated as proof of today's repository state. For any new work, first reconcile current main against all remote branches, all open/closed PRs, commit ancestry, actual implementation/test diffs, and exact-SHA Actions evidence. Do not equate documented gaps with missing implementations. Reuse `VERIFIED_REUSABLE`; for `IMPLEMENTED_NOT_INTEGRATED`, preserve the existing code and implement only the missing adapter/integration/verification; investigate `GAP_NOT_VERIFIED` before coding. Recover unique value before retiring duplicate branches, avoid repeat tests without a concrete reason, and keep one canonical implementation/evidence ledger. Follow [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md); disclose any incomplete scan. This policy does not rewrite the historical facts recorded above.


## Current mandatory repository-wide anti-duplication gate

This document is governed by the [repository-wide Branch, PR, and Deliverable Reconciliation Policy](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md). Before any new implementation, repair, refactor, test expansion, integration, or cleanup, reconcile the current main SHA, every remote branch, every open and closed PR, commit ancestry, actual code/test/documentation diffs, and exact-SHA Actions evidence. **Do not repeat or recreate existing work:** reuse the canonical implementation and tests; continue an existing suitable branch/PR; create a new branch, PR, implementation, or test suite only when a concrete, documented gap and the lack of a suitable existing owner are proven. Recover unique value before retiring anything. Reuse unchanged valid evidence and do not rerun identical tests without a recorded reason. Stop once the required behavior is evidenced; do not loop through repeated audits or reimplementation without a material repository/state change. Historical snapshots in this file are not proof of current state.
