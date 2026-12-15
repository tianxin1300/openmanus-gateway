'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

async function loadWorker() {
  return (await import('../worker.js')).default;
}

function jsonValue(value, type) {
  if (value == null) return null;
  return type === 'json' && typeof value === 'string' ? JSON.parse(value) : value;
}

test('MEMORY-RUNTIME-001: /api/code does not replace project memory when KV read fails', async () => {
  const worker = await loadWorker();
  const memoryKey = 'code:memory:owner:owner/app';
  const originalMemory = JSON.stringify([{ id: 'old-memory', kind: 'chat', repo: 'owner/app', text: 'keep this', at: '2026-12-13T00:00:00.000Z' }]);
  const data = new Map([
    ['token:owner-token', 'owner'],
    [memoryKey, originalMemory]
  ]);
  const writes = [];
  const kv = {
    async get(key, type) {
      if (String(key) === memoryKey) throw new Error('injected project memory read failure');
      return jsonValue(data.get(String(key)), type);
    },
    async put(key, value) { writes.push(String(key)); data.set(String(key), String(value)); },
    async list() { return { keys: [] }; }
  };
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => { upstreamCalls++; throw new Error('unexpected external call'); };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/code', {
      method: 'POST',
      headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '请用一句话说明项目状态' })
    }), { KV: kv, CODE_OWNER: 'owner', AGENT_USER: 'owner', CODE_REPOS: 'owner/app' }, {});
    await response.text();
    assert.equal(response.status, 502, 'code assistant should report that no model is available in this fixture');
    assert.equal(upstreamCalls, 0, 'the fixture must not call a real model or external service');
    assert.equal(data.get(memoryKey), originalMemory, 'the previous project memory must remain unchanged');
    assert.equal(writes.includes(memoryKey), false, 'no project-memory write may follow a failed read');
  } finally { globalThis.fetch = originalFetch; }
});

test('MEMORY-RUNTIME-002: OpenAI Worker.fetch does not replace chat history when KV read fails', async () => {
  const worker = await loadWorker();
  const beijingDay = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const memoryKey = 'mem:chat:owner:' + beijingDay;
  const originalMemory = JSON.stringify([{ role: 'user', text: 'keep this prior conversation', at: Date.now() - 1000 }]);
  const data = new Map([[memoryKey, originalMemory]]);
  const writes = [];
  let memoryReadFailures = 0;
  const kv = {
    async get(key, type) {
      if (String(key).startsWith('mem:chat:owner:')) {
        memoryReadFailures++;
        throw new Error('injected chat memory read failure');
      }
      return jsonValue(data.get(String(key)), type);
    },
    async put(key, value) { writes.push(String(key)); data.set(String(key), String(value)); },
    async list() { return { keys: [] }; }
  };
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => { upstreamCalls++; throw new Error('unexpected external call'); };
  try {
    const response = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-request-id': 'memory-read-failure-runtime' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '请回答一个简单问题' }] })
    }), { KV: kv, AGENT_USER: 'owner' }, { waitUntil() {} });
    await response.text();
    assert.equal(response.status, 200, 'the chat response wrapper remains compatible while memory persistence fails closed');
    assert.ok(memoryReadFailures > 0, 'the injected KV failure must be reached through Worker.fetch');
    assert.equal(upstreamCalls, 0, 'the fixture must not call a real model or external service');
    assert.equal(data.get(memoryKey), originalMemory, 'the prior chat memory must remain unchanged');
    assert.equal(writes.some(key => key.startsWith('mem:chat:owner:')), false, 'no chat-memory write may follow a failed read');
  } finally { globalThis.fetch = originalFetch; }
});
