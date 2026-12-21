'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let worker;
const workerReady = import('../worker.js').then(module => { worker = module.default; });
const workerSource = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const frontendSource = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');

function fixtureKV() {
  const rows = new Map([
    ['token:alice-token', 'alice'],
    ['token:bob-token', 'bob']
  ]);
  return {
    rows,
    async get(key, type) {
      const value = rows.get(key);
      if (value == null) return null;
      if (type === 'json' && typeof value === 'string') return JSON.parse(value);
      return value;
    },
    async put(key, value) {
      rows.set(key, String(value));
    },
    async delete(key) {
      rows.delete(key);
    },
    async list({ prefix = '', limit = 1000 } = {}) {
      const keys = [];
      for (const name of rows.keys()) {
        if (name.startsWith(prefix)) {
          keys.push({ name });
          if (keys.length >= limit) break;
        }
      }
      return { keys, list_complete: true };
    }
  };
}

async function sha256Hex(value) {
  const digest = await crypto.webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function postStream(env, body) {
  await workerReady;
  const waits = [];
  const response = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stream: true, ...body })
  }), env, { waitUntil(promise) { waits.push(promise); } });
  const text = await response.text();
  await Promise.all(waits);
  const events = [];
  for (const block of text.split('\n\n')) {
    if (!block.trim()) continue;
    let name = '';
    const dataLines = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) name = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    const raw = dataLines.join('\n');
    if (name && raw && raw !== '[DONE]') {
      try { events.push({ event: name, data: JSON.parse(raw) }); } catch {}
    }
  }
  return { response, text, events };
}

async function postJson(env, body) {
  await workerReady;
  const waits = [];
  const response = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }), env, { waitUntil(promise) { waits.push(promise); } });
  const payload = await response.json();
  await Promise.all(waits);
  return { response, payload };
}

