'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function fixtureKV({ fail = false, user = 'alice' } = {}) {
  const rows = new Map();
  const taskId = 'task-api-query001';
  const context = { version: 1, user: 'alice', repo: 'channel/openai_api', ref: 'events', task_id: taskId,
    operation: 'channel.openai_api.event', session: 'openai:req-api-query', policy: { ok: true }, request_id: 'req-api-query', trace_id: 'trace-api-query', ueap: {}, at: new Date().toISOString() };
  rows.set('token:token-query', user);
  rows.set('execution:channel:openai_api:' + taskId, JSON.stringify({ audit_status: 'complete', execution_context: context }));
  rows.set('evidence:ledger:openai_api:' + taskId + ':1', JSON.stringify({ version: 1, evidence_id: 'trace-api-query:1', correlation_id: 'trace-api-query', task_id: taskId, request_id: 'req-api-query', trace_id: 'trace-api-query', execution_context: context, event: { type: 'terminal' } }));
  return { rows,
    async get(key, type) { if (fail && key !== 'agg') throw new Error('KV unavailable'); const value = rows.get(key); return type === 'json' && typeof value === 'string' ? JSON.parse(value) : value ?? null; },
    async put(key, value) { if (fail) throw new Error('KV unavailable'); rows.set(key, value); },
    async list({ prefix, limit }) { if (fail) throw new Error('KV unavailable'); return { list_complete: true, keys: [...rows.keys()].filter(key => key.startsWith(prefix)).slice(0, limit).map(name => ({ name })) }; }
  };
}

async function fetchEvidence(env, query = '') {
  const { default: worker } = await import('../worker.js');
  return worker.fetch(new Request('https://worker.test/api/code/evidence' + query), env, { waitUntil() {} });
}

const base = '?repo=channel%2Fopenai_api&task_id=task-api-query001&correlation_id=trace-api-query&request_id=req-api-query&token=token-query';

test('S2-EVIDENCE-API-01: Worker.fetch returns only the authenticated user/task/correlation evidence', async () => {
  const response = await fetchEvidence({ KV: fixtureKV() }, base);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.entries.length, 1);
  assert.equal(body.entries[0].task_id, 'task-api-query001');
});

test('S2-EVIDENCE-API-02: missing authentication and cross-user access are rejected', async () => {
  const unauthenticated = await fetchEvidence({ KV: fixtureKV() }, base.replace('&token=token-query', ''));
  assert.equal(unauthenticated.status, 401);
  const crossUser = await fetchEvidence({ KV: fixtureKV({ user: 'bob' }) }, base);
  assert.equal(crossUser.status, 404);
});

test('S2-EVIDENCE-API-03: wrong correlation yields an empty result and KV failure is fail-closed', async () => {
  const empty = await fetchEvidence({ KV: fixtureKV() }, base.replace('trace-api-query', 'trace-wrong'));
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).entries, []);
  const failed = await fetchEvidence({ KV: fixtureKV({ fail: true }) }, base);
  assert.equal(failed.status, 503, 'token lookup failure must not become an evidence result');
});
