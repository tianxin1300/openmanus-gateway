'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');

function loadFileReader(fetchImpl) {
  const allowlistStart = worker.indexOf('const codeRepoList =');
  const allowlistEnd = worker.indexOf('const CODE_VERIFY_WORKFLOW', allowlistStart);
  const readerStart = worker.indexOf('function codeBlobTextDecode(');
  const readerEnd = worker.indexOf('function codePathProtected(path)', readerStart);
  assert.ok(allowlistStart >= 0 && allowlistEnd > allowlistStart);
  assert.ok(readerStart >= 0 && readerEnd > readerStart);
  const protectedStart = worker.indexOf('function codePathProtected(path) {');
  const protectedEnd = worker.indexOf('function codePushGuard(', protectedStart);
  assert.ok(protectedStart >= 0 && protectedEnd > protectedStart);
  const source = worker.slice(allowlistStart, allowlistEnd) + worker.slice(protectedStart, protectedEnd) + worker.slice(readerStart, readerEnd);
  const sandbox = {
    getKeys: value => String(value || '').split(',').map(item => item.trim()).filter(Boolean),
    Set, Map, String, TextDecoder, TextEncoder, Uint8Array, atob,
    sameStr: (a, b) => String(a).toLowerCase() === String(b).toLowerCase(),
    codeVerifyRef: value => value || null,
    codeGitRefUrl: (repo, ref) => 'https://api.github.com/repos/' + repo + '/git/ref/' + ref,
    githubAppAccess: async (env, user, repo) => user === 'owner' && (env.installationRepositories || []).includes(repo) ? { ok: true, token: 'installation-token-test', account: { login: 'owner' }, repository: { full_name: repo } } : { ok: false, status: 403, msg: 'GitHub App Installation 未授权仓库读取权限' },
    codeGhApi: async (_env, url, options) => {
      const response = await fetchImpl(url, options);
      const data = await response.json().catch(() => null);
      return { ok: response.ok, status: response.status, data, msg: response.ok ? '' : 'GitHub request failed' };
    },
    codeGhUrl: (repo, filePath) => 'https://api.github.com/repos/' + repo + '/contents/' + filePath,
    codeGhHeaders: () => ({ Authorization: 'Bearer test-only' }),
    T: () => ({})
  };
  vm.runInNewContext(source + '\nglobalThis.out = { codeGetFile };', sandbox);
  return sandbox.out.codeGetFile;
}

test('P2-READ-001: absent GitHub App Installation rejects file reads before any GitHub request', async () => {
  let calls = 0;
  const read = loadFileReader(async () => { calls++; throw new Error('unexpected GitHub request'); });
  const result = await read({ installationRepositories: [] }, 'owner/repo', 'README.md', 'main', 'owner');
  assert.equal(result.ok, false);
  assert.match(result.msg, /读取权限/);
  assert.equal(calls, 0);
});

test('P2-READ-002: a repository not selected in GitHub App Installation is rejected before GitHub I/O', async () => {
  let calls = 0;
  const read = loadFileReader(async () => { calls++; throw new Error('unexpected GitHub request'); });
  const result = await read({ installationRepositories: ['owner/allowed'] }, 'owner/denied', 'README.md', 'main', 'owner');
  assert.equal(result.ok, false);
  assert.match(result.msg, /读取权限/);
  assert.equal(calls, 0);
});

