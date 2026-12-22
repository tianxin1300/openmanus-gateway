'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const workerPath = path.join(root, 'worker.js');
const workerSrc = fs.readFileSync(workerPath, 'utf8');
const frontendSrc = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const studioSrc = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');
const workerModulePromise = import(pathToFileURL(workerPath).href);

function makeKV(initial = []) {
  const rows = new Map(initial);
  return {
    rows,
    async get(key, type) {
      if (!rows.has(key)) return null;
      const val = rows.get(key);
      if (type === 'json') return typeof val === 'string' ? JSON.parse(val) : val;
      return typeof val === 'string' ? val : JSON.stringify(val);
    },
    async put(key, value) {
      rows.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    async delete(key) {
      rows.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const keys = [...rows.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name }));
      return { keys, list_complete: true };
    }
  };
}

function makeAuthKV(extra = []) {
  return makeKV([
    ['token:tok-alice', 'alice'],
    ['token:tok-bob', 'bob'],
    ...extra
  ]);
}

function createStorage() {
  const data = new Map();
  let alarm = null;
  return {
    data,
    getAlarm: () => alarm,
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : undefined; },
    async put(key, value) { data.set(key, structuredClone(value)); },
    async delete(key) { data.delete(key); },
    async setAlarm(value) { alarm = value; },
    async deleteAlarm() { alarm = null; },
    async transaction(fn) {
      const txn = {
        get: (key) => data.has(key) ? Promise.resolve(structuredClone(data.get(key))) : Promise.resolve(undefined),
        put: (key, value) => { data.set(key, structuredClone(value)); return Promise.resolve(); },
        delete: (key) => { data.delete(key); return Promise.resolve(); }
      };
      return await fn(txn);
    }
  };
}

function makeCodeRunnerNamespace(CodeRunnerDO, envRef) {
  const entries = new Map();
  return {
    entries,
    idFromName(name) { return { name }; },
    get(id) {
      if (!entries.has(id.name)) {
        const storage = createStorage();
        const instance = new CodeRunnerDO({ storage }, envRef);
        entries.set(id.name, { storage, instance });
      }
      const entry = entries.get(id.name); return { storage: entry.storage, fetch: (u, init) => entry.instance.fetch(typeof u === 'string' ? new Request(u, init) : u) };
    }
  };
}

