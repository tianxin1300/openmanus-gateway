'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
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

test('TASK-MANIFEST-05: manifest schema rejects missing version, unknown fields and wrong field types', () => {
  const decl = worker.match(/^const codePathOk = .*;$/m)[0];
  const helpers = functionSource('codeTaskManifestNormalize', 'function codeTaskMatches(');
  const box = run(decl + '\n' + helpers + '\nglobalThis.norm=codeTaskManifestNormalize;', {
    codeVerifyRef: v => v === 'main' ? 'main' : '', codePathProtected: p => p === '.env'
  });
  assert.equal(box.norm({ ...manifest, version: undefined }), null);
  assert.equal(box.norm({ ...manifest, version: '1' }), null);
  assert.equal(box.norm({ ...manifest, allowed_paths: [] }), null);
  assert.equal(box.norm({ ...manifest, exit_checks: [] }), null);
  assert.equal(box.norm({ ...manifest, extra_field: true }), null);
  assert.equal(box.norm({ ...manifest, objective: 42 }), null);
  assert.equal(box.norm({ ...manifest, allowed_paths: ['worker.js', 7] }), null);
  assert.equal(box.norm({ ...manifest, expected_outputs: ['ok', 7] }), null);
  assert.equal(box.norm({ ...manifest, exit_checks: ['ok', false] }), null);
  assert.equal(box.norm({ ...manifest, created_at: 'not-a-date' }), null);
  assert.ok(box.norm({ ...manifest, created_at: '2026-12-02T00:00:00.000Z' }));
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
  assert.ok(check < body.indexOf('codeGetFile(env, repo, path, branch, user)'));
  assert.ok(check < body.indexOf('codeMcpCall(env, user, repo, taskId, "update_file"'));
});


test('TASK-MANIFEST-06: AI code branch creation and each staged file write pass the unified server policy first', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('\nasync function codeChatEntry', start);
  assert.ok(start >= 0 && end > start, 'codeProject source boundary exists');
  const body = worker.slice(start, end);
  const createPolicy = body.indexOf('operation: "workbench.branch.create"');
  const branchCreate = body.indexOf('codeCreateTempBranch(');
  assert.ok(createPolicy >= 0 && createPolicy < branchCreate, 'branch-create policy must run before GitHub branch creation');
  const checkpoint = body.indexOf('checkpointRecord = await codeTaskRecord');
  const writePolicy = body.indexOf('operation: "workbench.branch.save_file"');
  const relayWrite = body.indexOf('codeMcpCall(env, user, proj.repo, taskId, "dispatch_workflow"');
  const fallbackWrite = body.indexOf('codeUpdateFile(env, proj.repo, path, final.out[path]');
  assert.ok(checkpoint >= 0 && checkpoint < writePolicy && writePolicy < relayWrite, 'persisted checkpoint and per-file policy must precede patch_file Relay writes');
  assert.ok(fallbackWrite > writePolicy, 'new-file/CRLF update_file fallback must also remain behind the same server policy');
  assert.match(body, /taskRecord: checkpointRecord, manifest: taskManifest, paths: \[path\]/);
});
