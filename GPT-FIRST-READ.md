# GPT-FIRST-READ — 仓库首读入口

任何 GPT / Manus / Agent 接手 `tianxin1300/openmanus-gateway`，开始分析、修改、测试、审计或调度前，先读本文件，再读 `GPT-START-HERE.md`、`AGENTS.md` 和 `BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md`。

## 不可跳过的执行顺序

1. 刷新 main 完整 SHA、仓库文件和当前 Actions；分页读取全部远端分支与 open/closed PR。检查历史成果与重复实现，不按过期聊天摘要猜测。
2. 对相关分支/PR 比较真实 diff、调用链、数据结构、测试和文档；先回收独有成果，再修真正缺口。唯一长期开发与整合主线是 `main`；只有确有隔离必要才临时建分支，完成后回收。
3. 优先使用当前会话真实可用的 GitHub Connector 工具和 schema。仓库受控 Relay 的主路径是 `.github/workflows/controlled-workflow-dispatch-relay.yml` 的直接 `workflow_dispatch`；PR #77 评论仅为 legacy，不是默认方式。
4. 保留 Cloudflare/GitHub 已有凭据资产；不读取、输出、索取或改写 Secret 明文。未经批准不增加依赖，不擅自重写 AgentOS 核心或状态机。
5. 分别记录实现、提交、整合、测试、部署；生产部署、破坏性操作和核心安全边界变更必须取得本次明确授权。不能把未执行的操作写成完成。

## GitHub App 多仓库授权专题

- 阅读 [GITHUB-APP-INSTALLATION-AUTH.md](./GITHUB-APP-INSTALLATION-AUTH.md) 获取 App 名称、权限、回调 URL、Worker Variables/Secrets 和跨仓库 Relay 要求。
- GitHub App OAuth callback 必须校验用户可访问该 Installation；Installation Token 每次短期生成，不能回退到全局 `GITHUB_TOKEN`。
- App 尚未注册或 Worker 凭据未配置时，真实多仓库授权、切换和线上调度均为 NOT RUN，不得声称验收通过。

## 最高原则

先查 main 和历史成果，复用已有实现，修复原有缺陷；完成后再次核对仓库、测试和 Actions 证据。禁止重复开发、重复修复、重复测试、分支/PR 堆积和虚报交付。
