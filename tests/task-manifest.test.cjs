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
  assert.ok(check < body.indexOf('codeGetFile(env, repo, path, branch)'));
  assert.ok(check < body.indexOf('codeUpdateFile(env, repo, path'));
});

test('TASK-MANIFEST-06: AI task target files are read only after the server Manifest is persisted and reloaded', async () => {
  const source = functionSource('codeProject', 'async function codeConfirm(');
  const user = 'owner', repo = 'owner/app', taskId = 'task-manifest-0001';
  async function attempt({ failManifest = false } = {}) {
    const state = { manifest: null, targetReads: [], modelCalls: 0 };
    const box = run(source + '\nglobalThis.runProject = codeProject;', {
      codePendingRepo: () => repo,
      codeOwnerGuard: () => '',
      codeTaskId: value => String(value || ''),
      codeNewTaskId: () => taskId,
      codeTaskRecord: async (_env, _user, _repo, id, patch = {}) => {
        if (patch.task_manifest) {
          if (failManifest) return null;
          state.manifest = patch.task_manifest;
        }
        return { task_id: id, ...(state.manifest ? { task_manifest: state.manifest } : {}) };
      },
      codePendingLoad: async () => null,
      codePendingActive: () => false,
      codeFileTree: async () => ({ ok: true, files: ['src/allowed.js'] }),
      codeProjectOverview: async () => ({ ok: true, path: 'PROJECT_CONTEXT.md', repo, ref: 'main', purpose: 'test', fileCount: 1, content: 'safe overview' }),
      codePathProtected: () => false,
      codePathOk: () => true,
      codePushGuard: () => '',
      codeTaskManifestNormalize: value => value && value.version === 1 ? { ...value, allowed_paths: [...value.allowed_paths].sort() } : null,
      codeTaskLoad: async (_env, owner, taskRepo, id) => state.manifest ? { owner_user: owner, repo: taskRepo, task_id: id, task_manifest: state.manifest } : null,
      codeGetFile: async (_env, _repo, path) => {
        if (!state.manifest) throw new Error('target file read before Manifest lock');
        state.targetReads.push(path);
        return { ok: true, exists: true, text: 'const value = 1;', sha: 'base-sha' };
      },
      agentContextBuild: async () => ({ systemPrompt: '' }),
      codeEditRules: () => 'rules',
      codeKeywords: () => [],
      codePick: () => [],
      codeShow: () => 'file excerpt',
      codeParseEdits: () => [],
      codeEditProposalNormalize: () => null,
      codeCut: value => String(value),
      codeLLM: async () => { state.modelCalls++; return { text: 'ASK: confirm the scope', from: 'test-model' }; }
    });
    const env = { KV: { put: async () => {}, get: async () => null }, CODE_CLAIMS: {} };
    const result = await box.runProject(env, user, { names: ['聚合体'], repo, files: ['src/allowed.js'] }, '请修改 src/allowed.js', [], true, taskId, '', {});
    return { result, state };
  }
  const success = await attempt();
  assert.equal(success.result.ask, true);
  assert.deepEqual(success.state.targetReads, ['src/allowed.js']);
  assert.deepEqual(success.state.manifest.allowed_paths, ['src/allowed.js']);
  assert.equal(success.state.modelCalls, 1);
  const denied = await attempt({ failManifest: true });
  assert.equal(denied.result.ok, false);
  assert.deepEqual(denied.state.targetReads, []);
  assert.equal(denied.state.modelCalls, 0);
});

