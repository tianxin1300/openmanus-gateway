'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const mcpSrc = fs.readFileSync(path.join(root, 'integrations/my-github-mcp/worker.js'), 'utf8');
const relayYaml = fs.readFileSync(path.join(root, '.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
const studioSrc = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');

function extractFunc(source, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`^(?:async )?function ${escaped}\\(`, 'm').exec(source);
  if (!m) throw new Error(`Function not found: ${name}`);
  const end = source.indexOf('\n}', m.index);
  if (end < 0) throw new Error(`Unclosed function: ${name}`);
  return source.slice(m.index, end + 2);
}

function loadPipelineBuild() {
  const start = studioSrc.indexOf('  var TASK_PIPELINE_STEPS = [');
  const end = studioSrc.indexOf('  function renderTaskPipeline(', start);
  assert.ok(start > 0 && end > start, 'pipeline block must exist in frontend/studio.js');
  const sandbox = {
    String, Number, Boolean, Array, Object, Set, Date, Math, RegExp, Intl,
    JSON, parseInt, isFinite
  };
  vm.runInNewContext(
    studioSrc.slice(start, end) + '\nglobalThis.buildTaskPipeline = buildTaskPipeline;',
    sandbox
  );
  return sandbox.buildTaskPipeline;
}

test('TASKB-01a: Concurrent Relay runs with identical request_id elect strictly smallest Run ID (no mutual SKIP)', () => {
  const start = relayYaml.indexOf('          if request_id:');
  const end = relayYaml.indexOf('          headers = {', start);
  assert.ok(start > 0 && end > start, 'relay dedupe block must exist');
  const dedupeBlock = relayYaml
    .slice(start, end)
    .split('\n')
    .map((line) => line.replace(/^          /, ''))
    .join('\n');

  const requestId = 'mcp-65b45d5f51e2eec174d8281cdc55f8aed612ffeed4af47b4';
  const runsPayload = JSON.stringify({
    workflow_runs: [
      { id: 50785394505, display_title: `relay · workbench-github-write.yml · ${requestId}` },
      { id: 50785400162, display_title: `relay · workbench-github-write.yml · ${requestId}` },
      { id: 50785399999, display_title: `relay · workbench-github-write.yml · mcp-other` }
    ]
  });

  const harness = [
    'import base64, json, os, sys, urllib.request',
    'class _FakeResp:',
    '    def __init__(self, raw): self._raw = raw',
    '    def read(self): return self._raw',
    '    def __enter__(self): return self',
    '    def __exit__(self, *args): return False',
    'urllib.request.urlopen = lambda req, timeout=20: _FakeResp(os.environ["FAKE_RUNS_JSON"].encode())',
    'repo = "tianxin1300/openmanus-gateway"',
    'headers = {}',
    'request_id = os.environ["FAKE_REQUEST_ID"]',
    dedupeBlock,
    'print("DISPATCH_TARGET_ALLOWED")'
  ].join('\n');

  const runFor = (runId) => spawnSync('python3', ['-c', harness], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_RUN_ID: String(runId),
      FAKE_REQUEST_ID: requestId,
      FAKE_RUNS_JSON: runsPayload
    }
  });

  const small = runFor(50785394505);
  const large = runFor(50785400162);
  const third = runFor(50785409999);

  assert.equal(small.status, 0, small.stderr);
  assert.equal(large.status, 0, large.stderr);
  assert.equal(third.status, 0, third.stderr);

  const winners = [small, large, third].filter((r) => r.stdout.includes('DISPATCH_TARGET_ALLOWED'));
  assert.equal(winners.length, 1, 'exactly one concurrent Relay run must dispatch Target');
  assert.ok(small.stdout.includes('DISPATCH_TARGET_ALLOWED'), 'smaller Run ID must proceed');
  assert.match(large.stdout, /SKIP_DUPLICATE_REQUEST_ID:.*50785394505/);
  assert.match(third.stdout, /SKIP_DUPLICATE_REQUEST_ID:.*50785394505/);
});

