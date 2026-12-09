'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function readRel(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

function createKv(initial = []) {
  const store = new Map(initial);
  const reads = [];
  const writes = [];
  return {
    store,
    reads,
    writes,
    kv: {
      async get(key, type) {
        reads.push(String(key));
        const val = store.get(String(key));
        if (val == null) return null;
        return type === 'json' ? JSON.parse(String(val)) : val;
      },
      async put(key, value) {
        writes.push(String(key));
        store.set(String(key), String(value));
      },
      async delete(key) {
        store.delete(String(key));
      },
      async list({ prefix = '' } = {}) {
        return {
          keys: [...store.keys()]
            .filter(k => k.startsWith(prefix))
            .map(name => ({ name }))
        };
      }
    }
  };
}

test('Worker GET/HEAD /healthz responds as infrastructure-only liveness probe without hitting KV', async () => {
  const { default: worker } = await import('../worker.js');
  const { kv, reads } = createKv();
  const env = { KV: kv };

  const getRes = await worker.fetch(new Request('https://worker.test/healthz', { method: 'GET' }), env, {});
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('Cache-Control'), 'no-store');
  const body = await getRes.json();
  assert.deepEqual(body, {
    ok: true,
    runtime: 'cloudflare-worker',
    status: 'ok',
    probe_scope: 'infrastructure_only'
  });

  const headRes = await worker.fetch(new Request('https://worker.test/healthz', { method: 'HEAD' }), env, {});
  assert.equal(headRes.status, 200);
  assert.equal(await headRes.text(), '');
  assert.equal(reads.length, 0, '/healthz must stay lightweight and avoid KV reads');
});

