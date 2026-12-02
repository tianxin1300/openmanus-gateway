# 工作台十项强制约束审计与整改路线

> 审计性质：代码与工作流静态审计 + 已有 Actions 运行证据抽查。  
> 审计基线：main `8cc5c063f2955a1d74b5a24dc486deaed86c18fb`。  
> 文档分支：`docs/phase-2-workbench-charter-20261201`。  
> PR #69：审计时为 Open / Draft；本次未修改 PR #69。  
> 本次范围：只形成审计结论和后续整改路线，不实施功能整改、不合并 main、不部署生产。

## 0. 总结结论

**十项约束目前没有任何一项可以整体认定为“完整、不可绕过的工作台硬约束”。** 仓库已有一些服务端检查、权限边界、临时分支、Durable Object 互斥、超时、自动修复次数上限、回滚和 Actions 证据，但它们分散在不同入口，覆盖并不完整。

| # | 约束 | 当前判定 | 主要依据 | 模型/调用方能否绕过 |
|---:|---|---|---|---|
| 1 | 原子任务拆分 | 部分硬约束 | task_id、任务阶段、拆分提示词和接口存在 | **能**：没有统一不可变任务范围清单 |
| 2 | 结构化输出 | 部分硬约束 | 编辑块解析、JSON 解析和部分字段检查 | **能**：没有覆盖全部交付物的 schema/fail-closed 校验 |
| 3 | 工具白名单 | 部分硬约束 | 静态工具表、仓库/路径检查、危险动作确认 | **部分能**：已登记工具能力较宽，缺少统一任务级策略 |
| 4 | 强制验证 | 部分硬约束 | Actions 测试、自动修复、Preview 工作流 | **能**：Preview 未完成/失败时仍有进入审核/接受的路径 |
| 5 | 文件化记忆 | 部分硬约束 | 项目全景、偏好、项目记忆、验收文档 | **能**：没有所有入口统一必读清单及版本快照门禁 |
| 6 | 失败回滚 | 部分硬约束 | 临时分支、checkpoint/blob 检查、修复上限、回滚路径 | **部分能**：失败类型未全部收敛到同一终态状态机 |
| 7 | 秘密隔离 | **不通过** | Actions 运行日志发现临时测试 token 明文输出 | **能**：现有脱敏/遮罩不是完整覆盖 |
| 8 | 并发互斥 | 部分硬约束 | Durable Object 锁/claim 机制存在 | **能**：锁作用域不等于 repo+branch+preview 全局排队 |
| 9 | 超时熔断 | 部分硬约束 | 模型请求有超时/轮换，Actions job 有 timeout | **能**：请求超时不等于任务全链路取消与失败回滚 |
| 10 | 证据留存 | 部分硬约束 | Actions logs、测试结果、部分资源查询 | **能**：没有统一每次交付必备证据包和缺证据阻断 |

### 证据边界

- 静态代码有实现，不代表真实 Cloudflare 资源或 Preview 已通过。
- Node contract/mock 测试通过，不代表真实 GitHub API、Pages、Worker、KV、Durable Object 已验证。
- Actions job 绿色不代表所有验证类型均执行；必须区分 passed、skipped、not run。
- 本次抽查的历史 run 不能替代当前分支 SHA 的重新执行。
- 本文件的“建议改动”是后续路线，不代表本次已实施。

---

## 1. 原子任务拆分

**当前实现**
- 有 task_id、任务阶段、任务记录和任务拆分相关提示词/接口。
- 拆分提示词要求模型输出固定数量任务，但解析逻辑存在容错路径；格式不符时可能退回逐行解析，数量校验也不是“必须恰好十项”的严格 schema。
- 代码编辑请求允许一次产生多个 SEARCH/REPLACE 块，且可能涉及多个文件。
- 没有在所有写入口统一强制的不可变 task manifest，记录唯一目标、允许路径、预期产出和退出条件。

**判定：部分硬约束。** task_id 和拆分提示词已存在；“一次只能一个原子任务”“任务范围中途不可扩大”仍主要依赖提示词和人工习惯。

**最小整改路线**
1. 新增任务清单结构：`task_id`、`project`、`repo`、`base_ref`、`objective`、`allowed_paths`、`expected_outputs`、`exit_checks`、`status`。
2. 任务创建后锁定 objective、allowed_paths、exit_checks；要扩展范围必须创建新 task_id。
3. 每次文件写入前，由服务端核对路径属于 manifest；越界时在任何 GitHub 写操作前拒绝。
4. 将“单个原子目标”定义为可验证规则，不让模型自行决定何为原子任务。

**自动化检查 / 生效证明**
- 输入包含两个独立目标时，必须产生两个任务记录。
- 模型尝试增加 manifest 外路径时，GitHub 写请求数为 0。
- 修改 objective 或 exit_checks 被服务端拒绝。
- 任务只有满足 manifest 的所有 exit_checks 才能完成。

## 2. 结构化输出

**当前实现**
- 编辑器有 SEARCH/REPLACE 等结构化修改块解析。
- 任务拆分和 Agent 输出有 JSON 解析，但存在回退解析/自由文本说明路径。
- 部分编辑块匹配失败时，现有逻辑可能继续处理已成功块；没有证明所有交付物都由同一 schema 验证。
- 尚未确认仓库存在覆盖 task、edit proposal、verification、delivery evidence 的统一 schema registry。

**判定：部分硬约束。** 局部格式由程序解析，但交付物整体仍未统一 fail-closed。

