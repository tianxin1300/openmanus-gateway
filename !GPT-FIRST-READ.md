# GPT / Agent 必须首先读取此文件

> **本文件是仓库根目录按文件名排序的首个普通文件。任何 GPT、ChatGPT、Manus、Agent 或自动化协作者，开始任何仓库工作前必须先读本文件。不得跳过，不得凭聊天记忆或旧摘要代替。**

## 每次任务的第一优先入口

1. **GitHub Connector**：使用当前会话真实可用的 GitHub Connector 工具，先读取当前 `main`、本文件指向的权威文档和实时仓库证据。不得猜工具能力，不得要求用户重复提供已有仓库配置。
2. **Actions Relay**：优先使用 `.github/workflows/controlled-workflow-dispatch-relay.yml` 的直接 `workflow_dispatch`。Relay workflow ref 为 `main`，输入为 `target_workflow`、`target_ref`、`target_inputs`。执行后核对 Relay Run/Job 的 HTTP 204，以及目标 Run 的 event、ref、完整 SHA 和结果。
3. **PR #77**：仅为 Legacy / fallback 的 `issue_comment` 路径，不是默认入口，也不是唯一入口。不得再把 PR #77 当作首选调度方案。
4. **Cloudflare 配置核对入口**：GitHub 仓库 **Settings → Secrets and variables → Actions → Variables**。先核对现有 Cloudflare 相关变量名称、用途及 workflow 引用；同时读取 `CLOUDFLARE-ACTIONS-AUTHORIZATION.md` 核对 Secrets 中敏感凭据的名称与注入方式。
5. **凭据安全**：Cloudflare API Token 明文只能放在 GitHub Actions **Secrets**，不得放入 Variables、源码、Markdown、Issue、PR 评论或日志。不得尝试读取、回显或索取 Token 明文。API 无法读取 Secret 值不等于 Secret 未配置。
6. **禁止混淆**：当前会话 GitHub Connector、仓库自建 MCP endpoint、GitHub Actions Relay 是三个不同资产。必须分别按当前真实工具 schema 和仓库证据核实，不得混为一谈。

## 必须继续读取的仓库权威入口

按顺序读取：

1. `GPT-START-HERE.md`
2. `AGENTS.md`
3. `BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md`
4. `GITHUB-CONNECTOR-OPERATING-CONTRACT.md`
5. `CLOUDFLARE-ACTIONS-AUTHORIZATION.md)
6. `AGENT-CONTINUITY-AND-HANDOFF.md`
7. `PROJECT-MEMORY.md` 与 `ACCEPTANCE.md`
8. 本任务涉及的代码、测试、分支、PR、提交差异和最新精确 SHA Actions 证据。

## 仓库首页与后续操作

- [README.md](./README.md) 是仓库首页导航，已包含本置顶入口的说明。
- [GPT-START-HERE.md](./GPT-START-HERE.md) 是 GPT 接手流程。
- [AGENTS.md](./AGENTS.md) 是所有工程 Agent 的共同契约。
- 每次开始工作，先刷新 main SHA，再按核销政策检查全部分支、PR、提交和已有实现，先复用/回收成果，禁止重复修复和无依据新建分支。
- 生产部署、生产配置变更、破坏性远程操作和核心架构变更，仍须本次明确授权。

**如果 GPT 只记住一个仓库文件，必须先记住并读取本文件。不得把本文件当成普通说明或可选文档。**