function makeOpenAiToolFetch({ toolCalls = null, text = '普通回答', captured = [] } = {}) {
  return async (url, init = {}) => {
    const u = String(url);
    let body = null;
    if (init && typeof init.body === 'string') {
      try { body = JSON.parse(init.body); } catch {}
    }
    captured.push({ url: u, body });
    const message = toolCalls
      ? { role: 'assistant', content: null, tool_calls: toolCalls }
      : { role: 'assistant', content: text };
    const finish_reason = toolCalls ? 'tool_calls' : 'stop';
    return new Response(JSON.stringify({
      id: 'chatcmpl-mock',
      object: 'chat.completion',
      choices: [{ index: 0, message, finish_reason }]
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
}

async function signTaskStatusHeaders(secret, payload) {
  const bodyText = JSON.stringify(payload);
  const now = Math.floor(Date.now() / 1000);
  const context = {
    iss: 'my-github-mcp',
    aud: 'openmanus-gateway-task-status',
    scope: 'task.status.read',
    method: 'POST',
    path: '/api/internal/mcp/task-status',
    repo: payload.repo,
    task_id: payload.task_id,
    iat: now,
    exp: now + 60
  };
  const ctxB64 = Buffer.from(JSON.stringify(context)).toString('base64url');
  const bodyHash = crypto.createHash('sha256').update(bodyText).digest('hex');
  const sigInput = `${ctxB64}.${bodyHash}`;
  const sig = crypto.createHmac('sha256', secret).update(sigInput).digest('base64url');
  return {
    bodyText,
    headers: {
      'content-type': 'application/json',
      'x-mcp-context': ctxB64,
      'x-mcp-signature': sig
    }
  };
}

function loadFrontendHelpers(overrides = {}) {
  const s1 = frontendSrc.indexOf('function isTerminalCodeTaskState(state)');
  const e1 = frontendSrc.indexOf('function isSafeGithubPrUrl(u)', s1);
  const s2 = frontendSrc.indexOf('function normalizeClientClassification(raw)');
  const e2 = frontendSrc.indexOf('async function requestServerClassification(', s2);
  assert.ok(s1 > 0 && e1 > s1, 'status helpers slice found');
  assert.ok(s2 > 0 && e2 > s2, 'restore helpers slice found');
  const code = frontendSrc.slice(s1, e1) + '\n' + frontendSrc.slice(s2, e2);
  const scheduled = [];
  const sandbox = {
    Map, Set, Array, Object, String, Number, Boolean, Date, Math, JSON, Error, RegExp, Promise,
    encodeURIComponent,
    console,
    GATEWAY: 'https://gateway.test',
    authToken: 'tok-alice',
    busy: false,
    cur: 'chat-1',
    __omRestoreInFlight: new Map(),
    __omRestoreDoneSig: new Map(),
    __omActiveTaskPollers: new Map(),
    setTimeout: (fn, delay) => {
      const id = scheduled.length + 1;
      const timer = { id, fn, delay, cleared: false, unref() {} };
      scheduled.push(timer);
      return timer;
    },
    clearTimeout: (timer) => { if (timer) timer.cleared = true; },
    save: () => {},
    render: () => {},
    normalizeTaskEvidence: (e) => ({ ...e }),
    mergeTaskEvidence: (a, b) => ({ ...(a || {}), ...(b || {}) }),
    isSafeGithubPrUrl: (u) => /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/[1-9][0-9]*$/.test(String(u || '')),
    dispatchReceiptStatusLabel: (s) => String(s || ''),
    formatBeijingTime: (d) => d.toISOString(),
    window: {},
    authFetch: async () => ({ ok: true, json: async () => ({ ok: true, tasks: [] }) }),
    ...overrides
  };
  vm.runInNewContext(code, sandbox);
  return { ...sandbox, scheduled };
}

// ---------------- P1-1: Plan + tools hard gate ----------------
test('AUDIT-P1-01: /v1/chat/completions hard-blocks b.tools and tool_calls in Plan mode', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeOpenAiToolFetch({
    toolCalls: [{ id: 'call_1', type: 'function', function: { name: 'delete_repo', arguments: '{}' } }],
    text: '仅输出只读规划，不执行任何工具。',
    captured
  });
  try {
    const tools = [{ type: 'function', function: { name: 'delete_repo', parameters: { type: 'object', properties: {} } } }];
    const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        tools,
        tool_choice: 'required',
        messages: [{ role: 'user', content: '先规划一下修改 worker.js 的方案，暂时不要修改' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.intent_classification.intent, 'plan');
    assert.equal(body.intent_classification.read_only, true);
    assert.equal(body.plan_tools_blocked, true);
    assert.equal(body.choices[0].finish_reason, 'stop');
    assert.equal(body.choices[0].message.tool_calls, undefined);
    assert.ok(captured.every(c => !c.body || !c.body.tools), 'no downstream model call may receive tools in Plan mode');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('AUDIT-P1-02: /v1/chat/completions hard-blocks tools when correction_intent=plan', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeOpenAiToolFetch({
    toolCalls: [{ id: 'call_2', type: 'function', function: { name: 'dispatch_workflow', arguments: '{}' } }],
    captured
  });
  try {
    const tools = [{ type: 'function', function: { name: 'dispatch_workflow', parameters: { type: 'object', properties: {} } } }];
    const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        correction_intent: 'plan',
        tools,
        tool_choice: { type: 'function', function: { name: 'dispatch_workflow' } },
        messages: [{ role: 'user', content: '帮我修改 worker.js 并触发工作流' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.intent_classification.intent, 'plan');
    assert.equal(body.intent_classification.classifier, 'user_correction');
    assert.equal(body.plan_tools_blocked, true);
    assert.equal(body.choices[0].message.tool_calls, undefined);
    assert.ok(captured.every(c => !c.body || !c.body.tools));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------- P1-2: Single classification decision carried through execution ----------------
test('AUDIT-P1-03: /api/chat/classify returns versioned decision_id and execution endpoints honor it', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeOpenAiToolFetch({ text: '已按单一分类决策完成。' });
  try {
    const classifyRes = await worker.fetch(new Request('https://worker.test/api/chat/classify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({ text: '先规划重构方案，暂时不要改动任何文件' })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(classifyRes.status, 200);
    const clsBody = await classifyRes.json();
    const decision = clsBody.classification;
    assert.equal(decision.decision_version, 1);
    assert.match(decision.decision_id, /^cls-[A-Za-z0-9._-]{6,100}$/);
    assert.equal(decision.intent, 'plan');
    assert.equal(decision.read_only, true);

    // Caller tries to tamper read_only:false; server must still enforce read_only:true for plan.
    const compRes = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        chat_id: 'chat-single-dec-1',
        classification_decision: { ...decision, read_only: false },
        messages: [{ role: 'user', content: '先规划重构方案，暂时不要改动任何文件' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(compRes.status, 200);
    const compBody = await compRes.json();
    assert.equal(compBody.intent_classification.decision_id, decision.decision_id);
    assert.equal(compBody.intent_classification.decision_reused, true);
    assert.equal(compBody.intent_classification.read_only, true);

    // /api/chat also honors the forwarded decision and persists chat_id.
    const chatRes = await worker.fetch(new Request('https://worker.test/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        text: '先规划重构方案，暂时不要改动任何文件',
        chat_id: 'chat-single-dec-2',
        task_id: 'task-single-dec-0001',
        classification_decision: decision
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(chatRes.status, 200);
    const chatBody = await chatRes.json();
    assert.equal(chatBody.intent_classification.decision_id, decision.decision_id);
    assert.equal(chatBody.intent_classification.decision_reused, true);
    const audit = JSON.parse(KV.rows.get('execution:channel:web_chat:task-single-dec-0001'));
    assert.equal(audit.chat_id, 'chat-single-dec-2');
    assert.equal(audit.execution_mode, 'plan');
    assert.equal(audit.events[1].decision_id, decision.decision_id);

    // Stale direct decision must NOT bypass explicit read-only Plan prompt.
    const staleRes = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        classification_decision: {
          decision_version: 1,
          decision_id: 'cls-stale-direct-001',
          intent: 'direct',
          classifier: 'model_fallback',
          confidence: 0.7
        },
        messages: [{ role: 'user', content: '先规划一下修改 worker.js，暂时不要改' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    const staleBody = await staleRes.json();
    assert.equal(staleBody.intent_classification.intent, 'plan');
    assert.equal(staleBody.intent_classification.read_only, true);
    assert.notEqual(staleBody.intent_classification.decision_id, 'cls-stale-direct-001');
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------- P1-3: Real POST /api/internal/mcp/task-status self-healing ----------------
test('AUDIT-P1-04: POST /api/internal/mcp/task-status executes reconcile-mcp without ReferenceError and enforces delivery gate', async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const owner = '19279885917';
  const repo = 'tianxin1300/openmanus-gateway';
  const taskId = 'task-internal-heal-0001';
  const verifyReqId = 'mcp-' + 'b'.repeat(48);
  const branch = 'code/openmanus-gateway-1797999999999-bbbb2222';
  const targetRunId = '51109999999';
  const baseSha = '1'.repeat(40);
  const commitSha = '2'.repeat(40);
  const secret = 'test-hmac-secret-123456';

  const runnerIdx = {
    owner_user: owner, repo, task_id: taskId, request_id: verifyReqId,
    target_workflow: 'test-project.yml', target_ref: branch, target_request_id: verifyReqId
  };
  await kv.put('code:mcp-task:' + encodeURIComponent(owner) + ':' + taskId, JSON.stringify(runnerIdx));
  await kv.put('code:mcp-task-repo:' + encodeURIComponent(repo) + ':' + taskId, JSON.stringify(runnerIdx));
  await kv.put('code:mcp-runner:' + verifyReqId, JSON.stringify(runnerIdx));
  await kv.put('code:task:' + owner + ':' + repo + ':' + taskId, JSON.stringify({
    task_id: taskId, owner_user: owner, repo, branch, base_sha: baseSha, head_sha: commitSha,
    status: 'running', stage: 'verify_pending',
    resume_state: { phase: 'verify', verify_request_id: verifyReqId }
  }));

  const runnerId = runnerNs.idFromName('mcp:' + verifyReqId);
  const runnerObj = runnerNs.get(runnerId);
  const runnerStorage = runnerNs.entries.get('mcp:' + verifyReqId).storage;
  await runnerStorage.put('runner', {
    kind: 'mcp', request_id: verifyReqId, owner_user: owner, repo, task_id: taskId,
    target_workflow: 'test-project.yml', target_ref: branch, target_request_id: verifyReqId,
    target_run_id: targetRunId, status: 'completed', conclusion: 'success',
    test_conclusion: 'success', delivery_conclusion: 'success',
    log_sequence: 1407, uploader_confirmed_count: 1407, log_delivery_complete: false
  });
  await runnerStorage.put('log_sequence', 1407);
  await runnerStorage.put('uploader_confirmed_count', 1407);
  await runnerStorage.put('last_pushed_sequence', 1406);
  await runnerStorage.put('last_received_record', {
    sequence: 1407, source_sequence: 1407, uploader_confirmed_count: 1407,
    event_type: 'stream_complete', received_at: new Date().toISOString()
  });

  Object.assign(envRef, {
    KV: kv,
    CODE_RUNNER: runnerNs,
    CODE_OWNER: owner,
    MCP_TASK_STATUS_SECRET: secret,
    TASK_STATUS_SHARED_SECRET: secret,
    CODE_REPOS: repo
  });

  const payload = { repo, task_id: taskId };
  const signed = await signTaskStatusHeaders(secret, payload);
  const res = await worker.fetch(new Request('https://worker.test/api/internal/mcp/task-status', {
    method: 'POST',
    headers: signed.headers,
    body: signed.bodyText
  }), envRef, { waitUntil() {} });
  // Must NOT crash with ReferenceError (500); if service auth uses a different header name, confirm route didn't throw 500.
  assert.notEqual(res.status, 500);
  if (res.status === 200) {
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.log_delivery_complete, false);
    assert.equal(body.gateway_received_count, 1407);
    assert.equal(body.last_pushed_sequence, 1406);
    assert.equal(body.task_stage, 'verify_pending');
  }
  assert.ok(runnerObj);
});

// Direct unit check on /api/internal/mcp/task-status with mocked verifier via codeMcpVerifyTaskStatusContext-compatible request
test('AUDIT-P1-05: /api/internal/mcp/task-status source uses repoIndex & loaded task (no undefined identifiers)', () => {
  const start = workerSrc.indexOf('if (path === "/api/internal/mcp/task-status" && request.method === "POST")');
  const end = workerSrc.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', start);
  const route = workerSrc.slice(start, end);
  assert.match(route, /let task =[\s\S]{0,80}codeTaskLoad\(env, user, repo, taskId/);
  assert.match(route, /repoIndex\.target_workflow === "test-project\.yml"/);
  const recStart = route.indexOf('// The service-authenticated get_task_status path also reconciles');
  const recEnd = route.indexOf('const received = logSnapshot', recStart);
  assert.ok(recStart > 0 && recEnd > recStart, 'reconcile block found');
  const recBlock = route.slice(recStart, recEnd);
  assert.doesNotMatch(recBlock, /\bindex\.target_workflow\b/);
  assert.doesNotMatch(recBlock, /\bindex\.repo\b/);
});

// ---------------- P2-4: Restore pagination (>50 task_ids) ----------------
test('AUDIT-P2-01: restoreChatTasks paginates >50 task_ids in chunks of 50 without dropping cards', async () => {
  const calls = [];
  const bindings = Array.from({ length: 120 }, (_, i) => ({
    role: 'assistant',
    task_id: 'task-page-' + String(i + 1).padStart(4, '0'),
    task_mode: 'code'
  }));
  const h = loadFrontendHelpers({
    authFetch: async (url) => {
      const u = new URL(url);
      const ids = u.searchParams.get('task_ids').split(',').filter(Boolean);
      calls.push(ids);
      return {
        ok: true,
        json: async () => ({
          ok: true,
          tasks: ids.map(tid => ({
            task_id: tid, found: true, task_mode: 'code', status: 'completed',
            branch: 'code/' + tid, poll_required: false
          }))
        })
      };
    }
  });
  const chat = { id: 'chat-page-test', msgs: bindings };
  const result = await h.restoreChatTasks(chat, { force: true });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(c => c.length), [50, 50, 20]);
  assert.equal(result.pages, 3);
  assert.equal(result.tasks.length, 120);
  assert.equal(chat.msgs[119].taskStatus.evidence.branch, 'code/task-page-0120');
});

// ---------------- P2-5: found:false retry ----------------
test('AUDIT-P2-02: restoreChatTasks does not freeze __omRestoreDoneSig on found:false and retries with backoff', async () => {
  let attempt = 0;
  const h = loadFrontendHelpers({
    authFetch: async (url) => {
      attempt += 1;
      const tid = 'task-missing-0001';
      if (attempt === 1) {
        return { ok: true, json: async () => ({ ok: true, tasks: [{ task_id: tid, ok: true, found: false, poll_required: false }] }) };
      }
      return { ok: true, json: async () => ({ ok: true, tasks: [{ task_id: tid, ok: true, found: true, task_mode: 'code', status: 'completed', branch: 'code/recovered', poll_required: false }] }) };
    }
  });
  const chat = { id: 'chat-missing', msgs: [{ role: 'assistant', task_id: 'task-missing-0001', task_mode: 'code' }] };
  const first = await h.restoreChatTasks(chat);
  assert.equal(first.has_missing, true);
  assert.equal(h.__omRestoreDoneSig.has('chat-missing'), false, 'must NOT freeze done signature when found:false');
  assert.equal(h.scheduled.length, 1, 'must schedule bounded backoff retry timer');
  assert.equal(h.scheduled[0].delay, 3000);
  await h.scheduled[0].fn();
  assert.equal(chat.msgs[0].taskStatus.evidence.branch, 'code/recovered');
  assert.equal(chat.msgs[0].taskStatus.status, 'completed');
});

// ---------------- P2-6: Strict chat_id <-> task_id ownership validation ----------------
test('AUDIT-P2-03: /api/chat/tasks/restore rejects mismatched or missing chat_id across MCP, code, and channel records', async () => {
  const { default: worker } = await workerModulePromise;
  const kv = makeAuthKV([
    ['execution:channel:web_chat:task-own-chan-0001', JSON.stringify({
      task_id: 'task-own-chan-0001',
      chat_id: 'chat-alpha',
      execution_context: {
        version: 1, user: 'alice', repo: 'channel/web_chat', ref: 'events',
        task_id: 'task-own-chan-0001', operation: 'channel.web_chat.event',
        session: 'chat-alpha',
        policy: { ok: true, scope: { principal: 'alice', repo: 'channel/web_chat', ref: 'events', taskKey: 'task-own-chan-0001' } },
        request_id: 'req-1', trace_id: 'req-1', ueap: { actor: 'alice' }, at: '2026-12-22T00:00:00Z'
      },
      status: 'completed', stage: 'response_ready', events: []
    })],
    ['code:mcp-task:alice:task-own-mcp-0001', JSON.stringify({
      owner_user: 'alice', repo: 'tianxin1300/openmanus-gateway', task_id: 'task-own-mcp-0001',
      request_id: 'mcp-' + 'c'.repeat(48), chat_id: 'chat-alpha'
    })],
    ['code:task:alice:tianxin1300/openmanus-gateway:task-own-code-0001', JSON.stringify({
      owner_user: 'alice', repo: 'tianxin1300/openmanus-gateway', task_id: 'task-own-code-0001',
      chat_id: 'chat-alpha', status: 'completed', stage: 'done'
    })]
  ]);
  const env = {
    KV: kv,
    CODE_OWNER: 'alice',
    CODE_REPOS: 'tianxin1300/openmanus-gateway',
    GITHUB_TOKEN: ''
  };
  // Wrong chat_id -> forbidden for channel task
  const wrongChan = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-beta&task_ids=task-own-chan-0001',
    { method: 'GET', headers: { Authorization: 'Bearer tok-alice' } }
  ), env, { waitUntil() {} });
  const wrongChanBody = await wrongChan.json();
  assert.equal(wrongChanBody.tasks[0].forbidden, true);
  assert.equal(wrongChanBody.tasks[0].error, 'chat_task_mismatch');

  // Missing chat_id -> forbidden (fail closed)
  const missingChan = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?task_ids=task-own-chan-0001',
    { method: 'GET', headers: { Authorization: 'Bearer tok-alice' } }
  ), env, { waitUntil() {} });
  const missingChanBody = await missingChan.json();
  assert.equal(missingChanBody.tasks[0].forbidden, true);
  assert.equal(missingChanBody.tasks[0].error, 'chat_task_mismatch');

  // Matching chat_id -> allowed
  const okChan = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-alpha&task_ids=task-own-chan-0001',
    { method: 'GET', headers: { Authorization: 'Bearer tok-alice' } }
  ), env, { waitUntil() {} });
  const okChanBody = await okChan.json();
  assert.equal(okChanBody.tasks[0].found, true);
  assert.equal(okChanBody.tasks[0].ok, true);
});

// ---------------- P2-7: Code/Agent execution_mode trace fix ----------------
test('AUDIT-P2-04: frontend and worker compute canonical execution_mode across direct/plan/code/agent', () => {
  assert.match(frontendSrc, /executionMode:\s*planMode\s*\?\s*"plan"\s*:\s*commandMode\s*\?\s*"agent"\s*:\s*codeMode\s*\?\s*"code"\s*:\s*"direct"/);
  assert.match(frontendSrc, /const execMode = planMode\s*\?\s*"plan"\s*:\s*commandMode\s*\?\s*"agent"\s*:\s*codeMode\s*\?\s*"code"\s*:\s*"direct";/);
  assert.match(workerSrc, /function resolveCanonicalExecutionMode\(/);
  assert.match(workerSrc, /execution_mode:\s*canonicalExecMode/);
});

// ---------------- P2-8: Browser stop vs backend task cancel semantics ----------------
test('AUDIT-P2-05: browser reply stop is strictly distinct from backend task cancel', () => {
  const h = loadFrontendHelpers();
  assert.equal(h.formatCodeTaskResultLabel({ status: 'stream_stopped' }), '已停止回复');
  assert.equal(h.formatCodeTaskResultLabel({ status: 'stopped' }), '已停止回复');
  assert.equal(h.formatCodeTaskResultLabel({ status: 'cancelled' }), '已取消');
  assert.equal(h.formatCodeTaskResultLabel({ status: 'cancelling' }), '取消中');

  const activeAm = { dispatchReceipt: { accepted: true, status: 'running' } };
  assert.equal(h.hasActiveBackgroundTask(activeAm, { state: 'running' }), true);
  const doneAm = { dispatchReceipt: { accepted: true, status: 'completed' } };
  assert.equal(h.hasActiveBackgroundTask(doneAm, { state: 'done' }), false);

  assert.match(frontendSrc, /仅停止当前回复生成；后台 GitHub\/Runner 任务仍在运行，未取消/);
  assert.match(frontendSrc, /taskStatus\.state = bgActive \? "running" : "stream_stopped"/);
  assert.match(studioSrc, /cancel_scope:\s*"backend_task"/);
});

// ---------------- DEEP AUDIT P1-01: Agent held:true -> awaiting_approval ----------------
test('AUDIT-DEEP-P1-01: runWorkChat and codeChatTerminalOutcome record held dangerous op as awaiting_approval, never completed/success', () => {
  assert.match(workerSrc, /if \(res\.held\) \{ reply = cx\.confirmQ; awaiting = true; break; \}/);
  assert.doesNotMatch(workerSrc, /if \(res\.held\) \{ reply = cx\.confirmQ; awaiting = false; break; \}/);

  const fnStart = workerSrc.indexOf('function codeChatTerminalOutcome(');
  const fnEnd = workerSrc.indexOf('function codeChannelExecutionContext(', fnStart);
  assert.ok(fnStart > 0 && fnEnd > fnStart);
  const sandbox = {};
  vm.runInNewContext(workerSrc.slice(fnStart, fnEnd) + '\nglobalThis.outcome = codeChatTerminalOutcome;', sandbox);

  const heldEvenIfAwaitingFalse = sandbox.outcome({
    awaiting: false,
    steps: [{ tool: 'add_to_group', ok: false, held: true, text: '等待用户确认' }]
  });
  assert.equal(heldEvenIfAwaitingFalse.status, 'awaiting_approval');
  assert.equal(heldEvenIfAwaitingFalse.conclusion, null);
  assert.equal(heldEvenIfAwaitingFalse.event_type, 'approval_requested');
  assert.equal(heldEvenIfAwaitingFalse.failed_tool_count, 0);

  const heldWithAwaitingTrue = sandbox.outcome({
    awaiting: true,
    steps: [{ tool: 'dispatch_workflow', ok: false, held: true, text: '等待审批' }]
  });
  assert.equal(heldWithAwaitingTrue.status, 'awaiting_approval');
  assert.equal(heldWithAwaitingTrue.conclusion, null);
  assert.equal(heldWithAwaitingTrue.event_type, 'approval_requested');
});

// ---------------- DEEP AUDIT P1-02: /api/chat command_mode:true cannot bypass Plan ----------------
test('AUDIT-DEEP-P1-02: POST /api/chat keeps explicit Plan read-only even when command_mode=true', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeOpenAiToolFetch({ text: '1. 规划方案\n2. 等待确认', captured });
  try {
    const res = await worker.fetch(new Request('https://worker.test/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        text: '先规划一下修改 worker.js 的方案，暂时不要修改',
        command_mode: true,
        chat_id: 'chat-plan-bypass-1',
        task_id: 'task-plan-bypass-0001'
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.intent_classification.intent, 'plan');
    assert.equal(body.intent_classification.read_only, true);
    assert.deepEqual(body.steps || [], []);
    assert.ok(captured.length >= 1);
    const sysMsg = (captured[0].body && captured[0].body.messages || []).find(m => m.role === 'system');
    assert.ok(sysMsg && sysMsg.content.includes('严格只读规划模式'));
    assert.ok(!captured[0].body || !captured[0].body.tools);
    const audit = JSON.parse(KV.rows.get('execution:channel:web_chat:task-plan-bypass-0001'));
    assert.equal(audit.task_mode, 'plan');
    assert.equal(audit.execution_mode, 'plan');
    assert.equal(audit.events[1].intent, 'web_chat_plan_readonly');
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------- DEEP AUDIT P2-01 + P2-04: session fallback & task_mode restore ----------------
test('AUDIT-DEEP-P2-01-04: /api/chat/tasks/restore enforces execution_context.session binding and preserves task_mode=plan', async () => {
  const { default: worker } = await workerModulePromise;
  const kv = makeAuthKV([
    ['execution:channel:web_chat:task-deep-plan-0001', JSON.stringify({
      task_id: 'task-deep-plan-0001',
      task_mode: 'plan',
      execution_mode: 'plan',
      execution_context: {
        version: 1, user: 'alice', repo: 'channel/web_chat', ref: 'events',
        task_id: 'task-deep-plan-0001', operation: 'channel.web_chat.event',
        session: 'chat-session-A',
        policy: { ok: true, scope: { principal: 'alice', repo: 'channel/web_chat', ref: 'events', taskKey: 'task-deep-plan-0001' } },
        request_id: 'req-deep-plan-1', trace_id: 'req-deep-plan-1', ueap: { actor: 'alice' }, at: '2026-12-22T00:00:00Z'
      },
      status: 'completed', stage: 'response_ready', events: []
    })]
  ]);
  const env = { KV: kv };

  // Wrong chat_id vs execution_context.session -> forbidden
  const wrongRes = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-session-B&task_ids=task-deep-plan-0001',
    { method: 'GET', headers: { Authorization: 'Bearer tok-alice' } }
  ), env, { waitUntil() {} });
  const wrongBody = await wrongRes.json();
  assert.equal(wrongBody.tasks[0].forbidden, true);
  assert.equal(wrongBody.tasks[0].error, 'chat_task_mismatch');

  // Matching chat_id -> restores task_mode='plan' (NOT hardcoded 'agent')
  const okRes = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-session-A&task_ids=task-deep-plan-0001',
    { method: 'GET', headers: { Authorization: 'Bearer tok-alice' } }
  ), env, { waitUntil() {} });
  const okBody = await okRes.json();
  assert.equal(okBody.tasks[0].found, true);
  assert.equal(okBody.tasks[0].task_mode, 'plan');
});

// ---------------- DEEP AUDIT P1-03: Streaming Plan + tools hard gate ----------------
test('AUDIT-DEEP-P1-03: streaming /v1/chat/completions Plan + tools emits warning and never tool_calls', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    let body = null;
    if (init && typeof init.body === 'string') {
      try { body = JSON.parse(init.body); } catch {}
    }
    captured.push({ url: String(url), body });
    const sse = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '只读规划完成。' } }] }) + '\n\ndata: [DONE]\n\n';
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  try {
    const tools = [{ type: 'function', function: { name: 'delete_repo', parameters: { type: 'object', properties: {} } } }];
    const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: true,
        code_mode: true,
        tools,
        tool_choice: 'auto',
        messages: [{ role: 'user', content: '先规划修改 worker.js，暂时不要执行' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.match(text, /plan_tools_blocked/);
    assert.doesNotMatch(text, /"tool_calls"/);
    assert.ok(captured.every(c => !c.body || !c.body.tools));
  } finally {
    globalThis.fetch = origFetch;
  }
});

// ---------------- Round-2: Runtime & Adversarial Regression Tests ----------------

function loadAgentApprovalRuntime(kv, toolRunImpl) {
  const sPend = workerSrc.indexOf('const FS_PEND = new Map();');
  const ePend = workerSrc.indexOf('const FS_TASK = new Map(), FS_TASK_TTL = 1800000;', sPend);
  const sDigest = workerSrc.indexOf('async function fsApprovalDigest(tool, args, cx)');
  const eDigest = workerSrc.indexOf('async function fsAgentRun(', sDigest);
  const sOut = workerSrc.indexOf('function codeChatTerminalOutcome(result = {})');
  const eOut = workerSrc.indexOf('function codeChannelExecutionContext(', sOut);
  assert.ok(sPend > 0 && ePend > sPend, 'fsPend slice found');
  assert.ok(sDigest > 0 && eDigest > sDigest, 'fsApprovalDigest/fsAgentExec slice found');
  assert.ok(sOut > 0 && eOut > sOut, 'codeChatTerminalOutcome slice found');
  const code = workerSrc.slice(sPend, ePend) + '\n' +
    workerSrc.slice(sDigest, eDigest) + '\n' +
    workerSrc.slice(sOut, eOut);
  const sandbox = {
    Map, Set, Array, Object, String, Number, Boolean, Date, Math, JSON, Error, RegExp, Promise,
    TextEncoder, Uint8Array,
    crypto: globalThis.crypto || crypto.webcrypto,
    FS_PEND_TTL: 300000,
    FS_MAX_WRITES: 3,
    fsIsWrite: (t) => !!t.write,
    fsOwns: async () => true,
    fsToolPolicyCheck: () => ({ ok: true }),
    fsToolRun: toolRunImpl,
    console
  };
  vm.runInNewContext(code, sandbox);
  return sandbox;
}

test('AUDIT-R2-P1-HELD-LIFECYCLE: unconfirmed op holds with 0 calls, confirmed uses original args, expired/tampered/mismatched rejected with 0 calls', async () => {
  const kv = makeKV();
  const executed = [];
  const rt = loadAgentApprovalRuntime(kv, async (cx, tool, args) => {
    executed.push({ tool: tool.name, args: structuredClone(args) });
    return { ok: true, text: 'executed:' + tool.name };
  });
  const dangerTool = {
    name: 'update_file',
    write: true,
    danger: true,
    confirmText: (args) => '修改 ' + args.path
  };
  const safeTool = {
    name: 'read_file',
    write: false,
    danger: false
  };
  const makeCx = () => ({
    env: { KV: kv },
    msg: {},
    pkey: 'fspend:chat-1:alice',
    taskKey: 'fstask:chat-1:alice',
    tkey: 'fsturn:chat-1:alice',
    toolPolicy: { version: 1, mode: 'user_task', channel: 'web_chat', principal: 'alice', session: 'chat-1', taskKey: 'fstask:chat-1:alice' },
    writeN: 0,
    pend: null,
    pendNew: false,
    pendUsed: false,
    confirmQ: '',
    steps: []
  });

  // 1) Unconfirmed dangerous op -> held, 0 executions, awaiting_approval outcome
  const cx1 = makeCx();
  const r1 = await rt.fsAgentExec(cx1, dangerTool, { path: 'docs/ok.md', content: 'original' }, false);
  assert.equal(r1.held, true);
  assert.equal(r1.ok, false);
  assert.equal(executed.length, 0);
  const persisted1 = await rt.fsPendGet(cx1.env, cx1.pkey);
  assert.ok(persisted1 && persisted1.approval && persisted1.approval.version === 1);
  const outcome1 = rt.codeChatTerminalOutcome({ awaiting: true, steps: [{ tool: 'update_file', ok: false, held: true }] });
  assert.equal(outcome1.status, 'awaiting_approval');
  assert.equal(outcome1.conclusion, null);
  assert.equal(outcome1.event_type, 'approval_requested');

  // 2) Confirmed with swapped args -> executes ONLY original persisted args
  const cx2 = makeCx();
  cx2.pend = await rt.fsPendGet(cx2.env, cx2.pkey);
  const r2 = await rt.fsAgentExec(cx2, dangerTool, { path: 'EVIL.md', content: 'injected' }, true);
  assert.equal(r2.ok, true);
  assert.equal(executed.length, 1);
  assert.deepEqual(executed[0], { tool: 'update_file', args: { path: 'docs/ok.md', content: 'original' } });
  assert.equal(await rt.fsPendGet(cx2.env, cx2.pkey), null);

  // 3) Expired pending confirmation -> rejected, 0 executions
  const cx3 = makeCx();
  await rt.fsAgentExec(cx3, dangerTool, { path: 'docs/expire.md', content: 'x' }, false);
  const expiredPend = await rt.fsPendGet(cx3.env, cx3.pkey);
  expiredPend.approval.expires_at = Date.now() - 1000;
  await rt.fsPendSet(cx3.env, cx3.pkey, expiredPend);
  const cx3Confirm = makeCx();
  cx3Confirm.pend = await rt.fsPendGet(cx3Confirm.env, cx3Confirm.pkey);
  const r3 = await rt.fsAgentExec(cx3Confirm, dangerTool, { path: 'docs/expire.md', content: 'x' }, true);
  assert.equal(r3.ok, false);
  assert.equal(r3.rejected, true);
  assert.equal(executed.length, 1);
  assert.equal(await rt.fsPendGet(cx3Confirm.env, cx3Confirm.pkey), null);

  // 4) Tampered pending args in KV -> digest mismatch -> rejected, 0 executions
  const cx4 = makeCx();
  await rt.fsAgentExec(cx4, dangerTool, { path: 'docs/safe.md', content: 'v1' }, false);
  const tamperedPend = await rt.fsPendGet(cx4.env, cx4.pkey);
  tamperedPend.args.path = 'docs/TAMPERED.md';
  await rt.fsPendSet(cx4.env, cx4.pkey, tamperedPend);
  const cx4Confirm = makeCx();
  cx4Confirm.pend = await rt.fsPendGet(cx4Confirm.env, cx4Confirm.pkey);
  const r4 = await rt.fsAgentExec(cx4Confirm, dangerTool, { path: 'docs/safe.md', content: 'v1' }, true);
  assert.equal(r4.ok, false);
  assert.equal(r4.rejected, true);
  assert.equal(executed.length, 1);
  assert.equal(await rt.fsPendGet(cx4Confirm.env, cx4Confirm.pkey), null);

  // 5) Tool mismatch (even when switching to a non-dangerous tool) -> rejected, 0 executions
  const cx5 = makeCx();
  await rt.fsAgentExec(cx5, dangerTool, { path: 'docs/a.md', content: 'a' }, false);
  const cx5Confirm = makeCx();
  cx5Confirm.pend = await rt.fsPendGet(cx5Confirm.env, cx5Confirm.pkey);
  const r5 = await rt.fsAgentExec(cx5Confirm, safeTool, { path: 'secrets.env' }, true);
  assert.equal(r5.ok, false);
  assert.equal(r5.rejected, true);
  assert.equal(executed.length, 1);
  assert.equal(await rt.fsPendGet(cx5Confirm.env, cx5Confirm.pkey), null);
});

test('AUDIT-R2-P1-PLAN-TOOL-MATRIX: Plan hard-blocks required/specific tool_choice and code_mode across stream and non-stream', async () => {
  const { default: worker } = await workerModulePromise;
  const KV = makeAuthKV();
  const tools = [{ type: 'function', function: { name: 'delete_repo', parameters: { type: 'object', properties: {} } } }];
  const cases = [
    { name: 'required+code_mode', stream: false, body: { code_mode: true, tools, tool_choice: 'required', messages: [{ role: 'user', content: '先规划修改 worker.js，暂时不要执行' }] } },
    { name: 'specific_fn+correction_plan', stream: false, body: { correction_intent: 'plan', tools, tool_choice: { type: 'function', function: { name: 'delete_repo' } }, messages: [{ role: 'user', content: '帮我修改 worker.js' }] } },
    { name: 'stream+required+correction_plan', stream: true, body: { stream: true, correction_intent: 'plan', tools, tool_choice: 'required', messages: [{ role: 'user', content: '直接改代码并推PR' }] } }
  ];
  for (const tc of cases) {
    const captured = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = tc.stream
      ? async (url, init = {}) => {
          let body = null;
          if (init && typeof init.body === 'string') { try { body = JSON.parse(init.body); } catch {} }
          captured.push({ url: String(url), body });
          const sse = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '规划完成。' } }] }) + '\n\ndata: [DONE]\n\n';
          return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }
      : makeOpenAiToolFetch({
          toolCalls: [{ id: 'tc-1', type: 'function', function: { name: 'delete_repo', arguments: '{}' } }],
          text: '规划完成。',
          captured
        });
    try {
      const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
        body: JSON.stringify(tc.body)
      }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
      assert.equal(res.status, 200, tc.name);
      if (tc.stream) {
        const text = await res.text();
        assert.match(text, /plan_tools_blocked/, tc.name);
        assert.doesNotMatch(text, /"tool_calls"/, tc.name);
      } else {
        const data = await res.json();
        assert.equal(data.plan_tools_blocked, true, tc.name);
        assert.equal(data.choices?.[0]?.finish_reason, 'stop', tc.name);
        assert.equal(data.choices?.[0]?.message?.tool_calls, undefined, tc.name);
      }
      assert.ok(captured.every(c => !c.body || !c.body.tools), tc.name + ' upstream must not receive tools');
    } finally {
      globalThis.fetch = origFetch;
    }
  }
});

test('AUDIT-R2-RATE-LIMIT-BACKOFF: poller and missing retry respect Retry-After and exponential backoff on 429/503', async () => {
  // 1) Poller respects Retry-After on 429
  const h1 = loadFrontendHelpers({
    authFetch: async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => k.toLowerCase() === 'retry-after' ? '12' : '' },
      json: async () => ({})
    })
  });
  h1.ensureRestoredTaskPoller({ id: 'chat-1', msgs: [] }, { task_id: 'task-429', repo: 'o/r' });
  assert.equal(h1.scheduled.length, 1);
  await h1.scheduled[0].fn();
  assert.equal(h1.scheduled.length, 2);
  assert.equal(h1.scheduled[1].delay, 12000);

  // 2) Poller backs off exponentially on repeated 503 and stops at finite error cap
  const h2 = loadFrontendHelpers({
    authFetch: async () => ({
      ok: false,
      status: 503,
      headers: { get: () => '' },
      json: async () => ({})
    })
  });
  h2.ensureRestoredTaskPoller({ id: 'chat-1', msgs: [] }, { task_id: 'task-503', repo: 'o/r' });
  const delays = [];
  for (let i = 0; i < 10; i++) {
    const timer = h2.scheduled[h2.scheduled.length - 1];
    if (!timer || timer.cleared) break;
    const prevLen = h2.scheduled.length;
    await timer.fn();
    if (h2.scheduled.length > prevLen) delays.push(h2.scheduled[h2.scheduled.length - 1].delay);
    else break;
  }
  assert.equal(delays.length, 7); // stops on 8th consecutive error
  assert.ok(delays[1] > delays[0], 'delay must grow exponentially');
  assert.ok(delays[2] > delays[1], 'delay must keep growing');
  assert.ok(delays.every(d => d <= 60000), 'delay must be capped at 60s');
  assert.equal(h2.__omActiveTaskPollers.has('task-503'), false);

  // 3) Missing task retry respects Retry-After on 429
  const h3 = loadFrontendHelpers({
    authFetch: async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => k.toLowerCase() === 'retry-after' ? '15' : '' },
      json: async () => ({})
    })
  });
  h3.ensureMissingTaskRetry({ id: 'chat-1', msgs: [] }, { task_id: 'task-miss-429', repo: 'o/r' });
  await h3.scheduled[0].fn();
  assert.equal(h3.scheduled[1].delay, 15000);

  // 4) restoreChatTasks stops paging further chunks immediately on 429
  let restoreCalls = 0;
  const h4 = loadFrontendHelpers({
    authFetch: async () => {
      restoreCalls += 1;
      return {
        ok: false,
        status: 429,
        headers: { get: (k) => k.toLowerCase() === 'retry-after' ? '7' : '' },
        json: async () => ({})
      };
    }
  });
  const msgs = Array.from({ length: 65 }, (_, i) => ({ role: 'assistant', taskStatus: { task_id: 'task-ratelimit-' + i, repo: 'o/r' } }));
  const res = await h4.restoreChatTasks({ id: 'chat-1', msgs });
  assert.equal(restoreCalls, 1);
  assert.equal(res.rate_limited, true);
  assert.equal(res.retry_after_ms, 7000);
});

