'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const overviewStart = worker.indexOf('const CODE_PROJECT_CONTEXT_PATH =');
const overviewEnd = worker.indexOf('async function codeUpdateFile(', overviewStart);
assert.ok(overviewStart >= 0 && overviewEnd > overviewStart, 'project overview helpers exist');

function loadOverview() {
  const allowStart = worker.indexOf('const codeRepoList =');
  const allowEnd = worker.indexOf('const CODE_VERIFY_WORKFLOW', allowStart);
  const guardStart = worker.indexOf('function codePathProtected(');
  const guardEnd = worker.indexOf('function codePushGuard(', guardStart);
  assert.ok(allowStart >= 0 && allowEnd > allowStart);
  assert.ok(guardStart >= 0 && guardEnd > guardStart);
  const sandbox = { Set, Map, String, JSON, RegExp, Object, Array, getKeys: value => String(value || '').split(',').map(item => item.trim()).filter(Boolean) };
  vm.runInNewContext(
    worker.slice(allowStart, allowEnd) +
    worker.slice(guardStart, guardEnd) +
    worker.slice(overviewStart, overviewEnd) +
    '\nglobalThis.api = { codeProjectOverview, codeProjectContextSafePath, codeProjectContextRedact };',
    sandbox
  );
  return sandbox.api;
}

test('P2-OVERVIEW-001: project overview reads the complete safe file tree and explains purpose from README/package metadata', async () => {
  const api = loadOverview();
  const reads = [];
  const files = ['README.md', 'package.json', 'src/main.js', 'src/routes/api.js', 'tests/app.test.js', '.env', 'secrets/prod.json', 'certs/client.pem'];
  const result = await api.codeProjectOverview(
    { CODE_REPOS: 'owner/app' }, 'owner/app', 'main', { ok: true, files },
    async (_env, _repo, file) => {
      reads.push(file);
      if (file === 'README.md') return { ok: true, exists: true, text: '# App\n\nA workflow automation service for project delivery.' };
      if (file === 'package.json') return { ok: true, exists: true, text: '{"name":"app","description":"A project delivery service","scripts":{"test":"node --test","build":"node build.js"},"dependencies":{"hono":"^4.0.0"}}' };
      return { ok: true, exists: false };
    }
  );
  assert.equal(result.ok, true);
  assert.equal(result.fileCount, 5);
  assert.match(result.content, /A project delivery service/);
  assert.match(result.content, /src\/routes\/api\.js/);
  assert.match(result.content, /tests\/app\.test\.js/);
  assert.doesNotMatch(result.content, /\.env|secrets\/prod|client\.pem/);
  assert.deepEqual(reads, ['README.md', 'package.json']);
});

test('P2-OVERVIEW-002: project overview redacts credentials and private key material', () => {
  const api = loadOverview();
  const raw = 'token=super-secret-value Bearer abcdefghijklmnopqrstuvwxyz012345 ghp_123456789012345678901234567890123456 -----BEGIN PRIVATE KEY-----PRIVATE-----END PRIVATE KEY-----';
  const safe = api.codeProjectContextRedact(raw);
  assert.doesNotMatch(safe, /super-secret-value|abcdefghijklmnopqrstuvwxyz012345|ghp_123456789|PRIVATE-----END/);
  assert.match(safe, /\[REDACTED\]/);
});

test('P2-OVERVIEW-003: oversized project trees report truncation without losing total file count', async () => {
  const api = loadOverview();
  const files = Array.from({ length: 1800 }, (_, i) => 'src/generated/module-' + i + '.js');
  const result = await api.codeProjectOverview(
    { CODE_REPOS: 'owner/app' }, 'owner/app', 'main', { ok: true, files },
    async () => ({ ok: true, exists: false })
  );
  assert.equal(result.fileCount, 1800);
  assert.match(result.content, /其余 \d+ 个路径因上下文长度限制未展开/);
});

test('P2-OVERVIEW-007: incomplete GitHub trees fail closed before any documentation reads', async () => {
  const api = loadOverview();
  let reads = 0;
  const result = await api.codeProjectOverview(
    { CODE_REPOS: 'owner/app' }, 'owner/app', 'main', { ok: true, files: ['README.md'], truncated: true },
    async () => { reads++; return { ok: true, exists: true, text: 'not complete' }; }
  );
  assert.equal(result.ok, false);
  assert.match(result.msg, /文件树不完整/);
  assert.equal(reads, 0);
});

test('P2-OVERVIEW-004: repositories outside CODE_REPOS are denied before reading any files', async () => {
  const api = loadOverview();
  let reads = 0;
  const result = await api.codeProjectOverview(
    { CODE_REPOS: 'owner/allowed' }, 'owner/denied', 'main', { ok: true, files: ['README.md'] },
    async () => { reads++; return { ok: true, exists: true, text: 'not allowed' }; }
  );
  assert.equal(result.ok, false);
  assert.equal(reads, 0);
});

test('P2-OVERVIEW-005: project task writes the generated overview before calling the model and injects it into the prompt', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm(', start);
  const project = worker.slice(start, end);
  assert.ok(project.indexOf('await codeProjectOverview(') < project.indexOf('await codeLLM('));
  assert.match(project, /code:project-context:/);
  assert.match(project, /【项目全景文件：/);
  assert.ok(worker.includes('path === "/api/code/project-context" && request.method === "GET"'));
});

test('P2-OVERVIEW-006: project overview path filtering excludes sensitive directories and key files', () => {
  const api = loadOverview();
  for (const file of ['.env', '.env.production', 'secrets/prod.json', 'private/key.txt', 'certs/client.pem', 'id_rsa']) {
    assert.equal(api.codeProjectContextSafePath(file), false, file);
  }
  for (const file of ['README.md', 'src/index.js', 'tests/app.test.js', 'docs/ARCHITECTURE.md']) {
    assert.equal(api.codeProjectContextSafePath(file), true, file);
  }
});