function makeFakeClaimsDO() {
  return {
    idFromName(name) { return name; },
    get() {
      return {
        async fetch() {
          return new Response(JSON.stringify(null), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      };
    }
  };
}

test('PR1-ATTEMPT-AUDIT-01: task_attempt creates and closes execution audit record for nextTaskId linked to oldTaskId', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const kv = fixtureKV();
  const repo = 'tianxin1300/openmanus-gateway';
  const oldTaskId = 'task-attempt-old001';
  const bindingKey = 'github:app:installation:v1:' + await sha256Hex('alice');
  kv.rows.set(bindingKey, JSON.stringify({
    version: 1,
    user: 'alice',
    installation_id: '123456',
    account_login: 'tianxin1300',
    account_id: 99,
    selected_repository_ids: [42]
  }));
  kv.rows.set(`code:task:alice:${repo}:${oldTaskId}`, JSON.stringify({
    task_id: oldTaskId,
    owner_user: 'alice',
    repo,
    attempt: 1,
    status: 'failed',
    stage: 'ai_generating',
    events: []
  }));

  const env = {
    KV: kv,
    CODE_CLAIMS: makeFakeClaimsDO(),
    CODE_OWNER: 'alice',
    AGENT_USER: 'alice',
    CODE_REPOS: repo,
    GITHUB_APP_ID: '12345',
    GITHUB_APP_SLUG: 'openmanus-test',
    GITHUB_APP_CLIENT_ID: 'Iv1.testclientid',
    GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
    GITHUB_APP_PRIVATE_KEY: privateKey
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(typeof input === 'string' ? input : input.url);
    if (url.includes('/app/installations/123456/access_tokens')) {
      return new Response(JSON.stringify({
        token: 'ghs_test_installation_token',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        permissions: { contents: 'write', pull_requests: 'write', actions: 'write' }
      }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/installation/repositories')) {
      return new Response(JSON.stringify({
        total_count: 1,
        repositories: [{ id: 42, full_name: repo, name: 'openmanus-gateway', owner: { login: 'tianxin1300' }, default_branch: 'main', private: false }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.endsWith("/app/installations/123456")) {
      return new Response(JSON.stringify({
        id: 123456,
        account: { login: "tianxin1300", id: 99, type: "User" },
        repository_selection: "selected",
        permissions: { contents: "write", pull_requests: "write", actions: "write" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({ error: "unexpected_fetch", url }), { status: 500, headers: { "Content-Type": "application/json" } });
  };

  try {
    const { response, text, events } = await postStream(env, {
      token: 'alice-token',
      task_id: oldTaskId,
      code_mode: true,
      code_project: repo,
      message: '修改 README.md',
      messages: [{ role: 'user', content: '修改 README.md' }]
    });
    assert.equal(response.status, 200);
    const attemptEvent = events.find(e => e.event === 'task_attempt');
    assert.ok(attemptEvent, 'task_attempt SSE event must be emitted; got: ' + text.slice(0, 600));
    const nextTaskId = attemptEvent.data.task_id;
    assert.ok(nextTaskId && nextTaskId !== oldTaskId, 'attempt must generate a distinct nextTaskId');
    assert.equal(attemptEvent.data.parent_task_id, oldTaskId);
    assert.equal(attemptEvent.data.attempt, 2);

    const oldExecRaw = kv.rows.get('execution:channel:openai_api:' + oldTaskId);
    assert.ok(oldExecRaw, 'oldTaskId execution audit record must exist');
    const oldExec = JSON.parse(oldExecRaw);
    assert.equal(oldExec.audit_status, 'complete');
    assert.ok(oldExec.events.some(ev => ev.type === 'attempt_superseded' && ev.next_task_id === nextTaskId));

    const nextExecRaw = kv.rows.get('execution:channel:openai_api:' + nextTaskId);
    assert.ok(nextExecRaw, 'nextTaskId execution audit record must be persisted in KV');
    const nextExec = JSON.parse(nextExecRaw);
    assert.equal(nextExec.task_id, nextTaskId);
    assert.equal(nextExec.audit_status, 'complete');
    assert.equal(nextExec.execution_context.ueap.parent_task_id, oldTaskId);
    assert.equal(nextExec.execution_context.user, 'alice');

    // Follow-up referencing nextTaskId must resolve without parent_task_forbidden.
    const followUp = await postStream(env, {
      token: 'alice-token',
      task_id: 'task-followup-after-attempt01',
      parent_task_id: nextTaskId,
      strict_parent_task: true,
      messages: [{ role: 'user', content: 'follow-up check' }],
      tools: [{ type: 'function', function: { name: 'noop', description: 'noop', parameters: { type: 'object', properties: {} } } }],
      tool_choice: 'auto'
    });
    assert.equal(followUp.response.status, 200);
    assert.equal(followUp.text.includes('parent_task_forbidden'), false);
    const followUpExec = JSON.parse(kv.rows.get('execution:channel:openai_api:task-followup-after-attempt01'));
    assert.equal(followUpExec.execution_context.ueap.parent_task_id, nextTaskId);
    assert.equal(followUpExec.audit_status, 'complete');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PR1-FOLLOWUP-DOWNGRADE-01: missing parent_task_id on non-strict authenticated follow-up downgrades instead of 403', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ message: { role: 'assistant', content: 'downgraded ok' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  try {
    const kv = fixtureKV();
    const env = { KV: kv, GROQ_KEYS: 'test-only-key' };
    const missingParent = 'task-missing-parent-999';

    // 1. Streaming follow-up (default non-strict)
    const streamRes = await postStream(env, {
      token: 'alice-token',
      task_id: 'task-child-downgrade-01',
      parent_task_id: missingParent,
      messages: [{ role: 'user', content: 'hello follow up' }],
      tools: [{ type: 'function', function: { name: 'lookup', description: 'noop', parameters: { type: 'object', properties: {} } } }],
      tool_choice: 'auto'
    });
    assert.equal(streamRes.response.status, 200);
    assert.equal(streamRes.text.includes('parent_task_forbidden'), false);
    const warnEvent = streamRes.events.find(e => e.event === 'parent_task_downgraded');
    assert.ok(warnEvent, 'parent_task_downgraded warning event must be emitted');
    assert.equal(warnEvent.data.dropped_parent_task_id, missingParent);

    const childExec = JSON.parse(kv.rows.get('execution:channel:openai_api:task-child-downgrade-01'));
    assert.equal(childExec.audit_status, 'complete');
    assert.equal(childExec.execution_context.ueap.parent_task_id, '');
    assert.ok(childExec.events.some(ev => ev.type === 'parent_task_downgraded' && ev.severity === 'warning' && ev.dropped_parent_task_id === missingParent));

    // 2. Non-streaming explicit followup mode
    const jsonRes = await postJson(env, {
      token: 'alice-token',
      task_id: 'task-child-downgrade-02',
      parent_task_id: missingParent,
      parent_task_mode: 'followup',
      messages: [{ role: 'user', content: 'hello non-stream follow up' }],
      tools: [{ type: 'function', function: { name: 'lookup', description: 'noop', parameters: { type: 'object', properties: {} } } }],
      tool_choice: 'auto'
    });
    assert.equal(jsonRes.response.status, 200);
    assert.notEqual(jsonRes.payload.error, 'parent_task_forbidden');
    const childExec2 = JSON.parse(kv.rows.get('execution:channel:openai_api:task-child-downgrade-02'));
    assert.equal(childExec2.execution_context.ueap.parent_task_id, '');
    assert.ok(childExec2.events.some(ev => ev.type === 'parent_task_downgraded'));

    // 3. Explicit strict mode still fails closed with humanized Chinese message
    const strictStream = await postStream(env, {
      token: 'alice-token',
      task_id: 'task-child-strict-03',
      parent_task_id: missingParent,
      strict_parent_task: true,
      messages: [{ role: 'user', content: 'strict link' }]
    });
    const strictFailed = strictStream.events.find(e => e.event === 'task_failed');
    assert.ok(strictFailed, 'strict missing parent must emit task_failed');
    assert.equal(strictFailed.data.error_code, 'parent_task_forbidden');
    assert.match(strictFailed.data.error, /关联的原任务无法访问或已失效/);

    // 4. Anonymous still fails closed even in streaming non-strict mode
    const anonStream = await postStream(env, {
      task_id: 'task-child-anon-04',
      parent_task_id: missingParent,
      messages: [{ role: 'user', content: 'anon link' }]
    });
    const anonFailed = anonStream.events.find(e => e.event === 'task_failed');
    assert.ok(anonFailed, 'anonymous parent link must still fail closed');
    assert.equal(anonFailed.data.error_code, 'parent_task_forbidden');

    // 5. Cross-user parent still fails closed even in streaming non-strict mode
    const bobParent = 'task-bob-parent-05';
    kv.rows.set('execution:channel:openai_api:' + bobParent, JSON.stringify({
      task_id: bobParent,
      audit_status: 'complete',
      execution_context: {
        version: 1, user: 'bob', repo: 'channel/openai_api', ref: 'events',
        task_id: bobParent, operation: 'channel.openai_api.event',
        session: 'openai:bob', request_id: 'req-bob', trace_id: 'req-bob',
        at: new Date().toISOString(),
        policy: { ok: true, scope: { channel: 'openai_api', taskKey: bobParent, principal: 'bob', repo: 'channel/openai_api', ref: 'events' } },
        ueap: { actor: 'bob', parent_task_id: '', agent_run_id: bobParent }
      }
    }));
    const crossStream = await postStream(env, {
      token: 'alice-token',
      task_id: 'task-child-cross-05',
      parent_task_id: bobParent,
      messages: [{ role: 'user', content: 'cross user link' }]
    });
    const crossFailed = crossStream.events.find(e => e.event === 'task_failed');
    assert.ok(crossFailed, 'cross-user parent link must still fail closed');
    assert.equal(crossFailed.data.error_code, 'parent_task_forbidden');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PR1-CONTINUE-NO-FAKE-DONE-01: task_continue does not synthesize task_done and errors are humanized', () => {
  const helperStart = frontendSource.indexOf('const TASK_ERROR_MESSAGES =');
  const helperEnd = frontendSource.indexOf('\nasync function requestReply(', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'humanizeTaskError helper exists');

  const finalizeStart = frontendSource.indexOf('  if (!am.failed && !am.stopped) {', frontendSource.indexOf('async function requestReply('));
  const finalizeEnd = frontendSource.indexOf('\n  refreshTaskUI();', finalizeStart);
  assert.ok(finalizeStart >= 0 && finalizeEnd > finalizeStart, 'requestReply finalize block exists');

  const helperCode = frontendSource.slice(helperStart, helperEnd);
  const finalizeCode = frontendSource.slice(finalizeStart, finalizeEnd);

  const runFinalize = (am, taskStatus, opts = {}) => {
    const sandbox = {
      am,
      taskStatus,
      commandMode: Boolean(opts.commandMode),
      targetChars: Number(opts.targetChars || 0),
      Array,
      String
    };
    vm.runInNewContext(helperCode + '\n' + finalizeCode, sandbox);
    return { am: sandbox.am, taskStatus: sandbox.taskStatus };
  };

  // Case 1: task_continue without task_done MUST remain running and NOT push fake task_done
  const runningState = runFinalize(
    { text: '临时分支创建已进入受控 Relay，目标 Job 仍在运行；请保留当前任务，不要重复发起。', failed: false, stopped: false },
    {
      state: 'running',
      events: [
        { status: 'task_created', label: '任务已创建' },
        { status: 'task_queued', label: '任务已进入执行队列' },
        { status: 'task_continue', label: '正在继续生成，已生成 0 字' }
      ]
    }
  );
  assert.equal(runningState.taskStatus.state, 'running');
  assert.equal(runningState.taskStatus.events.some(e => e.status === 'task_done'), false);
  assert.match(runningState.taskStatus.summary, /仍在运行|尚未完成/);

  // Case 2: task_awaiting_approval without task_done MUST NOT push fake task_done
  const approvalState = runFinalize(
    { text: '预览已生成', failed: false, stopped: false },
    {
      state: 'awaiting_approval',
      events: [
        { status: 'task_created', label: '任务已创建' },
        { status: 'task_awaiting_approval', label: '等待审批：修改预览已生成，尚未合并或交付' }
      ]
    }
  );
  assert.equal(approvalState.taskStatus.state, 'awaiting_approval');
  assert.equal(approvalState.taskStatus.events.some(e => e.status === 'task_done'), false);

  // Case 3: humanizeTaskError maps raw codes & HTTP JSON errors cleanly
  const sandbox = { String, JSON };
  vm.runInNewContext(helperCode, sandbox);
  assert.match(sandbox.humanizeTaskError('parent_task_forbidden'), /关联的原任务无法访问或已失效/);
  assert.match(sandbox.humanizeTaskError('服务返回 403：{"error":"parent_task_forbidden"}'), /关联的原任务无法访问或已失效/);
  assert.equal(sandbox.extractTaskErrorCode('服务返回 403：{"error":"parent_task_forbidden"}'), 'parent_task_forbidden');
  assert.match(sandbox.humanizeTaskError('execution_audit_unavailable'), /执行记录保存失败/);

  // Case 4: failed state summary uses humanized message instead of raw error code
  const failedState = runFinalize(
    { text: '❌ parent_task_forbidden', failed: true, stopped: false },
    { state: 'failed', errorCode: 'parent_task_forbidden', events: [] }
  );
  assert.equal(failedState.taskStatus.state, 'failed');
  assert.match(failedState.taskStatus.summary, /关联的原任务无法访问或已失效/);
  assert.equal(failedState.taskStatus.summary.includes('parent_task_forbidden'), false);

  // Case 5: frontend metadata keeps error_code in small tag & send() does not force-bind prior failed task_id
  assert.match(frontendSource, /\[item\.time, item\.provider, item\.model, item\.status, item\.errorCode,/);
  assert.match(frontendSource, /parent_task_mode: taskMessage\.explicit_parent_link \? "strict" : "followup"/);
  assert.equal(frontendSource.includes('parent_task_id: priorTask ? priorTask.task_id : ""'), false);
});
