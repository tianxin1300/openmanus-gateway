'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function loadRollback(stubs) {
  const startText = 'async function codeRollbackUnlocked(';
  const endText = '\nasync function codeRollback(';
  const start = worker.indexOf(startText);
  const end = worker.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, 'rollback implementation must exist');
  const sandbox = {
    ...stubs,
    Date, String, Number, Object, Array, Set, Map, Promise, JSON, Math,
    encodeURIComponent
  };
  vm.runInNewContext(
    worker.slice(start, end) + '\nglobalThis.invoke = codeRollbackUnlocked;',
    sandbox
  );
  return sandbox.invoke;
}

const repo = 'tianxin1300/openmanus-gateway';
const currentSha = '1'.repeat(40);
const previousSha = '2'.repeat(40);
const taskSha = '3'.repeat(40);

function rollbackHarness({ currentFileSha, currentFileMode = '100644', taskRecord = null }) {
  const calls = [];
  const savedHistory = [];
  const entries = {
    currentTree: [
      { path: 'src/app.js', type: 'blob', mode: currentFileMode, sha: currentFileSha },
      { path: 'README.md', type: 'blob', mode: '100644', sha: 'readme-unchanged' }
    ],
    targetTree: [
      { path: 'src/app.js', type: 'blob', mode: '100644', sha: 'before-task' },
      { path: 'README.md', type: 'blob', mode: '100644', sha: 'readme-before' }
    ],
    taskTree: [
      { path: 'src/app.js', type: 'blob', mode: '100644', sha: 'after-task' },
      { path: 'README.md', type: 'blob', mode: '100644', sha: 'readme-unchanged' }
    ]
  };
  const item = {
    id: 'push-task-1',
    task_id: 'task-12345678',
    repo,
    project: '聚合体',
    baseBranch: 'main',
    previous_sha: previousSha,
    commit_sha: taskSha,
    summary: 'update app',
    files: ['src/app.js']
  };
  const codeGhApi = async (_env, url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body || '' });
    if (url.endsWith('/git/ref/heads/main')) return { ok: true, data: { object: { sha: currentSha } } };
    if (url.endsWith('/git/commits/' + currentSha)) return { ok: true, data: { tree: { sha: 'currentTree' } } };
    if (url.endsWith('/git/commits/' + previousSha)) return { ok: true, data: { tree: { sha: 'targetTree' } } };
    if (url.endsWith('/git/commits/' + taskSha)) return { ok: true, data: { tree: { sha: 'taskTree' } } };
    if (url.endsWith('/git/trees/currentTree?recursive=1')) return { ok: true, data: { tree: entries.currentTree, truncated: false } };
    if (url.endsWith('/git/trees/targetTree?recursive=1')) return { ok: true, data: { tree: entries.targetTree, truncated: false } };
    if (url.endsWith('/git/trees/taskTree?recursive=1')) return { ok: true, data: { tree: entries.taskTree, truncated: false } };
    if (url.endsWith('/git/trees') && options.method === 'POST') return { ok: true, data: { sha: 'restoredTree' } };
    if (url.endsWith('/git/commits') && options.method === 'POST') return { ok: true, data: { sha: 'rollbackCommit' } };
    if (url.endsWith('/git/ref/heads/main') && options.method === 'PATCH') return { ok: true };
    throw new Error('Unexpected GitHub API call: ' + options.method + ' ' + url);
  };
  const invoke = loadRollback({
    codeHistoryLoad: async () => [item],
    codeTaskId: value => /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/.test(String(value || '')) ? String(value) : '',
    codeTaskLoad: async () => taskRecord,
    codeRepoOk: () => true,
    codeVerifyRef: value => value,
    codePushGuard: () => '',
    codeGitRefUrl: (_repo, ref) => 'https://api.github.com/repos/' + repo + '/git/ref/' + ref,
    codeGitRefWriteUrl: (_repo, ref) => 'https://api.github.com/repos/' + repo + '/git/ref/' + ref,
    codeGhApi,
    codePathOk: value => typeof value === 'string' && !value.split('/').includes('..'),
    codePathProtected: value => /(^|\/)\.git(?:\/|$)|(^|\/)\.env(?:$|[.\/])|(^|\/)(?:secrets?|credentials?|private|certs?|certificates?|keys?|tokens?|backups?)(?:\/|$)|\.(?:pem|p12|pfx|key|keystore|jks)$/i.test(String(value || '')),
    codeHistorySave: async (_env, _user, _repo, rows) => { savedHistory.push(...rows); }
  });
  return { invoke, calls, savedHistory, item };
}