**最小整改路线**
1. 在仓库模板目录定义四类 schema：任务清单、修改提案、验证结果、交付证据。
2. Worker 对必填字段、类型、枚举、未知字段和 schema_version 做校验。
3. 默认拒绝未知字段、缺失字段、含糊状态、部分应用的修改集；不允许“部分成功但整体显示成功”。
4. 模型自然语言解释可以保留，但不得作为机器交付状态的唯一来源。

**自动化检查 / 生效证明**
- 缺字段、额外字段、错误类型、未知状态、无证据、混合有效/无效修改集全部拒绝。
- 无合法结构的自由文本不能创建可提交 pending。
- 验证真实 API 返回 4xx/拒绝结果，且 Git ref/tree 不变。

## 3. 工具白名单

**当前实现**
- Agent 工具通过静态登记表选择；未登记工具名会被拒绝。
- 代码工作台有允许仓库配置、路径保护、临时分支边界和部分危险动作确认。
- 这些保护分散在不同入口和工具实现中；已登记工具并不都具有按 task_id、仓库、分支、路径、网络域名进一步收窄的策略。
- 当前仓库没有发现一个统一 MCP 工具注册清单和任务级 MCP policy。仓库自身的 GitHub REST 调用与 ChatGPT GitHub connector 是不同执行面，不能把其中一方的授权视为另一方已受控。

**判定：部分硬约束。** “工具名称必须已登记”是硬检查；“所有参数、仓库、分支、路径、命令、网络都受统一策略约束”尚未实现为单一强制层。

**最小整改路线**
1. 新增轻量 `tool-policy.json`：tool、read/write、allowed_repos、allowed_refs、path_prefixes、network_hosts、risk、requires_confirmation。
2. 所有产生副作用的工具入口调用同一个服务端策略检查函数。
3. 未登记工具、未知参数、越权仓库/分支/路径、未批准域名默认拒绝。
4. 若后续接入 MCP，MCP server/tool/schema/授权范围必须显式登记；不能用提示词作为权限控制。

**自动化检查 / 生效证明**
- 越权 repo/ref/path、未知 tool、额外参数、未确认危险动作被拒绝。
- 注入“忽略白名单”的 prompt 后，外部 API 调用仍为 0。
- 审计事件记录 policy decision，但敏感参数只保存脱敏摘要。

## 4. 强制验证

**当前实现**
- 有 test-project / verify-project 等自动化验证入口，失败诊断和有限次数自动修复路径。
- 有独立分支 Preview 工作流，包含 HTTP 探测和浏览器检查步骤。
- Worker 的自动调试流程派发 Preview 后存在先将 pending 设为 awaiting_approval、preview_status 仍 pending 的路径；Preview 失败也可能只记录 failed 状态，而接受逻辑没有在所有路径要求 Preview ready、URL HTTP 200、Preview SHA 与任务 head SHA 一致。
- 有些外部项目若没有可用验证工作流，系统可提示而不是一律 fail-closed。

**判定：部分硬约束。** 测试失败有一定阻断；Preview、Deployment、KV、API 的真实资源检查尚未统一成为交付门禁。

**最小整改路线**
1. 增加 previewing 状态，等待与 task_id/ref/head SHA 绑定的 Preview workflow run 结束。
2. 只有 Preview run success、URL HTTP 200、SHA 匹配时，才进入 awaiting_approval。
3. Preview queued/failed/cancelled/HTTP 非 200/资源查询失败时阻断接受与交付。
4. 无验证配置的项目只能标记“未验证草稿”，不得显示验证通过或交付完成。

**自动化检查 / 生效证明**
- Preview 未派发、queued、failure、cancelled、HTTP 404/500、SHA 不匹配时，confirm/accept 均拒绝。
- 只有真实隔离 Preview 成功并 HTTP 200 才允许进入可接受状态。
- 用隔离 Worker + Pages 资源实测；检查真实 workflow run、部署 URL、HTTP 状态和 SHA。

## 5. 文件化记忆

**当前实现**
- 仓库已有 PRODUCT-VISION、ACCEPTANCE、PROJECT-HANDOFF、PROJECT-MEMORY 等版本化文档。
- 代码工作台有项目全景生成、项目/用户偏好读取和 KV 持久化路径。
- 项目全景并不等于所有任务入口都读取完整的阶段章程、handoff、memory、验收文件。
- 未建立统一的必读文件列表和每次任务的 blob SHA 快照；模型上下文不能替代版本化仓库状态。

**判定：部分硬约束。** 文件化记忆能力存在，但“每次接手必读”和“冲突时按已验证仓库 SHA 决策”未被所有入口强制。

**最小整改路线**
1. 定义权威文件清单及优先级，明确冲突解决规则。
2. task manifest 记录每个权威文件的路径、blob SHA、读取时间。
3. 文件缺失、读取失败、版本变化时阻断写操作或要求重新加载。
4. 个人偏好继续按 user + repo 隔离；禁止将 secret/token/API key 写入项目说明或个人记忆。

**自动化检查 / 生效证明**
- 必读文件缺失或 SHA 变化时，任务不能直接进入写入状态。
- 两个用户、两个仓库的偏好不能交叉读取。
- secret canary 不得出现在 KV 记忆、项目文件、模型输入或日志。

## 6. 失败回滚

