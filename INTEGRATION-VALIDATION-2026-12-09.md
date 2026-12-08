# 2026-12-09 integration validation

## Scope

This integration is based on `origin/main` at `7ad5e6487943bd6952abea0e6c97846dc878b9fe`. The following historical branches were audited without whole-branch merging:

- `audit/workbench-item3-isolated-20261208` at `6a261e393cc446f19eba091c8ebac67d23591382`
- `docs/unified-engineering-principles-20261208` at `00447a9b8251491e93fda2f7160fe4f78cd8170c`
- `preview/disable-github-actions-20261208` at `8b237cb00dc1b6d91826cecdf0c99c3bd65e6358`
- `preview/google-ai-studio-build-workspace-20261208` at `35b9fc4ed59bfd3c618e2119cd0940cc6441267e`
- `preview/node-local-runtime-20261208` at `dc93d1c14aeca0c4f93e5e4be18985ac7d087ccc`
- `preview/validated-local-runtime-20261208` at `a0a98b7d3ab5dec34f4c9fd48f220f3e30369e94`

The main implementation slice taken from the audit branch adds the Worker-side repository ACL, task/Manifest and resource-scope policy gates, controlled provider egress, redirect and private-host rejection, and the corresponding regression tests. The main branch Agent Registry and local Node runtime were retained when resolving the Worker conflict.

## Local evidence

- `node --test tests/*.test.cjs`: **1058 tests, 1058 passed, 0 failed, 0 skipped**.
- `npm run lint`: passed.
- `npm run build`: passed.
- Targeted Workbench policy and egress suite: **177 passed, 0 failed**.
- Local runtime `GET /healthz`: HTTP 200, `{"ok":true,"runtime":"node-local"}`.
- Local runtime `GET /`: HTTP 200; the HTML title is `聚合体 · AI 工作空间`.
- Local runtime unauthenticated `GET /api/agents/registry`: HTTP 401.

## Deployment status

The local environment has no `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID`. Repository workflows reference those names, but GitHub Actions Secret values cannot be read back into the sandbox. `wrangler whoami` therefore reports that the environment is not authenticated. No Cloudflare deployment or online HTTP health check is claimed from this run.

All repository workflow files are renamed to `.disabled`; local tests, build, and controlled deployment remain independent of GitHub Actions.

## Acceptance boundary

The local security and regression gates above pass. Workbench third-item acceptance, live Cloudflare deployment, live provider-account interoperability, and full-device/browser acceptance remain separate gates and are not marked complete by this record.
