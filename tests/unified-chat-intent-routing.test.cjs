'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const workerSrc = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontendSrc = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const studioSrc = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');
const workerPromise = import('../worker.js').then((mod) => mod.default);

function extractWorkerClassifier() {
  const start = workerSrc.indexOf('const CHAT_INTENT_VALUES =');
  const end = workerSrc.indexOf('// ===== 唯一的聊天核心：');
  assert.ok(start > 0 && end > start, 'classifier declarations must exist in worker.js');
  const code = workerSrc.slice(start, end);
  const sandbox = { JSON, String, Number, Object, Array, RegExp, Math };
  vm.runInNewContext(
    code + '\nglobalThis.__cls = { CHAT_INTENT_VALUES, CHAT_INTENT_LABELS, PLAN_READONLY_SYSTEM_PROMPT, normalizeChatIntentValue, buildIntentClassification, parseServerChatDispatch, isExplicitExecutionOverride, isReadOnlyPlanIntent, isExplicitCodeEditIntent, isExplicitAgentToolIntent, isExplicitRepoQueryIntent, isDirectQaOrWritingIntent, classifyChatIntent };',
    sandbox
  );
  return sandbox.__cls;
}

function makeKV(initial = []) {
  const rows = new Map(initial);
  const puts = [];
  return {
    rows,
    puts,
    async get(key, type) {
      const value = rows.get(String(key));
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : String(value);
    },
    async put(key, value) {
      puts.push(String(key));
      rows.set(String(key), String(value));
    },
    async delete(key) { rows.delete(String(key)); },
    async list({ prefix = '' } = {}) {
      return { keys: [...rows.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
    }
  };
}

function makeAuthKV(user = 'alice', token = 'tok-alice') {
  return makeKV([['token:' + token, user]]);
}

function mockModelFetch(responseText, calls = []) {
  return async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/models')) {
      return new Response(JSON.stringify({ data: [{ id: 'openai/gpt-oss-120b' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (target.endsWith('/chat/completions')) {
      const body = JSON.parse(String(init.body || '{}'));
      calls.push({ url: target, body });
      return new Response(JSON.stringify({
        id: 'mock-id',
        choices: [{ message: { role: 'assistant', content: responseText }, finish_reason: 'stop' }]
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
    throw new Error('Unexpected external fetch in ROUTE test: ' + target);
  };
}

// ROUTE-001: 4 legacy mode buttons / toggles removed from UI
test('ROUTE-001: Direct/Plan/Agent/Code mode buttons and toggles are removed while auto-intent indicator exists', () => {
  assert.doesNotMatch(frontendSrc, /id="intent-mode-switch"/);
  assert.doesNotMatch(frontendSrc, /id="agent-mode-toggle"/);
  assert.doesNotMatch(studioSrc, /id="om-code-toggle"|#om-code-toggle/);
  assert.doesNotMatch(studioSrc, /KEY_ON\s*=\s*["']om_code_mode["']/);
  assert.match(frontendSrc, /id="auto-intent-indicator"/);
  assert.match(frontendSrc, /服务端自动识别/);
});

// ROUTE-002: Studio fetch interceptor no longer auto-injects code_mode
test('ROUTE-002: frontend/studio.js no longer wraps window.fetch to inject code_mode', () => {
  assert.doesNotMatch(studioSrc, /window\.fetch\s*=\s*async?\s*\(/);
  assert.doesNotMatch(studioSrc, /\.code_mode\s*=\s*true/);
  assert.match(studioSrc, /sel\.id\s*=\s*"om-code-project"/);
  assert.match(studioSrc, /om-both-start/);
});

// ROUTE-003: Classification schema contract
test('ROUTE-003: classifyChatIntent returns the complete unified schema', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const res = await classifyChatIntent('你好');
  assert.equal(res.intent, 'direct');
  assert.equal(res.classifier, 'deterministic');
  assert.equal(res.correctable, true);
  assert.equal(res.read_only, false);
  assert.equal(res.task_mode, 'chat');
  assert.equal(typeof res.reason, 'string');
  assert.ok(res.reason.length > 0);
  assert.equal(typeof res.confidence, 'number');
  assert.ok(res.confidence >= 0 && res.confidence <= 1);
});

// ROUTE-004: P0 explicit code edit/fix on project files -> code
test('ROUTE-004: P0 explicit code edit and fix requests classify as code deterministically', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '帮我修改 worker.js 里的分类逻辑',
    '修复 frontend/index.html 的渲染问题',
    '重构 tests/example.test.cjs 的断言',
    '更新 wrangler.toml 中的超时配置'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'code', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
    assert.equal(res.code_action, 'edit', prompt);
    assert.equal(res.read_only, false, prompt);
    assert.equal(res.task_mode, 'code', prompt);
  }
});

// ROUTE-005: P0 explicit create/new/write/generate project files -> code
test('ROUTE-005: P0 explicit create/new/write/generate file requests classify as code', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '在仓库里新建 tests/example.test.cjs',
    '创建一个 README.md 说明文件',
    '写一个 src/helper.js 工具模块',
    '生成新的 worker.js 路由补丁'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'code', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
  }
});

// ROUTE-006: P1 explicit repo queries / PR status / branches / commits / run tests -> code
test('ROUTE-006: P1 repo inspection, PR status, branch/commit lookup, and test runs classify as code', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '查一下 PR #2395 的状态',
    '列出仓库最近的分支和提交记录',
    '读取 worker.js 第 100 行附近的内容',
    '跑一下测试看看有没有失败'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'code', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
    assert.equal(res.code_action, 'query', prompt);
  }
});

// ROUTE-007: P2 explicit tool execution / Feishu / workflow_dispatch / external systems -> agent
test('ROUTE-007: P2 Feishu, workflow_dispatch, external tool execution, and explicit execute classify as agent', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '触发 workflow_dispatch 运行验证',
    '给飞书发一条消息通知团队',
    '直接执行这个任务',
    '调用工具部署到测试环境'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'agent', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
    assert.equal(res.task_mode, 'agent', prompt);
  }
});

// ROUTE-008: Structured valid workflow dispatch JSON -> agent
test('ROUTE-008: valid structured workflow dispatch JSON classifies as agent with structured_dispatch flag', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const payload = JSON.stringify({
    protocol_version: 1,
    target_workflow: 'verify-project.yml',
    target_ref: 'main',
    target_inputs: { request_id: 'req-001' }
  });
  const res = await classifyChatIntent(payload);
  assert.equal(res.intent, 'agent');
  assert.equal(res.classifier, 'deterministic');
  assert.equal(res.structured_dispatch, true);
});

// ROUTE-009: Invalid structured dispatch JSON stays agent with dispatch_error metadata
test('ROUTE-009: invalid structured dispatch JSON is caught deterministically without silent fallback', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const res = await classifyChatIntent('{"target_workflow":"verify-project.yml","target_ref":"main"}');
  assert.equal(res.intent, 'agent');
  assert.equal(res.classifier, 'deterministic');
  assert.ok(res.dispatch_error);
  assert.equal(res.dispatch_error.errorCode, 'missing_dispatch_fields');
});

// ROUTE-010: P3 read-only Plan intent checked before P0 so negated edit stays Plan
test('ROUTE-010: P3 read-only Plan overrides P0 when user asks to plan first and not modify yet', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '先规划一下修改 worker.js 的步骤，暂时不要修改',
    '先给计划，不要改文件',
    '只设计方案，暂不执行',
    '先拆解任务步骤，暂时别动手改代码'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'plan', prompt);
    assert.equal(res.read_only, true, prompt);
    assert.equal(res.task_mode, 'plan', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
  }
});

// ROUTE-011: Explicit execution overrides previous Plan intent
test('ROUTE-011: explicit execution overrides stale previous_intent=plan', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const res = await classifyChatIntent('按计划执行', { previous_intent: 'plan' });
  assert.equal(res.intent, 'agent');
  assert.equal(res.overrides_previous_plan, true);
  assert.equal(res.read_only, false);
});

