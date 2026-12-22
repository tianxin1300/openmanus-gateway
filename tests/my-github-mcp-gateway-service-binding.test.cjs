'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHmac, webcrypto } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const mcpSrc = fs.readFileSync(path.join(ROOT, 'integrations/my-github-mcp/worker.js'), 'utf8');
const gatewaySrc = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');

const SECRET = 'mcp-test-service-secret-value-0001';
const REPO = 'tianxin1300/openmanus-gateway';
const CODE_OWNER = '19279885917';
const AGENT_USER = 'agent@example.com';
const TASK_ID = 'task-151144c0-785a-489f-afca-54aa1f156632';
const REQ_ID = 'mcp-fbd6251c0aac77656856e217f04fa3d2d04ef0c21dfb1bd8';
const TARGET_REF = 'code/openmanus-gateway-1797850673434-e38a8aacb170c8d3';

const mcpWorkerPromise = import('data:text/javascript;base64,' + Buffer.from(mcpSrc).toString('base64')).then(m => m.default);

function makeRpc(args) {
  return new Request('https://mcp.test/mcp', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_task_status', arguments: args } })
  });
}

function signTaskStatusRequest(taskId, overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const ctx = {
    iss: 'my-github-mcp', aud: 'openmanus-gateway-task-status', scope: 'task.status.read',
    method: 'POST', path: '/api/internal/mcp/task-status',
    iat: now, exp: now + 60, repo: REPO, task_id: taskId, nonce: 'nonce-1234567890-abcdef',
    ...overrides
  };
  const payload = Buffer.from(JSON.stringify(ctx)).toString('base64url');
  const sig = createHmac('sha256', SECRET).update(payload).digest('base64url');
  return new Request('https://gateway.internal/api/internal/mcp/task-status', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + SECRET,
      'X-Openmanus-Context': payload,
      'X-Openmanus-Signature': sig,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ task_id: taskId })
  });
}

function loadGatewayTaskStatusRoute(consoleSink = []) {
  const start = gatewaySrc.indexOf('if (path === "/api/internal/mcp/task-status" && request.method === "POST")');
  const end = gatewaySrc.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', start);
  assert.ok(start > 0 && end > start);
  const verifyStart = gatewaySrc.indexOf('async function codeMcpVerifyTaskStatusContext');
  const verifyEnd = gatewaySrc.indexOf('\nasync function codeRunnerUpdate', verifyStart);
  assert.ok(verifyStart > 0 && verifyEnd > verifyStart);
  const code = [
    gatewaySrc.slice(verifyStart, verifyEnd),
    'async function handleTaskStatus(request, env, runnerFn) {',
    '  const path = "/api/internal/mcp/task-status";',
    '  const codeRunnerCall = runnerFn;',
    gatewaySrc.slice(start, end),
    '  return json({ ok: false }, 404);',
    '}',
    'module.exports = { handleTaskStatus };'
  ].join('\n');
  const sandbox = {
    module: { exports: {} },
    Response, Request, Headers, URL, TextEncoder, TextDecoder, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Set,
    encodeURIComponent, atob, btoa, crypto: webcrypto,
    console: {
      info: (...a) => consoleSink.push(['info', ...a]),
      warn: (...a) => consoleSink.push(['warn', ...a]),
      error: (...a) => consoleSink.push(['error', ...a])
    },
    json: (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } }),
    codeTaskId: v => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(v || '')) ? String(v) : '',
    codeRunnerNamespace: env => env && env.CODE_RUNNER || null,
    codeMcpSafeEqual: (a, b) => String(a || '') === String(b || '') && !!a,
    codeMcpVerifyServiceContext: null,
    codeBase64UrlDecode: s => {
      const b64 = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
      return Buffer.from(b64 + '='.repeat((4 - b64.length % 4) % 4), 'base64');
    }
  };
  vm.runInNewContext(code, sandbox, { filename: 'gateway-task-status.slice.js' });
  return sandbox.module.exports.handleTaskStatus;
}

