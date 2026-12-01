# PROJECT HANDOFF — 2026-12-01（权威状态快照）

> 本文件用于跨对话交接。历史讨论只作背景；当前真实状态以本文件记录的 SHA、PR API 状态、Actions run/check 和仓库代码为准。每次继续工作先刷新 main SHA、PR 清单和相关 run，不得沿用过期状态。

## 1. 不可变执行规则
- 14 项严格按 PHASE-2-WORKBENCH-CHARTER.md 顺序推进。代码、专属测试、完整 test-project、必要真实 Preview/设备/Runtime 证据全部满足后，才可标记完成。
- 所有 PR、Draft、关闭 PR 和分支都可作为功能素材；状态不等于代码价值。逐文件比较 base/head 与 main，main 已有的功能去重，缺失且安全的功能提取，不整支盲合并。
- 同一缺口只保留一个权威实现和一套回归测试。已验收项仅在可复现回归或安全漏洞时重开。
- 红叉必须读取 job/step 原始日志，记录失败测试名、文件、预期/实际、根因和修复后 run；skipped/not run 不算通过。
- 不添加新框架、不改无关 UI、不重复安装依赖、不重复造已有测试；优先扩展现有测试文件。
- 主线合并与生产部署按用户当轮最新授权执行。合并后检查 test-project、Pages、Worker build/deploy 与线上健康；没有 HTTP 200 证据不得写线上健康。
- worker.js 和冻结 workflow 并非禁区，但仅当本轮真实缺口需要时才最小修改。
- 每次开始先读取本文件、阶段章程、ACCEPTANCE、硬约束审计；发现冲突时以最新用户明确指令和真实 main 状态为准，并同步修正文档旧约束。

## 2. 当前仓库基线与部署事实
- 本次读取 main ref：c95d41f046953fe2e32031753f332d91e5a1cfeb。
- PR #224 合并 SHA：0fe259424667712b15bad9074d585585d01e96f2。
- PR #224 合并后的 test-project run 46570601916：结论 success；Node test job success、Build checks success；该 push run 中 Pages/Playwright/GitHub lifecycle/Workbench merge E2E 步骤均 skipped（不得记为本次 run 通过）。独立 check-runs：Cloudflare Pages success；Workers Builds success，Build ID 0e08e31d-acbd-4e5d-8bfb-a961637c383e；test success。
- main 后续前进到 c95d41f。该 SHA 的 check-runs：Cloudflare Pages success；Workers Builds failure，Build ID 50f24b82-f580-49a5-b9ce-dfba6543183f。根因尚未诊断；不得猜测，也不得把 PR #224 的成功冒充当前 main 全绿。
- 当前 main SHA c95d41f 的完整 test-project run 尚未从本次查询证实。run 46570601916 对应 SHA 是 0fe2594，不是当前 main。
- PR #224 合并后没有独立 Worker HTTP 200 探活证据；Worker Build success 不等于线上健康。

## 3. 14 项阶段目标进度
| 项 | 目标 | 状态与现有证据 | 尚缺/下一步 |
|---:|---|---|---|
| 01 | 项目全景 | 已实现；P2-CONTEXT-001～003、P2-OVERVIEW-008/009；真实 Worker E2E 46544682773 | 不重复实现；仅查回归/安全漏洞 |
| 02 | 自动调试 | 已实现，失败分支未全闭环；真实 Worker E2E 46544682773 | 核验超时/取消/Preview/push失败与 checkpoint 终态 |
| 03 | 聊天与干活打通 | 已实现；任务 ID、分支、变更关联；真实 Worker E2E 46544682773 | 只修复复现的关联丢失/权限绕过 |
| 04 | 可工作的文件编辑器 | 自动化验收通过；真实 Worker 编辑/保存/回读/验证/丢弃；四配置 Playwright 曾通过 | 仍需真实 iPhone/iPad 实机检查；不重写编辑器 |
| 05 | 个人偏好记忆读取 | 自动化验收通过；P2-PREF-001～009、PR #215 | 不重做；仅回归/安全问题重开 |
| 06 | 编辑器代码补全 | 已合并 PR #224；P2-COMPLETE-001～006；PR head Node 663/663、四设备各13/13、Pages Preview HTTP 200 | 不重做；合并后 push run 的 Playwright 等 skipped，必要时补当前 main SHA 验证 |
| 07 | 手机端顺手操作 | 已合并 PR #219；移除 echo-only 假终端、保留真实日志；PR head Node 663/663、四设备各13/13 | 不重做；仅复现回归时修 |
| 08 | 改动预览与撤销 | 进行中；main 已有 diff、文件级拒绝、后续用户编辑保护、非 force 回滚；#233/#239/#240 候选 | 合并为唯一 checkpoint 实现；检查 fail-closed、失败终态、用户后续编辑保护，完整验证 |
| 09 | 执行前确认与权限边界 | 部分实现；#167/#170 权限素材，main 已有部分鉴权/路径检查 | 逐入口比较 main，补真实越权缺口 |
| 10 | 任务状态与实时日志 | 部分实现；task_id、阶段历史、刷新/取消/重试；#175/#111/#210 素材 | 核验真实状态转换、刷新/重连、重复派发和并发 |
| 11 | 测试结果闭环 | 部分实现；test-project/verify-project、日志诊断、自动修复上限；#144 素材 | 失败摘要定位、相关测试重跑、重试上限和失败恢复 |
| 12 | 项目与个人记忆可编辑 | 部分实现/待完整盘点；项目上下文与个人偏好读取已有 | 审查查看/编辑/清空、敏感值拒绝、跨用户/项目隔离 |
| 13 | 上下文安全补全 | 部分实现；#224 已补上下文补全和撤销 | 核验光标/选区、并发编辑、过期建议拒绝和精准写入 |
| 14 | 手机上的安全编辑体验 | 部分实现/待完整盘点；#219/#150 与现有编辑器/Playwright 有素材 | 核验自动保存/未保存提示、语法高亮、搜索、路径导航、运行中内容保留 |

> 上表不是把历史 run 扩大成当前 main 验收。未完成项目不得提前标记完成。

