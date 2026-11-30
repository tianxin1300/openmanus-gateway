# PROJECT HANDOFF — 2026-11-30

> 本文件用于新对话接续执行。仓库验收状态以 ACCEPTANCE.md 为准；本文件保存 PR/分支盘点、证据索引、执行顺序和防重复事项。状态快照依据 GitHub 在 2026-11-30 的实时查询；后续执行必须重新核对 GitHub，不得把本快照当作永久状态。

## 1. 当前工作边界

- 仓库：tianxin1300/openmanus-gateway；项目名“聚合体”。
- 当前工作分支：fix/cloudflare-e2e-build-cleanup-race-20261130。
- PR #208：open、Draft、base=main、head=integration/workbench-stack-main-20261130；不得把它视为已合并或已验收。
- 本次 Cloudflare 取消竞态修复仍在独立分支；未创建修复 PR、未合并、未改 main、未生产部署。
- #32 与 #175 保持冻结策略；在集成盘点中记录其代码继承/依赖关系，但不单独重复合并。
- 不触碰 worker.js，除非出现可复现缺陷且修复确有必要；避免重复触发 Actions。

## 2. 14 项阶段目标进度

14 项的原始顺序来自用户 2026-11-29 明确约定；权威状态见 ACCEPTANCE.md 第 6 节。

| # | 目标 | 状态 | PR/线索 | 当前判断 |
|---|---|---|---|
| 1 | 项目全景 | 进行中 | #141，依赖 #102 | 自动项目概览 PR 仍 Draft，需验证当前 head 注入与更新行为 |
| 2 | 自动调试 | 进行中 | #144 | 有界自动修复 PR 仍 Draft；失败修复和停止边界需当前 head 验证 |
| 3 | 聊天干活打通 | 进行中 | #148 | 首页聊天到项目工作模式的端到端链路仍待验收 |
| 4 | 可编辑器 | 进行中 | #150 | 文件编辑/保存/执行与分支隔离需当前 head 验证 |
| 5 | 个人记忆 | 进行中 | #153 | 用户/项目偏好记忆仍 Draft，需读写隔离和编辑验证 |
| 6 | 代码补全 | 进行中 | #155 | 上下文补全仍 Draft；旧提交测试不代表当前 head 通过 |
| 7 | 移动端体验 | 进行中 | #157、#150 | 模拟器通过不等于 iPad 9 / iPhone 13 Pro 实机验收 |
| 8 | 改动预览与撤销 | 进行中 | #165 | 需验证撤销不覆盖后续用户编辑 |
| 9 | 执行前确认与权限边界 | 进行中 | #167、#170 | 堆叠 PR，需危险操作确认、owner gate、敏感路径拒绝完整证据 |
| 10 | 任务状态与实时日志 | 冻结/专项待验收 | #175、#111、#114、#102 | #175 冻结；#111 较 #114 完整。远端刷新、取消同步、中断恢复/继续未被证明全部完成；不扩展、不重跑全套 |
| 11 | 测试结果闭环 | 进行中 | #133/#136、#106/#67、#208 | 测试覆盖与验收矩阵有重复；#208 的 378/378 Node 测试成功，但 Cloudflare Build cancelled，交付链未全绿 |
| 12 | 项目与个人记忆可编辑 | 进行中 | #153 | 需验证用户可编辑、持久化、项目隔离 |
| 13 | 上下文补全 | 进行中 | #155 | 与 #6 共用补全链，不得重复造两套模型入口 |
| 14 | 手机安全编辑体验 | 进行中 | #150、#157、#167、#170 | 需组合验证窄屏、键盘、换行、权限确认与敏感文件保护 |

## 3. PR 实时状态快照

### 3.1 当前打开的功能/集成 PR

以下状态由 GitHub fetch_pr 实时读取：