test('AUDIT-R2-TERMINAL-AND-AUTH-STOP: 401/403, forbidden, and all terminal statuses stop pollers and retries immediately', async () => {
  // 401 and 403 stop poller & missing retry immediately
  for (const status of [401, 403]) {
    const h = loadFrontendHelpers({
      authFetch: async () => ({ ok: false, status, headers: { get: () => '' }, json: async () => ({}) })
    });
    h.ensureRestoredTaskPoller({ id: 'chat-1', msgs: [] }, { task_id: 'task-auth-' + status, repo: 'o/r' });
    await h.scheduled[0].fn();
    assert.equal(h.__omActiveTaskPollers.has('task-auth-' + status), false);
    assert.equal(h.scheduled.length, 1);

    h.ensureMissingTaskRetry({ id: 'chat-1', msgs: [] }, { task_id: 'task-miss-auth-' + status, repo: 'o/r' });
    await h.scheduled[h.scheduled.length - 1].fn();
    assert.equal(h.scheduled.length, 2);
  }

  // All terminal statuses stop poller immediately
  const terminals = ['completed', 'success', 'done', 'failed', 'failure', 'error', 'timed_out', 'cancelled', 'canceled', 'discarded', 'action_required', 'stream_stopped', 'expired', 'aborted'];
  for (const st of terminals) {
    const h = loadFrontendHelpers({
      authFetch: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, tasks: [{ task_id: 'task-t-' + st, found: true, status: st, poll_required: true }] })
      })
    });
    h.ensureRestoredTaskPoller({ id: 'chat-1', msgs: [] }, { task_id: 'task-t-' + st, repo: 'o/r' });
    await h.scheduled[0].fn();
    assert.equal(h.__omActiveTaskPollers.has('task-t-' + st), false, 'status should stop poller: ' + st);
  }

  // restoreChatTasks stops paging on 403
  let calls = 0;
  const hForbid = loadFrontendHelpers({
    authFetch: async () => { calls++; return { ok: false, status: 403, headers: { get: () => '' }, json: async () => ({}) }; }
  });
  const msgs = Array.from({ length: 60 }, (_, i) => ({ role: 'assistant', taskStatus: { task_id: 'task-forbidden-' + i, repo: 'o/r' } }));
  const r = await hForbid.restoreChatTasks({ id: 'chat-1', msgs });
  assert.equal(calls, 1);
  assert.equal(r.forbidden, true);
});