function makeKV(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  const writes = [];
  const deletes = [];
  return {
    store, writes, deletes,
    async get(k, type) {
      if (!store.has(k)) return null;
      const raw = store.get(k);
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(k, v) { writes.push(k); store.set(k, String(v)); },
    async delete(k) { deletes.push(k); store.delete(k); }
  };
}

function makeCanonicalRecords(owner = CODE_OWNER, overrides = {}) {
  const base = {
    owner_user: owner, repo: REPO, task_id: TASK_ID, request_id: REQ_ID,
    target_workflow: 'test-project.yml', target_ref: TARGET_REF, target_request_id: REQ_ID,
    ...overrides
  };
  return {
    ['code:mcp-task-repo:' + encodeURIComponent(REPO) + ':' + TASK_ID]: base,
    ['code:mcp-task:' + encodeURIComponent(owner) + ':' + TASK_ID]: base,
    ['code:mcp-runner:' + REQ_ID]: { ...base, created_at: '2026-12-22T12:00:00Z' }
  };
}

test('SB-01: my-github-mcp removes public GATEWAY_TASK_STATUS_URL and routes get_task_status through env.GATEWAY', async () => {
  assert.doesNotMatch(mcpSrc, /GATEWAY_TASK_STATUS_URL/);
  assert.match(mcpSrc, /GATEWAY_TASK_STATUS_INTERNAL_URL\s*=\s*"https:\/\/gateway\.internal\/api\/internal\/mcp\/task-status"/);
  assert.doesNotMatch(mcpSrc, /fetch\(GATEWAY_TASK_STATUS/);
});

test('SB-02: missing env.GATEWAY binding fails closed with task_status_gateway_binding_unavailable and zero global fetch', async () => {
  const mcpWorker = await mcpWorkerPromise;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('must_never_fallback_to_global_fetch'); };
  try {
    const res = await mcpWorker.fetch(makeRpc({ task_id: TASK_ID }), { MCP_DISPATCH_TOKEN: SECRET }, {});
    const body = await res.json();
    assert.equal(body.error.message, 'task_status_gateway_binding_unavailable');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('SB-03: non-2xx and invalid JSON from env.GATEWAY are preserved as errors', async () => {
  const mcpWorker = await mcpWorkerPromise;
  const binding503 = { async fetch() { return new Response(JSON.stringify({ ok: false, code: 'RUNNER_STATUS_UNAVAILABLE' }), { status: 503 }); } };
  const r1 = await (await mcpWorker.fetch(makeRpc({ task_id: TASK_ID }), { MCP_DISPATCH_TOKEN: SECRET, GATEWAY: binding503 }, {})).json();
  assert.equal(r1.error.message, 'RUNNER_STATUS_UNAVAILABLE');

  const bindingBadJson = { async fetch() { return new Response('<html>502</html>', { status: 502 }); } };
  const r2 = await (await mcpWorker.fetch(makeRpc({ task_id: TASK_ID }), { MCP_DISPATCH_TOKEN: SECRET, GATEWAY: bindingBadJson }, {})).json();
  assert.equal(r2.error.message, 'task_status_read_failed_http_502');
});

test('SB-04: Gateway task-status finds CODE_OWNER task even when AGENT_USER differs, preserves request_id, zero KV writes', async () => {
  const logs = [];
  const handle = loadGatewayTaskStatusRoute(logs);
  const kv = makeKV(makeCanonicalRecords(CODE_OWNER));
  const env = { KV: kv, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET };
  const runnerStub = async (_e, owner, reqId, action) => {
    assert.equal(owner, CODE_OWNER);
    assert.equal(reqId, REQ_ID);
    if (action === 'state') {
      return { ok: true, runner: { owner_user: CODE_OWNER, repo: REPO, task_id: TASK_ID, request_id: REQ_ID, target_workflow: 'test-project.yml', target_ref: TARGET_REF, target_request_id: REQ_ID, status: 'completed', conclusion: 'success', log_sequence: 5 } };
    }
    return { ok: true, sequence: 5, uploader_confirmed_count: 5, last_pushed_sequence: 5, log_delivery_complete: true, last_received_record: { event_type: 'stream_complete', sequence: 5, source_sequence: 5, uploader_confirmed_count: 5 } };
  };
  const res = await handle(signTaskStatusRequest(TASK_ID), env, runnerStub);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.found, true);
  assert.equal(data.request_id, REQ_ID);
  assert.equal(data.target_request_id, REQ_ID);
  assert.equal(data.owner_source, 'code_owner');
  assert.equal(data.log_delivery_state, 'delivered');
  assert.equal(kv.writes.length, 0);
  assert.equal(kv.deletes.length, 0);
  const joinedLogs = JSON.stringify(logs);
  assert.ok(joinedLogs.includes('task_status_route_entered'));
  assert.ok(joinedLogs.includes('task_status_response'));
  assert.ok(!joinedLogs.includes(SECRET), 'logs must never contain secrets');
});

test('SB-05: Gateway task-status strictly reads historical AGENT_USER task without mutating KV', async () => {
  const handle = loadGatewayTaskStatusRoute();
  const kv = makeKV(makeCanonicalRecords(AGENT_USER));
  const env = { KV: kv, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET };
  const runnerStub = async (_e, owner, reqId, action) => {
    assert.equal(owner, AGENT_USER);
    if (action === 'state') {
      return { ok: true, runner: { owner_user: AGENT_USER, repo: REPO, task_id: TASK_ID, request_id: REQ_ID, target_workflow: 'test-project.yml', target_ref: TARGET_REF, target_request_id: REQ_ID, status: 'cancelled', conclusion: 'cancelled' } };
    }
    return { ok: true, sequence: 2, uploader_confirmed_count: 2, last_pushed_sequence: 2, log_delivery_complete: false };
  };
  const res = await handle(signTaskStatusRequest(TASK_ID), env, runnerStub);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.found, true);
  assert.equal(data.owner_source, 'legacy_agent_user');
  assert.equal(data.request_id, REQ_ID);
  assert.equal(kv.writes.length, 0);
  assert.equal(kv.deletes.length, 0);
});

test('SB-06: owner mismatch, index mismatch, and unknown task return distinct structured responses', async () => {
  const logs = [];
  const handle = loadGatewayTaskStatusRoute(logs);

  // Unknown owner in repoIndex => 409 TASK_IDENTITY_MISMATCH
  const kvBadOwner = makeKV(makeCanonicalRecords('intruder-user'));
  const rBadOwner = await handle(signTaskStatusRequest(TASK_ID), { KV: kvBadOwner, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET }, async () => null);
  assert.equal(rBadOwner.status, 409);
  const bBadOwner = await rBadOwner.json();
  assert.equal(bBadOwner.code, 'TASK_IDENTITY_MISMATCH');
  assert.equal(bBadOwner.identity_mismatch, true);

  // requestIndex target_request_id conflict => 409 TASK_IDENTITY_MISMATCH
  const conflictRecords = makeCanonicalRecords(CODE_OWNER);
  conflictRecords['code:mcp-runner:' + REQ_ID].target_request_id = 'mcp-' + '9'.repeat(48);
  const kvConflict = makeKV(conflictRecords);
  const rConflict = await handle(signTaskStatusRequest(TASK_ID), { KV: kvConflict, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET }, async () => null);
  assert.equal(rConflict.status, 409);
  const bConflict = await rConflict.json();
  assert.equal(bConflict.code, 'TASK_IDENTITY_MISMATCH');
  assert.ok(bConflict.mismatches.includes('request_index.target_request_id'));

  // Truly absent task => 200 { ok: true, found: false }
  const kvEmpty = makeKV({});
  const rEmpty = await handle(signTaskStatusRequest(TASK_ID), { KV: kvEmpty, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET }, async () => null);
  assert.equal(rEmpty.status, 200);
  const bEmpty = await rEmpty.json();
  assert.equal(bEmpty.ok, true);
  assert.equal(bEmpty.found, false);
});

test('SB-07: Runner DO unavailable or mismatched returns 503 RUNNER_STATUS_UNAVAILABLE', async () => {
  const handle = loadGatewayTaskStatusRoute();
  const kv = makeKV(makeCanonicalRecords(CODE_OWNER));
  const env = { KV: kv, CODE_RUNNER: {}, CODE_OWNER, AGENT_USER, MCP_DISPATCH_TOKEN: SECRET };

  const rUnavail = await handle(signTaskStatusRequest(TASK_ID), env, async () => null);
  assert.equal(rUnavail.status, 503);
  assert.equal((await rUnavail.json()).code, 'RUNNER_STATUS_UNAVAILABLE');

  const rMismatch = await handle(signTaskStatusRequest(TASK_ID), env, async (_e, _u, _r, action) => {
    if (action === 'state') {
      return { ok: true, runner: { owner_user: CODE_OWNER, repo: REPO, task_id: 'task-other-00000001', request_id: REQ_ID, target_workflow: 'test-project.yml', target_ref: TARGET_REF, target_request_id: REQ_ID } };
    }
    return { ok: true, sequence: 0 };
  });
  assert.equal(rMismatch.status, 503);
  const bMismatch = await rMismatch.json();
  assert.equal(bMismatch.code, 'RUNNER_STATUS_UNAVAILABLE');
  assert.equal(bMismatch.identity_mismatch, true);
});
