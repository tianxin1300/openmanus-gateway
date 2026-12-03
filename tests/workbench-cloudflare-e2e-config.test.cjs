'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/workbench-cloudflare-e2e.yml'), 'utf8');
const wrapper = fs.readFileSync(path.join(root, 'tests/workbench-cloudflare-e2e-worker.mjs'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');

test('Cloudflare runtime E2E binds both Durable Object namespaces used by Workbench locks', () => {
  assert.match(worker, /export class CodeClaimDO/);
  assert.match(worker, /export class CodeRunnerDO/);
  assert.match(wrapper, /import app, \{ CodeClaimDO, CodeRunnerDO \} from "\.\.\/worker\.js"/);
  assert.match(wrapper, /export \{ CodeClaimDO, CodeRunnerDO \}/);
  assert.match(workflow, /name = "CODE_CLAIMS"\s+class_name = "CodeClaimDO"/);
  assert.match(workflow, /name = "CODE_RUNNER"\s+class_name = "CodeRunnerDO"/);
  assert.match(workflow, /new_sqlite_classes = \["CodeClaimDO", "CodeRunnerDO"\]/);
  assert.match(workflow, /deleted_classes = \["CodeClaimDO", "CodeRunnerDO"\]/);
});