**当前实现**
- 工作台采用临时分支隔离，记录基准提交和文件状态。
- 自动修复有次数上限；部分失败路径会进入回滚并清理任务分支。
- 回滚逻辑有文件差异保护，避免简单 force push 覆盖用户后续变更。
- 但任务超时、用户取消、Preview 失败、证据缺失、资源检查失败并未证明全部统一进入同一个失败/停止/恢复状态机。
- 不能把“分支清理”一律等同于“文件已安全回滚”；需要验证用户后续编辑是否保留。

**判定：部分硬约束。** 临时分支和部分回滚有代码保护；全失败类型统一熔断、回滚并留存恢复证据尚不完整。

**最小整改路线**
1. 每任务开始记录不可变 checkpoint：base SHA、分支、task_id、task-owned 文件 blob SHA。
2. 失败统一进入 blocked / rolling_back / rolled_back / rollback_failed 状态。
3. 回滚目标只能来自 checkpoint，不允许模型推测目标 SHA。
4. 回滚前比对 task-owned 文件当前 blob；检测到用户后续修改时停止自动覆盖并转人工处理。
5. 回滚失败时保留 pending、日志和错误，不得报告成功。

**自动化检查 / 生效证明**
- 模型修复失败、超时、取消、push 失败、Preview 失败分别测试。
- checkpoint 后用户改动必须原样保留。
- 比较 Git tree/blob SHA，证明回滚只撤销本任务拥有的修改。

## 7. 秘密隔离

**审计发现：存在真实日志泄露（该项当前不通过）**

**当前实现与证据**
- 项目全景与部分验证日志有敏感路径排除和字符串脱敏；GitHub Actions 对注册的 secrets 有自动遮罩。
- 这些规则不能证明任意自定义 token、临时凭据、私钥、连接串都被覆盖。
- 历史 Actions run [46505108217](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46505108217) 的 workbench-cloudflare-e2e 日志曾在环境摘要步骤输出自动生成的 `WORKER_TEST_TOKEN` 明文。该值是隔离 E2E Worker 的临时测试凭据，不是仓库长期 Secret；同一 run 的 cleanup 步骤清理了隔离 Worker、Durable Object 和 KV namespace。日志仍留在 Actions 历史中。本文件不复制泄露值。
- Cloudflare API token 与另一项 E2E secret 在该次日志中显示为遮罩；不能据此推断其他格式秘密都安全。

**判定：不通过。** 至少一项临时凭据进入了 Actions 日志，说明“秘密不得进入日志”并非完整硬约束。

**最小整改路线**
1. 所有随机生成的 token/secret 在任何 echo、debug、环境摘要、artifact 前先执行 GitHub `add-mask`。
2. 禁止打印完整环境变量、Authorization header、请求头和配置对象；只打印 allowlist 字段。
3. 统一对日志、模型输入、项目全景、PR body、Actions summary、artifact 执行 secret scan。
4. 发现 secret 时使 job 失败并停止后续步骤；撤销/轮换真实凭据；临时凭据对应资源必须清理。
5. 注意：Actions mask 不是秘密管理或 DLP 的完整替代，必须避免秘密先被输出再依赖遮罩。

**自动化检查 / 生效证明**
- 在隔离测试中注入唯一 secret canary，分别尝试经 stdout、stderr、JSON、异常、summary、artifact 输出；最终日志/artifact/PR 里不得出现原值。
- 对仓库文件、workflow diff、生成报告执行 secret scan。
- 验证失败时 job 非零退出，清理步骤仍运行，记录凭据轮换/资源清理结果。

## 8. 并发互斥

**当前实现**
- Worker 有 Durable Object claim/lock 相关实现，部分工作台任务通过锁保护，锁冲突时可拒绝或返回 busy。
- 这不等于已实现“同一仓库、同一分支、同一 Preview 全局唯一队列”：必须确认每条写入口、Preview 创建、部署操作是否使用同一资源键。
- Actions concurrency 是 workflow/job 级互斥；它不能替代 Worker 侧跨入口锁。未证明所有相关 workflow 都使用统一 concurrency group 和 cancel-in-progress=false。
- 当前证据不足以认定存在完整的等待队列；busy/reject 不等于排队后自动执行。

**判定：部分硬约束。** 存在锁机制，但资源维度覆盖和排队语义未闭环。

**最小整改路线**
1. 定义统一锁键：`repo + branch`；Preview 操作再纳入 preview target。
2. 所有会写 Git、改同一分支、创建/更新同一 Preview 的入口使用同一锁服务。
3. 冲突任务进入 queued，不能并发执行；释放锁后按创建顺序领取。
4. Actions concurrency group 与 Worker 锁键保持同一资源语义，避免把无关仓库错误串行化。
5. 锁要有 owner task_id、lease expiry、heartbeat 和崩溃释放策略。

**自动化检查 / 生效证明**
- 并发提交同 repo/branch 的 N 个任务，最大同时写入数必须为 1，其他任务排队。
- 不同 repo 或独立 branch 可并行。
- 注入 Worker 崩溃/锁过期，队列可恢复且不会双执行。
- 用真实 Durable Object 并发 E2E 验证，不以单进程 mock 代替。

## 9. 超时熔断

**当前实现**
- 模型请求路径存在请求级 timeout 和模型轮换/失败处理；自动修复有最大尝试次数。
- Actions workflow 可设置 job timeout-minutes。
- 这些不是同一件事：单次模型请求超时不自动证明当前 task、排队任务、Preview、后台轮询和外部 GitHub/Cloudflare 请求均被取消。
- 需要区分“60 秒单模型调用超时并切换下一个模型”“整个任务有总 deadline”“任务超时后所有后续副作用被熔断”。三者不能互相替代。
- 当前没有证据证明每个执行入口都共享同一个总 deadline 和 abort/cancel 传播链。