// ROUTE-012: P4 general Q&A, explanation, translation, essay writing, casual chat -> direct
test('ROUTE-012: P4 Q&A, explanation, translation, writing article, and greetings classify as direct', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  for (const prompt of [
    '你好',
    '解释一下什么是 HTTP 404',
    '把这句话翻译成英文',
    '帮我写一篇关于 AI 协作的论文',
    '不要修改 worker.js，只解释原因'
  ]) {
    const res = await classifyChatIntent(prompt);
    assert.equal(res.intent, 'direct', prompt);
    assert.equal(res.classifier, 'deterministic', prompt);
    assert.equal(res.read_only, false, prompt);
    assert.equal(res.task_mode, 'chat', prompt);
  }
});

// ROUTE-013: Writing article does not misroute to code even with "写"
test('ROUTE-013: long-form article writing without file target stays direct, not code', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const res = await classifyChatIntent('请撰写一篇项目架构说明书和白皮书');
  assert.equal(res.intent, 'direct');
  assert.equal(res.classifier, 'deterministic');
});

// ROUTE-014: P5 ambiguous input invokes model fallback when enabled
test('ROUTE-014: P5 ambiguous input uses model_fallback when enabled', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  let called = 0;
  const res = await classifyChatIntent('帮我处理一下这件事', {
    allowModelFallback: true,
    modelClassify: async () => {
      called++;
      return JSON.stringify({ intent: 'plan', reason: '语义模糊，建议先规划', confidence: 0.72 });
    }
  });
  assert.equal(called, 1);
  assert.equal(res.intent, 'plan');
  assert.equal(res.classifier, 'model_fallback');
  assert.equal(res.confidence, 0.72);
});

