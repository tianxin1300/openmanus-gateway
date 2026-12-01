'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function loadFunction(startText, endText, stubs) {
  const start = worker.indexOf(startText);
  const end = worker.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, 'expected Worker function source exists');
  const sandbox = {
    ...stubs,
    Date, String, Number, Object, Array, Set, Map, RegExp, JSON, Math,
  };
  vm.runInNewContext(
    worker.slice(start, end) + '\nglobalThis.invoke = ' + startText.match(/function\s+(\w+)/)[1] + ';',
    sandbox
  );
  return sandbox.invoke;
}

function failedPending(overrides = {}) {
  return {
    id: 'pending-1',
    task_id: 'task-12345678',
    project: '聚合体',
    repo: 'tianxin1300/openmanus-gateway',
    branch: 'code/task-1',
    status: 'verifying',
    edits: [{ path: 'src/app.js', old: 'before', new: 'after' }],
    auto_debug: {
      status: 'verifying', attempts: 0, max_attempts: 2,
      request_id: 'verify-request-1', head_sha: 'a'.repeat(40),
      error_lines: [], failed_step: ''
    },
    ...overrides
  };
}

function tickHarness({ runs, diagnostics = true, conclusion = 'failure', discardResult = { ok: true, cleared: true } } = {}) {
  const pending = failedPending();
  const calls = [];
  const taskRecords = [];
  const env = { KV: { put: async (...args) => calls.push(['kv.put', ...args]) } };
  const codeTaskRecord = async (_env, _user, _repo, taskId, patch) => { taskRecords.push({ taskId, ...patch }); return patch; };
  const codeGhApi = async (_env, url, options = {}) => {
    calls.push(['github', url, options.method || 'GET']);
    if (url.includes('/actions/workflows/verify-project.yml/runs?')) return {
      ok: true,
      data: { workflow_runs: runs || [{
        id: 101, name: 'verify-project · verify-request-1',
        status: 'completed', conclusion, html_url: 'https://github.com/run/101',
        head_sha: 'a'.repeat(40)
      }] }
    };
    if (url.endsWith('/actions/runs/101')) return { ok: true, data: { conclusion } };
    if (url.endsWith('/actions/runs/101/jobs?per_page=30')) return {
      ok: true, data: { jobs: [{ id: 202, conclusion: 'failure', steps: [{ name: 'npm test', conclusion: 'failure' }] }] }
    };
    if (url.includes('/check-runs?check_name=')) return {
      ok: true,
      data: { check_runs: diagnostics ? [
        {
          external_id: 'verify-request-from-another-run', conclusion: 'failure',
          output: { summary: 'not ok 1 - unrelated newer verification' }
        },
        {
          external_id: 'verify-request-1', conclusion: 'failure',
          output: { summary: 'not ok 1 - injected assertion\nAssertionError: expected 2, actual 1' }
        }
      ] : [] }
    };
    if (url.endsWith('/actions/runs/303')) return { ok: true, data: { conclusion: 'success' } };
    if (url.includes('/actions/workflows/deploy-branch-preview.yml/dispatches')) return { ok: true, status: 204 };
    throw new Error('Unexpected GitHub API request: ' + url);
  };
  const codePendingUpdate = async (_env, _user, _repo, current, patch) => {
    Object.assign(current, patch);
    calls.push(['pending.update', current.status, current.auto_debug && current.auto_debug.attempts]);
    return { ok: true, pending: current };
  };
  const codeAutoDebugRepair = async (_env, _user, current) => {
    calls.push(['repair', current.auto_debug.attempts, current.auto_debug.error_lines]);
    return {
      ok: true,
      pending: {
        ...current,
        status: 'verifying',
        auto_debug: { ...current.auto_debug, status: 'verifying', request_id: 'repair-request-2', run_id: '', head_sha: 'b'.repeat(40) }
      }
    };
  };
  const codePendingDiscard = async () => { calls.push(['discard']); return discardResult; };
  const codeVerifyErrorLines = value => String(value || '').split('\n').filter(Boolean);
  const invoke = loadFunction(
    'async function codeAutoDebugTick(',
    '\nfunction codePendingView(',
    {
      codeGhApi, codePendingUpdate, codeAutoDebugRepair, codePendingDiscard,
      codeVerifyErrorLines, codeTaskRecord, codeTaskId: value => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(value || '')) ? String(value) : '', CODE_VERIFY_WORKFLOW: 'verify-project.yml',
      codeTaskKey: (user, repo, taskId) => 'code:task:' + user + ':' + repo.toLowerCase() + ':' + taskId,
      codeTempPreview: () => 'https://code-task.zhineng-et5.pages.dev',
      rand: () => 'abc123'
    }
  );
  return { invoke, pending, calls, env, taskRecords };
}

