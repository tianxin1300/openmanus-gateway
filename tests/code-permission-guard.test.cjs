'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const studio = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');

function sourceOf(startText, endText) {
  const start = worker.indexOf(startText);
  const end = worker.indexOf(endText, start + startText.length);
  assert.ok(start >= 0 && end > start, 'source markers exist: ' + startText);
  return worker.slice(start, end);
}

function load(source, name, globals = {}) {
  const sandbox = { ...globals, Date, String, Number, Object, Array, Set, Map, Promise, JSON, Math };
  vm.runInNewContext(source + '\nglobalThis.__tested = ' + name + ';', sandbox);
  return sandbox.__tested;
}

function policyHelpers() {
  const policy = load(sourceOf('function codeOwnerGuard(', 'async function codeDeployStart('), '({ codeOwnerGuard, codeCommandConfirmation, codeProductionConfirmation, codeDeleteConfirmation })');
  policy.codeMergeConfirmation = load(sourceOf('function codeMergeConfirmation(', 'const codeHistoryKey ='), 'codeMergeConfirmation');
  return policy;
}

function baseEnv() {
  const writes = [];
  return {
    writes,
    env: { CODE_OWNER: 'owner', KV: { async get() { return null; }, async put(key, value) { writes.push({ key, value }); } } }
  };
}

test('P2-PERM-001: owner policy is fail-closed and commands require explicit confirmation', () => {
  const policy = policyHelpers();
  assert.match(policy.codeOwnerGuard({}, 'owner', '运行项目命令'), /CODE_OWNER 未配置/);
  assert.match(policy.codeOwnerGuard({ CODE_OWNER: 'owner' }, 'other', '运行项目命令'), /只有主人账号/);
  assert.equal(policy.codeOwnerGuard({ CODE_OWNER: 'owner' }, 'owner', '运行项目命令'), '');
  assert.equal(policy.codeCommandConfirmation({ confirm_command: true }), true);
  assert.equal(policy.codeCommandConfirmation({ confirm_command: 'true' }), false);
  assert.equal(policy.codeProductionConfirmation({ confirm_production: true }), true);
  assert.equal(policy.codeProductionConfirmation({ confirm_production: 1 }), false);
});

test('P2-PERM-002: verification commands are owner-only and confirmation-gated before dispatch', async () => {
  const policy = policyHelpers();
  const calls = [];
  const verify = load(sourceOf('async function codeVerifyStart(', 'function codeVerifyRedact(text)'), 'codeVerifyStart', {
    codeVerifyRepo: () => 'owner/repo',
    codeVerifyRef: value => value,
    codeOwnerGuard: policy.codeOwnerGuard,
    codeCommandConfirmation: policy.codeCommandConfirmation,
    codeRepoOk: () => true,
    CODE_VERIFY_WORKFLOW: 'verify-project.yml',
    codeGhApi: async (_env, url, options) => { calls.push({ url, options }); return { ok: true }; },
    codeVerifyKey: user => 'verify:' + user,
    codeRunLogKey: () => 'run-log',
    codeVerifyPreview: () => '',
    codePersistRun: async () => ({ ok: true }),
    rand: () => 'abc123'
  });
  const { env } = baseEnv();
  const denied = await verify(env, 'other', { ref: 'feature/test', confirm_command: true });
  assert.equal(denied.status, 403);
  const needsConfirmation = await verify(env, 'owner', { ref: 'feature/test' });
  assert.equal(needsConfirmation.status, 409);
  assert.equal(needsConfirmation.confirmation_required, true);
  assert.equal(calls.length, 0, 'no workflow may dispatch before confirmation');
  const accepted = await verify(env, 'owner', { ref: 'feature/test', confirm_command: true });
  assert.equal(accepted.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /verify-project\.yml\/dispatches$/);
  assert.equal(JSON.parse(calls[0].options.body).ref, 'feature/test');
});