// ROUTE-015: Model fallback NEVER overrides deterministic matches
test('ROUTE-015: model fallback is never called when deterministic rule matches', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  let called = 0;
  const res = await classifyChatIntent('帮我修复 worker.js 的 bug', {
    allowModelFallback: true,
    modelClassify: async () => {
      called++;
      return JSON.stringify({ intent: 'direct', reason: 'wrong override', confidence: 0.99 });
    }
  });
  assert.equal(called, 0);
  assert.equal(res.intent, 'code');
  assert.equal(res.classifier, 'deterministic');
});

// ROUTE-016: Model fallback failure gracefully degrades to direct
test('ROUTE-016: model fallback error degrades gracefully to direct without throwing', async () => {
  const { classifyChatIntent } = extractWorkerClassifier();
  const res = await classifyChatIntent('帮我处理一下那个东西', {
    allowModelFallback: true,
    modelClassify: async () => { throw new Error('upstream timeout'); }
  });
  assert.equal(res.intent, 'direct');
  assert.equal(res.classifier, 'deterministic');
  assert.equal(res.fallback_reason, 'model_unavailable');
});

// ROUTE-017: POST /api/chat/classify enforces authentication (401)
test('ROUTE-017: POST /api/chat/classify rejects unauthenticated requests with 401', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const res = await worker.fetch(new Request('https://worker.test/api/chat/classify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: '你好' })
  }), { KV }, { waitUntil() {} });
  assert.equal(res.status, 401);
});

// ROUTE-018: POST /api/chat/classify rejects invalid correction_intent (400)
test('ROUTE-018: POST /api/chat/classify returns 400 on invalid correction_intent and empty text', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const emptyRes = await worker.fetch(new Request('https://worker.test/api/chat/classify', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
    body: JSON.stringify({ text: '   ' })
  }), { KV }, { waitUntil() {} });
  assert.equal(emptyRes.status, 400);

  const badCorr = await worker.fetch(new Request('https://worker.test/api/chat/classify', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
    body: JSON.stringify({ text: '你好', correction_intent: 'sudo_admin' })
  }), { KV }, { waitUntil() {} });
  assert.equal(badCorr.status, 400);
});

// ROUTE-019: POST /api/chat/classify supports valid user correction without side effects
test('ROUTE-019: POST /api/chat/classify handles valid user_correction with security boundary note and zero KV writes', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const res = await worker.fetch(new Request('https://worker.test/api/chat/classify', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
    body: JSON.stringify({
      text: '帮我修复 worker.js',
      previous_intent: 'code',
      correction_intent: 'plan'
    })
  }), { KV }, { waitUntil() {} });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.classification.intent, 'plan');
  assert.equal(body.classification.classifier, 'user_correction');
  assert.equal(body.classification.read_only, true);
  assert.equal(body.classification.corrected_from, 'code');
  assert.match(body.note, /ACL|Manifest|Tool Policy/);
  assert.equal(KV.puts.length, 0, 'classify endpoint must never write to KV');
});