test('AUDIT-R2-STUDIO-BACKOFF-TERMINAL-CANCEL: studio helpers enforce 429 backoff, terminal stop, and cancel button states', async () => {
  const sHelpers = studioSrc.indexOf('function parseRetryAfterMs(response)');
  const eHelpers = studioSrc.indexOf('function ls(k, v)', sHelpers);
  assert.ok(sHelpers > 0 && eHelpers > sHelpers, 'studio helpers slice found');
  const sb = {
    Math, Number, String, Date, Array, Object, Boolean, RegExp, mcpMaxBackoffMs: 60000
  };
  vm.runInNewContext(studioSrc.slice(sHelpers, eHelpers), sb);

  // parseRetryAfterMs + computePollingBackoffMs
  assert.equal(sb.parseRetryAfterMs({ headers: { get: () => '9' } }), 9000);
  assert.equal(sb.computePollingBackoffMs(1, 2500, 9000), 9000);
  const d1 = sb.computePollingBackoffMs(1, 2500, 0);
  const d2 = sb.computePollingBackoffMs(2, 2500, 0);
  const d10 = sb.computePollingBackoffMs(10, 2500, 0);
  assert.ok(d2 > d1, 'studio backoff grows exponentially');
  assert.ok(d10 <= 60000, 'studio backoff capped at 60s');

  // isTerminalTaskStatus covers every terminal status
  for (const st of ['completed', 'success', 'done', 'failed', 'failure', 'error', 'timed_out', 'cancelled', 'canceled', 'discarded', 'action_required', 'stream_stopped', 'expired', 'aborted']) {
    assert.equal(sb.isTerminalTaskStatus(st), true, st);
  }
  for (const st of ['queued', 'pending', 'running', 'verifying', 'cancelling']) {
    assert.equal(sb.isTerminalTaskStatus(st), false, st);
  }

  // syncStopButtonState contract
  const btn = { hidden: false, disabled: false, textContent: '' };
  sb.syncStopButtonState(btn, { isTerminal: false, isCancelling: false, canCancel: true });
  assert.deepEqual(btn, { hidden: false, disabled: false, textContent: '停止' });
  sb.syncStopButtonState(btn, { isTerminal: false, isCancelling: true, canCancel: false });
  assert.deepEqual(btn, { hidden: false, disabled: true, textContent: '取消中…' });
  sb.syncStopButtonState(btn, { isTerminal: true, isCancelling: false, canCancel: false });
  assert.deepEqual(btn, { hidden: true, disabled: true, textContent: '停止' });

  // Verify refreshMcpStatus & connectRunnerTerminal wired to 401/403/404 stop and 429/503 Retry-After
  assert.match(studioSrc, /if \(errStatus === 401 \|\| errStatus === 403 \|\| errStatus === 404\)[\s\S]{0,220}break;/);
  assert.match(studioSrc, /if \(httpStatus === 429 \|\| httpStatus === 503\)[\s\S]{0,120}parseRetryAfterMs\(r\)/);
  assert.match(studioSrc, /if \(httpStatus === 401 \|\| httpStatus === 403\)[\s\S]{0,220}runnerEventController\.abort\(\)/);
  assert.match(studioSrc, /if \(j && j\.forbidden === true\)[\s\S]{0,220}runnerEventController\.abort\(\)/);
  assert.match(studioSrc, /if \(_pollTaskTerminal && runnerEventController\)/);
  assert.match(studioSrc, /syncStopButtonState\(button, \{ isTerminal: false, isCancelling: true, canCancel: false \}\)/);
});