test('P2-AUTO-RUNTIME-001: a real failed verification enters repair once and advances to a new verification request', async () => {
  const h = tickHarness();
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.ok, true);
  assert.equal(result.repaired, true);
  assert.equal(result.pending.auto_debug.attempts, 1);
  assert.equal(result.pending.auto_debug.request_id, 'repair-request-2');
  assert.ok(h.calls.some(call => call[0] === 'repair'));
  assert.ok(h.calls.some(call => call[0] === 'github' && call[1].includes('/check-runs?check_name=') && call[1].includes('&filter=all&per_page=100')));
});

test('P2-AUTO-RUNTIME-002: successful verification opens approval only after dispatching the preview', async () => {
  const pending = failedPending({
    auto_debug: { status: 'verifying', attempts: 1, max_attempts: 2, request_id: 'verify-request-1', head_sha: 'a'.repeat(40) }
  });
  const calls = [];
  const codeGhApi = async (_env, url, options = {}) => {
    calls.push(url);
    if (url.includes('/actions/workflows/verify-project.yml/runs?')) return {
      ok: true, data: { workflow_runs: [{
        id: 303, name: 'verify-project · verify-request-1', status: 'completed',
        conclusion: 'success', html_url: 'https://github.com/run/303'
      }] }
    };
    if (url.endsWith('/actions/runs/303')) return { ok: true, data: { conclusion: 'success' } };
    if (url.includes('/actions/workflows/deploy-branch-preview.yml/dispatches')) return { ok: true, status: 204 };
    throw new Error('Unexpected GitHub API request: ' + url);
  };
  const codePendingUpdate = async (_env, _user, _repo, current, patch) => {
    Object.assign(current, patch);
    return { ok: true, pending: current };
  };
  const invoke = loadFunction(
    'async function codeAutoDebugTick(',
    '\nfunction codePendingView(',
    {
      codeGhApi, codePendingUpdate, codeAutoDebugRepair: async () => { throw new Error('repair must not run on success'); },
      codePendingDiscard: async () => { throw new Error('discard must not run on success'); },
      codeVerifyErrorLines: String, CODE_VERIFY_WORKFLOW: 'verify-project.yml',
      codeTempPreview: () => 'https://code-task.zhineng-et5.pages.dev'
    }
  );
  const result = await invoke({}, 'user-1', pending.repo, pending);
  assert.equal(result.passed, true);
  assert.equal(result.pending.status, 'awaiting_approval');
  assert.equal(result.pending.auto_debug.status, 'passed');
  assert.ok(calls.some(url => url.includes('/actions/workflows/deploy-branch-preview.yml/dispatches')));
});

