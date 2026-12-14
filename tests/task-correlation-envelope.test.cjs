'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');

function loadCodeTaskRecord() {
  let eventCounter = 0;
  const start = worker.indexOf('async function codeTaskRecord(');
  const end = worker.indexOf('async function codeTaskCheckpointSnapshot(', start);
  assert.ok(start >= 0 && end > start, 'codeTaskRecord source exists');
  const sandbox = {
    String, Number, Object, Array, Set, Map, Promise, Date, JSON, RegExp, Math,
    codeTaskId: value => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(value || '')) ? String(value) : '',
    codeRepoOk: () => true,
    codeTaskKey: (user, repo, taskId) => 'task:' + user + ':' + repo.toLowerCase() + ':' + taskId,
    codeTaskManifestNormalize: value => value && typeof value === 'object' ? value : null,
    codeVerificationResultNormalize: value => value && typeof value === 'object' ? value : null,
    codeDeliveryEvidenceNormalize: value => value && typeof value === 'object' ? value : null,
    codePathOk: value => typeof value === 'string' && !!value && !value.startsWith('/') && !value.split('/').some(part => !part || part === '.' || part === '..'),
    codePathProtected: () => false,
    rand: () => 'event-' + (++eventCounter)
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.__record = codeTaskRecord;', sandbox);
  return sandbox.__record;
}

function memoryKV() {
  const rows = new Map();
  return {
    rows,
    async get(key) { return rows.has(key) ? rows.get(key) : null; },
    async put(key, value) { rows.set(key, JSON.parse(value)); }
  };
}

test('P0-UEAP-001: task correlation id is stable and event envelope is server-authored', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const env = { KV };
  const id = 'task-12345678-1234-4234-9234-123456789abc';
  const first = await recordTask(env, 'user-a', 'owner/repo', id, {
    status: 'running',
    event: {
      type: 'task.created',
      schema_version: 99,
      event_id: 'forged-event',
      task_id: 'task-forged',
      correlation_id: 'corr-forged',
      at: '1970-01-01T00:00:00.000Z',
      detail: 'created'
    }
  });
  assert.equal(first.correlation_id, 'corr-' + id);
  assert.equal(first.events[0].schema_version, 1);
  assert.match(first.events[0].event_id, /^evt-/);
  assert.notEqual(first.events[0].event_id, 'forged-event');
  assert.equal(first.events[0].task_id, id);
  assert.equal(first.events[0].correlation_id, first.correlation_id);
  assert.equal(first.events[0].type, 'task.created');
  assert.notEqual(first.events[0].at, '1970-01-01T00:00:00.000Z');
  assert.equal(first.events[0].detail, 'created');

  const second = await recordTask(env, 'user-a', 'owner/repo', id, {
    stage: 'testing',
    event: { type: 'task.testing' }
  });
  assert.equal(second.correlation_id, first.correlation_id);
  assert.equal(second.events.length, 2);
  assert.equal(second.events[1].correlation_id, first.correlation_id);
  assert.notEqual(second.events[0].event_id, second.events[1].event_id);
});

test('P0-UEAP-002: child task inherits its parent correlation id without sharing task identity', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const env = { KV };
  const parentId = 'task-parent12345678';
  const childId = 'task-child12345678';
  const parent = await recordTask(env, 'user-a', 'owner/repo', parentId, { event: { type: 'task.created' } });
  const child = await recordTask(env, 'user-a', 'owner/repo', childId, {
    parent_task_id: parentId,
    event: { type: 'task.child.created' }
  });
  assert.equal(child.task_id, childId);
  assert.equal(child.parent_task_id, parentId);
  assert.notEqual(child.task_id, parent.task_id);
  assert.equal(child.correlation_id, parent.correlation_id);
  assert.equal(child.events[0].task_id, childId);
  assert.equal(child.events[0].parent_task_id, parentId);
  assert.equal(child.events[0].correlation_id, parent.correlation_id);

  const grandchildId = 'task-grandchild123456';
  const grandchild = await recordTask(env, 'user-a', 'owner/repo', grandchildId, {
    parent_task_id: childId,
    event: { type: 'task.grandchild.created' }
  });
  assert.equal(grandchild.parent_task_id, childId);
  assert.equal(grandchild.task_id, grandchildId);
  assert.equal(grandchild.correlation_id, parent.correlation_id);
  assert.equal(grandchild.events[0].correlation_id, parent.correlation_id);
});

