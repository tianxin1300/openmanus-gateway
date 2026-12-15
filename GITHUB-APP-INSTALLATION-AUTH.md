# GitHub App 安装授权与多仓库调度

> 当前状态（2026-12-16）：GitHub App `openmanus-gateway-app` 已安装并由用户完成 iPad 实机跳转验证；回跳后状态恢复、仓库列表展示和多仓库切换仍在本轮修复与线上验收中。

## 1. GitHub App 注册表单

App 准确名称：**openmanus-gateway-app**。对应 GitHub App URL slug：`openmanus-gateway-app`。Worker 配置中的 `GITHUB_APP_SLUG` 必须填这个 slug。

| 字段 | 填写值 |
|---|---|
| Homepage URL | `https://zhineng-et5.pages.dev` |
| Callback URL | `https://openmanus-gateway.tianxinyuan881.workers.dev/api/github/app/callback` |
| Setup URL | 留空；启用安装时 OAuth 授权后，GitHub 不提供 Setup URL |
| Where can this GitHub App be installed? | Any account |
| Request user authorization (OAuth) during installation | **启用** |
| Webhook active | 关闭；不订阅事件 |

### Repository permissions

只设置以下权限：

- **Actions: Read and write** — 读取 workflow inventory 并触发固定的受控 Relay。
- **Contents: Read-only** — 核对受信 Relay workflow 的精确 Git blob SHA；不允许 App 写入仓库内容。
- **Metadata: Read-only** — GitHub 默认必需权限。

其他 Repository / Organization / Account permissions 全部保持 No access。不要增加 Contents write、Administration 或任何与本流程无关的权限。

启用 “Request user authorization (OAuth) during installation” 后，用户安装 App 时会走 GitHub App OAuth 授权并回到上面的 Callback URL。该流程不是传统 GitHub OAuth App；Client ID/Client Secret 是 GitHub App 自己的凭据。GitHub 官方说明：启用该选项后 Setup URL 不可用，回调地址用于用户授权完成后的跳转。<https://docs.github.com/en/apps/maintaining-github-apps/modifying-a-github-app-registration>

## 2. Cloudflare Worker 配置

在 Cloudflare **Worker `openmanus-gateway`**（不是 `my-github-mcp`）配置：

**Variables**
- `GITHUB_APP_ID` — GitHub App settings 页面中的 App ID（不是 Client ID）。
- `GITHUB_APP_SLUG` — `openmanus-gateway-app`。
- `GITHUB_APP_CLIENT_ID` — GitHub App Client ID。
- `GITHUB_APP_FRONTEND_URL` — 可选；默认 `https://zhineng-et5.pages.dev`。

**Secrets**
- `GITHUB_APP_CLIENT_SECRET` — GitHub App Client Secret。
- `GITHUB_APP_PRIVATE_KEY` — GitHub App 生成的完整 PEM 私钥内容。

私钥和 Client Secret 只在 Cloudflare Dashboard 中配置，不要发到聊天、Issue、PR、仓库文件或日志。不要把它们发给我。

**保持不变：**
- 现有 Worker 绑定的 `GITHUB_TOKEN` plain_text 不读取、不轮换、不迁移、不覆盖。
- `MCP_DISPATCH_TOKEN` 仍留在独立的 `my-github-mcp` Worker Secret 中。
- 使用 `openmanus-gateway` 已有的 `KV` 绑定和 `github:app:` 前缀，不新建 KV、不更改现有绑定。

## 3. 授权与运行流程

1. 用户必须先登录聚合体；后端生成 256-bit 随机 `state`，存入 KV，10 分钟过期且只能使用一次，并绑定当前产品用户。
2. 前端跳转 GitHub App installation 页面。GitHub 完成安装和用户 OAuth 授权后回调本 Worker。
3. 后端交换 OAuth code，读取 GitHub 当前用户身份，并调用 `GET /user/installations`，确认该用户确实有权访问属于本 App 的 Installation。若回调包含 `installation_id`，必须在用户可访问列表中精确匹配；若未包含，则仅在该 GitHub 用户对本 App 恰好只有一个 Installation 时自动选择，多个 Installation 返回 409，不猜测、不自动挑选。**绝不只信任 URL 中的 installation_id。**
4. 后端用 App JWT 获取 Installation Token；Installation Token 不持久化。OAuth user access token 只用于回调身份/Installation 归属验证，验证后即丢弃，不保存。
5. 仓库列表由 GitHub 当前 Installation API 返回。若 Installation 明确只授权一个仓库，回调自动将该唯一仓库作为初始产品选择；若授权多个仓库，则保持产品选择为空，必须由用户在产品界面明确勾选并保存。用户选择另存于服务端 KV；不能仅靠 localStorage 或前端传参授权。
6. 每个产品用户当前只绑定一个 GitHub App Installation；每次读取列表、保存选择和触发 workflow，服务端重新验证 installation、账户、仓库当前访问范围和用户已保存选择。撤销、失效、未选中或超出安装范围全部 Default Deny。
7. 当前“运行验证”入口只触发仓库默认分支上的 `verify-project.yml`，固定先调用 `controlled-workflow-dispatch-relay.yml`；前端不能指定任意 workflow 或任意 ref。

