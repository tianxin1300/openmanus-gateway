const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(rootDir, 'worker.js'), 'utf8');
const frontendSrc = fs.readFileSync(path.join(rootDir, 'frontend/index.html'), 'utf8');

function createDomSandbox(initialFetchImpl) {
  const makeEl = (tag) => {
    const el = {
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
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      append(...nodes) { this.children.push(...nodes); },
      appendChild(node) { this.children.push(node); return node; },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      remove() {},
      closest() { return null; },
      click() { (this.listeners.click || []).forEach(fn => fn({ stopPropagation() {}, preventDefault() {}, target: this })); },
      get childElementCount() { return this.children.length; },
      allText() { return (this.textContent || '') + this.children.map(c => (c && c.allText ? c.allText() : '')).join(''); },
      querySelectorAll(sel) {
        const cls = sel.startsWith('.') ? sel.slice(1) : '';
        const out = [];
        const walk = (node) => {
          if (!node || typeof node !== 'object') return;
          if (cls && String(node.className || '').split(/\s+/).includes(cls)) out.push(node);
          (node.children || []).forEach(walk);
        };
        walk(this);
        return out;
      }
    };
    return el;
  };
  let fetchImpl = initialFetchImpl;
  const ctx = {
    window: { omStudio: { state: { project: 'tianxin1300/openmanus-gateway' } } },
    document: { createElement: makeEl, createTextNode: (t) => ({ textContent: String(t), allText: () => String(t), children: [] }) },
    chats: [],
    GATEWAY: '',
    save: () => {},
    toast: () => {},
    syncRunnerTerminalDots: () => {},
    authFetch: (url, opts) => fetchImpl(url, opts),
    setFetchImpl: (fn) => { fetchImpl = fn; },
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
    clearTimeout,
    Date,
    Math,
    URL,
    encodeURIComponent,
    decodeURIComponent,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise
  };
  const helperStart = frontendSrc.indexOf('function normalizeDispatchReceiptStatus(');
  const start = helperStart >= 0 ? helperStart : frontendSrc.indexOf('function normalizeTaskEvidence(');
  const end = frontendSrc.indexOf('function bubble(m)', start);
  assert.ok(start >= 0 && end > start, 'frontend evidence & status UI slice must exist');
  vm.runInNewContext(frontendSrc.slice(start, end), ctx);
  return ctx;
}

test('PR3B-PROPOSAL-01: Markdown ===== inside REPLACE body parses cleanly without false malformed failure', () => {
  const start = workerSrc.indexOf('const CODE_BLOCK_RE =');
  const end = workerSrc.indexOf('function codeApply(', start);
  assert.ok(start >= 0 && end > start);
  const sandbox = {
    codePathOk: v => typeof v === 'string' && !!v && !v.startsWith('/') && !v.split('/').some(p => !p || p === '.' || p === '..'),
    codePathProtected: v => String(v || '') === '.env' || String(v || '').startsWith('.env/')
  };
  vm.runInNewContext(workerSrc.slice(start, end) + '\nglobalThis.diag = codeEditProposalDiagnose; globalThis.norm = codeEditProposalNormalize;', sandbox);
  const replyWithMdRule = [
    '<<<<<<< SEARCH docs/acceptance/note.md',
    '# Old Title',
    '=======',
    'New Title',
    '=====',
    'Section body here.',
    '>>>>>>> REPLACE'
  ].join('\n');
  const d = sandbox.diag(replyWithMdRule);
  assert.equal(d.ok, true, 'state-machine parser must preserve Markdown ===== inside REPLACE body');
  assert.equal(d.proposal.edits.length, 1);
  assert.equal(d.proposal.edits[0].path, 'docs/acceptance/note.md');
  assert.ok(d.proposal.edits[0].new.includes('\n=====\n'), 'Markdown rule preserved verbatim');

  // Missing path & unclosed blocks return structured diagnostic reasons
  const missingPath = sandbox.diag('<<<<<<< SEARCH\nold\n=======\nnew\n>>>>>>> REPLACE');
  assert.equal(missingPath.ok, false);
  assert.equal(missingPath.reason, 'missing_search_path');

  const unclosed = sandbox.diag('<<<<<<< SEARCH src/a.js\nold\n=======\nnew');
  assert.equal(unclosed.ok, false);
  assert.equal(unclosed.reason, 'unclosed_or_mismatched_block');
});

