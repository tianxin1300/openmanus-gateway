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
  assert.ok(manifest.exit_checks.includes('verification_before_acceptance'));
  assert.equal(h.codeTaskManifestNormalize('task-12345678', 'owner/repo', {
    objective: 'x', allowed_paths: ['src/a.js'], exit_checks: ['invented_check']
  }), null, 'undefined exit checks must fail closed');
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

test('TASK-MANIFEST-06 serializes concurrent manifest creation and rejects task scope mutation', async () => {
  const source = between('export class CodeClaimDO {', 'export class CodeRunnerDO {').replace(/^export class CodeClaimDO/m, 'class CodeClaimDO');
  const sandbox = { Response, URL, JSON, String, Number, Date, Array, Object, Set, Math, console };
  vm.runInNewContext(source + '\nglobalThis.Subject = CodeClaimDO;', sandbox);
  const values = new Map();
  let transactionTail = Promise.resolve();
  const storage = {
    get: async key => values.get(key),
    put: async (key, value) => values.set(key, value),
    delete: async key => values.delete(key),
    setAlarm: async () => {},
    transaction: async callback => {
      const run = transactionTail.then(() => callback({
        get: async key => values.get(key),
        put: async (key, value) => values.set(key, value)
      }));
      transactionTail = run.then(() => undefined, () => undefined);
      return run;
    }
  };
  const instance = new sandbox.Subject({ storage }, {});
  const manifest = {
    schema_version: 1, task_id: 'task-12345678', repo: 'owner/repo',
    project: 'repo', base_ref: 'main', objective: 'fix one issue',
    allowed_paths: ['src/a.js'], expected_outputs: ['reviewable_change'],
    exit_checks: ['all_edits_within_allowed_paths']
  };
  const request = value => new Request('https://code-claims/task-manifest-create', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo: 'owner/repo', task_id: manifest.task_id, manifest: value })
  });
  const [first, second] = await Promise.all([instance.fetch(request(manifest)), instance.fetch(request(manifest))]);
  const results = await Promise.all([first.json(), second.json()]);
  assert.ok(results.every(result => result.ok));
  assert.equal(results.filter(result => result.existing === false).length, 1);
  const changed = { ...manifest, objective: 'expand scope' };
  const conflict = await instance.fetch(request(changed));
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).ok, false);
  const loaded = await instance.fetch(new Request('https://code-claims/task-manifest-get', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo: 'owner/repo', task_id: manifest.task_id })
  }));
  assert.equal(loaded.status, 200);
  assert.equal((await loaded.json()).manifest.objective, 'fix one issue');
});

test('TASK-MANIFEST-07 manual workbench create, save, reject and merge all enforce the same manifest', () => {
  const create = between('async function codeWorkbenchBranchCreateUnlocked(', 'async function codeWorkbenchBranchCreate(');
  const save = between('async function codeWorkbenchBranchSaveFileUnlocked(', 'async function codeWorkbenchBranchSaveFile(');
  const reject = between('async function codeWorkbenchBranchRejectFileUnlocked(', 'async function codeWorkbenchBranchRejectFile(');
  const merge = between('async function codeWorkbenchBranchMergeUnlocked(', 'async function codeWorkbenchBranchMerge(');
  assert.ok(create.includes('codeWorkbenchEnsureManifest('));
  assert.ok(save.includes('codeTaskManifestLoad(') && save.includes('codeTaskManifestResolvePath('));
  assert.ok(reject.includes('codeTaskManifestLoad(') && reject.includes('codeTaskManifestResolvePath('));
  assert.ok(merge.includes('codeTaskManifestLoad(') && merge.includes('codeTaskManifestResolvePath('));
  assert.ok(merge.includes('verification_before_acceptance'));
  assert.ok(merge.includes('preview_ready_before_merge'));
  assert.ok(merge.includes('accepted_paths_reviewed'));
  assert.ok(merge.includes('run.head_sha') && merge.includes('===expectedHeadSha'));
  assert.ok(merge.includes('preview_head_sha===expectedHeadSha'));
  const previewRefresh = between('async function codeWorkbenchPagesPreviewRefresh(', 'function codeTempPreview(');
  assert.ok(previewRefresh.includes('record.preview_head_sha = String(run.head_sha || "")'));
  assert.ok(previewRefresh.includes('record.preview_requested_head_sha'));
  const confirm = between('async function codeConfirm(', 'async function codeChatEntry(');
  assert.ok(confirm.includes('codeTaskManifestLoad('));
  assert.ok(confirm.includes('verification_before_acceptance'));
  assert.ok(confirm.includes('preview_ready_before_merge'));
  assert.ok(confirm.includes('codeWorkbenchPagesPreviewRefresh'));
  assert.ok(confirm.includes('verifyCurrentBranchHead'));
  const project = between('async function codeProject(', 'async function codeConfirm(');
  assert.ok(project.includes('"preview_ready_before_merge"'));
});
