# Batch 2 安全边界与 Control Tower 状态纠偏

## 基线与交付状态

- 仓库：`tianxin1300/openmanus-gateway`
- 基线：`main@a7a8de1410760ee40ee8cc0025119472ba832624`
- 隔离分支：`fix/batch2-gateway-control-tower-boundary`
- 最终提交：`d87f35ea4ac58ccd83d41da6027ebfb8d8638cb4`
- 本地与远端分支 SHA 一致。
- 未创建新 PR。
- 未触发生产 Worker 或 Pages 部署。
- 未修改依赖、生产环境变量、API 协议或 AgentOS 核心状态机。

## 修改文件

- `frontend/gateway-client.js`：对请求 URL 和 Gateway 地址执行 HTTP(S) 与凭据校验；只有目标 origin 与配置的 Gateway origin 完全一致时才自动注入 `openmanus_token`；跨协议、跨主机、跨端口和第三方绝对 URL 均不自动带 token。新增 401、403、503 的统一状态回调，并返回原始 Response。401 仍清理 token并触发现有未授权回调，403 和 503 不清理有效 token。
- `frontend/control-tower/app.js`：`/healthz` 结果只渲染为基础设施可达状态。助手、任务、能力、审批和控制塔业务数据继续显示为演示数据。
- `frontend/control-tower/i18n.js`：补充中英文基础设施状态词条，并把旧的“实时网关”文案改为基础设施语义。
- `tests/gateway-hardening.test.cjs`：新增同源 Bearer、第三方绝对 URL、协议/端口差异、相对路径、非法 URL、401/403/503 原始 Response，以及匿名模型写工具调用的真实回归。
- `tests/control-tower.test.cjs`：新增 `/healthz` 成功后业务页面仍显示演示数据的行为断言。

## 四项问题的证据

### P0-1：跨域 Bearer 泄露

修复前，所有 `gatewayFetch()` 目标统一调用 `buildAuthHeaders()`。修复后，`buildScopedAuthHeaders()` 解析目标和 Gateway origin，只有 origin 完全一致才加入 Bearer。定向测试覆盖同源、第三方绝对 URL、协议不同、端口不同和相对路径。

### P0-2：401、403、503 统一处理

修复后，三类状态都进入同一状态回调机制并保留原始 Response。401 清理 token并触发现有 unauthorized handler；403 显示权限不足但保留 token；503 显示服务暂不可用且保留 token。定向测试验证状态码、回调消息和 token 状态。

### P0-3：Control Tower 健康状态与业务数据状态分离

修复前，`gatewayHealth.connected` 会让管理页显示“已连接实时网关”。修复后，基础设施使用“网关可达（基础设施）”，各业务模块使用“演示数据”。中英文词条含义一致。测试将模拟 `/healthz` 成功结果注入页面并断言两种状态同时存在，且不出现旧的实时业务文案。

### P0-4：匿名写工具执行安全

新增测试构造匿名 `/api/chat` 请求，并让模拟模型返回 `create_doc` 写工具调用。请求真实进入 `runWorkChat()` 和 `fsAgentExec()`，策略层对匿名 principal 返回拒绝。断言每个工具步骤均失败并包含“策略拒绝”，模型端点以外没有网络调用，KV 没有写入，也没有读取 pending 或 turn 状态。已有 `FSP-012` 回归继续验证授权用户在有效绑定 scope 下可以正常执行工具一次。

## 验证结果

- `node --test tests/gateway-hardening.test.cjs tests/control-tower.test.cjs tests/agent-tool-policy.test.cjs`：43/43 通过。
- `npm test`：1081/1081 通过，0 失败，0 跳过。
- `npm run build`：通过。
- `npm run lint`：通过。
- `git diff --check`：通过。
- 依赖文件无变化。
- 工作区在提交后干净。

## Actions 与未验证边界

隔离分支已推送到远端，但当前没有对应 PR，GitHub 没有为该分支创建 Actions Run。因此本次没有非生产 Actions Run 链接可报告。上述本地 Worker 执行测试和 Control Tower DOM 测试不是 Cloudflare Pages 真实浏览器验收。生产 Worker、生产 Pages 和真实外部服务工具执行均未触发。
