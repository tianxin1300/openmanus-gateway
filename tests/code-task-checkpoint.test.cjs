'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function loadCheckpointAndRecord(kv) {
  const helperStart = worker.indexOf('function codeTaskCheckpoint(');
  const helperEnd = worker.indexOf('\nasync function codeTaskRecord(', helperStart);
  const recordStart = helperEnd + 1;
  const recordEnd = worker.indexOf('\nasync function codeTaskLoad(', recordStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart && recordEnd > recordStart);
  const sandbox = {
    Date, String, Number, Object, Array, Set, Map, Promise, JSON, Math,
    codeTaskId: value => /^[A-Za-z0-9._:-]{1,120}$/.test(String(value || '')) ? String(value) : '',
    codeTaskKey: (user, repo, taskId) => 'task:' + user + ':' + repo + ':' + taskId,
    codeRepoOk: () => true,
    codeVerifyRef: value => /^[A-Za-z0-9._/-]{1,120}$/.test(String(value || '')) ? String(value) : '',
    codePathOk: value => typeof value === 'string' && value.length > 0 && !value.startsWith('/') && !value.split('/').includes('..'),
    codePathProtected: value => /(^|\/)\.git(?:\/|$)|(^|\/)\.env(?:$|[.\/])|(^|\/)(?:secrets?|credentials?|private|certs?|certificates?|keys?|tokens?|backups?)(?:\/|$)|\.(?:pem|p12|pfx|key|keystore|jks)$/i.test(String(value || '')),
    env: { KV: kv }
  };
  vm.runInNewContext(
    worker.slice(helperStart, helperEnd) + '\n' +
    worker.slice(recordStart, recordEnd) +
    '\nglobalThis.makeCheckpoint = codeTaskCheckpoint; globalThis.recordTask = codeTaskRecord; globalThis.rollbackTerminalState = codeRollbackTerminalState;',
    sandbox
  );
  return sandbox;
}

const sha = n => String(n).repeat(40);

test('P2-UNDO-003: task checkpoint binds immutable base and original file blobs', () => {
  const h = loadCheckpointAndRecord({ get: async () => null, put: async () => {} });
  const checkpoint = h.makeCheckpoint({
    task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'work/task-1',
    base_branch: 'main', base_sha: sha(1),
    files: [{ path: 'src/a.js', blob_sha: sha(2) }, { path: 'README.md', blob_sha: sha(3) }]
  });
  assert.equal(checkpoint.schema_version, 1);
  assert.equal(checkpoint.base_sha, sha(1));
  assert.deepEqual(JSON.parse(JSON.stringify(checkpoint.files)), [
    { path: 'README.md', blob_sha: sha(3) },
    { path: 'src/a.js', blob_sha: sha(2) }
  ]);
});

test('P2-UNDO-004: reject incomplete, duplicate, or protected checkpoint paths', () => {
  const h = loadCheckpointAndRecord({ get: async () => null, put: async () => {} });
  const base = { task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'work/task-1', base_branch: 'main', base_sha: sha(1) };
  assert.equal(h.makeCheckpoint({ ...base, files: [{ path: 'src/a.js', blob_sha: 'bad-sha' }] }), null);
  assert.equal(h.makeCheckpoint({ ...base, files: [{ path: '.env', blob_sha: sha(2) }] }), null);
  assert.equal(h.makeCheckpoint({ ...base, files: [{ path: 'src/a.js', blob_sha: sha(2) }, { path: 'src/a.js', blob_sha: sha(3) }] }), null);
  assert.equal(h.makeCheckpoint({ ...base, files: [] }), null);
});

test('P2-UNDO-005: later task updates cannot replace the first persisted checkpoint', async () => {
  const store = new Map();
  const kv = {
    get: async key => store.has(key) ? JSON.parse(store.get(key)) : null,
    put: async (key, value) => store.set(key, value)
  };
  const h = loadCheckpointAndRecord(kv);
  const first = h.makeCheckpoint({
    task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'work/task-1',
    base_branch: 'main', base_sha: sha(1), files: [{ path: 'src/a.js', blob_sha: sha(2) }]
  });
  const replacement = h.makeCheckpoint({
    task_id: 'task-1', repo: 'tianxin1300/openmanus-gateway', branch: 'work/task-1',
    base_branch: 'main', base_sha: sha(4), files: [{ path: 'src/a.js', blob_sha: sha(5) }]
  });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'task-1', { status: 'running', checkpoint: first });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'task-1', { status: 'failure', checkpoint: replacement, event: { type: 'failed' } });
  const saved = JSON.parse(store.get('task:user-1:tianxin1300/openmanus-gateway:task-1'));
  assert.equal(saved.status, 'failure');
  assert.equal(saved.checkpoint.base_sha, sha(1));
  assert.equal(saved.checkpoint.files[0].blob_sha, sha(2));
  assert.equal(saved.events.length, 1);
});

test('P2-UNDO-006: rollback terminal state distinguishes cleanup success from failure', async () => {
  const store = new Map();
  const kv = {
    get: async key => store.has(key) ? JSON.parse(store.get(key)) : null,
    put: async (key, value) => store.set(key, value)
  };
  const h = loadCheckpointAndRecord(kv);
  const success = h.rollbackTerminalState({ cleared: true });
  const failure = h.rollbackTerminalState({ cleared: false, msg: 'branch deletion failed' });
  assert.equal(success.status, 'rolled_back');
  assert.equal(success.rollback_failed, false);
  assert.equal(failure.status, 'rollback_failed');
  assert.equal(failure.rolled_back, false);
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'task-success', { status: success.status, stage: success.stage });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'task-failure', { status: failure.status, stage: failure.stage });
  assert.equal(JSON.parse(store.get('task:user-1:tianxin1300/openmanus-gateway:task-success')).status, 'rolled_back');
  assert.equal(JSON.parse(store.get('task:user-1:tianxin1300/openmanus-gateway:task-failure')).status, 'rollback_failed');
});

test('P2-UNDO-007: Workbench file baselines append once and keep the first blob SHA per path', async () => {
  const store = new Map();
  const kv = {
    get: async key => store.has(key) ? JSON.parse(store.get(key)) : null,
    put: async (key, value) => store.set(key, value)
  };
  const h = loadCheckpointAndRecord(kv);
  const checkpoint = h.makeCheckpoint({
    task_id: 'manual-task', repo: 'tianxin1300/openmanus-gateway', branch: 'code/manual-task',
    base_branch: 'main', base_sha: sha(1), files: [], allow_empty_files: true
  });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'manual-task', { status: 'running', checkpoint });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'manual-task', { checkpoint_file: { path: 'src/app.js', blob_sha: sha(2) } });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'manual-task', { checkpoint_file: { path: 'src/app.js', blob_sha: sha(3) } });
  await h.recordTask(h.env, 'user-1', 'tianxin1300/openmanus-gateway', 'manual-task', { checkpoint_file: { path: 'README.md', blob_sha: sha(4) } });
  const saved = JSON.parse(store.get('task:user-1:tianxin1300/openmanus-gateway:manual-task'));
  assert.equal(saved.checkpoint.base_sha, sha(1));
  assert.deepEqual(JSON.parse(JSON.stringify(saved.checkpoint.files)), [
    { path: 'src/app.js', blob_sha: sha(2) },
    { path: 'README.md', blob_sha: sha(4) }
  ]);
});
