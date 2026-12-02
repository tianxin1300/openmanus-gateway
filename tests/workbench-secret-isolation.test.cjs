'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.join(__dirname, '..', '.github', 'workflows', 'workbench-cloudflare-e2e.yml'),
  'utf8'
);

test('generated Worker test credentials are masked before any environment or tool exposure', () => {
  const workerCreated = workflow.indexOf('WORKER_TEST_TOKEN="$(openssl rand -hex 32)"');
  const workerMasked = workflow.indexOf('echo "::add-mask::$WORKER_TEST_TOKEN"');
  const workerExported = workflow.indexOf('export WORKER_TEST_TOKEN');
  const workerPersisted = workflow.indexOf('echo "WORKER_TEST_TOKEN=$WORKER_TEST_TOKEN" >> "$GITHUB_ENV"');

  assert.ok(workerCreated >= 0, 'Worker test token must be generated');
  assert.ok(workerMasked > workerCreated, 'Worker test token must be masked immediately after generation');
  assert.ok(workerExported > workerMasked, 'Worker test token must not be exported before masking');
  assert.ok(workerPersisted > workerMasked, 'Worker test token must not be persisted to GITHUB_ENV before masking');
});

test('the E2E shared secret is masked and uploaded as a Wrangler secret, never a plaintext Worker var', () => {
  const secretCreated = workflow.indexOf('WORKBENCH_E2E_SECRET="$(openssl rand -hex 32)"');
  const secretMasked = workflow.indexOf('echo "::add-mask::$WORKBENCH_E2E_SECRET"');
  const secretUploaded = workflow.indexOf('printf \'%s\' "$WORKBENCH_E2E_SECRET" | npx --yes wrangler@4 secret put WORKBENCH_E2E_SECRET --config wrangler.e2e.toml');
  const varsStart = workflow.indexOf('[vars]');
  const varsEnd = workflow.indexOf('[[kv_namespaces]]', varsStart);
  assert.ok(secretCreated >= 0, 'E2E shared secret must be generated');
  assert.ok(secretMasked > secretCreated, 'E2E shared secret must be masked immediately after generation');
  assert.ok(secretUploaded > secretMasked, 'E2E shared secret must be passed to Wrangler over stdin after masking');
  assert.ok(varsStart >= 0 && varsEnd > varsStart, 'Worker vars block must exist');
  assert.doesNotMatch(workflow.slice(varsStart, varsEnd), /WORKBENCH_E2E_SECRET\s*=/,
    'secret material must not be written into wrangler.e2e.toml vars');
  assert.match(workflow, /if: always\(\)/, 'cleanup must still run after a failed secret-safety check');
});

test('the workflow does not dump process environments or print generated credentials', () => {
  assert.doesNotMatch(workflow, /^\s*(?:env|printenv)\s*$/m);
  assert.doesNotMatch(workflow, /echo\s+["']?\$WORKER_TEST_TOKEN/);
  assert.doesNotMatch(workflow, /echo\s+["']?\$WORKBENCH_E2E_SECRET/);
  assert.doesNotMatch(workflow, /cat\s+wrangler\.e2e\.toml/);
});


test('deploy-worker-preview masks both fixture bearer tokens before KV or GITHUB_ENV exposure', () => {
  const previewWorkflow = fs.readFileSync(
    path.join(__dirname, '..', '.github', 'workflows', 'deploy-worker-preview.yml'),
    'utf8'
  );
  const goodCreated = previewWorkflow.indexOf("const goodToken = crypto.randomBytes(32).toString('hex')");
  const otherCreated = previewWorkflow.indexOf("const otherToken = crypto.randomBytes(32).toString('hex')");
  const masked = previewWorkflow.indexOf('for (const value of [goodToken, otherToken]) console.log(`::add-mask::${value}`)');
  const firstKvWrite = previewWorkflow.indexOf('await put(`token:${goodToken}`');
  const envPersist = previewWorkflow.indexOf('process.env.GITHUB_ENV, `${key}=${value}\\n`');
  assert.ok(goodCreated >= 0 && otherCreated > goodCreated, 'both fixture tokens must be generated');
  assert.ok(masked > otherCreated, 'both tokens must be masked immediately after generation');
  assert.ok(firstKvWrite > masked, 'tokens must be masked before they are written to preview KV');
  assert.ok(envPersist > masked, 'tokens must be masked before they are persisted to GITHUB_ENV');
});

test('code-auto-debug masks generated credentials before persistence and never places them in plaintext vars', () => {
  const autoDebugWorkflow = fs.readFileSync(
    path.join(__dirname, '..', '.github', 'workflows', 'code-auto-debug-cloudflare-e2e.yml'),
    'utf8'
  );
  for (const [name, variable] of [
    ['Worker bearer token', 'WORKER_TEST_TOKEN'],
    ['bootstrap secret', 'BOOTSTRAP_SECRET']
  ]) {
    const created = autoDebugWorkflow.indexOf(`${variable}="$(openssl rand -hex 32)"`);
    const masked = autoDebugWorkflow.indexOf(`echo "::add-mask::$${variable}"`);
    const persisted = autoDebugWorkflow.indexOf(`echo "${variable}=$${variable}" >> "$GITHUB_ENV"`);
    assert.ok(created >= 0, `${name} must be generated`);
    assert.ok(masked > created, `${name} must be masked after generation`);
    assert.ok(persisted > masked, `${name} must be masked before GITHUB_ENV persistence`);
  }
  assert.doesNotMatch(autoDebugWorkflow, /^\s*(?:env|printenv)\s*$/m);
  assert.ok(autoDebugWorkflow.includes(`printf '%s' "$BOOTSTRAP_SECRET" | npx --yes wrangler@4 secret put E2E_BOOTSTRAP_SECRET`), 'bootstrap secret must be injected through Wrangler stdin');
  assert.ok(autoDebugWorkflow.includes(`printf '%s' "$OPENROUTER_KEYS" | npx --yes wrangler@4 secret put OPENROUTER_KEYS`), 'OpenRouter keys must be injected through Wrangler stdin');
  assert.match(autoDebugWorkflow, /if: always\(\)/, 'resource cleanup must run after failure');
});
