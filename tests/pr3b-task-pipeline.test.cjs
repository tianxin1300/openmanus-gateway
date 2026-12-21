const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const studioSrc = fs.readFileSync(path.join(rootDir, 'frontend/studio.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(rootDir, 'frontend/index.html'), 'utf8');

function loadPipelineSandbox() {
  const makeEl = (tag) => ({
    tagName: String(tag || 'div').toUpperCase(),
    className: '',
    textContent: '',
    hidden: false,
    href: '',
    target: '',
    rel: '',
    type: '',
    dataset: {},
    attrs: {},
    children: [],
    listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    appendChild(c) { this.children.push(c); return c; },
    replaceChildren(...cs) { this.children = [...cs]; },
    click() { (this.listeners.click || []).forEach(fn => fn({ target: this })); },
    allText() { return (this.textContent || '') + this.children.map(c => c && c.allText ? c.allText() : '').join(''); },
    querySelectorAll(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : '';
      const out = [];
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (cls && String(n.className || '').split(/\s+/).includes(cls)) out.push(n);
        (n.children || []).forEach(walk);
      };
      walk(this);
      return out;
    }
  });
  const pipelineHost = makeEl('section');
  const start = studioSrc.indexOf('var TASK_PIPELINE_STEPS = [');
  const end = studioSrc.indexOf('\n  function renderPersistedTaskDetail(task)', start);
  assert.ok(start >= 0 && end > start, 'pipeline block must exist in studio.js');
  const ctx = {
    document: {
      createElement: makeEl,
      getElementById: (id) => (id === 'runner-terminal-pipeline' ? pipelineHost : null)
    },
    RegExp, Array, Object, String, Number, Math, Date
  };
  vm.runInNewContext(studioSrc.slice(start, end) + '\nglobalThis.build = buildTaskPipeline; globalThis.render = renderTaskPipeline; globalThis.steps = TASK_PIPELINE_STEPS;', ctx);
  return { ...ctx, host: pipelineHost };
}

test('PR3B-PIPE-01: HTML mounts #runner-terminal-pipeline and enforces mobile vertical single-column CSS', () => {
  assert.ok(htmlSrc.includes('id="runner-terminal-pipeline"'));
  assert.ok(htmlSrc.includes('id="runner-terminal-pipeline-style"'));
  assert.match(htmlSrc, /@media\(max-width:760px\)\{[\s\S]{0,120}\.rt-pipe-grid\{grid-template-columns:1fr!important/);
});

test('PR3B-PIPE-02: Full success walk populates all 8 fixed cells with scoped evidence and times', () => {
  const { build, render, host } = loadPipelineSandbox();
  const repo = 'tianxin1300/openmanus-gateway';
  const baseSha = 'fad9a9aacb4280d60f1a30dacca63f6122e081af';
  const headSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const task = {
    task_id: 'task-pipe-ok-001',
    repo,
    status: 'awaiting_approval',
    stage: 'awaiting_approval',
    updated_at: '2026-12-21T08:40:12Z',
    branch: 'code/openmanus-gateway-1797850000000-1111222233334444',
    base_sha: baseSha,
    commit_sha: headSha,
    diff_head_sha: headSha,
    relay_run_id: '50771111111',
    relay_run_url: `https://github.com/${repo}/actions/runs/50771111111`,
    target_run_id: '50772222222',
    target_run_url: `https://github.com/${repo}/actions/runs/50772222222`,
    pr_number: '2291',
    pr_url: `https://github.com/${repo}/pull/2291`,
    events: [
      { type: 'created', at: '2026-12-21T08:35:01Z' },
      { type: 'task_queued', at: '2026-12-21T08:35:03Z' },
      { type: 'branch_created', at: '2026-12-21T08:35:25Z', branch: 'code/openmanus-gateway-1797850000000-1111222233334444' },
      { type: 'patch_file_completed', at: '2026-12-21T08:36:10Z', path: 'worker.js' },
      { type: 'verify_passed', at: '2026-12-21T08:38:00Z' },
      { type: 'sha_verified', at: '2026-12-21T08:38:20Z' },
      { type: 'pr_created', at: '2026-12-21T08:39:05Z' },
      { type: 'task_awaiting_approval', at: '2026-12-21T08:40:12Z' }
    ]
  };
  const pipe = build(task);
  assert.deepEqual(Array.from(pipe.steps.map(s => s.label)), [
    '任务创建', '排队', '建分支', '写文件提交', 'Dispatch 验证', 'Diff 与 SHA 核对', '创建 PR', 'awaiting_approval'
  ]);
  assert.equal(pipe.overallStatus, 'awaiting_approval');
  assert.equal(pipe.tearDetected, false);
  assert.ok(pipe.steps.every(s => s.status === 'success' && !!s.time), 'all 8 steps must be success with time');
  // Scoped evidence on the exact right cells
  assert.ok(pipe.steps[2].evidence.some(e => e.label === '分支' && e.text.startsWith('code/')));
  assert.ok(pipe.steps[2].evidence.some(e => e.label === 'Relay Run' && e.href.includes('50771111111')));
  assert.ok(pipe.steps[2].evidence.some(e => e.label === 'Write Run' && e.href.includes('50772222222')));
  assert.ok(pipe.steps[3].evidence.some(e => e.label === 'commit SHA' && e.text === headSha));
  assert.ok(pipe.steps[5].evidence.some(e => e.label === 'base SHA' && e.text === baseSha));
  assert.ok(pipe.steps[5].evidence.some(e => e.label === 'head SHA' && e.text === headSha));
  assert.ok(pipe.steps[6].evidence.some(e => e.label === 'PR' && e.text === 'PR #2291' && e.href.endsWith('/pull/2291')));

  // Scoped logs: no full-log dump across unrelated steps
  assert.ok(pipe.steps[2].logs.every(l => l.includes('branch_created')));
  assert.ok(pipe.steps[3].logs.every(l => l.includes('patch_file_completed')));

  render(task);
  const cells = host.querySelectorAll('.rt-step');
  assert.equal(cells.length, 8);
  // Current step (last cell) auto-expanded, all earlier collapsed
  for (let i = 0; i < 7; i++) {
    assert.equal(cells[i].querySelectorAll('.rt-step-body')[0].hidden, true, `step ${i} must start collapsed`);
  }
  assert.equal(cells[7].querySelectorAll('.rt-step-body')[0].hidden, false, 'current step must auto-expand');

  // Clicking step 3 toggles only step 3's body & shows only step 3 logs
  cells[2].querySelectorAll('.rt-step-btn')[0].click();
  assert.equal(cells[2].querySelectorAll('.rt-step-body')[0].hidden, false);
  assert.ok(cells[2].querySelectorAll('.rt-step-logs')[0].textContent.includes('branch_created'));
  assert.ok(!cells[2].querySelectorAll('.rt-step-logs')[0].textContent.includes('pr_created'));
});

test('PR3B-PIPE-03: Branch creation failure stops at create_branch cell with breakpoint reason', () => {
  const { build, render, host } = loadPipelineSandbox();
  const task = {
    task_id: 'task-pipe-fail-001',
    status: 'failed',
    stage: 'branch_creation_failed',
    error_code: 'relay_dispatch_timeout',
    events: [
      { type: 'created', at: '2026-12-21T08:00:01Z' },
      { type: 'task_queued', at: '2026-12-21T08:00:02Z' },
      { type: 'branch_creation_failed', at: '2026-12-21T08:00:20Z', reason: 'relay_dispatch_timeout' }
    ]
  };
  const pipe = build(task);
  assert.equal(pipe.overallStatus, 'failed');
  assert.equal(pipe.currentStepKey, 'create_branch');
  assert.equal(pipe.steps[0].status, 'success');
  assert.equal(pipe.steps[1].status, 'success');
  assert.equal(pipe.steps[2].status, 'failed');
  assert.ok(pipe.steps[2].reason.includes('relay_dispatch_timeout'));
  for (let i = 3; i < 8; i++) assert.equal(pipe.steps[i].status, 'pending');

  render(task);
  const cells = host.querySelectorAll('.rt-step');
  assert.equal(cells[2].querySelectorAll('.rt-step-body')[0].hidden, false, 'failed step auto-expands');
  assert.ok(cells[2].allText().includes('relay_dispatch_timeout'));
  assert.equal(cells[3].querySelectorAll('.rt-step-body')[0].hidden, true);
});

test('PR3B-PIPE-04: Reconcile tear (mcp_request_reconcile_error + status=success + blank Run ID) NEVER displays success', () => {
  const { build, render, host } = loadPipelineSandbox();
  const tearTask = {
    task_id: 'task-6072a64b-042d-4fec-8257-2a4222ba7cee',
    status: 'success',
    conclusion: 'success',
    stage: 'mcp_request_reconcile_error',
    branch: 'code/openmanus-gateway-1797842346020-c6858aadb9f2d610',
    relay_run_id: '',
    target_run_id: '',
    events: [
      { type: 'created', at: '2026-12-21T08:30:01Z' },
      { type: 'mcp_request_reconcile_error', at: '2026-12-21T08:30:40Z', error: 'truncated_json' }
    ]
  };
  const pipe = build(tearTask);
  assert.equal(pipe.tearDetected, true);
  assert.equal(pipe.overallStatus, 'failed');
  assert.notEqual(pipe.overallStatus, 'success');
  assert.equal(pipe.steps[2].status, 'failed');
  assert.ok(pipe.steps[2].reason.includes('状态撕裂'));
  assert.ok(pipe.steps[2].reason.includes('Run ID 空白'));
  assert.equal(pipe.steps[7].status, 'pending');

  render(tearTask);
  const badge = host.querySelectorAll('.rt-pipe-badge')[0];
  assert.equal(badge.dataset.status, 'failed');
  assert.ok(badge.textContent.includes('状态撕裂'));
  assert.ok(!badge.textContent.includes('已完成'));
});

test('PR3B-PIPE-05: Unmapped stage is rendered verbatim below the current step cell without guessing', () => {
  const { build, render, host } = loadPipelineSandbox();
  const task = {
    task_id: 'task-pipe-unmapped-001',
    status: 'running',
    stage: 'vendor_weird_stage_v9',
    branch: 'code/openmanus-gateway-1797850000001-aaaa111122223333',
    events: [{ type: 'created', at: '2026-12-21T08:10:00Z' }]
  };
  const pipe = build(task);
  assert.equal(pipe.unmappedStage, 'vendor_weird_stage_v9');
  assert.equal(pipe.steps[pipe.currentStepIndex].unmappedStage, 'vendor_weird_stage_v9');

  render(task);
  const unmapped = host.querySelectorAll('.rt-step-unmapped');
  assert.equal(unmapped.length, 1);
  assert.equal(unmapped[0].textContent, '未映射阶段原文：vendor_weird_stage_v9');
});
