'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function loadTaskRecord() {
  const start = worker.indexOf('const codeTaskKey =');
  const end = worker.indexOf('async function codeTaskCheckpointSnapshot(', start);
  assert.ok(start >= 0 && end > start, 'UEAP task record source exists');
  const rows = new Map();
  let uuid = 0;
  const sandbox = {
    Date, Set, JSON, Object, Array, String, Number, RegExp, Math,
    crypto: { randomUUID: () => '00000000-0000-4000-8000-' + String(++uuid).padStart(12, '0') },
    rand: () => 'fallback123456',
    codeTaskId: value => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(value || '')) ? String(value) : '',
    codeRepoOk: (_env, repo) => repo === 'owner/project',
    codeTaskManifestNormalize: () => null,
    codeVerificationResultNormalize: () => null,
    codeDeliveryEvidenceNormalize: () => null,
    codeVerifyRef: value => value === 'main' ? 'main' : '',
    codePathOk: value => !!value,
    codePathProtected: () => false,
    codeTaskLoad: async (_env, _user, _repo, id) => rows.get(id) || null
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.record = codeTaskRecord;', sandbox);
  const env = { KV: {
    async get(key) {
      const row = rows.get(key.split(':').pop());
      return row ? JSON.parse(JSON.stringify(row)) : null;
    },
    async put(key, value) { rows.set(key.split(':').pop(), JSON.parse(value)); }
  } };
  return { record: sandbox.record, env, rows };
}

test('UEAP-WB-01 creates stable correlation identity and structured audit event', async () => {
  const h = loadTaskRecord();
  const task = await h.record(h.env, 'user-42', 'owner/project', 'task-root-0001', {
    status: 'running', stage: 'ai_generating',
    event: { type: 'created', action: 'task.received', actor: { type: 'agent', id: 'spoofed' }, correlation_id: 'corr-spoofed' }
  });
  assert.match(task.correlation_id, /^corr-[A-Za-z0-9-]{8,}$/);
  assert.equal(task.task_id, 'task-root-0001');
  assert.equal(task.events.length, 1);
  const event = task.events[0];
  assert.match(event.event_id, /^evt-/);
  assert.equal(event.schema_version, 1);
  assert.equal(event.action, 'task.received');
  assert.equal(event.type, 'created');
  assert.equal(event.actor.type, 'user');
  assert.equal(event.actor.id, 'user-42');
  assert.equal(event.project_id, 'owner/project');
  assert.equal(event.task_id, task.task_id);
  assert.equal(event.correlation_id, task.correlation_id);
  assert.equal(event.result, 'recorded');
});

test('UEAP-WB-02 task updates preserve correlation identity and issue unique event IDs', async () => {
  const h = loadTaskRecord();
  const first = await h.record(h.env, 'user-42', 'owner/project', 'task-root-0002', { event: { type: 'created' } });
  const second = await h.record(h.env, 'user-42', 'owner/project', 'task-root-0002', { stage: 'testing', event: { type: 'verification_started' } });
  assert.equal(second.correlation_id, first.correlation_id);
  assert.equal(second.events.length, 2);
  assert.notEqual(second.events[0].event_id, second.events[1].event_id);
  assert.equal(second.events[1].correlation_id, first.correlation_id);
  assert.equal(second.events[1].action, 'task.verification_started');
});

test('UEAP-WB-03 child task inherits parent correlation identity', async () => {
  const h = loadTaskRecord();
  const parent = await h.record(h.env, 'user-42', 'owner/project', 'task-parent-0003', { event: { type: 'created' } });
  const child = await h.record(h.env, 'user-42', 'owner/project', 'task-child-0003', {
    parent_task_id: parent.task_id, event: { type: 'assigned' }
  });
  assert.equal(child.parent_task_id, parent.task_id);
  assert.equal(child.correlation_id, parent.correlation_id);
  assert.equal(child.events[0].parent_task_id, parent.task_id);
});

