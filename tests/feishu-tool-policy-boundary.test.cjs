'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');

function sourceBetween(startText, endText) {
  const start = worker.indexOf(startText);
  const end = worker.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, 'source range exists: ' + startText);
  return worker.slice(start, end);
}

function loadAdminAuth() {
  const source = sourceBetween('async function feishuAdminAuth(', '\nconst getKeys =');
  const sandbox = {
    URL, String,
    sameStr: (a, b) => String(a) === String(b),
    userFromReq: async request => {
      const token = String(request.headers.get('Authorization') || '').replace(/^Bearer\s+/, '');
      return token === 'admin-token' ? 'owner-account' : token === 'other-token' ? 'other-account' : null;
    }
  };
  vm.runInNewContext(source + '\nglobalThis.auth = feishuAdminAuth;', sandbox);
  return sandbox.auth;
}

test('FEISHU-ADMIN-001: diagnostic auth requires a bearer token and configured owner account', async () => {
  const auth = loadAdminAuth();
  const env = { AGENT_USER: 'owner-account' };
  const missing = await auth(new Request('https://gateway.test/api/feishu/logs'), env, new URL('https://gateway.test/api/feishu/logs'));
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 401);
  const other = await auth(new Request('https://gateway.test/api/feishu/logs', { headers: { Authorization: 'Bearer other-token' } }), env, new URL('https://gateway.test/api/feishu/logs'));
  assert.equal(other.ok, false);
  assert.equal(other.status, 403);
  const owner = await auth(new Request('https://gateway.test/api/feishu/logs', { headers: { Authorization: 'Bearer admin-token' } }), env, new URL('https://gateway.test/api/feishu/logs'));
  assert.equal(owner.ok, true);
  assert.equal(owner.user, 'owner-account');
});

test('FEISHU-ADMIN-002: Feishu diagnostic routes authenticate before reading logs, tables or running plans', () => {
  const targets = [
    ['async function feishuLogs(', 'async function feishuRelayLog(', 'fsLogList'],
    ['async function feishuToolCheck(', 'async function feishuBindStart(', 'fsTables'],
    ['async function feishuSelfTest(', 'async function handle(request, env, ctx)', 'fsEncryptText'],
    ['async function feishuAgentPlan(', '// ---------- 只读自检', 'fsLLMMsgs']
  ];
  for (const [start, end, sensitive] of targets) {
    const source = sourceBetween(start, end);
    const authAt = source.indexOf('feishuAdminAuth(');
    const sensitiveAt = source.indexOf(sensitive);
    assert.ok(authAt >= 0 && sensitiveAt > authAt, start + ' must authenticate before ' + sensitive);
  }
  assert.match(worker, /feishuSelfTest\(request, env\)/);
});

test('FEISHU-ADMIN-003: agent-plan rejects undeclared args before invoking a read tool', async () => {
  const policy = sourceBetween('function fsToolPolicyCheck(', '\nconst fsIsWrite =');
  const plan = sourceBetween('async function feishuAgentPlan(', '// ---------- 只读自检');
  let calls = 0;
  const tool = { name: 'read_data', params: 'query: search text', write: false, run: async () => { calls++; return { ok: true, text: 'data' }; } };
  const sandbox = {
    URL, Request, Date, String, JSON, Array, Math, crypto: { randomUUID: () => 'feishu-plan-test-task' },
    FS_BUILD: 'test', FS_AGENT_MAX_STEPS: 2, FS_TOOLS: [tool],
    WORK_SYSTEM_PROMPT: '',
    fsTables: () => ({}), workRuntime: () => '', fsAgentSystem: () => '',
    feishuAdminAuth: async () => ({ ok: true, user: 'owner-account' }),
    providerServiceBindingLoad: async () => ({ ok: true, provider_account_id: 'a'.repeat(32), provider_model: 'test-model', fallback_account_ids: [] }),
    fsLLMMsgs: async () => JSON.stringify({ tool: 'read_data', args: { query: 'x', bypass: true } }),
    fsAgentParse: raw => JSON.parse(raw),
    fsIsWrite: () => false,
    json: body => ({ body, status: 200 })
  };
  vm.runInNewContext(policy + '\n' + plan + '\nglobalThis.plan = feishuAgentPlan;', sandbox);
  const url = new URL('https://gateway.test/api/feishu/agent-plan?text=hello');
  const result = await sandbox.plan(new Request(url), { AGENT_USER: 'owner-account' }, {}, url);
  assert.equal(calls, 0);
  assert.equal(result.body.stopped, '工具参数策略拒绝');
  assert.equal(result.body.trace[0].executed, false);
});

