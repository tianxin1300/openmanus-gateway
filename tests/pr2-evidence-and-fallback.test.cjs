'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');

function extractWorkerRange(startNeedle, endNeedle) {
  const s = worker.indexOf(startNeedle);
  const e = worker.indexOf(endNeedle, s);
  assert.ok(s >= 0 && e > s, 'missing range: ' + startNeedle);
  return worker.slice(s, e);
}

function makeDomShim() {
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      attributes: {},
      dataset: {},
      listeners: {},
      className: '',
      textContent: '',
      hidden: false,
      href: '',
      target: '',
      rel: '',
      type: '',
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k]; },
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      click() { for (const fn of (this.listeners.click || [])) fn({ stopPropagation() {}, preventDefault() {} }); },
      append(...nodes) { for (const n of nodes) this.appendChild(n); },
      appendChild(node) { if (node) this.children.push(node); return node; },
      replaceChildren(...nodes) { this.children = []; this.append(...nodes); },
      get childElementCount() { return this.children.filter((x) => typeof x === 'object' && x.tagName).length; },
      querySelectorAll(cls) {
        const name = cls.replace(/^\./, '');
        const out = [];
        const walk = (node) => {
          for (const c of (node.children || [])) {
            if (typeof c === 'object') {
              if (String(c.className || '').split(/\s+/).includes(name)) out.push(c);
              walk(c);
            }
          }
        };
        walk(this);
        return out;
      },
      allText() {
        const parts = [];
        if (this.textContent) parts.push(this.textContent);
        for (const c of this.children) {
          if (typeof c === 'string') parts.push(c);
          else if (c && typeof c.allText === 'function') parts.push(c.allText());
        }
        return parts.join('');
      }
    };
    return el;
  };
  return {
    document: {
      createElement: (tag) => makeEl(tag),
      createTextNode: (txt) => String(txt || '')
    }
  };
}