test('TASKB-01b: dispatchThroughRelay refuses POST /dispatches when context.reconcile_only is true', async () => {
  const postCalls = [];
  const sandbox = {
    REPO: 'tianxin1300/openmanus-gateway',
    RELAY: 'controlled-workflow-dispatch-relay.yml',
    validRef: () => true,
    assertDispatchContracts: async () => {},
    assertTargetRefExists: async () => {},
    findRun: async () => null,
    fetchRunJobs: async () => ({ available: false, jobs: [] }),
    downloadWorkbenchArtifact: async () => null,
    gh: async (p, _t, opts = {}) => {
      if ((opts.method || 'GET').toUpperCase() === 'POST') postCalls.push(p);
      return { response: { ok: true, status: 204 }, data: null };
    },
    setTimeout,
    URL,
    Promise
  };
  vm.runInNewContext(
    extractFunc(mcpSrc, 'dispatchThroughRelay') + '\nglobalThis.dispatchThroughRelay = dispatchThroughRelay;',
    sandbox
  );

  const result = await sandbox.dispatchThroughRelay(
    {
      repo: 'tianxin1300/openmanus-gateway',
      installation_token: 'tok',
      request_id: 'mcp-65b45d5f51e2eec174d8281cdc55f8aed612ffeed4af47b4',
      branch: 'code/openmanus-gateway-1797850673434-e38a8aacb170c8d3',
      base_ref: 'main',
      expected_head_sha: 'a'.repeat(40),
      allowed_paths: ['docs/acceptance/task-sha-live-trial.md'],
      internal_workbench: true,
      reconcile_only: true
    },
    'workbench-github-write.yml',
    'main',
    {
      operation: 'create_branch',
      repo: 'tianxin1300/openmanus-gateway',
      branch: 'code/openmanus-gateway-1797850673434-e38a8aacb170c8d3',
      base_ref: 'main',
      expected_head_sha: 'a'.repeat(40),
      allowed_paths_json: JSON.stringify(['docs/acceptance/task-sha-live-trial.md'])
    }
  );

  assert.equal(postCalls.length, 0, 'reconcile_only must never POST /dispatches');
  assert.equal(result.accepted, false);
  assert.equal(result.status, 'queued');
  assert.equal(result.target_run_pending, true);
  assert.equal(result.evidence_error, 'relay_run_pending_no_redispatch');
  assert.match(mcpSrc, /context\.reconcile_only !== undefined && typeof context\.reconcile_only !== "boolean"/);
  assert.match(workerSrc, /if \(hasActiveOrRecordedRelay\) context\.reconcile_only = true;/);
});

