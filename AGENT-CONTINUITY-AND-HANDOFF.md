

## 2026-12-10 — Actions 解冻、输入栏修复与精确 SHA 复验交接

- 接手基线：远程 `main=5241ed7e29afd7b500ad5e260b545538bf0944f7`。
- 已交付提交：`79f9056b9cb64d1e71950b9b705449c0d4c309c0`，正常推送到 `main`。改动包含单层输入栏、composer 回归测试、CI/PR/安装/受控调度的 Node 22 设置和冻结解除。
- 输入栏当前结构：`#box` 只有 `#clip`、`#inp`、`#send`；定位与话筒在 `#box` 外的 `.composer-controls`；`#comp-pill` 无 `#pill-mic`。回归测试文件为 `tests/composer-structure.test.cjs`。
- Actions 设置核查：总开关启用，允许所有 Actions，未要求 SHA pinning。活动工作流文件为 `test-project.yml`、`verify-project.yml` 和 `controlled-workflow-dispatch-relay.yml`。
- 运行 [48384445923](https://github.com/tianxin1300/openmanus-gateway/actions/runs/48384445923) 证明精确 SHA dispatch 链路可创建 run，head SHA 为 `5241ed7e29afd7b500ad5e260b545538bf0944f7`。该次失败原因是 runner Node 20 与旧 Node 22 runner 门禁冲突，退出码 78；不是 YAML 或 Actions 总开关失败。
- 用户已授权全面解除安装冻结。当前代码改为使用 `actions/setup-node@v4` 准备 Node 22。依赖安装仍要求安装准备工作流的显式 `authorize_installation=yes`。由于 GitHub 集成无 Actions variables 写权限，设置 `GLOBAL_INSTALLATION_FREEZE=false` 的 API 请求返回 403；不得把它记录为已成功修改。
- 本地验证：`npm test` 1080/1080 PASS；`npm run build` PASS；前端、Worker、Node runtime `--check` PASS；新增输入栏定向测试 3/3 PASS。
- 安全边界：未触发 `deploy-worker.yml`、`deploy-project.yml` 或任何 Cloudflare 生产部署。生产工作流继续保持 `workflow_dispatch` 与 `GLOBAL_INSTALLATION_FREEZE` 门控。线上、Cloudflare、浏览器/设备矩阵和 Workbench 第三项远程验收仍未完成。
- 下一步：在最新 main 提交（含本轮文档更新）上手动 dispatch `verify-project.yml`，使用完整 SHA、空 `test_files`、空 `test_names`；记录 run ID、Node 22、完整测试、构建和结论。若 runner 或缓存仍有问题，依据新日志修复，不复用旧 run 结论。