test('TASK-MANIFEST-07: Workbench workflow context rejects out-of-scope file and rename-source diffs before dispatch', async () => {
  const source = functionSource('codeWorkbenchManifestDiffScope', 'const codeTaskKey =');
  const user = 'owner', repo = 'owner/app', taskId = 'task-manifest-0001';
  const branchRecord = { branch: 'code/task', status: 'active', task_id: taskId, baseBranch: 'main', baseCommit: 'base-sha' };
  const taskRecord = {
    owner_user: user, repo, task_id: taskId,
    task_manifest: { version: 1, objective: 'scope', base_ref: 'main', allowed_paths: ['src/allowed.js'], expected_outputs: ['scope'], exit_checks: ['scope'] },
    checkpoint: { version: 1, branch: 'code/task', base_ref: 'main', base_sha: 'base-sha' }
  };
  async function check(files, apiOk = true) {
    const calls = [];
    const box = run(source + '\nglobalThis.context = codeWorkflowContext;', {
      codeRepoOk: () => true,
      codeVerifyRepo: () => repo,
      codeVerifyRef: value => String(value || ''),
      codeWorkbenchBranchKey: () => 'branch-key',
      codeTaskId: value => /^[A-Za-z0-9._:-]{8,120}$/.test(String(value || '')) ? String(value) : '',
      codeTaskMatches: (stored, supplied) => !!stored && !!supplied && String(stored) === String(supplied),
      codeTaskLoad: async () => taskRecord,
      codeTaskManifestNormalize: value => value,
      codePathOk: value => typeof value === 'string' && !!value && !value.startsWith('/') && !value.split('/').includes('..'),
      codePathProtected: value => value === '.env',
      codeGhApi: async (_env, url) => { calls.push(url); return apiOk ? { ok: true, data: { files } } : { ok: false, status: 503, msg: 'compare unavailable' }; }
    });
    const env = { KV: { get: async () => branchRecord } };
    return { result: await box.context(env, user, { repo, ref: branchRecord.branch, task_id: taskId }), calls };
  }
  const outside = await check([{ filename: 'src/outside.js', patch: 'PRIVATE' }]);
  assert.equal(outside.result.ok, false); assert.equal(outside.result.status, 403); assert.equal(outside.result.manifest_violation, true);
  assert.equal(outside.calls.length, 1);
  const rename = await check([{ filename: 'src/allowed.js', previous_filename: 'src/outside.js', patch: 'PRIVATE' }]);
  assert.equal(rename.result.ok, false); assert.ok(rename.result.out_of_scope_paths.includes('src/outside.js'));
  const allowed = await check([{ filename: 'src/allowed.js', patch: 'safe' }]);
  assert.equal(allowed.result.ok, true); assert.equal(allowed.result.task_id, taskId);
  const unavailable = await check([], false);
  assert.equal(unavailable.result.ok, false); assert.equal(unavailable.result.status, 502);
  const truncated = await check(Array.from({ length: 300 }, (_, i) => ({ filename: 'src/allowed.js', patch: String(i) })));
  assert.equal(truncated.result.ok, false); assert.equal(truncated.result.status, 502);
});

test('TASK-MANIFEST-08: Preview checks Manifest diff scope even when a cached preview is ready', async () => {
  const source = functionSource('codeWorkbenchBranchPreviewUnlocked', 'async function codeWorkbenchBranchPreview(');
  const state = { contextCalls: 0, dispatches: 0, kvWrites: 0 };
  const box = run(source + '\nglobalThis.preview = codeWorkbenchBranchPreviewUnlocked;', {
    codePushGuard: () => '',
    codePreviewConfig: () => ({ supported: true }),
    codeWorkbenchBranchCurrent: async () => ({ ok: true, active: true, branch: 'code/task', task_id: 'task-manifest-0001', preview_status: 'ready', preview_url: 'https://preview.invalid' }),
    codeTaskMatches: (stored, supplied) => stored === supplied,
    codeTaskId: value => String(value || ''),
    codeWorkflowContext: async () => { state.contextCalls++; return { ok: false, status: 403, manifest_violation: true }; },
    codeGhApi: async () => { state.dispatches++; return { ok: true }; },
    codeWorkbenchBranchKey: () => 'branch-key'
  });
  const env = { KV: { put: async () => { state.kvWrites++; } } };
  const result = await box.preview(env, 'owner', 'owner/app', 'task-manifest-0001');
  assert.equal(result.ok, false); assert.equal(result.manifest_violation, true);
  assert.equal(state.contextCalls, 1); assert.equal(state.dispatches, 0); assert.equal(state.kvWrites, 0);
});

test('TASK-MANIFEST-09: Verify rechecks task scope after acquiring the runner lock and releases without dispatch on drift', async () => {
  const source = functionSource('codeVerifyStart', 'function codeVerifyRedact(');
  const state = { contextCalls: 0, releases: 0, dispatches: 0, persists: 0 };
  const repo = 'owner/app', ref = 'code/task', taskId = 'task-manifest-0001';
  const box = run(source + '\nglobalThis.verify = codeVerifyStart;', {
    codeOwnerGuard: () => '',
    codeCommandConfirmation: () => true,
    codeWorkflowContext: async () => {
      state.contextCalls++;
      return state.contextCalls === 1
        ? { ok: true, repo, ref, task_id: taskId }
        : { ok: false, status: 403, manifest_violation: true, msg: 'scope changed' };
    },
    codeRunnerLockCall: async (_env, _user, operation) => {
      if (operation === 'release') state.releases++;
      return { ok: true };
    },
    CODE_VERIFY_WORKFLOW: 'verify-project.yml',
    codeGhApi: async () => { state.dispatches++; return { ok: true }; },
    codeVerifyKey: () => 'verify-key',
    codePersistRun: async () => { state.persists++; },
    codeVerifyPreview: () => '',
    codeRunLogKey: () => 'run-log',
    rand: () => '123456'
  });
  const result = await box.verify({ KV: { put: async () => {} } }, 'owner', { repo, ref, task_id: taskId });
  assert.equal(result.ok, false); assert.equal(result.manifest_violation, true);
  assert.equal(state.contextCalls, 2); assert.equal(state.releases, 1);
  assert.equal(state.dispatches, 0); assert.equal(state.persists, 0);
});
