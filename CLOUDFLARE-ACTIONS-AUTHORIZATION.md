# Cloudflare Actions 授权与凭据登记

> 本文件是聚合体仓库中 Cloudflare GitHub Actions 授权的权威说明。它登记授权事实、Secret 名称和调用边界；**不保存、不请求、不展示任何 Token 明文**。

## 授权状态

- 仓库：`tianxin1300/openmanus-gateway`
- 用户已明确确认：GitHub Actions 已获授权使用 Cloudflare API Token 与 Account ID Secrets，Cloudflare 构建权限已授权。
- 凭据位置：GitHub 仓库 → Settings → Secrets and variables → Actions。
- GitHub Actions 在需要的步骤中通过 `secrets.*` 注入；Connector / GPT 对话无需也不应读取 Secret 明文。
- 当前仓库代码引用以下 Secret 名称：
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`
- GitHub Actions Secret 的值不可通过普通仓库内容读取接口回显；不能因无法读取明文而推断 Secret 不存在。只有真实 workflow 日志明确报缺失、鉴权失败或权限不足时，才将对应项判为运行阻塞。

## 已核对的工作流使用点

| Workflow | Cloudflare 操作 | Secret 注入 |
|---|---|---|
| `.github/workflows/deploy-project.yml` | Wrangler Pages deploy，Pages project `zhineng`，目标固定为 `main` | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` |
| `.github/workflows/deploy-worker.yml` | Wrangler deploy，配置 `wrangler.toml`，Worker `openmanus-gateway` | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` |
| `.github/workflows/deploy-branch-preview.yml` | 临时分支 Pages Preview，curl HTTP 200 + Playwright readiness | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` |
| `.github/workflows/workbench-cloudflare-e2e.yml` | 隔离 Worker / KV / Durable Object E2E 与清理 | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` |

以上是本次仓库代码核对到的引用点，不代表每个 workflow 在当前开关状态下都可执行；仍须逐项检查 workflow 条件、全局变量和实际 Run。

## 权限与安全边界

- Cloudflare API Token 必须使用完成相应工作流所需的最小权限；不得将它与 Cloudflare Global API Key 混为一谈。
- Account ID 是标识信息，不是 Token；两者分别通过对应 Secret 注入。
- Token 不得出现在源码、配置文件、Markdown、Issue、PR 评论、命令行参数、Actions Summary、artifact、测试快照或日志中。
- 禁止输出完整环境变量、Authorization Header、请求头或 Wrangler 配置对象。
- 临时测试 Token 必须在输出前注册 GitHub Actions mask，并经 secret-canary 扫描；清理步骤必须在失败路径执行。
- 不得在聊天中索取或粘贴 Token 明文。若需轮换，应由仓库所有者在 GitHub Secrets 中更新，不在仓库提交变更值。

## 执行规则

1. 开始 Cloudflare 相关任务前，GPT 必须先读取本文件和 `GPT-START-HERE.md`。
2. 先核对目标 workflow 的当前版本、触发条件、全局安装冻结变量和所需 Secret 引用。
3. 运行前明确区分 Pages Preview、隔离 Worker E2E、生产 Pages / Worker 部署；生产部署必须单独获得用户明确授权。
4. 失败时读取完整 Job / Step 日志，按 Secret 缺失、Token 权限不足、账户 / 资源错误、workflow 条件跳过、代码错误分别归因；不得仅凭旧记忆要求用户重新提供凭据。
5. 任何权限或 Secret 名称变更，都必须同步更新本文件并通过 PR 记录；绝不提交 Secret 值。

## 核验基线

本文件依据仓库现有文档中的授权声明，以及上述 workflow 对 `secrets.CLOUDFLARE_API_TOKEN` / `secrets.CLOUDFLARE_ACCOUNT_ID` 的实际引用建立。若未来工作流引用变化，以当前代码复核并更新此表。