// ROUTE-020: /api/chat readOnlyPlan executes zero tools and uses PLAN_READONLY_SYSTEM_PROMPT
test('ROUTE-020: /api/chat routes Plan requests to read-only executor with PLAN_READONLY_SYSTEM_PROMPT and zero tool calls', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const modelCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockModelFetch('1. 分析目标\n2. 设计方案\n3. 等待确认', modelCalls);
  try {
    const res = await worker.fetch(new Request('https://worker.test/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        text: '先规划一下修改 worker.js 的方案，暂时不要修改',
        task_id: 'task-route-plan-readonly-01',
        command_mode: false
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.intent_classification.intent, 'plan');
    assert.equal(body.intent_classification.read_only, true);
    assert.deepEqual(body.steps || [], []);
    assert.ok(modelCalls.length >= 1, 'LLM should be called for read-only planning');
    const firstSys = (modelCalls[0].body.messages || []).find((m) => m.role === 'system');
    assert.ok(firstSys && firstSys.content.includes('严格只读规划模式'), 'PLAN_READONLY_SYSTEM_PROMPT must be injected');
    assert.ok(!modelCalls[0].body.tools, 'no tools may be attached in read-only Plan mode');
    const audit = JSON.parse(KV.rows.get('execution:channel:web_chat:task-route-plan-readonly-01'));
    assert.equal(audit.events[1].intent, 'web_chat_plan_readonly');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ROUTE-021: /v1/chat/completions preserves OpenAI compatibility and exposes intent_classification
test('ROUTE-021: /v1/chat/completions stays OpenAI-compatible and includes intent_classification', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const modelCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockModelFetch('HTTP 404 表示资源未找到。', modelCalls);
  try {
    const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        messages: [{ role: 'user', content: '解释一下什么是 HTTP 404' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.object, 'chat.completion');
    assert.ok(Array.isArray(body.choices) && body.choices.length === 1);
    assert.equal(body.choices[0].message.role, 'assistant');
    assert.equal(body.choices[0].finish_reason, 'stop');
    assert.equal(body.intent_classification.intent, 'direct');
    assert.equal(body.intent_classification.classifier, 'deterministic');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ROUTE-022: Stale code_mode:true cannot override explicit read-only Plan on /v1/chat/completions
test('ROUTE-022: /v1/chat/completions blocks stale code_mode when user requests read-only Plan', async () => {
  const worker = await workerPromise;
  const KV = makeAuthKV();
  const modelCalls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockModelFetch('只读规划完成，未修改仓库。', modelCalls);
  try {
    const res = await worker.fetch(new Request('https://worker.test/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer tok-alice' },
      body: JSON.stringify({
        stream: false,
        code_mode: true,
        messages: [{ role: 'user', content: '先给一个修改 worker.js 的计划，暂时不要改' }]
      })
    }), { KV, GROQ_API_KEY: 'test-key' }, { waitUntil() {} });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.intent_classification.intent, 'plan');
    assert.equal(body.intent_classification.read_only, true);
    assert.equal(body.choices[0].message.content, '只读规划完成，未修改仓库。');
    assert.ok(modelCalls.length >= 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ROUTE-023: /v1/chat/completions SSE stream emits intent_classification event
test('ROUTE-023: /v1/chat/completions emits intent_classification SSE event on streaming requests', async () => {
  assert.match(workerSrc, /if\s*\(wantStream\)\s*await\s+emitTaskEvent\("intent_classification",\s*\{\s*classification:\s*serverIntent\s*\}\)/);
  assert.match(workerSrc, /intent_classification:\s*serverIntent/);
});

// ROUTE-024: Global Plan prompt injection removed from buildMessages()
test('ROUTE-024: buildMessages injects Plan prompt strictly per turn instead of globally', () => {
  const bmStart = frontendSrc.indexOf('function buildMessages(c, am)');
  const bmEnd = frontendSrc.indexOf('async function requestReply(c, am)');
  assert.ok(bmStart > 0 && bmEnd > bmStart);
  const bmSrc = frontendSrc.slice(bmStart, bmEnd);
  assert.match(bmSrc, /um\.classification\s*&&\s*um\.classification\.intent\s*===\s*"plan"/);
  assert.match(bmSrc, /Plan（只读规划）/);
  assert.match(bmSrc, /本轮只读/);
  assert.doesNotMatch(bmSrc, /document\.getElementById\(["']intent-mode-switch["']\)/);
  assert.doesNotMatch(bmSrc, /planModeOn/);
});

// ROUTE-025: Classification UI bar uses safe textContent and supports user correction
test('ROUTE-025: createIntentClassificationBar displays classification with textContent and correction button', () => {
  const barStart = frontendSrc.indexOf('function createIntentClassificationBar(m)');
  const barEnd = frontendSrc.indexOf('function createTaskStatusUI(m)');
  assert.ok(barStart > 0 && barEnd > barStart);
  const barSrc = frontendSrc.slice(barStart, barEnd);
  assert.match(barSrc, /本轮执行类型：/);
  assert.match(barSrc, /纠正分类/);
  assert.match(barSrc, /correction_intent:\s*targetIntent/);
  assert.match(barSrc, /textContent\s*=/);
  assert.doesNotMatch(barSrc, /innerHTML\s*=/);
});