## 4. 当前 Open PR 真实状态（GitHub API 快照；均 Open + Draft）
| PR | 分支 | head（短 SHA） | base | 归类 |
|---:|---|---|---|---|
| #240 | workbench/task-checkpoint-rollback-20261201-v2 | b9c6c2b4 | main | 第8项主候选；7 commits ahead，worker.js + tests + ACCEPTANCE |
| #239 | workbench/task-checkpoint-rollback-hardening-20261201 | 9326ca31 | main | 第8项 hardening 素材；worker.js 改动比 #240 更大 |
| #233 | workbench/task-checkpoint-rollback-20261201 | 854404f3 | main | 第8项较早候选；与 #240 高度重复 |
| #221 | docs/phase2-handoff-20261201 | a42f9073 | main | 旧文档分支，ahead 8/behind 15 且 diverged，不直接合并 |
| #210 | integration/task-id-lineage-consolidation-20261130 | af065a30 | code/unified-task-id-lifecycle-phase2-20261129 | 第10项素材，非 main base |
| #175 | code/task-lifecycle-20261130 | a2996734 | code/permission-boundaries-20261129 | 第10项素材 |
| #170 | code/permission-boundaries-20261129 | 2f915d84 | code/workbench-permission-guards-20261129 | 第9项权限素材 |
| #167 | code/workbench-permission-guards-20261129 | 08934f6c | code/workbench-undo-safety-20261129 | 第9项权限素材 |
| #165 | code/workbench-undo-safety-20261129 | ce691e50 | code/mobile-workbench-quick-actions-20261129 | 第8项早期素材；部分回滚测试已在 main |
| #157 | code/mobile-workbench-quick-actions-20261129 | ff6f4446 | code/editor-ai-completion-20261129 | 第7项素材，查独有差异 |
| #155 | code/editor-ai-completion-20261129 | 2783d9b1 | code/workbench-user-preferences-20261129 | 第6/13项素材，防重复 |
| #150 | code/mobile-workbench-edit-run-20261129 | f78c0273 | code/chat-work-integration-20261129 | 第4/14项素材 |
| #148 | code/chat-work-integration-20261129 | 9a04b6c0 | code/auto-debug-item2-20261129 | 第3项素材，查遗漏 |
| #144 | code/auto-debug-item2-20261129 | f8794b3f | code/project-overview-20261129 | 第2/11项自动修复素材 |
| #141 | code/project-overview-20261129 | 32887ca9 | code/run-index-repo-isolation-20261129 | 第1/12项素材 |
| #136 | code/workbench-541-expansion-20261129 | 19320c7c | code/workbench-behavior-tests-20261129 | 测试素材，不以数量代替缺口 |
| #133 | code/workbench-behavior-tests-20261129 | 64e5c778 | code/run-index-repo-isolation-20261129 | 行为测试素材 |
| #132 | feat/searxng-web-search-evidence-20261129 | abe57e550 | main | 搜索素材；用户已淘汰 SearXNG，不移植供应商专属功能 |
| #111 | code/unified-task-id-lifecycle-phase2-20261129 | dd621f4f | code/run-index-repo-isolation-20261129 | 第10项 task_id 素材 |
| #106 | code/phase2-acceptance-matrix-20261129 | a9c81519 | code/run-index-repo-isolation-20261129 | 验收文档素材 |
| #102 | code/run-index-repo-isolation-20261129 | 74422984 | code/dynamic-project-registry-preview-phase2-20261128 | 第10项任务历史隔离素材 |
| #69 | code/dynamic-project-registry-preview-phase2-20261128 | b7944cb8 | code/workbench-acceptance-phase1-20261128 | 多项目注册素材 |
| #61 | code/workbench-acceptance-phase1-20261128 | 215d2fbd | main | E2E/验收素材 |

## 5. 已合并、关闭和重复分支
- 已合并：#219（第7项）、#224（第6项）、#215（第1–5项整合）、#208/#32（Workbench 基础）、#105/#82/#58/#59/#77（队列、隔离 Worker Preview、Cron Agent、登录令牌显示、受控 workflow dispatch）。
- #230：Closed + unmerged；其 head SHA 当前等于 main SHA c95d41f，故其代码基线已进入 main，但 PR 本身不是 merged。禁止再次搬运 #230 的同一提交。
- #233/#239/#240：均 Open + Draft，都是第8项候选，不得三支分别合并。#239 worker.js +182/-21；#240 worker.js +89/-13；先逐函数比较，再选一个唯一候选。
- #221：旧文档分支已落后 main，本文档作为新交接快照替代；不可直接合并其过期文档。
- #244/#243/#242/#241/#238/#237/#236/#235/#234/#232/#231/#229/#228/#227/#226/#225/#223/#222/#220 及 #218/#217/#212/#211/#209/#207/#206/#205/#204/#202/#201/#200/#199/#198/#197/#196/#195/#194/#193/#192/#191/#190/#189/#188/#187/#186/#185/#184/#183/#182/#181/#180/#179/#178/#177/#176/#174/#173/#172/#171/#169/#168/#166：Closed + unmerged E2E cleanup PR，不是产品功能分支，不应合并。
- 其他已关闭未合并 PR（如 #213/#214/#203/#153/#114/#67/#60/#65）需按 main 文件差异判断，不得将 closed 误记 merged；#203/#153 等已有实现重复的素材不再搬运。