test('P2-READ-003: an Installation-selected file read resolves Git Tree and fetches the exact Git Blob SHA', async () => {
  const commitSha = 'a'.repeat(40), treeSha = 'b'.repeat(40), blobSha = 'c'.repeat(40);
  const requested = [];
  const read = loadFileReader(async url => {
    const parsed = new URL(String(url)); requested.push(parsed.pathname + parsed.search);
    if (parsed.pathname.endsWith('/git/ref/heads/code/task-1')) return { ok: true, status: 200, json: async () => ({ object: { sha: commitSha } }) };
    if (parsed.pathname.endsWith('/git/commits/' + commitSha)) return { ok: true, status: 200, json: async () => ({ tree: { sha: treeSha } }) };
    if (parsed.pathname.endsWith('/git/trees/' + treeSha)) return { ok: true, status: 200, json: async () => ({ truncated: false, tree: [{ path: 'README.md', type: 'blob', sha: blobSha, size: 5 }] }) };
    if (parsed.pathname.endsWith('/git/blobs/' + blobSha)) return { ok: true, status: 200, json: async () => ({ encoding: 'base64', content: 'aGVsbG8=', sha: blobSha, size: 5 }) };
    throw new Error('unexpected GitHub URL: ' + parsed.href);
  });
  const result = await read({ installationRepositories: ['owner/allowed'] }, 'owner/allowed', 'README.md', 'code/task-1', 'owner');
  assert.deepEqual(requested, [
    '/repos/owner/allowed/git/ref/heads/code/task-1',
    '/repos/owner/allowed/git/commits/' + commitSha,
    '/repos/owner/allowed/git/trees/' + treeSha + '?recursive=1',
    '/repos/owner/allowed/git/blobs/' + blobSha
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.exists, true);
  assert.equal(result.sha, blobSha);
  assert.equal(result.size, 5);
  assert.equal(result.text, 'hello');
});

test('P2-READ-004: Workbench reads use the authenticated Worker file API instead of the MCP read path', () => {
  const start = frontend.indexOf('async function mcpGet(path)');
  const end = frontend.indexOf('async function mcpPut', start);
  assert.ok(start >= 0 && end > start);
  const reader = frontend.slice(start, end);
  assert.match(reader, /\/api\/code\/file\?repo=/);
  assert.match(reader, /workbenchRepoFull\(\)/);
  assert.match(reader, /result\.sha/);
  assert.doesNotMatch(reader, /mcpTools\(|callTool\(/);
  const routeStart = worker.indexOf('if (path === "/api/code/file" && request.method === "GET")');
  const routeEnd = worker.indexOf('if (path === "/api/code/branch/current"', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = worker.slice(routeStart, routeEnd);
  assert.ok(route.indexOf('userFromReq(') >= 0 && route.indexOf('userFromReq(') < route.indexOf('codeGetFile('));
});


test('P2-READ-005: Code mode reads the real 1.98 MB worker.js through Git Blob chunks and locates codeProject', async () => {
  const bytes = Buffer.from(worker, 'utf8');
  assert.ok(bytes.byteLength > 1_000_000, 'worker.js fixture must exceed the former 1 MiB Contents API limit');
  const commitSha = 'd'.repeat(40), treeSha = 'e'.repeat(40), blobSha = 'f'.repeat(40);
  const requested = [];
  const read = loadFileReader(async url => {
    const parsed = new URL(String(url)); requested.push(parsed.pathname);
    if (parsed.pathname.endsWith('/git/ref/heads/main')) return { ok: true, status: 200, json: async () => ({ object: { sha: commitSha } }) };
    if (parsed.pathname.endsWith('/git/commits/' + commitSha)) return { ok: true, status: 200, json: async () => ({ tree: { sha: treeSha } }) };
    if (parsed.pathname.endsWith('/git/trees/' + treeSha)) return { ok: true, status: 200, json: async () => ({ truncated: false, tree: [{ path: 'worker.js', type: 'blob', sha: blobSha, size: bytes.byteLength }] }) };
    if (parsed.pathname.endsWith('/git/blobs/' + blobSha)) return { ok: true, status: 200, json: async () => ({ encoding: 'base64', content: bytes.toString('base64'), sha: blobSha, size: bytes.byteLength }) };
    throw new Error('unexpected GitHub URL: ' + parsed.href);
  });
  const result = await read({ installationRepositories: ['tianxin1300/openmanus-gateway'] }, 'tianxin1300/openmanus-gateway', 'worker.js', 'main', 'owner');
  assert.equal(result.ok, true);
  assert.equal(result.exists, true);
  assert.equal(result.size, bytes.byteLength);
  assert.ok(result.text.includes('async function codeProject('), 'the target function must be present after chunked Blob decoding');
  assert.ok(requested.some(url => url.includes('/git/blobs/' + blobSha)));
  assert.ok(requested.every(url => !url.includes('/contents/')));
});

test('P2-READ-006: Direct, Plan and Agent each read the real 1.98 MB worker.js and locate codeProject', async () => {
  const chunkStart = worker.indexOf('function codeChunks(text)');
  const chunkEnd = worker.indexOf('const CODE_BLOCK_RE', chunkStart);
  const readStart = worker.indexOf('async function fsTGetFile(cx, args)');
  const readEnd = worker.indexOf('async function fsTUpdateFile(', readStart);
  assert.ok(chunkStart >= 0 && chunkEnd > chunkStart && readStart >= 0 && readEnd > readStart);
  const source = worker.slice(chunkStart, chunkEnd) + worker.slice(readStart, readEnd);
  const calls = [];
  const sandbox = {
    String, Map, TextEncoder,
    fsTMcpCall: async (_cx, name, args) => {
      calls.push({ name, args });
      return { ok: true, text: worker, request_id: 'large-read-test' };
    }
  };
  vm.runInNewContext(source + '\nglobalThis.out = { fsTGetFile };', sandbox);
  for (const mode of ['direct', 'plan', 'agent']) {
    const result = await sandbox.out.fsTGetFile({ mode }, {
      repo: 'tianxin1300/openmanus-gateway', path: 'worker.js', branch: 'main',
      query: 'async function codeProject('
    });
    assert.equal(result.ok, true, mode);
    assert.equal(result.evidence_only, true, mode);
    assert.ok(result.file_bytes > 1_900_000 && result.file_bytes < 2_100_000, mode + ' reads the approximately 1.98 MB worker.js');
    assert.ok(result.text.includes('async function codeProject('), mode + ' must locate the requested function');
    assert.ok(result.text.length < worker.length / 2, mode + ' must return evidence segments rather than the full large file');
  }
  assert.equal(calls.length, 3);
  assert.ok(calls.every(call => call.name === 'get_file'));
  assert.ok(calls.every(call => !Object.prototype.hasOwnProperty.call(call.args, 'query')), 'query is local evidence selection, not an unknown external MCP argument');
  assert.ok(worker.includes('name: "get_file"') && worker.includes("run: fsTGetFile"));
});
