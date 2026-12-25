'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'worker.js'), 'utf8');
const start = source.indexOf('const CODE_CHANNEL_RECORD_LOCKS = new Map();');
const end = source.indexOf('\n// ================= Slack 渠道集成', start);
assert.ok(start >= 0 && end > start);

const sandbox = {
  Date, console, Map, Promise, String, Number, Math, Array, Object, Set,
  codeExecutionContextNormalize: value => value,
  codeTaskId: value => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(value || '').trim()) ? String(value).trim() : ''
};
vm.runInNewContext(
  source.slice(start, end) +
  '\nglobalThis.record = codeChannelExecutionRecord; globalThis.recordBatch = codeChannelExecutionRecordBatch; globalThis.auditErr = codeChannelAuditErrorOf; globalThis.read = codeChannelExecutionLedgerRead; globalThis.recover = codeChannelExecutionLedgerRecover; globalThis.query = codeChannelExecutionEvidenceQuery; globalThis.isComplete = codeChannelExecutionLedgerIsComplete;',
  sandbox
);

function context(user = 'alice', task = 'task-ledger-1', request = 'req-ledger-1') {
  return {
    version: 1, user, repo: 'channel/openai_api', ref: 'events', task_id: task,
    operation: 'channel.openai_api.event', session: 'openai:' + request,
    policy: { ok: true, scope: { principal: user, taskKey: task, repo: 'channel/openai_api', ref: 'events' } },
    request_id: request, trace_id: request,
    ueap: { actor: user, parent_task_id: '', agent_run_id: task, evidence_refs: [] },
    at: new Date().toISOString()
  };
}