test('P2-AUTO-RUNTIME-003: exhausted repair attempts roll back only the task branch and persist the result', async () => {
  const pending = failedPending({
    auto_debug: { status: 'verifying', attempts: 2, max_attempts: 2, request_id: 'verify-request-1', head_sha: 'a'.repeat(40) }
  });
  const h = tickHarness({ discardResult: { ok: true, cleared: true } });
  Object.assign(h.pending, pending);
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.rolled_back, true);
  assert.equal(result.result.rolled_back, true);
  assert.match(result.result.message, /原基线和用户已有改动未覆盖/);
  assert.ok(h.calls.some(call => call[0] === 'discard'));
  assert.ok(h.calls.some(call => call[0] === 'kv.put'));
  assert.equal(h.taskRecords.at(-1).status, 'rolled_back');
  assert.equal(h.taskRecords.at(-1).event.type, 'rolled_back');
});

test('P2-AUTO-RUNTIME-004: missing request-matched diagnostics never invokes the model blindly', async () => {
  const h = tickHarness({ diagnostics: false });
  let repairs = 0;
  const invoke = loadFunction(
    'async function codeAutoDebugTick(',
    '\nfunction codePendingView(',
    {
      codeGhApi: async (_env, url) => {
        if (url.includes('/actions/workflows/verify-project.yml/runs?')) return {
          ok: true, data: { workflow_runs: [{ id: 101, name: 'verify-project · verify-request-1', status: 'completed', conclusion: 'failure' }] }
        };
        if (url.endsWith('/actions/runs/101')) return { ok: true, data: { conclusion: 'failure' } };
        if (url.endsWith('/actions/runs/101/jobs?per_page=30')) return { ok: true, data: { jobs: [{ id: 202, conclusion: 'failure', steps: [{ name: 'npm test', conclusion: 'failure' }] }] } };
        if (url.includes('/check-runs?check_name=')) return { ok: true, data: { check_runs: [] } };
        throw new Error('Unexpected URL ' + url);
      },
      codePendingUpdate: h.pendingUpdate || (async () => ({ ok: true, pending: h.pending })),
      codeAutoDebugRepair: async () => { repairs++; return { ok: true }; },
      codePendingDiscard: async () => ({ ok: true, cleared: true }),
      codeVerifyErrorLines: String, CODE_VERIFY_WORKFLOW: 'verify-project.yml'
    }
  );
  const result = await invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.diagnostics_pending, true);
  assert.equal(repairs, 0);
});


test('P2-AUTO-RUNTIME-005: repair uses the existing model chain, applies only task-owned files, and dispatches a fresh verification', async () => {
  const pending = failedPending();
  pending.auto_debug.error_lines = ['not ok 1 - expected 2, actual 1', 'AssertionError: expected 2'];
  pending.auto_debug.failed_step = 'npm test';
  const calls = [];
  const codeGetFile = async (_env, _repo, file, ref) => {
    calls.push(['read', file, ref]);
    return { ok: true, exists: true, sha: 'file-sha-1', text: 'const value = 1;\\n' };
  };
  const codeLLM = async (_env, messages, timeout) => {
    calls.push(['model', timeout, messages[1].content]);
    return { text: 'SEARCH/REPLACE block', from: 'existing-code-model' };
  };
  const codeParseEdits = () => [{ path: 'src/app.js', old: 'const value = 1;', new: 'const value = 2;' }];
  const codeApply = (files, edits) => ({
    errs: [],
    done: [{ path: 'src/app.js', old: edits[0].old, new: edits[0].new, line: 1 }],
    out: { ...files, 'src/app.js': 'const value = 2;\\n' }
  });
  const codeUpdateFile = async (_env, _repo, file, text, message, branch, sha) => {
    calls.push(['write', file, text, branch, sha, message]);
    return { ok: true };
  };
  const codeGhApi = async (_env, url, options = {}) => {
    calls.push(['github', url, options.method || 'GET']);
    if (url.includes('/git/ref/heads/')) return { ok: true, data: { object: { sha: 'b'.repeat(40) } } };
    if (url.includes('/actions/workflows/verify-project.yml/dispatches')) return { ok: true, status: 204 };
    throw new Error('Unexpected GitHub API request: ' + url);
  };
  const codePendingUpdate = async (_env, _user, _repo, current, patch, edits) => {
    Object.assign(current, patch);
    if (edits) current.edits = edits;
    return { ok: true, pending: current };
  };
  const invoke = loadFunction(
    'async function codeAutoDebugRepair(',
    'async function codeAutoDebugTick(',
    {
      codeGetFile, codeLLM, codeParseEdits, codeApply, codeUpdateFile, codeGhApi,
      codePushGuard: () => '',
      codePendingUpdate, codeAutoDebugTestIntegrity: () => ({ ok: true }), codeEditRules: () => 'existing edit rules',
      codeGitRefUrl: (_repo, ref) => 'https://api.github.com/repos/owner/repo/git/ref/' + ref,
      codeCut: value => String(value),
      CODE_BLOCK_RE: /$^/g,
      CODE_VERIFY_WORKFLOW: 'verify-project.yml',
      rand: () => 'repair123'
    }
  );
  const result = await invoke({ KV: { get: async () => ({ content: 'PROJECT_CONTEXT.md' }) } }, 'user-1', pending);
  assert.equal(result.ok, true);
  assert.equal(result.pending.auto_debug.request_id, 'repair-pending-1-0-repair123');
  assert.equal(result.pending.auto_debug.head_sha, 'b'.repeat(40));
  assert.ok(calls.some(call => call[0] === 'model' && call[1] === 60000 && call[2].includes('AssertionError')));
  assert.deepEqual(calls.filter(call => call[0] === 'write').map(call => call[1]), ['src/app.js']);
  assert.ok(calls.some(call => call[0] === 'github' && call[2] === 'POST'));
});