## 4. 受控 Relay 的跨仓库前置条件

后端不再维护仓库名称白名单。是否可执行由 GitHub App 当前 Installation 授权、产品用户服务端选择、受信 Relay 内容和 workflow active 状态共同决定。

为了防止在其他仓库触发同名恶意 workflow，后端会核对 Relay 文件的 Git blob SHA：

`a5e874c776c5a66084166403b812dd1f11d868bc`

因此，除 `tianxin1300/openmanus-gateway` 外的目标仓库，还必须在其默认分支包含**完全相同内容**的：

`/.github/workflows/controlled-workflow-dispatch-relay.yml`

并启用 `/.github/workflows/verify-project.yml`。缺文件、停用或内容 SHA 不匹配都会拒绝执行。当前 GitHub App 只有 Contents read-only，不会擅自向其他仓库写入 Relay 文件；需先把受信 Relay 文件复制到该仓库一次。之后切换已授权仓库不需要修改产品代码或重新部署。

Relay 自身使用该仓库 Actions Job 自动生成的短时 `github.token`（仅 Actions write）触发同仓库 `verify-project.yml`。这不是 Cloudflare Worker 中现有的全局 `GITHUB_TOKEN`，也不用于用户身份验证；不需要在每个仓库另配 `DISPATCH_TOKEN` Secret。

## 5. 验收边界

- 已实现：GitHub App OAuth 安装回调、产品用户 state 绑定、用户 Installation 归属验证、Installation Token、动态仓库读取、服务端仓库选择、实时撤销检查、固定 Relay + 内容 SHA 校验、默认分支验证调度 UI。
- 本轮修复：回跳时识别 `github_app=connected`，主动重读状态并处理 KV 跨区域传播延迟；成功后展开仓库面板并清除一次性 URL 标记；状态查询失败会显示原因且不清除产品登录 Token。只有一个 Installation 仓库时自动预选该仓库；多个仓库仍要求用户明确选择。
- 当前未完成：本轮修改的自动化测试、生产 Worker/Pages 部署、真实回跳状态与仓库列表实机复验、多仓库切换实机验收，以及跨仓库真实 workflow_dispatch 与目标 Run ID/结果回读。
- 在 App 和凭据配置前，不得报告真实多仓库授权、切换、线上调度或 E2E 已通过。
- 当前 Relay dispatch 兼容 GitHub REST API 的 HTTP 200（返回 workflow_run_id）和历史 HTTP 204；目标 workflow 的运行结果必须另行回读确认。



## 6. 平板连接按钮触摸验收

- GitHub 连接入口使用原生 HTML `<button type="button">`，固定 DOM id 为 `om-github-connect`。
- 触摸样式必须包含 `-webkit-user-select: none`、`user-select: none`、`touch-action: manipulation`，iPad 触摸目标最小高度 44px。
- 同一激活处理器绑定 `click` 与非 passive 的 `touchend`；`touchend` 阻止文本长按选择，并抑制随后可能出现的合成 click，避免一次触摸发出两次连接请求。
- 触摸后立即显示“正在连接 GitHub…”并设置 `aria-busy`，失败时显示错误并恢复按钮。
- 自动化源码契约测试：`tests/github-app-touch-target.test.cjs`。
- **物理 iPad 录屏仍须在真实设备上完成**；自动化测试或桌面触摸模拟不能替代真实平板录屏。录屏需显示点击前、触摸按下反馈、点击后状态提示或 GitHub 跳转，并能看清没有蓝色选字控点。
