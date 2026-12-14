# GPT 项目接手入口（所有对话必读）

> 本文件是聚合体仓库的统一入口。任何 GPT / ChatGPT 新对话、分支执行 Agent 或自动化协作者，在对 `tianxin1300/openmanus-gateway` 开始分析、编码、测试、审计或调度前，必须先读取本文件，再按下列顺序读取权威资料。不要要求用户重复提供仓库中已经记录的连接器、权限、工作流、令牌 Secret 名称或历史决策。

## 1. 权威读取顺序

1. `GPT-START-HERE.md`（本文件）：入口、优先级和必读清单。
2. `PROJECT-MEMORY.md`：长期协作规则、Connector → Relay → Actions 操作链、跨对话认知与历史决策。
3. `DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md`：当前开发边界、测试分层、安装冻结 / Build 禁用 / Preview 独立规则。
4. `ACCEPTANCE.md`：验收记录、精确 SHA、Run / Job 证据和未核销项。
5. 本任务对应的专题文档，例如 `WORKBENCH-HARD-CONSTRAINT-AUDIT.md`、`AGENTOS-COGNITIVE-ARCHITECTURE.md`、`CORE-CAPABILITY-ARCHITECTURE.md`。
6. 涉及 Cloudflare Actions 凭据时，必须读取 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md`。

如历史交接、旧摘要与当前 main / PR / 新鲜 Actions 证据冲突，以当前仓库代码和最新可验证证据为准；权威文档负责记录规则，不可替代真实运行证据。

## 2. GitHub Connector 与 Actions 调度

- GitHub Connector 是 ChatGPT 连接器，不是仓库 workflow。使用当前对话已连接的 GitHub Connector 读取仓库、PR、分支、评论和 Actions；实际权限以当前连接器授权范围为准。
- 本项目已建立受控 Workflow Relay：`.github/workflows/controlled-workflow-dispatch-relay.yml`。
- 已验证的调度入口是 PR **#77**。助手应通过 Connector 在 PR #77 创建顶层评论，按仓库规则使用 `/dispatch {"workflow":"目标workflow.yml","ref":"目标分支","inputs":{}}`；不要求用户代发评论。
- 必须确认目标 workflow 在 Relay 白名单中，再创建评论；记录 comment ID，核对 Relay Run、Relay 日志中的校验和 GitHub API HTTP 204，再核对目标 Run 的 event、ref、完整 head SHA。评论创建成功不等于 workflow 已启动。
- 第一条调度评论是否已处理未查清前，不得重复发评论。失败必须读取完整 Job / Step 日志并定位根因。
- 若当前对话没有 Connector 写操作能力，先明确指出实际工具错误或权限边界；不得凭记忆声称项目没有 Relay，也不得要求用户重复解释已写入仓库的流程。

## 3. Cloudflare 凭据与授权

- Cloudflare Actions 授权事实、Secret 名称、使用工作流、作用边界和安全要求，统一见 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md`。
- Token 明文只能保存在 GitHub Actions Secrets；不得写入源码、Markdown、Issue、PR 评论、日志、模型上下文或提交历史。
- 不得要求用户再次提供已经登记的 Secret 名称或重复说明 Cloudflare 已授权事实。若真实运行显示缺少 Secret / 权限，再依据具体日志说明缺失项。
- GPT 对话和 GitHub Connector 不应尝试读取或输出 Secret 明文；GitHub Secrets API 的不可读性不等于 Secret 未配置。

## 4. 当前执行硬边界

- 先核对当前 main、目标 PR 的 base/head、完整 SHA、历史验收记录和最新 Actions 证据；不要沿用过期摘要。
- 安装冻结只禁止安装和新增依赖，不是全项目只读；Build 当前独立禁用，不得执行 `npm run build` 或触发会运行 Build 的流程。
- L1 / L2 / 静态检查可推进，不得被 L3 / L4 环境阻塞；各层状态必须区分 PASS、FAIL、SKIPPED、BLOCKED、NOT RUN、NOT_REQUIRED。
- 隔离 Preview 与生产部署分开；生产部署需要单独明确授权。
- 仅在确实需要用户决策、授权或遇到无法绕过的真实阻塞时暂停。不要重复查询同一个旧 Run，不要空转。
- 工作方式：优先复用现有分支、PR、提交和测试成果；只有证明没有可复用工作项时才创建新分支/PR。完成最新 main、全部相关分支/PR、差异和精确 SHA 验证后，及时回收并整合已验证的独有成果，不得因历史 Draft/冻结标签将其搁置，也不得重复堆积同类 PR。
- 合并与部署：mainline 整合按当前用户指令、PR 检查和仓库门禁推进；生产部署、生产配置/资源变更分别遵守各自明确授权与安全门禁。不得把某个历史任务的“暂不合并/暂不部署”扩大成全项目长期禁令，也不得把 Preview 当成生产部署。
- 文件范围：不改与当前任务无关的文件或工作流。`worker.js` 可在既定路线和真实缺口范围内做最小必要修改并补齐测试；不得无依据整文件覆盖或重写 AgentOS 核心/精密状态机。任何仍有效的具体冻结项必须核实其当前范围和证据。
- 已有实现和验收通过的事项先查证、去重；测试通过后按授权及时合并并更新权威记录，不围绕已完成事项重复打转。

## 5. 文档维护规则

本文件是所有 GPT 对话的仓库入口。改变长期执行规则、权限边界、连接器调度方式或权威文件优先级时，必须同步更新本文件及对应专题文档，并记录变更 SHA / PR。不得只在聊天里约定而不落仓库。