test('TASKB-02: watchMcp timeout writes record.error, replay never returns JSON prior.text, UI shows real reason first', () => {
  assert.match(workerSrc, /record\.evidence_error = "target_run_not_found_after_40_polls";\s*record\.error = "target_run_not_found_after_40_polls";/);

  const sandbox = {};
  vm.runInNewContext(
    extractFunc(workerSrc, 'codeMcpClaimReplay') + '\nglobalThis.replay = codeMcpClaimReplay;',
    sandbox
  );

  const rawJson = JSON.stringify({
    accepted: true,
    repository: 'tianxin1300/openmanus-gateway',
    workflow: 'controlled-workflow-dispatch-relay.yml',
    relay_run_id: 50785400162,
    target_run_id: null
  });

  const withEvidenceErr = sandbox.replay({
    ok: true, duplicate: true,
    runner: {
      request_id: 'mcp-test-01',
      status: 'failed',
      conclusion: 'target_run_not_correlated',
      evidence_error: 'target_run_not_found_after_40_polls',
      text: rawJson
    }
  }, 'mcp-test-01', { reconcile: true });
  assert.equal(withEvidenceErr.ok, false);
  assert.equal(withEvidenceErr.msg, 'target_run_not_found_after_40_polls');
  assert.doesNotMatch(withEvidenceErr.msg, /^\{/);

  const jsonOnly = sandbox.replay({
    ok: true, duplicate: true,
    runner: { request_id: 'mcp-test-02', status: 'failed', text: rawJson }
  }, 'mcp-test-02', { reconcile: true });
  assert.equal(jsonOnly.ok, false);
  assert.doesNotMatch(jsonOnly.msg, /"accepted"\s*:\s*true/);
  assert.equal(jsonOnly.msg, 'The original MCP request failed; no new dispatch was created.');

  const build = loadPipelineBuild();
  const pipe = build({
    task_id: 'task-bbe99d31-59d9-426a-b83e-c64438084d2d',
    status: 'failed',
    stage: 'mcp_request_reconcile_error',
    error_code: 'mcp_request_reconcile_error',
    error: 'target_run_not_found_after_40_polls',
    relay_run_id: '50785400162',
    events: [
      { type: 'created', at: '2026-12-21T10:57:02.352Z' },
      { type: 'mcp_request_attempt_started', at: '2026-12-21T10:57:54.001Z' },
      { type: 'mcp_request_reconcile_error', at: '2026-12-21T11:13:40.195Z', error: rawJson }
    ]
  });
  assert.equal(pipe.steps[2].status, 'failed');
  assert.equal(pipe.steps[2].reason, 'target_run_not_found_after_40_polls（mcp_request_reconcile_error）');
  assert.doesNotMatch(pipe.steps[2].reason, /"accepted"/);
});

test('TASKB-03: Pipeline step 0 uses task_created/created time and is never overwritten by proposal_repair_retry', () => {
  const build = loadPipelineBuild();
  const pipe1 = build({
    task_id: 'task-bbe99d31-59d9-426a-b83e-c64438084d2d',
    status: 'failed',
    stage: 'mcp_request_reconcile_error',
    error_code: 'mcp_request_reconcile_error',
    error: 'target_run_not_found_after_40_polls',
    relay_run_id: '50785400162',
    events: [
      { type: 'created', at: '2026-12-21T10:57:02.352Z' },
      { type: 'mcp_request_attempt_started', at: '2026-12-21T10:57:54.001Z' },
      { type: 'proposal_repair_retry', at: '2026-12-21T10:58:11.164Z', reason: 'unclosed_or_mismatched_block' }
    ]
  });
  assert.equal(pipe1.steps[0].time, '18:57:02', 'step 0 must keep created time, not 18:58:11');
  assert.equal(pipe1.steps[1].time, '18:57:54');

  const pipe2 = build({
    task_id: 'task-bbe99d31-explicit',
    status: 'running',
    stage: 'queued',
    events: [
      { type: 'created', at: '2026-12-21T10:57:02.000Z' },
      { type: 'task_created', at: '2026-12-21T10:57:03.000Z' },
      { type: 'proposal_repair_retry', at: '2026-12-21T10:58:11.000Z' },
      { type: 'authorization_decided', at: '2026-12-21T10:59:00.000Z' }
    ]
  });
  assert.equal(pipe2.steps[0].time, '18:57:03', 'explicit task_created must win and never be overwritten');
});

test('TASKB-04: Proposal builder auto-corrects mismatched task_id (including task_live_20261221_9581) and continues without failing', async () => {
  const sandbox = {
    TextEncoder, crypto: globalThis.crypto, Buffer, btoa,
    Set, Map, Array, Object, String, Number, JSON, Date, RegExp,
    codePathOk: (p) => /^[A-Za-z0-9._/-]+$/.test(p) && !p.includes('..'),
    codePathProtected: () => false,
    codeTaskId: (v) => String(v || ''),
    codeTaskManifestNormalize: (v) => v
  };
  vm.runInNewContext(
    extractFunc(workerSrc, 'codeUnifiedPatch') + '\n' +
    extractFunc(workerSrc, 'codeMcpBase64') + '\n' +
    extractFunc(workerSrc, 'codeMcpCanonicalJson') + '\n' +
    'const CODE_PROPOSAL_MAX_UPDATE_FILE_BYTES = 37500;\n' +
    'const CODE_PROPOSAL_MAX_PATCH_B64_CHARS = 50000;\n' +
    'const CODE_PROPOSAL_MAX_FILE_BYTES = 262144;\n' +
    'const CODE_PROPOSAL_MAX_TOTAL_BYTES = 524288;\n' +
    extractFunc(workerSrc, 'codeTaskProposalKey') + '\n' +
    extractFunc(workerSrc, 'codeProposalSha256Hex') + '\n' +
    extractFunc(workerSrc, 'codeTaskProposalBuild') + '\n' +
    'globalThis.buildProp = codeTaskProposalBuild;',
    sandbox
  );

  const realTaskId = 'task-bbe99d31-59d9-426a-b83e-c64438084d2d';
  const targetPath = 'docs/acceptance/task-sha-live-trial.md';
  const manifest = { version: 1, base_ref: 'main', allowed_paths: [targetPath] };

  const fixedLive = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: '# Trial\n- task_id: task_live_20261221_9581\n' },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(fixedLive.ok, true);
  assert.equal(fixedLive.proposal.files[targetPath].content, `# Trial\n- task_id: ${realTaskId}\n`);
  assert.doesNotMatch(fixedLive.proposal.files[targetPath].content, /task_live_20261221_9581/);
  assert.deepEqual(JSON.parse(JSON.stringify(fixedLive.task_id_corrections)), [
    { path: targetPath, from: 'task_live_20261221_9581', to: realTaskId, count: 1 }
  ]);
  const expectedContentSha = await sandbox.codeProposalSha256Hex(fixedLive.proposal.files[targetPath].content);
  assert.equal(fixedLive.proposal.files[targetPath].content_sha256, expectedContentSha);

  const fixedLabeled = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: '# Trial\n任务 ID：task-00000000-old\n- **task_id**: `task-old-9999`\n' },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(fixedLabeled.ok, true);
  assert.equal(
    fixedLabeled.proposal.files[targetPath].content,
    `# Trial\n任务 ID：${realTaskId}\n- **task_id**: \`${realTaskId}\`\n`
  );
  assert.equal(fixedLabeled.task_id_corrections.length, 2);

  const good = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: `# Trial\n- task_id: ${realTaskId}\n` },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(good.ok, true);
  assert.equal(good.task_id_corrections, undefined);

  assert.match(workerSrc, /type: "proposal_task_id_corrected", phase: "proposal_persist"/);
  assert.doesNotMatch(workerSrc, /status: "failed", stage: "proposal_task_id_mismatch"/);
});