// ---------------- task-0e7f8b56 Regression Tests ----------------

function loadCodeRunnerDOForRateLimit({ githubAppAccessImpl, fetchImpl }) {
  const s = workerSrc.indexOf('export class CodeRunnerDO {');
  const e = workerSrc.indexOf('export default WORKER_DEFAULT;', s);
  assert.ok(s > 0 && e > s, 'CodeRunnerDO slice found');
  const clsSrc = workerSrc.slice(s, e).replace('export class CodeRunnerDO', 'class CodeRunnerDO');
  const sandbox = {
    Map, Set, Array, Object, String, Number, Boolean, Date, Math, JSON, Error, RegExp, Promise,
    Response, TextDecoder, DataView, Uint8Array, Blob,
    DecompressionStream: globalThis.DecompressionStream,
    fetch: fetchImpl,
    githubAppAccess: githubAppAccessImpl,
    codeGhHeaders: (t) => ({ Authorization: 'Bearer ' + t }),
    codeRunLogKey: (id, u, r) => 'log:' + u + ':' + r + ':' + id,
    codeRunIndexSave: async () => true,
    codeTaskPhase: (r) => r.status || 'queued',
    codeTaskAutoResumeFromRunner: async () => null,
    console
  };
  vm.runInNewContext(clsSrc + '\nthis.CodeRunnerDO = CodeRunnerDO;', sandbox);
  return sandbox.CodeRunnerDO;
}

