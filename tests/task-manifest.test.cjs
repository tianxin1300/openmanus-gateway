'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function between(start, end) {
  const a = worker.indexOf(start), b = worker.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'source markers: ' + start);
  return worker.slice(a, b);
}
function loadManifestHelpers() {
  const ids = 'const CODE_TASK_ID_RE = /^task-[A-Za-z0-9][A-Za-z0-9._:-]{7,100}$/; function codeTaskId(v) { v = String(v || "").trim(); return CODE_TASK_ID_RE.test(v) ? v : ""; }';
  const paths = 'const codePathOk = p => /^[A-Za-z0-9._/-]{1,200}$/.test(String(p || "")) && !String(p || "").split("/").some(x => !x || x === "." || x === ".."); function codePathProtected(p) { return /(^|\\/)\\.env(?:$|[.\\/])|(^|\\/)(?:secrets?|credentials?)(?:$|[.\\/])/i.test(String(p || "")); }';
  const defs = between('function codeTaskManifestNormalize(', 'async function codeTaskManifestCreate(');
  const sandbox = { String, Set, Date, Object, Array, JSON };
  vm.runInNewContext(ids + paths + defs + '\nglobalThis.out = { codeTaskManifestNormalize, codeTaskManifestResolvePath };', sandbox);
  return sandbox.out;
}

test('TASK-MANIFEST-01 requires objective, allowed paths and exit checks', () => {
  const h = loadManifestHelpers();
  assert.equal(h.codeTaskManifestNormalize('task-12345678', 'owner/repo', { objective: '', allowed_paths: ['src/a.js'] }), null);
  assert.equal(h.codeTaskManifestNormalize('task-12345678', 'owner/repo', { objective: 'x', allowed_paths: [] }), null);
  const manifest = h.codeTaskManifestNormalize('task-12345678', 'owner/repo', {
    objective: ' fix   bug ', allowed_paths: ['src/a.js', 'src/a.js', '../secrets', '.env']
  });
  assert.equal(manifest.objective, 'fix bug');
  assert.deepEqual(Array.from(manifest.allowed_paths), ['src/a.js']);
  assert.ok(manifest.exit_checks.includes('all_edits_within_allowed_paths'));
});

test('TASK-MANIFEST-02 resolves exact and unique suffix paths only', () => {
  const h = loadManifestHelpers();
  const manifest = { allowed_paths: ['src/a.js', 'tests/a.test.js'] };
  assert.equal(h.codeTaskManifestResolvePath(manifest, 'src/a.js'), 'src/a.js');
  assert.equal(h.codeTaskManifestResolvePath({ allowed_paths: ['src/a.js', 'other/src/a.js'] }, 'src/a.js'), 'src/a.js');
  assert.equal(h.codeTaskManifestResolvePath(manifest, 'a.js'), 'src/a.js');
  assert.equal(h.codeTaskManifestResolvePath(manifest, 'other.js'), '');
  assert.equal(h.codeTaskManifestResolvePath(manifest, 'a.test.js'), 'tests/a.test.js');
  assert.equal(h.codeTaskManifestResolvePath({ allowed_paths: ['src/a.js', 'tests/a.js'] }, 'a.js'), '');
});

test('TASK-MANIFEST-03 locks scope before model generation and rejects out-of-scope edits', () => {
  const project = between('async function codeProject(', 'async function codeConfirm(');
  assert.ok(project.indexOf('await codeTaskManifestCreate(') < project.indexOf('const r = await codeLLM('));
  assert.ok(project.includes('codeTaskManifestResolvePath(taskManifest,edit.path)'));
  assert.ok(project.includes('本轮修改已整体拒绝'));
});

test('TASK-MANIFEST-04 validates pending create and auto-repair updates before DO writes', () => {
  const create = between('async function codePendingCreate(', 'const CODE_PENDING_TTL_MS');
  const update = between('async function codePendingUpdate(', 'function codePendingRepo(');
  assert.ok(create.includes('codeTaskManifestResolvePath(manifest,edit&&edit.path)'));
  assert.ok(update.includes('codeTaskManifestResolvePath(manifest,edit&&edit.path)'));
  assert.ok(create.indexOf('codeTaskManifestResolvePath') < create.indexOf('codeClaimCall('));
  assert.ok(update.indexOf('codeTaskManifestResolvePath') < update.indexOf('codeClaimState('));
});

test('TASK-MANIFEST-05 uses the user/project Durable Object as the atomic immutable authority', async () => {
  const create = between('async function codeTaskManifestCreate(', 'async function codeTaskManifestLoad(');
  const load = between('async function codeTaskManifestLoad(', 'async function codeVerifyStart(');
  assert.ok(create.includes('codeClaimCall(env,user,repo,"task-manifest-create"'));
  assert.ok(load.includes('"task-manifest-get"'));
  const doSource = between('export class CodeClaimDO {', 'export class CodeRunnerDO {');
  assert.ok(doSource.includes('this.storage.transaction'));
  assert.ok(doSource.includes('action === "task-manifest-create"'));
  assert.ok(doSource.includes('action === "task-manifest-get"'));
});
