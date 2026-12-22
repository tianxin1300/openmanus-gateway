'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { generateKeyPairSync, createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const frontendSrc = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const workerPromise = import('../worker.js').then((mod) => mod.default);

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const appPrivateKey = privateKey.export({ type: 'pkcs8', format: 'pem' });

function makeKV(initial = []) {
  const rows = new Map(initial);
  const puts = [];
  const deletes = [];
  return {
    rows,
    puts,
    deletes,
    async get(key, type) {
      const value = rows.get(String(key));
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : String(value);
    },
    async put(key, value) {
      puts.push(String(key));
      rows.set(String(key), String(value));
    },
    async delete(key) {
      deletes.push(String(key));
      rows.delete(String(key));
    },
    async list({ prefix = '' } = {}) {
      return { keys: [...rows.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
    }
  };
}

function attachAppInstallation(kv, user = 'owner', installationId = '9001', repoId = '101') {
  const installationKey = 'github:app:installation:v1:' + createHash('sha256').update(String(user)).digest('hex');
  kv.rows.set(installationKey, JSON.stringify({
    version: 1,
    user: String(user),
    installation_id: String(installationId),
    account_id: '77',
    account_login: String(user),
    github_user_id: '77',
    github_user_login: String(user),
    selected_repository_ids: [String(repoId)],
    authorized_repository_ids: [String(repoId)]
  }));
}

function withGithubAppFetch(repoFullName = 'owner/app', repoId = 101) {
  return async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (url.hostname === 'api.github.com' && url.pathname === '/app/installations/9001' && method === 'GET') {
      return new Response(JSON.stringify({ id: 9001, account: { id: 77, login: 'owner' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url.hostname === 'api.github.com' && url.pathname === '/app/installations/9001/access_tokens' && method === 'POST') {
      return new Response(JSON.stringify({
        token: 'ghs_restore_test_token',
        expires_at: '2099-01-01T00:00:00Z',
        permissions: { contents: 'read', actions: 'write', metadata: 'read' }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.hostname === 'api.github.com' && url.pathname === '/repos/' + repoFullName && method === 'GET') {
      return new Response(JSON.stringify({
        id: repoId, full_name: repoFullName, name: repoFullName.split('/')[1],
        owner: { id: 77, login: 'owner' }, private: true, default_branch: 'main'
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.hostname === 'api.github.com' && url.pathname === '/installation/repositories') {
      return new Response(JSON.stringify({
        total_count: 1,
        repositories: [{
          id: repoId, full_name: repoFullName, name: repoFullName.split('/')[1],
          owner: { login: 'owner' }, private: true, default_branch: 'main'
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error('Unexpected fetch in RESTORE test: ' + method + ' ' + url.toString());
  };
}

function makeRunnerDO(runnerStateByKey = new Map()) {
  const actions = [];
  return {
    actions,
    idFromName(name) { return { name }; },
    get(id) {
      return {
        async fetch(url, init = {}) {
          const action = new URL(String(url)).pathname.replace(/^\/+/, '');
          actions.push({ id: id.name, action, body: init.body ? JSON.parse(String(init.body)) : {} });
          const state = runnerStateByKey.get(id.name) || null;
          return new Response(JSON.stringify({ ok: !!state, runner: state }), {
            status: 200,
            headers: { 'content-type': 'application/json' }
          });
        }
      };
    }
  };
}

function appBaseEnv(kv, extra = {}) {
  return Object.assign({
    KV: kv,
    GITHUB_APP_ID: '12345',
    GITHUB_APP_SLUG: 'openmanus-gateway-app',
    GITHUB_APP_CLIENT_ID: 'Iv1.test-client-id',
    GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
    GITHUB_APP_PRIVATE_KEY: appPrivateKey
  }, extra);
}

function loadClientRestoreHelpers(overrides = {}) {
  const start = frontendSrc.indexOf('const __omActiveTaskPollers = new Map();');
  const end = frontendSrc.indexOf('function createIntentClassificationBar(m)');
  assert.ok(start > 0 && end > start, 'restore helpers must exist in frontend/index.html');
  const isLiveStart = start;
  const isLiveEnd = frontendSrc.indexOf('function isTerminalCodeTaskState(state)');
  const bindingsStart = frontendSrc.indexOf('function isValidRestoreTaskId(id)');
  const bindingsEnd = frontendSrc.indexOf('async function requestServerClassification(');
  assert.ok(isLiveEnd > isLiveStart && bindingsStart > 0 && bindingsEnd > bindingsStart);
  const code = frontendSrc.slice(isLiveStart, isLiveEnd) + '\n' + frontendSrc.slice(bindingsStart, bindingsEnd);
  const sandbox = {
    Map, Set, Array, Object, String, Number, Date, JSON, Math, RegExp, Promise,
    encodeURIComponent,
    setTimeout: overrides.setTimeout || setTimeout,
    clearTimeout: overrides.clearTimeout || clearTimeout,
    GATEWAY: 'https://worker.test',
    authToken: overrides.authToken !== undefined ? overrides.authToken : 'owner-tok',
    busy: false,
    cur: overrides.cur || 'chat-1',
    save: overrides.save || (() => {}),
    render: overrides.render || (() => {}),
    authFetch: overrides.authFetch || (async () => ({ ok: false, status: 503 })),
    isSafeGithubPrUrl: (u) => /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/[1-9][0-9]*$/.test(String(u || '')),
    normalizeTaskEvidence: (ev) => Object.assign({}, ev || {}),
    mergeTaskEvidence: (a, b) => Object.assign({}, a || {}, Object.fromEntries(Object.entries(b || {}).filter(([, v]) => v !== '' && v != null))),
    dispatchReceiptStatusLabel: (st) => String(st || ''),
    formatBeijingTime: (d) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString().slice(11, 19) : ''),
    formatCodeTaskResultLabel: (o) => String((o && o.status) || ''),
    __omLiveSessionMessages: new Set(),
    resolveMessageTaskMode: (m) => {
      const explicit = String((m && (m.task_mode || (m.taskStatus && m.taskStatus.task_mode))) || '').toLowerCase();
      return ['chat', 'writing', 'plan', 'code', 'agent'].includes(explicit) ? explicit : '';
    }
  };
  vm.runInNewContext(
    code + '\nglobalThis.__r = { __omActiveTaskPollers, __omRestoreInFlight, __omRestoreDoneSig, isLiveSessionTaskMessage, isValidRestoreTaskId, collectTaskBindings, restoreRankOfStatus, isTerminalRestoreClientStatus, applyRestoredTaskSnapshot, stopTaskPoller, ensureRestoredTaskPoller, restoreChatTasks };',
    sandbox
  );
  return sandbox.__r;
}

// RESTORE-001: unauthenticated GET /api/chat/tasks/restore -> 401
test('RESTORE-001: GET /api/chat/tasks/restore enforces authentication (401)', async () => {
  const worker = await workerPromise;
  const kv = makeKV([['token:owner-tok', 'owner']]);
  const res = await worker.fetch(new Request('https://worker.test/api/chat/tasks/restore?chat_id=c1&task_ids=task-12345678', {
    method: 'GET'
  }), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 401);
});

// RESTORE-002: MCP/Runner dispatch task restore returns complete evidence & events
test('RESTORE-002: GET /api/chat/tasks/restore restores MCP/Runner task evidence, branch, PR, runs, and events', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-mcp-001';
  const reqId = 'req-restore-mcp-001';
  const kv = makeKV([
    ['token:owner-tok', 'owner'],
    ['code:mcp-task:owner:' + tid, JSON.stringify({
      owner_user: 'owner',
      task_id: tid,
      repo: 'owner/app',
      request_id: reqId,
      target_ref: 'code/fix-restore'
    })],
    ['code:task:owner:owner/app:' + tid, JSON.stringify({
      owner_user: 'owner',
      repo: 'owner/app',
      task_id: tid,
      task_mode: 'code',
      status: 'running',
      stage: 'runner_executing',
      branch: 'code/fix-restore',
      base_sha: 'aaaaaaa1111111',
      pr_number: '2401',
      pr_url: 'https://github.com/owner/app/pull/2401',
      relay_run_id: '50001',
      relay_run_url: 'https://github.com/owner/app/actions/runs/50001',
      target_run_id: '50002',
      target_run_url: 'https://github.com/owner/app/actions/runs/50002',
      head_sha: 'bbbbbbb2222222',
      updated_at: '2026-12-22T15:00:00Z',
      events: [{ type: 'branch_created', at: '2026-12-22T14:59:00Z', label: '已建分支' }]
    })]
  ]);
  attachAppInstallation(kv, 'owner');
  const runnerDO = makeRunnerDO(new Map([
    ['runner:owner:' + reqId, {
      owner_user: 'owner',
      task_id: tid,
      status: 'in_progress',
      stage: 'target_run_active',
      relay_run_id: '50001',
      target_run_id: '50002',
      head_sha: 'bbbbbbb2222222',
      updated_at: '2026-12-22T15:00:05Z'
    }]
  ]));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = withGithubAppFetch('owner/app', 101);
  try {
    const res = await worker.fetch(new Request('https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid, {
      method: 'GET',
      headers: { Authorization: 'Bearer owner-tok' }
    }), appBaseEnv(kv, { CODE_RUNNER: runnerDO }), { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.tasks.length, 1);
    const t = body.tasks[0];
    assert.equal(t.found, true);
    assert.equal(t.dispatch_receipt, true);
    assert.equal(t.branch, 'code/fix-restore');
    assert.equal(t.pr_number, '2401');
    assert.equal(t.pr_url, 'https://github.com/owner/app/pull/2401');
    assert.equal(t.relay_run_id, '50001');
    assert.equal(t.target_run_id, '50002');
    assert.equal(t.head_sha, 'bbbbbbb2222222');
    assert.equal(t.status, 'in_progress');
    assert.equal(t.poll_required, true);
    assert.equal(t.events.length, 1);
    assert.equal(kv.puts.length, 0, 'restore must be strictly read-only');
    assert.ok(runnerDO.actions.every((a) => a.action === 'state'), 'restore must only invoke read-only state action on Runner DO');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// RESTORE-003: repo code task restore works without MCP index
test('RESTORE-003: GET /api/chat/tasks/restore restores repo code tasks directly', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-code-002';
  const kv = makeKV([
    ['token:owner-tok', 'owner'],
    ['code:task:owner:owner/app:' + tid, JSON.stringify({
      owner_user: 'owner',
      repo: 'owner/app',
      task_id: tid,
      task_mode: 'code',
      status: 'completed',
      conclusion: 'success',
      stage: 'done',
      branch: 'code/done-branch',
      pr_number: '2402',
      pr_url: 'https://github.com/owner/app/pull/2402',
      updated_at: '2026-12-22T15:10:00Z'
    })]
  ]);
  attachAppInstallation(kv, 'owner');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = withGithubAppFetch('owner/app', 101);
  try {
    const res = await worker.fetch(new Request(
      'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid + '&repo=owner/app',
      { method: 'GET', headers: { Authorization: 'Bearer owner-tok' } }
    ), appBaseEnv(kv), { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.tasks[0].found, true);
    assert.equal(body.tasks[0].status, 'completed');
    assert.equal(body.tasks[0].poll_required, false);
    assert.equal(body.tasks[0].branch, 'code/done-branch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// RESTORE-004: channel execution record restore uses real key execution:channel:<ch>:<tid>
test('RESTORE-004: GET /api/chat/tasks/restore falls back to execution:channel:<ch>:<tid> for owned agent tasks', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-chan-003';
  const kv = makeKV([
    ['token:owner-tok', 'owner'],
    ['execution:channel:web_chat:' + tid, JSON.stringify({
      task_id: tid,
      execution_context: {
        version: 1,
        user: 'owner',
        repo: 'channel/web_chat',
        ref: 'events',
        task_id: tid,
        operation: 'channel.web_chat.event',
        session: 'web:owner',
        policy: { ok: true, scope: { principal: 'owner', repo: 'channel/web_chat', ref: 'events', taskKey: tid } },
        request_id: 'req-' + tid,
        trace_id: 'req-' + tid,
        ueap: { actor: 'owner' },
        at: '2026-12-22T15:19:50Z'
      },
      status: 'completed',
      stage: 'response_ready',
      updated_at: '2026-12-22T15:20:00Z',
      events: [{ type: 'execution_started', at: '2026-12-22T15:19:50Z' }]
    })]
  ]);
  const res = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid,
    { method: 'GET', headers: { Authorization: 'Bearer owner-tok' } }
  ), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tasks[0].found, true);
  assert.equal(body.tasks[0].task_mode, 'agent');
  assert.equal(body.tasks[0].status, 'completed');
  assert.equal(body.tasks[0].poll_required, false);
  assert.equal(body.tasks[0].events.length, 1);
});

// RESTORE-005: cross-user isolation blocks unauthorized access to channel records
test('RESTORE-005: GET /api/chat/tasks/restore denies cross-user channel execution records', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-other-004';
  const kv = makeKV([
    ['token:guest-tok', 'guest'],
    ['execution:channel:web_chat:' + tid, JSON.stringify({
      task_id: tid,
      execution_context: { user: 'owner', channel: 'web_chat', task_id: tid },
      status: 'completed',
      stage: 'response_ready',
      events: [{ type: 'secret_event' }]
    })]
  ]);
  const res = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid,
    { method: 'GET', headers: { Authorization: 'Bearer guest-tok' } }
  ), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tasks[0].forbidden, true);
  assert.equal(body.tasks[0].ok, false);
  assert.equal(body.tasks[0].poll_required, false);
  assert.equal(body.tasks[0].events, undefined);
});

// RESTORE-006: cross-user MCP index tampering fails closed with forbidden
test('RESTORE-006: GET /api/chat/tasks/restore rejects mismatched owner_user in MCP index', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-tamper-005';
  const kv = makeKV([
    ['token:guest-tok', 'guest'],
    ['code:mcp-task:guest:' + tid, JSON.stringify({
      owner_user: 'owner',
      task_id: tid,
      repo: 'owner/app'
    })]
  ]);
  const res = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid,
    { method: 'GET', headers: { Authorization: 'Bearer guest-tok' } }
  ), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tasks[0].forbidden, true);
  assert.equal(body.tasks[0].error, 'unauthorized');
});

// RESTORE-007: repo ACL denial returns forbidden without leaking task data
test('RESTORE-007: GET /api/chat/tasks/restore denies MCP task when repo ACL fails', async () => {
  const worker = await workerPromise;
  const tid = 'task-restore-acl-006';
  const kv = makeKV([
    ['token:guest-tok', 'guest'],
    ['code:mcp-task:guest:' + tid, JSON.stringify({
      owner_user: 'guest',
      task_id: tid,
      repo: 'owner/private-repo'
    })]
  ]);
  const res = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=' + tid,
    { method: 'GET', headers: { Authorization: 'Bearer guest-tok' } }
  ), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tasks[0].forbidden, true);
  assert.equal(body.tasks[0].error, 'repo_access_denied');
});

// RESTORE-008: missing task returns found:false without throwing
test('RESTORE-008: GET /api/chat/tasks/restore reports found:false cleanly for unknown task IDs', async () => {
  const worker = await workerPromise;
  const kv = makeKV([['token:owner-tok', 'owner']]);
  const res = await worker.fetch(new Request(
    'https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=task-does-not-exist-99',
    { method: 'GET', headers: { Authorization: 'Bearer owner-tok' } }
  ), appBaseEnv(kv), { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.tasks[0].found, false);
  assert.equal(body.tasks[0].poll_required, false);
});

// RESTORE-009: collectTaskBindings extracts from all 5 message binding fields
test('RESTORE-009: collectTaskBindings extracts unique valid task_ids from all 5 message sources', () => {
  const r = loadClientRestoreHelpers();
  const chat = {
    id: 'chat-all-5',
    msgs: [
      { role: 'user', task_id: 'task-bind-source-1', text: 'u1' },
      { role: 'assistant', taskStatus: { task_id: 'task-bind-source-2', repo: 'owner/app' } },
      { role: 'assistant', taskStatus: { evidence: { task_id: 'task-bind-source-3', repo: 'owner/b' } } },
      { role: 'assistant', dispatchReceipt: { task_id: 'task-bind-source-4', repo: 'owner/c' } },
      { role: 'assistant', commandExecution: { task_id: 'task-bind-source-5' } },
      { role: 'assistant', task_id: 'bad-id', text: 'ignored' }
    ]
  };
  const bindings = r.collectTaskBindings(chat);
  assert.deepEqual(
    Array.from(bindings, (b) => b.task_id),
    ['task-bind-source-1', 'task-bind-source-2', 'task-bind-source-3', 'task-bind-source-4', 'task-bind-source-5']
  );
  assert.equal(bindings[1].repo, 'owner/app');
  assert.equal(bindings[2].repo, 'owner/b');
  assert.equal(bindings[3].repo, 'owner/c');
});

// RESTORE-010: chats without task_id skip network restore completely
test('RESTORE-010: restoreChatTasks makes zero network requests for chats without task bindings', async () => {
  let fetchCalls = 0;
  const r = loadClientRestoreHelpers({ authFetch: async () => { fetchCalls++; return { ok: true, json: async () => ({ ok: true, tasks: [] }) }; } });
  const res = await r.restoreChatTasks({ id: 'plain-chat', msgs: [{ role: 'user', text: '你好' }, { role: 'assistant', text: '嗨' }] });
  assert.equal(res, null);
  assert.equal(fetchCalls, 0);
});

// RESTORE-011: applyRestoredTaskSnapshot marks _restoredTask and updates card evidence/events
test('RESTORE-011: applyRestoredTaskSnapshot restores evidence, pipeline events, and _restoredTask flag', () => {
  const r = loadClientRestoreHelpers();
  const chat = {
    id: 'chat-snap',
    msgs: [{ role: 'assistant', task_id: 'task-snap-0001', task_mode: 'code', text: '已派发' }]
  };
  const binding = r.collectTaskBindings(chat)[0];
  const updated = r.applyRestoredTaskSnapshot(chat, binding, {
    task_id: 'task-snap-0001',
    repo: 'owner/app',
    task_mode: 'code',
    dispatch_receipt: true,
    status: 'running',
    stage: 'branch_created',
    branch: 'code/snap-branch',
    relay_run_id: '7001',
    updated_at: '2026-12-22T16:00:00Z',
    events: [{ at: '2026-12-22T16:00:00Z', label: '创建分支' }]
  });
  assert.equal(updated, true);
  assert.equal(chat.msgs[0]._restoredTask, true);
  assert.equal(chat.msgs[0].dispatchReceipt.branch, 'code/snap-branch');
  assert.equal(chat.msgs[0].taskStatus.evidence.relay_run_id, '7001');
  assert.equal(chat.msgs[0].taskStatus.events.length, 1);
  assert.equal(r.isLiveSessionTaskMessage(chat.msgs[0]), true);
});

// RESTORE-012: historical plain message without _restoredTask still stays hidden
test('RESTORE-012: isLiveSessionTaskMessage allows _restoredTask but keeps unbound/historical flags suppressed', () => {
  const r = loadClientRestoreHelpers();
  assert.equal(r.isLiveSessionTaskMessage({ role: 'assistant', task_id: 'task-old-001', task_mode: 'code', isHistory: true }), false);
  assert.equal(r.isLiveSessionTaskMessage({ role: 'assistant', task_id: 'task-old-002', task_mode: 'code', historical: true }), false);
  assert.equal(r.isLiveSessionTaskMessage({ role: 'assistant', task_id: 'task-old-003', task_mode: 'code', _restoredTask: true }), true);
  assert.equal(r.isLiveSessionTaskMessage({ role: 'assistant', text: 'no task id', _restoredTask: true }), false);
});

// RESTORE-013: stale snapshot never overwrites a newer server terminal state
test('RESTORE-013: applyRestoredTaskSnapshot ignores stale non-terminal snapshots over terminal state', () => {
  const r = loadClientRestoreHelpers();
  const chat = {
    id: 'chat-term',
    msgs: [{
      role: 'assistant',
      task_id: 'task-term-0001',
      task_mode: 'code',
      dispatchReceipt: { task_id: 'task-term-0001', status: 'completed', serverUpdatedAt: Date.parse('2026-12-22T16:10:00Z') },
      taskStatus: { task_id: 'task-term-0001', state: 'done', serverUpdatedAt: Date.parse('2026-12-22T16:10:00Z') }
    }]
  };
  const binding = r.collectTaskBindings(chat)[0];
  const changed = r.applyRestoredTaskSnapshot(chat, binding, {
    task_id: 'task-term-0001',
    task_mode: 'code',
    dispatch_receipt: true,
    status: 'running',
    updated_at: '2026-12-22T16:05:00Z'
  });
  assert.equal(changed, false);
  assert.equal(chat.msgs[0].dispatchReceipt.status, 'completed');
  assert.equal(chat.msgs[0].taskStatus.state, 'done');
});

// RESTORE-014: transient API failure preserves existing rendered card
test('RESTORE-014: restoreChatTasks retains existing local card on transient API/network errors', async () => {
  let renders = 0;
  const r = loadClientRestoreHelpers({
    render: () => { renders++; },
    authFetch: async () => { throw new Error('network flake'); }
  });
  const chat = {
    id: 'chat-net-err',
    msgs: [{ role: 'assistant', task_id: 'task-keep-0001', task_mode: 'code', dispatchReceipt: { task_id: 'task-keep-0001', branch: 'code/keep' } }]
  };
  const res = await r.restoreChatTasks(chat, { force: true });
  assert.equal(res, null);
  assert.equal(chat.msgs[0].dispatchReceipt.branch, 'code/keep');
  assert.equal(renders, 0);
});

// RESTORE-015: single active poller dedupe per task_id
test('RESTORE-015: ensureRestoredTaskPoller creates at most one active poller per task_id', () => {
  const scheduled = [];
  const r = loadClientRestoreHelpers({
    setTimeout: (fn) => { const handle = { fn }; scheduled.push(handle); return handle; },
    clearTimeout: () => {}
  });
  const chat = { id: 'chat-dedupe', msgs: [{ role: 'assistant', task_id: 'task-dedupe-0001', task_mode: 'code' }] };
  const binding = r.collectTaskBindings(chat)[0];
  r.ensureRestoredTaskPoller(chat, binding);
  r.ensureRestoredTaskPoller(chat, binding);
  r.ensureRestoredTaskPoller(chat, binding);
  assert.equal(r.__omActiveTaskPollers.size, 1);
  assert.equal(scheduled.length, 1);
});

// RESTORE-016: poller stops automatically upon terminal state or awaiting_approval with PR
test('RESTORE-016: poller stops when server reports terminal status or awaiting_approval with valid PR', async () => {
  const scheduled = [];
  const r = loadClientRestoreHelpers({
    setTimeout: (fn) => { const handle = { fn }; scheduled.push(handle); return handle; },
    clearTimeout: () => {},
    authFetch: async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        tasks: [{
          task_id: 'task-stop-0001',
          found: true,
          task_mode: 'code',
          dispatch_receipt: true,
          status: 'awaiting_approval',
          pr_number: '2409',
          pr_url: 'https://github.com/owner/app/pull/2409',
          poll_required: false
        }]
      })
    })
  });
  const chat = { id: 'chat-stop', msgs: [{ role: 'assistant', task_id: 'task-stop-0001', task_mode: 'code' }] };
  const binding = r.collectTaskBindings(chat)[0];
  r.ensureRestoredTaskPoller(chat, binding);
  assert.equal(r.__omActiveTaskPollers.size, 1);
  await scheduled[0].fn();
  assert.equal(r.__omActiveTaskPollers.size, 0);
  assert.equal(chat.msgs[0].dispatchReceipt.status, 'awaiting_approval');
});

// RESTORE-017: multi-task chat restores all bound tasks in a single request
test('RESTORE-017: restoreChatTasks batches multiple bound task_ids in one read-only GET request', async () => {
  const requestedUrls = [];
  const r = loadClientRestoreHelpers({
    authFetch: async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          ok: true,
          tasks: [
            { task_id: 'task-multi-0001', found: true, task_mode: 'code', status: 'completed', branch: 'code/m1', poll_required: false },
            { task_id: 'task-multi-0002', found: true, task_mode: 'code', status: 'completed', branch: 'code/m2', poll_required: false }
          ]
        })
      };
    }
  });
  const chat = {
    id: 'chat-multi',
    msgs: [
      { role: 'assistant', task_id: 'task-multi-0001', task_mode: 'code' },
      { role: 'assistant', task_id: 'task-multi-0002', task_mode: 'code' }
    ]
  };
  await r.restoreChatTasks(chat, { force: true });
  assert.equal(requestedUrls.length, 1);
  assert.match(requestedUrls[0], /task-multi-0001/);
  assert.match(requestedUrls[0], /task-multi-0002/);
  assert.equal(chat.msgs[0].taskStatus.evidence.branch, 'code/m1');
  assert.equal(chat.msgs[1].taskStatus.evidence.branch, 'code/m2');
});

// RESTORE-018: restore never re-dispatches workflow_dispatch
test('RESTORE-018: restoreChatTasks and /api/chat/tasks/restore never trigger workflow_dispatch', () => {
  const restoreRouteStart = workerPromise ? workerSrcSlice('/api/chat/tasks/restore', '// ---- v99x：/api/chat') : '';
  assert.doesNotMatch(restoreRouteStart, /workflow_dispatch|dispatch_workflow|codeRunnerCall\([^)]*["']dispatch["']/);
  assert.match(restoreRouteStart, /codeRunnerCall\(env,\s*user,\s*index\.request_id,\s*"state"/);
  const clientStart = frontendSrc.indexOf('async function restoreChatTasks(');
  const clientEnd = frontendSrc.indexOf('async function requestServerClassification(');
  assert.doesNotMatch(frontendSrc.slice(clientStart, clientEnd), /workflow_dispatch|method:\s*["']POST["']/);
});

function workerSrcSlice(startMarker, endMarker) {
  const src = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
  const s = src.indexOf(startMarker);
  const e = src.indexOf(endMarker, s);
  assert.ok(s > 0 && e > s);
  return src.slice(s, e);
}

// RESTORE-019: restoreChatTasks is wired to loadCloudHistory, chat switch, and render
test('RESTORE-019: restoreChatTasks hooks exist in loadCloudHistory, chat selection, and render', () => {
  assert.match(frontendSrc, /restoreChatTasks\(getChat\(\),\s*\{\s*force:\s*true\s*\}\)/);
  assert.match(frontendSrc, /restoreChatTasks\(c,\s*\{\s*force:\s*true\s*\}\)/);
  assert.match(frontendSrc, /if\s*\(typeof restoreChatTasks === "function"\)\s*restoreChatTasks\(c\);/);
});

// RESTORE-020: non-code/non-agent plain task snapshot does not fabricate an evidence card
test('RESTORE-020: applyRestoredTaskSnapshot refuses to fabricate code cards for plain chat/direct records', () => {
  const r = loadClientRestoreHelpers();
  const chat = {
    id: 'chat-plain-direct',
    msgs: [{ role: 'assistant', task_id: 'task-direct-0001', task_mode: 'chat', text: '普通回答' }]
  };
  const binding = r.collectTaskBindings(chat)[0];
  const changed = r.applyRestoredTaskSnapshot(chat, binding, {
    task_id: 'task-direct-0001',
    found: true,
    task_mode: 'chat',
    dispatch_receipt: false,
    status: 'completed'
  });
  assert.equal(changed, false);
  assert.equal(chat.msgs[0]._restoredTask, undefined);
});