test('P0-UEAP-003: persisted parent lineage cannot be rewritten by later patches', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const env = { KV };
  const parentId = 'task-parent12345678';
  const childId = 'task-child12345678';
  const otherParentId = 'task-otherparent1234';
  await recordTask(env, 'user-a', 'owner/repo', parentId, { event: { type: 'task.created' } });
  await recordTask(env, 'user-a', 'owner/repo', otherParentId, { event: { type: 'task.created' } });
  const child = await recordTask(env, 'user-a', 'owner/repo', childId, { parent_task_id: parentId });
  const updated = await recordTask(env, 'user-a', 'owner/repo', childId, {
    parent_task_id: otherParentId,
    event: { type: 'task.updated' }
  });
  assert.equal(child.parent_task_id, parentId);
  assert.equal(updated.parent_task_id, parentId);
  assert.equal(updated.events.at(-1).parent_task_id, parentId);
  assert.equal(updated.correlation_id, child.correlation_id);
});

test('P0-UEAP-004: parent correlation lookup is isolated by user and repository scope', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const env = { KV };
  const parentId = 'task-parent12345678';
  await recordTask(env, 'user-a', 'owner/repo', parentId, { event: { type: 'task.created' } });
  const parentKey = 'task:user-a:owner/repo:' + parentId;
  KV.rows.get(parentKey).correlation_id = 'corr-user-a-private';
  const otherUserChild = await recordTask(env, 'user-b', 'owner/repo', 'task-userbchild12345', {
    parent_task_id: parentId
  });
  const otherRepoChild = await recordTask(env, 'user-a', 'other/repo', 'task-otherrepochild123', {
    parent_task_id: parentId
  });
  assert.notEqual(otherUserChild.correlation_id, 'corr-user-a-private');
  assert.notEqual(otherRepoChild.correlation_id, 'corr-user-a-private');
});

test('P0-UEAP-005: client-supplied correlation id cannot replace the persisted task correlation', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const env = { KV };
  const id = 'task-client12345678';
  const record = await recordTask(env, 'user-a', 'owner/repo', id, {
    correlation_id: 'corr-client-controlled',
    event: { type: 'task.created' }
  });
  assert.equal(record.correlation_id, 'corr-' + id);
  assert.equal(record.events[0].correlation_id, 'corr-' + id);
});


test('P0-UEAP-006: structured event fields are server-authored and preserve the legacy envelope', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const id = 'task-agent-envelope123';
  const record = await recordTask({ KV }, 'user-a', 'owner/repo', id, {
    agent_run_id: 'agent-run-test-0006',
    event: {
      type: 'created', action: 'task.received', schema_version: 99,
      event_id: 'forged-event', task_id: 'task-forged', correlation_id: 'corr-forged',
      at: '1970-01-01T00:00:00.000Z', actor: { type: 'agent', id: 'spoofed' }, result: 'forged'
    }
  });
  const event = record.events[0];
  assert.equal(event.schema_version, 1);
  assert.notEqual(event.event_id, 'forged-event');
  assert.equal(event.type, 'created');
  assert.notEqual(event.at, '1970-01-01T00:00:00.000Z');
  assert.equal(event.timestamp, event.at);
  assert.equal(event.actor.type, 'user');
  assert.equal(event.actor.id, 'user-a');
  assert.equal(event.action, 'task.received');
  assert.equal(event.project_id, 'owner/repo');
  assert.equal(event.task_id, id);
  assert.equal(event.correlation_id, record.correlation_id);
  assert.equal(event.agent_run_id, 'agent-run-test-0006');
  assert.equal(event.result, 'recorded');
});

test('P0-UEAP-007: Agent events are attributed to the persisted agent_run_id, not event actor input', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const record = await recordTask({ KV }, 'user-a', 'owner/repo', 'task-agent-audit123', {
    actor_type: 'agent',
    agent_run_id: 'agent-run-test-0007',
    event: { type: 'model_call_started', action: 'model.call.started', actor: { type: 'user', id: 'spoofed' }, result: 'pending' }
  });
  assert.equal(record.events[0].actor.type, 'agent');
  assert.equal(record.events[0].actor.id, 'agent-run-test-0007');
  assert.equal(record.events[0].action, 'model.call.started');
  assert.equal(record.events[0].result, 'pending');
});

test('P0-UEAP-008: workflow run records carry task correlation and emit run.updated', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const taskId = 'task-run-audit12345';
  const first = await recordTask({ KV }, 'user-a', 'owner/repo', taskId, {
    agent_run_id: 'agent-run-test-0008', event: { type: 'created', action: 'task.received' }
  });
  const updated = await recordTask({ KV }, 'user-a', 'owner/repo', taskId, {
    run_record: {
      request_id: 'request-6001', task_id: taskId, kind: 'verify',
      workflow: 'verify-project.yml', run_id: '6001', status: 'completed',
      conclusion: 'success', head_sha: 'a'.repeat(40),
      runs: [{ kind: 'preview', run_id: '6002', status: 'completed', conclusion: 'success' }]
    }
  });
  const event = updated.events.at(-1);
  assert.equal(updated.correlation_id, first.correlation_id);
  assert.equal(event.action, 'run.updated');
  assert.equal(event.run_id, '6001');
  assert.equal(event.result, 'success');
  assert.equal(event.correlation_id, first.correlation_id);
  assert.equal(event.agent_run_id, 'agent-run-test-0008');
  assert.equal(event.actor.type, 'system');
  assert.equal(event.actor.id, 'openmanus-worker');
  const primary = updated.runs.find(run => run.request_id === 'request-6001');
  const child = updated.runs.find(run => run.request_id === 'request-6001:child:preview');
  assert.equal(primary.correlation_id, first.correlation_id);
  assert.equal(primary.agent_run_id, 'agent-run-test-0008');
  assert.equal(child.correlation_id, first.correlation_id);
});

