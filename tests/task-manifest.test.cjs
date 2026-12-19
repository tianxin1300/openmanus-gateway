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
  const diagnostic = {};
  const changed = await box.codeTaskRecord(env,'u','owner/repo','task-12345678',{task_manifest:{...manifest,objective:'篡改目标'}}, diagnostic);
  assert.equal(changed, null);
  assert.equal(diagnostic.reason, 'manifest_conflict');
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


test('TASK-MANIFEST-07: failed manifest persistence has a stable rejection reason and terminalizes the attempt', async () => {
  const decl = worker.match(/^const CODE_TASK_ID_RE = .*;$/m)[0];
  const code = functionSource('codeTaskRecord', 'async function codeTaskCheckpointSnapshot(');
  const box = run(decl + '\n' + code, {
    codeTaskId: v => /^task-[a-z0-9-]{8,}$/i.test(String(v || '')) ? String(v) : '',
    codeTaskKey: (u,r,id) => 'task:'+u+':'+r+':'+id, codeRepoOk: () => true,
    codeTaskManifestNormalize: v => v && v.objective && Array.isArray(v.allowed_paths) && v.allowed_paths.length ? { version:1, objective:v.objective, base_ref:'main', allowed_paths:[...v.allowed_paths].sort(), expected_outputs:v.expected_outputs, exit_checks:v.exit_checks } : null,
    codeVerifyRef: () => 'main', codePathOk: () => true, codePathProtected: () => false,
    codeTaskId: v => /^task-[a-z0-9-]{8,}$/i.test(String(v || '')) ? String(v) : '',
    rand: () => 'test'
  });
  const values = new Map(), key = 'task:u:owner/repo:task-12345678';
  const existing = { task_id:'task-12345678', owner_user:'u', repo:'owner/repo', status:'running', stage:'ai_generating',
    task_manifest:{...manifest, objective:'旧任务范围'} };
  values.set(key, existing);
  const KV = { async get(k) { return values.get(k) || null; }, async put(k,v) { values.set(k, JSON.parse(v)); } };
  const diagnostic = {};
  const rejected = await box.codeTaskRecord({KV},'u','owner/repo','task-12345678',{task_manifest:manifest},diagnostic);
  assert.equal(rejected, null);
  assert.equal(diagnostic.reason, 'manifest_conflict');
  const terminal = await box.codeTaskRecord({KV},'u','owner/repo','task-12345678',{
    status:'failed', stage:'manifest_persist_failed', error_code:diagnostic.reason,
    event:{type:'task_manifest_persist_failed',reason:diagnostic.reason}
  });
  assert.equal(terminal.status,'failed');
  assert.equal(terminal.stage,'manifest_persist_failed');
  assert.equal(terminal.error_code,'manifest_conflict');
  assert.equal(terminal.task_manifest.objective,'旧任务范围');
});

test('TASK-MANIFEST-08: same task retry forks a new attempt after a failed attempt', () => {
  const start = worker.indexOf('async function codeChatEntry(');
  const end = worker.indexOf('\n// 前端带 stream:true', start);
  const body = worker.slice(start,end);
  assert.match(body, /priorStatus.*failed.*failure.*completed.*discarded.*cancelled/s);
  assert.match(body, /parentTaskId = parentTaskId \|\| taskId/);
  assert.match(body, /taskId = codeNewTaskId\(\)/);
  assert.match(body, /task_id_active_conflict/);
});

test('TASK-MANIFEST-10: every failed Code Mode attempt is persisted as terminal before returning', () => {
  const start = worker.indexOf('async function codeChatEntry(');
  const end = worker.indexOf('\n// 前端带 stream:true', start);
  const body = worker.slice(start, end);
  assert.match(body, /const result = await codeProject/);
  assert.match(body, /if \(!result \|\| result\.ok !== true\)/);
  assert.match(body, /status: "failed", stage: reason, error_code: reason/);
  assert.match(body, /type: "task_failed"/);
  assert.match(body, /task_id: codeTaskId\(result\.task_id\) \|\| taskId/);
});
test('TASK-MANIFEST-09: streaming Code Mode failure emits a failed terminal instead of task_done', () => {
  const start = worker.indexOf('if (codeForced || codeIn || codeKind) {');
  const end = worker.indexOf('// v94：口令', start);
  const body = worker.slice(start,end);
  assert.match(body, /task_id: apiTaskId/);
  assert.match(body, /if \(cr\.ok === false\) \{ apiOutcome = "failed"; apiFailureCode = String\(cr\.error_code/);
  const terminal = worker.slice(worker.indexOf('const terminalType = apiOutcome'), worker.indexOf('await writer.close()', worker.indexOf('const terminalType = apiOutcome')));
  assert.match(terminal, /apiOutcome === "completed".*task_done/s);
  assert.match(terminal, /task_failed/);
});


test('TASK-MANIFEST-11: the exact live Workbench request survives Markdown escaping and the objective limit', () => {
  const livePrompt = [
    "执行一次真实 Workbench 端到端验收。\\",
    "\\",
    "1\\. 创建本次任务唯一 task_id，并在 AI 修改文件、Workbench dispatch、Runner 执行、终端日志、Diff、SHA 校验和任务详情中保持同一个 task_id。\\",
    "2\\. 在独立 code/* 任务分支中新增文件：\\",
    "&#x20;  docs/acceptance/task-sha-live-trial.md\\",
    "&#x20;  文件内容写明本次真实验收目标、task_id 和各阶段证据字段。\\",
    "3\\. 使用正式 Workbench dispatch 流程执行仓库验证，不使用模拟日志或伪造 Runner 结果。\\",
    "4\\. 终端必须展示真实 Runner 日志和执行结果。\\",
    "5\\. 生成真实 Diff，核对 Diff HEAD SHA 与 Runner execution SHA 完全一致。\\",
    "6\\. 展示任务详情恢复结果、分支、commit SHA、Diff base/head SHA、execution SHA、PR HEAD SHA。\\",
    "7\\. 创建或进入待审批状态，最终停在 awaiting_approval。"
  ].join("\n");
  const decl = worker.match(/^const codePathOk = .*;$/m)[0];
  const helpers = functionSource('codeTaskManifestNormalize', 'function codeTaskMatches(');
  const box = run(decl + '\n' + helpers + '\nglobalThis.norm=codeTaskManifestNormalize;', {
    codeVerifyRef: value => value === 'main' ? 'main' : '',
    codePathProtected: value => value === '.env'
  });
  const normalizedObjective = livePrompt.replace(/\s+/g, ' ').trim();
  assert.equal(normalizedObjective.length, 506, 'fixture preserves the exact Markdown-escaped user request');
  const result = box.norm({
    version: 1,
    objective: livePrompt,
    base_ref: 'main',
    allowed_paths: ['docs/acceptance/task-sha-live-trial.md'],
    expected_outputs: ['仅修改任务允许路径内的文件，并在临时分支生成可审查改动'],
    exit_checks: ['所有修改路径均属于 allowed_paths', '每个 SEARCH 原文必须精确匹配基线文件', '临时分支文件检查点必须先于写入持久化', '自动验证工作流必须针对本任务临时分支运行']
  });
  assert.ok(result, 'exact live request must produce a valid immutable manifest');
  assert.equal(result.objective.length, 506);
  assert.deepEqual(Array.from(result.allowed_paths), ['docs/acceptance/task-sha-live-trial.md']);
});
