'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');

function loadTaskHelpers(overrides = {}) {
  const start = worker.indexOf('function codeTaskId(');
  const end = worker.indexOf('const codeTaskKey =', start);
  assert.ok(start >= 0 && end > start, 'task/workflow helper block exists');
  const sandbox = {
    Date,
    crypto: { randomUUID: () => '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210' },
    rand: () => 'fallback-task-id',
    codeVerifyRepo: () => 'owner/project',
    codeVerifyRef: value => String(value || ''),
    codeRepoOk: (_env, repo) => repo === 'owner/project',
    codeWorkbenchBranchKey: () => 'branch-key',
    codeTaskRecord: async () => null,
    ...overrides
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.__out = { codeTaskId, codeTaskMatches, codeNewTaskId, codeWorkflowContext };', sandbox);
  return sandbox.__out;
}

test('TASK-WORKFLOW-01: workflow start rejects a task id that does not own the active branch', async () => {
  const helpers = loadTaskHelpers();
  const env = { KV: { get: async () => ({
    branch: 'code/feature',
    task_id: '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210'
  }) } };
  const result = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/project',
    ref: 'code/feature',
    task_id: '9d51c3f4-4e19-4a27-8e12-3f4f9c9c2210'
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.match(result.msg, /task_id/);
});

test('TASK-WORKFLOW-02: workflow start refuses to omit task_id for a task-bound active branch', async () => {
  const helpers = loadTaskHelpers();
  const env = { KV: { get: async () => ({
    branch: 'code/feature',
    task_id: '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210'
  }) } };
  const result = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/project',
    ref: 'code/feature'
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});

test('TASK-WORKFLOW-03: matching task id is returned unchanged for verify/deploy/both dispatch', async () => {
  const helpers = loadTaskHelpers();
  const taskId = '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210';
  const env = { KV: { get: async () => ({ branch: 'code/feature', task_id: taskId }) } };
  const result = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/project',
    ref: 'code/feature',
    task_id: taskId
  });
  assert.equal(result.ok, true);
  assert.equal(result.repo, 'owner/project');
  assert.equal(result.ref, 'code/feature');
  assert.equal(result.task_id, taskId);
});

test('TASK-WORKFLOW-04: legacy branch without task_id is linked before workflow dispatch', async () => {
  let saved = null, recorded = null;
  const helpers = loadTaskHelpers({
    crypto: { randomUUID: () => 'a1b2c3d4-e5f6-4789-8abc-0123456789ab' },
    codeTaskRecord: async (...args) => { recorded = args; return null; }
  });
  const env = { KV: {
    get: async () => ({ branch: 'code/legacy', project: 'legacy', task_id: '' }),
    put: async (_key, value) => { saved = JSON.parse(value); }
  } };
  const result = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/project',
    ref: 'code/legacy'
  });
  assert.equal(result.ok, true);
  assert.equal(saved.task_id, result.task_id);
  assert.equal(recorded[3], result.task_id);
  assert.equal(recorded[4].event.type, 'legacy_branch_linked');
});

test('TASK-WORKFLOW-05: malformed task ids and unauthorized repositories fail before dispatch', async () => {
  const helpers = loadTaskHelpers();
  const env = { KV: { get: async () => null } };
  const malformed = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/project', ref: 'feature', task_id: 'bad'
  });
  assert.equal(malformed.ok, false);
  assert.match(malformed.msg, /task_id/);
  const unauthorized = await helpers.codeWorkflowContext(env, 'user-a', {
    repo: 'owner/other', ref: 'feature', task_id: '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210'
  });
  assert.equal(unauthorized.ok, false);
  assert.match(unauthorized.msg, /CODE_REPOS/);
});

test('TASK-WORKFLOW-06: child run summaries and durable task records retain the parent task id', async () => {
  const taskId = '8d51c3f4-4e19-4a27-8e12-3f4f9c9c2210';
  const summaryStart = worker.indexOf('function codeRunIndexSummary(');
  const summaryEnd = worker.indexOf('async function codeRunIndexSave(', summaryStart);
  assert.ok(summaryStart >= 0 && summaryEnd > summaryStart);
  const summarySandbox = { codeTaskId: value => String(value || '') };
  vm.runInNewContext(worker.slice(summaryStart, summaryEnd) + '\nglobalThis.__summary = codeRunIndexSummary;', summarySandbox);
  const summary = summarySandbox.__summary({
    task_id: taskId,
    repo: 'owner/project',
    runs: [{ kind: 'deploy', workflow: 'deploy-project.yml', run_id: '9001' }]
  });
  assert.equal(summary.child_runs[0].task_id, taskId);

  const recordStart = worker.indexOf('async function codeTaskRecord(');
  const recordEnd = worker.indexOf('async function codeTaskLoad(', recordStart);
  assert.ok(recordStart >= 0 && recordEnd > recordStart);
  const rows = new Map();
  const recordSandbox = {
    codeTaskId: value => String(value || ''),
    codeTaskKey: (_user, _repo, id) => 'task:' + id,
    codeRepoOk: () => true,
    Date
  };
  vm.runInNewContext(worker.slice(recordStart, recordEnd) + '\nglobalThis.__record = codeTaskRecord;', recordSandbox);
  const env = { KV: {
    get: async key => rows.get(key) || null,
    put: async (key, value) => rows.set(key, JSON.parse(value))
  } };
  const record = await recordSandbox.__record(env, 'user-a', 'owner/project', taskId, {
    run_record: {
      request_id: 'both-request',
      task_id: taskId,
      kind: 'both',
      runs: [{ kind: 'deploy', workflow: 'deploy-project.yml', run_id: '9001' }]
    }
  });
  const child = record.runs.find(run => run.kind === 'deploy');
  assert.equal(child.task_id, taskId);
});

test('TASK-WORKFLOW-07: verify, deploy and both entry points all use the shared workflow context', () => {
  for (const fn of ['codeVerifyStart', 'codeDeployStart', 'codeBothStart']) {
    const start = worker.indexOf('async function ' + fn + '(');
    assert.ok(start >= 0, fn + ' exists');
    const next = worker.indexOf('\nasync function ', start + 10);
    const source = worker.slice(start, next > start ? next : start + 8000);
    assert.match(source, /await codeWorkflowContext\(env, user, body\)/, fn + ' must validate task ownership');
  }
  const bothStart = worker.indexOf('async function codeBothStart(');
  const bothEnd = worker.indexOf('\nasync function codeBothStatus(', bothStart);
  const both = worker.slice(bothStart, bothEnd);
  assert.equal((both.match(/runs\.push\(\{ kind, task_id: taskId/g) || []).length, 2);
});