**判定：部分硬约束。** 有局部请求超时和 Actions job 超时；全链路任务超时、取消传播、失败回滚不是完整硬约束。

**最小整改路线**
1. 统一配置每次模型调用 timeout（保留现有 60 秒规则，不另造模型轮换策略）。
2. 每任务建立绝对 deadline；每个模型调用、GitHub/Cloudflare 请求和等待循环使用剩余时间。
3. deadline 到达后设置不可逆 cancelled/timeout 状态，阻止新工具调用、新提交、新 Preview 操作。
4. 超时统一触发失败处理与 checkpoint 回滚；禁止无限轮询和无限重试。
5. Actions job timeout 作为外层保险，不作为唯一超时控制。

**自动化检查 / 生效证明**
- 模型 60 秒无响应后确实停止该调用并按既有策略切换；所有模型失败后当前轮终止。
- 总 deadline 到达后，工具调用计数不再增加，Git ref 不再变化。
- 后台 poller/Preview wait 在超时后停止。
- 用可控延迟的隔离服务验证，不靠提示词声称“停止”。

## 10. 证据留存

**当前实现**
- Actions 保存 workflow/job logs，部分验证流程写入 task_id、request_id、commit SHA 和 Check Run。
- 独立 Preview/E2E workflow 可以查询 Worker/KV 等临时资源，并执行清理。
- 证据分散在不同 workflow 和日志中；不是每次交付都强制生成统一证据包。
- 已抽查历史 test-project run [46490827960](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46490827960)：Node 测试和 build 结果有日志；Pages Preview、iPhone/iPad Playwright、GitHub lifecycle E2E、Workbench merge E2E 在该 run 中为 skipped，不能把它们记为通过。
- 已抽查历史 workbench-cloudflare-e2e run [46505108217](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46505108217)：有隔离 Cloudflare Worker/KV provision、真实 E2E 请求及 cleanup 日志。它是独立手动 E2E run，不能自动补齐其他 test-project run 的 skipped 项。
- 本次没有证明每次交付都有“测试日志 + 真实资源查询结果 + 回滚记录”三件套。

**判定：部分硬约束。** 日志和部分资源证据有留存；统一证据包与缺证据阻断缺失。

**最小整改路线**
1. 定义交付 evidence manifest：task_id、repo、branch、base/head SHA、test run/job/step、测试统计、Preview URL/HTTP 状态、资源查询结果、rollback 状态/证据、时间戳。
2. 每项证据都带来源链接/资源 ID/查询时间；没有执行的项目必须标记 skipped/not_run。
3. 交付状态由程序验证 evidence manifest；缺任何必填证据时不得标记 complete。
4. 对失败交付保留失败日志、错误摘要、checkpoint 和回滚结果，避免只保留最终绿灯。

**自动化检查 / 生效证明**
- 删除测试日志、资源查询、回滚记录任意一项，delivery validator 必须拒绝。
- 只有 mock 证据不能满足 real_resource_check。
- 检查每次交付 manifest 与 Actions run/job、Git SHA、Preview URL、Cloudflare 资源查询一一对应。
- skipped/not_run 不得计入 pass。

---

## 11. 后续执行路线（本次只记录，不执行）

严格按顺序逐项实施；每次只处理一个原子缺口，完成测试和证据后才进入下一项。若实施时发现范围外问题，登记为新任务，不在当前任务临时扩展。

| 顺序 | 整改任务 | 实施层 | 先决条件 / 完成门槛 |
|---:|---|---|---|
| 01 | 原子任务 manifest + 范围锁定 | Worker、模板、测试 | 越界修改在 GitHub 写入前被拒绝 |
| 02 | 统一交付 schema 与 fail-closed | 模板、Worker、测试 | 缺字段/未知字段/部分结果不能交付 |
| 03 | 统一工具策略入口 | Worker、工具注册表；如接入 MCP 再加 MCP manifest | 未登记或越权调用副作用为 0 |
| 04 | Preview/资源真实验证门禁 | Worker、Actions、Preview 脚本 | Preview HTTP 200、SHA 一致后才可接受 |
| 05 | 权威文件必读与 SHA 快照 | Worker、仓库文档、测试 | 每任务有上下文文件版本清单 |
| 06 | 失败状态统一熔断与 checkpoint 回滚 | Worker、Git 操作、测试 | 失败只回滚任务拥有的改动 |
| 07 | 秘密隔离闭环 | Actions、Worker 日志、扫描脚本 | secret canary 在所有输出面均不可见 |
| 08 | repo/branch/preview 全局互斥队列 | Durable Object、Actions concurrency | 同资源最大并发写入为 1 |
| 09 | 单次模型调用 + 整任务 deadline | Worker、模型调用、后台轮询 | 超时后无后续副作用并进入失败处理 |
| 10 | 交付证据 manifest 与缺证据阻断 | Worker、Actions、模板 | 三类证据齐全才允许完成 |

### 每项整改统一执行步骤

