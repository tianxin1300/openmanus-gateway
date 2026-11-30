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
- 集成分支：`integration/pr60-automation-token-20261130`；基于 main `abbe0cdc14497091f1018bfef55108a4569bb944`，当前 head `79b1a83b16544b6e6c35ef3dbb46a251bfa6f6f8`。
- 只保留 4 个功能文件：`worker.js`、`frontend/index.html`、`package.json`、`tests/automation-token.test.cjs`。没有移植 PR #60 中动态 OpenRouter 模型目录、自动修复/任务生命周期、工作台、studio.js 或 Cron 变更。
- test-project run `46330386955` 成功（测试步骤和构建步骤均通过）；当前 head 的 Cloudflare Pages 检查成功，PR 状态 `mergeable_state=clean`。
- 隔离 Worker + Pages Preview run `46330049202` 成功：Pages HTTP 200；注册测试账号；自动化令牌创建、非过期字段、状态读取、管理接口权限拒绝 HTTP 401、撤销及 inactive 回读全部通过。使用独立 KV `cd314c640091484d9fe3ed2e7799736a`，Worker 名称 `openmanus-gateway-pr60-preview`。
- Preview 地址：Pages `https://24f8fbf1.zhineng-et5.pages.dev/?gateway=https://openmanus-gateway-pr60-preview.tianxinyuan881.workers.dev`；Worker `https://openmanus-gateway-pr60-preview.tianxinyuan881.workers.dev`。临时 preview workflow 已从 PR 分支删除，未进入最终差异。
- 当前仍为 Draft，未合并、未触发生产部署。隔离 Worker + Pages Preview run `46330049202` 已通过，且当前 head 的 Pages 与 test 检查通过。代码提交 `044613b64c6f1b5db2517fd7441b4a41546e5fe3` 上曾出现外部 `Workers Builds: openmanus-gateway` 失败；GitHub check 只返回 Cloudflare Dashboard Build ID `2f93566f-7418-47d7-b458-2c2723d4fcab`，没有日志文本。虽然隔离 Worker Preview 已部署成功，但该外部失败原因仍未核实；合并前需要查看 Cloudflare Build 日志，不能把它当作绿灯。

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
