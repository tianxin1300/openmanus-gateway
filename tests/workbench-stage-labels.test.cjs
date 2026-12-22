'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const studioSrc = fs.readFileSync(path.join(ROOT, 'frontend/studio.js'), 'utf8');

test('STAGE-LABEL-01: write_completed is humanized and registered in STEP_SUCCESS_EVENT_NAMES', () => {
  assert.match(studioSrc, /write_completed:\s*"写入已完成"/);
  const start = studioSrc.indexOf('var STAGE_HUMAN_LABELS = {');
  const end = studioSrc.indexOf('var pipelineExpandedState =', start);
  assert.ok(start > 0 && end > start);
  const sandbox = { Set, String };
  vm.runInNewContext(studioSrc.slice(start, end) + '\nthis.humanizeTaskStage = humanizeTaskStage;\nthis.STEP_SUCCESS_EVENT_NAMES = STEP_SUCCESS_EVENT_NAMES;', sandbox);
  assert.equal(sandbox.humanizeTaskStage('write_completed'), '写入已完成');
  assert.equal(sandbox.STEP_SUCCESS_EVENT_NAMES.has('write_completed'), true);
});

test('STAGE-LABEL-02: write_completed without distinct commit/head SHA does not falsely mark write step succeeded', () => {
  assert.match(
    studioSrc,
    /var isWriteGateBlocked = \(targetKey === "write_commit" \|\| targetKey === "diff_sha"\) && !hasDistinctCommit && !hasDistinctHead && \(evNameLc === "mcp_request_reconciled" \|\| evNameLc === "write_completed"\);/
  );
});

test('STAGE-LABEL-03: approve button and openTaskApproval reject cancelled/failed or repo-mismatched tasks', () => {
  assert.match(studioSrc, /var isCancelledOrFailed = task && \(task\.cancel_requested === true \|\| \["cancelled", "canceled", "cancelling", "failed"\]\.includes/);
  assert.match(studioSrc, /var show = !isCancelledOrFailed && statusVal === "awaiting_approval" && validPr;/);
  assert.match(studioSrc, /btn\.dataset\.headSha = String\(task\.pr_head_sha \|\| task\.head_sha \|\| ""\);/);
  assert.match(studioSrc, /var pendingCancelled = currentPending && \(currentPending\.cancel_requested === true/);
  assert.match(studioSrc, /var repoMismatch = !!\(pendingRepo && targetRepoNorm && pendingRepo !== targetRepoNorm\);/);
});
