# Cloudflare Actions 权限与工作流授权说明

> # **授权状态：已授权**
>
> 仓库所有者已明确确认：GitHub 仓库已配置 Cloudflare API Token，并已授予 Cloudflare 构建权限。Actions 使用授权已成立；无需用户在聊天中提供 Token 明文。

## 凭据存放位置

仓库：`tianxin1300/openmanus-gateway`  
位置：**GitHub → Settings → Secrets and variables → Actions**

- `CLOUDFLARE_API_TOKEN`：Cloudflare API 身份验证 Secret。
- `CLOUDFLARE_ACCOUNT_ID`：目标 Cloudflare Account 标识 Secret。

只记录 Secret 名称，不记录值。Token 仅由工作流显式映射到步骤环境变量，不进入源码、提交、Issue、PR 评论或日志。

## 工作流位置、作用与范围

| 文件 | 触发/授权范围 | 用途 |
|---|---|---|
| `.github/workflows/test-project.yml` | push / pull_request / workflow_dispatch；Pages Preview 步骤映射 Cloudflare Secrets；构建日志诊断步骤另受 workflow_dispatch 条件限制 | Node 测试、构建、Pages Preview 部署与 HTTP/浏览器检查；可选 Cloudflare Build 只读诊断 |
| `.github/workflows/deploy-worker.yml` | **仅 workflow_dispatch 手动触发**；部署步骤映射 Cloudflare Secrets | 通过 Wrangler 将指定 ref/commit 部署到 `wrangler.toml` 定义的 `openmanus-gateway` Worker |
| `.github/workflows/verify-cloudflare-build-logs.yml` | push 到 AgentOS 功能分支；inspect job | Cloudflare Worker Build metadata/logs 只读诊断；只执行 GET，不部署、不创建/修改/删除资源 |

### 权限边界

- **Cloudflare 构建权限：已授权。GitHub Actions 使用仓库 Secret 的权限：已授权。**
- Pages Preview 与 Worker Production 是不同环境。Pages Preview 部署不等于 Worker 生产部署。
- `deploy-worker.yml` 是真实 Worker 部署路径；诊断任务不得调用它。
- `verify-cloudflare-build-logs.yml` 仅读构建详情和日志，不做 Cloudflare 写操作。
- 并非所有 Actions job 都自动获得 Secrets；只有 YAML 明确映射的步骤可使用。Cloudflare API 实际能力仍受 Token 在 Cloudflare 侧配置的 scope 限制。

## 安全与排障规则

1. Token 只通过 `secrets.*` 注入环境变量；禁止硬编码、输出环境变量、写入 artifact 或拼入 URL。
2. Shell 禁止 xtrace，使用 Actions mask；日志展示前做 Secret 遮罩与必要的 secret-canary 检查。
3. 构建失败时，优先由 Actions 使用已授权 Secret 调 Cloudflare API 读取 Build UUID 对应的 metadata/logs；不要要求用户粘贴 Token，也不要误称用户未授权。
4. 诊断 API 只读 GET。需要部署或其他写操作时，必须走独立工作流和明确授权。
5. 分别记录 Secret 注入、API scope、Build 匹配、日志读取、构建根因；不能把不同失败笼统称为权限不足。

## PR #377 当前诊断记录

原始 Worker Builds Check 对应 Build UUID：`63fbd2bd-8a85-4574-932b-0a22b637fe42`。原 Check Run 为 failure，Pages Preview check 为 success。诊断工作流已加入 PR #377 分支；截至本记录，Cloudflare 日志正文尚未成功取回，根因仍未确认。

**后续 Agent 固定认知：仓库 Cloudflare Actions 权限已授权。先使用仓库工作流与 Secrets 诊断，不要让用户重复解释授权或提供 Token。**
