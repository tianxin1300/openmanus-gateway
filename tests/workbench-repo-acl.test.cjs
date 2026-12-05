'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const repoStart = worker.indexOf('const codeRepoList =');
const aclStart = worker.indexOf('const codeRepoAclKey =', repoStart);
const aclEnd = worker.indexOf('const codePathOk =', aclStart);
assert.ok(repoStart >= 0 && aclStart > repoStart && aclEnd > aclStart, 'repository ACL helpers exist');

function loadAcl() {
  const sandbox = {
    String, Object, Array, Date, JSON, RegExp, Promise, Set,
    sameStr: (a, b) => String(a) === String(b),
    sha256Hex: async value => 'digest-' + String(value)
  };
  vm.runInNewContext(worker.slice(repoStart, aclEnd) + '\nglobalThis.api = { codeRepoAclKey, codeRepoReadAccess, codeRepoReadableList, codeRepoAclManage };', sandbox);
  return sandbox.api;
}
function memoryKV({ failRead = false, failWrite = false } = {}) {
  const rows = new Map();
  return {
    rows,
    async get(key, type) {
      if (failRead) throw new Error('KV unavailable');
      const value = rows.get(key);
      if (value == null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      if (failWrite) throw new Error('KV write unavailable');
      rows.set(key, String(value));
    },
    async delete(key) { rows.delete(key); }
  };
}

test('TSP-042: CODE_OWNER can read every allowlisted repository without an ACL record', async () => {
  const api = loadAcl();
  const env = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app,owner/other', KV: { get: async () => { throw new Error('owner must not need ACL storage'); } } };
  assert.equal((await api.codeRepoReadAccess(env, 'owner', 'owner/app')).ok, true);
  assert.deepEqual(Array.from((await api.codeRepoReadableList(env, 'owner')).repos), ['owner/app', 'owner/other']);
});

test('TSP-043: non-owner defaults to deny and cannot enumerate globally allowlisted repositories', async () => {
  const api = loadAcl();
  const env = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app,owner/other', KV: memoryKV() };
  const denied = await api.codeRepoReadAccess(env, 'guest', 'owner/app');
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 403);
  const list = await api.codeRepoReadableList(env, 'guest');
  assert.equal(list.ok, true);
  assert.deepEqual(Array.from(list.repos), []);
});

test('TSP-044: owner-issued read ACL is scoped to the exact user and repository and can be revoked', async () => {
  const api = loadAcl();
  const env = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app,owner/other', KV: memoryKV() };
  assert.equal((await api.codeRepoAclManage(env, 'guest', { repo: 'owner/app', user: 'guest', permission: 'read' }, 'PUT')).status, 403);
  const granted = await api.codeRepoAclManage(env, 'owner', { repo: 'owner/app', user: 'guest', permission: 'read' }, 'PUT');
  assert.equal(granted.ok, true);
  assert.equal((await api.codeRepoReadAccess(env, 'guest', 'owner/app')).ok, true);
  assert.equal((await api.codeRepoReadAccess(env, 'guest-2', 'owner/app')).status, 403);
  assert.equal((await api.codeRepoReadAccess(env, 'guest', 'owner/other')).status, 403);
  assert.equal((await api.codeRepoAclManage(env, 'owner', { repo: 'owner/app', user: 'guest', permission: 'write' }, 'PUT')).status, 400);
  const revoked = await api.codeRepoAclManage(env, 'owner', { repo: 'owner/app', user: 'guest' }, 'DELETE');
  assert.equal(revoked.ok, true);
  assert.equal((await api.codeRepoReadAccess(env, 'guest', 'owner/app')).status, 403);
});

