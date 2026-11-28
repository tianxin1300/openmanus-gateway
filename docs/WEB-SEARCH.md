# 聚合体统一 web_search（SearXNG）

## 工具边界

- MCP Server：`POST /api/mcp`，`tools/list` 只公开 `web_search`，`tools/call` 只接受 `web_search`。
- 聊天模式接口：`POST /api/chat/tool/search`。
- Agent 模式接口：`POST /api/agent/tool/search`（Dify OpenAPI 的 `operationId: web_search`）。
- 三个入口都调用 Worker 内部同一个 `webSearchEvidence()`，没有第二搜索池或供应商回退。
- 旧的 `/api/connectors/search/execute` 明确返回 HTTP 403，不再调用 DuckDuckGo / Wikipedia 搜索。
- `/api/connectors/run` 对所有 `web: true` 的非白名单搜索连接器返回 HTTP 403，避免通过连接器面板绕过 SearXNG。非搜索类连接器不在本次范围内。
- MCP 调用必须提供聚合体登录令牌；不使用匿名/默认 Agent 用户放行。
- MCP 不公开文件读取、写入、删除、更新等工具。证据文件由服务端固定逻辑自动写入，不接受模型提供的仓库、分支或文件路径。

## 白名单

工具白名单在代码中固定为 `web_search`；接口白名单固定为：

- `/api/mcp`
- `/api/chat/tool/search`
- `/api/agent/tool/search`

SearXNG 服务端点还需通过 Worker 的精确 Origin 白名单。传入任意搜索 URL、其他 Host、HTTP、带凭据 URL、非 `/search` 路径都会被拒绝。没有通用 URL 参数可供调用者指定搜索后端。

## Worker 配置

在**非生产 Worker Preview 环境**配置以下变量后，才能做真实 SearXNG Preview 验收：

| 变量 | 示例 / 要求 |
|---|---|
| `SEARXNG_URL` | `https://searxng.example.net/search`，必须是 HTTPS 的 SearXNG 搜索接口，并在 SearXNG 配置中启用 JSON 输出格式 |
| `WEB_SEARCH_ALLOWED_ORIGINS` | `https://searxng.example.net`，逗号分隔的精确 Origin 白名单，不支持通配符 |
| `GH_PAT` | 现有 GitHub 写入令牌，需能向证据仓库写入 Contents |
| `CODE_REPOS` | 必须包含 `tianxin1300/openmanus-gateway` |

缺少 SearXNG 地址或 Origin 白名单时，搜索失败关闭；不回退 Tavily、Exa、Serper、Brave、DuckDuckGo 或 Wikipedia。证据仓库不在 `CODE_REPOS` 白名单、GitHub 写入失败或证据分支不存在时，搜索结果不会返回给模型。

## 证据写入

> **公开可见性提醒：** 当前证据分支位于公开仓库 `tianxin1300/openmanus-gateway`。搜索查询词、原始结果元数据和抓取的原文都会对公众可见。不要用它搜索或记录个人隐私、凭据、内部资料或其他敏感内容；若需要处理敏感查询，必须先将证据存储迁移到私有仓库并完成权限验证。

证据固定写入 `tianxin1300/openmanus-gateway` 的独立分支 `code/web-search-evidence`，不会写入 `main`，也不接受调用方指定其他仓库、分支或路径。

- 搜索记录：`evidence/web-search/YYYY/MM/DD/ws-*.json`
- 使用记录：`evidence/web-search/usage/YYYY/MM/DD/use-*.json`

搜索记录包含查询词、搜索时间、SearXNG 原始结果元数据、通过验证的来源 URL、来源时间、抓取到的原文、工具模式和失败原因。每条可交付结果必须有 HTTPS 来源链接和可读取原文；`time` 始终有值：优先使用 SearXNG 提供的发布时间，缺少发布时间时明确标注 `time_kind: retrieved_at`，不伪装成发布时间。

聊天前端在模型回答后回传最终答案，服务端按实际引用的 URL 生成使用记录；未引用任何搜索结果链接或使用记录写入失败时，聊天回答会被拦截。Agent 模式先将证据交给 Agent，Agent 对话结束后再按最终答案中的 URL 记录实际使用的结果。MCP 客户端调用则记录交付给客户端的结果集合。

## 执行顺序

1. 检查 SearXNG Endpoint Origin 是否在白名单。
2. 调用 SearXNG JSON 搜索。
3. 验证 HTTPS 来源 URL，并读取来源页面原文。
4. 缺少 URL、时间或可读取原文的结果不交付模型。
5. 将查询、原始返回和原文证据提交到固定证据分支。
6. 证据提交成功后，才把结果返回给聊天或 Agent。
7. 最终回答后，再写使用记录，记录实际引用的结果 ID。

任何一步失败都不会回退到模型记忆生成搜索结论。
