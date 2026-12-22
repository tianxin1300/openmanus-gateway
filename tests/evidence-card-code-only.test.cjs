'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const frontendSrc = fs.readFileSync(path.join(root, 'frontend', 'index.html'), 'utf8');

function extractSlice(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  const end = src.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `slice not found: ${startMarker} -> ${endMarker}`);
  return src.slice(start, end);
}

function makeDomShim() {
  class El {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.className = '';
      this.textContent = '';
      this.hidden = false;
      this.dataset = {};
      this.attrs = {};
      this.children = [];
      this.listeners = {};
      this.href = '';
      this.target = '';
      this.rel = '';
      this.type = '';
    }
    get childElementCount() { return this.children.length; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    appendChild(child) { this.children.push(child); return child; }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    replaceChildren(...nodes) { this.children = nodes.slice(); }
    querySelectorAll(sel) {
      const out = [];
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = (n) => {
        if (!n || typeof n !== 'object' || !Array.isArray(n.children)) return;
        for (const c of n.children) {
          if (cls && String(c.className || '').split(/\s+/).includes(cls)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    allText() {
      const parts = [];
      const walk = (n) => {
        if (!n) return;
        if (typeof n === 'string') { parts.push(n); return; }
        if (n.textContent) parts.push(n.textContent);
        if (Array.isArray(n.children)) n.children.forEach(walk);
      };
      walk(this);
      return parts.join('');
    }
  }
  return {
    document: {
      createElement: (tag) => new El(tag),
      createTextNode: (text) => ({ textContent: String(text || ''), children: [] })
    }
  };
}

function createUiSandbox(chats = [], opts = {}) {
  const uiCode = extractSlice(frontendSrc, 'function normalizeTaskEvidence(raw)', '\nfunction bubble(m) {');
  const dom = makeDomShim();
  const fetchedUrls = [];
  const sandbox = {
    document: dom.document,
    GATEWAY: 'https://gateway.example',
    syncRunnerTerminalDots: () => {},
    save: () => {},
    chats,
    window: {
      __omActiveTaskId: opts.globalActiveTaskId || 'task-global-latest-999',
      omStudio: {
        state: { project: opts.globalProject || 'tianxin1300/openmanus-gateway' },
        openTerminal: () => {}
      }
    },
    authFetch: async (url) => {
      fetchedUrls.push(url);
      return {
        ok: true,
        json: async () => ({
          ok: true,
          task: opts.apiTask || {
            task_id: 'task-code-001',
            branch: 'code/sample-001',
            base_sha: 'a'.repeat(40),
            target_run_id: '507800001',
            target_run_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/507800001',
            head_sha: 'b'.repeat(40)
          }
        })
      };
    },
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Number,
    String,
    Array,
    Map,
    Set,
    Object,
    encodeURIComponent
  };
  vm.runInNewContext(
    uiCode + '\nglobalThis.api = { createTaskStatusUI, resolveMessageTaskMode, isCodeExecutionEvidenceTask, resolveTaskEvidenceRepo };',
    sandbox
  );
  return { api: sandbox.api, fetchedUrls };
}

test('EVIDENCE-CARD-01: old writing/essay and plain chat conversations from different dates never render code evidence card or poll /api/code/tasks', async () => {
  const oldEssayChat = {
    id: 'chat-essay-2026-12-10',
    title: '人工智能伦理论文',
    msgs: [
      { at: Date.parse('2026-12-10T08:00:00Z'), role: 'user', task_id: 'task-essay-1210', task_mode: 'writing', text: '写一篇 3000 字关于 AI 伦理的论文' },
      {
        at: Date.parse('2026-12-10T08:02:00Z'),
        role: 'assistant',
        task_id: 'task-essay-1210',
        text: '这是一篇关于人工智能伦理的论文……',
        taskStatus: {
          task_id: 'task-essay-1210',
          state: 'done',
          summary: '任务完成',
          chars: 3120,
          autoPoll: false,
          events: [{ status: 'task_done', provider: 'Groq', model: 'llama-3.3-70b', label: '任务完成', time: '16:02:00', chars: 3120 }]
        }
      }
    ]
  };

  const oldPlainChat = {
    id: 'chat-plain-2026-12-15',
    title: '日常问答',
    msgs: [
      { at: Date.parse('2026-12-15T14:10:00Z'), role: 'user', task_id: 'task-chat-1215', task_mode: 'chat', text: '解释一下什么是光合作用' },
      {
        at: Date.parse('2026-12-15T14:10:15Z'),
        role: 'assistant',
        task_id: 'task-chat-1215',
        task_mode: 'chat',
        text: '光合作用是植物利用光能将二氧化碳和水转化为有机物的过程。',
        taskStatus: {
          task_id: 'task-chat-1215',
          task_mode: 'chat',
          state: 'running',
          summary: '执行中',
          autoPoll: false,
          evidence: { task_id: 'task-chat-1215' },
          events: []
        }
      }
    ]
  };

  const { api, fetchedUrls } = createUiSandbox([oldEssayChat, oldPlainChat]);

  for (const chat of [oldEssayChat, oldPlainChat]) {
    const am = chat.msgs[1];
    assert.equal(api.isCodeExecutionEvidenceTask(am, am.taskStatus), false, `${chat.id} must not be eligible`);
    assert.equal(api.resolveTaskEvidenceRepo(am, am.taskStatus), '', `${chat.id} must not fall back to global studio repo`);
    assert.equal(api.createTaskStatusUI(am), null, `${chat.id} historical message must not render any task card`);
    const liveAm = { ...am, _liveSessionTask: true };
    const ui = api.createTaskStatusUI(liveAm);
    const evBox = ui.root.querySelectorAll('.task-live-evidence')[0];
    assert.equal(evBox.hidden, true, `${chat.id} evidence box must stay hidden`);
    assert.equal(evBox.children.length, 0, `${chat.id} evidence box must be empty`);
    assert.equal(evBox.allText(), '', `${chat.id} must not render task_id/分支/Run/PR/SHA/未获取`);
    await ui.pollNow();
    ui.stop();
  }

  assert.equal(fetchedUrls.length, 0, 'non-code old conversations must never poll /api/code/tasks');
});

test('EVIDENCE-CARD-02: untyped historical messages, agent-without-receipt, and unbound code messages fail closed', async () => {
  const untypedChat = {
    id: 'chat-legacy-unknown',
    msgs: [
      { role: 'user', task_id: 'task-unknown-01', text: '帮我润色这段话' },
      {
        role: 'assistant',
        task_id: 'task-unknown-01',
        text: '润色完成。',
        taskStatus: {
          task_id: 'task-unknown-01',
          state: 'done',
          summary: '任务完成',
          autoPoll: false,
          evidence: { task_id: 'task-unknown-01' },
          events: []
        }
      }
    ]
  };
  const agentChat = {
    id: 'chat-agent-no-receipt',
    msgs: [
      { role: 'user', task_id: 'task-agent-02', task_mode: 'agent', text: '查一下当前状态' },
      {
        role: 'assistant',
        task_id: 'task-agent-02',
        task_mode: 'agent',
        taskStatus: { task_id: 'task-agent-02', task_mode: 'agent', state: 'done', summary: '完成', autoPoll: false, events: [] }
      }
    ]
  };
  const unboundCodeChat = {
    id: 'chat-code-no-taskid',
    msgs: [
      {
        role: 'assistant',
        task_mode: 'code',
        taskStatus: { task_mode: 'code', code_mode: true, state: 'running', summary: '缺少 task_id', autoPoll: false, events: [] }
      }
    ]
  };

  const { api, fetchedUrls } = createUiSandbox([untypedChat, agentChat, unboundCodeChat], {
    globalActiveTaskId: 'task-global-latest-999',
    globalProject: 'tianxin1300/openmanus-gateway'
  });

  for (const chat of [untypedChat, agentChat, unboundCodeChat]) {
    const am = chat.msgs[chat.msgs.length - 1];
    assert.equal(api.isCodeExecutionEvidenceTask(am, am.taskStatus), false, `${chat.id} must fail closed`);
    assert.equal(api.createTaskStatusUI(am), null, `${chat.id} historical message must return null`);
    const ui = api.createTaskStatusUI({ ...am, _liveSessionTask: true });
    const evBox = ui.root.querySelectorAll('.task-live-evidence')[0];
    assert.equal(evBox.hidden, true, `${chat.id} evidence box must be hidden`);
    assert.equal(evBox.children.length, 0);
    await ui.pollNow();
    ui.stop();
  }
  assert.equal(fetchedUrls.length, 0, 'fail-closed messages must not poll /api/code/tasks');
});

test('EVIDENCE-CARD-03: historical code messages hide cards; live code tasks show single-line task_id/branch/link and terminal result/detail link; mismatched task_id fails closed', async () => {
  const legacyCodeChat = {
    id: 'chat-legacy-code',
    msgs: [
      { role: 'user', task_id: 'task-code-001', task_mode: 'code', code_mode: true, text: '修改 worker.js' },
      {
        role: 'assistant',
        task_id: 'task-code-001',
        taskStatus: {
          task_id: 'task-code-001',
          repo: 'tianxin1300/openmanus-gateway',
          state: 'running',
          summary: '正在执行代码任务',
          autoPoll: false,
          evidence: { task_id: 'task-code-001', repo: 'tianxin1300/openmanus-gateway' },
          events: []
        }
      }
    ]
  };
  const mismatchedChat = {
    id: 'chat-mismatched',
    msgs: [
      { role: 'user', task_id: 'task-other-code', task_mode: 'code', code_mode: true, text: '上一个代码任务' },
      {
        role: 'assistant',
        task_id: 'task-different-msg',
        taskStatus: { task_id: 'task-different-msg', state: 'done', summary: '完成', autoPoll: false, events: [] }
      }
    ]
  };

  const { api, fetchedUrls } = createUiSandbox([legacyCodeChat, mismatchedChat]);

  const codeAm = legacyCodeChat.msgs[1];
  assert.equal(api.isCodeExecutionEvidenceTask(codeAm, codeAm.taskStatus), true);
  assert.equal(api.createTaskStatusUI(codeAm), null, 'historical code message must hide task card');
  codeAm._liveSessionTask = true;
  const codeUi = api.createTaskStatusUI(codeAm);
  const codeEvBox = codeUi.root.querySelectorAll('.task-live-evidence')[0];
  assert.equal(codeEvBox.hidden, false);
  assert.ok(codeEvBox.allText().includes('task_id：task-code-001'));
  assert.ok(codeEvBox.allText().includes('分支：创建中'));
  assert.ok(codeEvBox.allText().includes('查看任务'));
  await codeUi.pollNow();
  assert.equal(fetchedUrls.length, 1);
  assert.ok(fetchedUrls[0].includes('task_id=task-code-001'));
  assert.ok(codeEvBox.allText().includes('code/sample-001'));
  codeAm.taskStatus.state = 'done';
  codeUi.refresh();
  assert.ok(codeEvBox.allText().includes('结果：已完成'));
  assert.ok(codeEvBox.allText().includes('查看详情'));
  assert.ok(!codeEvBox.allText().includes('未获取'));
  codeUi.stop();

  const misAm = mismatchedChat.msgs[1];
  assert.equal(api.isCodeExecutionEvidenceTask(misAm, misAm.taskStatus), false, 'must not borrow task_mode across mismatched task_id');
  assert.equal(api.createTaskStatusUI(misAm), null);
  misAm._liveSessionTask = true;
  const misUi = api.createTaskStatusUI(misAm);
  assert.equal(misUi.root.querySelectorAll('.task-live-evidence')[0].hidden, true);
  misUi.stop();
});

test('EVIDENCE-CARD-04: send(), resendEdited(), requestReply(), and onTaskEvent() persist task_mode and gate task_evidence on codeMode', () => {
  assert.match(frontendSrc, /const am = \{at: Date\.now\(\), role: "assistant", task_id: taskId, task_mode: effectiveTaskMode, classification: effectiveClass/);
  assert.match(frontendSrc, /const am = \{at: Date\.now\(\), role: "assistant", task_id: um\.task_id, task_mode: editedMode\.taskMode, classification: editedClass/);
  assert.match(frontendSrc, /am\.taskStatus = \{task_id:chatTaskId,state:"running",task_mode:taskMode,code_mode:!!codeMode,repo:_initRepo,\.\.\.\(codeMode \? \{evidence:\{task_id:chatTaskId,repo:_initRepo\}\} : \{\}\)/);
  assert.match(frontendSrc, /if \(type === "task_evidence" && codeMode\) taskStatus\.evidence = mergeTaskEvidence\(taskStatus\.evidence, e \|\| \{\}\);/);
});