test('PR3B-PROPOSAL-02: malformedEditProposal retries up to 2 times with diagnostic reason and fails with proposal_validation_failed', () => {
  assert.match(workerSrc, /if \(fixes < 2 && Date\.now\(\) < deadline - 20000\)/);
  assert.match(workerSrc, /proposal_repair_retry/);
  assert.match(workerSrc, /error_code: "proposal_validation_failed"/);
  assert.match(workerSrc, /type: "proposal_validation_failed"/);
});

test('PR3B-RESUME-01: needs_resume covers create_branch and patch_file, and /api/code/tasks/resume exists and is fail-closed', () => {
  assert.match(workerSrc, /needs_resume: status === "completed" && tool === "dispatch_workflow" && info && \(info\.operation === "patch_file" \|\| info\.operation === "create_branch"\)/);
  assert.match(workerSrc, /if \(path === "\/api\/code\/tasks\/resume" && request\.method === "POST"\)/);
  assert.match(workerSrc, /error_code: "branch_sha_mismatch"/);
  assert.match(workerSrc, /stage: "branch_ready_for_write"/);
  assert.match(workerSrc, /stage: "awaiting_approval"/);
  assert.match(workerSrc, /already_resumed: true/);
  assert.match(workerSrc, /resume_state: \{ phase: "create_branch"/);
  assert.match(workerSrc, /resume_state: \{ phase: "patch_file"/);
});

test('PR3B-LIVE-EVIDENCE-01: evidence card progressively populates dispatch -> commit -> PR with reason-annotated missing values', async () => {
  const baseSha = 'fad9a9aacb4280d60f1a30dacca63f6122e081af';
  const headSha = '1234567890abcdef1234567890abcdef12345678';
  const taskId = 'task-live-pr3b-001';
  const repo = 'tianxin1300/openmanus-gateway';
  const branch = 'code/openmanus-gateway-1797849999999-abcdef1234567890';

  const stagePayloads = [
    // Stage 1: Dispatch accepted — branch, base_sha, Relay Run & Write Run known; head SHA & PR genuinely absent
    {
      ok: true,
      task: {
        task_id: taskId,
        repo,
        branch,
        base_sha: baseSha,
        relay_run_id: '50770000001',
        relay_run_url: `https://github.com/${repo}/actions/runs/50770000001`,
        target_run_id: '50770000002',
        target_run_url: `https://github.com/${repo}/actions/runs/50770000002`,
        stage: 'patch_file_pending'
      }
    },
    // Stage 2: Commit landed — head SHA populated; PR not yet created
    {
      ok: true,
      task: {
        task_id: taskId,
        repo,
        branch,
        base_sha: baseSha,
        relay_run_id: '50770000001',
        relay_run_url: `https://github.com/${repo}/actions/runs/50770000001`,
        target_run_id: '50770000002',
        target_run_url: `https://github.com/${repo}/actions/runs/50770000002`,
        head_sha: headSha,
        stage: 'awaiting_approval'
      }
    },
    // Stage 3: PR created — PR number + clickable link populated; zero 未获取 remain
    {
      ok: true,
      task: {
        task_id: taskId,
        repo,
        branch,
        base_sha: baseSha,
        relay_run_id: '50770000001',
        relay_run_url: `https://github.com/${repo}/actions/runs/50770000001`,
        target_run_id: '50770000002',
        target_run_url: `https://github.com/${repo}/actions/runs/50770000002`,
        head_sha: headSha,
        pr_number: '2290',
        pr_url: `https://github.com/${repo}/pull/2290`,
        stage: 'awaiting_approval'
      }
    }
  ];

  let idx = 0;
  const ctx = createDomSandbox(async () => ({
    ok: true,
    json: async () => stagePayloads[Math.min(idx++, stagePayloads.length - 1)]
  }));

  const taskState = {
    task_id: taskId,
    task_mode: 'code',
    repo,
    state: 'running',
    summary: '正在执行代码任务…',
    events: [],
    expanded: false,
    autoPoll: false,
    evidence: { task_id: taskId, repo }
  };
  const ui = ctx.createTaskStatusUI({ role: 'assistant', task_id: taskId, repo, taskStatus: taskState });
  const evBox = ui.root.querySelectorAll('.task-live-evidence')[0];

  // Initial state: task_id known, missing fields explain WHY they are absent
  let txt = evBox.allText();
  assert.ok(txt.includes(`task_id：${taskId}`));
  assert.ok(txt.includes('分支：未获取（待建分支）'));
  assert.ok(txt.includes('base SHA：未获取（待拉取基线）'));
  assert.ok(txt.includes('Run：未获取（待派发）'));
  assert.ok(txt.includes('PR：未获取（待提交后创建）'));
  assert.ok(txt.includes('SHA：未获取（待建分支）'));

  // Stage 1: Dispatch
  await ui.pollNow();
  txt = evBox.allText();
  assert.ok(txt.includes(`分支：${branch}`));
  assert.ok(txt.includes(`base SHA：${baseSha}`));
  assert.ok(txt.includes('Relay #50770000001'));
  assert.ok(txt.includes('Run #50770000002'));
  assert.ok(txt.includes('PR：未获取（待提交后创建）'));
  assert.ok(txt.includes('SHA：未获取（待提交）'));
  const relayLink = evBox.querySelectorAll('.ev-relay-run')[0].querySelectorAll('.task-live-evidence-val')[0].children[0];
  assert.equal(relayLink.href, `https://github.com/${repo}/actions/runs/50770000001`);

  // Stage 2: Commit
  taskState.state = 'awaiting_approval';
  await ui.pollNow();
  txt = evBox.allText();
  assert.ok(txt.includes(`SHA：${headSha}`));
  assert.ok(txt.includes('PR：未获取（未创建）'));

  // Stage 3: PR created — every field populated, zero 未获取
  await ui.pollNow();
  txt = evBox.allText();
  assert.ok(txt.includes('PR #2290'));
  assert.ok(!txt.includes('未获取'), 'all fields must be populated with zero 未获取 after PR creation: ' + txt);
  const prLink = evBox.querySelectorAll('.ev-pr')[0].querySelectorAll('.task-live-evidence-val')[0].children[0];
  assert.equal(prLink.href, `https://github.com/${repo}/pull/2290`);

  ui.stop();
});

test('PR3B-LIVE-EVIDENCE-02: createTaskStatusUI does not reference undefined taskRepo() in SSE handler', () => {
  const sseIdx = frontendSrc.indexOf('type === "task_awaiting_approval" || type === "task_evidence"');
  assert.ok(sseIdx >= 0, 'SSE handler must sync task evidence on task_evidence and terminal events');
  assert.match(frontendSrc.slice(sseIdx, sseIdx + 240), /resolveTaskEvidenceRepo\(am, taskStatus\)/);
});

test('PR3B-LIVE-EVIDENCE-03: worker codeProject emits live task_evidence during pending branch/patch/awaiting_review', () => {
  assert.match(workerSrc, /async function codeProject\(env, user, proj, req, history, ui, taskIdValue, parentTaskIdValue, attemptValue, onTaskAttempt, onTaskEvidence\)/);
  assert.match(workerSrc, /await emitEv\(\{ branch: temp\.branch \|\| "", base_sha: temp\.sha \|\| "", relay_run_id: temp\.relay_run_id \|\| ""/);
  assert.match(workerSrc, /await emitEv\(\{ branch: temp\.branch, base_sha: temp\.sha \|\| "", head_sha: commitSha, sha: commitSha/);
  assert.match(workerSrc, /await emitEv\(\{ branch: temp\.branch, base_sha: temp\.sha \|\| "", head_sha: stagedHeadSha, sha: stagedHeadSha, stage: "awaiting_review" \}\)/);
});