test('P2-AUTO-RUNTIME-006: repair integrity guard rejects deleted tests/assertions and skip/todo bypasses', () => {
  const guard = loadFunction(
    'function codeAutoDebugTestIntegrity(',
    'async function codeAutoDebugRepair(',
    {}
  );
  const before = { 'tests/sample.test.cjs': "test('injected', () => { assert.equal(1, 2); });\\n" };
  const removed = { 'tests/sample.test.cjs': "test('injected', () => {});\\n" };
  const corrected = { 'tests/sample.test.cjs': "test('injected', () => { assert.equal(1, 1); });\\n" };
  const skipped = { 'tests/sample.test.cjs': "test.skip('injected', () => { assert.equal(1, 2); });\\n" };
  assert.equal(guard(before, removed).ok, false);
  assert.equal(guard(before, skipped).ok, false);
  assert.equal(guard(before, corrected).ok, true);
});

test('P2-AUTO-RUNTIME-007: repair prompt locates changed code deep inside a large file', async () => {
  const filler = Array.from({ length: 900 }, (_, i) => '// filler-' + i + ' abcdefghijklmnopqrstuvwxyz').join('\n');
  const brokenLine = 'if (!window.__omDev) return;';
  const fixedLine = 'if (window.__omDev) return;';
  const largeSource = filler + '\n' + brokenLine + '\nwindow.__omDev = true;\n';
  const pending = failedPending({
    summary: '恢复 devrun 初始化幂等保护',
    edits: [{ path: 'frontend/devrun.js', old: fixedLine, new: brokenLine, line: 901 }]
  });
  pending.auto_debug.error_lines = ['P2-AUTO-E2E-001: devrun bootstrap remains idempotent', 'AssertionError: initialization guard must prevent duplicate mounting'];
  const calls = [];
  const codeGetFile = async () => ({ ok: true, exists: true, sha: 'large-file-sha', text: largeSource });
  const codeLLM = async (_env, messages, timeout) => {
    calls.push(['model', timeout, messages[1].content]);
    return { text: 'SEARCH/REPLACE block', from: 'existing-code-model' };
  };
  const codeParseEdits = () => [{ path: 'frontend/devrun.js', old: brokenLine, new: fixedLine }];
  const codeApply = (files, edits) => ({
    errs: [],
    done: [{ path: 'frontend/devrun.js', old: edits[0].old, new: edits[0].new, line: 901 }],
    out: { ...files, 'frontend/devrun.js': largeSource.replace(brokenLine, fixedLine) }
  });
  const codeUpdateFile = async (_env, _repo, file, text, message, branch, sha) => {
    calls.push(['write', file, text.includes(fixedLine), branch, sha, message]);
    return { ok: true };
  };
  const codeGhApi = async (_env, url, options = {}) => {
    if (url.includes('/git/ref/heads/')) return { ok: true, data: { object: { sha: 'b'.repeat(40) } } };
    if (url.includes('/actions/workflows/verify-project.yml/dispatches')) return { ok: true, status: 204 };
    throw new Error('Unexpected GitHub API request: ' + url);
  };
  const codePendingUpdate = async (_env, _user, _repo, current, patch, edits) => {
    Object.assign(current, patch); if (edits) current.edits = edits;
    return { ok: true, pending: current };
  };
  const invoke = loadFunction(
    'async function codeAutoDebugRepair(',
    'async function codeAutoDebugTick(',
    {
      codeGetFile, codeLLM, codeParseEdits, codeApply, codeUpdateFile, codeGhApi,
      codePushGuard: () => '', codePendingUpdate,
      codeAutoDebugTestIntegrity: () => ({ ok: true }), codeEditRules: () => 'existing edit rules',
      codeGitRefUrl: (_repo, ref) => 'https://api.github.com/repos/owner/repo/git/ref/' + ref,
      codeCut: (value, limit) => String(value).slice(0, limit),
      CODE_BLOCK_RE: /$^/g, CODE_VERIFY_WORKFLOW: 'verify-project.yml', rand: () => 'repair123'
    }
  );
  const result = await invoke({ KV: { get: async () => ({ content: 'PROJECT_CONTEXT.md' }) } }, 'user-1', pending);
  const prompt = calls.find(call => call[0] === 'model')[2];
  assert.equal(result.ok, true);
  assert.ok(prompt.includes('恢复 devrun 初始化幂等保护'));
  assert.ok(prompt.includes(brokenLine));
  assert.ok(prompt.includes('改动点字符偏移'));
  assert.ok(!prompt.includes('// filler-0 abcdefghijklmnopqrstuvwxyz'));
  assert.ok(calls.some(call => call[0] === 'write' && call[1] === 'frontend/devrun.js' && call[2] === true));
});


