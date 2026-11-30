'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const live = fs.readFileSync(path.join(__dirname, 'workbench-live-unique-cases.mjs'), 'utf8');
const e2e = fs.readFileSync(path.join(__dirname, 'workbench-cloudflare-e2e.mjs'), 'utf8');
const wrapper = fs.readFileSync(path.join(__dirname, 'workbench-cloudflare-e2e-worker.mjs'), 'utf8');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/workbench-cloudflare-e2e.yml'), 'utf8');

test('WB3-CONTRACT-001: live matrix declares 110 cases and all four isolated suites', () => {
  for (const name of ['runOnlineCases', 'runRaceCases', 'runRecoveryCases', 'runProjectCases']) assert.ok(e2e.includes('await ' + name + '(liveCtx)'));
  assert.match(e2e, /expectedLiveAttempts\s*=\s*110/);
  assert.match(live, /WB3-ONLINE-030/);
  assert.match(live, /WB3-RACE-020/);
  assert.match(live, /WB3-RECOVER-015/);
  assert.ok(live.includes('liveCase("WB3-PROJECT-" + id'));
  assert.ok(live.includes('["025", "foo..bar", "", true]'));
});

test('WB3-CONTRACT-002: destructive live E2E requests carry explicit confirmations', () => {
  assert.match(e2e, /confirm_merge:\s*true/);
  assert.match(e2e, /confirm_delete:\s*true/);
  assert.match(e2e, /requestBody = \{ \.\.\.body, task_id: active\.task_id \}/);
  assert.match(live, /confirm_rollback:\s*true/);
  assert.match(live, /confirm_delete:\s*true/);
});

test('WB3-CONTRACT-003: E2E-only DO and KV inspection routes require the ephemeral secret', () => {
  assert.ok(wrapper.includes('url.pathname.startsWith("/__e2e/")'));
  assert.ok(wrapper.includes('request.headers.get("x-workbench-e2e") !== env.WORKBENCH_E2E_SECRET'));
  assert.ok(wrapper.includes('env.CODE_CLAIMS.idFromName("e2e:" + scopeRepo + ":" + scope)'));
  assert.ok(wrapper.includes('env.KV.list({ prefix: "code:history" })'));
});

test('WB3-CONTRACT-004: Cloudflare runtime E2E is manual-only and provisions disposable Worker/KV resources', () => {
  assert.match(workflow, /on:\s*workflow_dispatch/);
  assert.doesNotMatch(workflow, /on:\s*\n\s*pull_request/);
  assert.match(workflow, /openmanus-wb-e2e-/);
  assert.match(workflow, /WORKER_NAME="openmanus-wb-e2e-/);
  assert.match(workflow, /WORKER_TEST_TOKEN=/);
  assert.match(workflow, /WORKBENCH_E2E_SECRET=/);
  assert.match(workflow, /KV_NAMESPACE_ID=/);
  assert.match(workflow, /if:\s*always\(\)/);
});

test('WB3-CONTRACT-005: runtime E2E verifies main SHA and cleans all disposable refs', () => {
  assert.match(e2e, /const mainBefore = .*git\/ref\/heads\/main/);
  assert.match(e2e, /assert\.equal\(mainAfter, mainBefore/);
  assert.match(e2e, /for \(const branch of \[\.\.\.extraBranches\]\.reverse\(\)\)/);
  assert.match(e2e, /await deleteRef\(baseBranch\)/);
});

test('WB3-CONTRACT-006: every generated E2E credential is masked before it is exported to later Actions steps', () => {
  const tokenMask = workflow.indexOf('echo "::add-mask::$WORKER_TEST_TOKEN"');
  const secretMask = workflow.indexOf('echo "::add-mask::$WORKBENCH_E2E_SECRET"');
  const tokenExport = workflow.indexOf('echo "WORKER_TEST_TOKEN=$WORKER_TEST_TOKEN"');
  const secretExport = workflow.indexOf('echo "WORKBENCH_E2E_SECRET=$WORKBENCH_E2E_SECRET"');
  assert.ok(tokenMask >= 0 && tokenMask < tokenExport, 'ephemeral Worker test token must be masked before GITHUB_ENV export');
  assert.ok(secretMask >= 0 && secretMask < secretExport, 'E2E bootstrap secret must be masked before GITHUB_ENV export');
});