test('TASKID-RESUME-01: Resume save_file auto-corrects task_live_20261221_9581 and records proposal_task_id_corrected event', async () => {
  const start = workerSrc.indexOf('        let entryContent = String(fileEntry.content == null ? "" : fileEntry.content);');
  const end = workerSrc.indexOf('        const writePolicy = codeWorkbenchPolicyEvaluate({', start);
  assert.ok(start > 0 && end > start, 'resume save_file auto-correction block must exist');
  const snippet = workerSrc.slice(start, end);

  const events = [];
  const realTaskId = 'task-bbe99d31-59d9-426a-b83e-c64438084d2d';
  const fileEntry = { content: '# Acceptance\n- task_id: task_live_20261221_9581\n' };
  const sandbox = {
    fileEntry,
    nextPath: 'docs/acceptance/task-sha-live-trial.md',
    taskId: realTaskId,
    env: {}, user: '19279885917', repo: 'tianxin1300/openmanus-gateway',
    task: { task_id: realTaskId },
    Map, String, RegExp,
    codeTaskRecord: async (_env, _user, _repo, _taskId, patch) => {
      events.push(patch);
      return { task_id: realTaskId, stage: patch.stage, status: patch.status };
    }
  };
  await vm.runInNewContext('(async () => {\n' + snippet + '\n})()', sandbox);

  assert.equal(fileEntry.content, `# Acceptance\n- task_id: ${realTaskId}\n`);
  assert.equal(events.length, 1);
  assert.equal(events[0].status, 'running');
  assert.equal(events[0].stage, 'proposal_task_id_corrected');
  assert.equal(events[0].event.type, 'proposal_task_id_corrected');
  assert.equal(events[0].event.phase, 'save_file');
  assert.equal(events[0].event.from, 'task_live_20261221_9581');
  assert.equal(events[0].event.to, realTaskId);
  assert.equal(events[0].event.summary, `task_live_20261221_9581 → ${realTaskId}`);
});

test('TASKID-PROMPT-01: Proposal generation and all repair/retry prompts inject real task_id and forbid old history IDs', () => {
  assert.ok(workerSrc.includes('【当前真实 task_id 硬约束】当前任务的唯一真实 task_id 是：" + taskId'));
  assert.ok(workerSrc.includes('严禁沿用、复制或编造对话历史中的任何旧 task_id'));
  assert.ok(workerSrc.includes('"【当前真实 task_id】" + taskId + "（只能使用此 ID，禁止沿用对话历史中的旧 ID）'));
  assert.ok(workerSrc.includes('"上一轮修改提案格式校验未通过（第 " + fixes + "/2 次自修复）。" + diagDetail + (taskId ? "\\n【真实 task_id】" + taskId + "（只能使用此 ID，禁止沿用对话历史中的旧 ID）。" : "")'));
  assert.ok(workerSrc.includes('(taskId ? "【真实 task_id】" + taskId + "（只能使用此 ID，禁止沿用对话历史中的旧 ID）。\\n" : "") + "有 " + res.errs.length + " 个修改块没能应用'));
  assert.ok(workerSrc.includes('【当前真实 task_id 硬约束】当前任务的唯一真实 task_id 是：" + scopedTaskId'));
  assert.ok(workerSrc.includes('"【当前真实 task_id】" + scopedTaskId + "（只能使用此 ID，禁止沿用对话历史中的旧 ID）"'));
});