function kv(fail = () => false) {
  const rows = new Map();
  let puts = 0;
  return {
    rows,
    get puts() { return puts; },
    resetPuts() { puts = 0; },
    async get(key, type) {
      if (fail('get', key)) throw new Error('get failed');
      const v = rows.get(key);
      return type === 'json' && typeof v === 'string' ? JSON.parse(v) : v ?? null;
    },
    async put(key, value) {
      puts++;
      if (fail('put', key, value)) throw new Error('KV put() limit exceeded for the day.');
      rows.set(key, value);
    },
    async list({ prefix = '', limit = 1000, cursor = '' } = {}) {
      const all = [...rows.keys()].filter(k => k.startsWith(prefix)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const offset = cursor ? Number(cursor) : 0;
      const slice = all.slice(offset, offset + limit);
      const next = offset + slice.length;
      return { keys: slice.map(name => ({ name })), list_complete: next >= all.length, ...(next < all.length ? { cursor: String(next) } : {}) };
    }
  };
}

test('S5-LEDGER-RUNTIME-01: single-put embedded ledger keeps monotonic sequence past 100 events with 1 put per call', async () => {
  const env = { KV: kv() }, cx = context();
  for (let i = 1; i <= 125; i++) {
    const before = env.KV.puts;
    assert.ok(await sandbox.record(env, cx, { type: 'step', event_id: 'evt-' + i }, { stage: 'step_' + i }));
    assert.equal(env.KV.puts - before, 1, 'each audit record call must perform exactly 1 KV.put');
  }
  const primary = JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1'));
  assert.equal(primary.ledger_mode, 'embedded_v1');
  assert.equal(primary.evidence_sequence, 125);
  assert.equal(primary.events.length, 100);
  assert.equal([...env.KV.rows.keys()].filter(k => k.startsWith('evidence:ledger:')).length, 0);
  assert.equal(await sandbox.isComplete(env, cx, 125), true);
  assert.equal(await sandbox.isComplete(env, cx, 126), false);
});

test('S5-LEDGER-RUNTIME-02: batch write emits 1 KV.put for multiple preflight events, handles idempotency and concurrency', async () => {
  const env = { KV: kv() }, cx = context();
  const res = await sandbox.recordBatch(env, cx, [
    { type: 'request_received', event_id: 'pre-1' },
    { type: 'intent_declared', event_id: 'pre-2' },
    { type: 'authorization_decided', event_id: 'pre-3' }
  ], { status: 'accepted', stage: 'authorization_decided' });
  assert.ok(res);
  assert.equal(env.KV.puts, 1, '3 preflight events must coalesce into 1 KV.put');
  assert.equal(res.evidence_sequence, 3);
  const replay = await sandbox.record(env, cx, { type: 'request_received', event_id: 'pre-1' }, {});
  assert.equal(replay.evidence_sequence, 3);
  assert.equal(env.KV.puts, 1, 'duplicate event_id must not trigger KV.put');
  await Promise.all(Array.from({ length: 20 }, (_, i) => sandbox.record(env, cx, { type: 'parallel', event_id: 'p-' + i }, {})));
  const primary = JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1'));
  assert.equal(primary.evidence_sequence, 23);
  assert.equal(new Set(primary.events.map(e => e.evidence_id)).size, 23);
});

test('S2-LEDGER-RUNTIME-03: KV write failure returns null and preserves exact underlying error (no swallowing)', async () => {
  const env = { KV: kv(op => op === 'put') }, cx = context();
  assert.equal(await sandbox.record(env, cx, { type: 'terminal', event_id: 't-1' }, { status: 'completed' }), null);
  assert.match(sandbox.auditErr(cx), /KV put\(\) limit exceeded for the day\./);
});

test('S2-LEDGER-RUNTIME-04: ledger read is scoped by task, correlation, repository and user', async () => {
  const env = { KV: kv() }, alice = context('alice', 'task-a', 'trace-a'), bob = context('bob', 'task-a', 'trace-a');
  await sandbox.record(env, alice, { type: 'visible', event_id: 'alice-1' }, {});
  const aliceRows = await sandbox.read(env, alice, 100);
  const bobRows = await sandbox.read(env, bob, 100);
  assert.equal(aliceRows.length, 1);
  assert.equal(aliceRows[0].event.type, 'visible');
  assert.equal(bobRows.length, 0);
});

test('S2-LEDGER-RUNTIME-05: formal evidence query enforces user, repo, task, correlation and request binding', async () => {
  const env = { KV: kv() }, cx = context('alice', 'task-query001', 'req-query');
  await sandbox.record(env, cx, { type: 'visible', event_id: 'query-1' }, {});
  const ok = await sandbox.query(env, { user: 'alice', repo: 'channel/openai_api', taskId: 'task-query001', correlationId: 'req-query', requestId: 'req-query', limit: 10 });
  assert.equal(ok.ok, true);
  assert.equal(ok.entries.length, 1);
  assert.equal(ok.ledger_mode, 'embedded_v1');
  const crossUser = await sandbox.query(env, { user: 'bob', repo: 'channel/openai_api', taskId: 'task-query001', correlationId: 'req-query', requestId: 'req-query' });
  assert.equal(crossUser.status, 404);
  const wrongCorrelation = await sandbox.query(env, { user: 'alice', repo: 'channel/openai_api', taskId: 'task-query001', correlationId: 'wrong', requestId: 'req-query' });
  assert.equal(wrongCorrelation.entries.length, 0);
  const missingBinding = await sandbox.query(env, { user: 'alice', repo: 'channel/openai_api', taskId: 'task-query001', correlationId: 'req-query' });
  assert.equal(missingBinding.status, 400);
});

test('S2-LEDGER-RUNTIME-06: legacy partial separate-ledger record remains recoverable via query', async () => {
  const env = { KV: kv() }, cx = context();
  const ev = { type: 'terminal', event_id: 'legacy-1', correlation_id: cx.request_id, task_id: cx.task_id, evidence_id: cx.request_id + ':1' };
  env.KV.rows.set('execution:channel:openai_api:task-ledger-1', JSON.stringify({
    task_id: cx.task_id, execution_context: cx, request_id: cx.request_id, trace_id: cx.trace_id,
    evidence_sequence: 1, audit_status: 'partial', audit_error: 'evidence_ledger_write_failed',
    events: [ev], pending_ledger_events: [ev]
  }));
  const result = await sandbox.query(env, { user: 'alice', repo: 'channel/openai_api', taskId: 'task-ledger-1', correlationId: 'req-ledger-1', requestId: 'req-ledger-1' });
  assert.equal(result.ok, true);
  assert.equal(result.entries.length, 1);
  assert.ok(env.KV.rows.has('evidence:ledger:openai_api:task-ledger-1:1'));
  assert.equal(JSON.parse(env.KV.rows.get('execution:channel:openai_api:task-ledger-1')).audit_status, 'complete');
});

test('S2-LEDGER-RUNTIME-07: completeness verification follows KV cursor pages beyond 1000 legacy ledger rows', async () => {
  const env = { KV: kv() }, cx = context(), prefix = 'evidence:ledger:openai_api:' + cx.task_id + ':';
  for (let i = 1; i <= 1001; i++) env.KV.rows.set(prefix + i, JSON.stringify({
    evidence_id: 'req-ledger-1:' + i, correlation_id: 'req-ledger-1', task_id: cx.task_id,
    request_id: cx.request_id, trace_id: cx.trace_id, execution_context: cx
  }));
  assert.equal(await sandbox.isComplete(env, cx, 1001), true);
  env.KV.rows.delete(prefix + 1001);
  assert.equal(await sandbox.isComplete(env, cx, 1001), false);
});
