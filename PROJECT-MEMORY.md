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
- #175：第 10 项任务生命周期与元数据已冻结；除非发现真实安全漏洞或回归，不再扩展、不反复触发工作流。
- #32：历史冻结项，不擅自重开。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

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


## 2026-11-30 — Cloudflare E2E Preview 构建取消竞态
- 已确认 Cloudflare Build `4b563267-c051-4447-9b4d-9e75339e35ab` 不是编译失败：`npm run build` 成功，Build 在 `wrangler preview` 阶段 cancelled。GitHub Workbench Merge E2E 的 `finally` 删除了触发 Build 的临时 base ref，时间线高度吻合。
- Cloudflare 当前是 Worker Previews 模式（`previews_enabled=true`）；不存在适用于动态分支的全局通配排除。已对 7 个已存在的 Workbench E2E Preview 设置 `auto_build=false` 并 GET 回读验证；正常预览和生产配置未变。
- 隔离修复分支 `fix/cloudflare-e2e-build-cleanup-race-20261130`：E2E 清理前等待该分支的所有 Cloudflare Builds 进入 stopped 终态；Worker merge helper 内部删除 head ref 也先等待；API 失败或 8 分钟超时则保留 refs，避免再次取消构建。
- 局部验证：Node 语法检查通过；模拟同一分支多个 Build、其中一个仍运行的等待测试通过。完整项目测试未重跑；等待下一次受影响 E2E 工作流验证。未改 main、PR #208，未合并或生产部署。

- 2026-11-30 补充修复：Cloudflare Builds 列表 API 有分页；两个 E2E 等待函数现按 `result_info.total_pages` 遍历全部页，每页请求 `per_page=200`，避免只检查第一页漏掉仍运行的 Build。提交 `b49b88f2651831085538e99f7248af74442ca39f`；真实 E2E 验证仍待执行。

## 2026-11-30 — 项目交接与验收状态主记录
- ACCEPTANCE.md 已增加 14 项阶段目标状态及 Cloudflare cleanup race 验收边界；原有 AUTO-01..04 / CHAIN-01..06 自动验收规则保持不变。阶段状态必须有当前 commit、PR、Actions run 或测试日志支持，Draft/mergeable/旧 head 绿灯不等于已验收。
- 新增 PROJECT-HANDOFF-2026-11-30.md：记录 14 项目标、GitHub PR 实时状态快照、已合并/待合并/重复/冻结分类、分支盘点、测试与失败记录、下一步任务和不可重复事项。
- 两份文件目前均提交在 fix/cloudflare-e2e-build-cleanup-race-20261130 隔离分支，尚未合并 main。新对话从 ACCEPTANCE.md 与 PROJECT-HANDOFF-2026-11-30.md 接续。
- Cloudflare cleanup wait helpers 已加 Builds API 分页（每页 200、按 total_pages 遍历）；分页元数据缺失/非法时 fail closed，避免未知分页被当成第一页。代码提交 b49b88f 与 8c2e24e。真实受影响 E2E 仍未执行，不计最终验收通过。
- 本次 GitHub PR 状态盘点：25 个 open PR；#59/#58/#105/#82/#53 已合并（#53 的 merge SHA 待后续补查）；#32/#175 冻结；#208 Draft 且 Cloudflare Build cancellation 未解决，不合并。


## 2026-11-30 — 最新 PR 分支治理状态（15:43 UTC）
- #114 已关闭（unmerged），其独有 task_id workflow binding/lineage 已移植到 Draft PR #210；#67 已关闭（unmerged），早期 gap snapshot 由 #106 正式验收矩阵替代。两个分支均保留作审计，不删除。
- #136 以 #133 为 base 堆叠；#210 以 #111 为 base 堆叠。#111/#133/#136/#106/#210 仍 open/Draft；#32/#175 冻结；#208 不合并、不生产部署。
- #210 head `af065a30e5f6d6d39e172cf1a80177f526d121cc` 的 run #46449687748：Node 293/293、Build checks success；Cloudflare Pages upload-token API 返回 Authentication error code 10000，Playwright/GitHub E2E skipped；Workers Builds 外部检查 failure。阻塞属于 Cloudflare API Token 权限/认证，不是 Node 测试失败。未通过隔离预览/E2E，不得合并。
- 已在 ACCEPTANCE.md 与 PROJECT-HANDOFF-2026-11-30.md 同步上述状态和阻塞，均位于 `fix/cloudflare-e2e-build-cleanup-race-20261130` 隔离分支；未改 main、未触碰 #208、未生产部署。
- 下一步：在 Cloudflare 凭证侧恢复 Pages upload-token 所需权限后，只重跑 #210 隔离 Pages/Worker 预览与受影响 E2E；不重跑未受影响的 378 项完整测试。

