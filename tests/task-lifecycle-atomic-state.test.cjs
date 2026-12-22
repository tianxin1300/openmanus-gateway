'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');

test('ATOMIC-01: codeTaskRecord transitions authoritative DO state before KV write and clamps stale transitions', () => {
  const start = workerSrc.indexOf('async function codeTaskRecord(');
  const end = workerSrc.indexOf('async function codeTaskCheckpointSnapshot(', start);
  assert.ok(start > 0 && end > start);
  const fn = workerSrc.slice(start, end);
  const aggPos = fn.indexOf('await codeTaskAggregateTransition(');
  const kvPos = fn.indexOf('await env.KV.put(key, JSON.stringify(record)');
  assert.ok(aggPos > 0 && kvPos > aggPos, 'DO transition must precede KV snapshot write');
  assert.match(fn, /aggRes\.error_code === "version_conflict"/);
  assert.match(fn, /return reject\("aggregate_version_conflict"\)/);
  assert.match(fn, /if \(aggRes\.transition_clamped === true\)/);
  assert.match(fn, /codeTaskRecord_aggregate_sync_failed/);
  assert.match(fn, /codeTaskStreamEmit_failed/);
});

test('ATOMIC-02: /api/code/mcp/cancel acquires shared task lock and surfaces DO write failures', () => {
  const start = workerSrc.indexOf('if (path === "/api/code/mcp/cancel" && request.method === "POST")');
  const end = workerSrc.indexOf('// ---- v105', start);
  assert.ok(start > 0 && end > start);
  const route = workerSrc.slice(start, end);
  assert.match(route, /await codeTaskLockClaim\(env, user, taskId, cancelLockToken/);
  assert.match(route, /await codeTaskLockRelease\(env, user, taskId, cancelLockToken\)/);
  assert.match(route, /error_code: "cancel_aggregate_failed"/);
  assert.match(route, /cancel_source: "cancelled_by_user"/);
});

test('ATOMIC-03: verify dispatch correlates parent_request_id and write_commit_sha to Write step', () => {
  const start = workerSrc.indexOf('if (path === "/api/code/tasks/resume" && request.method === "POST")');
  const end = workerSrc.indexOf('if (path === "/api/code/history" && request.method === "GET")', start);
  assert.ok(start > 0 && end > start);
  const route = workerSrc.slice(start, end);
  assert.match(route, /const writeParentRequestId = String\(\(rs && \(rs\.write_request_id \|\| rs\.parent_request_id\)\) \|\| \(mcp && mcp\.request_id\) \|\| ""\);/);
  assert.match(route, /parent_request_id: writeParentRequestId,/);
  assert.match(route, /write_commit_sha: commitSha,/);
});

test('ATOMIC-04: PR creation verifies live branch HEAD matches saved commit_sha and recovers existing PR idempotently', () => {
  const start = workerSrc.indexOf('async function codeWorkbenchBranchMergeUnlocked(');
  const end = workerSrc.indexOf('async function codeWorkbenchBranchMerge(', start);
  assert.ok(start > 0 && end > start);
  const fn = workerSrc.slice(start, end);
  assert.match(fn, /code: "branch_head_mismatch"/);
  assert.match(fn, /type: "pr_state_recovered"/);
  assert.match(fn, /recovered: true/);
});

test('ATOMIC-05: mutating action claims require mutating structured tool evidence (read-only tool step cannot bypass)', () => {
  assert.match(workerSrc, /const hasSuccessfulMutatingStep = Array\.isArray\(cx\.steps\)/);
  assert.match(workerSrc, /const missingEvidence = claimsMutatingSuccess \? !hasSuccessfulMutatingStep : \(!hasSuccessfulToolStep && taskDone && commandMode\);/);
});
