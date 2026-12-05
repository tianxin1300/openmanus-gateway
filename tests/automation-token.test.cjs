'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(__dirname, '../frontend/index.html'), 'utf8');

test('正常登录令牌仍使用原来的 30 天 TTL', () => {
  assert.match(worker, /async function newToken\(env, user\)[\s\S]*?env\.KV\.put\("token:" \+ token, user, \{ expirationTtl: 30 \* 24 \* 3600 \}\)/);
});

test('Cron 自动化令牌单独存储且不设置 KV 自动过期', () => {
  assert.match(worker, /const token = "omcron_" \+ rand\(32\)/);
  assert.match(worker, /env\.KV\.put\("automation_token:" \+ hash, user\)/);
  assert.doesNotMatch(worker, /env\.KV\.put\("automation_token:" \+ hash, user, \{\s*expirationTtl/);
  assert.match(worker, /automation_token_index:/);
});

test('Cron 令牌仅允许模型 POST 与读取自己的 ProviderAccount 绑定', () => {
  assert.ok(worker.includes('const allowedChat = request.method === "POST" && url.pathname === "/v1/chat/completions";'));
  assert.ok(worker.includes('const allowedBindingRead = request.method === "GET" && url.pathname === "/api/provider-account-bindings/cron_issue_agent";'));
  assert.ok(worker.includes('if (!allowedChat && !allowedBindingRead) return null;'));
  assert.ok(worker.includes("if (/^Bearer\\s+omcron_/.test(authHeader)"));
  assert.match(worker, /自动化令牌无效或已撤销/);
});
test('Cron 令牌不能读取其他服务绑定、修改绑定或访问工具接口', async () => {
  const start = worker.indexOf('async function userFromReq(request, env, url, bodyToken) {');
  const end = worker.indexOf('async function feishuAdminAuth(', start);
  const source = worker.slice(start, end);
  const sandbox = { AG_RE: /^\/api\/(agent\/(tool|cron)\/|translate$|places\/(nearby|route|suggest|where)$)/, sameStr: (a, b) => String(a) === String(b), sha256Hex: async value => 'hash:' + value };
  vm.runInNewContext(source + '\nglobalThis.resolveUser = userFromReq;', sandbox);
  const env = { AGENT_TOOL_KEY: 'service-secret', AGENT_USER: 'agent-owner', KV: { get: async key => key === 'automation_token:hash:omcron_test_token' ? 'cron-owner' : null } };
  const resolve = (method, path) => sandbox.resolveUser(new Request('https://gateway.test' + path, { method, headers: { Authorization: 'Bearer omcron_test_token' }, body: method === 'POST' ? '{}' : undefined }), env, new URL('https://gateway.test' + path), '');
  assert.equal(await resolve('GET', '/api/provider-account-bindings/cron_issue_agent'), 'cron-owner');
  assert.equal(await resolve('POST', '/v1/chat/completions'), 'cron-owner');
  for (const [method, path] of [['GET', '/api/provider-account-bindings/dify_agent'], ['PUT', '/api/provider-account-bindings/cron_issue_agent'], ['DELETE', '/api/provider-account-bindings/cron_issue_agent'], ['POST', '/api/agent/tool/search'], ['GET', '/api/automation-token']]) {
    assert.equal(await resolve(method, path), null, method + ' ' + path + ' must be denied');
  }
});

test('自动化令牌管理要求正常登录，并支持查看、轮换和撤销', () => {
  const start = worker.indexOf('if (path === "/api/automation-token"');
  const end = worker.indexOf('// ---- 账号', start);
  const route = worker.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(route, /userFromReq\(request, env, url\)/);
  assert.match(route, /request\.method === "GET"/);
  assert.match(route, /\["GET", "POST", "DELETE"\]/);
  assert.match(route, /request\.method === "DELETE"/);
  assert.match(route, /env\.KV\.delete\("automation_token:" \+ current\.hash\)/);
});

test('个人中心提供独立 Cron 令牌生成、复制、撤销，不保存到本地存储', () => {
  assert.match(frontend, /Cron Issue Agent 自动化令牌/);
  assert.match(frontend, /生成 Cron 专用长期令牌/);
  assert.match(frontend, /复制自动化令牌/);
  assert.match(frontend, /撤销自动化令牌/);
  assert.match(frontend, /仅授权 POST \/v1\/chat\/completions 和 GET \/api\/provider-account-bindings\/cron_issue_agent/);
  assert.doesNotMatch(frontend, /localStorage\.setItem\([^\n]*automation/i);
});

test('PR 60 Pages preview may target only its dedicated preview Worker', () => {
  assert.ok(frontend.includes('location.hostname.endsWith(".pages.dev")'));
  assert.match(frontend, /openmanus-gateway-pr60-preview/);
  assert.ok(frontend.includes('workers\\.dev'));
});