## 6. 测试与失败记录
- PR #224 head caa239cb：run 46568023791，663/663 Node、0 fail、0 skipped；四设备 Playwright 各13/13；GitHub lifecycle、Workbench merge/CAS E2E；独立 Pages Preview run 46568068415 HTTP 200。
- PR #219 head 7b4f85fb：run 46563150000，663/663 Node；四设备 Playwright 各13/13；GitHub lifecycle 与 Workbench merge E2E 通过。
- PR #240 旧 head 82677f7b：run 46620759074，669/669 Node，Build、四设备 Playwright、GitHub lifecycle、Workbench merge/CAS E2E 通过；独立 Pages Preview run 46620823980 HTTP 200。当前 head 已更新为 b9c6c2b4，旧 SHA 成功不代表当前 head 验收。
- PR #233 旧 head 0421b36：run 46575624341，668/668 Node，四设备 Playwright、GitHub lifecycle、Workbench merge E2E 通过；Pages Preview run 46575679479 HTTP 200。不能替代 #239/#240 当前 head。
- 已修失败：#233 run 46567965542 正则语法错误；#240 run 46617644196 KV fixture 空 env、46619083851 测试沙箱漏 helper、46620596784 Workbench fixture 漏 checkpoint helper。分别在后续 run 修复。
- 当前 main SHA c95d41f 的 Workers Builds failure：Build ID 50f24b82-f580-49a5-b9ce-dfba6543183f，根因未诊断。必须先读日志，不能猜测。
- PR #239 head 9326ca31 的 test-project run 46615839621 failure：671 tests，669 pass、2 fail、0 skipped。失败名已从原始日志定位：`ACCEPTANCE WORKBENCH-SAVE-CAS-01: editor saves share the repository lock and reject stale file SHA`（tests/workbench-acceptance.test.cjs:354，实际 false、预期 true）；`WB-REVIEW-03: successful file save records actor, path and old/new SHA`（tests/workbench-behavior.test.cjs:232，实际 false、预期 true）。失败均发生在 Execute tests，Build/Preview/Playwright 被 skipped；不得合并 #239 当前版本。
- PR #240 当前 head b9c6c2b4 的 test-project run 46622047300 success：669/669 Node tests、0 fail、0 skipped；Build、Pages Preview、四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 全部 success。独立 Pages Preview run 46622072354 success，curl/Playwright HTTP 200。该证据与当前 head SHA 一致。

## 7. 下一步执行顺序
1. 只读调查 main Workers Build ID 50f24b82-f580-49a5-b9ce-dfba6543183f，确认 source ref、trigger、状态、失败 step；只 GET，不改 Cloudflare 资源。
2. 比较 #239 与 #240 的完整 worker.js/测试差异，确定是否存在包含关系；提取唯一实现分支，去重 #233，不合并三份。
3. 验证 checkpoint 创建、手动首次写入、后续写入不覆盖、自动修复失败、超时、取消、push/verify/preview failure、用户后续编辑、清理失败；只补缺失用例。
4. 唯一候选跑完整 test-project：Node、Build、四设备 Playwright、GitHub lifecycle、Workbench merge/CAS、独立 Pages Preview HTTP 200。
5. 单独验证 Cloudflare Worker Preview 真实候选分支；不得把 E2E 临时 trigger 被清理的 cancelled check 当作候选 Preview 通过，不得把生产 KV 用作 Preview KV。
6. 完整验收后更新 ACCEPTANCE、阶段章程和本 handoff，记录精确 SHA/run/失败修复；再按用户授权合并并核验部署/HTTP 200。
7. 第8项关闭后推进第9项，沿用同一验收门槛。

## 8. 不可重复执行事项
- 不重新实现项目全景（01）、自动调试器（02）、聊天任务入口（03）、文件编辑器（04）、偏好读取（05）、AI 补全（06）、手机运行日志（07）。
- 不重复实现 task_id/task lifecycle 主链；#175/#111/#210 只作为缺口素材。
- 不重新搬运 #230（head 已等于 main）；不重复合并 #233/#239/#240 同类 checkpoint 代码。
- 不新增第二个 rollback engine、第二个 task record schema、第二套自动修复轮询器。
- 不重新添加 echo-only terminal；保留真实 Pages/Worker/任务日志。
- 不重复安装 Playwright/浏览器；复用项目缓存和现有工作流。
- 不把 closed PR 标成 merged；不把 E2E cleanup PR 合入产品代码。
- 不把旧 SHA 测试成功当作当前 SHA 成功；不把 skipped 当通过；不把 Build success 当 HTTP 200。
- 用户已明确所有分支都参与素材审查，历史 charter 中冻结 #32/#60 的旧约束已过期；#32 已 merged，#60 closed unmerged，但不重复搬运其已有功能。

## 9. 快照元数据
- GitHub API 快照时间：2026-12-01；main SHA c95d41f046953fe2e32031753f332d91e5a1cfeb。
- 本次 API 返回的最近 100 个 PR 中有 24 个 Open（全部 Draft）；后续开始工作必须重新分页查询全部 PR，不得把本快照当永久实时数据。
- 原对话负责历史；本文件负责当前进度。每次推进后更新，不要只口头汇报。

## 2026-12-01 11:27 UTC 执行增量（PR #239 第 8 项）

- #239 最新 head：`f3f2d4ede9149237abbb8f06bc90e99b78584162`，Open + Draft，base main；未合并。
- 最新 test-project run `46635623413`：674/674 Node tests，0 fail/0 skipped；Build checks、四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 均通过。
- 同 SHA Pages branch preview run `46635671018` success（curl HTTP 200 + Playwright）；Cloudflare isolated Worker runtime run `46635655264` success（110/110 live checks，真实 HTTP routes、DO lock contention/renew/release、KV persistence、isolated GitHub merge，测试资源清理完成，main SHA unchanged）。
- 已实现的新增 hardening：自动修复达到上限后的明确 rollback terminal state；清理失败保留 pending 并记 `rollback_failed`；终态持久化失败不谎报回滚完成；活动分支必须有与 branch/base SHA 对齐的任务检查点，否则所有后续工作台访问失败关闭。
- #239 当前仍不是第 8 项最终可合并候选：Cloudflare Workers Builds 外部 check failure，Build ID `2f09d76a-00e0-48c9-bdc0-8b65a60da140`，需只读查日志/来源/触发器。Cloudflare Pages check 在最近读取时仍 in_progress。未把这两项写成成功。
- main 仍为 `c95d41f046953fe2e32031753f332d91e5a1cfeb`；本轮未合并、未生产部署。
- 下一步：只读诊断该 Cloudflare Workers Build；同时补全第 8 项失败触发器矩阵（验证失败/超时/取消/预览失败/push 失败）与用户后续编辑保护的自动化证据。然后比较 #239/#240，去重后只保留一个最终候选。


