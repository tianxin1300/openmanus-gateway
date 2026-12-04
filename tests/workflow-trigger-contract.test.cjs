'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Guard the trigger map: duplicate YAML keys can leave an Actions run with zero jobs.
test('test-project workflow declares workflow_dispatch exactly once', () => {
  const source = fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8');
  const declarations = source.match(/^  workflow_dispatch:\s*$/gm) || [];
  assert.equal(declarations.length, 1, 'duplicate workflow_dispatch YAML keys can invalidate workflow loading');
  assert.match(source, /^  pull_request:\s*$/m);
  assert.match(source, /^  push:\s*$/m);
});


test('production deployment dispatch is restricted to the two existing main-only workflows', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /production_deploys = \{"deploy-project\.yml", "deploy-worker\.yml"\}/);
  assert.match(relay, /if ref != "main" or set\(inputs\) != \{"ref", "request_id"\} or inputs\.get\("ref"\) != "main":/);
  assert.match(relay, /agentos-main-\[a-z0-9-\]\{8,120\}/);
  assert.match(relay, /blocked = \{"apply-v105\.yml"\}/);
  assert.match(relay, /lower not in production_deploys and not any\(re\.fullmatch\(p, lower\) for p in category_patterns\)/);
});


test('AgentOS production runtime health workflow is main-only and read-only', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/verify-main-runtime.yml'), 'utf8');
  assert.match(workflow, /^name: verify-main-runtime$/m);
  assert.match(workflow, /CHECK_REF.*github\.event\.inputs\.ref/);
  assert.match(workflow, /CHECK_WORKFLOW_REF.*github\\.ref/);
  assert.match(workflow, /os\\.environ\\.get\\("CHECK_WORKFLOW_REF"\\) != "refs\\/heads\\/main"/);
  assert.match(workflow, /os\.environ\.get\("CHECK_REF"\) != "main"/);
  assert.match(workflow, /agentos-main-health-\[0-9\]\{8\}/);
  assert.match(workflow, /https:\/\/zhineng-et5\.pages\.dev\//);
  assert.match(workflow, /https:\/\/openmanus-gateway\.tianxinyuan881\.workers\.dev\/api\/models/);
  assert.match(workflow, /pages\.status !== 200/);
  assert.match(workflow, /worker\.status !== 200/);
  assert.match(workflow, /data\.ok !== true/);
  assert.match(workflow, /method: 'GET'/);
  assert.doesNotMatch(workflow, /method: 'POST'|\.put\(|\.delete\(/);
});
