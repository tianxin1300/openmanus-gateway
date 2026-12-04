# 开发链路状态与跨对话交接基线

> 更新时间：2026-12-04  
> 权威基线：main `998283bf28118d6bb8a95ea8d85b3e54d7331ea7`  
> 用途：新对话、分支 Agent、代码执行 Agent 接手时，先读取本文件，避免把“日常开发可继续”误判为“所有验收/部署门禁已解除”，也避免因重复诊断造成返工。  
> 本文件记录可复核的工程状态，不替代代码、workflow、Actions 和真实运行证据。

## 1. 当前总判定

**日常项目开发链路可继续；全量验收、Preview、真实 Runtime、Cron 和 Cloudflare 资源验证并未全部解锁。**

可直接继续：
- 读取仓库、分析需求、查历史验收与现有 PR/分支；
- 在独立临时分支编码、提交、推送、创建/更新 Draft PR；
- 运行不依赖新增工具安装的 Node tests / 契约测试；Build 已禁用，不得擅自触发。
- 使用本地 mock / simulator / 可替换适配层推进功能与契约测试；
- 对已有失败读取真实 Actions Job/Logs，最小修复并在同一隔离分支复验。

不能据此推断：
- Browser / GitHub API E2E 已执行或通过；
- Pages Preview 已部署、HTTP 200 或浏览器 ready；
- Local Worker Runtime、真实 Cloudflare DO/KV 已验证；
- Cron Issue Agent 已获准执行真实 Issue 外部副作用；
- 所有项目阻塞已清零，或生产部署已完成。

**不得把 SKIPPED、BLOCKED、NOT RUN 写成 PASS。** 每项必须标注适用 SHA、workflow/run、job 结果和验证类型。

## 2. 当前可复核基线

### main
- main SHA：`535adbd603840fd16425c6c2e1ae45b8d7311d08`（当前 main HEAD，已与 main ref 比对确认）。
- 仓库默认分支为 `main`。
- 日常开发不需要等待 PR #403 合并，也不需要为普通 Node tests / Build 打开全局安装冻结。

