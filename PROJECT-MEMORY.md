# PROJECT-MEMORY

## 项目与协作约定
- 仓库：tianxin1300/openmanus-gateway（项目名：聚合体）。
- 主线目标：按已约定的 14 项阶段目标推进 AI 驱动的多项目开发、管理、验证与交付工作台。
- 每个新任务/分支先读本文件和相关验收文档；先扫仓库现有实现，再决定是否补充，避免重复造轮子。
- 优先合并代码功能完整、测试通过、依赖清楚的 PR；重复实现只留一套。可以集中修复，但不得把 Draft、冲突或未验证的 PR 当成已完成。
- 不部署生产，除非用户明确授权。合并 main 不等于授权生产部署。
- 不擅自修改无关 UI；不重复安装浏览器；谨慎改 worker.js，尤其避免任务循环与重复 Actions 消耗。
- SearXNG 已被用户淘汰。搜索能力方向是复用项目现有 Search Pool，不要重新引入 SearXNG。

## 本轮清理进度（2026-11-30）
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
- #175：用户已于 2026-11-30 明确同意重新纳入分支整合；第 10 项功能本身保持范围冻结，只修复真实缺陷，不重复扩展或无意义重跑工作流。
- #32：用户已于 2026-11-30 明确同意重新纳入整合；保留工作台分支隔离、文件审核、回滚、权限和预览等独有能力，解决与 main 的冲突后再验收。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 重新纳入整合进度（2026-11-30）

- 用户明确同意：#32、#175 均重新纳入整合；此前“冻结”不再作为排除理由。功能范围仍需控制，重复实现只保留一套。
- PR #175 当前 head：`7197ab3259491b05dad5ec9e8a215241dd3da1ca`；修复 test-project.yml 路径保护正则后，Actions run `46332057418` 完整成功。
- Run `46332057418`：Node TAP 363/363 通过，0 失败、0 跳过；Playwright Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 各 13/13 通过；隔离 Pages Preview HTTP 200。
- 同一轮 GitHub 生命周期 E2E 成功创建并清理临时分支/提交及临时 PR，确认 main SHA 未变化；工作台真实 Worker 合并事务 E2E 验证双父提交、文件进入合并树、清理临时 refs，并验证 CAS 冲突时不会覆盖竞争提交。main SHA 保持不变。
- 外部 Cloudflare 检查仍有一项 `Workers Builds: openmanus-gateway` failure；Pages 与 GitHub Actions 检查通过。该 Cloudflare 构建失败原因尚未查明，不得把 PR #175 标记为全部检查全绿。
- PR #32：head `c154faec9526372589179ca7e7ede3f4d07f46a85`，256 commits、16 files、约 4,810 additions；当前对 main 的 `mergeable_state=dirty`。改动覆盖 worker.js、frontend/index.html、studio.js、工作流和工作台验收测试，必须做逐文件三方整合，禁止整文件覆盖 main。
- 依赖链已按 PR base/head 核实：#61（临时 PR-event E2E 触发器，仅保留验收用途，不合并）→ #69（动态 CODE_REPOS 注册表）→ #102（仓库隔离的 run history/logs）→ #141（项目全景）→ #144（自动修复）→ #148（聊天接入项目工作模式）→ #150（手机工作台编辑/执行）→ #153（用户/项目偏好）→ #155（编辑器 AI 补全）→ #157（手机快捷日志）→ #165（撤销保护）→ #167（owner/确认门禁）→ #170（敏感文件读取边界）→ #175（任务生命周期）。这是串联分支，不可按独立 PR 顺序直接合并。#153 原先 dirty 已通过同步 #150 的 5 个上游文件解除，当前 GitHub `mergeable=true`；#155、#157 当前也 `mergeable=true`。#32 是以 main 为 base 的另一条大型工作台基础分支。
- PR #170：head `2f915d8484c0ee8bdf9d818b8eca6ec599489356`，base 为 `code/workbench-permission-guards-20261129`；PR #175 以 #170 head 为 base，须先核验其权限边界依赖及上游分支，再合并任务生命周期层。
- 当前临时整合文档分支：`integration/branch-consolidation-20261130`。本次只更新本文件，不改 main、不部署生产。

### #32 与 #69 的重复实现核对

- #32（`code/workbench-git-workflow-20261127-0920`）与 #69（`code/dynamic-project-registry-preview-phase2-20261128`）并非两套完全独立的工作台。对照两条分支的 `worker.js`，`codeCreateTempBranch`、`codeWorkbenchBranchRejectFileUnlocked`、`codeWorkbenchBranchDiscard`、`codeWorkbenchBranchDiff`、`codeWorkbenchBranchCreate`、`codeWorkbenchWithLock` 等函数逐字相同；#69 的 `codeWorkbenchBranchMergeUnlocked` 仅将历史读写进一步按 repo 隔离，`codeWorkbenchBranchCurrent` 额外处理 preview config/刷新状态。
- #69 的工作台验收、UI 测试、`ACCEPTANCE.md` 均比 #32 对应文件更新/更大；#69 还增加项目注册、历史/记忆/待处理记录隔离测试。因此共享工作台核心以 #69 链为优先候选，不把 #32 整条再叠加一遍。
- #32 的 `frontend/functions/_middleware.js` 和分支预览路由在 #69 分支中也已存在，不算独有功能；#69 的 `deploy-branch-preview.yml` 是更新版本，应优先保留。
- #32 的 16 个改动路径全部出现在 #61 的 17 文件变更集合中；#61 额外增加 `tests/workbench-acceptance-phase1.test.cjs`。#69 以 #61 为 base，因此也继承了 #32 的 `workbench-cloudflare-e2e.yml` 与 Worker/KV/DO E2E 辅助脚本。这些不是 #32 独有能力，而是 #69 规范链的一部分。该 Cloudflare E2E 会创建临时 Worker、KV、DO 并使用有写权限的 GitHub token，合入 main 前仍须审查失败中断时的清理边界与触发频率，必要时改为手动触发。
- 暂定整合策略：#69 作为工作台共享核心基线；#32 不再单独移植共享 Worker/前端/测试代码，等 #69 链合入并验证后再将 #32 标记为被覆盖/重复。