test('TSP-045: ACL read errors and malformed or mismatched records fail closed', async () => {
  const api = loadAcl();
  const failed = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', KV: memoryKV({ failRead: true }) };
  assert.equal((await api.codeRepoReadAccess(failed, 'guest', 'owner/app')).status, 503);
  assert.equal((await api.codeRepoReadableList(failed, 'guest')).status, 503);

  const env = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', KV: memoryKV() };
  const key = await api.codeRepoAclKey('guest', 'owner/app');
  env.KV.rows.set(key, JSON.stringify({ version: 1, repo: 'owner/other', user: 'guest', permission: 'read', granted_by: 'owner', granted_at: 'now' }));
  assert.equal((await api.codeRepoReadAccess(env, 'guest', 'owner/app')).status, 503);
  env.KV.rows.set(key, JSON.stringify({ version: 1, repo: 'owner/app', user: 'guest', permission: 'write', granted_by: 'owner', granted_at: 'now' }));
  assert.equal((await api.codeRepoReadAccess(env, 'guest', 'owner/app')).status, 503);
});

test('TSP-046: ACL writes fail closed and the hard-KV prefix protects grants from best-effort write suppression', async () => {
  const api = loadAcl();
  const env = { CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', KV: memoryKV({ failWrite: true }) };
  const result = await api.codeRepoAclManage(env, 'owner', { repo: 'owner/app', user: 'guest', permission: 'read' }, 'PUT');
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.match(worker.slice(worker.indexOf('const KV_HARD ='), worker.indexOf('function safeKV')), /code:repo-acl/);
});

test('TSP-047: direct file and tree helpers deny non-members before any GitHub request', async () => {
  const api = loadAcl();
  const getStart = worker.indexOf('async function codeGetFile(');
  const treeStart = worker.indexOf('async function codeFileTree(', getStart);
  const treeEnd = worker.indexOf('const CODE_PROJECT_CONTEXT_PATH', treeStart);
  assert.ok(getStart >= 0 && treeStart > getStart && treeEnd > treeStart);
  const source = worker.slice(getStart, treeEnd);
  let githubCalls = 0;
  const sandbox = {
    codeRepoReadAccess: api.codeRepoReadAccess,
    codeRepoOk: (env, repo) => String(env.CODE_REPOS || '').split(',').includes(repo),
    codePathOk: path => !!path && !String(path).startsWith('/') && !String(path).split('/').includes('..'),
    codePathProtected: path => String(path).startsWith('.env'),
    codeVerifyRef: value => value || null,
    codeGhUrl: () => 'https://api.github.com/repos/owner/app/contents/README.md',
    codeGitRefUrl: () => 'https://api.github.com/repos/owner/app/git/ref/heads/main',
    codeGhApi: async () => { githubCalls++; return { ok: true, data: { object: { sha: 'a'.repeat(40) }, tree: [] } }; },
    TextDecoder, Uint8Array, atob, String, Number, Object, Array, JSON
  };
  vm.runInNewContext(source + '\nglobalThis.api = { codeGetFile, codeFileTree };', sandbox);
  const env = { GH_PAT: 'test-only', CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', KV: memoryKV() };
  assert.equal((await sandbox.api.codeGetFile(env, 'owner/app', 'README.md', 'main', 'guest')).status, 403);
  assert.equal((await sandbox.api.codeFileTree(env, 'owner/app', 'main', 'guest')).status, 403);
  assert.equal(githubCalls, 0);
});

test('TSP-048: all repository-backed read routes and the completion helper enforce the user ACL', () => {
  const routeStart = worker.indexOf('// ---- v100/v101：代码助手 HTTP 接口');
  const route = worker.slice(routeStart);
  for (const endpoint of [
    '/api/code/repos', '/api/code/projects', '/api/code/file', '/api/code/tree',
    '/api/code/complete', '/api/code/preferences', '/api/code/project-context',
    '/api/code/memory', '/api/code/repo-acl', '/api/code/pending', '/api/code/branch/current', '/api/code/branch/diff',
    '/api/code/logs', '/api/code/runs', '/api/code/tasks', '/api/code/history'
  ]) assert.ok(route.includes(endpoint), 'route exists: ' + endpoint);
  assert.match(route, /codeRepoReadableList\(env, user\)/);
  assert.match(route, /codeRepoReadAccess\(env, user, repo\)/);
  assert.match(route, /codeFileTree\(env, String\(url\.searchParams\.get\("repo"\) \|\| ""\), String\(url\.searchParams\.get\("ref"\) \|\| "main"\), user\);/);
  assert.match(route, /return json\(r, r\.ok \? 200 : \(r\.status \|\| 400\)\);/);
  const completionStart = worker.indexOf('async function codeCompleteSuggestion(');
  const completionEnd = worker.indexOf('const codePreferencesKey =', completionStart);
  assert.match(worker.slice(completionStart, completionEnd), /codeRepoReadAccess\(env, user, repo\)/);
  assert.match(route, /codeOwnerGuard\(env, user, "修改项目共享上下文"\)/);
});

test('TSP-049: authenticated file/tree routes preserve ACL 403/503 responses and pass the authenticated principal', async () => {
  const routeStart = worker.indexOf('if (path === "/api/code/file" && request.method === "GET")');
  const routeEnd = worker.indexOf('// ---- v108：复用现有 GitHub 仓库', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const routeSource = worker.slice(routeStart, routeEnd);
  let fileUser = '', treeUser = '';
  const sandbox = {
    URL, Headers, Response, String, Object, Array, JSON, Map, Set, Promise, Date, Math,
    json: (value, status = 200) => new Response(JSON.stringify(value), { status }),
    userFromReq: async request => request.headers.get('Authorization') === 'Bearer valid-token' ? 'authenticated-user' : null,
    codeGetFile: async (_env, _repo, _path, _ref, user) => { fileUser = user; return { ok: false, status: 403, msg: 'read denied' }; },
    codeFileTree: async (_env, _repo, _ref, user) => { treeUser = user; return { ok: false, status: 503, msg: 'ACL unavailable' }; }
  };
  const program = `async function testReadRoute(request, env, url, path) {
  ${routeSource}
  return null;
  }
  globalThis.invoke = testReadRoute;`;
  vm.runInNewContext(program, sandbox);
  const env = { KV: { get: async key => key === 'token:valid-token' ? 'authenticated-user' : null } };
  const fileResponse = await sandbox.invoke(
    { method: 'GET', headers: new Headers({ Authorization: 'Bearer valid-token' }) },
    env, new URL('https://worker.test/api/code/file?repo=owner%2Fapp&path=README.md&ref=main'), '/api/code/file'
  );
  assert.equal(fileResponse.status, 403);
  assert.equal(fileUser, 'authenticated-user');
  const treeResponse = await sandbox.invoke(
    { method: 'GET', headers: new Headers({ Authorization: 'Bearer valid-token' }) },
    env, new URL('https://worker.test/api/code/tree?repo=owner%2Fapp&ref=main'), '/api/code/tree'
  );
  assert.equal(treeResponse.status, 503);
  assert.equal(treeUser, 'authenticated-user');
});

test('TSP-051: codeProject denies revoked or unavailable repository access before task or pending-branch side effects', async () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm(', start);
  assert.ok(start >= 0 && end > start);
  let access = { ok: false, status: 403 };
  const calls = [];
  const sandbox = {
    String, Date, Array, Object, Set, Map, Promise,
    codePendingRepo: () => 'owner/app',
    codeRepoReadAccess: async () => access,
    codeOwnerGuard: () => 'only owner',
    codeTaskRecord: async () => { calls.push('task-record'); },
    codePendingLoad: async () => { calls.push('pending-load'); return null; },
    codePendingDiscard: async () => { calls.push('pending-discard'); return { ok: true }; },
    codeFileTree: async () => { calls.push('file-tree'); return { ok: true, files: [] }; },
    codeLLM: async () => { calls.push('model'); return { text: 'unexpected' }; },
    codeCreateTempBranch: async () => { calls.push('create-branch'); return { ok: true }; }
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.run = codeProject;', sandbox);
  const invoke = sandbox.run;
  const project = { repo: 'owner/app', names: ['App'], files: ['README.md'] };
  const denied = await invoke({ CODE_REPOS: 'owner/app' }, 'guest', project, 'change README', [], true, 'task-1', '');
  assert.equal(denied.status, 403);
  access = { ok: false, status: 503 };
  const unavailable = await invoke({ CODE_REPOS: 'owner/app' }, 'guest', project, 'change README', [], true, 'task-2', '');
  assert.equal(unavailable.status, 503);
  access = { ok: true };
  const readOnly = await invoke({ CODE_REPOS: 'owner/app', CODE_OWNER: 'owner' }, 'guest', project, 'change README', [], true, 'task-3', '');
  assert.equal(readOnly.status, 403, 'read ACL does not grant code modification rights');
  assert.deepEqual(calls, [], 'ACL denial must precede task creation, pending cleanup, file reads, model calls and branch creation');
});

test('TSP-052: direct codeConfirm denies revoked or unavailable repository access before pending load, claim or branch deletion', async () => {
  const start = worker.indexOf('async function codeConfirm(');
  const end = worker.indexOf('async function codeChatEntry(', start);
  assert.ok(start >= 0 && end > start);
  let access = { ok: false, status: 403 };
  let pendingLoads = 0, claims = 0, deletes = 0;
  const sandbox = {
    String, Date, Array, Object, Set, Map, Promise,
    codePendingRepo: () => 'owner/app',
    codeRepoReadAccess: async () => access,
    codeOwnerGuard: () => 'only owner',
    codePendingLoad: async () => { pendingLoads++; return { repo: 'owner/app' }; },
    codeClaimCall: async () => { claims++; return { ok: true, claimed: true }; },
    codeDeleteBranch: async () => { deletes++; return { ok: true }; }
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.run = codeConfirm;', sandbox);
  const denied = await sandbox.run({}, 'guest', false, { repo: 'owner/app' });
  assert.equal(denied.status, 403);
  access = { ok: false, status: 503 };
  const unavailable = await sandbox.run({}, 'guest', true, { repo: 'owner/app' });
  assert.equal(unavailable.status, 503);
  access = { ok: true };
  const readOnly = await sandbox.run({ CODE_OWNER: 'owner' }, 'guest', false, { repo: 'owner/app' });
  assert.equal(readOnly.status, 403, 'read ACL does not authorize pending accept/discard');
  assert.equal(pendingLoads, 0);
  assert.equal(claims, 0);
  assert.equal(deletes, 0);
});

test('TSP-053: pending auto-advance and destructive cleanup require owner rights after read ACL', () => {
  const pendingStart = worker.indexOf('if (path === "/api/code/pending" && request.method === "GET")');
  const pendingEnd = worker.indexOf('if (path === "/api/code/confirm" && request.method === "POST")', pendingStart);
  assert.ok(pendingStart >= 0 && pendingEnd > pendingStart);
  const pendingRoute = worker.slice(pendingStart, pendingEnd);
  assert.ok(pendingRoute.indexOf('codeRepoReadAccess(env, user, repo)') < pendingRoute.indexOf('codePendingLoad(env, user, repo)'));
  assert.ok(pendingRoute.indexOf('codeOwnerGuard(env, user') < pendingRoute.indexOf('codeAutoDebugTick(env, user, repo, pend)'));
  assert.ok(pendingRoute.indexOf('codeOwnerGuard(env, user') < pendingRoute.indexOf('codePendingDiscard(env, user, repo, pend)'));

  const clearStart = worker.indexOf('if (path === "/api/code/force-clear" && request.method === "POST")');
  const clearEnd = worker.indexOf('if (path === "/api/code/pages-health"', clearStart);
  assert.ok(clearStart >= 0 && clearEnd > clearStart);
  const clearRoute = worker.slice(clearStart, clearEnd);
  assert.ok(clearRoute.indexOf('codeOwnerGuard(env, user') < clearRoute.indexOf('codePendingDiscard(env, user'));
});

test('TSP-054: run logs/status refreshes require repository ACL and workflow cancellation remains owner-only', () => {
  const fn = name => {
    const start = worker.indexOf('async function ' + name + '(');
    const end = worker.indexOf('\nasync function ', start + 1);
    assert.ok(start >= 0 && end > start, 'function exists: ' + name);
    return worker.slice(start, end);
  };
  const cancel = fn('codeCancelRun');
  assert.ok(cancel.indexOf('codeOwnerGuard(env, user') < cancel.indexOf('codeRunnerCall(env, user'));
  const refresh = fn('codeRefreshRun');
  assert.ok(refresh.indexOf('codeRepoReadAccess(env, user, repo)') < refresh.indexOf('codeRunLogs(env, user, repo, runId)'));
  for (const name of ['codeWorkflowStatus', 'codeVerifyStatus', 'codeBothStatus']) {
    const body = fn(name);
    assert.ok(body.indexOf('codeRepoReadAccess(env, user, repo)') >= 0, name + ' checks repository ACL');
    assert.ok(body.indexOf('codeRepoReadAccess(env, user, repo)') < body.indexOf('codeGhApi(env,'), name + ' checks ACL before GitHub API access');
  }
  for (const endpoint of ['/api/code/deploy', '/api/code/verify', '/api/code/both']) {
    const start = worker.indexOf('if (path === "' + endpoint + '" && request.method === "GET")');
    const end = worker.indexOf('\n    if (path === ', start + 1);
    const route = worker.slice(start, end);
    assert.ok(route.includes('r.status ||'), endpoint + ' preserves ACL 403/503 status');
  }
});
test('TSP-055: chat confirmation checks owner authority before loading pending state', () => {
  const start = worker.indexOf('async function codeChatEntry(');
  const end = worker.indexOf('\n// 前端带 stream:true', start + 1);
  assert.ok(start >= 0 && end > start, 'codeChatEntry source exists');
  const body = worker.slice(start, end);
  const confirmStart = body.indexOf('if (kind === "confirm")');
  const confirmEnd = body.indexOf('if (o.forced || kind === "edit")', confirmStart);
  const confirm = body.slice(confirmStart, confirmEnd);
  assert.ok(confirm.indexOf('codeOwnerGuard(env, user') >= 0);
  assert.ok(confirm.indexOf('codeOwnerGuard(env, user') < confirm.indexOf('codePendingLoad(env, user, pendingRepo)'));
});
test('TSP-056: confirm HTTP route preserves repository ACL 403 and KV outage 503 results', () => {
  const start = worker.indexOf('if (path === "/api/code/confirm" && request.method === "POST")');
  const end = worker.indexOf('    // ---- 对话（SSE 流式）----', start);
  assert.ok(start >= 0 && end > start, 'confirm route source exists');
  const route = worker.slice(start, end);
  assert.ok(route.includes('return json(r, r.ok ? 200 : (r.status || 400));'));
});
test('TSP-057: non-owner branch write attempts are rejected before current-branch reads or lock side effects', async () => {
  const start = worker.indexOf('async function codeWorkbenchWithLock(');
  const end = worker.indexOf('\nasync function codeWorkbenchBranchCreate(', start + 1);
  assert.ok(start >= 0 && end > start, 'workbench lock helper source exists');
  let currentReads = 0, lockCalls = 0;
  const sandbox = {
    String, Date, Math, Map, AbortController, setInterval, clearInterval, Promise,
    codeOwnerGuard: (_env, user) => user === 'owner' ? '' : 'only owner',
    codeRepoOk: () => true,
    codeWorkbenchBranchCurrent: async () => { currentReads++; return { ok: true, active: false }; },
    codeRunnerLockCall: async () => { lockCalls++; return { ok: true }; },
    codeWorkbenchLockCall: async () => { lockCalls++; return { ok: true }; },
    codeWorkbenchLocalLockControllers: new Map()
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.run = codeWorkbenchWithLock;', sandbox);
  const denied = await sandbox.run({ GH_PAT: 'configured', CODE_CLAIMS: {} }, 'guest', 'owner/app', 'save', async () => ({ ok: true }));
  assert.equal(denied.status, 403);
  assert.equal(currentReads, 0, 'non-owner must not trigger branch-current reads or preview refreshes');
  assert.equal(lockCalls, 0, 'non-owner must not acquire or mutate operation locks');
});
test('TSP-058: Workbench write routes preserve helper authorization and policy failure statuses', () => {
  const cases = [
    ['/api/code', 'POST', 'r.status || 502'],
    ['/api/code/branch/create', 'POST', 'r.status || 400'],
    ['/api/code/branch/reject-file', 'POST', 'r.status || 400'],
    ['/api/code/branch/save-file', 'POST', 'r.status || 400'],
    ['/api/code/branch/preview', 'POST', 'r.status || 400'],
    ['/api/code/branch/merge', 'POST', 'r.status || 400'],
    ['/api/code/branch/discard', 'POST', 'r.status || 400'],
    ['/api/code/rollback', 'POST', 'r.status || 400'],
    ['/api/code/both', 'POST', 'r.status || 400']
  ];
  for (const [path, method, status] of cases) {
    const start = worker.indexOf('if (path === "' + path + '" && request.method === "' + method + '")');
    const end = worker.indexOf('\n    if (path', start + 1);
    assert.ok(start >= 0 && end > start, 'route exists: ' + path + ' ' + method);
    assert.ok(worker.slice(start, end).includes(status), 'route preserves helper status: ' + path + ' ' + method);
  }
});

test('TSP-059: read-only branch current, diff and completion paths cannot auto-repair legacy state', () => {
  const currentStart = worker.indexOf('async function codeWorkbenchBranchCurrent(');
  const currentEnd = worker.indexOf('\nasync function codeWorkbenchBranchCreateUnlocked(', currentStart + 1);
  assert.ok(currentStart >= 0 && currentEnd > currentStart);
  const current = worker.slice(currentStart, currentEnd);
  assert.ok(current.includes('if (options.readOnly && !codeTaskId(record.task_id))'));
  assert.ok(current.includes('if (!options.readOnly) await env.KV.delete(key)'));
  assert.ok(current.includes('if (!options.readOnly && record.preview_request_id'));
  const diffStart = worker.indexOf('async function codeWorkbenchBranchDiff(');
  const diffEnd = worker.indexOf('\nasync function codeWorkbenchBranchRejectFileUnlocked(', diffStart + 1);
  assert.ok(diffStart >= 0 && diffEnd > diffStart);
  assert.ok(worker.slice(diffStart, diffEnd).includes('codeWorkbenchBranchCurrent(env, user, repo, { readOnly: true })'));
  assert.ok(worker.slice(diffStart, diffEnd).includes('status: current.status || 409'), 'branch diff must preserve the read-only guard status');
  const completionStart = worker.indexOf('async function codeCompleteSuggestion(');
  const completionEnd = worker.indexOf('\nconst codePreferencesKey', completionStart + 1);
  assert.ok(completionStart >= 0 && completionEnd > completionStart);
  assert.ok(worker.slice(completionStart, completionEnd).includes('codeWorkbenchBranchCurrent(env, user, repo, { readOnly: true })'));
  const routeStart = worker.indexOf('if (path === "/api/code/branch/current" && request.method === "GET")');
  const routeEnd = worker.indexOf('\n    if (path === "/api/code/branch/create"', routeStart + 1);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  assert.ok(worker.slice(routeStart, routeEnd).includes('codeWorkbenchBranchCurrent(env, user, repo, { readOnly: true })'));
});