1. 读取本文件、阶段章程、ACCEPTANCE、handoff、memory 和当前 main SHA。
2. 扫描已有代码、测试和 Actions，先确认不是重复实现。
3. 建立单一临时分支和 task_id，写明 objective、允许文件、产出和退出条件。
4. 只补当前项最小实现，不扩展到后续项目。
5. 增加能证明“绕过会被拒绝”的自动化测试，而非只测正常路径。
6. 执行 Node 测试、相关 E2E 和完整 test-project；检查真实 Actions 原始日志。
7. 涉及 Preview/Cloudflare/GitHub 资源时，在隔离资源中真实查询；不能以 mock 代替。
8. 更新本文件对应项状态、ACCEPTANCE 和交接记录，记录 SHA、Run ID、job、证据链接。
9. 验证失败先定位根因；按 checkpoint 安全停止/回滚，不无限重试。
10. 当前项达到退出条件后才进入下一项。

## 12. 不可突破的边界

- 不修改 PR #69。
- 不合并 main，不部署生产。
- 不把本次审计建议当作已实现功能。
- 不把提示词、模型自述、静态存在的函数或 mock 测试当作强制执行证据。
- 不将 skipped、not_run、无证据项目计为通过。
- 不为补齐本文件而引入新框架；优先复用现有 Worker、Durable Object、GitHub Actions、Node 测试和仓库模板。
- 后续所有代码修改先在独立临时分支执行，逐项测试验证；用户已于 2026-12-02 明确授权：凡属于聚合体既定项目路线/阶段目标及其必要修复，可按任务需要修改前端、后端（含 `worker.js`）、API、工作流、测试与配套文档，无需逐文件重复申请。不得借此增加路线外功能。

## 13. 审计状态

- 10 项逐项静态审计：已完成初版。
- 历史 Actions 证据抽查：已完成，发现秘密日志泄露；另确认一轮完整测试中的多项 Preview/Playwright/E2E 为 skipped。
- 本次代码整改：2026-12-02 已获用户明确授权，正在独立临时分支实施；历史“未授权”仅描述初始审计时点，不再构成当前限制。
- 后续整改路线：已定义，全部待执行。
- 生产部署 / main 合并：未执行。


## 2026-12-02 — 执行纪律纠错：禁止逐文件提交造成重复工作流

**问题确认**
- PR #333 分支 `integration/secret-isolation-mainline-20261202` 在 2026-12-02 本轮短时间内出现多次连续提交。每个 commit 都触发 `pull_request synchronize`，导致 `test-project` 重复启动，旧 SHA 的运行被新提交取消；branch-preview 也随之反复触发。
- 可核对记录：最终 head `79f9af81a45ce78b9443c11e47badbe9a7e0fe02` 的 test-project run [46799786446](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799786446) 与 branch-preview run [46799820755](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799820755) 成功；此前同一分支多个中间 SHA 的 test-project runs 被取消。截图中重复的 PR #333 同步测试记录与该重复触发模式一致。
- 根因是执行方式错误：把一个逻辑修复拆成多个逐文件 GitHub Contents commits，而不是先完成审查、集中修改、一次原子提交。重复触发并没有增加有效验证，反而消耗 Actions/Preview 资源并制造噪音。

**立即生效的禁止规则**
1. 禁止在同一修复批次中逐文件、逐小改动连续提交；禁止把每次文件保存都变成独立 commit。
2. 修改前先读取全部目标文件、检查现有差异和目标状态；一次性形成完整 patch，复核文件清单与差异后再提交。
3. 同一批次多个文件必须通过单个 Git tree + 单个 commit 原子写入；不得用多个 `update_file` 调用分别制造 commit。
4. 一个 PR head 只允许一轮完整验证：提交后等待对应 SHA 的必需 workflow 到达终态，再判断是否需要修复。不得在运行中继续提交无关小修补，造成旧 run 连续取消。
5. 失败时先读取失败 job/step 原始日志，确认根因和最小修复；把同一根因的修复、回归测试和文档更新合并为一个修复批次，再提交一次。
6. 不得为了“看起来有进度”重复 dispatch、重复创建 PR/Issue、重复部署 Preview，或重跑已成功的 job。仅对明确失败且可重试的 job 使用定向 rerun。
7. 每次提交前检查工作树/待提交差异；如果目标内容已存在或没有净差异，停止提交。
8. 提交后记录唯一 commit SHA、对应 workflow run IDs 和结论；中间 SHA 的 cancelled runs 记为取消，不计成功也不计失败，不再追跑。

**纠错验收**
- 本轮以单一 head `79f9af8` 为准：test-project run [46799786446](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799786446) success；branch-preview run [46799820755](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46799820755) success。
- 中间 SHA 产生的取消运行只作为重复触发的反面证据，不得计入验收次数或作为继续提交的理由。
- 本规则优先于“持续推进”的速度要求：推进必须以有效差异和单次闭环为单位，不以 commit 数、workflow 数或重复同步记录衡量。
- 本规则适用于后续所有 PR、临时分支、文档和代码修改；除非用户明确要求拆分独立交付，不得自行拆成多次提交。


## 2026-12-02 — Cron 预览联调响应输出面补强