test('PR2-HALLUCINATION-01: fake SHAs, branches, task_ids, PRs and Runs are intercepted and replaced with 未获取 while verified ones pass', async () => {
  const helperSrc =
    extractWorkerRange('const CODE_TASK_ID_RE =', 'function codeNewTaskId') + '\n' +
    extractWorkerRange('const ANTI_HALLUCINATION_SYSTEM_PROMPT =', 'export class CodeClaimDO');

  const fakeSha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  const realSha = '666bf828059a34456b4ccd6049451004b09052d5';
  const kvStore = new Map([
    ['code:mcp-task:task-verified-100', {
      owner_user: 'alice',
      task_id: 'task-verified-100',
      repo: 'tianxin1300/openmanus-gateway',
      request_id: 'req-100',
      branch: 'code/verified-branch-100',
      pr_number: '2277',
      pr_url: 'https://github.com/tianxin1300/openmanus-gateway/pull/2277',
      head_sha: realSha
    }],
    ['code:mcp-runner:req-100', {
      target_run_id: '9988776655',
      target_run_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/9988776655'
    }]
  ]);
  const sandbox = {
    URL, RegExp, Set, Map, Array, Object, String, Number, Date, JSON, TextEncoder, TextDecoder, crypto: globalThis.crypto,
    codeRepoOk: () => true,
    codeTaskKey: (u, r, t) => `code:task:${u}:${r}:${t}`,
    codePendingKey: (u, r) => `code:pending:${u}:${r}`,
    codeTaskLoad: async () => null,
    textOf: (c) => typeof c === 'string' ? c : ''
  };
  vm.runInNewContext(helperSrc + '\nglobalThis.exports = { collectKnownTaskEvidence, sanitizeHallucinatedEvidence, evidenceSanitizer, isEvidenceFollowUpQuery, formatStructuredEvidenceReply, formatEvidenceSystemNote, detectUnverifiedHistoryEvidence, sanitizeHistoryMessagesForModel, formatHistoryCorrectionNote, ANTI_HALLUCINATION_SYSTEM_PROMPT };', sandbox);
  const { collectKnownTaskEvidence, sanitizeHallucinatedEvidence, evidenceSanitizer, isEvidenceFollowUpQuery, formatStructuredEvidenceReply, formatEvidenceSystemNote, detectUnverifiedHistoryEvidence, sanitizeHistoryMessagesForModel, formatHistoryCorrectionNote, ANTI_HALLUCINATION_SYSTEM_PROMPT } = sandbox.exports;

  assert.match(ANTI_HALLUCINATION_SYSTEM_PROMPT, /未获取/);
  assert.match(ANTI_HALLUCINATION_SYSTEM_PROMPT, /严禁编造/);
  assert.match(ANTI_HALLUCINATION_SYSTEM_PROMPT, /【系统持久化证据】/);
  assert.doesNotMatch(formatEvidenceSystemNote(emptyKnownPlaceholder()), /\[已验证系统证据\]/);
  function emptyKnownPlaceholder() { return { taskIds: new Set(), branches: new Set(), shas: new Set(), prs: new Set(), runs: new Set(), urls: new Set(), latest: {} }; }

  const env = {
    KV: {
      get: async (k) => kvStore.get(k) || null,
      list: async () => ({ keys: [] })
    }
  };
  const ev = await collectKnownTaskEvidence(env, 'alice', { taskId: 'task-verified-100' });
  assert.ok(ev.shas.has(realSha));
  assert.ok(ev.branches.has('code/verified-branch-100'));
  assert.ok(ev.runs.has('9988776655'));
  assert.ok(ev.prs.has('2277'));

  // Fake output must be intercepted and replaced with 未获取
  const hallucinatedText =
    'task_id: task_live_20261221_9581\n' +
    '分支: code/task-live-trial-9581\n' +
    'PR #9999 (https://github.com/tianxin1300/openmanus-gateway/pull/9999)\n' +
    'Run #1234567 (https://github.com/tianxin1300/openmanus-gateway/actions/runs/1234567)\n' +
    'SHA: ' + fakeSha + '\n' +
    '真实SHA: ' + realSha + ' | 颜色 #000000';
  const cleaned = sanitizeHallucinatedEvidence(hallucinatedText, ev);
  assert.equal(cleaned.intercepted, true);
  assert.ok(!cleaned.text.includes(fakeSha), 'fake 40-char SHA must be removed');
  assert.ok(!cleaned.text.includes('task_live_20261221_9581'), 'fake task_id must be removed');
  assert.ok(!cleaned.text.includes('code/task-live-trial-9581'), 'fake branch must be removed');
  assert.ok(!cleaned.text.includes('9999'), 'fake PR must be removed');
  assert.ok(!cleaned.text.includes('1234567'), 'fake Run must be removed');
  assert.ok(cleaned.text.includes(realSha), 'verified SHA must remain');
  assert.ok(cleaned.text.includes('#000000'), '6-digit numeric CSS hex must not be misclassified as PR');
  assert.ok(cleaned.text.includes('未获取'));

  // Streaming chunk splitter must also catch a SHA split across chunks
  const intercepted = [];
  const san = evidenceSanitizer(ev, (rs) => intercepted.push(...rs));
  const split = '提交 SHA 为 ' + fakeSha.slice(0, 20);
  const split2 = fakeSha.slice(20) + '，分支为 code/task-live-trial-9581。';
  const streamOut = san.push(split) + san.push(split2) + san.flush();
  assert.ok(!streamOut.includes(fakeSha), 'split-chunk fake SHA must be intercepted');
  assert.ok(!streamOut.includes('code/task-live-trial-9581'), 'split-chunk fake branch must be intercepted');
  assert.ok(intercepted.includes('unverified_sha'));
  assert.ok(intercepted.includes('unverified_branch'));

  // Evidence follow-up short-circuit must detect follow-up questions and render structured truth or 未获取
  assert.equal(isEvidenceFollowUpQuery('链接呢？ID呢？'), true);
  assert.equal(isEvidenceFollowUpQuery('请帮我修改 worker.js 添加一个接口'), false);
  const replyWithTruth = formatStructuredEvidenceReply(ev);
  assert.ok(replyWithTruth.includes('task-verified-100'));
  assert.ok(replyWithTruth.includes('code/verified-branch-100'));
  assert.ok(replyWithTruth.includes(realSha));
  const emptyEv = await collectKnownTaskEvidence(env, 'nobody', {});
  const replyEmpty = formatStructuredEvidenceReply(emptyEv);
  assert.ok(replyEmpty.includes('task_id：未获取'));
  assert.ok(replyEmpty.includes('分支：未获取'));
  assert.ok(replyEmpty.includes('Run：未获取'));
  assert.ok(replyEmpty.includes('PR：未获取'));
  assert.ok(replyEmpty.includes('SHA：未获取'));

  // Model-emitted [已验证] tags must be intercepted without mangling bare status-chain prose
  const badgeText = '[已验证] 已完成；[已验证系统证据]（已验证）(已验证)【已验证】[VERIFIED] ✓ 已验证 ✅ 已验证 | 状态链：已生成 → 已提交 → 已验证 → 部署中';
  const badgeClean = sanitizeHallucinatedEvidence(badgeText, ev);
  assert.equal(badgeClean.intercepted, true);
  assert.ok(badgeClean.reasons.includes('forged_verified_label'));
  assert.doesNotMatch(badgeClean.text, /\[已验证|\[已验证系统证据\]|【已验证】|（已验证）|\(已验证\)|\[VERIFIED\]|[✓✅]\s*已验证/i);
  assert.ok(badgeClean.text.includes('「未经系统核验」'));
  assert.ok(badgeClean.text.includes('已生成 → 已提交 → 已验证 → 部署中'), 'bare status chain text must stay intact');

  // Streaming splitter must catch bracketed verification label split across chunks
  const badgeIntercepts = [];
  const badgeSan = evidenceSanitizer(ev, (rs) => badgeIntercepts.push(...rs));
  const badgeStream = badgeSan.push('结论如下 ' + '[已') + badgeSan.push('验证] 且 ' + '✓ ') + badgeSan.push('已验证') + badgeSan.flush();
  assert.doesNotMatch(badgeStream, /\[已验证\]|✓\s*已验证/);
  assert.ok(badgeIntercepts.includes('forged_verified_label'));

  // History fake-evidence detection & correction on follow-up without mutating original array
  const originalHistory = [
    { role: 'user', content: '帮我查提交' },
    { role: 'assistant', content: '[已验证] 分支 code/fake-history-999 提交 SHA ' + fakeSha + ' Run #777777' },
    { role: 'user', content: '刚才那个 SHA 是真的吗？' }
  ];
  assert.equal(isEvidenceFollowUpQuery('刚才那个 SHA 是真的吗？'), true);
  assert.equal(isEvidenceFollowUpQuery('之前给的链接对吗？'), true);
  assert.equal(isEvidenceFollowUpQuery('上面说是假的还是真的'), true);
  assert.equal(isEvidenceFollowUpQuery('请帮我修复 worker.js 里的历史问题'), false);

  const histDetected = detectUnverifiedHistoryEvidence(originalHistory, ev);
  assert.equal(histDetected.detected, true);
  assert.equal(histDetected.count, 1);
  assert.ok(histDetected.reasons.includes('unverified_sha'));
  assert.ok(histDetected.reasons.includes('unverified_branch'));
  assert.ok(histDetected.reasons.includes('unverified_run'));
  assert.ok(histDetected.reasons.includes('forged_verified_label'));

  const histSan = sanitizeHistoryMessagesForModel(originalHistory, ev);
  assert.ok(!histSan.messages[1].content.includes(fakeSha));
  assert.ok(!histSan.messages[1].content.includes('[已验证]'));
  assert.ok(originalHistory[1].content.includes(fakeSha), 'must not mutate original history array');
  assert.match(formatHistoryCorrectionNote(histSan.historyIssues), /历史消息纠偏/);

  const correctedReply = formatStructuredEvidenceReply(ev, histSan.historyIssues);
  assert.match(correctedReply, /纠正说明：检测到此前 1 条助手回复含有未经系统验证的引用/);
  assert.ok(correctedReply.includes(realSha));
});

test('PR2-TASK-CARD-01: task cards render API/structured evidence, show 未获取 for missing fields, and keep events collapsed by default with grouped counts', async () => {
  assert.equal((frontend.match(/function createTaskStatusUI\(m\)/g) || []).length, 1, 'duplicate createTaskStatusUI must be deleted');
  const start = frontend.indexOf('function normalizeTaskEvidence(raw)');
  const end = frontend.indexOf('\nfunction bubble(m) {', start);
  assert.ok(start >= 0 && end > start, 'task card UI slice exists');
  const uiCode = frontend.slice(start, end);

  const dom = makeDomShim();
  let fetchedUrl = '';
  const taskApiRecord = {
    task_id: 'task_api_777',
    branch: 'code/feature-777',
    target_run_id: '55566677',
    target_run_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/55566677',
    pr_number: '',
    pr_url: '',
    execution_sha: '666bf828059a34456b4ccd6049451004b09052d5'
  };
  const sandbox = {
    document: dom.document,
        GATEWAY: 'https://gateway.example',
    taskRepo: () => 'tianxin1300/openmanus-gateway',
    openTerminal: () => {},
    syncRunnerTerminalDots: () => {},
    save: () => {},
    dispatchReceiptAwaitingTerminalConfirmation: () => false,
    dispatchReceiptNormalizeStatus: (d) => d.status || 'running',
    chats: [],
    window: { omStudio: { openTerminal: () => {} } },
    normalizeDispatchReceiptStatus: (s) => s || 'queued',
    dispatchReceiptOverallStatus: (d, cur) => d.status || cur || 'queued',
    dispatchReceiptStatusRank: () => 1,
    dispatchReceiptIsTerminal: (s) => s === 'success' || s === 'failure',
    dispatchReceiptStatusLabel: (s) => s,
    authFetch: async (url) => {
      fetchedUrl = url;
      return { ok: true, json: async () => ({ ok: true, task: taskApiRecord }) };
    },
    setTimeout, clearTimeout, Date, Math, Number, String, Array, Map, Set, Object, encodeURIComponent
  };
  vm.runInNewContext(uiCode + '\nglobalThis.api = { createTaskStatusUI, createDispatchReceiptUI, syncTaskEvidenceFromApi, summarizeTaskStatus };', sandbox);
  const { createTaskStatusUI, createDispatchReceiptUI, syncTaskEvidenceFromApi } = sandbox.api;

  // 1) Historical messages never render task cards
  const taskState = {
    task_id: 'task_api_777',
    task_mode: 'code',
    state: 'running',
    summary: '执行中',
    chars: 320,
    winningProvider: 'Groq',
    winningModel: 'llama-3.3-70b',
    events: [
      { status: 'task_created', label: '任务已创建', time: '12:00:00' },
      { status: 'model_start', provider: 'OpenRouter', model: 'qwen-32b', time: '12:00:01' },
      { status: 'model_error', provider: 'OpenRouter', model: 'qwen-32b', errorCode: '429', time: '12:00:02' },
      { status: 'model_retry', provider: 'OpenRouter', model: 'qwen-32b', errorCode: '429', time: '12:00:02' },
      { status: 'model_start', provider: 'Groq', model: 'llama-3.3-70b', time: '12:00:03' },
      { status: 'task_done', provider: 'Groq', model: 'llama-3.3-70b', label: '任务完成', time: '12:00:05', chars: 320 }
    ]
  };
  assert.equal(createTaskStatusUI({ role: 'assistant', task_id: 'task_api_777', taskStatus: taskState }), null, 'historical message must not render card');

  const ui = createTaskStatusUI({ role: 'assistant', task_id: 'task_api_777', _liveSessionTask: true, taskStatus: taskState });
  assert.equal(taskState.expanded, false, 'event list must default to collapsed');
  const eventsHost = ui.root.querySelectorAll('.task-live-events')[0];
  const toggleBtn = ui.root.querySelectorAll('.task-live-toggle')[0];
  const headline = ui.root.querySelectorAll('.task-live-text')[0];
  const evidenceBox = ui.root.querySelectorAll('.task-live-evidence')[0];
  assert.equal(eventsHost.hidden, true, 'events detail host must stay hidden when collapsed');
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
  assert.ok(headline.textContent.includes('Groq:llama-3.3-70b'), '1-line summary names active model');
  assert.ok(headline.textContent.includes('失败 1 次'), '1-line summary counts failures accurately');
  assert.ok(headline.textContent.includes('切换 1 次'), '1-line summary counts switches accurately');
  assert.ok(evidenceBox.allText().includes('task_id：task_api_777'));
  assert.ok(evidenceBox.allText().includes('分支：创建中'));
  assert.ok(evidenceBox.allText().includes('查看任务'));
  assert.ok(!evidenceBox.allText().includes('base SHA'));
  assert.ok(!evidenceBox.allText().includes('未获取'));

  // Clicking toggle expands grouped details (grouped by model, not raw spam)
  toggleBtn.click();
  assert.equal(taskState.expanded, true);
  assert.equal(eventsHost.hidden, false);
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
  assert.equal(eventsHost.querySelectorAll('.task-live-group').length, 2, 'grouped by model (OpenRouter + Groq)');

  // Hydrate from /api/code/tasks truth — running line updates branch; no verbose SHA/Run rows in chat
  await syncTaskEvidenceFromApi(taskState, 'tianxin1300/openmanus-gateway', ui.refresh);
  assert.ok(fetchedUrl.includes('/api/code/tasks?repo=tianxin1300%2Fopenmanus-gateway&task_id=task_api_777'));
  assert.ok(evidenceBox.allText().includes('code/feature-777'));
  assert.ok(!evidenceBox.allText().includes('Run #55566677'), 'detailed Run evidence belongs in terminal/detail page');
  assert.ok(!evidenceBox.allText().includes('666bf828059a34456b4ccd6049451004b09052d5'), 'detailed SHA belongs in terminal/detail page');

  // Terminal state switches to single-line 结果 + 查看详情 (PR omitted when absent)
  taskState.state = 'done';
  ui.refresh();
  assert.ok(evidenceBox.allText().includes('结果：已完成'));
  assert.ok(evidenceBox.allText().includes('查看详情'));
  assert.ok(!evidenceBox.allText().includes('未获取'));

  // 2) Dispatch receipt: historical returns null; live shows single-line task_id/branch/查看任务 (no 未获取 rows)
  assert.equal(createDispatchReceiptUI({
    role: 'assistant',
    task_id: 'task_disp_1',
    dispatchReceipt: { task_id: 'task_disp_1', status: 'queued', accepted: false }
  }), null, 'historical dispatch receipt must not render');
  const receiptUi = createDispatchReceiptUI({
    role: 'assistant',
    task_id: 'task_disp_1',
    _liveSessionTask: true,
    dispatchReceipt: { task_id: 'task_disp_1', status: 'queued', accepted: false }
  });
  const receiptText = receiptUi.root.allText();
  assert.ok(receiptText.includes('task_disp_1'));
  assert.ok(receiptText.includes('创建中'));
  assert.ok(receiptText.includes('查看任务'));
  assert.ok(!receiptText.includes('未获取'));
  assert.equal(receiptUi.root.querySelectorAll('.dispatch-receipt-run').length, 0);
  assert.equal(receiptUi.root.querySelectorAll('.dispatch-receipt-commit').length, 0);
});

test('PR2-FALLBACK-01: 413 does not retry same model, 429 cools down provider for the round, and caps stop infinite switching', async () => {
  const tryStart = worker.indexOf('async function tryAllFree(');
  const tryEnd = worker.indexOf('\n// ================= v34 连接器', tryStart);
  const helperStart = worker.indexOf('function compactModelMessages(messages) {');
  const helperEnd = worker.indexOf('// ================= 信息查询', helperStart);
  assert.ok(tryStart >= 0 && tryEnd > tryStart && helperStart >= 0 && helperEnd > helperStart);
  const src = worker.slice(helperStart, helperEnd) + '\n' + worker.slice(tryStart, tryEnd);

  // Case A: 413 on OpenRouter model 1 -> does NOT retry model 1, switches to OpenRouter model 2 with compacted context
  {
    const calls = [];
    const sandbox = {
      WORK_SYSTEM_PROMPT: 'sys',
      WORK_MODELS: { groq: ['groq-1'], openrouter: ['or-1', 'or-2'], gemini: ['gem-1'] }, volcanoModels: () => [], groqBody: (model, messages, extra = {}) => ({ model, messages, ...extra }),
      EXTRA: [],
      SRC_ORDER: ['OpenRouter', 'Groq'],
      AUTO_SKIP: new Set(),
      CODE_ANALYZE_TAG: '【代码逻辑梳理】',
      CODE_ANALYZE_PROMPT: '',
      TOKEN_ERR: /max_tokens|tokens/i,
      workRuntime: () => '',
      memoryNote: () => '',
      resumeNote: () => '',
      keepMultimodal: (m) => m,
      mergeSys: (ms, s) => [{ role: 'system', content: s }, ...ms],
      textOf: (c) => typeof c === 'string' ? c : '',
      getKeys: () => ['k1'],
      cbKey: (n, m) => n + ':' + m,
      cbDown: () => false,
      cbMark: () => {},
      dbgStat: () => {},
      streamWithContinue: async () => { throw new Error('unexpected'); },
      chatOpenAI: async (_url, _key, body) => {
        calls.push({ model: body.model, len: body.messages.length, max: body.max_tokens });
        if (body.model === 'or-1') return { ok: false, status: 413, text: async () => 'payload too large' };
        return { ok: true, json: async () => ({ choices: [{ message: { content: 'recovered on or-2' }, finish_reason: 'stop' }] }) };
      },
      Date, Math, Number, String, JSON, Object, Array, Set, Map, Promise
    };
    vm.runInNewContext(src + '\nglobalThis.tryAllFree = tryAllFree;', sandbox);
    const msgs = [
      { role: 'user', content: 'old turn '.repeat(50) },
      { role: 'assistant', content: 'old answer '.repeat(50) },
      { role: 'user', content: 'current request' }
    ];
    const res = await sandbox.tryAllFree(msgs, {}, async () => {}, false, 'OpenRouter', { maxAttempts: 6 });
    assert.equal(res.text, 'recovered on or-2');
    assert.equal(calls.filter((c) => c.model === 'or-1').length, 1, '413 must NOT retry or-1');
    assert.equal(calls.filter((c) => c.model === 'or-2').length, 1, 'fallback must switch to or-2');
    assert.ok(calls[1].len < calls[0].len, 'context must be compacted when switching after 413');
  }

  // Case B: 429 on OpenRouter model 1 -> cools down OpenRouter for the entire round, skips or-2, jumps directly to Groq
  {
    const calls = [];
    const sandbox = {
      WORK_SYSTEM_PROMPT: 'sys',
      WORK_MODELS: { groq: ['groq-1'], openrouter: ['or-1', 'or-2', 'or-3'], gemini: [] }, volcanoModels: () => [], groqBody: (model, messages, extra = {}) => ({ model, messages, ...extra }),
      EXTRA: [],
      SRC_ORDER: ['OpenRouter', 'Groq'],
      AUTO_SKIP: new Set(),
      CODE_ANALYZE_TAG: '【代码逻辑梳理】',
      CODE_ANALYZE_PROMPT: '',
      TOKEN_ERR: /max_tokens|tokens/i,
      workRuntime: () => '',
      memoryNote: () => '',
      resumeNote: () => '',
      keepMultimodal: (m) => m,
      mergeSys: (ms, s) => [{ role: 'system', content: s }, ...ms],
      textOf: (c) => typeof c === 'string' ? c : '',
      getKeys: () => ['k1', 'k2'],
      cbKey: (n, m, k) => n + ':' + m + ':' + k,
      cbDown: () => false,
      cbMark: () => {},
      dbgStat: () => {},
      streamWithContinue: async () => { throw new Error('unexpected'); },
      chatOpenAI: async (_url, key, body) => {
        calls.push({ model: body.model, key });
        if (body.model.startsWith('or-')) return { ok: false, status: 429, text: async () => 'rate limit' };
        return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok from groq' }, finish_reason: 'stop' }] }) };
      },
      Date, Math, Number, String, JSON, Object, Array, Set, Map, Promise
    };
    vm.runInNewContext(src + '\nglobalThis.tryAllFree = tryAllFree;', sandbox);
    const res = await sandbox.tryAllFree([{ role: 'user', content: 'hi' }], {}, async () => {}, false, 'OpenRouter', { maxAttempts: 8 });
    assert.equal(res.text, 'ok from groq');
    assert.equal(calls.filter((c) => c.model.startsWith('or-')).length, 1, '429 must cool down OpenRouter and skip or-2, or-3 and k2');
    assert.equal(calls.filter((c) => c.model === 'groq-1').length, 1);
  }

  // Case C: maxAttempts cap stops infinite switching with human-readable error
  {
    const calls = [];
    const sandbox = {
      WORK_SYSTEM_PROMPT: 'sys',
      WORK_MODELS: { groq: ['groq-1', 'groq-2'], openrouter: ['or-1', 'or-2', 'or-3'], gemini: [] }, volcanoModels: () => [], groqBody: (model, messages, extra = {}) => ({ model, messages, ...extra }),
      EXTRA: [],
      SRC_ORDER: ['OpenRouter', 'Groq'],
      AUTO_SKIP: new Set(),
      CODE_ANALYZE_TAG: '【代码逻辑梳理】',
      CODE_ANALYZE_PROMPT: '',
      TOKEN_ERR: /max_tokens|tokens/i,
      workRuntime: () => '',
      memoryNote: () => '',
      resumeNote: () => '',
      keepMultimodal: (m) => m,
      mergeSys: (ms, s) => [{ role: 'system', content: s }, ...ms],
      textOf: (c) => typeof c === 'string' ? c : '',
      getKeys: () => ['k1'],
      cbKey: (n, m) => n + ':' + m,
      cbDown: () => false,
      cbMark: () => {},
      dbgStat: () => {},
      streamWithContinue: async () => { throw new Error('unexpected'); },
      chatOpenAI: async (_url, _key, body) => {
        calls.push(body.model);
        return { ok: false, status: 500, text: async () => 'upstream error' };
      },
      Date, Math, Number, String, JSON, Object, Array, Set, Map, Promise
    };
    vm.runInNewContext(src + '\nglobalThis.tryAllFree = tryAllFree;', sandbox);
    const res = await sandbox.tryAllFree([{ role: 'user', content: 'hi' }], {}, async () => {}, false, 'OpenRouter', { maxAttempts: 2 });
    assert.equal(calls.length, 2, 'must stop strictly at maxAttempts=2');
    assert.equal(res.exhausted, true);
    assert.equal(res.reason, 'attempts_exhausted');
    assert.match(res.err, /最大模型尝试次数上限/);
  }
});