test('P2-UNDO-001: refuse rollback when a task file has later user edits', async () => {
  const h = rollbackHarness({ currentFileSha: 'later-user-edit' });
  const result = await h.invoke({}, 'user-1', { repo, id: 'push-task-1' });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.match(result.msg, /之后又发生变化/);
  assert.equal(h.calls.some(call => call.method === 'POST' && /\/git\/(trees|commits)$/.test(call.url)), false);
  assert.equal(h.calls.some(call => call.method === 'PATCH'), false);
  assert.equal(h.savedHistory.length, 0);
});

test('P2-UNDO-002: rollback only task-owned paths on current HEAD and preserve unrelated files', async () => {
  const h = rollbackHarness({ currentFileSha: 'after-task' });
  const result = await h.invoke({}, 'user-1', { repo, id: 'push-task-1' });
  assert.equal(result.ok, true);
  const treeCall = h.calls.find(call => call.method === 'POST' && call.url.endsWith('/git/trees'));
  assert.ok(treeCall, 'rollback tree must be created');
  const treeBody = JSON.parse(treeCall.body);
  assert.equal(treeBody.base_tree, 'currentTree');
  assert.deepEqual(treeBody.tree.map(entry => entry.path), ['src/app.js']);
  assert.equal(treeBody.tree[0].sha, 'before-task');
  const commitCall = h.calls.find(call => call.method === 'POST' && call.url.endsWith('/git/commits'));
  assert.ok(commitCall, 'rollback commit must be created');
  assert.deepEqual(JSON.parse(commitCall.body).parents, [currentSha]);
  const updateCall = h.calls.find(call => call.method === 'PATCH');
  assert.ok(updateCall, 'base ref must be updated with a fast-forward-only patch');
  assert.equal(JSON.parse(updateCall.body).force, false);
  assert.ok(h.savedHistory.some(row => row.rollback === true));
});


test('P2-UNDO-003: rollback uses the immutable task checkpoint file list instead of a mutable history list', async () => {
  const checkpoint = {
    task_id: 'task-12345678', repo, base_branch: 'main', base_sha: previousSha,
    files: [{ path: 'src/app.js', base_blob_sha: 'before-task', task_blob_sha: 'after-task' }]
  };
  const h = rollbackHarness({ currentFileSha: 'after-task', taskRecord: { checkpoint } });
  h.item.files = ['README.md'];
  const result = await h.invoke({}, 'user-1', { repo, id: 'push-task-1' });
  assert.equal(result.ok, true);
  const treeCall = h.calls.find(call => call.method === 'POST' && call.url.endsWith('/git/trees'));
  assert.ok(treeCall);
  const treeBody = JSON.parse(treeCall.body);
  assert.deepEqual(treeBody.tree.map(entry => entry.path), ['src/app.js']);
  assert.equal(treeBody.tree[0].sha, 'before-task');
});

test('P2-UNDO-004: rollback rejects a checkpoint whose base SHA disagrees with the history row', async () => {
  const checkpoint = {
    task_id: 'task-12345678', repo, base_branch: 'main', base_sha: '9'.repeat(40),
    files: [{ path: 'src/app.js', base_blob_sha: 'before-task', task_blob_sha: 'after-task' }]
  };
  const h = rollbackHarness({ currentFileSha: 'after-task', taskRecord: { checkpoint } });
  const result = await h.invoke({}, 'user-1', { repo, id: 'push-task-1' });
  assert.equal(result.ok, false);
  assert.equal(result.conflict, true);
  assert.match(result.msg, /检查点与历史回滚记录不一致/);
  assert.equal(h.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);
});