## 2026-12-01 12:12 UTC 续接更新：PR #239 失败根因已核实

### PR #239 当前状态

- 当前 head：`1bf4fb9d3de069a74e1e5ebb284a6548135c6178`，Open + Draft，未合并。
- main SHA：`c95d41f046953fe2e32031753f332d91e5a1cfeb`，本轮未变。
- 当前 Worker blob：`8a5fdb50d86fa092464c6903b6f2e573597b5071`，与真实 Worker E2E 成功验证的 `0e020373cc69a92a27f089a8c2e567d7011f0a7a` 相同；之后只修复测试断言和更新文档。

### 最近失败不是同一个根因

- `46639446482`：自动回滚函数替换留下重复旧代码，测试抽取出现 `Illegal return statement`；`82b52aac` 已清理重复块并在共享 Workbench 锁内串行化 HEAD 检查和分支清理。
- `46637200026`、`46637356853`：自动回滚结果文案与静态断言不一致；已修正。
- `46640856264`：验收文档误用了“截图”一词，触发文档约束测试；后续已改写。
- `46640953090`：Cloudflare edge HTML 404 使独立 Worker E2E 失败；增加有界 edge retry/readiness 后，最新 Worker E2E 通过。
- `46641307263`：新增静态断言存在非法正则转义；`c2fefc74` 第一次修正仍过度转义，导致 `46642171948` 仍 1 项失败；`1bf4fb9d` 最终按真实源字符串修正。
- 不得把以上中间失败 run 记作成功，也不要继续对同一行做未经本地验证的逐次提交。

### 最新验证

- [test-project run 46642496373](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46642496373)：**682/682 Node tests**，0 fail/0 skipped；Build success；四设备 Playwright 全部通过；GitHub lifecycle E2E 和 Workbench merge/CAS E2E success。
- [Pages branch preview run 46642534367](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46642534367)：curl HTTP 200 + Playwright HTTP 200。
- [Cloudflare Worker runtime E2E run 46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762)：**110/110 live checks**；真实 Worker routes、DO lock contention/renew/release、KV persistence、isolated GitHub merge 通过；main SHA 未变，临时资源清理完成。其 Worker blob 与当前 PR head 相同。
- Cloudflare Pages external check success。

### Cloudflare Workers Builds check 只读诊断

- 当前 head 外部 check Build ID：`c083d411-d1ad-4da0-b66f-a092a4820d39`。
- 只读诊断 run [46643622942](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46643622942)，artifact `cloudflare-build-c083d411-readonly-diagnostic`。
- Build 来源是临时 E2E 分支 `e2e-workbench-merge-46642496373-1-base`，不是 PR 分支自身的 Worker preview build；其临时 trigger 在 E2E cleanup 时删除。
- Cloudflare 日志：`npm run build` 成功，`npx wrangler preview` 因缺少 `previews.kv_namespaces` 失败；Cloudflare 最终状态 `stopped/cancelled`。输出中的 KV ID `b7af651ce05a42049c6da51921ccbcd7` 未确认是隔离 namespace，禁止直接复用，避免生产 KV 暴露给 Preview。
- Worker Preview 列表已登记 PR 分支且 auto_build=true；本次失败是临时 E2E 分支的 Preview KV 配置缺失。未修改生产配置或生产资源。
- 该外部 check 仍标记 failure；不许将其说成通过。若后续要修，先建立/确认独立 Preview KV namespace，或排除临时 E2E 分支自动构建。

### 下一步边界

1. PR #239 保持 Draft，不合并、不生产部署；当前仓库 CI / Pages / Worker runtime 证据已齐。
2. 先处理 Cloudflare Preview 的隔离 KV 配置策略；不能使用生产 KV ID。
3. 随后回到 14 项路线继续做 PR/分支去重、缺口验证；不得重复第 8 项已验证的 Worker 代码修复。
4. 新提交前先读失败日志、确认根因、审阅整组 diff，并在本地/针对性测试验证后一次性提交；不要逐次修正单个断言触发重复 CI。


## 2026-12-01 12:22 UTC：PR #239 Cloudflare Worker Preview 根因最终确认

- 最新 PR #239 head（截至本节记录前）：`fc41a0075e933af400f77edc8e8e141f7be3319a`；PR Open + Draft，未合并；main 仍为 `c95d41f046953fe2e32031753f332d91e5a1cfeb`。
- 当前 head test-project run [46644091190](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46644091190)：**682/682 Node tests**，0 fail/0 skipped；Build、四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 全成功。
- 同一 head Pages branch preview run [46644162310](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46644162310)：curl HTTP 200 + Playwright HTTP 200。
- 当前 Worker blob 与独立 runtime E2E 成功 head 相同；真实 Worker run [46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762)：110/110 live checks，main 未变，临时资源清理完成。
- 最新 Cloudflare Workers Builds check Build ID：`446ab2a4-634f-4e29-a579-6aece100efa9`；只读诊断 run [46645364036](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645364036)，artifact `cloudflare-build-446ab2a4-readonly-diagnostic`。
- 这次 Build metadata 的 source branch 是 PR 分支 `workbench/task-checkpoint-rollback-hardening-20261201`，trigger 未删除。日志明确 `npm run build` 成功，`npx wrangler preview` 因缺少 `previews.kv_namespaces` block 失败。
- PR 分支与 main 的 `wrangler.toml` blob SHA 相同，均没有 Preview KV block；现有 `[[kv_namespaces]]` ID `b7af651ce05a42049c6da51921ccbcd7` 是生产配置引用，禁止直接复用到 Preview。
- 前一个 Build `c083d411` 来自临时 E2E 分支，也遇到同一缺少 Preview KV 配置问题；但不能把它与当前 PR 分支 Build 混为一谈。当前 PR Build `446ab2a4` 已明确证明 PR 分支自身的 Cloudflare Preview 配置缺口。
- 当前没有修改 Cloudflare 资源、生产 Worker、生产 KV 或 `wrangler.toml`。安全修复需要先建立独立 Preview KV namespace 并将其绑定到 `previews.kv_namespaces`，或明确排除该 PR 分支 Worker Preview 自动构建；需要用户授权 Cloudflare 资源/配置写操作后才能实施。
- 结论：PR #239 的仓库测试、Pages Preview、真实 Worker runtime 已通过；**Cloudflare Workers Builds 外部 check 仍 failure，PR 继续 Draft，不合并、不生产部署。**