test('P2-PERM-003: production Pages deploy is owner-only, confirmed, and main-only', async () => {
  const policy = policyHelpers();
  const calls = [];
  const deploy = load(sourceOf('async function codeDeployStart(', 'async function codeDeployStatus('), 'codeDeployStart', {
    codeVerifyRepo: () => 'owner/repo',
    codeVerifyRef: value => value,
    codeOwnerGuard: policy.codeOwnerGuard,
    codeProductionConfirmation: policy.codeProductionConfirmation,
    codeRepoOk: () => true,
    CODE_DEPLOY_WORKFLOW: 'deploy-project.yml',
    codeGhApi: async (_env, url, options) => { calls.push({ url, options }); return { ok: true }; },
    codeVerifyKey: user => 'deploy:' + user,
    codeRunLogKey: () => 'run-log',
    codePersistRun: async () => ({ ok: true }),
    rand: () => 'abc123'
  });
  const { env } = baseEnv();
  assert.equal((await deploy(env, 'other', { ref: 'main', confirm_production: true })).status, 403);
  assert.equal((await deploy(env, 'owner', { ref: 'main' })).confirmation_required, true);
  assert.equal((await deploy(env, 'owner', { ref: 'feature/preview', confirm_production: true })).status, 400);
  assert.equal(calls.length, 0, 'rejected production requests must not dispatch');
  const accepted = await deploy(env, 'owner', { ref: 'main', confirm_production: true });
  assert.equal(accepted.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /deploy-project\.yml\/dispatches$/);
});