### PR #403（UEAP Workbench pilot）
- PR：[#403](https://github.com/tianxin1300/openmanus-gateway/pull/403)，Draft，未合并，未生产部署。
- head SHA：`9a148b3dcebefac36cb08da79b35d0b1f63f044b`。
- 与本次核对时 main 比较：48 commits ahead、0 behind；mergeable，状态 clean。后续状态必须重新查询，不能永久沿用该数字。
- 对应 Actions Run [47351840402](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47351840402)：Node tests 834 passed / 0 failed / 0 skipped，Build 成功，installation-freeze status 成功。
- 同一 Run 中 Browser / GitHub API E2E 为 skipped；因此不能宣称浏览器 E2E、Pages Preview E2E 或真实 Worker Runtime E2E 通过。
- PR #403 的 Cloudflare E2E workflow 已在分支中保留 main 的全局安装冻结保护，同时保留该试点所需 CODE_RUNNER DO binding / migration 配置；相关配置测试已纳入 Node tests。
- PR #403 还增加 UEAP Workbench 持久化 fail-closed 测试：task received、model call intent、model call result 任一持久化失败，必须在下一步之前停止。
- PR #403 包含 `worker.js` 的既有授权试点改动；这不构成后续对话修改冻结范围的通用授权。未经明确授权，不继续改动冻结文件或冻结 workflow。

## 3. 全局安装冻结：具体影响与非影响

全局安装冻结是对**安装新工具、依赖和真实外部执行环境**的保护，不是停止整个软件开发。

**独立约束：BUILD_DISABLED = ACTIVE（用户明确决定）。** 这与全局依赖安装冻结不是同一开关：即使某项 Node tests 不需要安装依赖，也不得顺带触发 `npm run build`，或启动会执行 Build 的 Actions / Preview / 部署工作流。只有用户明确改变决定后才可恢复。

| 工作类型 | 冻结期间状态 | 正确做法 |
|---|---|---|
| 代码阅读、架构分析、文档更新 | 可继续 | 直接执行 |
| 临时分支编码、commit、PR | 可继续 | 隔离分支，先查历史和文件所有权 |
| 已有依赖可运行的 Node tests | 可继续 | 使用仓库现有环境 |
| Build（本地或 Actions） | 用户已禁用 | 不运行 `npm run build`，不触发包含 Build 的 workflow；等待用户明确变更决定 |
| 需要新安装工具的测试 | 受限 | 先判断是否可用现有 runner、mock 或本地工具；不要擅自解除冻结 |
| Browser / GitHub API E2E | 当前受冻结条件控制 | 记录 skipped，不得冒充通过；继续可运行的本地契约覆盖 |
| Pages branch Preview | 当前受冻结条件控制 | 不把“代码可构建”写成 Preview 已部署 |
| Local Runtime E2E | 双条件门禁 | 需 `GLOBAL_INSTALLATION_FREEZE=false` 且 `AUTOMATION_BUILD_ENABLED=true`，并由 workflow_dispatch 启动 |
| Cloudflare 真实 DO / KV / Worker E2E | 受真实资源与冻结保护 | 开发期用模拟/适配层；真实资源验收按用户既定阶段统一安排 |
| Cron Issue Agent | 真实外部副作用受门禁保护 | 不为普通开发擅自启动定时处理 |

### 关键 workflow 入口
- `.github/workflows/test-project.yml`：`fast-validation` 同时执行 Node tests 与 `npm run build`，因此在 Build 禁用期间不得触发该 workflow；Browser + GitHub API E2E 另受 `GLOBAL_INSTALLATION_FREEZE == 'false'` 控制。
- `.github/workflows/verify-project.yml`：包含 dependency-free tests 与 Build；Build 禁用期间不得触发该 workflow。
- `.github/workflows/deploy-branch-preview.yml`：Preview 部署受全局冻结条件保护。
- `.github/workflows/workbench-local-runtime-e2e.yml`：必须同时满足全局冻结关闭和 `AUTOMATION_BUILD_ENABLED=true`，并手动 dispatch。
- `.github/workflows/code-auto-debug-cloudflare-e2e.yml` / `.github/workflows/workbench-cloudflare-e2e.yml`：真实 Cloudflare 资源路径受保护；不能用 mock 测试结果替代。
- `.github/workflows/cron-issue-agent.yml`：schedule / dispatch 会处理真实 Issue、评论/标签并上传日志；这是有外部副作用的自动化，不是普通测试开关。
- `.github/workflows/installation-environment-prepare.yml`：环境准备/安装动作要求冻结关闭和单次明确授权；不得为方便开发自动开启。

> 每次执行前必须读取 main 当前 workflow 文件，因为门禁可能变化；以上是 2026-12-04 核对结论，不是永久不变的代码事实。

## 4. Cloudflare 资源配额的开发边界

- Cloudflare KV 配额与 Durable Objects namespace 上限不应阻塞架构开发。
- 开发期间优先使用本地存储、模拟 DO、契约测试和可替换 adapter；接口与持久化语义应保持可迁移。
- 真实 Cloudflare KV / DO namespace 启用、部署和远程验收，可以推迟到整体架构接近闭环时统一处理。
- 不得为让 CI 变绿而删除真实资源验证、绕过配额错误，或把模拟结果写成真实资源通过。
- 真实资源遇到配额错误时，记录原始错误码、Build UUID、Run、SHA 和影响范围；继续做不依赖该资源的工作。

## 5. 每次新对话 / 新 Agent 接手的强制步骤

1. **先读认知**：本文件、`AGENTOS-COGNITIVE-ARCHITECTURE.md`、`AGENTOS-AUDIT-GOVERNANCE.md`、`WORKBENCH-HARD-CONSTRAINT-AUDIT.md`，以及目标模块的路线图 / ACCEPTANCE / handoff。
2. **核对 main**：读取当前 main SHA 和相关 workflow 当前内容；不能只依赖聊天记忆或旧 Run。
3. **核对已有工作**：查 open PR、Draft PR、分支、commit、Actions 和历史验收；检查文件所有权及重叠修改，避免重复实现或覆盖新文档。
4. **定义本轮边界**：写清目标、非目标、允许修改文件、冻结文件、外部副作用和验收类型。
5. **只补真实缺口**：已有实现和有效证据不重复造轮子；旧记录与新证据冲突时，以当前 main / 精确 SHA / 新鲜 Actions 为准，并保留历史记录。
6. **先做可运行验证**：可运行不依赖安装的 Node tests / 契约测试；Build 已禁用，不得触发本地或远程 Build。能用本地模拟继续的，不因远程资源门禁停工。
7. **真实 E2E 分层**：明确区分 unit/contract/mock、Browser E2E、Pages Preview、真实 Worker Runtime、真实 Cloudflare DO/KV、生产健康检查。每一层单独记录 PASS / FAIL / SKIPPED / BLOCKED / NOT RUN。
8. **失败先查日志**：读取失败 Job 的完整日志和步骤，不得重复派发旧 Run、盲目重试或凭猜测连续修改 workflow。
9. **通过及时交付**：目标验收完成后按仓库规则更新 PR；满足合并条件就及时合并，不无故堆积。未满足门槛则保留 Draft 并明确唯一剩余阻塞。
10. **合并后闭环**：记录 merge SHA、主支验证 Run、部署 Run、线上 HTTP 200 / 健康探测和文档更新；未做的项目明确写未做。

## 6. 统一状态用语

- `IMPLEMENTABLE`：可继续编码。
- `FAST_VALIDATION_PASS`：适用的 Node tests / Build 已在精确 SHA 通过。
- `E2E_SKIPPED_BY_FREEZE`：E2E 因冻结条件未运行，不是失败，也不是通过。
- `PREVIEW_NOT_VERIFIED`：没有当前 SHA 对应的 Preview + HTTP/browser 证据。
- `RUNTIME_NOT_VERIFIED`：真实 Worker Runtime 未完成验收。
- `EXTERNAL_RESOURCE_DEFERRED`：真实 KV/DO 资源按架构阶段延后。
- `EXTERNAL_SIDE_EFFECT_REQUIRES_AUTHORIZATION`：Cron / Issue 等真实外部动作未获本轮明确授权。
- `MERGED_AND_DEPLOYED`：只有 merge SHA、部署证据和线上健康探测齐全时才能使用。

状态必须逐层表达；不能用单一“已完成”覆盖多层证据。

## 7. 不可违反的协作约束

- 不得因为某个远程 E2E 被门禁跳过，就停止所有普通开发。
- 不得为了让某个 Run 全绿而擅自解除全局安装冻结、打开自动化构建、启动 Cron 或创建真实 Cloudflare 资源。
- 不得让用户去找助手本应读取的 Actions 日志、分支差异或现有实现。
- 不得重复查询同一个旧 Run 冒充推进；每次新提交都绑定新的完整 SHA 和对应 Run。
- 不得把分支测试通过说成 main 已合并、生产已部署或线上健康。
- 不得覆盖比分支更新的 main 文档；先同步 main，再以最新版本为底追加。
- 不得擅自修改用户明确冻结的文件 / workflow；本文件不扩大任何既有授权。
- 不得因认知文档更新就宣称代码执行协议、统一审计链或全入口 UEAP 已实现。

## 8. 交接结论

截至本次核对，正确的工作方式是：**继续正常项目开发；在不打开高风险全局门禁的前提下，把本地实现、契约测试和 Node tests 推进到可合并状态；Build 由用户明确禁用，不得擅自触发；Browser / Preview / Runtime / 真实 Cloudflare 资源 / Cron 作为独立验证层，按授权与资源条件处理。**

新对话必须先读本文件并核对当前 main 与 PR 状态。若实际 workflow、SHA 或 Actions 证据已变化，以最新仓库事实更新本文件，不得照搬旧状态。