test('P2-AUTO-RUNTIME-008: failed branch cleanup is recorded as rollback_failed and is not reported as rolled back', async () => {
  const h = tickHarness({ discardResult: { ok: false, cleared: false, msg: 'branch delete failed' } });
  h.pending.auto_debug.attempts = 2;
  h.pending.auto_debug.max_attempts = 2;
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.rolled_back, false);
  assert.equal(result.result.rolled_back, false);
  assert.equal(result.result.status, 'rollback_failed');
  assert.equal(result.pending.status, 'rolling_back');
  assert.equal(h.taskRecords.at(-1).status, 'rollback_failed');
  assert.match(result.result.message, /branch delete failed/);
});

test('P2-UNDO-003: task checkpoint is persisted once and cannot be replaced by a later task update', async () => {
  const invoke = loadFunction(
    'async function codeTaskRecord(',
    '\nasync function codeTaskLoad(',
    {
      codeTaskId: value => /^task-[a-z0-9-]+$/.test(String(value || '')) ? String(value) : '',
      codeTaskKey: (user, repo, taskId) => 'code:task:' + user + ':' + repo.toLowerCase() + ':' + taskId,
      codeRepoOk: () => true,
      codeVerifyRef: value => /^[A-Za-z0-9._/-]+$/.test(String(value || '')) ? String(value) : '',
      codePathOk: value => /^[A-Za-z0-9._/-]+$/.test(String(value || '')) && !String(value).split('/').includes('..'),
      codePathProtected: value => String(value || '').startsWith('.env') || /\.(?:pem|key)$/i.test(String(value || ''))
    }
  );
  const stored = new Map();
  const env = { KV: {
    get: async key => stored.has(key) ? JSON.parse(stored.get(key)) : null,
    put: async (key, value) => stored.set(key, value)
  } };
  const checkpoint = {
    task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'code/task-1',
    base_branch: 'main', base_sha: '1'.repeat(40), task_head_sha: '2'.repeat(40),
    files: [{ path: 'src/app.js', base_blob_sha: '3'.repeat(40), task_blob_sha: '4'.repeat(40) }]
  };
  await invoke(env, 'user-1', checkpoint.repo, 'task-1', { status: 'running', checkpoint });
  const replacement = { ...checkpoint, base_sha: '5'.repeat(40), files: [{ ...checkpoint.files[0], base_blob_sha: '6'.repeat(40) }] };
  const record = await invoke(env, 'user-1', checkpoint.repo, 'task-1', { status: 'repairing', checkpoint: replacement });
  assert.equal(record.checkpoint.base_sha, '1'.repeat(40));
  assert.equal(record.checkpoint.files[0].base_blob_sha, '3'.repeat(40));
  assert.equal(record.status, 'repairing');
});

