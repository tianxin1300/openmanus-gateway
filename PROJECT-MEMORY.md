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


### PR #203：长期自动化令牌的干净集成
- 集成分支：`integration/pr60-automation-token-20261130`；基于 main `abbe0cdc14497091f1018bfef55108a4569bb944`，当前已核验 head `6dbe83a21884187d7623141eda6eab4c6ea40b5d`。
- 功能差异涉及 `worker.js`、`frontend/index.html`、`package.json`、`tests/automation-token.test.cjs`；本文件为项目进度记录。只移植 PR #60 的独立非过期 `omcron_` 自动化令牌，不移植动态模型发现、自动修复、任务生命周期、工作台、studio.js 或 Cron 变更。
- 当前 head 的 GitHub Actions `test-project` run `46330476210` 成功；Cloudflare Pages Preview 检查成功，预览地址为 `https://integration-pr60-automation.zhineng-et5.pages.dev`。
- 独立 Worker + Pages Preview run `46330049202` 成功：Pages HTTP 200；创建测试账号；自动化令牌创建且 `expires=null`；状态读取 active；管理接口拒绝自动化令牌（HTTP 401）；撤销后 inactive。使用独立 KV `cd314c640091484d9fe3ed2e7799736a`，Worker `openmanus-gateway-pr60-preview`。
- 当前 head 的 Cloudflare `Workers Builds: openmanus-gateway` check run `141559196610` 为 failure，详情只提供 Build ID `4a13f33c-c1e9-4dfa-ad13-8c9444a2f07d` 和 Dashboard 链接，没有可读日志；失败原因尚未证实。不能把它记为全绿。
- PR #203 仍为 Draft，未合并。Cloudflare GitHub App 声明合并 PR 会自动部署 Worker；本轮未获生产部署授权，因此不得为了消除红叉而合并或触发生产部署。需先确认 Cloudflare 构建失败原因及生产部署隔离方式。

### 仍待处理
- PR #60：原始长期自动化令牌 Draft 分支仍保留，未整包合并；其 112 个提交包含动态模型发现、自动修复/任务生命周期等其他堆叠改动，不能与令牌功能混为一体。只将独立自动化令牌增量移植到干净 PR #203。
- PR #132：统一只读 web_search，使用 Search Pool（Tavily → Exa → Serper → Brave），不依赖 SearXNG；CI 曾通过。证据目前写入公开仓库隔离分支，包含查询词、用户标识、来源原文及回答摘录；合并前必须处理/明确接受公开数据暴露风险。
- PR #150：手机工作台文件编辑与执行，依赖聊天工作模式前置 PR。
- PR #170：敏感文件读取边界，依赖权限/撤销保护前置 PR #165、#167。
- PR #58/#60 的长期令牌配置与 Cron 实际联调仍需补齐。

## PR 去重与冻结规则
- #133 与 #136：工作台行为测试覆盖高度重叠，比较后只保留一套，不要同时维护两套重复测试。
- #111 与 #114：task_id 生命周期实现重叠，比较后只保留一套。
- #106 与 #67：第二阶段验收矩阵/能力差距文档重叠，只保留一份主矩阵。
- #175：纳入本轮整合，不再视为排除项。先拆出任务生命周期/元数据的独有增量，并核对其对 #69/#102/#111/#167/#170 等前置能力的依赖；禁止整包合并其堆叠历史，也禁止重复触发第 10 项工作流。
- #32：纳入本轮整合，不再视为排除项。先拆分安全临时分支、文件级接受/拒绝、版本历史/回滚和预览验收等独有能力，与 #61 及后续工作台 PR 去重后逐项整合；不整包合并 256 个历史提交。
- #82：jiuyibanlv 独立 Worker Preview，和聚合体主线分开评估，不混入主线功能清理。
- #61：临时 Phase 1 E2E 验收 PR；确认验收机制已被稳定方案替代后再关闭。
- #65：已由 PR #58 覆盖 60 秒模型超时及对应测试，已关闭为重复项。
- #105、#141、#144、#148、#153、#155、#157、#165、#167、#170 等其他 PR，合并前按当前 base/head、代码差异、依赖和最新 CI 重新核验；不要仅凭编号或旧分类自动合并。

## 后续执行顺序
1. 先处理功能完整且可独立合并的 PR；每次整合后核对 main commit 和 test-project 结果再继续。未获生产部署授权时，不执行会触发 Cloudflare 生产部署的 main 合并。
2. 解决 #60 与当前 main 的分支历史/差异问题，保留其独立自动化令牌设计；不覆盖 main 上后续文件。
3. 处理 #132 的公开证据隐私边界；保持 Search Pool，不引入 SearXNG。
4. 按依赖顺序推进聊天工作模式、自动调试、手机编辑、偏好/补全和权限边界。
5. 重复测试与文档去重后再合并；冻结项保持冻结。
6. #32、#175 与其依赖链均参与整合；最终集中整理 Draft PR：合并完成项、关闭确认完全重复/过时项、保留仍有价值的依赖项；每次操作都核对实际 GitHub 状态。

## 禁止重复劳动
- 不要再次实现已存在的 Search Pool、codeLLM() 模型轮换、项目仓库注册表、浏览器缓存配置或现有验收机制。
- 不要因为换对话而重复提交已经完成的功能。
- 不要只汇报计划；每次进度必须对应真实 commit、PR 状态、workflow run 或明确阻塞证据。
