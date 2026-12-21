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

test('TASKB-04: Proposal builder and resume save_file block mismatched task_id such as task_live_20261221_9581', async () => {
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

  const badLive = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: '# Trial\n- task_id: task_live_20261221_9581\n' },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(badLive.ok, false);
  assert.equal(badLive.error_code, 'proposal_task_id_mismatch');
  assert.equal(badLive.found_task_id, 'task_live_20261221_9581');

  const badLabeled = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: '# Trial\n任务 ID：task-00000000-old\n' },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(badLabeled.ok, false);
  assert.equal(badLabeled.error_code, 'proposal_task_id_mismatch');

  const good = await sandbox.buildProp({
    user: '19279885917', repo: 'tianxin1300/openmanus-gateway', taskId: realTaskId,
    manifest, summary: 'trial',
    filesBefore: {},
    filesAfter: { [targetPath]: `# Trial\n- task_id: ${realTaskId}\n` },
    newPaths: [targetPath], baseShaMap: {}
  });
  assert.equal(good.ok, true);

  assert.match(workerSrc, /stage: "proposal_task_id_mismatch", error_code: "proposal_task_id_mismatch"/);
});