| PR | GitHub 状态 | Draft | Base ← Head | 说明 |
|---|---|---:|---|---|
| #208 | open | 是 | main ← integration/workbench-stack-main-20261130 | 集成总线；378/378 Node 测试通过但 Cloudflare Build cancelled；不得当作可直接合并 |
| #203 | open | 是 | main ← integration/pr60-automation-token-20261130 | 自动化令牌整合线；需审查与 #60 差异、Secrets/API Preview 证据 |
| #60 | open | 是 | main ← code/cron-automation-token-20261128 | GitHub 报告 mergeable=false；与 #203 有重叠，先比较差异，不直接合并 |
| #175 | open | 是 | code/permission-boundaries-20261129 ← code/task-lifecycle-20261130 | 冻结的第 10 项；只保留记录，不独立合并 |
| #170 | open | 是 | code/workbench-permission-guards-20261129 ← code/permission-boundaries-20261129 | 敏感文件读取边界；依赖 #167 |
| #167 | open | 是 | code/workbench-undo-safety-20261129 ← code/workbench-permission-guards-20261129 | owner/确认门禁；依赖 #165 |
| #165 | open | 是 | code/mobile-workbench-quick-actions-20261129 ← code/workbench-undo-safety-20261129 | 撤销保护；依赖 #157 |
| #157 | open | 是 | code/editor-ai-completion-20261129 ← code/mobile-workbench-quick-actions-20261129 | 移动端日志快捷入口；依赖 #155 |
| #155 | open | 是 | code/workbench-user-preferences-20261129 ← code/editor-ai-completion-20261129 | AI 补全；依赖 #153 |
| #153 | open | 是 | code/mobile-workbench-edit-run-20261129 ← code/workbench-user-preferences-20261129 | 用户/项目偏好记忆；依赖 #150 |
| #150 | open | 是 | code/chat-work-integration-20261129 ← code/mobile-workbench-edit-run-20261129 | 手机文件编辑执行；依赖 #148 |
| #148 | open | 是 | code/auto-debug-item2-20261129 ← code/chat-work-integration-20261129 | 聊天接入工作模式；依赖 #144 |
| #144 | open | 是 | code/project-overview-20261129 ← code/auto-debug-item2-20261129 | 自动调试；依赖 #141 |
| #141 | open | 否 | code/run-index-repo-isolation-20261129 ← code/project-overview-20261129 | 项目全景；依赖 #102 |
| #102 | open | 是 | code/dynamic-project-registry-preview-phase2-20261128 ← code/run-index-repo-isolation-20261129 | 仓库隔离运行历史；堆叠在 #69 上 |
| #111 | open | 是 | code/run-index-repo-isolation-20261129 ← code/unified-task-id-lifecycle-phase2-20261129 | durable task_id，较 #114 完整；仍 Draft |
| #114 | open | 是 | code/run-index-repo-isolation-20261129 ← code/task-id-lineage-phase2-20261129 | 与 #111 重复/较不完整，建议保留 #111，不单独合并 |
| #133 | open | 是 | code/run-index-repo-isolation-20261129 ← code/workbench-behavior-tests-20261129 | 与 #136 测试覆盖重叠，需比较后只保留一套 |
| #136 | open | 是 | code/run-index-repo-isolation-20261129 ← code/workbench-541-expansion-20261129 | 与 #133 测试覆盖重叠，需比较后只保留一套 |
| #106 | open | 是 | code/run-index-repo-isolation-20261129 ← code/phase2-acceptance-matrix-20261129 | 与 #67 验收矩阵/能力差距文档重叠 |
| #67 | open | 是 | code/workbench-acceptance-phase1-20261128 ← code/phase2-gap-matrix-20261128 | 与 #106 重复，只留一份主矩阵 |
| #69 | open | 是 | code/workbench-acceptance-phase1-20261128 ← code/dynamic-project-registry-preview-phase2-20261128 | 第二阶段动态 CODE_REPOS 注册表；#102 的父链 |
| #61 | open | 是 | main ← code/workbench-acceptance-phase1-20261128 | Phase 1 中间验收链；#208 说明 #32 工作台代码由 #61/#69 链继承，不应重复单独合并 |
| #132 | open | 是 | main ← feat/searxng-web-search-evidence-20261129 | GitHub mergeable=false；代码使用现有 Search Pool，但分支命名含旧 SearXNG 字样；公开证据隐私风险需先处理 |
| #32 | open | 是 | main ← code/workbench-git-workflow-20261127-0920 | 历史冻结；代码由后续 #61/#69 链继承，不独立重复合并 |

### 3.2 已关闭且已合并的功能 PR

| PR | 状态 | 合并提交/说明 |
|---|---|---|
| #59 | merged | c87ccee8e9b30f11483f20f566cd27a26857e5a1；登录令牌显示 |
| #58 | merged | b50ca6c7df09c42de23ff183473a2e0ac47f7b3b；Cron Issue Agent |
| #105 | merged | 3f6e8b5cb6516b4c9a0c563ff1d07be122ff90a1；Cron 队列选择修复 |
| #82 | merged | ecfef3a7b1c7a51d9ac3c9c45601e3eb54903424；独立 jiuyibanlv Worker Preview（不混入主线功能盘点） |
| #53 | merged | 之前项目记录为小型 deploy-branch-preview workflow 修复；本轮未重新读取其合并 SHA，后续核对时补全 |

### 3.3 已关闭但未合并 / 重复 / 临时验证 PR

- #65：closed、unmerged；60 秒模型请求超时已由 #58 覆盖，作为重复项，不重开。
- #209、#207、#206、#205、#204，以及更早的 #103–#202 区间内标题为 [E2E cleanup] 的 PR：临时 GitHub API E2E 生成并关闭的 disposable PR，绝不可合并。当前搜索快照中这些 PR 为 closed；若有未覆盖的旧编号，按标题和 body 识别后统一归类为临时验证 PR。
- #73、#86：closed/unmerged 的旧动态项目注册/授权分支；#69 为当前继承线，合并前仍须按代码差异核对，不要复活旧分支。

## 4. 分支归类

### 已合并（代码已进入 main）

- 对应已合并 PR 的源分支：#59、#58、#105、#82；另 #53 依据此前记录已合并。GitHub 源分支可能仍保留，不能因分支存在就重复合并。

### 待合并（仍须依赖排序、去重和当前 head 验收）

- 主工作台依赖链：#69 → #102 → #141 → #144 → #148 → #150 → #153 → #155 → #157 → #165 → #167 → #170。当前链上 PR 大多 Draft；必须按父到子顺序审查、验证、合并，不得先合并子 PR。
- 辅助候选：#111（task_id，先核验其父链是否能与 #102 安全整合）；#133/#136 只选一套；#106/#67 只选一份主矩阵。
- 自动化令牌：#203 与 #60 需差异比较后只保留完整实现；#60 当前 GitHub mergeable=false。
- 搜索：#132 先解决公开证据隐私问题；保留现有 Search Pool，禁止重新引入 SearXNG。
- Cloudflare cleanup race 修复分支尚未开 PR，需先完成 targeted E2E 验证再决定开 PR。

### 重复/淘汰候选

- #114 相比 #111 不包含完整 durable per-user/repo task record 与 authenticated /api/code/tasks read path；优先保留 #111。
- #133 与 #136：工作台行为测试覆盖高度重叠，只保留一套。
- #106 与 #67：Phase 2 验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #60 与 #203：自动化令牌实现重叠，先比较文件差异与功能完整度，再关闭落选项。
- #65：已由 #58 覆盖，已关闭。
- #61：中间验收链，不作为独立功能重复合并；其代码已由后续继承链吸收。

### 冻结

- #32：历史冻结；后续 #61/#69 链继承其工作台代码，不单独重复合并。
- #175：第 10 项任务生命周期元数据冻结；除可复现安全漏洞/回归外，不再扩展、不重跑。
- #208：Draft 集成 PR；本轮未授权合并，且 Cloudflare Build cancellation 尚未解决，不得合并。

