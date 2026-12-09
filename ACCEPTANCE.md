

## 2026-12-10 Actions 解冻与输入栏修复验收

- 远程 main 基线为 `5241ed7e29afd7b500ad5e260b545538bf0944f7`。本轮代码与工作流提交为 `79f9056b9cb64d1e71950b9b705449c0d4c309c0`，已正常推送到 `main`，未使用 force push。
- 仓库 Actions 设置核查结果：`enabled: true`、`allowed_actions: all`、`sha_pinning_required: false`。`verify-project.yml`、`test-project.yml`、`controlled-workflow-dispatch-relay.yml` 均为活动的 `.yml` 工作流。
- 首次精确 SHA 验证运行 [48384445923](https://github.com/tianxin1300/openmanus-gateway/actions/runs/48384445923) 已真实创建并进入 job，但因 GitHub runner 只有 Node 20，旧的“必须由 runner 提供 Node 22”门禁以退出码 78 阻断。该运行未执行测试和构建。
- 用户随后明确授权解除安装冻结。本轮移除 CI、PR 验收、安装准备和受控调度中的全局冻结门禁，改由 `actions/setup-node@v4` 显式准备 Node 22；依赖安装仍只允许在带 `authorize_installation=yes` 的安装准备工作流中执行。Cloudflare Worker/Pages 生产部署仍保持 `workflow_dispatch` 和 `GLOBAL_INSTALLATION_FREEZE` 门控，没有触发部署。
- 输入栏修复：`#box` 直接包含 `#clip`、`#inp`、`#send`；无 `.composer-field`、`#loc-toggle`、`#mic`；定位和话筒位于外部 `.composer-controls`；折叠药丸不再包含 `#pill-mic`。新增 `tests/composer-structure.test.cjs`。
- 本地证据：`npm test` 为 `1080/1080` 通过，0 失败，0 跳过；`npm run build` 通过；`node --check frontend/workspace-home.js`、`worker.js`、`server.js` 通过；输入栏定向测试 3/3 通过；`git diff --check` 通过。
- 仓库变量 API 写入仍返回 `403 Resource not accessible by integration`，因此没有声称 `GLOBAL_INSTALLATION_FREEZE` 变量已被 API 修改。非生产 CI/安装/调度工作流已在代码中移除该冻结依赖；生产部署门控保留为安全边界。
- 待完成的远程证据：在 `79f9056b9cb64d1e71950b9b705449c0d4c309c0` 或其后续文档提交上重新 dispatch `verify-project.yml`，记录新的 run ID、Node 22 准备结果、完整测试和构建结论。该远程运行完成前，不将远程 CI 标为通过。