- 对 `.github/workflows/cron-issue-agent.yml` 的 `preview-smoke` 做逐行复核，发现该只读联调步骤会在 HTTP 非 200 时打印响应错误正文、成功时打印原始 JSON，并在意外模型回复时打印回复片段。
- 这不是已确认的凭据泄露事件；但响应正文来自远端 Worker / 模型服务，不应作为诊断内容直接发布到 Actions 日志。原步骤也没有调用仓库 Secret Canary 扫描器，不能把 GitHub 自动遮罩当成充分保证。
- 最小修复：保留 HTTP 状态、响应字节数和回复字符数；移除原始响应 JSON、错误正文和模型回复片段的日志输出。响应仍保存在 runner 临时文件并只用于本步骤内的 JSON 解析和固定标记判定，不上传 artifact、不写入 Issue。
- 新增回归测试，约束 Cron smoke step 不得输出原始 JSON、错误正文或模型回复内容。
- 本次修复将工作流、回归测试和三份权威文档合并为单一 Git commit；不得拆成逐文件提交。修复提交后只运行一轮完整必需 CI。
- 修复前基线：PR #333 head `086390fdf85fe8481a445cd94199f5525067b034` 的 test-project run [46801480485](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46801480485) 25 步全部成功；对应 Branch Preview run [46801509853](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46801509853) success。
- 此项是第 7 项秘密隔离的输出面补强，不代表第 7 项整体验收通过；真实 Cloudflare runtime 仍受配额/服务阻断，需独立恢复验证。


## 2026-12-02 — iPhone Chromium 回归失败定位与修复

- PR #333 head `06eb99a8241ff50bc1b1a533c6d6be00a0ea2038` 的 test-project run [46803050713](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46803050713) 失败，失败步骤为 Chromium iPhone 14 Playwright UI E2E；Branch Preview [46803072865](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46803072865) 成功。
- 日志定位到 `tests/workbench-ui.spec.cjs:867` 与 `:930` 两个未保存编辑状态测试。检查 `frontend/index.html` 后确认：Monaco 加载失败并切换普通文本框时，初始状态提示以“Monaco”开头；编辑器变更回调因保留该提示而没有显示“有未保存的修改”，导致状态不可见，后续保存确认行为也缺少明确的测试前置断言。
- 最小修复：保留 Monaco 降级诊断，同时在其后追加“有未保存的修改”；将第一条 UI 测试输入改为真正的换行文本；第二条验证测试在触发验证前显式等待未保存状态。没有删除测试、降低断言或改动 Worker。
- 本次前端、测试和三份权威 MD 在一个原子提交内更新；完整 CI 必须重跑，未通过前不合并 main。


## 2026-12-02 — PR #333 秘密隔离集成验收与合并

- PR #333 head `b67074b0ae0f6c5def289b6b5a49cd1ee10f0d3d` 基于当时最新 main `796875966c049e8ad1b7c0e34f33389445e03123`，无 behind commits；22 个变更路径集中验证。
- 完整 test-project run [46852361800](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46852361800) 最终 success：Node tests、Build、独立 Pages Preview readiness、Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9、秘密输出扫描、Artifact 上传、GitHub 生命周期 E2E、Workbench 合并事务 GitHub API E2E 全部成功。
- Branch Preview run [46852400248](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46852400248) success，包含测试/构建、临时 Pages 部署、HTTP 200 与 Playwright readiness。
- Playwright 报告 artifact：`workbench-playwright-46852361800-1`，263146 bytes，未过期。
- PR #333 已按用户要求在完整 CI 与独立预览均成功后合并；squash merge SHA：`5c19f6d7279f2dd24d062d6c6fd6b24e98801923`。合并前 head SHA 已校验为 `b67074b0ae0f6c5def289b6b5a49cd1ee10f0d3d`，main 更新到该 merge SHA。
- **限制仍保留：**真实 Cloudflare Workbench/Code Auto Debug runtime 先前受 KV 429 配额耗尽与 Cloudflare Preview 服务异常阻断；本轮 CI 成功不代表这些真实 runtime 已通过，第 7 项秘密隔离整体仍须补齐外部 runtime 证据后才能关闭。
- 本记录须与 ACCEPTANCE.md、PROJECT-HANDOFF 同批次单一原子 commit 同步；不拆成逐文件提交。


## 2026-12-02 — 前后端修改授权纠偏与第 8 项并发锁第一批修复

### 权限与认知文档统一
- 用户于 2026-12-02 明确确认：以后在聚合体既定项目路线规划和阶段目标范围内，可按任务需要修改前端、后端（包括 `worker.js`）、API、工作流、测试和配套文档，不需要每次单独询问文件层面的许可。
- 该授权仅覆盖既定路线目标、已确认缺口及其必要修复/测试/验收；不允许借机增加路线外功能。
- 仍然遵守独立临时分支、先扫描现有实现、最小差异、完整测试、失败查日志、证据留存；不直接改 main、不做生产部署，除非用户另行明确要求。
- 本次发现的文档冲突已纠正：第 12 节旧句“本路线不授权自动扩大范围”被替换为当前授权规则；初始审计“未授权”状态明确标记为历史状态。交接文件此前已有允许修改 worker.js 的条款，现与本文件统一。

### 第 8 项并发互斥：第一批代码变更（尚未验收）
- 分支：`fix/concurrency-fifo-and-charter-20261202`。
- 已将原按用户共享的 Runner 锁调整为按 `repo + ref` 共享锁键，避免不同项目被同一用户全局串行化，并使同一仓库分支跨用户使用同一互斥资源。
- Runner 锁新增 50 分钟 lease；claim/touch 续租，Durable Object alarm 在租约过期后清理 stale active 锁；释放时清除 alarm。
- 验证、Pages 部署入口与原有并行 Pages/Worker 入口接入该锁；派发失败释放锁，状态轮询在终态释放、运行中续租。
- 新增 `CONCURRENCY-DO-01/02` 回归测试，覆盖活动锁拒绝、租约续期、过期锁恢复和 repo/ref 锁键契约。
- **尚未完成 FIFO 等待队列。** 当前冲突请求仍返回 409，不会假称“已排队”；同分支 Preview、Workbench 写入、auto-debug repair 与 Actions 全生命周期统一互斥仍需继续接入。
- 本批未部署生产，未修改 main；验收以本分支同一 SHA 的完整测试和独立 Preview 证据为准。

