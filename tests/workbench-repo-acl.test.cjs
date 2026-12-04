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
    '/api/code/memory', '/api/code/repo-acl', '/api/code/branch/current', '/api/code/branch/diff',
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
  const authStart = worker.indexOf('function sameStr(');
  const authEnd = worker.indexOf('const getKeys =', authStart);
  const userStart = worker.indexOf('async function userFromReq(');
  assert.ok(authStart >= 0 && authEnd > authStart && userStart > authStart);
  const userSource = worker.slice(userStart, authEnd);
  const authSource = worker.slice(authStart, authEnd);
  let fileUser = '', treeUser = '';
  const route = (new Function()); // marker only; the executable handler is compiled in an isolated VM below
  const sandbox = {
    URL, Headers, Response, String, Object, Array, JSON, Map, Set, Promise, Date, Math,
    AG_RE: /$^/,
    json: (value, status = 200) => new Response(JSON.stringify(value), { status }),
    codeGetFile: async (_env, _repo, _path, _ref, user) => { fileUser = user; return { ok: false, status: 403, msg: 'read denied' }; },
    codeFileTree: async (_env, _repo, _ref, user) => { treeUser = user; return { ok: false, status: 503, msg: 'ACL unavailable' }; }
  };
  vm.runInNewContext(authSource + '\\n' + userSource + '\\nasync function testReadRoute(request, env, url, path) {\\n' + routeSource + '\\nreturn null;\\n}\\nglobalThis.invoke = testReadRoute;', sandbox);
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