test('Worker /api/chat enforces REQUIRE_LOGIN when set, blocks anonymous repo/code_mode, and isolates anonymous state', async () => {
  const { default: worker } = await import('../worker.js');
  const { kv, reads, writes } = createKv([
    ['fsturn:web:alice:alice', JSON.stringify({ user: 'hi', reply: 'secret', at: Date.now() })],
    ['fspend:web:alice:alice', JSON.stringify({ tool: 'todo', args: { action: 'list' }, at: Date.now() })]
  ]);

  // 1. Fail-closed when REQUIRE_LOGIN === "1"
  const lockedRes = await worker.fetch(
    new Request('https://worker.test/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '你好' })
    }),
    { KV: kv, REQUIRE_LOGIN: '1' },
    {}
  );
  assert.equal(lockedRes.status, 401);

  // 2. Block anonymous callers from repo or code_mode even when REQUIRE_LOGIN is unset
  for (const body of [{ message: '改代码', repo: 'owner/app' }, { message: '改代码', code_mode: true }]) {
    const blockedRes = await worker.fetch(
      new Request('https://worker.test/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }),
      { KV: kv },
      {}
    );
    assert.equal(blockedRes.status, 401);
  }

  // 3. Ordinary anonymous chat works without reading/writing shared web:web or foreign chat_id KV state
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ reply: '你好，这是普通匿名回复。', awaiting: true }) } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  try {
    reads.length = 0;
    writes.length = 0;
    const anonRes = await worker.fetch(
      new Request('https://worker.test/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: '你好', chat_id: 'web:alice' })
      }),
      { KV: kv, GROQ_KEYS: 'mock-key-for-local-test' },
      {}
    );
    assert.equal(anonRes.status, 200);
    const payload = await anonRes.json();
    assert.equal(payload.ok, true);
    assert.equal(reads.some(k => k.includes('alice') || k.includes('web:web')), false, 'anonymous chat must not read alice or shared web:web KV keys');
    assert.equal(writes.some(k => k.includes('alice') || k.includes('web:web') || k.startsWith('fsturn:')), false, 'anonymous chat must not persist shared or turn KV keys');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Worker /api/chat rejects an anonymous model write-tool call before execution and persistence', async () => {
  const { default: worker } = await import('../worker.js');
  const { kv, reads, writes } = createKv();
  const modelCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    modelCalls.push(String(url));
    assert.match(String(url), /api\.groq\.com\/openai\/v1\/chat\/completions/, 'anonymous tool test must reach only the mocked model endpoint');
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({
        tool: 'create_doc',
        args: { title: '不应创建', content: '匿名写入测试' }
      }) } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const response = await worker.fetch(
      new Request('https://worker.test/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: '请创建一份文档' })
      }),
      { KV: kv, GROQ_KEYS: 'mock-key-for-local-test' },
      {}
    );
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.ok(payload.steps.length >= 1);
    assert.ok(payload.steps.every(step => step.tool === 'create_doc' && step.ok === false && /策略拒绝/.test(step.text)));
    assert.ok(modelCalls.length >= 1);
    assert.equal(writes.length, 0, 'anonymous rejected write must not persist KV state');
    assert.equal(reads.some(key => key.startsWith('fspend:') || key.startsWith('fsturn:')), false, 'anonymous rejected write must not read pending or turn state');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Shared GatewayClient handles URL resolution, Bearer headers, 401 clearing, todoAsk, and ToolHubStore', async () => {
  const storage = new Map([['openmanus_token', 'tok-local']]);
  const calls = [];
  let unauthorizedMsg = '';
  const statusEvents = [];
  const sandbox = {
    window: null,
    location: { hostname: 'chat.example.pages.dev', search: '?gateway=https://evil.example/' },
    DEPLOY_CONFIG: undefined,
    Headers,
    URL,
    URLSearchParams,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    fetch: async (url, opts) => {
      calls.push({ url, headers: new Headers(opts && opts.headers) });
      if (String(url).endsWith('/api/connectors')) {
        return {
          ok: true,
          status: 200,
          async json() { return { connectors: [{ id: 'search', name: '搜索', status: 'connected' }], groups: [] }; }
        };
      }
      if (String(url).endsWith('/api/unauthorized')) {
        return { ok: false, status: 401, async text() { return ''; }, async json() { return {}; } };
      }
      return { ok: true, status: 200, async text() { return JSON.stringify({ ok: true, reply: '来自 GatewayClient' }); } };
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(readRel('frontend/gateway-client.js'), sandbox, { filename: 'frontend/gateway-client.js' });
  vm.runInNewContext(readRel('frontend/workspace-stores.js'), sandbox, { filename: 'frontend/workspace-stores.js' });

  const html = readRel('frontend/index.html');
  const start = html.indexOf('async function todoAsk(prompt) {');
  const end = html.indexOf('async function todoAskUI(prompt)', start);
  sandbox.getChat = () => ({ msgs: [{ role: 'user', text: '测试任务' }] });
  vm.runInNewContext(html.slice(start, end) + '\nglobalThis.todoAsk = todoAsk;', sandbox, { filename: 'frontend/index.html#todoAsk' });

  // Preview .pages.dev ignores untrusted ?gateway= and defaults to relative ""
  assert.equal(sandbox.GatewayClient.getBaseUrl(), '');
  sandbox.GatewayClient.setBaseUrl('https://preview.example.workers.dev');
  assert.equal(sandbox.GatewayClient.getBaseUrl(), 'https://preview.example.workers.dev');

  // Only the configured Gateway origin receives the automatic token.
  await sandbox.GatewayClient.fetch('/api/same-origin');
  assert.equal(calls.at(-1).url, 'https://preview.example.workers.dev/api/same-origin');
  assert.equal(calls.at(-1).headers.get('Authorization'), 'Bearer tok-local');
  await sandbox.GatewayClient.fetch('https://third-party.example/api/data');
  assert.equal(calls.at(-1).headers.get('Authorization'), null);
  await sandbox.GatewayClient.fetch('http://preview.example.workers.dev/api/data');
  assert.equal(calls.at(-1).headers.get('Authorization'), null);
  await sandbox.GatewayClient.fetch('https://preview.example.workers.dev:8443/api/data');
  assert.equal(calls.at(-1).headers.get('Authorization'), null);
  assert.equal(sandbox.GatewayClient.resolveRequestUrl('api/relative'), 'https://preview.example.workers.dev/api/relative');
  assert.throws(() => sandbox.GatewayClient.resolveRequestUrl('javascript:alert(1)'), /请求 URL 无效/);

  // todoAsk uses GatewayClient base + Bearer token
  calls.length = 0;
  const reply = await sandbox.todoAsk('拆解步骤');
  assert.equal(reply, '来自 GatewayClient');
  assert.equal(calls[0].url, 'https://preview.example.workers.dev/api/chat');
  assert.equal(calls[0].headers.get('Authorization'), 'Bearer tok-local');

  // ToolHubStore delegates to GatewayClient when options omit fetchImpl/gateway
  const storeState = await sandbox.WorkspaceStores.ToolHubStore.refresh({
    hasAuth: () => sandbox.GatewayClient.isAuthenticated()
  });
  assert.equal(storeState.status, 'ready');
  assert.equal(calls[1].url, 'https://preview.example.workers.dev/api/connectors');
  assert.equal(calls[1].headers.get('Authorization'), 'Bearer tok-local');

  // 401 clears token and invokes unauthorized handler while preserving Response.
  sandbox.GatewayClient.setUnauthorizedHandler(msg => { unauthorizedMsg = msg; });
  sandbox.GatewayClient.setStatusHandler(event => statusEvents.push(event));
  const unauthorized = await sandbox.GatewayClient.fetch('/api/unauthorized');
  assert.equal(unauthorized.status, 401);
  assert.equal(unauthorizedMsg, '登录已失效，请重新登录');
  assert.equal(statusEvents.at(-1).message, '登录已失效，请重新登录');
  assert.equal(sandbox.GatewayClient.getToken(), '');
  assert.equal(storage.has('openmanus_token'), false);

  storage.set('openmanus_token', 'tok-still-valid');
  sandbox.GatewayClient.setToken('tok-still-valid');
  sandbox.fetch = async (url, opts) => {
    calls.push({ url, headers: new Headers(opts && opts.headers) });
    const status = String(url).endsWith('/forbidden') ? 403 : 503;
    return { ok: false, status, async json() { return {}; } };
  };
  const forbidden = await sandbox.GatewayClient.fetch('/forbidden');
  assert.equal(forbidden.status, 403);
  assert.equal(statusEvents.at(-1).message, '权限不足，无法完成此请求');
  assert.equal(sandbox.GatewayClient.getToken(), 'tok-still-valid');
  const unavailable = await sandbox.GatewayClient.fetch('/unavailable');
  assert.equal(unavailable.status, 503);
  assert.equal(statusEvents.at(-1).message, '网关服务暂不可用，请稍后重试');
  assert.equal(sandbox.GatewayClient.getToken(), 'tok-still-valid');
});

test('Control Tower exported API snippet matches real Worker /api/chat contract', () => {
  const sandbox = { window: null, URL };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(readRel('frontend/control-tower/api.js'), sandbox, { filename: 'frontend/control-tower/api.js' });

  const snippet = sandbox.CTApi.buildGatewayClientSnippet('https://gateway.example.workers.dev', {
    id: 'assistant-ops',
    execMode: 'plan',
    modelPref: 'default',
    temperature: 0.2,
    maxTokens: 1024
  });
  assert.match(snippet, /https:\/\/gateway\.example\.workers\.dev\/api\/chat/);
  assert.match(snippet, /message:\s*userPrompt/);
  assert.match(snippet, /chat_id:\s*chatId \|\| undefined/);
  assert.doesNotMatch(snippet, /assistant_id:/);
  assert.doesNotMatch(snippet, /execution_mode:/);
  assert.doesNotMatch(snippet, /model_preference:/);
  assert.doesNotMatch(snippet, /\bprompt:\s*userPrompt/);
});