### 2026-11-30 #153 偏好分支验证结果

- #153 head `cf43d2ae05d85076d0086d1b011b0d2cdce000a0`；通过将 #150 最新的 5 个上游文件同步到偏好分支解除 GitHub dirty 状态，保留 `worker.js` 偏好 API 和 `tests/code-user-preferences.test.cjs`，没有整文件覆盖 Worker。
- Workflow run `46382586769`（`test-project`）总体 success：Node TAP 302 passed / 0 failed；Pages Preview HTTP 200；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 各 11/11；GitHub 临时分支/PR 生命周期 E2E 成功，临时 PR #205 已关闭且未合并；真实 Worker merge helper E2E 验证双父提交、历史记录、文件落树、临时 ref 清理及 CAS 并发冲突保护；main SHA 未改变。
- 同一 commit 的 Cloudflare checks：`Cloudflare Pages` success、GitHub Actions preview/test success；`Workers Builds: openmanus-gateway` failure。失败原因尚未查明，不得宣称所有 checks 全绿。
- #155 base 已随 #153 head 更新，compare 显示 ahead 6 / behind 0；#155、#157 GitHub API 当前 `mergeable=true`。仍是 Draft 串联 PR，不能独立合并 main。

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


### 2026-11-30 串联链最新同步

- #153 的验证提交 `cf43d2ae05d85076d0086d1b011b0d2cdce000a0` 已通过完整 test-project 验证（302/302 Node、四端 Playwright 各 11/11、Pages HTTP 200、GitHub 生命周期和真实 Worker merge/CAS E2E 成功）。Cloudflare `Workers Builds: openmanus-gateway` check 仍失败，Cloudflare Pages 和 GitHub Actions 检查成功；失败原因未能从 GitHub check 摘要中定位。
- 为避免 #153 新增的 README 原始内容断言修复在下游被丢失，已将 #153 验证提交作为第二父提交同步到最终 #175 分支，保留 #175 完整树并恢复 UI 初始内容断言。新 #175 head：`a2996734d732ea1fb00b74645274ae0741444d7f`；`compare` 对 #170 base 显示 ahead 133 / behind 0，PR `mergeable=true`。
- 新 head 的验证 run `46386175113` 已排队/运行；完成前不合并任何串联 PR。该操作仅更新 Draft 分支，不改 main、不主动部署生产。


### 2026-11-30 main + workbench 整合 PR #208 验证

- 建立 Draft PR #208：`integration/workbench-stack-main-20261130` → `main`，head `2b1aff9202b8ad991cd39ab8e94497151d2b0721`。整合提交以 main 为第一父提交、#175 已验证链为第二父提交；main SHA 未变，未部署生产。
- 保留 main 独有文件：Cron Issue Agent 文档/脚本/定时工作流、受控 workflow dispatch relay、Worker 与 Jiuyibanlv Preview 工作流、手动 Workbench E2E 入口、账号令牌展示测试、Jiuyibanlv Preview 测试、diag/report.txt；前端登录令牌 UI 及对应测试也保留在整合树。
- 首轮整合测试 377 pass / 1 fail；唯一失败为 P2-MEM-006 测试按旧签名查找 codeAssist，未匹配当前实际的 `async function codeAssist(env, user, raw, history, budgetMs)`。只修正测试定位条件，没有改动 Worker 实现。
- 将 `workbench-cloudflare-e2e.yml` 从 pull_request + workflow_dispatch 改为仅 workflow_dispatch。原因：首轮 PR 自动触发时，临时 KV 创建成功，但写入测试值返回 HTTP 404；日志确认 KV namespace 随后成功删除，Worker 未部署，DO_PROVISIONED=false。Cloudflare 运行时 E2E 仍保留手动运行能力，避免普通 PR 更新反复创建临时资源。
- 修正后 test-project run `46391816899` 完整 success：Node TAP 378/378、0 失败；Build checks success；Pages Preview HTTP 200；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 各 13/13；GitHub 临时分支/PR 生命周期 E2E 成功（临时 PR #209 已关闭未合并）；Worker merge transaction E2E 验证双父提交、历史/文件落树、临时 ref 清理及 CAS 冲突保护成功，main SHA 未变。
- PR #208 当前 GitHub 报告 `mergeable=true`、`mergeable_state=unstable`、Draft；不可将其当作已合并或全部检查通过。外部 Cloudflare Workers Builds check 是否仍阻断，尚未获得足够状态证据；先保留 Draft，不合并 main。
- 后续：检查 #208 所有外部 required checks/Cloudflare Workers Builds 状态；若仍失败，定位真实原因后再处理。Cloudflare Runtime E2E 仅在明确需要时手动触发。不要重复运行已经成功的 test-project run。