## 2026-12-01 12:31 UTC 最新交接增量（本节覆盖旧快照中的 PR/第8项状态）

### 当前仓库与 PR 队列
- 当前 main SHA：c95d41f046953fe2e32031753f332d91e5a1cfeb。
- GitHub 搜索 repo:tianxin1300/openmanus-gateway is:open 返回 20 个 Open PR；逐一 fetch 核对后，20 个全部为 Open + Draft + merged=false。精确清单：#245、#240、#239、#233、#221、#210、#175、#170、#167、#165、#157、#155、#150、#148、#144、#141、#136、#133、#132、#111。
- base=main 的开放 PR：#245（交接文档）、#240（第8项 checkpoint）、#239（第8项 hardening）、#233（第8项早期实现）、#221（旧交接文档）、#132（SearXNG 搜索素材）。其余 PR 为堆叠分支，base 并非 main，不可直接合并。
- 第8项重复素材关系：#233 是较早 checkpoint 实现；#240 是第一批 checkpoint；#239 在其上补强 fail-closed、锁内 HEAD/cleanup 与失败终态。当前只保留 #239 为 hardening 候选；#233/#240 不作为并行合并目标，最终须对照完整 diff 后关闭重复项或提取唯一缺口。
- #245 是新的权威交接文档 PR，Open + Draft；#221 是旧交接文档 PR，不与 #245 同时合并。
- 其余 PR 仍按第3～14项素材队列逐文件对照 main；PR 状态不等于代码是否有价值。#132 的 SearXNG 专属实现已被用户淘汰，不移植该供应商专属功能。
- 已合并事实沿用本文件前文：#215、#219、#224、#208、#32 等；closed/unmerged 不得记为 merged。E2E cleanup PR #234～#238 属一次性测试清理项，不合并产品代码。

### 14 项阶段目标当前状态
- 01 项目全景：已实现并有真实 E2E 证据；不重做。
- 02 自动调试：主链已实现；失败终态/超时取消的边界随第8项补强；不另造调试器。
- 03 聊天与干活打通：已实现并有真实聊天到项目 Agent 的 E2E；不重做。
- 04 文件编辑器：自动化浏览器/真实 Worker 保存验证链有证据；实体设备验收仍未完成。
- 05 个人偏好读取：已实现，P2-PREF 专属测试通过；不重做。
- 06 AI 补全：PR #224 已合并，P2-COMPLETE-001～006 已验收；不重做。
- 07 手机端顺手操作：PR #219 已合并；真实 Pages/Worker/任务日志替代 echo 假终端；不重做。
- 08 改动预览与撤销：进行中；#239 当前 head 通过仓库完整 CI 和 Pages Preview，真实 Worker E2E 110/110 对应相同 worker.js blob 已通过；Cloudflare Worker Preview 外部 check 因缺独立 Preview KV 配置失败，故暂不标记完成/合并。
- 09 执行前确认与权限边界：部分实现；#167/#170 素材待按 main 逐入口查缺。
- 10 任务状态与实时日志：部分实现；task_id/阶段记录已有，#175/#111/#210 素材待核对取消/恢复/重连/并发。
- 11 测试结果闭环：部分实现；测试、日志诊断和有限自动修复已有，待检查真实失败定位/重试恢复缺口。
- 12 项目与个人记忆可编辑：部分实现；偏好读取和项目上下文已有，查看/编辑/清空/隔离仍待完整核对。
- 13 上下文安全补全：部分实现；#224 已提供补全/撤销，待核对并发编辑、过期建议和精确插入。
- 14 手机上的安全编辑体验：部分实现；#150/#157/#165 等素材待查自动保存、未保存提示、搜索/导航、运行中内容保留的真实缺口。
- 不得将“有分支/有测试文件”当成阶段完成；以 ACCEPTANCE 的专属行为证据与当前 SHA 完整验收为准。

### PR #239 最新证据与失败记录
- 当前 head：83ae3aee82dae831d154304f3d0d8fbc5cf4aa3b，Open + Draft，未合并；main 仍为 c95d41f046953fe2e32031753f332d91e5a1cfeb。
- 最新完整 test-project run [46645624507](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645624507)：682/682 Node pass、0 fail、0 skipped；Build、Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9、GitHub lifecycle E2E、Workbench merge/CAS E2E 全成功。
- 同一 SHA Pages branch preview run [46645653736](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645653736)：部署成功、curl HTTP 200、Playwright HTTP 200。
- 当前 PR Worker blob 8a5fdb50d86fa092464c6903b6f2e573597b5071 与真实 Worker runtime E2E run [46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762) 使用的 Worker blob 完全一致；110/110 live checks 通过，临时 Worker/DO/KV 清理成功，main 未变。说明当前 Worker 代码已通过真实 runtime；不是对当前 docs/test-only head 重新部署。
- 最近失败 run [46643933958](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46643933958)：第132项验收测试因 ACCEPTANCE 文档命中禁止词正则失败；修复后最新 head 682/682 通过。
- 前序失败记录保留：46641307263 的正则语法错误、46642171948 的正则转义层级错误、46640953090 的 Cloudflare edge 页面传播 404；均不能算成功，后续修复有新的成功 run 证明。
- Cloudflare Worker Preview 外部 check Build ID 446ab2a4-634f-4e29-a579-6aece100efa9 仍失败；诊断 run [46645364036](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645364036) 确认 Build/Node 成功、wrangler preview 因缺少 previews.kv_namespaces 失败。生产 KV 不得复用；未改 Cloudflare 资源或生产配置。
- PR #239 不合并、不部署生产；需先确认 Cloudflare Worker Preview 的隔离 KV 策略/是否该外部 check 为非阻断，并对照 #240/#233 做最终去重。

