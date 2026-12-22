'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'frontend/index.html'), 'utf8');
const studioSrc = fs.readFileSync(path.join(ROOT, 'frontend/studio.js'), 'utf8');
const evidenceSrc = fs.readFileSync(path.join(ROOT, 'frontend/task-evidence.js'), 'utf8');

function createMockStorage() {
  const map = new Map();
  const storage = {
    async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined; },
    async put(key, val) { map.set(key, structuredClone(val)); },
    async delete(key) { map.delete(key); },
    async setAlarm() {},
    async deleteAlarm() {},
    async transaction(fn) { return fn(storage); }
  };
  return storage;
}

function loadCodeRunnerDO() {
  const start = workerSrc.indexOf('export class CodeRunnerDO');
  assert.ok(start > 0, 'CodeRunnerDO class must exist in worker.js');
  const end = workerSrc.indexOf('export default WORKER_DEFAULT', start);
  const clsSrc = workerSrc.slice(start, end).replace('export class CodeRunnerDO', 'class CodeRunnerDO');
  return new Function('codeTaskPhase', clsSrc + '; return CodeRunnerDO;')(() => 'queued');
}

test('AUDIT-01: CodeRunnerDO enforces terminal/cancel irreversibility and version CAS', async () => {
  const CodeRunnerDO = loadCodeRunnerDO();
  const storage = createMockStorage();
  const doInst = new CodeRunnerDO({ storage }, {});

  const call = async (action, body) => {
    const res = await doInst.fetch(new Request('https://runner/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }));
    return { status: res.status, data: await res.json() };
  };

  // Initial transition to running / verify_pending
  const r1 = await call('task-state-transition', { task_id: 't1', status: 'running', stage: 'verify_pending' });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.version, 1);

  // Stale CAS fails with 409
  const badCas = await call('task-state-transition', { task_id: 't1', expected_version: 0, status: 'completed' });
  assert.equal(badCas.status, 409);
  assert.equal(badCas.data.error_code, 'version_conflict');

  // Cancel intent recorded atomically
  const rCancel = await call('task-state-transition', { task_id: 't1', status: 'cancelled', stage: 'task_cancelled', cancel_requested: true });
  assert.equal(rCancel.data.state.cancel_requested, true);
  assert.equal(rCancel.data.state.status, 'cancelled');

  // Subsequent stale running/completed/awaiting_approval cannot revert cancelled
  const rRevert = await call('task-state-transition', { task_id: 't1', status: 'completed', stage: 'mcp_request_completed' });
  assert.equal(rRevert.data.transition_clamped, true);
  assert.equal(rRevert.data.reason, 'terminal_cancelled_immutable');
  assert.equal(rRevert.data.state.status, 'cancelled');
  assert.equal(rRevert.data.state.cancel_requested, true);

  // Separate task: awaiting_approval with verified PR cannot be downgraded
  const storage2 = createMockStorage();
  const doInst2 = new CodeRunnerDO({ storage: storage2 }, {});
  const call2 = async (action, body) => (await doInst2.fetch(new Request('https://runner/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
  }))).json();
  await call2('task-state-transition', {
    task_id: 't2', status: 'awaiting_approval', stage: 'awaiting_approval',
    pr_number: 2384, pr_url: 'https://github.com/tianxin1300/openmanus-gateway/pull/2384'
  });
  const clampedPr = await call2('task-state-transition', { task_id: 't2', status: 'completed', stage: 'mcp_request_completed' });
  assert.equal(clampedPr.transition_clamped, true);
  assert.equal(clampedPr.reason, 'awaiting_approval_immutable');
  assert.equal(clampedPr.state.status, 'awaiting_approval');
});

test('AUDIT-02: CodeRunnerDO atomic task resume lock prevents concurrent acquisition', async () => {
  const CodeRunnerDO = loadCodeRunnerDO();
  const storage = createMockStorage();
  const doInst = new CodeRunnerDO({ storage }, {});
  const call = async (action, body) => {
    const res = await doInst.fetch(new Request('https://runner/' + action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    }));
    return { status: res.status, data: await res.json() };
  };

  const first = await call('task-lock-claim', { task_id: 't-race', token: 'tok-a', ttl_ms: 60000 });
  assert.equal(first.status, 200);
  assert.equal(first.data.acquired, true);

  const second = await call('task-lock-claim', { task_id: 't-race', token: 'tok-b', ttl_ms: 60000 });
  assert.equal(second.status, 409);
  assert.equal(second.data.busy, true);

  // Wrong token cannot release
  const badRel = await call('task-lock-release', { task_id: 't-race', token: 'tok-b' });
  assert.equal(badRel.status, 409);

  // Owner releases, next caller acquires
  const rel = await call('task-lock-release', { task_id: 't-race', token: 'tok-a' });
  assert.equal(rel.data.released, true);
  const third = await call('task-lock-claim', { task_id: 't-race', token: 'tok-b', ttl_ms: 60000 });
  assert.equal(third.status, 200);
  assert.equal(third.data.acquired, true);
});