## 2026-11-30 — #136 真实 Runtime rollback blocker 日志核验
- L4 Cloudflare Runtime run #46210108075（旧 head `fb396e151dff7569f393f26890b04e687933a4d9`）结果 109/110，唯一失败为 Worker `POST /api/code/rollback` HTTP 400：`当前项目没有可回滚的历史记录`；cleanup 成功且 main SHA 未变。
- 当前 #136 head `2693769ebb09120d1ed1567193037c1841546d37` 相对失败 head 的 17 个提交不含 worker.js 变更；所以缺陷尚未证明修复，且当前 head 没有新的 L4 runtime 验证。
- 后续需在当前 head 重新复现，再追查 merge history write/query/rollback lookup 数据流；不改测试来接受 HTTP 400。#136 保持 Draft。

## 2026-11-30 16:13 UTC — 最新仓库状态与不可重复事项
- GitHub 当前查询到 23 个 open PR。真实堆叠主链之一：#69 → #102 → (#111 → #210)；并行测试链 #102 → #133 → #136；#106 是 #102 的独立正式验收矩阵。功能链 #102 → #141 → #144 → #148 → #150 → #153 → #155 → #157 → #165 → #167 → #170 → #175。#61 是 main 上的 Phase 1 中间验证 PR，不应作为独立功能重复合并。
- #114 已 closed/unmerged，独有 task_id workflow binding 与 child-run lineage 已移植到 #210；#210 基于 #111 并保留更严格的 codeTaskMatches。#67 已 closed/unmerged，由 #106 替代。#133 与 #136 继续保留为堆叠互补测试层。
- #32、#175 冻结；#208 保持 Draft，禁止触碰/合并；main 和生产环境保持不动。
- PR #136 当前 head 19320c7cd4feb28fa0e2e40293c094953c5c2e82 修复了回滚历史被操作审计挤出的根因：commit history 与 audit history 分开保留，各 20 条；新增 P2-HISTORY-007。Actions run 46456884398 的 Node TAP 509/509 passed、Build checks success，但 Pages upload-token 返回 Cloudflare Authentication error code 10000，导致 Playwright 与 GitHub E2E skipped；L4 Runtime 未重跑。不要重跑 Node 509 项或把它写成整体验收通过。
- PR #210 run 46449687748 同样因 Cloudflare Pages upload-token 认证错误失败。Workflow 对 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID 的引用一致；不能读取 Secret 值。需要目标 Cloudflare 账户的 Pages 部署权限修复后再跑部署验证。
- Runtime E2E workflow 当前为 workflow_dispatch only；当前连接器没有可用 dispatch 动作。不要擅自修改 workflow trigger 或在 KV quota 约束下重复触发。
- #136 修复前旧 Runtime run 46210108075 为 109/110，唯一 rollback HTTP 400；当前修复结论是代码修复已提交、Node 回归通过、L4 待复验，不是运行时已通过。
- 不重复提交已经通过的 509 项 Node 测试；只验证受影响层。所有状态变化必须对应 commit SHA、run ID 和具体步骤日志。
## 2026-11-30 16:20 UTC — 父分支 ancestry 检查
- #102 当前 head 为 74422984bff9d96d42fb08c63700c3600f53cba5。#141 head 32887ca90a5a29cab69a617ec04ed59860ac4dd2 对它 ahead 8 / behind 0，是目前核对到的同步子链候选。
- #111 head dd621f4f14615ba99fc90c9924d01d431270f53a 对 #102 当前 head ahead 21 / behind 45；#210 head af065a30e5f6d6d39e172cf1a80177f526d121cc 对 #111 head ahead 5 / behind 0，但整个子链继承旧基线。
- #133 head 64e5c7787d7b949ce4b47e4b6a0364ced5685b2a 对 #102 当前 head ahead 7 / behind 45；#136 head 19320c7cd4feb28fa0e2e40293c094953c5c2e82 对 #133 head ahead 48 / behind 7。#106 head a9c815195403d91c503170b0e34e9d55a47da96f 对 #102 ahead 11 / behind 47。
- #141 是目前同步到 #102 当前 head 的候选；#111/#210、#133/#136、#106 先解决父分支过期/分叉，再集成。不得仅凭 stacked base 或 mergeable=true 合并。
- #60 已 closed/unmerged；#203 open/Draft，是当前自动化令牌候选。比较代码差异后再决定去留。
- 当前没有执行 rebase、force-push、PR retarget 或 merge；未改 main/#208/#32/#175，未生产部署。
## 2026-11-30 16:25 UTC — 功能链 ancestry 状态
- #141→#144 ahead47/behind0；#144→#148 ahead4/behind50（分叉，#148 mergeable=false）；#148→#150 ahead15/behind0；#150→#153 ahead7/behind8；#153→#155 ahead7/behind0；#155→#157 ahead2/behind2；#157→#165 ahead3/behind0；#165→#167 ahead11/behind0；#167→#170 ahead38/behind0；#170→#175 ahead133/behind0（#175仍冻结）。
- #144/#148、#150/#153、#155/#157 三处先重整祖先关系；成功的子 PR test-project run 不能证明父链已整合。#141/#144 当前 head 没有从 PR-triggered workflow 查询到对应 run，需补充当前 head 证据后再判定。
- 当前没有执行 rebase、force-push、PR retarget 或 merge。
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