test('TASKID-UI-STAGE-01: Stage labels humanize proposal_task_id_mismatch & proposal_task_id_corrected without false failure', () => {
  const start = studioSrc.indexOf('  var TASK_PIPELINE_STEPS = [');
  const end = studioSrc.indexOf('  function renderTaskPipeline(', start);
  const sandbox = { String, Number, Boolean, Array, Object, Set, Date, Math, RegExp, Intl, JSON, parseInt, isFinite };
  vm.runInNewContext(
    studioSrc.slice(start, end) +
    '\nglobalThis.humanize = humanizeTaskStage; globalThis.build = buildTaskPipeline;',
    sandbox
  );

  assert.equal(sandbox.humanize('proposal_task_id_mismatch'), '提案 task_id 与当前任务不一致');
  assert.equal(sandbox.humanize('proposal_task_id_corrected'), '已自动修正提案 task_id');
  assert.equal(sandbox.humanize('totally_unknown_stage_xyz'), 'totally_unknown_stage_xyz');

  const correctedPipe = sandbox.build({
    task_id: 'task-real-1234',
    status: 'running',
    stage: 'proposal_persisted',
    events: [
      { type: 'task_created', at: '2026-12-21T10:57:02.000Z' },
      {
        type: 'proposal_task_id_corrected',
        phase: 'proposal_persist',
        path: 'docs/acceptance/task-sha-live-trial.md',
        from: 'task_live_20261221_9581',
        to: 'task-real-1234',
        at: '2026-12-21T10:57:10.000Z'
      },
      { type: 'proposal_persisted', at: '2026-12-21T10:57:11.000Z' }
    ]
  });
  assert.equal(correctedPipe.overallStatus, 'running');
  assert.equal(correctedPipe.steps[0].status, 'success');
  assert.ok(correctedPipe.steps[0].logs.some((line) => line.includes('task_live_20261221_9581 → task-real-1234')));

  const failedPipe = sandbox.build({
    task_id: 'task-legacy-fail',
    status: 'failed',
    stage: 'proposal_task_id_mismatch',
    error_code: 'proposal_task_id_mismatch',
    events: [{ type: 'task_created', at: '2026-12-21T10:57:02.000Z' }]
  });
  assert.equal(failedPipe.overallStatus, 'failed');
  assert.equal(failedPipe.steps[3].status, 'failed');
  assert.equal(failedPipe.steps[3].reason, '提案 task_id 与当前任务不一致（proposal_task_id_mismatch）');
});