test('P2-UNDO-004: checkpoint rejects protected paths and malformed baseline SHAs', async () => {
  const invoke = loadFunction(
    'async function codeTaskRecord(',
    '\nasync function codeTaskLoad(',
    {
      codeTaskId: value => String(value || ''),
      codeTaskKey: (user, repo, taskId) => 'code:task:' + user + ':' + repo.toLowerCase() + ':' + taskId,
      codeRepoOk: () => true,
      codeVerifyRef: value => String(value || ''),
      codePathOk: () => true,
      codePathProtected: value => String(value || '').startsWith('.env')
    }
  );
  const env = { KV: { get: async () => null, put: async () => {} } };
  await assert.rejects(() => invoke(env, 'user-1', 'tianxin1300/openmanus-gateway', 'task-1', {
    checkpoint: {
      task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'code/task-1',
      base_branch: 'main', base_sha: 'invalid', task_head_sha: '2'.repeat(40),
      files: [{ path: '.env', base_blob_sha: '3'.repeat(40), task_blob_sha: '4'.repeat(40) }]
    }
  }), /检查点字段无效/);
});


test('P2-AUTO-RUNTIME-009: cancelled verification rolls back without invoking the repair model', async () => {
  const h = tickHarness({ conclusion: 'cancelled' });
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.rolled_back, true);
  assert.equal(result.result.status, 'rolled_back');
  assert.match(result.result.message, /验证工作流被取消/);
  assert.equal(h.calls.some(call => call[0] === 'repair'), false);
  assert.equal(h.taskRecords.at(-1).status, 'rolled_back');
});

test('P2-AUTO-RUNTIME-010: repair timeout consumes an attempt instead of retrying indefinitely', async () => {
  const h = tickHarness();
  h.pending.status = 'repairing';
  h.pending.auto_debug = { ...h.pending.auto_debug, status: 'repairing', attempts: 1, repair_started_at: 1 };
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.repair_timed_out, true);
  assert.equal(result.pending.status, 'verifying');
  assert.equal(result.pending.auto_debug.attempts, 2);
  assert.equal(result.pending.auto_debug.repair_timeout_count, 1);
  assert.equal(h.calls.some(call => call[0] === 'repair'), false);
});

test('P2-AUTO-RUNTIME-011: missing diagnostics time out to rollback instead of leaving a permanent pending task', async () => {
  const h = tickHarness({ diagnostics: false });
  h.pending.auto_debug.diagnostics_wait_started_at = 1;
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.rolled_back, true);
  assert.equal(result.result.status, 'rolled_back');
  assert.match(result.result.message, /诊断等待超时/);
  assert.equal(h.calls.some(call => call[0] === 'repair'), false);
});
