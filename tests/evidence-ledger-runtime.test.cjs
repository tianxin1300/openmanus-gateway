'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'worker.js'), 'utf8');
const start = source.indexOf('const CODE_CHANNEL_RECORD_LOCKS = new Map();');
const end = source.indexOf('\n// ================= Slack 渠道集成', start);
assert.ok(start >= 0 && end > start);
const sandbox = { Date, console, Map, Promise, String, Number, Math, Array, Object, Set,
  codeExecutionContextNormalize: value => value };
vm.runInNewContext(source.slice(start, end) + '\n' +
  'globalThis.record = codeChannelExecutionRecord; globalThis.read = codeChannelExecutionLedgerRead;', sandbox);

function context(user = 'alice', task = 'task-ledger-1', request = 'req-ledger-1') {
  return { version: 1, user, repo: 'channel/openai_api', ref: 'events', task_id: task,
    operation: 'channel.openai_api.event', session: 'openai:' + request,
    policy: { ok: true, scope: { principal: user, taskKey: task, repo: 'channel/openai_api', ref: 'events' } },
    request_id: request, trace_id: request, ueap: { actor: user, parent_task_id: '', agent_run_id: task, evidence_refs: [] }, at: new Date().toISOString() };
}
function kv(fail = () => false) {
  const rows = new Map();
  return { rows,
    async get(key, type) { if (fail('get', key)) throw new Error('get failed'); const v = rows.get(key); return type === 'json' && typeof v === 'string' ? JSON.parse(v) : v ?? null; },
    async put(key, value) { if (fail('put', key, value)) throw new Error('put failed'); rows.set(key, value); },
    async list({ prefix, limit }) { return { keys: [...rows.keys()].filter(k => k.startsWith(prefix)).slice(0, limit).map(name => ({ name })) }; }
  };
}

test('S5-LEDGER-RUNTIME-01: evidence sequence survives more than 100 events without overwriting ledger rows', async () => {
  const env = { KV: kv() }, cx = context();
  for (let i = 1; i <= 125; i++) assert.ok(await sandbox.record(env, cx, { type: 'step', event_id: 'event-' + i }, { status: 'accepted' }));
  const primary = JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1'));
  assert.equal(primary.evidence_sequence, 125);
  assert.equal(primary.events.length, 100);
  assert.equal(env.KV.rows.size, 126);
  assert.ok(env.KV.rows.has('evidence:ledger:openai_api:task-ledger-1:1'));
  assert.ok(env.KV.rows.has('evidence:ledger:openai_api:task-ledger-1:125'));
});

test('S5-LEDGER-RUNTIME-02: duplicate retries and concurrent events do not reuse evidence numbers', async () => {
  const env = { KV: kv() }, cx = context(), duplicate = { type: 'retryable', event_id: 'same-event' };
  const first = await sandbox.record(env, cx, duplicate, {});
  const replay = await sandbox.record(env, cx, duplicate, {});
  assert.equal(replay.evidence_sequence, first.evidence_sequence);
  await Promise.all(Array.from({ length: 40 }, (_, i) => sandbox.record(env, cx, { type: 'parallel', event_id: 'parallel-' + i }, {})));
  const primary = JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1'));
  assert.equal(primary.evidence_sequence, 41);
  const ids = [...env.KV.rows.keys()].filter(k => k.startsWith('evidence:ledger:')).map(k => k.split(':').pop());
  assert.equal(new Set(ids).size, 41);
});

test('S2-LEDGER-RUNTIME-03: primary success plus ledger failure is partial and returns failure', async () => {
  const env = { KV: kv((op, key) => op === 'put' && key.startsWith('evidence:ledger:')) }, cx = context();
  assert.equal(await sandbox.record(env, cx, { type: 'terminal', event_id: 'terminal-1' }, { status: 'completed' }), null);
  const primary = JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1'));
  assert.equal(primary.audit_status, 'partial');
  assert.equal(primary.audit_error, 'evidence_ledger_write_failed');
});

test('S2-LEDGER-RUNTIME-04: ledger read is scoped by task, correlation, repository and user', async () => {
  const env = { KV: kv() }, alice = context('alice', 'task-a', 'trace-a'), bob = context('bob', 'task-a', 'trace-a');
  await sandbox.record(env, alice, { type: 'visible', event_id: 'alice-1' }, {});
  await sandbox.record(env, bob, { type: 'foreign', event_id: 'bob-1' }, {});
  const rows = await sandbox.read(env, alice, 100);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].execution_context.user, 'alice');
  assert.equal(rows[0].event.type, 'visible');
});