test('FEISHU-ADMIN-004: agent-plan still executes a valid read tool after policy approval', async () => {
  const policy = sourceBetween('function fsToolPolicyCheck(', '\nconst fsIsWrite =');
  const plan = sourceBetween('async function feishuAgentPlan(', '// ---------- 只读自检');
  let calls = 0, round = 0;
  const tool = { name: 'read_data', params: 'query: search text', write: false, run: async (_cx, args) => { calls++; assert.equal(args.query, 'x'); return { ok: true, text: 'data' }; } };
  const sandbox = {
    URL, Request, Date, String, JSON, Array, Math, crypto: { randomUUID: () => 'feishu-plan-test-task' },
    FS_BUILD: 'test', FS_AGENT_MAX_STEPS: 2, FS_TOOLS: [tool],
    WORK_SYSTEM_PROMPT: '',
    fsTables: () => ({}), workRuntime: () => '', fsAgentSystem: () => '',
    feishuAdminAuth: async () => ({ ok: true, user: 'owner-account' }),
    providerServiceBindingLoad: async () => ({ ok: true, provider_account_id: 'a'.repeat(32), provider_model: 'test-model', fallback_account_ids: [] }),
    fsLLMMsgs: async () => ++round === 1 ? JSON.stringify({ tool: 'read_data', args: { query: 'x' } }) : JSON.stringify({ reply: 'done' }),
    fsAgentParse: raw => JSON.parse(raw),
    fsIsWrite: () => false,
    fsToolPolicyExecute: async (cx, tool, args) => {
      assert.equal(cx.memoryUser,'owner-account');
      assert.equal(cx.agentId,'feishu-agent-plan');
      return await tool.run(cx,args);
    },
    json: body => ({ body, status: 200 })
  };
  vm.runInNewContext(policy + '\n' + plan + '\nglobalThis.plan = feishuAgentPlan;', sandbox);
  const url = new URL('https://gateway.test/api/feishu/agent-plan?text=hello');
  const result = await sandbox.plan(new Request(url), { AGENT_USER: 'owner-account' }, {}, url);
  assert.equal(calls, 1);
  assert.equal(result.body.final.reply, 'done');
});

test('FEISHU-ADMIN-005: agent-plan rejects missing ProviderAccount binding before any model or tool call', async () => {
  const plan = sourceBetween('async function feishuAgentPlan(', '// ---------- 只读自检');
  let modelCalls = 0, toolCalls = 0;
  const tool = { name: 'read_data', params: 'query: search text', write: false, run: async () => { toolCalls++; return { ok: true, text: 'data' }; } };
  const sandbox = {
    URL, Request, Date, String, JSON, Array, Math, crypto: { randomUUID: () => 'feishu-plan-test-task' },
    FS_BUILD: 'test', FS_AGENT_MAX_STEPS: 2, FS_TOOLS: [tool],
    WORK_SYSTEM_PROMPT: '', fsTables: () => ({}), workRuntime: () => '', fsAgentSystem: () => '',
    feishuAdminAuth: async () => ({ ok: true, user: 'owner-account' }),
    providerServiceBindingLoad: async () => ({ ok: false, code: 'SERVICE_BINDING_NOT_CONFIGURED' }),
    fsLLMMsgs: async () => { modelCalls++; return JSON.stringify({ tool: 'read_data', args: { query: 'x' } }); },
    fsAgentParse: raw => JSON.parse(raw), fsIsWrite: () => false,
    json: (body, status) => ({ body, status })
  };
  vm.runInNewContext(plan + '\nglobalThis.plan = feishuAgentPlan;', sandbox);
  const url = new URL('https://gateway.test/api/feishu/agent-plan?text=hello');
  const result = await sandbox.plan(new Request(url), { AGENT_USER: 'owner-account' }, {}, url);
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'SERVICE_BINDING_NOT_CONFIGURED');
  assert.equal(modelCalls, 0);
  assert.equal(toolCalls, 0);
});
