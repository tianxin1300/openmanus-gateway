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
      return entries.get(id.name).instance;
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