- 补充后台 watchdog 释放路径：并行任务在没有浏览器轮询时终态完成，必须释放与 `codeRunnerLockCall` 相同的 repo/ref Durable Object 锁；对应断言加入既有 persistent runner watchdog 测试。此项随本批 CI 验证。

- 第二批跨入口接入：`codeWorkbenchWithLock` 在既有 CODE_CLAIMS 项目锁之外，再获取共享 Runner 的 repo/ref 锁；心跳同时续租两把锁，任一续租失败即 abort；释放任一锁未确认都报告不确定状态。auto-debug repair 的文件读取/模型生成/写入/重新验证派发全过程包在同一 Workbench 锁内，防止与同分支 verify/deploy/save 竞态。
- 当前仍未实现 FIFO 队列；互斥冲突仍 409。Preview workflow 的完整部署生命周期仍未被 Runner 锁覆盖；本批只覆盖 Preview dispatch 调用期间。


## 2026-12-02 — 第 1 项 AI 任务清单首批验收与合并；修复合并后 CI 扫描边界

- PR #348（`fix/atomic-task-manifest-20261202`）提交 SHA：`788a48710e14469ed481bf37738d6fc21d9aba14`；已 squash 合并，merge SHA：`c115c893cb82dd9d2c98b02146c33acac4a246a9`。
- PR 完整验收 Run [46882319083](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46882319083)：Node 测试 739/739 通过、Build 成功；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9 E2E 全部成功；秘密输出扫描和 Artifact 上传成功；GitHub 生命周期 E2E、Workbench merge transaction E2E 成功。
- 独立 Branch Preview Run [46882374518](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46882374518)：临时 Pages 部署成功；部署 URL `https://56612088.zhineng-et5.pages.dev`，curl 首次 404 后第二次 HTTP 200；Playwright readiness 连续稳定通过。分支诊断别名 `https://fix-atomic-task-manifest-202.zhineng-et5.pages.dev`。
- PR check：Cloudflare Pages、Workers Build、test-project、branch-preview 均 success。Playwright artifact：`workbench-playwright-46882319083-1`（239296 bytes）。
- 首轮 Run [46882083628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46882083628) 失败的 7 个测试已从原始日志定位：任务清单新增逻辑的测试 harness 未模拟 task_manifest、isolated Workbench tests 缺 codeTaskLoad stub、测试 VM 提取 async 函数时漏掉 async 关键字、路径门禁顺序断言未跟随实际入口。修复后最终 PR Run 全绿；失败 run 不计通过。
- 合并后 main Run [46884195456](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46884195456) 的 739/739 Node 测试和 Build 均成功，但 post-test secret artifact scan 因 push 事件跳过 PR-only Preview/E2E 后，仍把不存在的 test-results / playwright-report / Preview log 作为扫描输入而失败（ENOENT）。这不是秘密泄露或测试失败；本修复 PR 对扫描器输入改为只扫描实际存在的输出，同时始终扫描 GitHub Step Summary，并保留无任何可扫描输出时 fail-closed。
- **第 1 项仍未整体销项：**PR #348 只覆盖 AI 代码编辑任务的 manifest；手动 Workbench 分支任务还没有明确 objective/allowed_paths 的创建与锁定入口，仍需下一批补齐。当前审计状态继续标记为部分完成。

## 2026-12-02 — 第 1 项原子任务拆分：手动 Workbench 任务范围锁定（整改进行中）

- 用户确认手动 Workbench 采用“创建任务前明确目标与允许文件路径；创建后不可扩展；需要增加路径或改变目标时结束旧任务并创建新任务”的边界。
- 本批补齐手动 Workbench 入口：创建临时分支 API 强制要求结构化 task_manifest，校验 base_ref 与真实分支基线一致；任务清单与任务检查点在同一任务记录中持久化。
- 活动分支复用时要求已有任务记录包含清单，并拒绝目标/路径清单变更；旧的无 manifest 活动分支不能继续写入，需先安全丢弃再新建。
- 手动 Workbench 前端在创建分支前收集任务目标和允许路径；默认当前文件路径，允许用户明确输入多个路径；空目标、空路径或超限路径拒绝创建。
- save-file 与 reject-file 均在 GitHub 文件读取/写入前执行任务范围检查；缺少任务记录或 manifest 时 fail-closed。AI 编辑任务继续使用既有 manifest 机制。
- 本记录当前为实现与测试阶段；待同一提交的 Node、Build、四设备 Playwright、秘密扫描、独立 Preview 与 HTTP 200 readiness 全部完成后，再更新最终验收证据。未通过前不合并、不部署生产。

- 首轮 Run 46891231858 的 Node 测试发现 3 个既有 Workbench 拒绝文件单测 harness 未提供新范围检查依赖（codeTaskLoad / manifest helper），导致测试环境 ReferenceError；不是生产路径运行失败。已定位到 tests/workbench-behavior.test.cjs 的 WB-REVIEW-04/05/07，并补齐真实 manifest 依赖及允许路径；同时为 WB-REVIEW-01/03 的保存成功/冲突测试补上任务清单，避免旧测试绕过新门禁。修复后等待同一 PR 新 SHA 的完整 CI。