test('UEAP-WB-04 rejects malformed or changed correlation identity and malformed parent task', async () => {
  const h = loadTaskRecord();
  const first = await h.record(h.env, 'user-42', 'owner/project', 'task-root-0004', { event: { type: 'created' } });
  assert.equal(await h.record(h.env, 'user-42', 'owner/project', first.task_id, { correlation_id: 'invalid-correlation' }), null);
  assert.equal(await h.record(h.env, 'user-42', 'owner/project', first.task_id, { correlation_id: 'corr-another-valid-id' }), null);
  assert.equal(await h.record(h.env, 'user-42', 'owner/project', 'task-child-0004', { parent_task_id: 'not-valid', event: { type: 'created' } }), null);
});

test('UEAP-WB-05 Workbench code Agent records task and model-call intent/results around execution', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm', start);
  assert.ok(start >= 0 && end > start);
  const source = worker.slice(start, end);
  const task = source.indexOf('const taskStarted = await codeTaskRecord');
  const intent = source.indexOf('const modelIntent = await codeTaskRecord');
  const call = source.indexOf('const r = await codeLLM');
  const result = source.indexOf('const modelRecorded = await codeTaskRecord');
  assert.ok(task >= 0 && task < intent, 'task identity is persisted before model work');
  assert.ok(intent < call && call < result, 'model intent is persisted before and result after model call');
  const taskStop = source.indexOf('if (!taskStarted) return');
  const intentStop = source.indexOf('if (!modelIntent) return');
  const resultStop = source.indexOf('if (!modelRecorded) return');
  const noModelResult = source.indexOf('if (!r.text)', result);
  assert.ok(taskStop > task && taskStop < intent, 'failed task-event persistence stops before any model intent');
  assert.ok(intentStop > intent && intentStop < call, 'failed model-intent persistence stops before codeLLM');
  assert.ok(resultStop > result && resultStop < noModelResult, 'failed model-result persistence stops before later model workflow steps');

  assert.match(source.slice(intent, call), /action: "model\.call\.started"/);
  assert.match(source.slice(result, result + 900), /action: "model\.call\.completed"/);
  assert.match(source.slice(task, task + 900), /agent_run_id: agentRunId/);
});

test('UEAP-WB-06 workflow run records inherit correlation identity and emit run.updated events', async () => {
  const h = loadTaskRecord();
  const first = await h.record(h.env, 'user-42', 'owner/project', 'task-root-0006', {
    agent_run_id: 'agent-run-test-0006', event: { type: 'created', action: 'task.received' }
  });
  const updated = await h.record(h.env, 'user-42', 'owner/project', first.task_id, {
    run_record: {
      request_id: 'request-6001', task_id: first.task_id, kind: 'verify',
      workflow: 'verify-project.yml', run_id: '6001', status: 'completed',
      conclusion: 'success', head_sha: 'a'.repeat(40),
      runs: [{ kind: 'preview', run_id: '6002', status: 'completed', conclusion: 'success' }]
    }
  });
  assert.equal(updated.correlation_id, first.correlation_id);
  const event = updated.events.at(-1);
  assert.equal(event.action, 'run.updated');
  assert.equal(event.run_id, '6001');
  assert.equal(event.result, 'success');
  assert.equal(event.correlation_id, first.correlation_id);
  const primary = updated.runs.find(run => run.request_id === 'request-6001');
  const child = updated.runs.find(run => run.request_id === 'request-6001:child:preview');
  assert.equal(primary.correlation_id, first.correlation_id);
  assert.equal(primary.agent_run_id, 'agent-run-test-0006');
  assert.equal(child.correlation_id, first.correlation_id);
});

test('UEAP-WB-07 model-call audit events identify the Agent run, not the initiating user', async () => {
  const h = loadTaskRecord();
  const task = await h.record(h.env, 'user-42', 'owner/project', 'task-agent-0007', {
    agent_run_id: 'agent-run-test-0007',
    actor_type: 'agent',
    event: { type: 'model_call_started', action: 'model.call.started', agent_run_id: 'agent-run-test-0007', actor: { type: 'user', id: 'spoofed' } }
  });
  const event = task.events[0];
  assert.equal(event.actor.type, 'agent');
  assert.equal(event.actor.id, 'agent-run-test-0007');
  assert.equal(event.action, 'model.call.started');
});
