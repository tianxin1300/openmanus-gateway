

## 2026-12-13 Evidence Ledger pending recovery increment

当前整改分支 `fix/p0-agent-execution-chain` 的代码提交 `07a43df3411f486d83eb1b3cb9eec4ac256739cd` 已推送，未合并 `main`，未生产部署。`265de9ae` 完成 OpenAI 终态审计与 Evidence Ledger 正式查询基础，`59c99290` 接入可恢复 partial 查询并强化 owner/repository 绑定；本轮进一步覆盖 Ledger 已成功而主记录终态写失败留下的 `pending` 状态，正式查询只有在恢复并核验 Ledger 完整后才返回证据，恢复失败仍 fail-closed。

当前代码本地证据为 Evidence/OpenAI 定向 `17/17`、全量 `npm test` `1118/1118`、lint 和 diff check 通过。Actions `49103916536` 仅精确绑定父提交 `59c99290`，不能外推为 `07a43df3`；当前 SHA 的新 Actions、S5 入口统一、MCP Connector 独立真实核验、专门 discard 故障恢复、Worker Preview runtime 和其他 P0 独立分母仍需分别核销。生产变量、生产 KV、生产数据和 `main` 未触碰。