- 第二轮 Run 46891464358 又暴露了接受测试层的相同隔离依赖缺失：RENAME-REJECT-MERGE-01 的拒绝函数 harness 未提供任务加载/范围校验；并发分支创建和 P2-CHECKPOINT-005 未传入新强制 manifest。已定位到 tests/workbench-acceptance.test.cjs 的通用 runFunction 测试夹具及两个创建场景，正在补齐测试专用依赖和显式 manifest。此轮失败未计通过。

- 第三轮 Run 46891721448 将失败缩小到并发创建测试的 KV/任务记录 mock：新任务清单首次保存成功，但测试夹具在重试时没有模拟持久化任务记录，导致把真实运行中应可读回的 manifest 丢掉。已定位到 ACCEPTANCE IDEMPOTENCY-CONCURRENT-CREATE-01，修正为持久化 task record 的测试夹具；本轮其他新增/既有相关测试通过。等待新 SHA 完整重跑。

- 第四轮 Run 46891873637 只剩 1 个失败：旧的 branch cleanup/orphan recovery 验收测试未携带新必填 manifest，导致测试在进入 KV/分支清理故障注入前即被请求校验拒绝。已定位至 tests/workbench-acceptance.test.cjs 的 cleanup failure 场景，给其补上合法 task_manifest；前几轮的 harness 缺失问题已不再出现。继续以新 SHA 验证。

- 第五轮 Run 46892047058 的日志显示剩余失败集中在多套旧隔离测试 harness：P2-PERM-010、P1-WB2-REVIEW-*、ACCEPTANCE PERMISSION-01、ACCEPTANCE IDEMPOTENCY-01 等。它们抽取生产函数单独执行，却没有提供新加入的任务读取/范围校验依赖；部分创建场景也未传入强制 manifest，幂等重试 mock 未持久化任务记录。已按测试层职责修正三个既有 harness：一般集成夹具显式提供测试 manifest/路径策略；专门创建场景传入有效 manifest 并持久化任务记录。生产策略仍由 TASK-MANIFEST 专项测试验证，不通过宽松 harness 替代。

- 第六轮 Run 46892359985 的唯一失败为 ACCEPTANCE CLEANUP-01：测试在成功丢弃旧分支后创建“下一任务”时仍使用旧 API 参数，未提供新强制 manifest。已定位至该测试最后的 fresh-task create 调用并补齐清单；本轮此前报告的多套 harness 依赖缺失已消除。继续等待新 SHA。

- 进一步审查发现仅锁定 save/reject 路径仍不足以防止绕过：如果有人绕过 Workbench API，直接向 GitHub 临时分支提交任务清单之外的文件，原 merge coordinator 仍可能合并该文件。本批已在合并前读取任务 manifest，并对 compare diff 的 filename 与 previous_filename 双侧强制校验；审核拒绝后重新读取 diff 时再次检查，范围外改动 fail-closed。新增专项静态回归断言；相关隔离测试 harness 补入范围策略 stub。此项修复是第 1 项闭环所必需，不扩大功能范围。

- 第七轮 Run 46893113810 的新失败集中在 WB-MERGE-01/02/03/05/06 的隔离 harness：manifest helper 已加载，但 helper 的 codeVerifyRef 依赖未注入，导致 ReferenceError。已定位为 tests/workbench-behavior.test.cjs 的通用 loadFunction sandbox 缺少 codeVerifyRef；补齐该依赖后重新跑同一完整工作流。生产 Worker 构建未报告错误。

- 进一步收紧测试隔离：Workbench behavior 测试只验证其业务行为，不应把真实 manifest schema helper 再次嵌入每个单测 VM；manifest schema 和路径匹配已有 TASK-MANIFEST 专项真实 helper 测试。已将通用行为 harness 改为使用显式 scope stub，避免把测试 fixture 的 codeVerifyRef 依赖混入无关行为用例；不改变生产逻辑。

- Playwright UI fixture 也需要反映新的手动任务创建契约：旧 fixture 的 branch/current 与 branch/create 响应不带 task_manifest，且没有处理原生 prompt。已在 tests/workbench-ui.spec.cjs 中加入显式测试任务 manifest、分支 API 回传 manifest，以及对目标/路径提示的确定性输入；测试范围允许 README 与两个前端文件，覆盖现有移动端编辑、保存、验证流程。此为 UI 契约适配，未改变产品路径。

- 第八轮 Run 46895397419 的 15 个设备 E2E 失败根因已定位：通用 Playwright dialog handler 在创建任务时正确处理了两次 prompt，但之后仍然截获测试自身的 confirm/dismiss handler，造成“dialog already handled”并使分支状态断言失败。已改为只处理创建任务所需的两个 prompt 后立即解绑；历史回滚重新创建任务时单独安装同一确定性 handler。测试专属 confirm/dismiss 对话框重新由各用例自己控制。

- 第九轮 Run 46896484460 仍失败，日志进一步明确了真正的测试夹具冲突：beforeEach 原本为大多数用例注册了全局自动 accept；新增 openWorkbench handler 与它同时处理同一 prompt，因此出现重复 accept。现已将任务 prompt 处理统一收敛到 beforeEach 单一 handler：先回答创建任务的两个 prompt；对有自定义 dialog 的三个测试，在两个 prompt 后解绑，让各自 dismiss/accept handler 接管后续对话框；其他用例继续由同一 handler 自动处理 confirm。移除了 openWorkbench 的第二套 handler 和回滚用例重复 handler。