test('P2-PERM-004: parallel Pages and Worker production deploy is owner-only and main-only', async () => {
  const policy = policyHelpers();
  const calls = [], lockActions = [];
  const both = load(sourceOf('async function codeBothStart(', 'async function codeBothStatus('), 'codeBothStart', {
    codeVerifyRepo: () => 'owner/repo',
    codeVerifyRef: value => value,
    codeOwnerGuard: policy.codeOwnerGuard,
    codeProductionConfirmation: policy.codeProductionConfirmation,
    codeRepoOk: () => true,
    codeRunnerLockCall: async (_env, _user, action) => { lockActions.push(action); return { ok: true }; },
    codeGhApi: async (_env, url, options) => { calls.push({ url, options }); return { ok: true }; },
    CODE_DEPLOY_WORKFLOW: 'deploy-project.yml',
    CODE_WORKER_DEPLOY_WORKFLOW: 'deploy-worker.yml',
    CODE_VERIFY_WORKFLOW: 'verify-project.yml',
    codeVerifyKey: user => 'both:' + user,
    codeRunLogKey: () => 'run-log',
    codePersistRun: async () => ({ ok: true }),
    rand: () => 'abc123'
  });
  const { env } = baseEnv();
  assert.equal((await both(env, 'other', { ref: 'main', confirm_production: true })).status, 403);
  assert.equal((await both(env, 'owner', { ref: 'main' })).confirmation_required, true);
  assert.equal((await both(env, 'owner', { ref: 'feature/preview', confirm_production: true })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal(lockActions.length, 0);
  const accepted = await both(env, 'owner', { ref: 'main', confirm_production: true });
  assert.equal(accepted.ok, true);
  assert.equal(calls.length, 2);
  assert.ok(calls.some(call => call.url.includes('deploy-project.yml/dispatches')));
  assert.ok(calls.some(call => call.url.includes('deploy-worker.yml/dispatches')));
});

test('P2-PERM-005: retrying commands or production deploys repeats the matching confirmation gate', async () => {
  const policy = policyHelpers();
  const calls = [];
  const retry = load(sourceOf('async function codeRetryRun(', 'async function codeGetFile('), 'codeRetryRun', {
    codeVerifyKey: user => 'verify:' + user,
    codeOwnerGuard: policy.codeOwnerGuard,
    codeCommandConfirmation: policy.codeCommandConfirmation,
    codeProductionConfirmation: policy.codeProductionConfirmation,
    codeRepoOk: () => true,
    codeVerifyRepo: () => 'owner/repo',
    codeGhApi: async (_env, url, options) => { calls.push({ url, options }); return { ok: true }; },
    codePersistRun: async () => ({ ok: true })
  });
  const old = { run_id: '12345', repo: 'owner/repo', status: 'completed', conclusion: 'failure', retry_count: 0 };
  const env = { CODE_OWNER: 'owner', KV: { async get() { return old; }, async put() {} } };
  assert.equal((await retry(env, 'other', { run_id: '12345', kind: 'verify', confirm_command: true })).status, 403);
  assert.equal((await retry(env, 'owner', { run_id: '12345', kind: 'verify' })).confirmation_required, true);
  assert.equal(calls.length, 0);
  const accepted = await retry(env, 'owner', { run_id: '12345', kind: 'verify', confirm_command: true });
  assert.equal(accepted.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /rerun-failed-jobs$/);
});

test('P2-PERM-006: UI asks before command, Pages production deploy and parallel Pages/Worker production deploy', () => {
  assert.match(frontend, /window\.confirm\(approvalText\)/);
  assert.match(frontend, /confirm_command: true/);
  assert.match(frontend, /confirm_production:true/);
  assert.match(frontend, /Pages 生产部署/);
  assert.match(frontend, /Pages \+ Worker 生产部署/);
  assert.match(studio, /window\.confirm\("同时启动会触发 Pages \+ Worker 生产部署到 main/);
  assert.match(studio, /confirm_production: true/);
});

test('P2-PERM-007: production deploy retry requires owner and fresh production confirmation', async () => {
  const policy = policyHelpers();
  const calls = [];
  const retry = load(sourceOf('async function codeRetryRun(', 'async function codeGetFile('), 'codeRetryRun', {
    codeVerifyKey: user => 'verify:' + user,
    codeOwnerGuard: policy.codeOwnerGuard,
    codeCommandConfirmation: policy.codeCommandConfirmation,
    codeProductionConfirmation: policy.codeProductionConfirmation,
    codeRepoOk: () => true,
    codeVerifyRepo: () => 'owner/repo',
    codeGhApi: async (_env, url, options) => { calls.push({ url, options }); return { ok: true }; },
    codePersistRun: async () => ({ ok: true })
  });
  const old = { run_id: '67890', repo: 'owner/repo', status: 'completed', conclusion: 'failure', retry_count: 0, kind: 'deploy' };
  const env = { CODE_OWNER: 'owner', KV: { async get(key) { assert.equal(key, 'verify:owner:deploy'); return old; }, async put() {} } };
  assert.equal((await retry(env, 'other', { run_id: '67890', kind: 'deploy', confirm_production: true })).status, 403);
  assert.equal((await retry(env, 'owner', { run_id: '67890', kind: 'deploy' })).confirmation_required, true);
  assert.equal(calls.length, 0, 'production retry must not dispatch without fresh confirmation');
  const accepted = await retry(env, 'owner', { run_id: '67890', kind: 'deploy', confirm_production: true });
  assert.equal(accepted.ok, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /rerun-failed-jobs$/);
});


test('P2-PERM-008: file reads require an allowlisted repository and reject sensitive paths before GitHub access', async () => {
  const protectedPath = load(sourceOf('function codePathProtected(path) {', 'function codePushGuard('), 'codePathProtected');
  const calls = [];
  const getFile = load(sourceOf('async function codeGetFile(', 'async function codeFileTree('), 'codeGetFile', {
    codeRepoOk: (_env, repo) => repo === 'owner/repo',
    codePathOk: path => !!path && !path.startsWith('/') && !path.split('/').includes('..'),
    codePathProtected: protectedPath,
    codeGhUrl: (_repo, path) => 'https://github.test/' + path,
    codeGhHeaders: () => ({}),
    T: () => undefined,
    fetch: async url => { calls.push(url); return { status: 404, ok: false }; },
    TextDecoder,
    atob
  });
  const env = { GH_PAT: 'test' };
  assert.equal((await getFile(env, 'other/repo', 'README.md', 'main')).ok, false);
  assert.match((await getFile(env, 'owner/repo', '.env', 'main')).msg, /敏感文件禁止读取/);
  assert.match((await getFile(env, 'owner/repo', 'secrets/prod.json', 'main')).msg, /敏感文件禁止读取/);
  assert.match((await getFile(env, 'owner/repo', 'certs/client.pem', 'main')).msg, /敏感文件禁止读取/);
  assert.equal(calls.length, 0, 'denied reads must not call GitHub');
  const missing = await getFile(env, 'owner/repo', 'README.md', 'main');
  assert.equal(missing.ok, true);
  assert.equal(missing.exists, false);
  assert.equal(calls.length, 1);
});

test('P2-PERM-009: repository tree omits secret, credential, private-key and backup paths', async () => {
  const protectedPath = load(sourceOf('function codePathProtected(path) {', 'function codePushGuard('), 'codePathProtected');
  const tree = load(sourceOf('async function codeFileTree(', 'const CODE_PROJECT_CONTEXT_PATH'), 'codeFileTree', {
    codeRepoOk: (_env, repo) => repo === 'owner/repo',
    codeVerifyRef: value => value,
    codeGitRefUrl: () => 'https://github.test/ref',
    codeGhApi: async (_env, url) => url.includes('/git/trees/')
      ? { ok: true, data: { tree: [
          { type: 'blob', path: 'README.md' },
          { type: 'blob', path: '.env' },
          { type: 'blob', path: 'secrets/prod.json' },
          { type: 'blob', path: 'certs/client.pem' },
          { type: 'blob', path: 'src/app.js' },
          { type: 'tree', path: 'secrets' }
        ] } }
      : { ok: true, data: { object: { sha: 'a'.repeat(40) } } },
    codePathOk: path => !!path && !path.startsWith('/') && !path.split('/').includes('..'),
    codePathProtected: protectedPath
  });
  const result = await tree({}, 'owner/repo', 'main');
  assert.equal(result.ok, true);
  assert.deepEqual(Array.from(result.files), ['README.md', 'src/app.js']);
});


test('P2-PERM-010: file rejection is owner-gated and requires explicit delete confirmation', async () => {
  const policy = policyHelpers();
  let deletes = 0;
  const reject = load(sourceOf('async function codeWorkbenchBranchRejectFileUnlocked(', 'async function codeWorkbenchBranchRejectFile('), 'codeWorkbenchBranchRejectFileUnlocked', {
    codeRepoOk: () => true,
    codePathOk: path => !!path && !path.startsWith('/') && !path.split('/').includes('..'),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch: 'code/task', baseCommit: 'base' }),
    codePushGuard: (_env, user) => user === 'owner' ? '' : '只有主人账号能推送',
    codeDeleteConfirmation: policy.codeDeleteConfirmation,
    codeGhUrl: (_repo, path) => 'https://api.github.test/repos/owner/repo/contents/' + path,
    codeGetFile: async (_env, _repo, _path, ref) => ref === 'base'
      ? { ok: true, exists: false }
      : { ok: true, exists: true, sha: 'a'.repeat(40) },
    codeGhApi: async (_env, _url, options) => { if (options.method === 'DELETE') deletes++; return { ok: true }; },
    codeHistoryLoad: async () => [],
    codeHistorySave: async () => {},
    codeWorkbenchBranchKey: () => 'branch',
    codeCut: value => value
  });
  const env = { KV: { async get() { return { branch: 'code/task' }; }, async put() {} } };
  assert.equal((await reject(env, 'other', { repo: 'owner/repo', path: 'new.js', branch: 'code/task', confirm_delete: true })).ok, false);
  assert.equal((await reject(env, 'owner', { repo: 'owner/repo', path: 'new.js', branch: 'code/task' })).confirmation_required, true);
  assert.equal(deletes, 0, 'no delete may occur before confirmation');
  const accepted = await reject(env, 'owner', { repo: 'owner/repo', path: 'new.js', branch: 'code/task', confirm_delete: true });
  assert.equal(accepted.ok, true);
  assert.equal(deletes, 1);
});

test('P2-PERM-011: temporary branch discard requires explicit confirmation before deleting the branch', async () => {
  const policy = policyHelpers();
  let deleted = 0;
  const discard = load(sourceOf('async function codeWorkbenchBranchDiscardUnlocked(', 'async function codeWorkbenchBranchDiscard('), 'codeWorkbenchBranchDiscardUnlocked', {
    codeRepoOk: () => true,
    codePushGuard: () => '',
    codeDeleteConfirmation: policy.codeDeleteConfirmation,
    codeWorkbenchBranchKey: () => 'branch',
    codeDeleteBranch: async () => { deleted++; return { ok: true }; },
    codeHistoryLoad: async () => [],
    codeHistorySave: async () => {},
    codeWorkbenchBranchDiscard: async () => ({ ok: true })
  });
  const record = { branch: 'code/task', repo: 'owner/repo', project: '聚合体' };
  const env = { KV: { async get() { return record; }, async put() {}, async delete() {} } };
  assert.equal((await discard(env, 'owner', { repo: 'owner/repo', branch: 'code/task' })).confirmation_required, true);
  assert.equal(deleted, 0, 'branch must remain intact without confirmation');
  const accepted = await discard(env, 'owner', { repo: 'owner/repo', branch: 'code/task', confirm_delete: true });
  assert.equal(accepted.ok, true);
  assert.equal(deleted, 1);
});


test('P2-PERM-012: merge cannot implicitly delete or restore unaccepted files without explicit confirmation', async () => {
  const policy = policyHelpers();
  let compareCalls = 0, rejected = 0, branchDeletes = 0;
  const merge = load(sourceOf('async function codeWorkbenchBranchMergeUnlocked(', 'async function codeWorkbenchBranchMerge('), 'codeWorkbenchBranchMergeUnlocked', {
    codeRepoOk: () => true,
    codePushGuard: () => '',
    codeWorkbenchBranchKey: () => 'branch-key',
    codeDeleteConfirmation: policy.codeDeleteConfirmation,
    codeMergeConfirmation: policy.codeMergeConfirmation,
    codeGhApi: async () => {
      compareCalls++;
      return compareCalls === 1
        ? { ok: true, data: { files: [{ filename: 'new.js', status: 'added' }] } }
        : { ok: true, data: { files: [] } };
    },
    codeWorkbenchBranchRejectFileUnlocked: async (_env, _user, body) => {
      assert.equal(body.confirm_delete, true);
      rejected++;
      return { ok: true };
    },
    codeDeleteBranch: async () => { branchDeletes++; return { ok: true }; }
  });
  const record = { repo: 'owner/repo', branch: 'code/task', baseBranch: 'main', baseCommit: 'a'.repeat(40), status: 'active' };
  const env = { KV: { async get() { return record; }, async delete() {} } };
  const denied = await merge(env, 'owner', { repo: 'owner/repo', branch: 'code/task', accepted_paths: [], confirm_merge: true });
  assert.equal(denied.status, 409);
  assert.equal(denied.confirmation_required, true);
  assert.equal(rejected, 0);
  assert.equal(branchDeletes, 0);
  compareCalls = 0;
  const accepted = await merge(env, 'owner', { repo: 'owner/repo', branch: 'code/task', accepted_paths: [], confirm_merge: true, confirm_delete: true });
  assert.equal(accepted.ok, true);
  assert.equal(rejected, 1);
  assert.equal(branchDeletes, 1);
});


test('P2-PERM-013: main merge route wrapper requires explicit confirmation before acquiring its lock', async () => {
  const policy = policyHelpers();
  let lockCalls = 0, mergeCalls = 0;
  const wrapper = load(sourceOf('async function codeWorkbenchBranchMerge(', 'async function codeCompleteSuggestion('), 'codeWorkbenchBranchMerge', {
    codeMergeConfirmation: policy.codeMergeConfirmation,
    codeWorkbenchWithLock: async (_env, _user, _repo, _operation, run) => { lockCalls++; return run(); },
    codeWorkbenchBranchMergeUnlocked: async () => { mergeCalls++; return { ok: true }; }
  });
  const env = {};
  const denied = await wrapper(env, 'owner', { repo: 'owner/repo', branch: 'code/task' });
  assert.equal(denied.status, 409);
  assert.equal(denied.confirmation_required, true);
  assert.equal(lockCalls, 0, 'must reject before acquiring the merge lock');
  assert.equal(mergeCalls, 0, 'must not invoke the internal merge without confirmation');
  const accepted = await wrapper(env, 'owner', { repo: 'owner/repo', branch: 'code/task', confirm_merge: true });
  assert.equal(accepted.ok, true);
  assert.equal(lockCalls, 1);
  assert.equal(mergeCalls, 1);
});