test('AUDIT-03: Runner DO update blocks stale completed/success after cancel_requested', async () => {
  const CodeRunnerDO = loadCodeRunnerDO();
  const storage = createMockStorage();
  const doInst = new CodeRunnerDO({ storage }, {});
  const call = async (action, body) => (await doInst.fetch(new Request('https://runner/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
  }))).json();

  await call('update', {
    kind: 'mcp', request_id: 'mcp-1', owner_user: 'u1', repo: 'o/r', task_id: 't1',
    target_workflow: 'test-project.yml', target_ref: 'code/b', target_request_id: 'mcp-1',
    status: 'cancelling', cancel_requested: true
  });
  const stale = await call('update', { status: 'completed', conclusion: 'success' });
  assert.equal(stale.ok, true);
  assert.equal(stale.runner.status, 'cancelling');
  assert.equal(stale.runner.cancel_requested, true);
});

test('AUDIT-04: Unified resume signal keeps Runner completed + task verify_pending distinct', () => {
  const fnStart = workerSrc.indexOf('function codeComputeUnifiedResumeSignal(');
  const fnEnd = workerSrc.indexOf('function codeBuildStructuredErrorEvidence(');
  assert.ok(fnStart > 0 && fnEnd > fnStart);
  const compute = new Function(workerSrc.slice(fnStart, fnEnd) + '; return codeComputeUnifiedResumeSignal;')();

  // Runner completed + task verify_pending => needs_resume=true, phase=verify
  const pending = compute({ status: 'running', stage: 'verify_pending', resume_state: { phase: 'verify' } }, 'completed', '', false, false);
  assert.deepEqual(pending, { needs_resume: true, resume_phase: 'verify' });

  // Cancelled => never resume
  const cancelled = compute({ status: 'running', stage: 'verify_pending', resume_state: { phase: 'verify' } }, 'completed', '', false, true);
  assert.deepEqual(cancelled, { needs_resume: false, resume_phase: '' });

  // PR already created => never resume
  const prDone = compute({ status: 'awaiting_approval', stage: 'awaiting_approval' }, 'completed', 'create_branch', true, false);
  assert.deepEqual(prDone, { needs_resume: false, resume_phase: '' });
});

test('AUDIT-05: Static closure checks for worker, studio, index, and task-evidence', () => {
  // 1. Worker exposes capability registry and stops swallowing codeTaskRecord failures in codeMcpCall
  assert.match(workerSrc, /path === "\/api\/capabilities"/);
  assert.match(workerSrc, /function fsBuildCapabilityRegistry\(/);
  assert.match(workerSrc, /task_record_persisted: false, task_persist_error:/);
  assert.match(workerSrc, /codeMcpCall_task_record_persist_failed/);
  // 2. Worker exposes watch/jobs/artifacts errors on status path 1
  assert.match(workerSrc, /watch_error: runner\.watch_error \|\| ""/);
  assert.match(workerSrc, /jobs_error: runner\.jobs_error \|\| ""/);
  assert.match(workerSrc, /artifacts_error: runner\.artifacts_error \|\| ""/);
  // 3. Worker supports cancelling pending task after runner already completed
  assert.match(workerSrc, /task_cancelled_after_runner/);
  // 4. Worker guards unverified mutating action claims when no tool step succeeded
  assert.match(workerSrc, /unverified_action_claim: unverifiedActionClaim/);
  // 5. Frontend removes hardcoded legacy run IDs and clarifies wb-push & stop scope
  assert.doesNotMatch(indexSrc, /45809262138/);
  assert.doesNotMatch(indexSrc, /45809265485/);
  assert.doesNotMatch(indexSrc, /status:"task_done",chars:finalChars/);
  assert.match(indexSrc, /status:"reply_finished",chars:finalChars/);
  assert.match(indexSrc, /核验 Diff 与范围后创建待审批 PR（不会直接合并 main）/);
  assert.match(indexSrc, /不会取消后台 GitHub 任务/);
  // 6. Studio surfaces auto-resume failures and distinguishes runner completed vs task running
  assert.doesNotMatch(studioSrc, /\.catch\(function \(\) \{\}\)\s*\.finally\(function \(\) \{ mcpResumeInFlight = false; \}\)/);
  assert.match(studioSrc, /Runner 已完成 · 任务进行中/);
  // 7. task-evidence prefers fresh status fields and logs warnings
  assert.match(evidenceSrc, /const prUrl = safePrUrl\(s\.pr_url \|\| t\.pr_url\)/);
  assert.match(evidenceSrc, /console\.warn\("task-evidence parse failed"/);
});
