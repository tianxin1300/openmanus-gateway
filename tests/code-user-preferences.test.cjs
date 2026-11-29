'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const start = worker.indexOf('const codePreferencesKey =');
const end = worker.indexOf('const codeMemoryKey =', start);
assert.ok(start >= 0 && end > start, 'preference helpers exist');
function load() {
  const sandbox = {
    String, Object, JSON, Date, RegExp,
    codeRepoOk: (env, repo) => String(env.CODE_REPOS || '').split(',').map(x => x.trim().toLowerCase()).includes(String(repo || '').trim().toLowerCase())
  };
  vm.runInNewContext(worker.slice(start, end) + '\nglobalThis.api = { codePreferencesNormalize, codePreferencesLoad, codePreferencesSave, codePreferencesPrompt };', sandbox);
  return sandbox.api;
}
function memory() {
  const data = new Map();
  return { data, KV: {
    async get(k, type) { const v = data.get(k); return type === 'json' && typeof v === 'string' ? JSON.parse(v) : v ?? null; },
    async put(k, v) { data.set(k, v); }
  }};
}
test('P2-PREF-001: preferences are saved and loaded only for the authenticated user and allowlisted repo', async () => {
  const api = load(), env = memory(); env.CODE_REPOS = 'owner/app';
  const saved = await api.codePreferencesSave(env, 'user-a', 'owner/app', { personal_style: '简洁、先验证再汇报', project_style: '沿用现有组件，不引新框架' });
  assert.equal(saved.ok, true);
  assert.match([...env.KV.data.keys()][0], /^code:preferences:user-a:owner\/app$/);
  const loaded = await api.codePreferencesLoad(env, 'user-a', 'owner/app');
  assert.equal(loaded.personal_style, '简洁、先验证再汇报');
  assert.equal(await api.codePreferencesLoad(env, 'user-b', 'owner/app'), null);
});
test('P2-PREF-002: preference writes reject repositories outside CODE_REPOS', async () => {
  const api = load(), env = memory(); env.CODE_REPOS = 'owner/allowed';
  const result = await api.codePreferencesSave(env, 'user-a', 'owner/denied', { personal_style: 'concise' });
  assert.equal(result.ok, false); assert.equal(result.status, 403); assert.equal(env.KV.data.size, 0);
});
test('P2-PREF-003: secret-like preferences are rejected instead of stored', async () => {
  const api = load(), env = memory(); env.CODE_REPOS = 'owner/app';
  for (const value of ['OPENAI_API_KEY=abcdef', 'password: hunter2', 'ghp_123456789012345678901234567890123456']) {
    const result = await api.codePreferencesSave(env, 'user-a', 'owner/app', { personal_style: value });
    assert.equal(result.ok, false); assert.equal(result.status, 400);
  }
  assert.equal(env.KV.data.size, 0);
});
test('P2-PREF-004: preference values are length-bounded and injected as style-only prompt context', async () => {
  const api = load();
  const normalized = api.codePreferencesNormalize({ personal_style: 'x'.repeat(2000), project_style: '保留现有结构' });
  assert.equal(normalized.value.personal_style.length, 1200);
  const prompt = api.codePreferencesPrompt(normalized.value);
  assert.match(prompt, /用户偏好/); assert.match(prompt, /项目风格/);
  assert.match(prompt, /与当前明确需求\/安全规则冲突时以当前需求和安全规则为准/);
});
test('P2-PREF-005: project task and legacy code-assist both load preference context before model invocation', () => {
  const projectStart = worker.indexOf('async function codeProject(');
  const projectEnd = worker.indexOf('async function codeConfirm(', projectStart);
  const project = worker.slice(projectStart, projectEnd);
  assert.match(project, /codePreferencesLoad\(env, user, proj\.repo\)/);
  assert.match(project, /codeEditRules\(proj\) \+ preferencePrompt/);
  const assistStart = worker.indexOf('async function codeAssist(');
  const assistEnd = worker.indexOf('// ===== v101', assistStart);
  const assist = worker.slice(assistStart, assistEnd);
  assert.match(assist, /codePreferencesLoad\(env, user, memRepo\)/);
  assert.match(assist, /codeLLM\(env, \[\{ role: "system", content: sys \}/);
});
test('P2-PREF-006: preferences API requires login and CODE_REPOS authorization for both read and write', () => {
  assert.match(worker, /path === "\/api\/code\/preferences" && \(request\.method === "GET" \|\| request\.method === "PUT"\)/);
  const routeStart = worker.indexOf('path === "/api/code/preferences"');
  const routeEnd = worker.indexOf('path === "/api/code/project-context"', routeStart);
  const route = worker.slice(routeStart, routeEnd);
  assert.ok(route.indexOf('if (!user)') < route.indexOf('codePreferencesLoad'));
  assert.match(route, /if \(!codeRepoOk\(env, repo\)\)/);
});