test('P0-UEAP-009: codeProject persists task and model audit before/after model calls and fails closed', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm', start);
  assert.ok(start >= 0 && end > start, 'codeProject source exists');
  const source = worker.slice(start, end);
  const task = source.indexOf('const taskStarted = await codeTaskRecord');
  const pendingCheck = source.indexOf('const previous = await codePendingLoad');
  assert.ok(pendingCheck >= 0 && pendingCheck < task, 'active pending work is checked before a new agent_run_id is persisted');
  const intent = source.indexOf('const modelIntent = await codeTaskRecord');
  const call = source.indexOf('r = await codeLLM');
  const result = source.indexOf('const modelRecorded = await codeTaskRecord');
  assert.ok(task >= 0 && task < intent, 'task identity is persisted before model work');
  assert.ok(intent < call && call < result, 'model intent is persisted before and result after codeLLM');
  assert.ok(source.indexOf('if (!taskStarted) return') > task);
  assert.ok(source.indexOf('if (!modelIntent) return') > intent && source.indexOf('if (!modelIntent) return') < call);
  assert.ok(source.indexOf('if (!modelRecorded) return') > result);
  assert.match(source.slice(task, task + 900), /action: "task\.received"/);
  assert.match(source.slice(intent, call), /action: "model\.call\.started"/);
  assert.match(source.slice(intent, call), /result: "pending"/);
  assert.match(source.slice(result, result + 1100), /action: "model\.call\.completed"/);
  assert.match(source.slice(result, result + 1100), /providers_tried/);
});


test('P0-UEAP-010: system lifecycle events are not misattributed to the initiating user', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const record = await recordTask({ KV }, 'user-a', 'owner/repo', 'task-system-actor123', {
    event: { type: 'task_manifest_locked', action: 'task.manifest_locked', actor: { type: 'user', id: 'spoofed' } }
  });
  assert.equal(record.events[0].actor.type, 'system');
  assert.equal(record.events[0].actor.id, 'openmanus-worker');
  assert.equal(record.events[0].action, 'task.manifest_locked');
});

test('P0-UEAP-011: one task may contain multiple Agent runs while each event retains its own agent_run_id', async () => {
  const recordTask = loadCodeTaskRecord();
  const KV = memoryKV();
  const taskId = 'task-multiple-agent-runs';
  const first = await recordTask({ KV }, 'user-a', 'owner/repo', taskId, {
    actor_type: 'agent', agent_run_id: 'agent-run-test-first',
    event: { type: 'model_call_started', action: 'model.call.started' }
  });
  const second = await recordTask({ KV }, 'user-a', 'owner/repo', taskId, {
    actor_type: 'agent', agent_run_id: 'agent-run-test-second',
    event: { type: 'model_call_started', action: 'model.call.started' }
  });
  assert.equal(second.agent_run_id, 'agent-run-test-second');
  assert.equal(second.events[0].agent_run_id, 'agent-run-test-first');
  assert.equal(second.events[1].agent_run_id, 'agent-run-test-second');
  assert.equal(second.events[0].actor.id, 'agent-run-test-first');
  assert.equal(second.events[1].actor.id, 'agent-run-test-second');
});

test('P0-UEAP-012: task-bound workflow context and run records preserve the originating Agent run', () => {
  const contextStart = worker.indexOf('async function codeWorkflowContext(');
  const contextEnd = worker.indexOf('const codeTaskKey =', contextStart);
  const contextSource = worker.slice(contextStart, contextEnd);
  assert.match(contextSource, /taskAgentRunId = String\(task\.agent_run_id \|\| ""\)/);
  assert.match(contextSource, /agent_run_id: taskAgentRunId/);
  const verifyStart = worker.indexOf('async function codeVerifyStart(');
  const verifyEnd = worker.indexOf('function codeVerifyRedact', verifyStart);
  const verifySource = worker.slice(verifyStart, verifyEnd);
  assert.match(verifySource, /agent_run_id: agentRunId/);
});