test('TASKID-UI-TERMINAL-01: Terminal failed task syncs top header status/stage/run/dots and never leaves waiting text', () => {
  const makeEl = (id, initText = '') => ({
    id,
    tagName: 'DIV',
    className: '',
    textContent: initText,
    title: '',
    href: '',
    hidden: false,
    disabled: false,
    open: false,
    dataset: {},
    attrs: {},
    children: [],
    childNodes: [],
    listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; if (k === 'href') this.href = ''; },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    append(...cs) { this.children.push(...cs); this.childNodes = this.children; },
    appendChild(c) { this.children.push(c); this.childNodes = this.children; return c; },
    replaceChildren(...cs) { this.children = [...cs]; this.childNodes = this.children; },
    closest() { return { hidden: false }; }
  });
  const els = {
    'runner-terminal-page': makeEl('runner-terminal-page'),
    'runner-terminal-pipeline': makeEl('runner-terminal-pipeline'),
    'runner-terminal-inspector': makeEl('runner-terminal-inspector'),
    'runner-terminal-inspector-body': makeEl('runner-terminal-inspector-body'),
    'runner-terminal-task-id': makeEl('runner-terminal-task-id', '等待任务'),
    'runner-terminal-run-id': makeEl('runner-terminal-run-id', '等待 Target Run'),
    'runner-terminal-branch': makeEl('runner-terminal-branch', '—'),
    'runner-terminal-stage': makeEl('runner-terminal-stage', '等待阶段'),
    'wb-terminal-status': makeEl('wb-terminal-status', '等待任务状态'),
    'wb-task-status-label': makeEl('wb-task-status-label', '等待 task_id'),
    'runner-terminal-stop': makeEl('runner-terminal-stop'),
    'wb-task-status-content': makeEl('wb-task-status-content'),
    'wb-task-run-links': makeEl('wb-task-run-links')
  };
  let dotState = 'idle';
  const start = studioSrc.indexOf('  function renderMcpTaskStatus(data) {');
  const end = studioSrc.indexOf('  function refreshPersistedTaskDetail(taskId, repo) {', start);
  assert.ok(start > 0 && end > start, 'render block must exist in studio.js');
  const ctx = {
    document: {
      createElement: (tag) => makeEl(tag),
      getElementById: (id) => els[id] || null
    },
    window: { __omActiveTaskStatus: 'running', __omActiveTaskId: '' },
    requestedTaskId: 'task-legacy-fail',
    syncRunnerTerminalDots: (st) => { dotState = st; },
    String, Number, Boolean, Array, Object, Set, Date, Math, RegExp, Intl, JSON, parseInt, isFinite,
    encodeURIComponent, api: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    toast: () => {}, openApprovalReview: () => {}, state: { project: 'tianxin1300/openmanus-gateway' }
  };
  vm.runInNewContext(
    studioSrc.slice(studioSrc.indexOf('function isTerminalTaskStatus(status)'), studioSrc.indexOf('function ls(k, v)')) + '\n' + studioSrc.slice(start, end) +
    '\nglobalThis.renderDetail = renderPersistedTaskDetail; globalThis.renderMcp = renderMcpTaskStatus;',
    ctx
  );

  ctx.renderDetail({
    task_id: 'task-legacy-fail',
    repo: 'tianxin1300/openmanus-gateway',
    status: 'failed',
    stage: 'proposal_task_id_mismatch',
    error_code: 'proposal_task_id_mismatch',
    branch: 'code/openmanus-gateway-test',
    created_at: '2026-12-21T10:57:02.000Z',
    updated_at: '2026-12-21T10:59:00.000Z',
    events: [{ type: 'task_created', at: '2026-12-21T10:57:02.000Z' }]
  });

  assert.equal(els['runner-terminal-task-id'].textContent, 'task-legacy-fail');
  assert.equal(els['runner-terminal-stage'].textContent, '提案 task_id 与当前任务不一致');
  assert.equal(els['wb-terminal-status'].textContent, '已失败 · 提案 task_id 与当前任务不一致');
  assert.equal(els['wb-task-status-label'].textContent, '已失败 · 提案 task_id 与当前任务不一致');
  assert.equal(els['runner-terminal-run-id'].textContent, '未获取');
  assert.doesNotMatch(els['wb-terminal-status'].textContent, /等待/);
  assert.doesNotMatch(els['runner-terminal-run-id'].textContent, /等待/);
  assert.equal(ctx.window.__omActiveTaskStatus, 'failed');
  assert.equal(dotState, 'failed');
  assert.equal(els['runner-terminal-stop'].disabled, true);

  // Even when a prior MCP sub-request (e.g. create_branch) reports completed, failed task must stay failed in top header
  ctx.renderMcp({
    task_id: 'task-legacy-fail',
    status: 'completed',
    conclusion: 'success',
    task_status: 'failed',
    task_stage: 'proposal_task_id_mismatch',
    ref: 'code/openmanus-gateway-test'
  });
  assert.equal(els['wb-terminal-status'].textContent, '已失败 · 提案 task_id 与当前任务不一致');
  assert.equal(els['wb-task-status-label'].textContent, '已失败 · 提案 task_id 与当前任务不一致');
  assert.equal(els['runner-terminal-run-id'].textContent, '未获取');
  assert.equal(ctx.window.__omActiveTaskStatus, 'failed');
  assert.equal(dotState, 'failed');
});