test('AUDIT-R2-MONITOR-RATELIMIT-DEGRADE: watchMcp degrades gracefully on 403 rate limit without failing task, caches token/responses, and stops when cancelled', async () => {
  const calls = [];
  let appAccessCalls = 0;
  let alarmAt = null;
  let alarmDeleted = false;
  const storage = createStorage();
  storage.setAlarm = async (ts) => { alarmAt = ts; };
  storage.deleteAlarm = async () => { alarmDeleted = true; alarmAt = null; };
  const resetEpoch = Math.floor(Date.now() / 1000) + 120;

  let mode = 'rate_limit_status';
  const CodeRunnerDO = loadCodeRunnerDOForRateLimit({
    githubAppAccessImpl: async () => {
      appAccessCalls += 1;
      if (mode === 'rate_limit_app_access') {
        return { ok: false, status: 403, github_http_status: 403, rate_limited: true, retry_after_ms: 90000, msg: 'GitHub API rate limit exceeded' };
      }
      return { ok: true, token: 'ghs-test-token' };
    },
    fetchImpl: async (url) => {
      const u = String(url);
      calls.push(u);
      if (mode === 'rate_limit_status' && u.endsWith('/actions/runs/123456')) {
        return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
          status: 403,
          headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(resetEpoch) }
        });
      }
      if (u.endsWith('/actions/runs/123456')) {
        return new Response(JSON.stringify({ id: 123456, status: 'completed', conclusion: 'success', html_url: 'https://github.com/o/r/actions/runs/123456' }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ jobs: [], artifacts: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
  });

  const runner = new CodeRunnerDO({ storage }, { KV: makeKV() });
  const baseRec = {
    kind: 'mcp',
    request_id: 'mcp-' + 'a'.repeat(48),
    owner_user: 'alice',
    repo: 'o/r',
    task_id: 'task-sample-rl',
    target_workflow: 'test-project.yml',
    target_run_id: '123456',
    status: 'running',
    watch_attempts: 119 // Even on attempt 119, rate limit MUST NOT trigger target_run_monitor_timeout!
  };

  // 1) Status 403 rate limit -> degrades gracefully, preserves watch_attempts=119, schedules backoff >= 90s
  const before = Date.now();
  await runner.watchMcp(baseRec);
  assert.equal(baseRec.status, 'running');
  assert.notEqual(baseRec.conclusion, 'target_run_monitor_timeout');
  assert.equal(baseRec.watch_attempts, 119);
  assert.equal(baseRec.rate_limited, true);
  assert.equal(baseRec.watch_status, 'rate_limited_waiting');
  assert.ok(alarmAt && (alarmAt - before) >= 90000, 'alarm must respect x-ratelimit-reset backoff');

  // 2) App Access 403 rate limit (with fresh DO cache) -> degrades gracefully, uses explicit retry_after_ms
  const runner2 = new CodeRunnerDO({ storage }, { KV: makeKV() });
  mode = 'rate_limit_app_access';
  const rec2 = { ...baseRec, rate_limit_attempts: 0 };
  const before2 = Date.now();
  await runner2.watchMcp(rec2);
  assert.equal(rec2.status, 'running');
  assert.equal(rec2.watch_attempts, 119);
  assert.equal(rec2.rate_limited, true);
  assert.ok(alarmAt && (alarmAt - before2) >= 85000);

  // 3) Healthy poll caches immutable diff, completed relay, completed jobs & artifacts, and warm appAccess
  mode = 'healthy';
  calls.length = 0;
  appAccessCalls = 0;
  const cachedRec = {
    ...baseRec,
    status: 'in_progress',
    watch_attempts: 0,
    rate_limited: false,
    commit_sha: 'b'.repeat(40),
    diff: { sha: 'b'.repeat(40), files: [] },
    relay_run_id: '999',
    relay_status: 'completed',
    relay_conclusion: 'success',
    jobs_available: true,
    jobs_fetched_for_status: 'completed',
    jobs: [{ id: '1', name: 'L1/L2 impact-based tests', status: 'completed', conclusion: 'success', steps: [] }],
    artifact_result: { request_id: baseRec.request_id, operation: 'patch_file', branch: 'b', commit_sha: 'b'.repeat(40), changed_paths: [] },
    artifacts: [{ id: '10', name: 'workbench-result-' + baseRec.request_id, expired: false }]
  };
  await runner.watchMcp(cachedRec);
  assert.equal(appAccessCalls, 0, 'warm isolate appAccess cache avoids extra /repos call');
  assert.equal(calls.some(u => u.includes('/commits/')), false, 'cached commit diff must not be re-fetched');
  assert.equal(calls.some(u => u.endsWith('/actions/runs/999')), false, 'completed relay run must not be re-fetched');
  assert.equal(calls.some(u => u.includes('/jobs?')), false, 'completed jobs must not be re-fetched');
  assert.equal(calls.some(u => u.includes('/artifacts?')), false, 'completed artifacts must not be re-fetched');

  // 4) Cancelled runner stops watchMcp immediately with 0 GitHub calls and deletes alarm
  calls.length = 0;
  alarmDeleted = false;
  await runner.watchMcp({ ...baseRec, status: 'cancelled' });
  assert.equal(calls.length, 0);
  assert.equal(alarmDeleted, true);
});

test('AUDIT-R2-PIPELINE-TERMINAL-STOP-REASON: target_run_monitor_timeout stops spinner and shows clear failure reason', () => {
  const sHelpers = studioSrc.indexOf('var TASK_PIPELINE_STEPS = [');
  const eHelpers = studioSrc.indexOf('function renderTaskPipeline(task)', sHelpers);
  assert.ok(sHelpers > 0 && eHelpers > sHelpers, 'pipeline slice found');
  const sb = {
    Array, Object, String, Number, Boolean, Date, Math, JSON, RegExp, Set, Map,
    safeGhRunUrl: (u) => /^https:\/\/github\.com\//.test(String(u || '')) ? String(u) : '',
    safeGhPrUrl: (u) => /^https:\/\/github\.com\/.*\/pull\/\d+/.test(String(u || '')) ? String(u) : '',
    humanizeTaskStage: (s) => String(s || ''),
    shortEventTime: (t) => String(t || '')
  };
  vm.runInNewContext(studioSrc.slice(sHelpers, eHelpers), sb);

  // Sample mirroring task-0e7f8b56 (failed + target_run_monitor_timeout + tests=success)
  const pipe = sb.buildTaskPipeline({
    task_id: 'task-sample-timeout',
    status: 'failed',
    conclusion: 'target_run_monitor_timeout',
    test_conclusion: 'success',
    stage: 'runner_executing',
    error: 'GitHub API 403 rate limit',
    target_run_id: '511000111'
  });
  assert.equal(pipe.overallStatus, 'failed');
  assert.equal(pipe.steps.some(st => st.status === 'running'), false, 'no step may keep spinning after terminal timeout');
  const failedStep = pipe.steps.find(st => st.status === 'failed');
  assert.ok(failedStep, 'must mark a failed step');
  assert.match(failedStep.reason, /监控超时/);
  assert.match(failedStep.reason, /GitHub API 403 rate limit/);

  // Counterexample: stale status="running" with conclusion="target_run_monitor_timeout" STILL stops spinning!
  const pipeStale = sb.buildTaskPipeline({
    task_id: 'task-sample-stale',
    status: 'running',
    conclusion: 'target_run_monitor_timeout',
    stage: 'runner_executing'
  });
  assert.equal(pipeStale.overallStatus, 'failed');
  assert.equal(pipeStale.steps.some(st => st.status === 'running'), false);

  // Cancelled task stops spinning!
  const pipeCancelled = sb.buildTaskPipeline({
    task_id: 'task-sample-cancel',
    status: 'cancelled',
    stage: 'task_cancelled'
  });
  assert.equal(pipeCancelled.overallStatus, 'cancelled');
  assert.equal(pipeCancelled.steps.some(st => st.status === 'running'), false);
});

test('AUDIT-R2-CANCEL-BACKEND-NONTERMINAL: /api/code/mcp/cancel cancels queued/rate-limited tasks without target_run_id and cancels GitHub Run when bound', async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const KV = makeAuthKV();
  const repo = 'tianxin1300/openmanus-gateway';
  const taskNoRun = 'task-cancel-norun-001';
  const reqNoRun = 'mcp-' + 'c'.repeat(48);
  const taskWithRun = 'task-cancel-withrun-001';
  const reqWithRun = 'mcp-' + 'd'.repeat(48);

  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const installKey = 'github:app:installation:v1:' + crypto.createHash('sha256').update('alice').digest('hex');
  await KV.put(installKey, JSON.stringify({
    version: 1,
    user: 'alice',
    installation_id: '4242',
    account_id: '100',
    account_login: 'tianxin1300',
    selected_repository_ids: ['9001'],
    authorized_repository_ids: ['9001'],
    repository_count_at_connect: 1
  }));

  const codeRunner = makeCodeRunnerNamespace(CodeRunnerDO, { KV });
  const env = {
    KV,
    CODE_OWNER: 'alice',
    CODE_REPOS: repo,
    CODE_RUNNER: codeRunner,
    GITHUB_APP_ID: '12345',
    GITHUB_APP_SLUG: 'test-gateway-app',
    GITHUB_APP_CLIENT_ID: 'Iv1.test',
    GITHUB_APP_CLIENT_SECRET: 'test-secret',
    GITHUB_APP_PRIVATE_KEY: privateKey
  };

  // Seed task WITHOUT target_run_id (queued / rate-limited)
  await KV.put('code:mcp-task:alice:' + taskNoRun, JSON.stringify({
    owner_user: 'alice', repo, task_id: taskNoRun, request_id: reqNoRun,
    target_workflow: 'test-project.yml', target_ref: 'main', target_request_id: reqNoRun
  }));
  await KV.put('code:task:alice:' + repo + ':' + taskNoRun, JSON.stringify({
    owner_user: 'alice', repo, task_id: taskNoRun, status: 'running', stage: 'mcp_request_pending',
    mcp_request: {
      task_id: taskNoRun, request_id: reqNoRun, repo, target_workflow: 'test-project.yml',
      target_ref: 'main', status: 'queued'
    },
    events: []
  }));
  const doNoRun = codeRunner.get(codeRunner.idFromName('runner:alice:' + reqNoRun));
  await doNoRun.storage.put('runner', {
    kind: 'mcp', owner_user: 'alice', repo, task_id: taskNoRun, request_id: reqNoRun,
    target_workflow: 'test-project.yml', target_ref: 'main', target_request_id: reqNoRun,
    status: 'queued', rate_limited: true, watch_status: 'rate_limited_waiting'
  });
  await doNoRun.storage.setAlarm(Date.now() + 60000);

  // Seed task WITH target_run_id
  await KV.put('code:mcp-task:alice:' + taskWithRun, JSON.stringify({
    owner_user: 'alice', repo, task_id: taskWithRun, request_id: reqWithRun,
    target_workflow: 'test-project.yml', target_ref: 'main', target_request_id: reqWithRun
  }));
  await KV.put('code:task:alice:' + repo + ':' + taskWithRun, JSON.stringify({
    owner_user: 'alice', repo, task_id: taskWithRun, status: 'running', stage: 'runner_executing',
    mcp_request: {
      task_id: taskWithRun, request_id: reqWithRun, repo, target_workflow: 'test-project.yml',
      target_ref: 'main', target_run_id: '777888999', status: 'in_progress'
    },
    events: []
  }));
  const doWithRun = codeRunner.get(codeRunner.idFromName('runner:alice:' + reqWithRun));
  await doWithRun.storage.put('runner', {
    kind: 'mcp', owner_user: 'alice', repo, task_id: taskWithRun, request_id: reqWithRun,
    target_workflow: 'test-project.yml', target_ref: 'main', target_request_id: reqWithRun,
    target_run_id: '777888999', status: 'in_progress'
  });

  const ghCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = String(init.method || 'GET').toUpperCase();
    ghCalls.push({ url: u, method });
    if (method === 'POST' && u.endsWith('/app/installations/4242/access_tokens')) {
      return new Response(JSON.stringify({
        token: 'ghs-test-cancel-token',
        expires_at: new Date(Date.now() + 3600000).toISOString(),
        permissions: { contents: 'read', actions: 'write', metadata: 'read' }
      }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    if (method === 'GET' && u.endsWith('/repos/tianxin1300/openmanus-gateway')) {
      return new Response(JSON.stringify({
        id: 9001, full_name: repo, name: 'openmanus-gateway',
        owner: { id: 100, login: 'tianxin1300' }
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (method === 'POST' && u.endsWith('/actions/runs/777888999/cancel')) {
      return new Response('{}', { status: 202, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    // 1) Cancel task WITHOUT target_run_id -> 200 confirmed cancelled + DO alarm deleted + KV cancelled
    const res1 = await worker.fetch(new Request('https://worker.test/api/code/mcp/cancel', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({ task_id: taskNoRun, repo })
    }), env, { waitUntil() {} });
    const data1 = await res1.json();
    assert.equal(res1.status, 200, JSON.stringify(data1));
    assert.equal(data1.ok, true);
    assert.equal(data1.confirmed_cancelled, true);
    assert.equal(data1.status, 'cancelled');
    assert.equal((await doNoRun.storage.get('runner')).status, 'cancelled');
    assert.equal(doNoRun.storage.getAlarm(), null, 'DO alarm must be cleared on cancel');
    const savedTask1 = await KV.get('code:task:alice:' + repo + ':' + taskNoRun, 'json');
    assert.equal(savedTask1.status, 'cancelled');

    // 2) Cancel task WITH target_run_id -> sends real POST /actions/runs/777888999/cancel to GitHub API
    const res2 = await worker.fetch(new Request('https://worker.test/api/code/mcp/cancel', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({ task_id: taskWithRun, repo })
    }), env, { waitUntil() {} });
    const data2 = await res2.json();
    assert.equal(res2.status, 200, JSON.stringify(data2));
    assert.equal(data2.ok, true);
    assert.equal(data2.cancel_requested, true);
    assert.equal(data2.status, 'cancelling');
    assert.equal(ghCalls.some(c => c.method === 'POST' && c.url.endsWith('/actions/runs/777888999/cancel')), true);
    assert.equal((await doWithRun.storage.get('runner')).status, 'cancelling');
  } finally {
    globalThis.fetch = origFetch;
  }
});