### 下一步执行任务
1. 只读确认 Cloudflare Workers Builds 当前 PR preview 是否为仓库合并门槛；若要修复，先确认/创建独立 Preview KV，不接触生产 KV。
2. 完成 #239/#240/#233 逐文件差异比较，只保留一份 checkpoint/rollback 实现；对照回滚安全、锁竞争、用户后续编辑、超时/取消/验证失败/预览失败/push 失败。
3. 审核 #239 真实 Worker E2E 覆盖是否与当前 Worker blob 一致（已确认 blob 一致），不要为重复覆盖再新增 110 个测试或重跑无变化代码。
4. 第8项结论明确后关闭/标记重复素材，再按路线进入第9项权限边界。
5. 每次只在确认根因和最小差异后提交；复用 Playwright cache，不新增无关测试文件、不重复执行整套工作流。

### 不可重复执行事项（增补）
- 不重复实现 #239 已覆盖的不可变 task checkpoint、文件原始 blob first-write-wins、fail-closed branch gate、rollback terminal states、共享 DO 锁内 HEAD 校验/清理。
- 不重复对相同 Worker blob 运行 110 项真实 runtime E2E；除非 Worker blob 变化或可复现运行时回归。
- 不重复为第132项文档禁词失败做逐字试错；当前最新 head 已完整通过。
- 不把 Cloudflare Workers Builds Preview 配置失败误称为 npm/build 编译失败；不把生产 KV 写入 Preview。
- 不重复搬运 #233/#240 已由 #239 覆盖的功能；只提取经 diff 证明的独有缺口。


## 最新权威快照（本轮重新读取 GitHub API；覆盖前文旧 PR 数量、SHA 与运行状态）

### 仓库与 PR 总盘点
- main 当前 SHA：`c95d41f046953fe2e32031753f332d91e5a1cfeb`。本轮没有合并 PR，也没有生产部署。
- GitHub REST API 分页读取全部 251 个 PR（page 1–3，去重后）：**24 Open、50 Merged、177 Closed + unmerged**。Closed 不等于 Merged。
- 50 个已合并 PR 编号：`#1–#32、#53、#58、#59、#62、#63、#72、#76、#77、#78、#79、#80、#81、#82、#105、#208、#215、#219、#224`。
- 177 个关闭未合并 PR：其中 164 个是一次性 E2E cleanup PR（编号：`#33–#52、#54–#56、#64、#66、#68、#70–#71、#74–#75、#83–#85、#87–#101、#103–#104、#107–#110、#112–#113、#115–#125、#127–#130、#134–#135、#137–#140、#142–#143、#145–#147、#149、#151–#152、#154、#156、#158–#164、#166、#168–#169、#171–#174、#176–#202、#204–#207、#209、#211–#212、#216–#218、#220、#222–#223、#225–#229、#231–#232、#234–#238、#241–#244、#246–#252`）；另 13 个关闭未合并功能/文档 PR：`#57、#60、#65、#67、#73、#86、#114、#126、#153、#203、#213、#214、#230`。
- 不得重新合并任何 closed/unmerged PR；只从中提取经 main 对比证明仍缺失的独有实现。E2E cleanup PR 不是产品功能分支。

### 全部 24 个 Open PR（当前真实 head/base）
| PR | head branch | head SHA | base | 处理分类 |
|---:|---|---|---|---|
| #245 | docs/authoritative-phase2-handoff-20261201 | c8eaf1d8522983e7595d1d15a422e913e22788b0 | main | 当前交接文档；保留为唯一权威交接 PR |
| #240 | workbench/task-checkpoint-rollback-20261201-v2 | b9c6c2b4b774bc15042a0db896e71f6d1b4fa87d | main | 第8项重复实现素材；不与 #239 并行合并 |
| #239 | workbench/task-checkpoint-rollback-hardening-20261201 | 9390fbcbfcf30b4d282a1b5e8e455140f3ceac67 | main | 第8项当前主候选；等待最新 run 完整结束及最后安全审查 |
| #233 | workbench/task-checkpoint-rollback-20261201 | 854404f3fb66f80effbe89242f1e7a1ef1c56687 | main | 第8项早期重复素材；只提取独有差异 |
| #221 | docs/phase2-handoff-20261201 | a42f907368e3338c9da1ef0e1334f8d668e90783 | main | 旧交接文档；由 #245 取代，不合并 |
| #210 | integration/task-id-lineage-consolidation-20261130 | af065a30e5f6d6d39e172cf1a80177f526d121cc | code/unified-task-id-lifecycle-phase2-20261129 | 第10项堆叠素材 |
| #175 | code/task-lifecycle-20261130 | a2996734d732ea1fb00b74645274ae0741444d7f | code/permission-boundaries-20261129 | 第10项素材 |
| #170 | code/permission-boundaries-20261129 | 2f915d8484c0ee8bdf9d818b8eca6ec599489356 | code/workbench-permission-guards-20261129 | 第9项素材 |
| #167 | code/workbench-permission-guards-20261129 | 08934f6c63408a1afdd4792c92d1d43757ced140 | code/workbench-undo-safety-20261129 | 第9项素材 |
| #165 | code/workbench-undo-safety-20261129 | ce691e50d727d64687df01a268c79d3462169d7f | code/mobile-workbench-quick-actions-20261129 | 第8项早期素材；与 main 比较已知部分内容已合入 |
| #157 | code/mobile-workbench-quick-actions-20261129 | ff6f4446f9159eaa0a762b7f3df1e0fd9efa4e7f | code/editor-ai-completion-20261129 | 第7项素材 |
| #155 | code/editor-ai-completion-20261129 | 2783d9b14383cc431a7f54fa8e2e1ad3ff6edef2 | code/workbench-user-preferences-20261129 | 第6/13项素材；与已合并 #224 去重 |
| #150 | code/mobile-workbench-edit-run-20261129 | f78c02736c9dfbb81514212068121d81d44c4967 | code/chat-work-integration-20261129 | 第4/14项素材 |
| #148 | code/chat-work-integration-20261129 | 9a04b6c0c62d0dc4b39974f1c6bdfa75ad0e331f | code/auto-debug-item2-20261129 | 第3项素材 |
| #144 | code/auto-debug-item2-20261129 | f8794b3fd65d77a1604722d880f8b6ac52150d5d | code/project-overview-20261129 | 第2/11项素材 |
| #141 | code/project-overview-20261129 | 32887ca90a5a29cab69a617ec04ed59860ac4dd2 | code/run-index-repo-isolation-20261129 | 第1/12项素材 |
| #136 | code/workbench-541-expansion-20261129 | 19320c7cd4feb28fa0e2e40293c094953c5c2e82 | code/workbench-behavior-tests-20261129 | 测试素材；不以测试数量作为功能缺口 |
| #133 | code/workbench-behavior-tests-20261129 | 64e5c7787d7b949ce4b47e4b6a0364ced5685b2a | code/run-index-repo-isolation-20261129 | 行为测试素材 |
| #132 | feat/searxng-web-search-evidence-20261129 | abe57e5505a38d457c2a4e341972b9e3b9485d23 | main | 用户已淘汰 SearXNG；不移植供应商专属功能 |
| #111 | code/unified-task-id-lifecycle-phase2-20261129 | dd621f4f14615ba99fc90c9924d01d431270f53a | code/run-index-repo-isolation-20261129 | 第10项 task_id 素材 |
| #106 | code/phase2-acceptance-matrix-20261129 | a9c815195403d91c503170b0e34e9d55a47da96f | code/run-index-repo-isolation-20261129 | 验收矩阵素材 |
| #102 | code/run-index-repo-isolation-20261129 | 74422984bff9d96d42fb08c63700c3600f53cba5 | code/dynamic-project-registry-preview-phase2-20261128 | 第10项任务历史隔离素材 |
| #69 | code/dynamic-project-registry-preview-phase2-20261128 | b7944cb87988e522400cb64606c49cff52564684 | code/workbench-acceptance-phase1-20261128 | 多项目注册素材 |
| #61 | code/workbench-acceptance-phase1-20261128 | 215d2fbd6e5813a4801c224631cd69f83dd6a6a7 | main | Phase 1 验收素材 |

