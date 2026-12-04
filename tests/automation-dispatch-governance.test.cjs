const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
test('P0-AUTO-GATE: Worker defaults workflow dispatch and code pushes to denied', () => {
  const worker = read('worker.js');
  assert.match(worker, /function codeWorkflowDispatchEnabled\(env\)[\s\S]*AUTOMATION_BUILD_ENABLED/);
  assert.ok(worker.includes('/actions/workflows/') && worker.includes('/dispatches'));
  assert.match(worker, /代码推送与自动化执行已冻结/);
  assert.match(worker, /自动验证、修复和 Preview 已冻结/);
});
test('P0-PREVIEW-CLAIM: CodeClaimDO atomically reserves before preview dispatch', () => {
  const worker = read('worker.js');
  const claim = worker.indexOf('if (action === "preview-claim")');
  const tick = worker.indexOf('async function codeAutoDebugTick(');
  const dispatch = worker.indexOf('const preview = await codeGhApi(env, base + "/actions/workflows/deploy-branch-preview.yml/dispatches"');
  assert.ok(claim > 0 && tick > 0 && dispatch > tick);
  assert.ok(worker.indexOf('this.storage.transaction', claim) > claim);
  assert.ok(worker.indexOf('codeClaimCall(env, user, repo, "preview-claim"', tick) < dispatch);
  assert.match(worker, /preview_dispatching/);
  const alarm = worker.slice(worker.indexOf("async alarm()"));
  assert.match(alarm, /\["applying", "discarding", "preview_dispatching"\]/);
});
test('P0-WORKFLOW-DEFENSE: direct workflow entry points fail closed', () => {
  const files = ['test-project.yml','verify-project.yml','deploy-project.yml','deploy-worker.yml','deploy-branch-preview.yml','deploy-worker-preview.yml','deploy-jiuyibanlv-preview.yml','workbench-cloudflare-e2e.yml','code-auto-debug-cloudflare-e2e.yml','workbench-e2e-manual-trigger.yml','apply-v105.yml'];
  for (const file of files) assert.match(read('.github/workflows/' + file), /AUTOMATION_BUILD_ENABLED == 'true'/, file);
});
test('P0-RELAY-IDEMPOTENCY: relay serializes requests and reuses exact-SHA results', () => {
  const relay = read('.github/workflows/controlled-workflow-dispatch-relay.yml');
  assert.match(relay, /cancel-in-progress: false/);
  assert.match(relay, /REUSE_EXISTING_SHA_RESULT/);
  assert.match(relay, /retry_failed/);
  assert.match(relay, /AUTOMATION_BUILD_ENABLED == 'true'/);
});
test('P0-CRON-SINGLE-SOURCE: only default-branch schedule and explicit manual dispatch remain', () => {
  const cron = read('.github/workflows/cron-issue-agent.yml');
  assert.match(cron, /cron: "\*\/30 \* \* \* \*"/);
  assert.match(cron, /workflow_dispatch:/);
  assert.doesNotMatch(cron, /^\s{2}push:/m);
  assert.doesNotMatch(cron, /preview-smoke/);
  const cronDoc = read('.github/CRON-ISSUE-AGENT.md');
  assert.match(cronDoc, /唯一正式调度源：.*GitHub Actions/);
  assert.match(cronDoc, /不创建、不启用外部 Cron-job/);
});
test('P0-PREVIEW-DEDUP: branch preview is serialized and request-id deduplicated', () => {
  const preview = read('.github/workflows/deploy-branch-preview.yml');
  assert.match(preview, /branch-preview-\$\{\{ github\.event\.inputs\.ref/);
  assert.match(preview, /REUSE_EXISTING_PREVIEW_REQUEST/);
  assert.match(preview, /AUTOMATION_BUILD_ENABLED == 'true'/);
});
