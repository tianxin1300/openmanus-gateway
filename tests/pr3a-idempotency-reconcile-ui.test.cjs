'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const writeWorkflow = fs.readFileSync(path.join(root, '.github/workflows/workbench-github-write.yml'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, 'Missing start marker: ' + startMarker);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.ok(end > start, 'Missing end marker: ' + endMarker);
  return src.slice(start, end);
}

function makeDomShim() {
  class El {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.className = '';
      this.textContent = '';
      this.children = [];
      this.dataset = {};
      this.attributes = {};
      this.hidden = false;
      this.listeners = {};
    }
    get childElementCount() { return this.children.length; }
    append(...nodes) { for (const n of nodes) if (n != null) this.children.push(typeof n === 'string' ? { tagName: '#TEXT', textContent: n, children: [] } : n); }
    appendChild(n) { this.append(n); return n; }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k]; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    click() { if (this.listeners.click) this.listeners.click({ stopPropagation() {}, preventDefault() {} }); }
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
    }
    allText() {
      let s = this.textContent || '';
      for (const c of (this.children || [])) s += typeof c.allText === 'function' ? c.allText() : (c.textContent || '');
      return s;
    }
  }
  return { document: { createElement: (t) => new El(t), createTextNode: (s) => new El('#TEXT') && Object.assign(new El('#TEXT'), { textContent: String(s) }) } };
}

