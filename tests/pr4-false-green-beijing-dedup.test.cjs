'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const studioSrc = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');
const frontendSrc = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const workerSrc = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, 'Missing start marker: ' + startMarker);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.ok(end > start, 'Missing end marker: ' + endMarker);
  return src.slice(start, end);
}

function makeElement(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(),
    className: '',
    textContent: '',
    children: [],
    dataset: {},
    attributes: {},
    hidden: false,
    open: false,
    listeners: {},
    get childElementCount() { return this.children.length; },
    append(...nodes) {
      for (const n of nodes) {
        if (n == null) continue;
        this.children.push(typeof n === 'string' ? { tagName: '#TEXT', textContent: n, children: [] } : n);
      }
    },
    appendChild(n) { this.append(n); return n; },
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k]; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
    click() { if (this.listeners.click) this.listeners.click({ stopPropagation() {}, preventDefault() {} }); },
    querySelectorAll(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : '';
      const out = [];
      const walk = (node) => {
        if (!node || !Array.isArray(node.children)) return;
        for (const c of node.children) {
          if (cls && String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    allText() {
      let s = this.textContent || '';
      for (const c of (this.children || [])) s += typeof c.allText === 'function' ? c.allText() : (c.textContent || '');
      return s;
    }
  };
}

function loadPipelineSandbox() {
  const host = makeElement('section');
  const start = studioSrc.indexOf('var TASK_PIPELINE_STEPS = [');
  const end = studioSrc.indexOf('\n  function renderPersistedTaskDetail(', start);
  assert.ok(start >= 0 && end > start, 'pipeline block must exist in studio.js');
  const ctx = {
    document: {
      getElementById: (id) => (id === 'runner-terminal-pipeline' ? host : null),
      createElement: makeElement,
      createTextNode: (s) => Object.assign(makeElement('#TEXT'), { textContent: String(s) })
    },
    String, Number, Array, Object, Set, Map, Date, Intl, RegExp, Math, JSON
  };
  vm.runInNewContext(
    studioSrc.slice(start, end) +
      '\nglobalThis.build = buildTaskPipeline; globalThis.render = renderTaskPipeline; globalThis.shortEventTime = shortEventTime;',
    ctx
  );
  return { ...ctx, host };
}

test('PR4-SAMPLE-0844D299-01: empty branch + no PR + create_branch completed MUST NOT go all-green or awaiting_approval', () => {
  const { build, render, host } = loadPipelineSandbox();
  const baseSha = '35d6150ea7b98e9c06f2307d3e6a5fabac6d52bd';
  const sampleTask = {
    task_id: 'task-0844d299-a2bd-4e84-8169-e07fbadf5100',
    repo: 'tianxin1300/openmanus-gateway',
    branch: 'code/openmanus-gateway-1797846465553-f4527516fa689d55',
    base_sha: baseSha,
    // create_branch workflows emit commit_sha === base_sha; that MUST NOT count as a file commit
    commit_sha: baseSha,
    head_sha: baseSha,
    operation: 'create_branch',
    status: 'completed',
    conclusion: 'success',
    stage: 'mcp_request_completed',
    relay_run_id: '50773527965',
    relay_run_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/50773527965',
    target_run_id: '50773549786',
    target_run_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/50773549786',
    updated_at: '2026-12-21T09:48:35Z',
    events: [
      { type: 'created', at: '2026-12-21T09:47:49Z' },
      { type: 'mcp_request_attempt_started', at: '2026-12-21T09:47:50Z' },
      { type: 'branch_created_idempotent', at: '2026-12-21T09:48:35Z', branch: 'code/openmanus-gateway-1797846465553-f4527516fa689d55' },
      { type: 'mcp_request_reconciled', stage: 'mcp_request_completed', status: 'completed', operation: 'create_branch', at: '2026-12-21T09:48:35Z' }
    ]
  };

  const pipe = build(sampleTask);
  assert.notEqual(pipe.overallStatus, 'success', 'empty branch must NEVER report overall success');
  assert.notEqual(pipe.overallStatus, 'awaiting_approval', 'task without PR must NEVER enter awaiting_approval');
  assert.equal(pipe.overallStatus, 'running');
  assert.equal(pipe.steps[0].status, 'success'); // 任务创建
  assert.equal(pipe.steps[1].status, 'success'); // 排队
  assert.equal(pipe.steps[2].status, 'success'); // 建分支
  assert.notEqual(pipe.steps[3].status, 'success', '写文件提交 without distinct commit must NOT be green');
  assert.equal(pipe.steps[4].status, 'pending', 'Dispatch 验证 without verify event must stay pending');
  assert.equal(pipe.steps[5].status, 'pending', 'Diff 与 SHA 核对 without diff must stay pending');
  assert.equal(pipe.steps[6].status, 'pending', '创建 PR without PR must stay pending');
  assert.equal(pipe.steps[7].status, 'pending', 'awaiting_approval without PR must stay pending');

  // Also test even if backend falsely sends awaiting_approval without PR
  const forcedApprovalNoPr = build({ ...sampleTask, status: 'awaiting_approval', stage: 'awaiting_approval' });
  assert.equal(forcedApprovalNoPr.overallStatus, 'running');
  assert.equal(forcedApprovalNoPr.steps[7].status, 'pending');

  render(sampleTask);
  const badge = host.querySelectorAll('.rt-pipe-badge')[0];
  assert.equal(badge.textContent, '进行中');

  // Verify dispatchReceiptOverallStatus also refuses false-green / false-approval
  const receiptHelper = extractSlice(frontendSrc, 'function normalizeDispatchReceiptStatus(', '\nfunction formatBeijingTime(');
  const rCtx = { String };
  vm.runInNewContext(receiptHelper + '\nglobalThis.overall = dispatchReceiptOverallStatus;', rCtx);
  assert.equal(
    rCtx.overall({ status: 'completed', conclusion: 'success', task_status: 'running', operation: 'create_branch', stage: 'branch_created', needs_resume: true }, 'running'),
    'running'
  );
  assert.equal(
    rCtx.overall({ status: 'awaiting_approval', pr_number: '', pr_url: '' }, 'running'),
    'running'
  );
});

test('PR4-STRICT-EVIDENCE-01: no blind backfilling for steps lacking their own events/evidence', () => {
  const { build } = loadPipelineSandbox();
  // Stage claims diff_ready, commit_sha differs from base_sha, but queued (1) and dispatch_verify (4) have NO events
  const baseSha = 'a'.repeat(40);
  const headSha = 'b'.repeat(40);
  const partial = build({
    task_id: 'task-no-backfill-001',
    repo: 'tianxin1300/openmanus-gateway',
    branch: 'code/openmanus-gateway-1797850000002-1111222233334444',
    base_sha: baseSha,
    commit_sha: headSha,
    diff_base_sha: baseSha,
    diff_head_sha: headSha,
    status: 'running',
    stage: 'diff_ready',
    created_at: '2026-12-21T08:00:00Z',
    events: [
      { type: 'created', at: '2026-12-21T08:00:00Z' },
      { type: 'branch_created', at: '2026-12-21T08:01:00Z' },
      { type: 'patch_file_completed', at: '2026-12-21T08:02:00Z' },
      { type: 'diff_ready', at: '2026-12-21T08:03:00Z' }
    ]
  });
  assert.equal(partial.steps[0].status, 'success');
  assert.equal(partial.steps[1].status, 'pending', 'queued step without queued event must NOT be backfilled');
  assert.equal(partial.steps[2].status, 'success');
  assert.equal(partial.steps[3].status, 'success');
  assert.equal(partial.steps[4].status, 'pending', 'dispatch_verify without verify event must NOT be backfilled');
  assert.equal(partial.steps[5].status, 'success');
  assert.equal(partial.steps[7].status, 'pending');
});

test('PR4-BEIJING-TIME-01: UTC ISO timestamps are converted to Beijing Time (Asia/Shanghai, UTC+8)', () => {
  const { shortEventTime } = loadPipelineSandbox();
  assert.equal(shortEventTime('2026-12-21T09:48:35Z'), '17:48:35');
  assert.equal(shortEventTime('2026-12-21T23:15:09.123Z'), '07:15:09');

  const timeSlice = extractSlice(frontendSrc, 'function formatBeijingTime(', '\nfunction normalizeTaskEvidence(');
  const ctx = { Date, Intl, Number, String };
  vm.runInNewContext(timeSlice + '\nglobalThis.fmt = formatBeijingTime;', ctx);
  assert.equal(ctx.fmt('2026-12-21T09:48:35Z', true), '17:48:35');
  assert.equal(ctx.fmt('2026-12-21T09:48:35Z', false), '17:48');
});

test('PR4-DEDUP-COLLAPSE-01: task_evidence events deduplicate cleanly and details default to collapsed', () => {
  const uiCode = extractSlice(frontendSrc, 'function formatBeijingTime(', '\nfunction bubble(m) {');
  const doc = { createElement: makeElement, createTextNode: (s) => Object.assign(makeElement('#TEXT'), { textContent: String(s) }) };
  const sandbox = {
    document: doc,
    GATEWAY: 'https://gateway.example',
    taskRepo: () => 'tianxin1300/openmanus-gateway',
    syncRunnerTerminalDots: () => {},
    save: () => {},
    chats: [],
    window: { omStudio: { openTerminal: () => {} } },
    authFetch: async () => ({ ok: true, json: async () => ({ ok: false }) }),
    setTimeout, clearTimeout, Date, Intl, Math, Number, String, Array, Map, Set, Object, JSON, encodeURIComponent
  };
  vm.runInNewContext(uiCode + '\nglobalThis.api = { createTaskStatusUI, summarizeTaskStatus };', sandbox);

  const taskState = {
    task_id: 'task-dedup-001',
    state: 'done',
    summary: '任务完成',
    events: [
      { status: 'task_created', label: '任务已创建', time: '17:47:49' },
      { status: 'task_evidence', label: '已获取系统持久化任务证据', time: '17:47:50' },
      { status: 'task_evidence', label: '已获取系统持久化任务证据', time: '17:48:00' },
      { status: 'task_evidence', label: '已获取系统持久化任务证据', time: '17:48:35' },
      { status: 'task_done', label: '任务完成', time: '17:48:36' }
    ]
  };
  const summary = sandbox.api.summarizeTaskStatus(taskState);
  const evMilestones = summary.milestones.filter((m) => m.status === 'task_evidence');
  assert.equal(evMilestones.length, 1, 'summarizeTaskStatus must collapse duplicate task_evidence milestones to 1');
  assert.equal(evMilestones[0].time, '17:48:35');

  const ui = sandbox.api.createTaskStatusUI({ role: 'assistant', task_id: 'task-dedup-001', _liveSessionTask: true, taskStatus: taskState });
  assert.equal(taskState.expanded, false);
  assert.equal(ui.root.querySelectorAll('.task-live-milestones')[0].hidden, true);
  assert.equal(ui.root.querySelectorAll('.task-live-events')[0].hidden, true);

  // Verify onTaskEvent in-place task_evidence update & default collapsed when !hasServerDone
  assert.match(frontendSrc, /const prevEvIdx = taskStatus\.events\.findIndex\(item => item && item\.status === "task_evidence"\)/);
  assert.doesNotMatch(frontendSrc, /if \(!hasServerDone\) \{\s*taskStatus\.expanded = true;/);
  assert.match(workerSrc, /let lastTaskEvidenceSig = "";/);
});

test('PR4-BACKEND-GUARDS-01: /api/code/mcp/status distinguishes create_branch and /api/code/tasks/resume requires real PR before awaiting_approval', () => {
  const statusRoute = extractSlice(workerSrc, 'if (path === "/api/code/mcp/status"', 'if (path === "/api/code/mcp/cancel"');
  assert.match(statusRoute, /isCreateBranchOp = mcpOp === "create_branch"/);
  assert.match(statusRoute, /task_status: nextTaskStatus,\s*task_stage: nextStage/);
  assert.match(statusRoute, /\? "branch_created"/);

  const resumeRoute = extractSlice(workerSrc, 'async function codeTaskResumeDrive(', 'async function codeTaskAutoResumeFromRunner(');
  assert.match(resumeRoute, /const hasRealCommit = \/\^\[0-9a-f\]\{40\}\$\/i\.test\(commitSha\) && \(!baseSha \|\| commitSha\.toLowerCase\(\) !== baseSha\.toLowerCase\(\)\)/);
  assert.match(resumeRoute, /const hasRealPr = !!\(enriched\.pr_number && enriched\.pr_url/);
  assert.match(resumeRoute, /stage: "patch_file_completed"/);
  assert.match(resumeRoute, /needs_pr: true, awaiting_approval: false, status: "running"/);
});
