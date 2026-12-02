'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
const manifest = { version: 1, objective: '修复任务范围', base_ref: 'main', allowed_paths: ['worker.js', 'tests/a.test.cjs'], expected_outputs: ['仅修改范围内文件'], exit_checks: ['测试通过', '路径不越界'] };
function functionSource(name, endMarker) {
  const start = Math.max(0, worker.lastIndexOf('\nasync ', worker.indexOf('function ' + name + '('))) || worker.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'function exists: ' + name);
  const end = worker.indexOf(endMarker, start);
  assert.ok(end > start, 'end marker exists: ' + endMarker);
  return worker.slice(start, end);
}
function run(source, globals) { const box = { Date, Set, JSON, Object, Array, String, Number, RegExp, ...globals }; vm.runInNewContext(source, box); return box; }

test('TASK-MANIFEST-01: schema rejects empty, protected, duplicate and malformed scope', () => {
  const decl = worker.match(/^const codePathOk = .*;$/m)[0];
  const helpers = functionSource('codeTaskManifestNormalize', 'function codeTaskMatches(');
  const box = run(decl + '\n' + helpers + '\nglobalThis.norm=codeTaskManifestNormalize; globalThis.allow=codeTaskManifestAllowsPath;', {
    codeVerifyRef: v => v === 'main' ? 'main' : '', codePathProtected: p => p === '.env'
  });
  assert.equal(box.norm(manifest).allowed_paths.length, 2);
  assert.equal(box.norm({ ...manifest, allowed_paths: [] }), null);
  assert.equal(box.norm({ ...manifest, allowed_paths: ['worker.js', 'worker.js'] }), null);
  assert.equal(box.norm({ ...manifest, allowed_paths: ['.env'] }), null);
  assert.equal(box.allow(manifest, 'worker.js'), true);
  assert.equal(box.allow(manifest, 'secrets.txt'), false);
});

test('TASK-MANIFEST-02: manifest is immutable after durable creation', async () => {
  const decl = worker.match(/^const CODE_TASK_ID_RE = .*;$/m)[0];
  const code = functionSource('codeTaskRecord', 'async function codeTaskCheckpointSnapshot(');
  const box = run(decl + '\n' + code, {
    codeTaskId: v => /^task-[a-z0-9-]{8,}$/i.test(String(v || '')) ? String(v) : '',
    codeTaskKey: (u,r,id) => 'task:'+u+':'+r+':'+id, codeRepoOk: () => true,
    codeTaskManifestNormalize: v => v && v.objective && Array.isArray(v.allowed_paths) && v.allowed_paths.length ? { version:1, objective:v.objective, base_ref:'main', allowed_paths:[...v.allowed_paths].sort(), expected_outputs:v.expected_outputs, exit_checks:v.exit_checks } : null,
    codeVerifyRef: () => 'main', codePathOk: () => true, codePathProtected: () => false
  });
  const values = new Map(), KV = { async get(k) { return values.get(k) || null; }, async put(k,v) { values.set(k, JSON.parse(v)); } };
  const env = { KV }, first = await box.codeTaskRecord(env,'u','owner/repo','task-12345678',{task_manifest:manifest,execution_mode:'ai_code'});
  assert.ok(first.task_manifest);
  const changed = await box.codeTaskRecord(env,'u','owner/repo','task-12345678',{task_manifest:{...manifest,objective:'篡改目标'}});
  assert.equal(changed, null);
  assert.equal(values.get('task:u:owner/repo:task-12345678').task_manifest.objective, '修复任务范围');
});

test('TASK-MANIFEST-03: AI manifest is locked before the first model call', () => {
  const a = worker.indexOf('async function codeProject('), b = worker.indexOf('function codeSearchEvidenceKey', a), body = worker.slice(a,b);
  assert.ok(body.indexOf('task_manifest: taskManifest') < body.indexOf('const r = await codeLLM'), 'manifest persisted before model');
  assert.ok(body.includes('execution_mode: "ai_code"'));
});

test('TASK-MANIFEST-04: out-of-scope Workbench save is denied before GitHub file access', () => {
  const a = worker.indexOf('async function codeWorkbenchBranchSaveFileUnlocked('), b = worker.indexOf('async function codeWorkbenchBranchSaveFile(',a), body = worker.slice(a,b);
  const check = body.indexOf('codeTaskManifestAllowsPath(taskRecord.task_manifest, path)');
  assert.ok(check >= 0);
  assert.ok(check < body.indexOf('codeGetFile(env, repo, path, branch)'));
  assert.ok(check < body.indexOf('codeUpdateFile(env, repo, path'));
});
test('TASK-MANIFEST-05: manual Workbench branch creation requires a normalized immutable manifest', () => {
  const a = worker.indexOf('async function codeWorkbenchBranchCreateUnlocked(');
  const b = worker.indexOf('async function codeWorkbenchBranchCreate(', a);
  const body = worker.slice(a, b);
  assert.ok(body.indexOf('codeTaskManifestNormalize(body.task_manifest)') < body.indexOf('codeCreateTempBranch('));
  assert.ok(body.includes('taskManifest.base_ref !== base'));
  assert.ok(body.includes('task_manifest: taskManifest'));
  assert.ok(body.includes('execution_mode: "workbench"'));
  assert.ok(body.includes('existingTask.task_manifest'));
  assert.ok(body.includes('manifest_conflict'));
});

test('TASK-MANIFEST-06: manual Workbench save and reject paths fail closed outside locked scope', () => {
  const a = worker.indexOf('async function codeWorkbenchBranchSaveFileUnlocked(');
  const b = worker.indexOf('async function codeWorkbenchBranchSaveFile(', a);
  assert.ok(worker.slice(a, b).includes('!taskRecord || !taskRecord.task_manifest || !codeTaskManifestAllowsPath'));
  const r = worker.indexOf('async function codeWorkbenchBranchRejectFileUnlocked(');
  const e = worker.indexOf('async function codeWorkbenchBranchRejectFile(', r);
  assert.ok(worker.slice(r, e).includes('paths.some(target => !codeTaskManifestAllowsPath'));
  const m = worker.indexOf('async function codeWorkbenchBranchMergeUnlocked(');
  const me = worker.indexOf('async function codeWorkbenchBranchMerge(', m);
  const merge = worker.slice(m, me);
  assert.ok(merge.includes('!taskRecord || !taskRecord.task_manifest'));
  assert.ok(merge.includes('!codeTaskManifestAllowsPath(taskManifest, candidate)'));
});

test('TASK-MANIFEST-07: manual Workbench UI captures objective and explicit paths before branch creation', () => {
  const a = frontend.indexOf('async function ensureWorkbenchBranch()');
  const b = frontend.indexOf('function workbenchLanguage(', a);
  const body = frontend.slice(a, b);
  assert.ok(body.indexOf('prompt("请描述本次 Workbench 任务目标') < body.indexOf('/api/code/branch/create'));
  assert.ok(body.includes('allowed_paths: allowedPaths'));
  assert.ok(body.includes('task_manifest: taskManifest'));
  assert.ok(body.includes('当前临时分支没有任务范围清单'));
});