test('PR3A-BRANCH-IDEM-01: create_branch is idempotent when remote branch matches expected base SHA and fails closed on mismatch', () => {
  // Workflow check
  assert.match(writeWorkflow, /EXISTING_SHA="\$\(git ls-remote --heads origin "\$BRANCH"/);
  assert.match(writeWorkflow, /test "\$EXISTING_SHA" = "\$EXPECTED_HEAD_SHA"/);
  assert.match(writeWorkflow, /treating create_branch as idempotent success/);
  assert.match(writeWorkflow, /RESULT_SHA="\$EXPECTED_HEAD_SHA"/);
  assert.match(writeWorkflow, /Branch already exists at unexpected SHA/);

  // Worker pre-check
  const createFn = extractSlice(worker, 'async function codeCreateTempBranch(', '\nasync function codeDeleteBranch(');
  assert.match(createFn, /preExistingRef = await codeGhApi/);
  assert.match(createFn, /preExistingSha !== sha/);
  assert.match(createFn, /branch_sha_mismatch/);
  assert.match(createFn, /idempotent_existing: true/);
  assert.match(createFn, /branch_created_idempotent/);
});

test('PR3A-RUNID-ISOLATION-01: Run ID extraction recovers truncated JSON error payloads and preserves per-request history without overwrite', () => {
  const helperCode = extractSlice(worker, 'function codeExtractRunIdsFromPayload(', '\nasync function codeCreateTempBranch(');
  const sandbox = { String, Number, Array, Object, RegExp, JSON, Math };
  vm.runInNewContext(helperCode + '\nglobalThis.api = { codeExtractRunIdsFromPayload, codeUpsertMcpRequestHistory, codeEnrichTaskEvidenceView };', sandbox);
  const { codeExtractRunIdsFromPayload, codeUpsertMcpRequestHistory, codeEnrichTaskEvidenceView } = sandbox.api;

  // Exact truncated payload observed in task-6072a64b-042d-4fec-8257-2a4222ba7cee
  const truncatedErr = '{"accepted":true,"repository":"tianxin1300/openmanus-gateway","workflow":"controlled-workflow-dispatch-relay.yml","dispatch_ref":"main","target_ref":"main","run_id":50762091227,"run_url":"https://github.com/tianxin1300/openmanus-gateway/actions/runs/50762091227","relay_run_id":50762091227,"target_run_id":50762111476,"target_ru';
  const recovered = codeExtractRunIdsFromPayload(truncatedErr, 'tianxin1300/openmanus-gateway');
  assert.equal(recovered.relay_run_id, '50762091227');
  assert.equal(recovered.target_run_id, '50762111476');
  assert.equal(recovered.relay_run_url, 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/50762091227');
  assert.equal(recovered.target_run_url, 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/50762111476');

  // Attempt 1 and Attempt 2 must stay isolated in mcp_requests[]
  let history = [];
  history = codeUpsertMcpRequestHistory(history, { request_id: 'mcp-attempt-1', relay_run_id: '50751206868', target_run_id: '50751224369', status: 'completed' });
  history = codeUpsertMcpRequestHistory(history, { request_id: 'mcp-attempt-2', relay_run_id: '50751463152', target_run_id: '50751485212', status: 'failed' });
  history = codeUpsertMcpRequestHistory(history, { request_id: 'mcp-attempt-2', status: 'failed' });
  assert.equal(history.length, 2);
  assert.equal(history[0].relay_run_id, '50751206868');
  assert.equal(history[0].target_run_id, '50751224369');
  assert.equal(history[1].relay_run_id, '50751463152');
  assert.equal(history[1].target_run_id, '50751485212', 'later poll omitting Run ID must not wipe existing Run ID');

  // Enrich task-6072a64b view with known base_sha, branch, and recovered Run IDs
  const enriched = codeEnrichTaskEvidenceView({
    task_id: 'task-6072a64b-042d-4fec-8257-2a4222ba7cee',
    repo: 'tianxin1300/openmanus-gateway',
    stage: 'mcp_request_reconcile_error',
    checkpoint: { branch: 'code/openmanus-gateway-1797842346020-c6858aadb9f2d610', base_sha: 'fad9a9aacb4280d60f1a30dacca63f6122e081af' },
    mcp_request: { request_id: 'mcp-c70cafa679fbc0d5f002647a670270de7dc66be25aa3959d', error: truncatedErr },
    events: []
  });
  assert.equal(enriched.branch, 'code/openmanus-gateway-1797842346020-c6858aadb9f2d610');
  assert.equal(enriched.base_sha, 'fad9a9aacb4280d60f1a30dacca63f6122e081af');
  assert.equal(enriched.relay_run_id, '50762091227');
  assert.equal(enriched.target_run_id, '50762111476');
});

test('PR3A-RECONCILE-6072-01: reconcile error sets failed status (never running), preserves Run IDs, and prevents success/error tear', () => {
  const route = extractSlice(worker, 'if (path === "/api/code/mcp/status"', 'if (path === "/api/code/mcp/cancel"');
  // Must not hardcode status: "running" for reconcile_error or reconciled terminal failure
  const errBlock = extractSlice(route, 'if (!dispatched.ok) {', 'const firstLine =');
  assert.match(errBlock, /status:\s*"failed",\s*stage:\s*"mcp_request_reconcile_error"/);
  assert.match(errBlock, /codeExtractRunIdsFromPayload\(errText,\s*repo\)/);
  assert.doesNotMatch(errBlock, /status:\s*"running"/);

  // Branch activation must succeed even after stage moves to relay_running / runner_executing / mcp_request_pending / mcp_request_reconcile_error
  assert.match(route, /branchActivationStages\s*=\s*\[[^\]]*"branch_creation_pending"[^\]]*"runner_executing"[^\]]*"mcp_request_reconcile_error"/);

  // Reconciled status must map failed -> "failed" instead of hardcoded "running"
  assert.match(route, /const nextTaskStatus = status === "failed"\s*\?\s*"failed"/);
  assert.match(route, /status:\s*nextTaskStatus,\s*stage:\s*nextStage/);

  // Frontend dispatchReceiptOverallStatus must refuse terminal "success" while stage is mcp_request_reconcile_error
  const helperSlice = extractSlice(frontend, 'function normalizeDispatchReceiptStatus(', '\nfunction normalizeTaskEvidence(');
  const sandbox = { String };
  vm.runInNewContext(helperSlice + '\nglobalThis.api = { dispatchReceiptOverallStatus };', sandbox);
  assert.equal(
    sandbox.api.dispatchReceiptOverallStatus({ status: 'success', conclusion: 'success', stage: 'mcp_request_reconcile_error' }, 'running'),
    'failure',
    'task-6072a64b tear (mcp_request_reconcile_error + success) must resolve to failure, never success'
  );
  assert.equal(
    sandbox.api.dispatchReceiptOverallStatus({ status: 'completed', conclusion: 'success', stage: 'mcp_request_completed' }, 'running'),
    'success'
  );
});

test('PR3A-UI-COLLAPSE-AND-WRAP-01: milestones collapse by default in terminal and continue states, and mobile 分支 label cannot wrap', () => {
  const uiCode = extractSlice(frontend, 'function normalizeTaskEvidence(raw)', '\nfunction bubble(m) {');
  const dom = makeDomShim();
  const sandbox = {
    document: dom.document,
    GATEWAY: 'https://gateway.example',
    taskRepo: () => 'tianxin1300/openmanus-gateway',
    syncRunnerTerminalDots: () => {},
    save: () => {},
    chats: [],
    window: { omStudio: { openTerminal: () => {} } },
    authFetch: async () => ({ ok: true, json: async () => ({ ok: false }) }),
    setTimeout, clearTimeout, Date, Math, Number, String, Array, Map, Set, Object, encodeURIComponent
  };
  vm.runInNewContext(uiCode + '\nglobalThis.api = { createTaskStatusUI };', sandbox);

  for (const stateName of ['done', 'running']) {
    const taskState = {
      task_id: 'task-collapse-' + stateName,
      state: stateName,
      summary: stateName === 'done' ? '任务完成' : '正在继续',
      events: [
        { status: 'task_created', label: '任务已创建', time: '16:38:00' },
        { status: 'task_continue', label: '正在继续执行', time: '16:39:00' },
        { status: 'model_start', provider: 'Groq', model: 'llama-3.3-70b', time: '16:39:05' },
        { status: stateName === 'done' ? 'task_done' : 'task_continue', provider: 'Groq', model: 'llama-3.3-70b', label: '阶段更新', time: '16:39:10' }
      ]
    };
    const ui = sandbox.api.createTaskStatusUI({ role: 'assistant', task_id: taskState.task_id, _liveSessionTask: true, taskStatus: taskState });
    const milestones = ui.root.querySelectorAll('.task-live-milestones')[0];
    const events = ui.root.querySelectorAll('.task-live-events')[0];
    const toggle = ui.root.querySelectorAll('.task-live-toggle')[0];
    assert.equal(taskState.expanded, false, stateName + ' must default collapsed');
    assert.equal(milestones.hidden, true, stateName + ' milestones must be hidden when collapsed');
    assert.equal(events.hidden, true, stateName + ' events must be hidden when collapsed');
    assert.equal(toggle.hidden, false, stateName + ' toggle must stay visible when events/milestones exist');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');

    toggle.click();
    assert.equal(milestones.hidden, false, stateName + ' milestones expand on click');
    assert.equal(events.hidden, false, stateName + ' events expand on click');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  }

  // Mobile "分支" label nowrap CSS
  assert.match(frontend, /\.task-live-evidence-key\s*\{[^}]*white-space:\s*nowrap!important[^}]*flex:\s*0 0 auto!important/);
  assert.match(frontend, /\.dispatch-receipt-label\s*\{[^}]*white-space:\s*nowrap!important[^}]*flex:\s*0 0 auto!important/);
  assert.match(frontend, /\.task-live-evidence-val\s*\{[^}]*overflow-wrap:\s*anywhere!important/);
});
