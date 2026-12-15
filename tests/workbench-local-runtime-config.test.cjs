'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/workbench-local-runtime-e2e.yml'), 'utf8');
const wrapper = fs.readFileSync(path.join(root, 'tests/workbench-cloudflare-e2e-worker.mjs'), 'utf8');

test('quota-free local Worker E2E uses local KV and both SQLite Durable Object classes', () => {
  assert.ok(workflow.includes('./node_modules/.bin/wrangler dev --local'));
  assert.ok(workflow.includes('uses: ./.github/actions/installation-cache'));
  assert.ok(workflow.includes("vars.GLOBAL_INSTALLATION_FREEZE == 'false' && vars.AUTOMATION_BUILD_ENABLED == 'true'"));
  assert.doesNotMatch(workflow, /^  push:/m);
  assert.doesNotMatch(workflow, /npm ci|npm install|npx --yes/);
  assert.ok(workflow.includes('binding = "KV"'));
  assert.ok(workflow.includes('name = "CODE_CLAIMS"'));
  assert.ok(workflow.includes('class_name = "CodeClaimDO"'));
  assert.ok(workflow.includes('name = "CODE_RUNNER"'));
  assert.ok(workflow.includes('class_name = "CodeRunnerDO"'));
  assert.ok(workflow.includes('new_sqlite_classes = ["CodeClaimDO", "CodeRunnerDO"]'));
  assert.ok(workflow.includes('WORKER_URL: http://127.0.0.1:8787'));
  assert.ok(workflow.includes('node tests/workbench-cloudflare-e2e.mjs'));
  assert.ok(workflow.includes('__e2e/kv/seed'));
  assert.doesNotMatch(workflow, /api\.cloudflare\.com|CLOUDFLARE_API_TOKEN/);
  assert.ok(wrapper.includes('url.pathname === "/__e2e/kv/seed"'));
});
