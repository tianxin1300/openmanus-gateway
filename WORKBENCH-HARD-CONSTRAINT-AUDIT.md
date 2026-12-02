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

- 不把本次审计建议当作已实现功能。
- 不把提示词、模型自述、静态存在的函数或 mock 测试当作强制执行证据。
- 不将 skipped、not_run、无证据项目计为通过。
- 不为补齐本文件而引入新框架；优先复用现有 Worker、Durable Object、GitHub Actions、Node 测试和仓库模板。
- 后续代码修改按任务风险选择隔离分支或既有交付分支，先逐项测试验证；合并和部署按用户当前授权及项目门禁执行。

## 13. 审计状态

- 10 项逐项静态审计：已完成初版。
- 历史 Actions 证据抽查：已完成，发现秘密日志泄露；另确认一轮完整测试中的多项 Preview/Playwright/E2E 为 skipped。
- 本次代码整改：未授权，未作为审计交付的一部分。
- 后续整改路线：已定义，全部待执行。
- 生产部署 / main 合并：未执行。


## 2026-12-01 23:09 UTC — 第7项秘密隔离整改进度（PR #319）

- PR [#319](https://github.com/tianxin1300/openmanus-gateway/pull/319) 在临时分支 `hardening/secret-isolation-20261202`，Draft / 未合并。
- 已有最小修复：`workbench-cloudflare-e2e.yml` 中生成的 `WORKER_TEST_TOKEN` 与 `WORKBENCH_E2E_SECRET` 在 export / GITHUB_ENV / 工具暴露前立即 mask；删除将 `WORKBENCH_E2E_SECRET` 写入 Wrangler 明文 `[vars]` 的配置，改为 stdin 传给 `wrangler secret put`。新增 3 个静态回归测试。
- PR run [46764226040](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46764226040)：Node tests、build、四设备 UI E2E、GitHub PR lifecycle E2E success；Workbench merge transaction E2E 因运行期间 main SHA 从 `6924365...` 变化为 `7968759...` 而失败。该失败是并发基线变化，不能作为秘密隔离测试失败，也不能将整条 PR CI 记为通过。
- 同一 PR 的 Cloudflare Workers Build UUID `b5bbf101-da9c-4b55-be75-ccdc0a20c32b` 为 failure，尚未通过 Cloudflare API 取详情/日志；状态未定性。
- **第7项仍判定未完成。** 仍需检查其它 workflow（尤其 `.github/workflows/code-auto-debug-cloudflare-e2e.yml`）以及 stdout、stderr、JSON、异常、summary、artifact、PR 等输出面；需要唯一 canary 的端到端扫描、失败阻断、cleanup 证明和真实隔离 E2E。


### PR #319 Cloudflare Preview Build 复核（2026-12-01 23:12 UTC）

- Build `b5bbf101-da9c-4b55-be75-ccdc0a20c32b`：Cloudflare API `stopped/cancelled`；build command `npm run build` success，deploy command `npx wrangler preview` 在 deploying 阶段结束。
- 元数据 branch/SHA 为 `e2e-workbench-merge-46764226040-1-base` / `490b1e16ae1f9df24a41b98ec7b639c24e1eea6e`。同一 PR Workbench merge E2E 在 23:02:16 记录 disposable merge + cleanup 完成；Cloudflare build 在 23:02:06 创建、23:02:19 开始 deploying、23:02:40 停止。高度吻合 E2E 临时分支清理导致 Preview build 被取消；没有 Cloudflare 提供的取消者审计记录。
- 该 Cloudflare 红叉不代表秘密隔离代码编译失败。PR #319 仍 Draft，#7 未完成：静态测试并不能替代 canary 全输出面扫描与真实隔离 E2E。


### 2026-12-01 23:14 UTC — Preview fixture token mask 顺序缺口

- 全仓 workflow 扫描发现 `.github/workflows/deploy-worker-preview.yml` 原先将 `goodToken` / `otherToken` 写入 KV 与 `GITHUB_ENV` 后才执行 `add-mask`，属于实际秘密暴露顺序缺口。
- PR #319 已扩围将 mask 移至 token 生成后、首次 KV 写入与环境持久化前，并新增静态回归测试。
- `.github/workflows/code-auto-debug-cloudflare-e2e.yml` 的 `WORKER_TEST_TOKEN` / `BOOTSTRAP_SECRET` 已确认在 GITHUB_ENV 前 mask；Wrangler secret 使用 stdin 注入。此项仅为静态核对，不构成全输出面 canary 验证。
- 新 PR #319 head 的 run [46767869132](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46767869132) Node tests/build success，剩余 E2E 尚未终结。第7项仍保持未完成。


## 2026-12-02 00:14 UTC — PR #319 完整 CI 重验与秘密隔离状态

- PR [#319](https://github.com/tianxin1300/openmanus-gateway/pull/319) 当前 head `c2ca08a668959e482bb7911da3b1e853d0fee63d`。test-project run [46767869132](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46767869132) 已完成且 job success：Node tests、Build checks、独立 Pages Preview HTTP 验证、Chromium iPhone 14、WebKit iPhone 14 / iPhone 13 Pro / iPad 9、GitHub PR lifecycle E2E、Workbench merge transaction E2E 均 success；不再沿用前一次 run 的 pending/skipped 状态。
- Workbench merge transaction 原始日志证明：临时目标分支合并成功、双 parent/文件树/历史记录校验成功；CAS 并发冲突被拒绝且竞争提交未被覆盖；main SHA 未变化，临时 refs 已清理。
- Cloudflare Pages PR Preview 成功；Cloudflare Workers PR Preview 评论记录该 head 已部署到独立 preview URL（非生产服务）。这不等于生产部署，也不代替 workflow_dispatch 的真实 Cloudflare runtime E2E。
- 已复核 main 的 `.github/workflows/code-auto-debug-cloudflare-e2e.yml`：`WORKER_TEST_TOKEN` 与 `BOOTSTRAP_SECRET` 在写入 GITHUB_ENV 前 mask；Wrangler secret 经 stdin 注入。已复核 PR #319 分支的 `deploy-worker-preview.yml`：`goodToken` / `otherToken` 在 KV 写入及 GITHUB_ENV 前 mask。以上仍是静态路径核对，不是完整 canary 输出面扫描。
- **第7项仍未完成、PR #319 仍 Draft 未合并**：缺唯一随机 canary 对 stdout/stderr/JSON/异常/step summary/artifact/PR 输出面的自动扫描与失败阻断证据；缺 workflow_dispatch 触发的真实 Cloudflare Worker + KV + Durable Object runtime E2E 与资源清理证据。
- PR #324 的旧 test-project run [46767504337](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46767504337) 结论为 cancelled，不能算通过；本次文档更新后须以新 head 的检查结果重新验收。
- 用户已澄清：先前复制粘贴带入的“PR #69 不动 / 不做生产部署”不是本轮约束，不应继续作为项目硬边界；是否修改 PR 或部署须按具体任务授权、风险和验证结果决定。此前审计文档中对应两条固定禁令已删除，保留先验证、再按需操作的正常门槛。

## 2026-12-02 02:10 UTC — PR #319 随机 canary 输出面与真实运行验证进展

- PR #319 当前 head：`547539b8ed5571b409454692eb5aa87003416473`，仍为 Draft、未合并；本轮没有生产部署，也没有修改 `worker.js`。
- 每次隔离运行生成唯一高熵 canary；在注册 mask 后才 export。WorkBench 的 `WORKBENCH_E2E_SECRET` 与 Code Auto Debug 的 `BOOTSTRAP_SECRET` 直接使用该 canary，使它同时是真实隔离 Worker 的认证凭据，而非只存在于测试 fixture 的标记。
- 新增扫描器对捕获的 npm/E2E stdout+stderr、Step Summary、Playwright/preview artifacts、`/tmp/pages-preview-deploy.log` 和 PR title/body 发布前检查。Wrangler `secret put` 输出先写隔离日志文件，扫描通过后才允许打印；secret 值经 stdin 传递，不写入明文 vars。
- 随机 canary 测试 fixture 覆盖 stdout、stderr、JSON、异常、summary、artifact、PR 输出；扫描器只报告命中文件路径/数量，不回显匹配内容。测试项目 workflow 的一次完整输出扫描在 run [46788315488](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46788315488) 扫描 208 个文件后通过，Artifact 上传通过。该 run 后续因分支继续提交而取消，不能算完整设备验收。
- Workbench workflow 加入有意注入 canary 的失败探针：扫描器必须拒绝；探针步骤按预期失败，`if: always()` cleanup 必须成功，最终断言 fixture 已删除。run [46788644810](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46788644810) 的 110/110 Worker/KV/DO runtime matrix、canary rejection 和 cleanup 证明均通过。
- Code Auto Debug 真实隔离 E2E run [46790995940](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46790995940) 成功：Worker bootstrap、主页 chat/Agent handoff、项目全景生成、注入 `frontend/devrun.js` 幂等缺陷、真实 OpenRouter 修复、验证重跑、Workbench editor save/Run/Verify/discard 与资源清理均完成；实际 bootstrap canary 未出现在捕获的 E2E 输出中。
- 期间定位并修正的测试/环境问题：`.mjs` scanner 改用 ESM import；Cloudflare Preview 的重复 deploy 移除；Pages mobile tests 每次导航先等待真实应用标记，避免把 Cloudflare “Nothing is here yet” 占位页误判为应用；WorkBench runtime readiness 现检查真实 KV put/get/delete、通用 E2E DO 和业务真实使用的 `workbench:<repo>` DO；branch-state 断言轮询 KV 可见性；Cloudflare edge/bootstrap/chat/project-context transient 404 有界重试至 120 秒。
- 当前 head 的完整 `test-project` run [46792162282](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46792162282)：Node tests、Build、Pages Preview deploy/readiness 已通过，Chromium iPhone 14 E2E 正在运行；WebKit iPhone 14、iPhone 13 Pro、iPad 9、最终 artifact scan/upload、GitHub lifecycle、Workbench merge transaction 尚未终结。当前 head 的 Workbench 与 Code Auto Debug runtime reruns 也已排队/运行。
- **第7项仍保持 OPEN。** 已有真实 canary 认证凭据、失败阻断、cleanup、Workbench 110/110 与 Code Auto Debug 真实修复证据；仍须等待当前 head 全部 workflow 终结，并复核剩余输出面。GitHub Actions 已实时输出且未经过捕获包装的 stdout 无法事后撤回；对此只能最小化输出并依赖平台 mask，不能声称扫描了所有已流出的 Actions 日志。



## 2026-12-02 02:30 UTC — PR #319 真实运行证据复核

- 当前 PR [#319](https://github.com/tianxin1300/openmanus-gateway/pull/319) 仍为 Open / Draft，head `b34b73399ce5fea2b82f26e566dc48391841e5fc`，未合并。
- 最新 head 的 test-project run [46794694806](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794694806) 仍在执行；Node tests、Build、Pages preview/readiness、Chromium iPhone 14、WebKit iPhone 14 已 success；WebKit iPhone 13 Pro 进行中，iPad 9、输出扫描/Artifact、GitHub lifecycle、Workbench merge E2E 尚未执行完成。不得提前记为全量通过。
- 同一 head 的 branch preview run [46794767710](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794767710) success。
- 真实 Workbench Cloudflare E2E run [46794538131](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794538131) 失败原因已由日志确认：Cloudflare KV 写入 HTTP 429 / error 10048，账户当天免费操作额度已达上限；隔离资源 cleanup success，canary probe 因 provision 未成功而 skipped。此结果是外部配额阻断，不是代码通过，也不能计入真实 canary 闭环成功。
- 真实 Code Auto Debug run [46794541437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794541437) 失败原因已由日志确认：真实模型修复流程和隔离 Worker 部署成功，任务验证成功并进入 awaiting_approval；随后其任务分支 Pages Preview 部署阶段 Cloudflare 返回 `Failed to publish your Function. Got error: Unknown internal error occurred.`，HTTP 验证被跳过，E2E 因 preview conclusion=failure 正确阻断。临时 Worker 与 Durable Objects cleanup success。该证据指向 Cloudflare Pages Functions 发布的外部内部错误；没有依据修改业务代码或重复提交同一修复。
- 本轮未合并 PR #319、未改 main、未触发生产部署。第7项仍未达到全输出面 canary 与真实失败阻断/清理完整验收；其他九项也不能因本轮 secret PR 而改记完成。


## 2026-12-02 02:34 UTC — PR #319 当前 head 完整 CI 结果更正

- 当前 head 仍为 `b34b73399ce5fea2b82f26e566dc48391841e5fc`；PR #319 Open / Draft，未合并。
- 最新 test-project run [46794694806](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794694806) 已完成，job conclusion 为 **success**。
- 当前 head 已通过：Node tests、Build checks、独立 Pages Preview 部署与 readiness；Chromium iPhone 14、WebKit iPhone 14、WebKit iPhone 13 Pro、WebKit iPad 9th generation 四设备 Playwright；Playwright 输出/summary/preview logs secret scan；Artifact 上传（Artifact ID `15563997096`）；GitHub branch/PR lifecycle E2E；Workbench merge transaction GitHub API E2E。
- 原始 job log 显示 Workbench UI E2E 的 iPad 9 WebKit 子套件 33/33 passed。Workbench merge transaction E2E 最终 success；该步骤对真实 GitHub API 的 disposable refs/merge/CAS conflict 路径执行验证，并在 finally 清理临时 refs、核对 main SHA 未变化。
- 同一 head 的 branch preview run [46794767710](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794767710) success。
- **第7项仍 OPEN，不得合并 PR #319 或标记完成。** 当前 head 尚无成功的真实 Cloudflare Workbench 110-case runtime rerun，也尚无成功的当前-head Code Auto Debug Cloudflare runtime rerun。WorkBench 前次真实运行 [46794538131](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794538131) 被 Cloudflare KV HTTP 429 / error 10048 当日额度耗尽阻断，cleanup 成功、canary probe skipped；Code Auto Debug 前次真实运行 [46794541437](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794541437) 在任务分支 Pages Functions 发布时收到 Cloudflare `Unknown internal error occurred`，HTTP 验证 skipped，临时 Worker/DO cleanup 成功。两项均不能记通过，也没有证据支持修改业务代码。
- 本轮没有修改 main、没有合并 PR #319、没有生产部署、没有修改 `worker.js`。
- PR #324 文档分支当前 head `08639b46151023aafd27ea1cba40be2083ee28d9` 的 test-project run [46795746336](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46795746336) 在本次查询时仍 in_progress；其 branch preview run [46795774344](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46795774344) 的部署步骤失败，日志为 Cloudflare API HTTP 503 `no healthy upstream`，curl/Playwright readiness 因未取得 deployment URL 而 skipped。该失败发生在部署调用，不是 Node tests/Build 失败；不得将本轮文档 PR 的最新 head 记为完整通过。
- 证据边界：捕获并扫描的输出与 Artifact 已验证；不能声称扫描了所有未被捕获包装、已实时流出的 Actions stdout。第7项的剩余真实 Cloudflare 运行与全输出面边界仍须在验收结论中明确列出。


## 2026-12-02 02:38 UTC — PR #319 与最新 main 的集成基线核对

- GitHub PR 元数据确认 PR #319 base SHA 为 `6924365321b0c630ca5635408c4e723c8b849743`，而当前 main 已前进到 `796875966c049e8ad1b7c0e34f33389445e03123`。
- `compare_commits(main...PR319 head)` 显示 PR head 相对当前 main 为 ahead 77 / behind 2；落后的两个 main 提交分别为 PR #314 合并提交 `d106010978df0667327077f36f098dff29e9d2ff`（Cron Issue Agent Git Blob 上下文修复）和随后诊断提交 `7968759`。
- PR #319 修改文件清单包含 `.github/scripts/issue-agent.mjs` 与 `tests/code-mode-providers.test.cjs`；PR #314 的 main 改动也涉及这两个文件。PR #319 分支当前 `.github/scripts/issue-agent.mjs` 仍显示旧 Contents API 读取实现，而 main 已使用 Git Tree blob SHA / Git Blob API 读取大文件。
- 这是必须处理的集成基线差异：PR #319 的 Run [46794694806](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46794694806) success 只证明其旧 base 上的测试通过，不能代替将最新 main 的 #314 修复与 PR #319 秘密隔离改动集成后的测试。
- PR #319 当前仍 mergeable=true，但不可仅凭 mergeable 认定语义无冲突或合并后功能无回归。下一步须先把最新 main 两个提交纳入隔离分支并解决 `.github/scripts/issue-agent.mjs`、测试文件的真实合并差异，再重跑完整 CI；在此之前不合并 PR #319。
- 本轮未修改 PR #319、未改 main、未合并、未部署生产。
