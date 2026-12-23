'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const studioSrc = fs.readFileSync(path.join(root, 'frontend', 'studio.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(root, 'frontend', 'index.html'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, 'Missing start marker: ' + startMarker);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, 'Missing end marker: ' + endMarker);
  return src.slice(s, e);
}

function makeKV(seed = {}, failPut = null) {
  const rows = new Map();
  const puts = [];
  for (const [k, v] of Object.entries(seed)) {
    rows.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return {
    rows,
    puts,
    resetPuts() { puts.length = 0; },
    async get(key, type) {
      const val = rows.get(String(key));
      if (val == null) return null;
      return type === 'json' ? JSON.parse(String(val)) : String(val);
    },
    async put(key, value, opts) {
      const k = String(key);
      if (failPut && failPut(k, value)) {
        throw new Error('KV put() limit exceeded for the day.');
      }
      puts.push({ key: k, value: String(value), opts });
      rows.set(k, String(value));
    },
    async delete(key) { rows.delete(String(key)); },
    async list({ prefix = '', limit = 1000 } = {}) {
      const keys = [...rows.keys()].filter(k => k.startsWith(prefix)).slice(0, limit).map(name => ({ name }));
      return { keys, list_complete: true };
    }
  };
}

test('RESUME-KV-01: dispatch omitting operation/branch still yields needs_resume=true, resume_phase=save_file, activates branch key once, and keeps polling strictly read-only', async () => {
  const { default: worker } = await import('../worker.js');
  const user = '19279885917';
  const token = 'tok-resume-01';
  const repo = 'tianxin1300/openmanus-gateway';
  const taskId = 'task-dbcb7430-79d2-436e-a73b-74608010400e';
  const reqId = 'mcp-a3f4549cdab50c0c7def89c467ee7917df655844d9097467';
  const branch = 'code/openmanus-gateway-1797857641442-aa192e6476db6df6';
  const baseSha = 'e46ac60a46e8c164adff93b7604433943c79d018';
  const opKey = 'code:mcp-operation:' + reqId;
  const origCreatedAt = '2026-12-21T12:54:02.000Z';
  const targetInputs = {
    operation: 'create_branch',
    repo,
    branch,
    base_ref: 'main',
    allowed_paths_json: JSON.stringify(['docs/acceptance/task-sha-live-trial.md']),
    expected_head_sha: baseSha,
    task_id: taskId,
    request_id: reqId
  };
  const taskKey = `code:task:${user}:${repo}:${taskId}`;
  const branchKey = `code:workbench-branch:${user}:${repo}:${taskId}`;
  const userHash = require('node:crypto').createHash('sha256').update(user).digest('hex');
  const kv = makeKV({
    ['token:' + token]: user,
    ['github:app:installation:v1:' + userHash]: {
      version: 1,
      user,
      installation_id: '193439823',
      account_login: 'tianxin1300',
      account_type: 'User',
      repository_selection: 'selected',
      selected_repository_ids: ['1'],
      repositories: [{ id: '1', owner: 'tianxin1300', full_name: repo, name: 'openmanus-gateway', private: true }],
      updated_at: '2026-12-21T12:00:00.000Z'
    },
    [opKey]: {
      owner_user: user,
      repo,
      task_id: taskId,
      request_id: reqId,
      target_workflow: 'workbench-github-write.yml',
      target_ref: 'main',
      operation: 'create_branch',
      target_inputs: targetInputs,
      status: 'running',
      created_at: origCreatedAt
    },
    [taskKey]: {
      task_id: taskId,
      owner_user: user,
      repo,
      status: 'running',
      stage: 'branch_created',
      branch,
      base_sha: baseSha,
      task_manifest: { version: 1, objective: 'Live trial', base_ref: 'main', allowed_paths: ['docs/acceptance/task-sha-live-trial.md'], expected_outputs: ['pr'], exit_checks: ['verify'], created_at: origCreatedAt },
      checkpoint: { version: 1, base_ref: 'main', base_sha: baseSha, branch, files: { 'docs/acceptance/task-sha-live-trial.md': { base_blob_sha: null } } },
      resume_state: { phase: 'create_branch', request_id: reqId, branch, base_ref: 'main', base_sha: baseSha },
      mcp_request: {
        request_id: reqId,
        task_id: taskId,
        repo,
        attempt: 1,
        tool: 'dispatch_workflow',
        target_workflow: 'workbench-github-write.yml',
        target_ref: 'main',
        target_inputs: targetInputs,
        status: 'running'
      },
      events: []
    }
  });

  // Mock GitHub App token + branch ref GET + MCP dispatch_workflow status response WITHOUT operation or branch
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/access_tokens')) {
      return new Response(JSON.stringify({ token: 'ghs_mock', expires_at: '2099-01-01T00:00:00Z', permissions: { contents: 'read', pull_requests: 'write', actions: 'write', metadata: 'read' } }), { status: 201 });
    }
    if (u.endsWith('/app/installations/193439823')) {
      return new Response(JSON.stringify({ id: 193439823, account: { login: 'tianxin1300', type: 'User' }, repository_selection: 'selected', permissions: { contents: 'read', pull_requests: 'write', actions: 'write', metadata: 'read' } }), { status: 200 });
    }
    if (u.includes('/installation/repositories')) {
      return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 1, name: 'openmanus-gateway', full_name: repo, owner: { login: 'tianxin1300' }, private: true, default_branch: 'main' }] }), { status: 200 });
    }
    if (u.endsWith('/repos/' + repo)) {
      return new Response(JSON.stringify({ id: 1, name: 'openmanus-gateway', full_name: repo, owner: { login: 'tianxin1300' }, private: true, default_branch: 'main' }), { status: 200 });
    }
    if (u.includes('/git/ref/heads/') || u.includes('/git/refs/heads/')) {
      return new Response(JSON.stringify({ object: { sha: baseSha } }), { status: 200 });
    }
    if (u.includes('mcp.test')) { console.log('MCP_CALL', u);
      return new Response(JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          content: [{
            type: 'text',
            text: JSON.stringify({
              status: 'completed',
              conclusion: 'success',
              commit_sha: baseSha,
              relay_run_id: 50805062755,
              run_id: 50805088488
            })
          }]
        }
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: false, url: u }), { status: 404 });
  };

  try {
    // Generate minimal valid test RSA key? Instead test via exact route checks if key unavailable:
    const { generateKeyPairSync } = require('node:crypto');
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const env = {
      KV: kv,
      CODE_OWNER: user,
      CODE_REPOS: repo,
      GITHUB_APP_ID: '12345',
      GITHUB_APP_CLIENT_ID: 'Iv1.testclient',
      GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
      GITHUB_APP_PRIVATE_KEY: pem,
      GITHUB_APP_SLUG: 'openmanus-test',
      CODE_RUNNER: {
        idFromName: name => name,
        get: () => ({
          async fetch() {
            return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
        })
      },
      MY_GITHUB_MCP: {
        async fetch(req) {
          const payload = await req.json().catch(() => ({}));
          if (payload.method === 'initialize') {
            return new Response(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} } } }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          if (payload.method === 'notifications/initialized') {
            return new Response(null, { status: 202 });
          }
          if (payload.method === 'tools/list') {
            return new Response(JSON.stringify({
              jsonrpc: '2.0',
              id: payload.id,
              result: {
                tools: [
                  { name: 'get_file', inputSchema: { type: 'object', properties: { repo: { type: 'string' }, path: { type: 'string' }, branch: { type: 'string' } }, required: ['repo', 'path'], additionalProperties: false } },
                  { name: 'update_file', inputSchema: { type: 'object', properties: { repo: { type: 'string' }, path: { type: 'string' }, branch: { type: 'string' }, content: { type: 'string' }, message: { type: 'string' } }, required: ['repo', 'path', 'content'], additionalProperties: false } },
                  { name: 'dispatch_workflow', inputSchema: { type: 'object', properties: { target_workflow: { type: 'string' }, target_ref: { type: 'string' }, target_inputs: { type: 'object' } }, required: ['target_workflow', 'target_ref', 'target_inputs'], additionalProperties: false } }
                ]
              }
            }), { status: 200, headers: { 'content-type': 'application/json' } });
          }
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id || 1,
            result: {
              content: [{
                type: 'text',
                text: JSON.stringify({
                  status: 'completed',
                  conclusion: 'success',
                  commit_sha: baseSha,
                  relay_run_id: 50805062755,
                  run_id: 50805088488
                })
              }]
            }
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
      },
      MCP_DISPATCH_TOKEN: 'mcp-secret'
    };

    const req = () => new Request(`https://worker.test/api/code/mcp/status?task_id=${taskId}&repo=${encodeURIComponent(repo)}`, {
      headers: { Authorization: 'Bearer ' + token }
    });

    const r1 = await worker.fetch(req(), env, { waitUntil() {} });
    const j1 = await r1.json();
    assert.equal(r1.status, 200, JSON.stringify(j1));
    assert.equal(j1.status, 'completed', JSON.stringify(j1));
    assert.equal(j1.operation, 'create_branch');
    assert.equal(j1.needs_resume, true);
    assert.equal(j1.resume_phase, 'save_file');
    assert.match(j1.message, /正在自动续跑/);

    // Verify code:mcp-operation: was NOT overwritten on poll
    const opAfter1 = await kv.get(opKey, 'json');
    assert.equal(opAfter1.created_at, origCreatedAt, 'polling must not overwrite created_at');
    assert.equal(opAfter1.status, 'running', 'polling must not overwrite status');
    assert.equal(kv.puts.some(p => p.key === opKey), false, 'reconcile poll must not put code:mcp-operation:');

    // Verify codeWorkbenchBranchKey WAS activated despite omitted runInfo.operation/branch
    const savedBranch = await kv.get(branchKey, 'json');
    assert.ok(savedBranch, 'codeWorkbenchBranchKey must be activated using mcpOp + checkpoint.branch');
    assert.equal(savedBranch.branch, branch);
    assert.equal(savedBranch.baseCommit, baseSha);

    // Second identical poll MUST perform ZERO KV.put calls!
    kv.resetPuts();
    const r2 = await worker.fetch(req(), env, { waitUntil() {} });
    const j2 = await r2.json();
    assert.equal(r2.status, 200);
    assert.equal(j2.needs_resume, true);
    assert.equal(j2.resume_phase, 'save_file');
    assert.equal(kv.puts.length, 0, 'identical status poll must perform 0 KV.put writes; got: ' + JSON.stringify(kv.puts));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('RESUME-KV-02: static guard ensures needs_resume=false never displays 正在自动续跑', () => {
  const start = workerSrc.indexOf('if (path === "/api/code/mcp/status"');
  const end = workerSrc.indexOf('if (path === "/api/code/mcp/cancel"', start);
  const block = workerSrc.slice(start, end);
  assert.match(block, /isCreateBranchOp\s*\?\s*\(needsResume\s*\?\s*"临时分支已创建并核验；正在自动续跑写入阶段。"\s*:\s*"临时分支已创建并核验。"\)/);
  assert.match(block, /needsResume\s*\?\s*"patch_file 已完成并取得 commit SHA；正在自动续跑后续阶段。"\s*:\s*"patch_file 已完成并取得 commit SHA。"/);
});

test('UI-BRANCH-01: renderMcpTaskStatus never touches #runner-terminal-branch and renderPersistedTaskDetail preserves real branch on empty response', () => {
  const renderMcpSlice = extractSlice(studioSrc, 'function renderMcpTaskStatus(data) {', '\n  function renderPersistedTaskDetail');
  assert.doesNotMatch(renderMcpSlice, /runner-terminal-branch/, 'renderMcpTaskStatus must not write #runner-terminal-branch');

  const branchNode = {
    textContent: '—',
    dataset: {},
    meta: { hidden: true },
    closest() { return this.meta; }
  };
  const headerIds = { 'runner-terminal-branch': branchNode };
  const detailSlice = extractSlice(studioSrc, 'var branchNode = document.getElementById("runner-terminal-branch");', '\n    var signature =');
  const runDetail = vm.runInNewContext(
    `(function(task, document) {\n${detailSlice}\n})`,
    { String }
  );
  const doc = { getElementById: id => headerIds[id] || null };

  // 1. Real branch populates cleanly
  runDetail({ task_id: 'task-1', branch: 'code/real-branch-123' }, doc);
  assert.equal(branchNode.textContent, 'code/real-branch-123');
  assert.equal(branchNode.meta.hidden, false);

  // 2. Empty response for SAME task must NOT overwrite existing real branch
  runDetail({ task_id: 'task-1', branch: '' }, doc);
  assert.equal(branchNode.textContent, 'code/real-branch-123');
  assert.equal(branchNode.meta.hidden, false);

  // 3. Switching to a DIFFERENT task with empty branch resets cleanly
  runDetail({ task_id: 'task-2', branch: '' }, doc);
  assert.equal(branchNode.textContent, '');
  assert.equal(branchNode.meta.hidden, true);
});

test('AUDIT-RAW-ERR-01: KV quota error (with 08:00 reset hint) propagates cleanly to SSE task_failed and UI humanizeTaskError', async () => {
  // 1. Check Worker SSE stream propagates quota + 08:00 reset hint into task_failed
  const { default: worker } = await import('../worker.js');
  const kv = makeKV({}, (k) => String(k).startsWith('execution:channel:'));
  const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-request-id': 'req-quota-test' },
    body: JSON.stringify({ stream: true, messages: [{ role: 'user', content: 'hi' }] })
  }), { KV: kv }, { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.match(body, /task_failed/);
  assert.match(body, /今日 KV 写入额度已用完/);
  assert.match(body, /08:00/);
  assert.match(body, /KV put\(\) limit exceeded for the day\./);
  assert.equal(kv.puts.length, 0, 'failed batched preflight must not leak partial writes');

  // 2. Check frontend humanizeTaskError preserves real quota detail instead of 请稍后再试
  const uiStart = indexSrc.indexOf('const TASK_ERROR_MESSAGES = {');
  const uiEnd = indexSrc.indexOf('return cleaned || "执行未能完成";\n}', uiStart);
  assert.ok(uiStart >= 0 && uiEnd > uiStart);
  const uiSlice = indexSrc.slice(uiStart, uiEnd + 'return cleaned || "执行未能完成";\n}'.length);
  const ctx = { String, RegExp, JSON };
  vm.runInNewContext(uiSlice + '\nglobalThis.humanize = humanizeTaskError;', ctx);
  const msg = ctx.humanize('execution_audit_unavailable:今日 KV 写入额度已用完（免费版每天 1000 次，北京时间 08:00 重置），这条数据没保存：KV put() limit exceeded for the day.');
  assert.match(msg, /今日 KV 写入额度已用完/);
  assert.match(msg, /08:00/);
  assert.match(msg, /KV put\(\) limit exceeded for the day\./);
  assert.doesNotMatch(msg, /请稍后再试/);
});