### 14 项路线进度（当前唯一状态口径）
| 项 | 状态 | 不重复执行边界 / 下一步 |
|---:|---|---|
| 01 项目全景 | 已实现 | 已有项目概览与真实 E2E；只因回归/安全漏洞重开 |
| 02 自动调试 | 主链已实现，失败终态边界仍在第8项收口 | 不另造调试器；补齐超时/取消/验证失败与检查点终态连接 |
| 03 聊天与干活打通 | 已实现 | 任务 ID、分支、变更关联已有；不重做 |
| 04 可工作的文件编辑器 | 自动化验收通过；真实设备手工验收未完成 | 不重写编辑器；保留 iPhone/iPad 实机检查 |
| 05 个人偏好记忆读取 | 已实现 | P2-PREF-001～009 已有；不重做 |
| 06 编辑器代码补全 | 已合并 #224 | 不重做；仅回归/安全问题重开 |
| 07 手机端顺手操作 | 已合并 #219 | 不重做；仅回归/安全问题重开 |
| 08 改动预览与撤销 | 进行中，唯一主候选 #239 | 修复确认的 KV 读取错误 fail-open；完整 CI 后核对 Worker Preview 外部 check，再决定合并 |
| 09 执行前确认与权限边界 | 部分实现 | 从 #167/#170 提取相对 main 仍缺失的真实越权防护 |
| 10 任务状态与实时日志 | 部分实现 | 从 #111/#175/#210 提取任务恢复、刷新/重连、重复派发和并发缺口 |
| 11 测试结果闭环 | 部分实现 | 从 #144 等素材核对错误摘要、相关测试重跑、重试上限和失败恢复 |
| 12 项目与个人记忆可编辑 | 部分实现 | 核对查看/编辑/清空、敏感值拒绝及跨用户/项目隔离 |
| 13 上下文安全补全 | 部分实现 | #224 已提供补全/撤销；只核对光标/选区、并发编辑、过期建议拒绝 |
| 14 手机上的安全编辑体验 | 部分实现 | 核对自动保存/未保存提示、语法高亮、搜索、路径导航、运行中内容保留 |

### 第8项当前验证与失败账本（精确到当前 head）
- PR #239 当前 head：`9390fbcbfcf30b4d282a1b5e8e455140f3ceac67`；PR Open + Draft，base main；Worker blob SHA `8a5fdb50d86fa092464c6903b6f2e573597b5071`。最新 head 相比前一个 head `8e64d347` 的提交只修订 ACCEPTANCE 文案；Worker blob 未变化。
- 前一 run [46647415441](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46647415441) 失败：682 项中 681 pass、1 fail。失败测试为 `ACCEPTANCE.md: ten code acceptance items each map to an executable npm test and exclude manual iPad sign-off`，位置 `tests/code-mode-providers.test.cjs:1757`。正则 `/IPAD-0[1-4]|录屏|截图|线上验收记录/` 命中了 ACCEPTANCE.md 中的手工验收说明；这是验收文档词汇与静态测试约束冲突，不是 Worker 逻辑失败。
- 当前 head run [46647508242](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46647508242)：已确认 Execute tests 通过（682/682）且 Build checks 通过；截至本次快照，四设备 Playwright、GitHub lifecycle E2E、Workbench merge/CAS E2E 尚在执行，不能提前记为完整通过。关联 Pages branch preview run [46647536920](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46647536920) 尚在执行。
- 最近更早失败记录：run `46641307263` 是新增断言正则语法错误；run `46642171948` 是同一断言转义层级错误；run `46640953090` 是 Cloudflare Worker 部署后边缘路由短暂返回 404。后者通过只针对 Cloudflare edge Page/Script not found 的有界 readiness 重试修复；真实 Worker E2E run [46641378762](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46641378762) 110/110 live checks 成功。失败记录保留，不把中间失败 run 计为通过。
- 当前 PR Worker Preview 外部 check Build ID `446ab2a4-634f-4e29-a579-6aece100efa9` 仍失败；诊断 run [46645364036](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46645364036) 证明 npm build 成功，Wrangler Preview 因缺少 `previews.kv_namespaces` 配置失败。生产 KV ID 不得复制到 Preview；没有修改 Cloudflare 资源/生产配置。
- 已确认的下一处代码缺口（尚未提交）：`codeTaskRecord` 当前把 `env.KV.get(key, "json")` 的异常 `.catch(() => null)` 当成“记录不存在”。当 KV 读取暂时失败时，函数可能把旧任务当新任务并接受新的 checkpoint，从而破坏 write-once 基线保证。计划仅修改此读取错误分支为 fail-closed（返回 null、不写 KV），并在现有 `tests/task-checkpoint-rollback.test.cjs` 增加一个回归用例；先等当前 head 完整 CI 结束，再一次性提交两文件，不重复触发多轮夹具试错。