### 未分类分支

- GitHub 分支列表仍含多条旧的 code/project-*、fix/*、ui/*、e2e/*、restore/* 和临时 merge-txn 分支。仅凭分支名不能断定是否已合并、重复或可删除。下一轮需将每个分支映射到 PR、比较 merge-base/差异及最近活动，再标记；禁止批量删除或批量合并。
- 当前明确的隔离修复分支：fix/cloudflare-e2e-build-cleanup-race-20261130。诊断分支 diagnostic/cloudflare-build-readonly-20261130 仅保存只读诊断工作流。

## 5. 测试结果与失败记录

| 对象 | 结果 | 证据/边界 |
|---|---|---|
| PR #208 head 2b1aff9202b8ad991cd39ab8e94497151d2b0721 | 378/378 Node tests passed；Build checks success；Pages Preview HTTP 200；四套 Playwright 各 13/13；GitHub branch/PR lifecycle 与 Workbench merge/CAS E2E success | Actions run 46391816899；Cloudflare Worker Build 4b563267-c051-4447-9b4d-9e75339e35ab 最终 stopped/cancelled，整条交付不能判定通过 |
| PR #170 permission boundary | 历史失败 run #1380：328 项中 327 passed、1 failed，唯一失败 P2-PERM-018；后续修复后曾记录 328/328 通过 | 失败记录必须保留；当前 PR head 仍需核对最新 check，而不是沿用旧绿灯 |
| PR #175 | 历史记录 Node 352 通过、移动端四套合计 52 通过 | 只代表历史提交；PR 仍 Draft 且冻结，不能作为第 10 项完整验收 |
| PR #155 | 历史提交 308 passed、0 failed；四套移动端各 12/12 | GitHub branch/PR lifecycle 与 merge/CAS E2E 在该次运行 skipped；不宣称全部端到端通过 |
| PR #111 | 历史 Node 286 passed；Build、Playwright、GitHub API E2E、隔离 Worker Runtime E2E 曾通过 | 旧 head 证据；仍 Draft、堆叠在 #102 上 |
| PR #106 | 历史 Node 268 passed；Pages Preview、四套 Playwright、GitHub PR lifecycle 和 merge/CAS E2E 通过 | 旧 head 文档证据；当前 Draft head 需重验 |
| PR #69 | 历史 Node 258 passed | 旧 head 证据；当前 Draft head 需重验 |
| Cloudflare Build 4b563267-c051-4447-9b4d-9e75339e35ab | status=stopped，build_outcome=cancelled | npm ci 与 npm run build 成功；停止发生在 wrangler preview 阶段；时间线指向 E2E 清理临时分支竞态 |
| cleanup race 修复分支 | Node syntax 与 mock 多 Build 等待测试通过；分页读取补丁已提交 | 真实受影响 E2E 未执行；不得标记验收通过 |
| cleanup race 分页防护 | 两个等待函数按 total_pages 遍历，每页 200 条；分页元数据缺失/非法则 fail closed，保留 refs | 代码提交 b49b88f、8c2e24e；本次新改动尚未运行真实 E2E |

## 6. 下一步执行任务（严格顺序）

1. 读取最新 ACCEPTANCE.md、PROJECT-MEMORY.md 和本交接记录；确认修复分支 HEAD 与当前 main/integration head，禁止从旧 SHA 开始操作。
2. 对 cleanup race 修复分支做 targeted validation：只执行相关两个 E2E 脚本/工作流所需验证，检查 Cloudflare Builds 所有分页、多个 Build、API 失败、8 分钟超时、无 Build 记录等负面路径；不得触发完整 378 项 suite。
3. 修复 targeted validation 中发现的真实缺陷；每次只改相关文件，局部测试通过后再更新 ACCEPTANCE.md 和本文件。
4. 真实 E2E 验证通过后，创建独立 Draft PR；不直接并入 #208、不合并 main，除非用户后续明确授权并确认检查状态。
5. 重新盘点全部 PR 当前状态和所有分支差异；按父子依赖先审 #69/#102，再依序推进 #141/#144/#148/#150/#153/#155/#157/#165/#167/#170；每个 PR 合并后核对 main SHA、对应测试和预览，不连环盲合。
6. 先完成重复候选对比：#111 vs #114、#133 vs #136、#106 vs #67、#60 vs #203；只保留更完整且证据充分的一套。
7. #132 先移除/隔离公开证据中的用户隐私数据；不引入 SearXNG。
8. #175 和 #32 继续冻结；#208 在 Cloudflare cancellation 根因修复并有完整检查证据前保持 Draft。
9. 每项验收状态变化立即同步 ACCEPTANCE.md；每次跨对话交接更新本文件；状态必须引用真实 commit、PR、Actions run 或日志。

## 7. 不可重复执行事项

- 不重复实现项目仓库注册表、Search Pool、codeLLM() 模型轮换、已有浏览器缓存配置、现有验收机制。
- 不重新引入已淘汰的 SearXNG。
- 不重新运行已经通过且未受改动影响的 378 项完整测试；只跑受影响测试。若改动影响面无法隔离，先说明原因再决定。
- 不为 Cloudflare Build cancellation 再次部署生产；只读诊断工作流不允许变成部署工作流。
- 不要在 Cloudflare Builds 尚未全部 stopped 时删除触发分支；API 错误/超时必须保留 refs。
- 不要重复创建 disposable E2E PR/分支而不清理；临时 E2E PR 绝不可合并。
- 不要重复合并 #32 的工作台代码；后续 #61/#69/#208 链已承载其继承内容。
- 不要重开/扩展 #175 的第 10 项，除非有真实回归或安全漏洞。
- 不要把 Draft、mergeable=true、旧 head 通过、跳过的步骤、Cloudflare cancelled 或单项 Node 测试通过描述成整体验收通过。
- 不要批量合并所有 PR，也不要批量删除未分类分支；先看差异、依赖、测试和真实 PR 状态。
- 不改 main、不合并 PR #208、不生产部署，除非后续获得明确授权。

## 8. 交接约定

- 原对话保留历史决策与过程；新对话只需从仓库 ACCEPTANCE.md 与本文件继续，不要求用户重复解释。
- ACCEPTANCE.md 是验收状态依据；本文件是交接/PR/分支/失败记录索引。两者冲突时，以 ACCEPTANCE.md 的验收判定规则为准，并立即修正交接记录。
- 每次执行必须留下可核验的 GitHub commit、PR 状态、workflow run 或日志；无工具证据时明确标注未执行/未验证。



## 9. 2026-11-30 最新分支治理结果

### 已完成的 PR 状态调整
- PR #67：已评论说明其 `PHASE2_GAP_MATRIX.md` 是早期能力缺口快照，被后续基于 #69/#102 的 #106 正式验收矩阵替代；已关闭（unmerged）。不删除其分支，保留审计历史。
- PR #136：base 已调整为 PR #133 的 head 分支 `code/workbench-behavior-tests-20261129`，形成堆叠关系；GitHub 复核 mergeable=true。未合并到 main。
- PR #114：尝试把 base 调整为 #111 head 时 GitHub 判定 dirty（冲突），已恢复原 base `code/run-index-repo-isolation-20261129`。不能把它当作 #111 的可直接合并重复分支。

### #111 / #114 决策
- #111 保留为 durable task_id 主集成线：head `dd621f4f14615ba99fc90c9924d01d431270f53a`；PR test run #46193437591 Node/Build/Pages/Playwright/GitHub lifecycle/Merge-CAS 成功，Worker Runtime run #46191867141 成功；Cloudflare Workers Builds 外部 check failure。
- #114 保留为补充实现候选：其 `codeWorkflowContext` 为工作流启动校验 repo/ref/task_id，并将 task_id 绑定到当前用户+仓库临时分支；同时增加创建/复用、保存、拒绝、预览等 task_id 冲突保护。#111 head 不含这些特定校验。
- #114 的 TASK-LINEAGE-10 历史失败已定位为测试 fixture 不合法：`task-other` 长度不符合正则，测试错误期待 409。已改为 `task-other-123`，提交 `f0f74a730c17cebe09f3f0c7984bdd2f7a3243f2`。新 Actions run #46445577390/#46445559621 的 Node TAP 均 278/278、0 failed。
- #114 当前整体 workflow failure 来自 Cloudflare Pages upload-token API（/pages/projects/zhineng/upload-token）失败及 Workers Builds 外部检查 failure，不是 Node 测试失败。
- 下一步不是关闭 #114；要基于 #111 创建隔离整合分支，把 #114 的独有代码和测试以三方差异方式整合，再运行受影响测试。不能直接把 PR #114 base 改为 #111，因为 GitHub 已报告 dirty。

### #133 / #136 决策
- #133 保留：独立 39 个行为场景与覆盖文档；run #46205341386 Node 308/308、Pages、四套 Playwright、GitHub PR lifecycle、Merge/CAS 成功；Workers Builds 外部 check failure。
- #136 保留并堆叠在 #133：额外 WB2/WB3 场景、移动端浏览器和扩展测试计划；PR run #46214329114 Node 469/469、0 failed/0 skipped，Pages、四套 Playwright、GitHub lifecycle、Merge/CAS 成功。
- #136 测试计划明确 Track B 的 120 个目标尚未达到，且真实 rollback 失败仍是产品验收 blocker。不能宣称 541-case 全部完成。push run #46214324873 的 Pages branch alias 探测 404 单独记录；PR run #46214329114 的 branch preview 成功。
- #136 base 已改为 #133 head；下一步在组合分支检查 39 个行为场景与 200 个 WB2 场景是否存在重复，再核对未达到的 Track B 目标和 live rollback。

### #67 / #106 决策
- #67 已关闭（unmerged），作为早期能力缺口快照归档；#106 保留为正式验收矩阵，仍 Draft。
- #106 的 Cloudflare Workers Builds 外部 check failure；Node/Pages/Playwright/GitHub E2E 历史通过不能覆盖该外部失败。

## 10. 下一步执行任务（更新）
1. 先完成 Cloudflare cleanup-race 修复分支的 targeted validation；不得重跑未受影响的 378 项完整 suite，也不改 #208/main/生产。
2. 在隔离整合分支上处理 #111 + #114：以 #111 为主，三方比较并只移植 #114 独有的 workflow task_id 绑定和冲突校验；解决 worker.js/frontend/index.html/workbench 测试冲突，执行相关测试与 GitHub/Cloudflare 隔离验证。未完成前不关闭任一 PR。
3. 在 #133 → #136 堆叠链上核查实际唯一测试场景数；不把参数重复或测试计划目标当成已执行通过；修复/验证 live rollback blocker。
4. 以 #106 为正式验收矩阵；#67 已关闭，不重开。若有独有事实缺失，只补进 #106/ACCEPTANCE.md。
5. 完成以上后再继续 #69 → #102 → #141 → #144 → #148 → #150 → #153 → #155 → #157 → #165 → #167 → #170 依赖主链的合并前审查。
6. #32、#175 继续冻结；#208 保持 Draft；不生产部署。



## 11. 2026-11-30 最新整合补充

### PR #111 / #114 / #210
- #111 继续作为 durable task_id 主线。
- #114 已关闭（unmerged），其独有 workflow task_id 校验和子运行血缘已移植到 Draft PR #210；#114 分支保留作审计来源。
- #210 base 为 #111 head 分支，head `af065a30e5f6d6d39e172cf1a80177f526d121cc`。整合内容：共享 `codeWorkflowContext` 用于 verify/deploy/both；拒绝无效 task_id；任务绑定分支必须带匹配 task_id；子 Actions run、run-index、durable task run 记录继承父 task_id；preview/discard 记录保留 task_id。保留 #111 更严格的 `codeTaskMatches`，没有覆盖成 #114 较弱的条件判断。
- #210 首轮 46448624689 暴露旧测试沙箱缺少 `codeNewTaskId` stub，修正后第二轮 Actions run #46449687748：Node 293/293、Build checks success。Pages Preview 阶段因 Cloudflare API `/pages/projects/zhineng/upload-token` 失败，Playwright 与 GitHub E2E 跳过；Workers Builds 外部 check failure（Build ID `961b7c64-b701-4cc9-b496-08272a960379`）。因此 #210 仍 Draft，不合并到 #111，等待平台检查可用后做 targeted preview/E2E。
- #111 仍 open / Draft；Cloudflare Workers Builds 外部 check failure。#210 尚未合并，#111 不得标记最终完成。

### PR #60 / #203
- #60 已关闭（unmerged），关闭评论记录原因。Automation-token endpoint、UI 和测试与 #203 完全相同；#203 是唯一保留的 automation-token PR。
- #60 其余独有改动未合并：旧版 studio 自动修复轮询与 #144 重叠；OpenRouter 动态 catalog 每次 codeLLM 调用额外请求目录，扩大已审核模型集合且增加外部网络延迟；wrangler cron 改成每分钟不符合 Issue Agent 30 分钟计划；PR60 smoke workflow 与专门 E2E 重复。
- #203 仍 open / Draft；Node test run #46331195418 success、Pages success，但 Workers Builds 外部 check failure（Build ID `d88aa3f9-c81d-4bbb-a99a-bc954507c2f8`）。不得合并/生产部署。

### 当前关闭与堆叠清单
- 已关闭（unmerged）：#60、#67、#114。关闭原因均已写在 PR 讨论；相关分支没有删除。
- 保留 Draft：#111、#133、#136、#106、#203、#210。
- 堆叠：#136 base=#133 head；#210 base=#111 head。
- 正式验收矩阵：#106；#67 不重开。
- 冻结：#32、#175；#208 仍 Draft 且不合并。


## 12. 2026-11-30 15:43 UTC 最新实查补充（以 GitHub 实时状态为准）

### PR 实际治理结果
- #114 已关闭（unmerged），关闭评论说明其 task_id workflow binding/lineage 独有能力已移植到 #210；旧分支保留，不删除。
- #67 已关闭（unmerged），其早期单文件 gap snapshot 由 #106 正式证据分级矩阵替代；关闭评论已记录原因。
- #136 继续堆叠在 #133 上（base=#133 head）；两者功能互补，不关闭任一 PR。
- #210 继续堆叠在 #111 上（base=#111 head）；#111 保留 durable task lifecycle 主线，#210 提供 workflow task_id guard/lineage 补充。

### #210 当前失败的准确根因
- 当前 head：`af065a30e5f6d6d39e172cf1a80177f526d121cc`。
- Actions run #46449687748：Node TAP 293/293、Build checks success；Pages Preview 在 `/accounts/.../pages/projects/zhineng/upload-token` 返回 Cloudflare Authentication error code 10000，Playwright 与 GitHub lifecycle/Merge-CAS E2E 因前置部署失败而 skipped。
- 同一提交的 Workers Builds 外部检查 failure，Build ID `961b7c64-b701-4cc9-b496-08272a960379`。
- 这是 Cloudflare API token 权限/认证阻塞，不能归咎于 task_id 代码测试；不能把 skipped 的 E2E 算通过。当前不改代码规避认证、不合并、不生产部署。
- 下一步只需在 Cloudflare 凭证侧确认该 GitHub Secret 的 Pages 项目上传权限，再重跑 #210 的隔离预览和受影响 E2E；不重跑未受影响的 378 项测试。


## 13. PR #133/#136 最新真实 Runtime 缺陷证据
- 已复查 #136 的 Cloudflare Runtime run #46210108075，head 为 `fb396e151dff7569f393f26890b04e687933a4d9`。日志最终结果：109/110 L4 live cases passed，1 failed，0 not attempted；临时 Worker、DO、KV cleanup 成功，main SHA 保持不变。
- 唯一失败是 Worker `POST /api/code/rollback` 返回 HTTP 400：`当前项目没有可回滚的历史记录`。该路径用于回滚刚刚通过真实 Worker/GitHub API merge 建立的历史记录。日志中旧版编号为 WB3-RECOVER-003；当前源文件编号已变为 WB3-RECOVER-004。
- #136 当前 head `2693769ebb09120d1ed1567193037c1841546d37` 相对失败 head 的 17 个提交只改了 workflow、测试和测试计划，没有修改 `worker.js`。所以 469/469 Node + 浏览器通过不能证明真实 rollback 修复；当前 head 尚未重跑 L4 Runtime。
- 不要修改测试以容忍 HTTP 400。下一步在 #136 当前 head 重新运行/复现该 L4 路径，再检查历史记录写入、按 repo 查询、rollback id 查找的 key/schema 是否一致，必要时最小修改 Worker 并补回归测试。#136 仍 Draft，不合并。

## 9. 最新实时快照（2026-11-30 16:13 UTC）

本节覆盖较早的 PR 快照；下一轮必须重新读取 GitHub，不得沿用旧 SHA 或旧状态。

### 9.1 当前 23 个 open PR 的真实 base/head

| PR | Base ← Head | 当前处理原则 |
|---|---|---|
| #210 | code/unified-task-id-lifecycle-phase2-20261129 ← integration/task-id-lineage-consolidation-20261130 | 堆叠在 #111；保留 durable task store 与强校验，吸收 #114 独有 workflow task_id lineage；预览认证阻塞 |
| #208 | main ← integration/workbench-stack-main-20261130 | 用户明确禁止触碰/合并；Draft |
| #203 | main ← integration/pr60-automation-token-20261130 | 长期自动化令牌整合候选；须比较 #60 差异，不可直接合并 |
| #175 | code/permission-boundaries-20261129 ← code/task-lifecycle-20261130 | 冻结，不解冻、不扩展 |
| #170 | code/workbench-permission-guards-20261129 ← code/permission-boundaries-20261129 | 权限链后段，依赖 #167 |
| #167 | code/workbench-undo-safety-20261129 ← code/workbench-permission-guards-20261129 | owner/确认门禁，依赖 #165 |
| #165 | code/mobile-workbench-quick-actions-20261129 ← code/workbench-undo-safety-20261129 | 撤销保护，依赖 #157 |
| #157 | code/editor-ai-completion-20261129 ← code/mobile-workbench-quick-actions-20261129 | 移动端日志快捷入口，依赖 #155 |
| #155 | code/workbench-user-preferences-20261129 ← code/editor-ai-completion-20261129 | 上下文补全，依赖 #153 |
| #153 | code/mobile-workbench-edit-run-20261129 ← code/workbench-user-preferences-20261129 | 用户/项目偏好，依赖 #150 |
| #150 | code/chat-work-integration-20261129 ← code/mobile-workbench-edit-run-20261129 | 移动文件编辑执行，依赖 #148 |
| #148 | code/auto-debug-item2-20261129 ← code/chat-work-integration-20261129 | 聊天到项目 Agent，依赖 #144；GitHub 当前 mergeable=false |
| #144 | code/project-overview-20261129 ← code/auto-debug-item2-20261129 | 有界自动修复，依赖 #141 |
| #141 | code/run-index-repo-isolation-20261129 ← code/project-overview-20261129 | 项目全景，依赖 #102 |
| #136 | code/workbench-behavior-tests-20261129 ← code/workbench-541-expansion-20261129 | 堆叠 #133；当前 head 已有 rollback history 修复，L4 待复验 |
| #133 | code/run-index-repo-isolation-20261129 ← code/workbench-behavior-tests-20261129 | 行为测试层；与 #136 互补，先保留两者 |
| #132 | main ← feat/searxng-web-search-evidence-20261129 | 独立搜索能力；mergeable=false；公开证据隐私风险需先处理；不重新引入 SearXNG |
| #111 | code/run-index-repo-isolation-20261129 ← code/unified-task-id-lifecycle-phase2-20261129 | durable task_id 主实现；mergeable=false；#210 的父链 |
| #106 | code/run-index-repo-isolation-20261129 ← code/phase2-acceptance-matrix-20261129 | 当前正式验收矩阵；替代已关闭 #67 |
| #102 | code/dynamic-project-registry-preview-phase2-20261128 ← code/run-index-repo-isolation-20261129 | 项目仓库注册表后的运行记录隔离基础层 |
| #69 | code/workbench-acceptance-phase1-20261128 ← code/dynamic-project-registry-preview-phase2-20261128 | 动态 CODE_REPOS 注册表基础层 |
| #61 | main ← code/workbench-acceptance-phase1-20261128 | Phase 1 中间验证 PR；不作为独立功能重复合并 |
| #32 | main ← code/workbench-git-workflow-20261127-0920 | 冻结，不解冻；后续链已继承相关代码 |

### 9.2 已关闭未合并的去重结果

- #114：closed、unmerged；独有 workflow task_id binding 与 child-run lineage 已移植至 #210。#210 以 #111 为 base，保留 #111 更严格的 codeTaskMatches。不再把 #114 作为独立合并候选。
- #67：closed、unmerged；由 #106 正式验收矩阵替代。
- 两条关闭分支保留审计记录，不删除、不重开。
- #133/#136 保留为堆叠互补层；不因测试文件/主题相近就删除一方。

### 9.3 本轮真实缺陷修复与 CI 证据

- PR #136 head：19320c7cd4feb28fa0e2e40293c094953c5c2e82；base 为 #133 head branch。
- 根因从旧 Runtime run #46210108075 复核：commit merge history 与 discard audit 共用 20 条上限；25 条 discard audit 将可回滚 merge commit 挤出历史列表，rollback 因找不到 history ID 返回 HTTP 400。
- 修复 commit：b065682f4ed17279f4f4e3109f50785c809d8d25；回归测试 commit：19320c7cd4feb28fa0e2e40293c094953c5c2e82。改动仅 worker.js 与 tests/code-history-isolation.test.cjs。
- 当前 head test-project run #46456884398，job #141982253643：Node TAP 509/509 passed，0 failed；Build checks success；P2-HISTORY-007 通过。
- 同一 Actions 整体 failure 的唯一失败步骤是 Cloudflare Pages preview deploy，upload-token API 返回 Authentication error code 10000。四个 Playwright 设备项目与 GitHub lifecycle/merge E2E skipped；不可称整体验收通过。
- PR #210 run #46449687748/job #141956487098 同样在 Pages upload-token 认证失败；不要重跑未修复凭据的部署步骤。
- #136 L4 Runtime 尚未在修复后重跑。Runtime workflow 是 workflow_dispatch only；本轮可用 GitHub 工具没有 dispatch 动作，且未修改触发器/消耗 KV 配额。当前结论：代码修复已提交、Node 回归通过、Build checks 通过；Pages/Playwright/GitHub E2E 被外部认证阻塞；L4 待验证。

### 9.4 不可重复执行 / 不可越界事项

- 不重复执行 PR #136 的 509 项 Node 测试，除非相关代码再次变化；不以该结果替代预览与 L4 验收。
- 不在 Cloudflare Token/Account 权限未修复前重跑 Pages 部署；只检查权限配置，不读取或输出 Secret 值。
- 不把 Cloudflare Authentication error 归为代码缺陷；workflow 已正确引用 CLOUDFLARE_API_TOKEN 与 CLOUDFLARE_ACCOUNT_ID，日志确认 Wrangler 读到了自定义 token。
- 不动 main、PR #208、#32、#175；不部署生产。
- PR 先按父链验证、差异去重，再决定是否保留/合并；Draft/mergeable=true/旧 head 通过都不等于已验收。
### 9.5 父分支过期/分叉核验（2026-11-30 16:20 UTC）

Compare 使用明确的提交 SHA，而非 PR 标题或分支名。结果如下：

| 比较 | ahead | behind | 判定 |
|---|---:|---:|---|
| #141 head 32887ca vs #102 current head 74422984 | 8 | 0 | 祖先同步；可作为当前项目全景链的优先验证候选 |
| #111 head dd621f4 vs #102 current head 74422984 | 21 | 45 | #111 子链基线明显过期；先整合父链差异 |
| #210 head af065a3 vs #111 head dd621f4 | 5 | 0 | #210 与 #111 同步，但继承 #111 对 #102 的 45 commits behind |
| #133 head 64e5c77 vs #102 current head 74422984 | 7 | 45 | #133 测试分支基线过期；先整合 #102 最新提交 |
| #136 head 19320c7 vs #133 head 64e5c77 | 48 | 7 | #136 比 #133 当前 head 少 7 个父提交；L4 修复测试不能掩盖这个 ancestry gap |
| #106 head a9c8151 vs #102 current head 74422984 | 11 | 47 | 验收矩阵分支基线过期；内容可移植，旧分支不可直接并入 |

因此，#111/#210、#133/#136、#106 虽然 PR base/head 字段看似堆叠，但当前提交图并非都与 #102 最新 head 同步。任何合并前必须在隔离分支重放/整合父分支新增提交，并重新核对文件差异与受影响测试。当前未做 rebase、force-push、PR retarget 或 merge。

- PR #60 已由 GitHub 实时查询确认 closed、unmerged；PR #203 当前 open、Draft、base=main，是自动化令牌候选。#60/#203 不能只凭历史记录判为完全等价，仍需按实际文件 diff 审查。
- 这轮没有重跑 Node 测试；只做 GitHub PR 元数据、提交 compare 和 Actions 日志读取。
### 9.6 14 项功能链的逐边 ancestry compare（2026-11-30 16:25 UTC）

| 父 → 子 | ahead | behind | 当前处理 |
|---|---:|---:|---|
| #141 → #144 | 47 | 0 | 同步 |
| #144 → #148 | 4 | 50 | 分叉；#148 mergeable=false，先重整父链 |
| #148 → #150 | 15 | 0 | 同步 |
| #150 → #153 | 7 | 8 | 子分支落后 8 个父提交，先重整 |
| #153 → #155 | 7 | 0 | 同步 |
| #155 → #157 | 2 | 2 | 分叉，先重整 |
| #157 → #165 | 3 | 0 | 同步 |
| #165 → #167 | 11 | 0 | 同步 |
| #167 → #170 | 38 | 0 | 同步 |
| #170 → #175 | 133 | 0 | 同步，但 #175 冻结不解冻 |

当前已有成功 Actions 证据的子分支仍只代表各自 head 的测试，不代表父链已整合：#148 run 46258525076、#150 run 46267941705、#153 run 46382586769、#155 run 46386021616、#157 run 46263945053、#165 run 46270727470、#167 run 46275969100、#170 run 46281098932 均为对应 head 的 test-project success。#141/#144 当前 head 未从 PR-triggered workflow 查询到对应 run；不要用旧提交结果代替当前 head 证据。

这些 compare 结果说明，当前下一步不是盲目合并整个堆栈，而是先解决 #144/#148、#150/#153、#155/#157 三处 ancestry gap，再验证每条分支合入后的整体差异。
- Cloudflare 官方 API 文档确认 upload-token GET endpoint 的 Accepted Permissions 是 Pages Write；Direct Upload CI 文档将其对应为 Account → Cloudflare Pages → Edit。下一步只需核对 CLOUDFLARE_API_TOKEN 是否含目标账户 Pages:Edit/Pages Write，且 CLOUDFLARE_ACCOUNT_ID 指向 zhineng 所属账户。Wrangler 的 User Details Read / Memberships Read 提示不是该 endpoint 要求，不要把额外用户资料权限误当修复条件。
## 2026-11-30 16:35 UTC — PR #132 Search Pool API schema correction
- PR #132 的实际 runtime 已固定调用现有 Search Pool，且 webSearchEvidence 返回 provider CONNECTORS_SEARCH_POOL；但 /openmanus_tools.yaml 的 OpenAPI schema 仍错误声明 enum [SearXNG]。这是实际 API 契约不一致，不是仅分支名陈旧。
- 已在 PR #132 隔离分支提交最小修复：worker.js 将 provider enum 改为 CONNECTORS_SEARCH_POOL；tests/code-mode-providers.test.cjs 新增 schema/runtime 一致性回归测试。提交 abe57e5505a38d457c2a4e341972b9e3b9485d23。
- 此提交尚无 Actions run（按 head_sha 查询返回 0）；旧 run 46203863365 对应旧 SHA c50de002932657de354ee0f25dc33e36ec0c18b3，不得拿来证明新修复通过。PR #132 仍 Draft、base=main、mergeable=false；未合并、未改 main。
- 分支名和测试中的 SEARXNG_URL 负向 fixture 是历史/反向兼容测试标识，不是 runtime provider；后续验收重点是 API schema 现在与 CONNECTORS_SEARCH_POOL 对齐。

## 2026-12-01 Actions 红叉排查与交接更新（01:50 +08:00）

### 本次检查范围（避免把“列表扫描”写成“全部日志已读”）
- GitHub Actions API 当前报告总计 **2,767** 条 workflow runs。
- 已分页读取最新 **5 页 / 500 条 run 元数据**，覆盖时间约 2026-11-29 12:58 UTC 至 2026-11-30 16:39 UTC；这只是最新500条，不是全部2,767条。
- 这500条元数据中状态统计：success 206、failure 132、cancelled 90、skipped 57、action_required 15（同一提交的重复触发/重试均单独计数，不等于132个独立代码缺陷）。
- **尚未逐一读取132条 failure 的完整 job logs**。不得将当前结果表述为“全部红叉已查完”。下一步应按 workflow、head SHA、失败根因去重，再读取每类代表性日志和仍影响当前 head 的日志。
- 连接器当前具备 Actions run/job/log 读取能力和失败 job 重试能力；未发现需要用户额外补 GitHub Actions 权限的证据。当前工具接口没有 workflow_dispatch 操作，因此不能通过本连接器手动 dispatch 任意工作流。

### 已读取日志并确认的具体失败
1. **PR #144 / run 46462734738 / job 142003078739**：test-project 的 Node TAP 为 317 tests、316 pass、1 fail。唯一失败 P2-MEM-006: code-assist routes confirmation, user and AI memory through the resolved project repository，位于 tests/code-memory-isolation.test.cjs:94；断言 assert.ok(start >= 0 && end > start) 在源码中找不到预期区段。待继续核对测试截取逻辑与 Worker 实际路由，不得先改测试绕过。
2. **PR #141 / run 46431226441 / job 141891230491**：Cloudflare Build 诊断请求返回 HTTP 404、Cloudflare code 12040，信息为该临时 script tag 没有对应 Build configuration。此项是诊断工作流对“配置必然存在”的假设不成立；不是 GitHub Actions 权限错误，也不能直接认定应用部署失败。
3. **PR #208 / run 46391704098 / job 141755485944**：真实 Worker E2E 在 /api/code/branch/merge 收到 HTTP 400 / status 409，confirmation_required=true，提示合并到 main 或重试清理需要明确确认。日志先证明 main SHA 未变且临时 refs 已清理；cleanup 尾部结果仍需从完整 job log 核对。PR #208 必须保持 Draft，不得修改。
4. **PR #136 / run 46456873581**：Node tests 与 Build checks 通过，但 Pages Preview 部署阶段因 Cloudflare upload-token API 返回 Authentication error code 10000 失败；不能把整个 workflow 说成全绿。后来用户更新 Cloudflare token 权限后，已对失败任务发起重试；应以重试 attempt 的最新 run/job 状态为准，不能沿用旧失败或旧成功结论。
5. **PR #136 回滚历史修复**：当前 head 19320c7cd4feb28fa0e2e40293c094953c5c2e82 包含 worker.js 与 tests/code-history-isolation.test.cjs 的最小修复。已确认原故障是 workbench_discard 审计行挤掉旧 commit history；提交类与审计类分开保留，各最多20条。此前 run 46456884398 日志显示 509/509 Node tests passed，但 Cloudflare preview/E2E 状态必须独立判定。

### 最新500条 run 元数据中需优先去重核查的失败簇
- code/task-lifecycle-20261130：最新100条中有大量连续 test-project 失败、取消和成功运行。很多是同一分支连续提交的历史运行；先按 SHA 和失败测试名去重，不能把每个取消/旧失败都当当前阻塞，也不能重复跑已通过测试。
- code/auto-debug-item2-20261129：最新列表出现 test-project 失败 run 46462734738、46462715753，以及 deploy-branch-preview 失败 run 46462712172、46462667625；应分别检查 job logs，确认是否是同一 workflow 定义/触发器重复声明修复前后的历史结果。
- integration/task-id-lineage-consolidation-20261130：run 46448959858、46448624689 为失败；另有 preview run 46449745714。需确认失败是否影响当前 head，以及预览是否针对相同 SHA。
- diagnostic/cloudflare-build-readonly-20261130：Build diagnostic runs 46431226441、46431139738；优先确认当前诊断 workflow 是否已针对 code 12040 做“未配置”分支处理。
- integration/workbench-stack-main-20261130：Runtime run 46391704098 已确认存在显式确认缺失的阻塞；保持 PR #208 Draft，不对其进行修改。
- 较早的 #61、#69、#102 失败记录曾在前一轮列表中被标记待查；本次500条摘要尚未取得它们的完整日志根因，仍列为未完成核查。

### PR 功能链祖先关系（此前已实查，继续有效，非本次重新比较）
- #141 → #144：ahead 47 / behind 0。
- #144 → #148：ahead 4 / behind 50，明显分叉；#148 mergeable=false。
- #148 → #150：ahead 15 / behind 0。
- #150 → #153：ahead 7 / behind 8，子分支落后父分支8个提交。
- #153 → #155：ahead 7 / behind 0。
- #155 → #157：ahead 2 / behind 2，分叉。
- #157 → #165：ahead 3 / behind 0。
- #165 → #167：ahead 11 / behind 0。
- #167 → #170：ahead 38 / behind 0。
- #170 → #175：ahead 133 / behind 0；#175 仍冻结，不能解冻。
- #144/#148、#150/#153、#155/#157 三处需先重整祖先；其余 ahead/behind=0 仅表示堆叠关系同步，不代表可直接合并。

### 安全边界与下一步
- 未修改 main、PR #208、冻结 PR #32/#175；未执行生产部署。
- 不批量重跑失败 runs；先读取 job logs、按 SHA/测试名/错误指纹去重，区分代码缺陷、测试脆弱、Cloudflare 配置/凭据、预期确认保护、取消/旧历史运行。
- 先完成 PR #144 P2-MEM-006 根因核对，再查 #61/#69/#102 与最新失败簇；每项记录 run ID、job ID、head SHA、失败测试/日志片段、归因和是否影响当前 head。
- 本次只完成文档状态更新，不代表失败已修复或全部日志已审完。