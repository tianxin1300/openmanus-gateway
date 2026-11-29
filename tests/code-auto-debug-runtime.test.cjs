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

function tickHarness({ runs, diagnostics = true, discardResult = { ok: true, cleared: true } } = {}) {
  const pending = failedPending();
  const calls = [];
  const env = { KV: { put: async (...args) => calls.push(['kv.put', ...args]) } };
  const codeGhApi = async (_env, url, options = {}) => {
    calls.push(['github', url, options.method || 'GET']);
    if (url.includes('/actions/workflows/verify-project.yml/runs?')) return {
      ok: true,
      data: { workflow_runs: runs || [{
        id: 101, name: 'verify-project · verify-request-1',
        status: 'completed', conclusion: 'failure', html_url: 'https://github.com/run/101',
        head_sha: 'a'.repeat(40)
      }] }
    };
    if (url.endsWith('/actions/runs/101')) return { ok: true, data: { conclusion: 'failure' } };
    if (url.endsWith('/actions/runs/101/jobs?per_page=30')) return {
      ok: true, data: { jobs: [{ id: 202, conclusion: 'failure', steps: [{ name: 'npm test', conclusion: 'failure' }] }] }
    };
    if (url.includes('/check-runs?check_name=')) return {
      ok: true,
      data: { check_runs: diagnostics ? [{
        external_id: 'verify-request-1', conclusion: 'failure',
        output: { summary: 'not ok 1 - injected assertion\nAssertionError: expected 2, actual 1' }
      }] : [] }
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
    '\n\nfunction codePendingView(',
    {
      codeGhApi, codePendingUpdate, codeAutoDebugRepair, codePendingDiscard,
      codeVerifyErrorLines, CODE_VERIFY_WORKFLOW: 'verify-project.yml',
      codeTempPreview: () => 'https://code-task.zhineng-et5.pages.dev',
      rand: () => 'abc123'
    }
  );
  return { invoke, pending, calls, env };
}

test('P2-AUTO-RUNTIME-001: a real failed verification enters repair once and advances to a new verification request', async () => {
  const h = tickHarness();
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.equal(result.ok, true);
  assert.equal(result.repaired, true);
  assert.equal(result.pending.auto_debug.attempts, 1);
  assert.equal(result.pending.auto_debug.request_id, 'repair-request-2');
  assert.ok(h.calls.some(call => call[0] === 'repair'));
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
    '\n\nfunction codePendingView(',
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
});

test('P2-AUTO-RUNTIME-004: missing request-matched diagnostics never invokes the model blindly', async () => {
  const h = tickHarness({ diagnostics: false });
  let repairs = 0;
  const invoke = loadFunction(
    'async function codeAutoDebugTick(',
    '\n\nfunction codePendingView(',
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


test('P2-AUTO-RUNTIME-007: failed task-branch cleanup must never be reported as a successful rollback', async () => {
  const pending = failedPending({
    auto_debug: { status: 'verifying', attempts: 2, max_attempts: 2, request_id: 'verify-request-1', head_sha: 'a'.repeat(40) }
  });
  const h = tickHarness({ discardResult: { ok: false, error: 'branch deletion failed' } });
  Object.assign(h.pending, pending);
  const result = await h.invoke(h.env, 'user-1', h.pending.repo, h.pending);
  assert.notEqual(result.rolled_back, true, 'cleanup failure must not be reported as rolled back');
  assert.notEqual(result.result && result.result.rolled_back, true, 'persisted result must not claim rollback succeeded');
  assert.ok(h.calls.some(call => call[0] === 'discard'), 'cleanup must be attempted');
  assert.ok(h.calls.some(call => call[0] === 'kv.put'), 'cleanup failure must remain visible in persisted task state');
});


test('P2-AUTO-RUNTIME-008: branch deletion failure releases the discard lock but preserves the pending record', async () => {
  const pending = failedPending({ status: 'rolling_back' });
  const actions = [];
  const invoke = loadFunction(
    'async function codePendingDiscard(',
    '// v108：cron 扫 KV 里遗留的待处理记录',
    {
      codePendingRepo: () => pending.repo,
      codeClaimState: async () => ({ ok: true, pending, version: 4 }),
      codeClaimCall: async (_env, _user, _repo, action) => {
        actions.push(action);
        return { ok: true };
      },
      codeDeleteBranch: async () => ({ ok: false, status: 403, msg: 'branch deletion denied' })
    }
  );
  const env = { KV: { delete: async () => actions.push('kv.delete') } };
  const result = await invoke(env, 'user-1', pending.repo, pending, true);
  assert.equal(result.ok, false);
  assert.equal(result.cleared, false);
  assert.equal(result.branch_deleted, false);
  assert.deepEqual(actions, ['discard', 'discard-release']);
  assert.equal(actions.includes('clear'), false);
  assert.equal(actions.includes('kv.delete'), false);
});
