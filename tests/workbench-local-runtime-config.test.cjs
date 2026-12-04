'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/workbench-local-runtime-e2e.yml'), 'utf8');
const wrapper = fs.readFileSync(path.join(root, 'tests/workbench-cloudflare-e2e-worker.mjs'), 'utf8');

test('quota-free local Worker E2E uses local KV and both SQLite Durable Object classes', () => {
  assert.match(workflow, /\.\/node_modules\/\.bin\/wrangler dev --local/);
  assert.match(workflow, /uses: \.\/\.github\/actions\/installation-cache/);
  assert.match(workflow, /local-worker-runtime:\s+if: \$\{\{ vars\.GLOBAL_INSTALLATION_FREEZE == 'false' \}\}/);
  assert.doesNotMatch(workflow, /^  push:/m);
  assert.doesNotMatch(workflow, /npm ci|npm install|npx --yes/);
  assert.match(workflow, /binding = "KV"/);
  assert.match(workflow, /name = "CODE_CLAIMS"\s+class_name = "CodeClaimDO"/);
  assert.match(workflow, /name = "CODE_RUNNER"\s+class_name = "CodeRunnerDO"/);
  assert.match(workflow, /new_sqlite_classes = \["CodeClaimDO", "CodeRunnerDO"\]/);
  assert.match(workflow, /WORKER_URL: http:\/\/127\.0\.0\.1:8787/);
  assert.match(workflow, /node tests\/workbench-cloudflare-e2e\.mjs/);
  assert.match(workflow, /__e2e\/kv\/seed/);
  assert.doesNotMatch(workflow, /api\.cloudflare\.com|CLOUDFLARE_API_TOKEN/);
  assert.match(wrapper, /url\.pathname === "\/__e2e\/kv\/seed"/);
});