### 下一步执行任务
1. 等待 PR #239 当前 run `46647508242` 与 Pages Preview `46647536920` 完整结束；如果出现红叉，读取对应 job 日志，确认失败名、文件、预期/实际、根因后再修改。
2. 一次性修复 `codeTaskRecord` KV 读取异常被吞掉的 fail-open 缺口；在既有 checkpoint 测试文件添加回归，不再创建新的测试文件。
3. 在同一最终 Worker blob 上复用已有真实 Worker E2E `46641378762` 证据；仅当 Worker blob 变化后才重跑 110 项真实 E2E。
4. 比较 #239/#240/#233 的 Worker 与测试独有差异；当前 #239 包含 branch fail-closed、手动保存前原始 blob 持久化、task checkpoint write-once、自动回滚锁内 HEAD 检查和显式终态。#240/#233 不得并行合并。
5. 核对 Cloudflare Worker Preview 外部 check 的门槛及独立 KV 绑定策略；没有独立 Preview KV ID/授权时，不改 Cloudflare 资源，不把生产 KV 用作预览。
6. 第8项完整验收并合并后，立刻在 ACCEPTANCE.md 与本文件标记已合并（附 merge SHA、main 后验收 run）；然后继续第9项，不再反复打转第8项。

### 不可重复执行事项
- 不重复实现 #239 已覆盖的 immutable task checkpoint、文件原始 blob first-write-wins、branch fail-closed gate、自动/手动 rollback terminal states、共享 DO 锁内 HEAD 校验和后续用户编辑保护。
- 不重复对相同 Worker blob 运行 110 项真实 Worker E2E；Worker blob 未变化且无复现回归时，复用 run `46641378762`。
- 不重新尝试已定位的 ACCEPTANCE 禁词逐字试错；run `46647415441` 的具体失败原因已确定，当前 head 已改文案并正在验证。
- 不把 Cloudflare Worker Preview 缺少独立 KV 配置说成 npm build 失败；不复制生产 KV ID。
- 不重复合并 #233/#240；只从它们提取经代码差异证实的独有缺口。
- 不把 closed PR 标记为 merged；不重新打开或合并 E2E cleanup PR。


## 2026-12-01 12:50 UTC 执行增量：第8项已合并，后续修复拆分跟进

### 合并事实
- PR #239 已于 2026-12-01 12:41:19 UTC 合并，merge commit：`897139675a5917665a26a623826857ca903985e6`。PR 原 head：`9390fbcbfcf30b4d282a1b5e8e455140f3ceac67`。
- PR #239 合并后 main 的 `test-project` run `46648634538` 成功，main SHA 为上述 merge commit。第8项主实现（不可变任务检查点、文件原始 blob 基线、回滚路径/终态保护）状态改为**已合并**，不再继续把 #233/#240 当成可并行合并候选。
- PR #239 后续同一工作分支上又产生了额外 KV 读取失败关闭修复提交；它不属于 #239 的已合并 head，不能误记为随 #239 合并。

### 新发现的独立安全修复 PR
- PR #255：`fix/task-checkpoint-kv-read-fail-closed-20261201`，head `646f07cee743a06000ce2e07f5c14129f51fa27d`，Open + Draft，base main。仅改 `worker.js` 与现有 `tests/task-checkpoint-rollback.test.cjs`。
- 问题：`codeTaskRecord` 曾把 KV `get` 异常 catch 后当成“任务不存在”，可能在暂时读取失败时将既有任务误判为新任务并尝试重建检查点。修复改为 fail-closed：读取异常返回 null，不写 KV；新增 P2-CHECKPOINT-010 验证旧记录保持不变且写入次数为 0。
- PR #255 run `46649313532` 截至本记录：Execute tests 与 Build checks 均成功；四设备 Playwright 安装阶段仍在运行，尚不能合并。
- PR #255 的 Pages Preview 后续 run 需核对是否由 test-project 自动派发；不重复手工触发相同检查。

### 独立 E2E 环境失败，不归咎于产品代码
- 手动 Cloudflare runtime E2E run `46649244062` 失败，日志明确为 Cloudflare API 对隔离 E2E KV namespace 写入返回 HTTP 404：`namespace not found`。这属于 E2E 隔离 namespace/Secret 配置缺失或不匹配；没有修改生产 KV、DO 或 Cloudflare 资源。
- 同一轮 PR #239 代码的 `test-project` run `46649240162` 成功，独立 Pages branch preview run `46649239030` 成功。不能把 Cloudflare namespace 404 记成 Worker 功能回归，也不能把它记成 runtime E2E 通过。

### PR 全局状态刷新
- 最新分页读取：254 个 PR，24 Open、51 Merged、179 Closed + unmerged。PR #239 从 Open 转为 Merged；新增 #255 为 Open。Closed + unmerged 仍不得重新合并。
- 当前 main：`897139675a5917665a26a623826857ca903985e6`。
- #245 是当前唯一权威交接文档 PR；#221 为旧文档，不合并。#233/#240 是第8项重复候选，主实现已由 #239 合并，除非对 main diff 证明有独有且仍缺失的真实功能，否则不再推进它们。
- 当前执行顺序：先完成 #255 的全量 CI/Preview；通过后立即合并并更新 ACCEPTANCE 与本交接记录；再逐个处理 #245 文档 PR 与第9项素材，不同时堆多个已验收 PR。
