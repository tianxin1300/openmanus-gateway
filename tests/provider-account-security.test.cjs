'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { webcrypto } = require('node:crypto');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const helperStart = worker.indexOf('// ===== ProviderAccount G0:');
const helperEnd = worker.indexOf('function keepMultimodal(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'ProviderAccount helper block exists');
const helperSource = worker.slice(helperStart, helperEnd);
const mutationClassStart=worker.indexOf('export class ProviderAccountMutationDO');
const mutationClassEnd=worker.indexOf('export default WORKER_DEFAULT;',mutationClassStart);
assert.ok(mutationClassStart>=0&&mutationClassEnd>mutationClassStart,'ProviderAccountMutationDO class exists');
const mutationClassSource=worker.slice(mutationClassStart,mutationClassEnd).replace('export class ProviderAccountMutationDO','class ProviderAccountMutationDO');

function makeKv() {
  const values = new Map();
  const fail = { put: null, delete: null, get: null, list: null };
  return {
    values, fail,
    async get(key, type) {
      if (fail.get) throw new Error('injected get failure');
      const value = values.get(key);
      if (type === 'json' && typeof value === 'string') return JSON.parse(value);
      return value == null ? null : value;
    },
    async put(key, value) {
      if (fail.put && fail.put(key)) throw new Error('injected put failure');
      values.set(key, value);
    },
    async delete(key) {
      if (fail.delete && fail.delete(key)) throw new Error('injected delete failure');
      values.delete(key);
    },
    async list({ prefix, limit = 1000 }) {
      if (fail.list) throw new Error('injected list failure');
      return { keys: [...values.keys()].filter(k => k.startsWith(prefix)).slice(0, limit).map(name => ({ name })), list_complete: true };
    }
  };
}

function load(fetchImpl = async () => new Response(JSON.stringify({ data: [{ id: 'test-model' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })) {
  const sandbox = {
    crypto: webcrypto, TextEncoder, TextDecoder, Uint8Array, URL, Request, Response, AbortSignal, FormData, Blob, File, fetch: fetchImpl,
    JSON, String, Number, Object, Array, RegExp, Date, Math, Error, Set,
    codeRepoOk: (_env, repo) => repo === 'owner/alpha',
    codeVerifyRef: value => /^[A-Za-z0-9._/-]{1,120}$/.test(String(value || '')) ? String(value) : '',
    codePathOk: value => typeof value === 'string' && !!value && !value.startsWith('/') && !value.split('/').includes('..'),
    codePathProtected: () => false,
    codeTaskLoad: async (env,user,repo,taskId) => {
      const key='code:task:'+String(user||'').slice(0,120)+':'+String(repo||'').trim().toLowerCase().slice(0,160)+':'+String(taskId||'').slice(0,120);
      const raw=await env.KV.get(key,'json');
      const item=typeof raw==='string'?JSON.parse(raw):raw;
      return item&&String(item.owner_user||'')===String(user||'')&&String(item.repo||'').toLowerCase()===String(repo||'').toLowerCase()&&String(item.task_id||'')===String(taskId||'')?item:null;
    },
    codeTaskManifestNormalize: value => {
      if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1||typeof value.objective!=='string'||typeof value.base_ref!=='string'||!Array.isArray(value.allowed_paths)||!Array.isArray(value.expected_outputs)||!Array.isArray(value.exit_checks))return null;
      return {version:1,objective:value.objective.replace(/\\s+/g,' ').trim(),base_ref:value.base_ref,allowed_paths:[...value.allowed_paths].sort(),expected_outputs:value.expected_outputs,exit_checks:value.exit_checks};
    },
    encodeURIComponent, btoa, atob,
    json: (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    userFromReq: async request => {
      const token = String(request.headers.get('Authorization') || '').replace(/^Bearer\s+/, '');
      return token === 'token-a' || token === 'omcron_test' ? 'user-a' : token === 'token-b' ? 'user-b' : null;
    }
  };
  vm.runInNewContext(helperSource + '\n' + mutationClassSource + '\nglobalThis.api = { providerCredentialSeal, providerCredentialOpen, providerAccountPrefix, providerCredentialStorageKey, providerAccountList, providerAccountsEndpoint, providerAccountView, providerCredentialLoad, providerVerifyAccount, providerAccountChat, providerAuditAppend, providerAuditKey, providerPolicyEvaluateModelCall, PROVIDER_POLICY_VERSION, providerAuditList, aiTeamRun, providerCredentialRotate, providerAccountRevoke, providerAccountMutationDispatch, providerAccountMutationExecute, ProviderAccountMutationDO, providerAccountRouteContext, providerServiceBindingEndpoint, providerServiceBindingLoad, providerServiceModelAllowed, providerAccountImageGenerate, providerAccountTranscribe, PROVIDER_SERVICE_BINDINGS, PROVIDER_AUTH_ADAPTERS };', sandbox);
  return sandbox.api;
}

const keyA = 'A'.repeat(48);
const keyB = 'B'.repeat(48);
const envFor = (KV, extra = {}) => ({
  KV,
  PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION: 'k1',
  PROVIDER_CREDENTIAL_KEYRING: JSON.stringify({ k1: keyA }),
  ...extra
});
function attachMutationCoordinator(api,env) {
  const objects=new Map();
  env.PROVIDER_ACCOUNT_MUTATIONS={
    idFromName:name=>name,
    get:id=>({fetch:async(url,init)=>{
      if(!objects.has(id))objects.set(id,new api.ProviderAccountMutationDO({},env));
      return objects.get(id).fetch(new Request(url,init));
    }})
  };
  return objects;
}
async function waitForMutationQueue(objects) {
  const object=[...objects.values()][0];
  const before=object.tail;
  for(let i=0;i<20&&object.tail===before;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.notEqual(object.tail,before,'mutation request must be enqueued before releasing the in-flight provider call');
}
const req = (path, method, token, body) => new Request('https://worker.test' + path, {
  method,
  headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {})
});
const data = async response => ({ status: response.status, body: await response.json() });

test('PACC-G0-001: credentials use AES-GCM, bind ciphertext to user/account/provider, and reject tampering', async () => {
  const api = load(), env = envFor(makeKv());
  const context = { user: 'user-a', account_id: 'a'.repeat(32), provider: 'openai' };
  const sealed = await api.providerCredentialSeal(env, context, 'sk-test-super-secret-value');
  assert.match(sealed, /^pcred:v1:k1:/);
  assert.doesNotMatch(sealed, /sk-test-super-secret-value/);
  assert.equal(await api.providerCredentialOpen(env, context, sealed), 'sk-test-super-secret-value');
  await assert.rejects(api.providerCredentialOpen(env, { ...context, user: 'user-b' }, sealed), /DECRYPT_FAILED/);
  await assert.rejects(api.providerCredentialOpen(env, { ...context, provider: 'anthropic' }, sealed), /DECRYPT_FAILED/);
  await assert.rejects(api.providerCredentialOpen(env, context, sealed.slice(0, -4) + 'AAAA'), /DECRYPT_FAILED/);
});

test('PACC-G0-002: missing or malformed encryption keyring fails closed before any credential write', async () => {
  const api = load(), KV = makeKv();
  const noKey = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), { KV }, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(noKey.status, 503);
  assert.equal(noKey.body.code, 'CREDENTIAL_ENCRYPTION_UNAVAILABLE');
  assert.equal(KV.values.size, 0);
  const malformed = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), { KV, PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION: 'k1', PROVIDER_CREDENTIAL_KEYRING: '{bad' }, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(malformed.status, 503);
  assert.equal(KV.values.size, 0);
});

test('PACC-G0-003: account creation stores only encrypted credentials and returns metadata only', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const secret = 'sk-live-very-secret-provider-token';
  const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', display_name: 'Personal OpenAI', api_key: secret }), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status, 201);
  assert.equal(result.body.account.provider, 'openai');
  assert.equal(result.body.account.auth_mode, 'api_key');
  assert.equal(result.body.account.auth_grant.status, 'registered');
  assert.equal(result.body.account.status, 'unverified');
  assert.equal(result.body.account.verification_status, 'not_verified');
  assert.equal(JSON.stringify(result.body).includes(secret), false);
  const credentialKey = api.providerCredentialStorageKey('user-a', result.body.account.account_id);
  const storedCredential = KV.values.get(credentialKey);
  assert.match(storedCredential, /^pcred:v1:k1:/);
  assert.equal([...KV.values.values()].some(value => String(value).includes(secret)), false);
  const listed = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'GET', 'token-a'), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(listed.status, 200);
  assert.equal(listed.body.accounts.length, 1);
  assert.equal(listed.body.provider_validation, 'not_performed');
  assert.equal(JSON.stringify(listed.body).includes(secret), false);
  assert.equal(Object.prototype.hasOwnProperty.call(listed.body.accounts[0], 'api_key'), false);
});

test('PACC-G0-004: client-supplied identity and account references are rejected before writes', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  for (const field of ['user_id', 'owner_id', 'tenant_id', 'account_id', 'provider_account_id', 'credential_ref']) {
    const body = { provider: 'openai', api_key: 'sk-test-123456789012345', [field]: 'user-b' };
    const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', body), env, new URL('https://worker.test/api/provider-accounts')));
    assert.equal(result.status, 400, field);
    assert.equal(result.body.code, 'IDENTITY_FIELDS_FORBIDDEN', field);
  }
  assert.equal(KV.values.size, 0);
});

test('PACC-G0-005: Bearer authentication is mandatory; URL and body tokens cannot select identity', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const noBearer = await data(await api.providerAccountsEndpoint(
    new Request('https://worker.test/api/provider-accounts?token=token-a'),
    env, new URL('https://worker.test/api/provider-accounts?token=token-a')
  ));
  assert.equal(noBearer.status, 401);
  const bodyToken = await data(await api.providerAccountsEndpoint(
    req('/api/provider-accounts', 'POST', null, { token: 'token-a', provider: 'openai', api_key: 'sk-test-123456789012345' }),
    env, new URL('https://worker.test/api/provider-accounts')
  ));
  assert.equal(bodyToken.status, 401);
  assert.equal(KV.values.size, 0);
});

test('PACC-G0-006: account listing and deletion are scoped to the authenticated user', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  attachMutationCoordinator(api,env);
  attachMutationCoordinator(api,env);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'anthropic', api_key: 'sk-ant-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(created.status, 201);
  const id = created.body.account.account_id;
  const otherList = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'GET', 'token-b'), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(otherList.status, 200);
  assert.equal(otherList.body.accounts.length, 0);
  const crossDelete = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts/' + id, 'DELETE', 'token-b'), env, new URL('https://worker.test/api/provider-accounts/' + id)));
  assert.equal(crossDelete.status, 404);
  assert.equal(KV.values.has(api.providerCredentialStorageKey('user-a', id)), true);
  const ownDelete = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts/' + id, 'DELETE', 'token-a'), env, new URL('https://worker.test/api/provider-accounts/' + id)));
  assert.equal(ownDelete.status, 200);
  assert.equal(ownDelete.body.account.status, 'revoked');
  assert.equal(ownDelete.body.account.auth_grant.status, 'revoked');
  assert.equal(KV.values.has(api.providerCredentialStorageKey('user-a', id)), false);
});

test('PACC-G0-007: key rotation keeps old versions decryptable and unknown versions fail closed', async () => {
  const api = load(), context = { user: 'user-a', account_id: 'b'.repeat(32), provider: 'google' };
  const oldEnv = envFor(makeKv());
  const sealed = await api.providerCredentialSeal(oldEnv, context, 'google-secret-key-value');
  const rotatedEnv = { PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION: 'k2', PROVIDER_CREDENTIAL_KEYRING: JSON.stringify({ k1: keyA, k2: keyB }) };
  assert.equal(await api.providerCredentialOpen(rotatedEnv, context, sealed), 'google-secret-key-value');
  const unknownVersion = sealed.replace('pcred:v1:k1:', 'pcred:v1:k9:');
  await assert.rejects(api.providerCredentialOpen(rotatedEnv, context, unknownVersion), /KEY_VERSION_UNKNOWN/);
});

test('PACC-G0-008: failed metadata persistence removes the orphaned encrypted credential and returns failure', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  KV.fail.put = key => key.startsWith('provider-account:');
  const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openrouter', api_key: 'sk-or-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'ACCOUNT_PERSIST_FAILED');
  assert.equal([...KV.values.keys()].some(k => k.startsWith('provider-credential:')), false);
});

test('PACC-G0-009: storage read/list failures fail closed rather than returning an empty account list', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  KV.fail.list = true;
  const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'GET', 'token-a'), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'ACCOUNT_READ_FAILED');
});

test('PACC-G0-010: failed credential deletion leaves the grant revoked and reports cleanup failure', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  attachMutationCoordinator(api,env);
  attachMutationCoordinator(api,env);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'nvidia', api_key: 'nvapi-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  KV.fail.delete = key => key.startsWith('provider-credential:');
  const revoked = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts/' + id, 'DELETE', 'token-a'), env, new URL('https://worker.test/api/provider-accounts/' + id)));
  assert.equal(revoked.status, 503);
  assert.equal(revoked.body.code, 'CREDENTIAL_DELETE_FAILED');
  const stored = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.equal(stored.status, 'revoked');
  assert.equal(stored.auth_grant.status, 'revoked');
});


test('PACC-G0-011: unverified API-key accounts cannot be loaded by internal model/runtime callers', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const loaded = await api.providerCredentialLoad(env, 'user-a', id);
  assert.equal(loaded.ok, false);
  assert.equal(loaded.code, 'ACCOUNT_NOT_VERIFIED_OR_REVOKED');
  assert.equal(Object.prototype.hasOwnProperty.call(loaded, 'credential'), false);
  const otherUser = await api.providerCredentialLoad(env, 'user-b', id);
  assert.equal(otherUser.ok, false);
  assert.equal(otherUser.code, 'ACCOUNT_NOT_VERIFIED_OR_REVOKED');
});


test('PACC-G0-012: weak encryption key material is rejected', async () => {
  const api = load(), context = { user: 'user-a', account_id: 'c'.repeat(32), provider: 'openai' };
  const weak = { PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION: 'k1', PROVIDER_CREDENTIAL_KEYRING: JSON.stringify({ k1: 'W'.repeat(32) }) };
  await assert.rejects(api.providerCredentialSeal(weak, context, 'sk-test-123456789012345'), /ACTIVE_KEY_UNAVAILABLE/);
});

test('PACC-G0-013: failed cleanup of an orphan ciphertext is explicitly reported', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  KV.fail.put = key => key.startsWith('provider-account:');
  KV.fail.delete = key => key.startsWith('provider-credential:');
  const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'ACCOUNT_PERSIST_FAILED_CREDENTIAL_ORPHANED');
  assert.equal([...KV.values.keys()].some(k => k.startsWith('provider-credential:')), true);
  assert.equal([...KV.values.values()].some(v => String(v).includes('sk-test-123456789012345')), false);
});

test('PACC-G0-014: per-user account cap rejects new credentials before writing', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const prefix = api.providerAccountPrefix('user-a');
  for (let i = 0; i < 50; i++) {
    const id = i.toString(16).padStart(32, '0');
    KV.values.set(prefix + id, JSON.stringify({ account_id: id, provider: 'openai', display_name: 'fixture', auth_mode: 'api_key', credential_ref: id, auth_grant: { status: 'registered' }, status: 'unverified', created_at: new Date(i).toISOString() }));
  }
  const before = KV.values.size;
  const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status, 429);
  assert.equal(result.body.code, 'ACCOUNT_LIMIT_REACHED');
  assert.equal(KV.values.size, before);
});


test('PACC-G0-015: the repository build syntax gate passes without installing dependencies', () => {
  const result = spawnSync('npm', ['run', 'build'], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 30000
  });
  assert.equal(result.error, undefined, result.error && result.error.message);
  assert.equal(result.status, 0, [result.stdout, result.stderr].filter(Boolean).join('\n'));
});


test('PACC-G0-016: actual Worker auth rejects agent-service and cron tokens on ProviderAccount routes', async () => {
  const authStart = worker.indexOf('async function userFromReq(');
  const authEnd = worker.indexOf('async function feishuAdminAuth(', authStart);
  assert.ok(authStart >= 0 && authEnd > authStart);
  const authSource = worker.slice(authStart, authEnd);
  const KV = makeKv();
  KV.values.set('token:valid-user-token', 'user-a');
  const sandbox = {
    crypto: webcrypto, TextEncoder, TextDecoder, Uint8Array, URL, Request, Response,
    JSON, String, Number, Object, Array, RegExp, Date, Math, Error, Set,
    encodeURIComponent, btoa, atob,
    AG_RE: { test: () => false },
    sameStr: (a, b) => String(a) === String(b),
    sha256Hex: async () => 'cron-hash',
    json: (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    KV
  };
  vm.runInNewContext(authSource + helperSource + '\nglobalThis.api = { providerAccountsEndpoint };', sandbox);
  const env = envFor(KV, { AGENT_TOOL_KEY: 'agent-service-secret', AGENT_USER: 'service-user' });
  const url = new URL('https://worker.test/api/provider-accounts');
  const normal = await data(await sandbox.api.providerAccountsEndpoint(
    req('/api/provider-accounts', 'POST', 'valid-user-token', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, url
  ));
  assert.equal(normal.status, 201);
  const agentService = await data(await sandbox.api.providerAccountsEndpoint(
    req('/api/provider-accounts', 'POST', 'agent-service-secret', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, url
  ));
  assert.equal(agentService.status, 401);
  const cron = await data(await sandbox.api.providerAccountsEndpoint(
    req('/api/provider-accounts', 'POST', 'omcron_012345678901234567890123456789', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, url
  ));
  assert.equal(cron.status, 401);
});


test('PACC-G1-001: provider verification activates only after a successful provider probe', async () => {
  const calls = [];
  const api = load(async (url, init) => { calls.push({url:String(url),method:init.method}); return new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200}); });
  const KV=makeKv(),env=envFor(KV),created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerCredentialLoad(env,'user-a',id)).ok,false);
  const verified=await api.providerVerifyAccount(env,'user-a',id);
  assert.equal(verified.ok,true);assert.equal(verified.account.status,'verified');assert.equal(verified.account.auth_grant.status,'active');
  assert.equal(verified.account.auth_grant.scope_status,'provider_key_scope_not_introspectable');
  assert.equal(calls[0].url,'https://api.openai.com/v1/models');
  assert.equal((await api.providerCredentialLoad(env,'user-a',id)).ok,true);
  assert.equal((await api.providerAuditList(env,'user-a')).some(e=>e.event_type==='provider_account.verified'),true);
});
test('PACC-G1-002: failed provider verification leaves account unverified', async () => {
  const api=load(async()=>new Response(JSON.stringify({error:'invalid key'}),{status:401}));
  const KV=makeKv(),env=envFor(KV),created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id,result=await api.providerVerifyAccount(env,'user-a',id);
  assert.equal(result.ok,false);const raw=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  assert.equal(raw.status,'unverified');assert.equal(raw.auth_grant.status,'registered');
});
test('PACC-G1-003: Model Gateway binds owner/task/agent/model, usage and configured cost to append-only audit', async () => {
  const api=load(async(url,init)=>(!init.method || init.method==='GET')?new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200}):new Response(JSON.stringify({choices:[{message:{content:'model result'}}],usage:{prompt_tokens:10,completion_tokens:20}}),{status:200}));
  const KV=makeKv(),env=envFor(KV,{PROVIDER_MODEL_PRICING_JSON:JSON.stringify({'gpt-test':{input_per_million:1,output_per_million:2}})});
  attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts'))),id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  const result=await api.providerAccountChat(env,'user-a',id,{task_id:'task-1',agent_id:'executor',model:'gpt-test',messages:[{role:'user',content:'hello'}],max_output_tokens:128,max_cost_usd:0.01});
  assert.equal(result.ok,true);assert.equal(result.text,'model result');assert.equal(result.cost_usd,0.00005);
  const events=await api.providerAuditList(env,'user-a');
  assert.equal(events.some(e=>e.event_type==='model_call.intent'&&e.task_id==='task-1'&&e.agent_id==='executor'&&e.account_id===id),true);
  assert.equal(events.some(e=>e.event_type==='model_call.completed'&&e.cost_usd===result.cost_usd),true);
  assert.equal((await api.providerAuditList(env,'user-b')).length,0);
});
test('PACC-G1-004: cross-user model invocation is denied before provider call', async () => {
  let calls=0;const api=load(async()=>{calls++;return new Response('{}',{status:200});});
  const KV=makeKv(),env=envFor(KV),created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts'))),id=created.body.account.account_id;
  await api.providerVerifyAccount(env,'user-a',id);
  const result=await api.providerAccountChat(env,'user-b',id,{task_id:'task',agent_id:'executor',model:'m',messages:[{role:'user',content:'hello'}]});
  assert.equal(result.ok,false);assert.equal(result.code,'ACCOUNT_NOT_VERIFIED_OR_REVOKED');assert.equal(calls,1,'only the prior account verification probe may have reached the provider');
});
test('PACC-G1-005: AI Team performs real Planner/Executor/Reviewer provider handoffs and records task audit', async () => {
  const api=load(async(url,init)=>{const u=String(url);if((!init.method || init.method==='GET')){if(u.includes('generativelanguage.googleapis.com'))return new Response(JSON.stringify({models:[{name:'models/gemini-test'}]}),{status:200});return new Response(JSON.stringify({data:[{id:'team-model'}]}),{status:200});}
    if(u.includes('generativelanguage.googleapis.com'))return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'PASS Google role'}]}}]}),{status:200});
    if(u.includes('anthropic.com'))return new Response(JSON.stringify({content:[{type:'text',text:'PASS Anthropic role'}]}),{status:200});
    return new Response(JSON.stringify({choices:[{message:{content:'PASS OpenAI role'}}],usage:{prompt_tokens:10,completion_tokens:10}}),{status:200});});
  const KV=makeKv(),env=envFor(KV),ids=[];
  attachMutationCoordinator(api,env);
  attachMutationCoordinator(api,env);
  for(const provider of ['openai','anthropic','google']){const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider,api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));ids.push(c.body.account.account_id);assert.equal((await api.providerVerifyAccount(env,'user-a',ids.at(-1))).ok,true);}
  const result=await api.aiTeamRun(env,'user-a',{task:'Draft a test strategy',acceptance:'Include edge cases and review',roles:{planner:{account_id:ids[0],model:'team-model'},executor:{account_id:ids[1],model:'team-model'},reviewer:{account_id:ids[2],model:'gemini-test'}}});
  assert.equal(result.ok,true);assert.equal(result.state,'reviewed');assert.match(result.planner.handoff,/PASS OpenAI/);assert.match(result.executor.handoff,/PASS Anthropic/);assert.match(result.reviewer.verdict,/PASS Google/);
  const events=await api.providerAuditList(env,'user-a');assert.equal(events.some(e=>e.event_type==='ai_team.task.started'&&e.task_id===result.task_id),true);assert.equal(events.some(e=>e.event_type==='ai_team.task.completed'&&e.task_id===result.task_id),true);
});
test('PACC-G1-006: AI Team rejects same-provider role accounts and cross-user accounts', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV),ids=[];
  for(const provider of ['openai','openai','anthropic']){const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider,api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));ids.push(c.body.account.account_id);await api.providerVerifyAccount(env,'user-a',ids.at(-1));}
  const roles={planner:{account_id:ids[0],model:'m'},executor:{account_id:ids[1],model:'m'},reviewer:{account_id:ids[2],model:'m'}};
  assert.equal((await api.aiTeamRun(env,'user-a',{task:'t',acceptance:'a',roles})).code,'TEAM_REQUIRES_THREE_PROVIDERS');
  roles.planner.account_id='f'.repeat(32);assert.equal((await api.aiTeamRun(env,'user-b',{task:'t',acceptance:'a',roles})).code,'TEAM_ACCOUNT_NOT_AUTHORIZED');
});
test('PACC-G1-007: requested cost guard fails closed without pricing and enforces a configured per-call ceiling', async () => {
  const api=load(async(url,init)=>(!init.method || init.method==='GET')?new Response(JSON.stringify({data:[{id:'m'}]}),{status:200}):new Response(JSON.stringify({choices:[{message:{content:'ok'}}],usage:{prompt_tokens:10,completion_tokens:100}}),{status:200}));
  const KV=makeKv(),env=envFor(KV),c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts'))),id=c.body.account.account_id;
  await api.providerVerifyAccount(env,'user-a',id);
  const absent=await api.providerAccountChat(env,'user-a',id,{task_id:'t',agent_id:'provider-account-probe',model:'m',messages:[{role:'user',content:'hello'}],max_cost_usd:0.001});assert.equal(absent.code,'COST_GUARD_UNAVAILABLE');
  env.PROVIDER_MODEL_PRICING_JSON=JSON.stringify({m:{input_per_million:10,output_per_million:100}});
  const capped=await api.providerAccountChat(env,'user-a',id,{task_id:'t2',agent_id:'provider-account-probe',model:'m',messages:[{role:'user',content:'hello'}],max_output_tokens:4096,max_cost_usd:0.00001});assert.equal(capped.code,'COST_BUDGET_EXCEEDED');
});


test('PACC-G0-017: expired grants cannot be verified or used for model calls', async () => {
  const api=load(async()=>new Response(JSON.stringify({data:[{id:'m'}]}),{status:200}));
  const KV=makeKv(),env=envFor(KV),created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345',expires_at:'2020-01-01T00:00:00.000Z'}),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(created.status,400);
  const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=c.body.account.account_id,raw=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  raw.status='verified';raw.verification_status='verified';raw.auth_grant.status='active';raw.auth_grant.expires_at='2020-01-01T00:00:00.000Z';
  await KV.put(api.providerAccountPrefix('user-a')+id,JSON.stringify(raw));
  const result=await api.providerCredentialLoad(env,'user-a',id);
  assert.equal(result.ok,false);assert.equal(result.code,'ACCOUNT_GRANT_EXPIRED');
});
test('PACC-G0-018: credential rotation replaces ciphertext, revokes prior verification and requires re-verification', async () => {
  const api=load(async()=>new Response(JSON.stringify({data:[{id:'m'}]}),{status:200}));
  const KV=makeKv(),env=envFor(KV),c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=c.body.account.account_id;await api.providerVerifyAccount(env,'user-a',id);
  const before=KV.values.get(api.providerCredentialStorageKey('user-a',id));
  const rotated=await api.providerCredentialRotate(env,'user-a',id,{api_key:'sk-new-test-123456789012345'});
  assert.equal(rotated.ok,true);assert.equal(rotated.requires_verification,true);assert.notEqual(KV.values.get(api.providerCredentialStorageKey('user-a',id)),before);
  assert.equal((await api.providerCredentialLoad(env,'user-a',id)).code,'ACCOUNT_NOT_VERIFIED_OR_REVOKED');
  assert.equal((await api.providerAuditList(env,'user-a')).some(e=>e.event_type==='provider_account.credential_rotated'),true);
});
test('PACC-G1-008: explicit same-user fallback is bounded, audited and never crosses ownership', async () => {
  let chatCount=0;
  const api=load(async(url,init)=>{if((!init.method || init.method==='GET'))return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});chatCount++;if(chatCount===1)return new Response(JSON.stringify({error:'provider unavailable'}),{status:503});return new Response(JSON.stringify({choices:[{message:{content:'fallback result'}}],usage:{prompt_tokens:2,completion_tokens:3}}),{status:200});});
  const KV=makeKv(),env=envFor(KV),ids=[];
  attachMutationCoordinator(api,env);
  for(const provider of ['openai','groq']){const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider,api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));ids.push(c.body.account.account_id);await api.providerVerifyAccount(env,'user-a',ids.at(-1));}
  const result=await api.providerAccountChat(env,'user-a',ids[0],{task_id:'fb-task',agent_id:'planner',model:'m',messages:[{role:'user',content:'hi'}],allow_fallback:true,fallback_account_ids:[ids[1],'f'.repeat(32)]});
  assert.equal(result.ok,true);assert.equal(result.fallback_from_account_id,ids[0]);assert.equal(result.provider,'groq');
  assert.equal((await api.providerAuditList(env,'user-a')).some(e=>e.event_type==='model_call.fallback'&&e.from_account_id===ids[0]&&e.to_account_id===ids[1]),true);
});
test('PACC-G1-009: account-selected chat path refuses tool/Dify bypass before environment provider routing', () => {
  assert.ok(worker.includes('if (b.provider_account_id &&'));
  assert.match(worker,/未回退到环境级共享密钥/);
});


test('PACC-G1-010: ProviderAccount runtime helper block compiles as JavaScript before behavior tests', () => {
  assert.doesNotThrow(() => new vm.Script(helperSource));
});


test('PACC-G0-019: account create audit failure rolls back both metadata and encrypted credential', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  KV.fail.put=key=>key.startsWith('provider-audit:');
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,503);assert.equal(result.body.code,'ACCOUNT_AUDIT_PERSIST_FAILED');
  assert.equal([...KV.values.keys()].some(k=>k.startsWith('provider-account:')),false);
  assert.equal([...KV.values.keys()].some(k=>k.startsWith('provider-credential:')),false);
});
test('PACC-G0-020: revocation audit failure leaves account revoked and credential unusable', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  attachMutationCoordinator(api,env);
  attachMutationCoordinator(api,env);
  const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=c.body.account.account_id;KV.fail.put=key=>key.startsWith('provider-audit:');
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts/'+id,'DELETE','token-a'),env,new URL('https://worker.test/api/provider-accounts/'+id)));
  assert.equal(result.status,503);assert.equal(result.body.code,'REVOCATION_AUDIT_PERSIST_FAILED');
  const raw=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));assert.equal(raw.status,'revoked');
  assert.equal(KV.values.has(api.providerCredentialStorageKey('user-a',id)),true);
  assert.equal((await api.providerCredentialLoad(env,'user-a',id)).ok,false);
});
test('PACC-G0-021: rotation intent audit failure prevents replacing existing credential', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=c.body.account.account_id,old=KV.values.get(api.providerCredentialStorageKey('user-a',id));
  KV.fail.put=key=>key.startsWith('provider-audit:');
  const result=await api.providerCredentialRotate(env,'user-a',id,{api_key:'sk-new-test-123456789012345'});
  assert.equal(result.code,'ROTATION_AUDIT_UNAVAILABLE');
  assert.equal(KV.values.get(api.providerCredentialStorageKey('user-a',id)),old);
});
test('PACC-G1-011: model dispatch is blocked when the intent audit store is unavailable', async () => {
  let calls=0;const api=load(async(url,init)=>{if(!init.method||init.method==='GET')return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});calls++;return new Response(JSON.stringify({choices:[{message:{content:'ok'}}]}),{status:200});});
  const KV=makeKv(),env=envFor(KV),c=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts'))),id=c.body.account.account_id;
  await api.providerVerifyAccount(env,'user-a',id);KV.fail.put=key=>key.startsWith('provider-audit:');
  const result=await api.providerAccountChat(env,'user-a',id,{task_id:'audit-fail',agent_id:'planner',model:'m',messages:[{role:'user',content:'hello'}]});
  assert.equal(result.code,'MODEL_POLICY_AUDIT_UNAVAILABLE');assert.equal(calls,0,'provider dispatch must not occur when the policy decision audit store is unavailable');
});


test('PACC-G0-022: model route context derives identity from Bearer and requires a verified account owned by that user', async () => {
  const api = load(async () => new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200 }));
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  assert.equal((await api.providerAccountRouteContext(req('/api/chat', 'POST', null, { provider_account_id: id }), env, new URL('https://worker.test/api/chat'), { provider_account_id: id })).code, 'AUTH_REQUIRED');
  assert.equal((await api.providerAccountRouteContext(req('/api/chat', 'POST', 'token-a', {}), env, new URL('https://worker.test/api/chat'), {})).code, 'PROVIDER_ACCOUNT_REQUIRED');
  assert.equal((await api.providerAccountRouteContext(req('/api/chat', 'POST', 'token-b', { provider_account_id: id }), env, new URL('https://worker.test/api/chat'), { provider_account_id: id })).ok, false);
  assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
  const allowed = await api.providerAccountRouteContext(req('/api/chat', 'POST', 'token-a', { provider_account_id: id }), env, new URL('https://worker.test/api/chat'), { provider_account_id: id });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.user, 'user-a');
  assert.equal(allowed.accountId, id);
});

test('PACC-G0-023: provider authentication registry exposes only explicit official API-key adapters in this slice', () => {
  const api = load();
  const providers = ['openai', 'anthropic', 'google', 'openrouter', 'groq', 'nvidia', 'deepseek', 'mistral', 'xai', 'cerebras'];
  for (const provider of providers) {
    assert.equal(api.PROVIDER_AUTH_ADAPTERS[provider].auth_mode, 'api_key');
    assert.ok(api.PROVIDER_AUTH_ADAPTERS[provider].verification_path.startsWith('/models'));
  }
  assert.equal(Object.keys(api.PROVIDER_AUTH_ADAPTERS).length, providers.length);
  assert.equal(api.PROVIDER_AUTH_ADAPTERS.anthropic.auth_header, 'x-api-key');
  assert.equal(api.PROVIDER_AUTH_ADAPTERS.google.auth_header, 'x-goog-api-key');
  assert.equal(api.PROVIDER_AUTH_ADAPTERS.cerebras.auth_header, 'Authorization');
});

test('PACC-G1-012: primary model routes and codeLLM reject missing user-account context instead of using shared environment keys', () => {
  assert.match(worker, /async function codeLLM\(env, msgs, budgetMs, providerContext\)/);
  assert.match(worker, /PROVIDER_ACCOUNT_CONTEXT_REQUIRED: legacy environment-key routing is disabled/);
  assert.match(worker, /const routeAuth = await providerAccountRouteContext\(request, env, url, b\)/);
  assert.match(worker, /if \(path === "\/api\/chat" && request.method === "POST"\)[\s\S]{0,800}providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/v1\/chat\/completions" && request.method === "POST"\)[\s\S]{0,1800}providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/api\/code" && request.method === "POST"\)[\s\S]{0,1000}providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/api\/code\/complete" && request.method === "POST"\)[\s\S]{0,1000}providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/api\/file\/ai" && request.method === "POST"\)[\s\S]{0,1000}providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/api\/translate" && request.method === "POST"\)[\s\S]{0,5000}providerAccountRouteContext/);
  assert.match(worker, /async function aggTranslate\(env, text, to, providerContext\)/);
  assert.match(worker, /async function rivaTranslate\(env, text, to = "zh", providerContext\)/);
  assert.match(worker, /provider_account_id: providerContext && providerContext.accountId/);
  assert.match(worker, /accountId: pending.provider_account_id/);
  assert.match(worker, /未回退到环境级共享密钥/);
});

test('PACC-G1-014: file AI and translation model fallbacks are routed through verified ProviderAccounts', () => {
  assert.match(worker, /const accountCall = await providerAccountChat\(env, routeAuth.user, routeAuth.accountId/);
  assert.match(worker, /const fallbackCall = await providerAccountChat\(env, routeAuth.user, routeAuth.accountId/);
  assert.match(worker, /const summaryCall = await providerAccountChat\(env, routeAuth.user, routeAuth.accountId/);
  const aggStart = worker.indexOf('async function aggTranslate(');
  const aggEnd = worker.indexOf('async function mtTranslate(', aggStart);
  assert.ok(aggStart >= 0 && aggEnd > aggStart);
  assert.ok(!worker.slice(aggStart, aggEnd).includes('tryAllFree('), 'aggregate translation must not use legacy shared-key model routing');
  const rivaStart = worker.indexOf('async function rivaTranslate(');
  const rivaEnd = worker.indexOf('// 用户说“翻译”', rivaStart);
  assert.ok(rivaStart >= 0 && rivaEnd > rivaStart);
  assert.ok(!worker.slice(rivaStart, rivaEnd).includes('NVIDIA_KEYS'));
});

test('PACC-G1-015: scheduled task model execution is bound to the task owner verified ProviderAccount', () => {
  const start = worker.indexOf('async function execTaskPrompt(t, env, user)');
  const end = worker.indexOf('async function runDueTasks(env)', start);
  assert.ok(start >= 0 && end > start);
  const execTask = worker.slice(start, end);
  assert.match(execTask, /if \(!user \|\| !accountId \|\| !model\)/);
  assert.match(execTask, /providerAccountChat\(env, user, accountId/);
  assert.ok(!execTask.includes('tryAllFree('), 'scheduled tasks must not fall back to environment model keys');
  assert.match(worker, /if \(path === "\/api\/tasks\/schedules" && request.method === "POST"\)[\s\S]{0,900}providerAccountRouteContext/);
  assert.match(worker, /provider_account_id: routeAuth.accountId, provider_model: providerModel/);
  assert.match(worker, /execTaskPrompt\(t, env, taskUser\)/);
  assert.match(worker, /execTaskPrompt\(t0, env, user\)/);
});

test('PACC-G1-016: Feishu, tool-router and diagnostics cannot bypass Model Gateway with environment keys', () => {
  const fsStart = worker.indexOf('async function fsLLMMsgs(');
  const fsEnd = worker.indexOf('// ===== v99z 模型探针', fsStart);
  assert.ok(fsStart >= 0 && fsEnd > fsStart);
  const fsGateway = worker.slice(fsStart, fsEnd);
  assert.match(fsGateway, /PROVIDER_ACCOUNT_CONTEXT_REQUIRED/);
  assert.match(fsGateway, /providerAccountChat\(env, providerContext.user, providerContext.accountId/);
  assert.ok(!fsGateway.includes('tryAllFree('));
  const probeStart = worker.indexOf('async function llmProbeReport(request, env, url)');
  const probeEnd = worker.indexOf('// 热榜：', probeStart);
  assert.ok(probeStart >= 0 && probeEnd > probeStart);
  assert.match(worker.slice(probeStart, probeEnd), /providerAccountRouteContext/);
  assert.match(worker, /if \(path === "\/api\/debug\/llmprobe" && request.method === "GET"\) return await llmProbeReport\(request, env, url\)/);
  const debugStart = worker.indexOf('if (path === "/debug")');
  const debugEnd = worker.indexOf('// ---- Cron Issue Agent 专用长期令牌', debugStart);
  assert.ok(debugStart >= 0 && debugEnd > debugStart);
  assert.ok(!worker.slice(debugStart, debugEnd).includes('chatOpenAI('));
  const toolStart = worker.indexOf('async function agToolChat(');
  assert.ok(worker.slice(toolStart, toolStart + 500).includes('return null;'));
});

test('PACC-G1-017: generic legacy model router requires ProviderAccount context and cannot execute environment-key rotation', () => {
  const start = worker.indexOf('async function tryAllFree(');
  const end = worker.indexOf('// 工作模式：', start);
  assert.ok(start >= 0 && end > start);
  const guard = worker.slice(start, end);
  assert.match(guard, /const providerContext = opts && opts.providerContext/);
  assert.match(guard, /if \(!providerContext \|\| !providerContext.user \|\| !providerContext.accountId \|\| !providerContext.model\) return null/);
  assert.match(guard, /providerAccountChat\(env, providerContext.user, providerContext.accountId/);
  assert.ok(!guard.includes('OPENROUTER_KEYS') && !guard.includes('GROQ_KEYS') && !guard.includes('NVIDIA_KEYS'));
});

test('PACC-G0-024: service bindings are owner-scoped, require verified accounts, and revalidate on every load', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const beforeVerify = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: id, provider_model: 'test-model' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(beforeVerify.status, 403);
  assert.equal(beforeVerify.body.code, 'ACCOUNT_NOT_VERIFIED_OR_REVOKED');
  assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
  const bound = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: id, provider_model: 'test-model' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(bound.status, 200);
  assert.equal(bound.body.binding.provider_account_id, id);
  const loaded = await api.providerServiceBindingLoad(env, 'user-a', 'cron_issue_agent');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.provider_model, 'test-model');
  assert.equal((await api.providerServiceBindingLoad(env, 'user-b', 'cron_issue_agent')).code, 'SERVICE_BINDING_NOT_CONFIGURED');
  const crossUser = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-b', { provider_account_id: id, provider_model: 'test-model' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(crossUser.status, 403);
  const exposed = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'GET', 'token-a'), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(exposed.body.binding.provider_account_id, id);
  assert.equal(JSON.stringify(exposed.body).includes('sk-test-123456789012345'), false);
  await env.KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify({ ...(await env.KV.get(api.providerAccountPrefix('user-a') + id, 'json')), status: 'revoked', auth_grant: { status: 'revoked' } }));
  assert.equal((await api.providerServiceBindingLoad(env, 'user-a', 'cron_issue_agent')).ok, false);
  const denied = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: id, provider_model: 'test-model', user_id: 'user-b' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(denied.status, 400);
});
test('PACC-G0-025: Feishu and Cron Issue Agent resolve only explicit service bindings', () => {
  assert.match(worker, /providerServiceBindingLoad\(env, memoryUser, "feishu_agent"\)/);
  assert.match(worker, /providerAccountId: providerBinding\.provider_account_id/);
  const agent = fs.readFileSync(path.join(__dirname, '..', '.github', 'scripts', 'issue-agent.mjs'), 'utf8');
  assert.match(agent, /api\/provider-account-bindings\/cron_issue_agent/);
  assert.match(agent, /provider_account_id: binding\.provider_account_id/);
  assert.match(agent, /model: binding\.provider_model/);
  assert.doesNotMatch(agent, /provider: "OpenRouter"/);
});

test('PACC-G0-038: model-list verification does not grant chat capability until a real model call succeeds', async () => {
  const api = load(async (_url, init) => {
    if (!init.method || init.method === 'GET') return new Response(JSON.stringify({ data: [{ id: 'gpt-test' }] }), { status: 200 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
  });
  const KV = makeKv(), env = envFor(KV);
  attachMutationCoordinator(api,env);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
  let record = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.deepEqual(Array.from(record.verified_capabilities), ['models:list']);
  assert.deepEqual(Array.from(record.auth_grant.allowed_operations), ['models:list']);
  const called = await api.providerAccountChat(env, 'user-a', id, { task_id: 'capability-test', agent_id: 'provider-account-probe', model: 'gpt-test', messages: [{ role: 'user', content: 'Reply OK' }] });
  assert.equal(called.ok, true);
  record = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.deepEqual(Array.from(record.verified_capabilities).sort(), ['chat:completions', 'models:list']);
  assert.deepEqual(Array.from(record.auth_grant.allowed_operations).sort(), ['chat:completions', 'models:list']);
});

test('PACC-G0-039: rejected model call never promotes chat capability in AuthGrant', async () => {
  const api = load(async (_url, init) => {
    if (!init.method || init.method === 'GET') return new Response(JSON.stringify({ data: [{ id: 'gpt-test' }] }), { status: 200 });
    return new Response(JSON.stringify({ error: { message: 'insufficient permission' } }), { status: 403 });
  });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
  const called = await api.providerAccountChat(env, 'user-a', id, { task_id: 'capability-denied', agent_id: 'provider-account-probe', model: 'gpt-test', messages: [{ role: 'user', content: 'Reply OK' }] });
  assert.equal(called.ok, false);
  assert.equal(called.code, 'PROVIDER_HTTP_403');
  const record = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.deepEqual(Array.from(record.verified_capabilities), ['models:list']);
  assert.deepEqual(Array.from(record.auth_grant.allowed_operations), ['models:list']);
});

test('PACC-G0-040: verification cannot overwrite a concurrent account revocation', async () => {
  const KV = makeKv(), env = envFor(KV);
  let id = '';
  const api = load(async () => {
    const key = api.providerAccountPrefix('user-a') + id;
    const record = JSON.parse(KV.values.get(key));
    record.status = 'revoked';
    record.auth_grant.status = 'revoked';
    await KV.put(key, JSON.stringify(record));
    return new Response(JSON.stringify({ data: [{ id: 'gpt-test' }] }), { status: 200 });
  });
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  id = created.body.account.account_id;
  const result = await api.providerVerifyAccount(env, 'user-a', id);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ACCOUNT_REVOKED_DURING_VERIFICATION');
  const record = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.equal(record.status, 'revoked');
  assert.equal(record.auth_grant.status, 'revoked');
  assert.deepEqual(Array.from(record.verified_models || []), []);
});

test('PACC-G0-041: verification cannot promote a credential replaced during the provider probe', async () => {
  const KV = makeKv(), env = envFor(KV);
  let id = '', rotation = null;
  let api;
  api = load(async () => {
    rotation = await api.providerCredentialRotate(env, 'user-a', id, { api_key: 'sk-new-test-123456789012345' });
    return new Response(JSON.stringify({ data: [{ id: 'gpt-test' }] }), { status: 200 });
  });
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  id = created.body.account.account_id;
  const result = await api.providerVerifyAccount(env, 'user-a', id);
  assert.equal(rotation.ok, true);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ACCOUNT_CHANGED_DURING_VERIFICATION');
  const record = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  assert.equal(record.status, 'unverified');
  assert.equal(record.auth_grant.status, 'registered');
  assert.deepEqual(Array.from(record.verified_models || []), []);
  assert.equal(await api.providerCredentialOpen(env, { user: 'user-a', account_id: id, provider: 'openai' }, KV.values.get(api.providerCredentialStorageKey('user-a', id))), 'sk-new-test-123456789012345');
});

test('PACC-G1-026: Model Gateway and service bindings accept only models returned by the account verification probe', async () => {
  const calls = [];
  const api = load(async (url, init) => {
    calls.push({ url: String(url), method: init.method || 'GET' });
    return new Response(JSON.stringify(init.method && init.method !== 'GET' ? { choices: [{ message: { content: 'ok' } }] } : { data: [{ id: 'gpt-test' }] }), { status: 200 });
  });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
  const verified = await api.providerCredentialLoad(env, 'user-a', id);
  assert.deepEqual(Array.from(verified.account.verified_models), ['gpt-test']);
  const denied = await api.providerAccountChat(env, 'user-a', id, { task_id: 'task-unlisted', agent_id: 'cron-issue-agent', model: 'gpt-not-in-list', messages: [{ role: 'user', content: 'hello' }] });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'MODEL_NOT_VERIFIED');
  assert.equal(calls.length, 1, 'unlisted model must be rejected before provider dispatch');
  const binding = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: id, provider_model: 'gpt-not-in-list' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(binding.status, 403);
  assert.equal(binding.body.code, 'SERVICE_MODEL_NOT_VERIFIED');
});

test('PACC-G1-027: image and transcription endpoints are bound to owner-scoped multimodal service accounts', () => {
  const imageStart = worker.indexOf('if (path === "/api/generate/image" && request.method === "POST")');
  const imageEnd = worker.indexOf('// ============ Safari 语音输入', imageStart);
  const imageRoute = worker.slice(imageStart, imageEnd);
  assert.match(imageRoute, /providerServiceBindingLoad\(env, user, "image_generation"\)/);
  assert.match(imageRoute, /providerAccountImageGenerate\(env, user, binding\.provider_account_id, binding\.provider_model, body\)/);
  assert.match(imageRoute, /CLIENT_ACCOUNT_FIELDS_FORBIDDEN/);
  assert.doesNotMatch(imageRoute, /OPENROUTER_KEYS|HF_TOKEN|pollinations\.ai|PROVIDER_IMAGE_ADAPTER_NOT_IMPLEMENTED/);
  const transcribeStart = worker.indexOf('if (path === "/api/transcribe" && request.method === "POST")');
  const transcribeEnd = worker.indexOf('// ============ v69：朗读按钮', transcribeStart);
  const transcribeRoute = worker.slice(transcribeStart, transcribeEnd);
  assert.match(transcribeRoute, /providerAccountAuthUser\(request, env, url\)/);
  assert.match(transcribeRoute, /providerServiceBindingLoad\(env, user, "audio_transcription"\)/);
  assert.match(transcribeRoute, /providerAccountTranscribe\(env, user, binding\.provider_account_id, binding\.provider_model, audio\)/);
  assert.match(transcribeRoute, /CLIENT_ACCOUNT_FIELDS_FORBIDDEN/);
  assert.doesNotMatch(transcribeRoute, /GROQ_KEYS|GROQ_API_KEY|PROVIDER_TRANSCRIPTION_ADAPTER_NOT_IMPLEMENTED/);
});
test('PACC-G0-028: Cron automation token cannot override its server-side ProviderAccount, model, fallback or agent binding', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const create = async () => {
    const result = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
    const id = result.body.account.account_id;
    assert.equal((await api.providerVerifyAccount(env, 'user-a', id)).ok, true);
    return id;
  };
  const boundId = await create(), otherId = await create();
  const saved = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: boundId, provider_model: 'test-model' }), env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')));
  assert.equal(saved.status, 200);
  const call = (overrides = {}) => {
    const body = { provider_account_id: boundId, model: 'test-model', task_id: 'cron-issue-42-run-100', agent_id: 'cron-issue-agent', fallback_account_ids: [], ...overrides };
    return api.providerAccountRouteContext(req('/v1/chat/completions', 'POST', 'omcron_test', body), env, new URL('https://worker.test/v1/chat/completions'), body);
  };
  assert.equal((await call()).ok, true);
  assert.equal((await call({ provider_account_id: otherId })).code, 'SERVICE_ACCOUNT_BINDING_MISMATCH');
  assert.equal((await call({ model: 'other-model' })).code, 'SERVICE_MODEL_BINDING_MISMATCH');
  assert.equal((await call({ fallback_account_ids: [otherId] })).code, 'SERVICE_FALLBACK_BINDING_MISMATCH');
  assert.equal((await call({ agent_id: 'other-agent' })).code, 'SERVICE_AGENT_IDENTITY_MISMATCH');
});


test('PACC-G0-030: expired local grant is rejected before any Provider verification network request', async () => {
  let fetchCalls = 0;
  const api = load(async () => { fetchCalls++; return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200 }); });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  raw.auth_grant.expires_at = '2020-01-01T00:00:00.000Z';
  await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
  const result = await api.providerVerifyAccount(env, 'user-a', id);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'ACCOUNT_GRANT_EXPIRED');
  assert.equal(fetchCalls, 0, 'expired grant must not trigger outbound Provider verification');
});

test('PACC-G0-031: credential rotation validates and updates local grant expiry without activating the account', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const before = KV.values.get(api.providerCredentialStorageKey('user-a', id));
  const invalid = await api.providerCredentialRotate(env, 'user-a', id, { api_key: 'sk-new-test-123456789012345', expires_at: '2020-01-01T00:00:00.000Z' });
  assert.equal(invalid.ok, false); assert.equal(invalid.code, 'GRANT_EXPIRY_INVALID');
  assert.equal(KV.values.get(api.providerCredentialStorageKey('user-a', id)), before);
  const expiry = new Date(Date.now() + 86400000).toISOString();
  const rotated = await api.providerCredentialRotate(env, 'user-a', id, { api_key: 'sk-new-test-123456789012345', expires_at: expiry });
  assert.equal(rotated.ok, true); assert.equal(rotated.account.expires_at, expiry);
  assert.equal(rotated.account.status, 'unverified');
  assert.equal(rotated.account.auth_grant.status, 'registered');
  assert.equal((await api.providerCredentialLoad(env, 'user-a', id)).ok, false);
});


test('PACC-G0-032: a revoked grant cannot be reactivated by verification or credential rotation after metadata inconsistency', async () => {
  let fetchCalls = 0;
  const api = load(async () => { fetchCalls++; return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200 }); });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  raw.status = 'unverified';
  raw.auth_grant.status = 'revoked';
  await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
  const verify = await api.providerVerifyAccount(env, 'user-a', id);
  const rotate = await api.providerCredentialRotate(env, 'user-a', id, { api_key: 'sk-new-test-123456789012345' });
  assert.equal(verify.code, 'ACCOUNT_NOT_FOUND');
  assert.equal(rotate.code, 'ACCOUNT_NOT_FOUND');
  assert.equal(fetchCalls, 0);
});


test('PACC-G0-033: image generation requires a verified OpenAI GPT Image model and returns only provider image data', async () => {
  let requestUrl = '', requestBody = null, requestAuth = '';
  const api = load(async (url, init) => {
    requestUrl = String(url); requestBody = JSON.parse(init.body); requestAuth = init.headers.Authorization;
    return new Response(JSON.stringify({ data: [{ b64_json: 'A'.repeat(128), revised_prompt: 'safe prompt' }] }), { status: 200 });
  });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  raw.status = 'verified'; raw.verification_status = 'verified'; raw.auth_grant.status = 'active'; raw.verified_models = ['gpt-image-2.5-sunburst'];
  await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
  const result = await api.providerAccountImageGenerate(env, 'user-a', id, 'gpt-image-2.5-sunburst', { prompt: 'A quiet mountain lake' });
  assert.equal(result.ok, true);
  assert.ok(result.data_url.startsWith("data:image/png;base64,"));
  assert.equal(requestUrl, 'https://api.openai.com/v1/images/generations');
  assert.equal(requestBody.model, 'gpt-image-2.5-sunburst');
  assert.equal(requestBody.n, 1);
  assert.match(requestAuth, /^Bearer /);
  assert.equal(result.revised_prompt, 'safe prompt');
});

test('PACC-G0-034: transcription uses the owner-owned Groq account and never forwards browser-supplied account identity', async () => {
  let requestUrl = '', requestModel = '', requestAuth = '', requestFileSize = 0;
  const api = load(async (url, init) => {
    requestUrl = String(url); requestAuth = init.headers.Authorization;
    const form = init.body;
    requestModel = form.get('model');
    requestFileSize = form.get('file').size;
    return new Response(JSON.stringify({ text: '识别完成' }), { status: 200 });
  });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'groq', api_key: 'gsk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  raw.status = 'verified'; raw.verification_status = 'verified'; raw.auth_grant.status = 'active'; raw.verified_models = ['whisper-large-v3-turbo'];
  await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
  const audio = new Blob(['mock-audio-bytes'], { type: 'audio/webm' });
  const result = await api.providerAccountTranscribe(env, 'user-a', id, 'whisper-large-v3-turbo', audio);
  assert.equal(result.ok, true);
  assert.equal(result.text, '识别完成');
  assert.equal(requestUrl, 'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.equal(requestModel, 'whisper-large-v3-turbo');
  assert.equal(requestFileSize, audio.size);
  assert.match(requestAuth, /^Bearer /);
});

test('PACC-G0-035: multimodal service bindings reject model/provider capability mismatches', () => {
  const api = load();
  assert.equal(api.providerServiceModelAllowed('image_generation', 'openai', 'gpt-image-2.5-sunburst'), true);
  assert.equal(api.providerServiceModelAllowed('image_generation', 'openrouter', 'gpt-image-2.5-sunburst'), false);
  assert.equal(api.providerServiceModelAllowed('image_generation', 'openai', 'gpt-4o'), false);
  assert.equal(api.providerServiceModelAllowed('audio_transcription', 'groq', 'whisper-large-v3-turbo'), true);
  assert.equal(api.providerServiceModelAllowed('audio_transcription', 'openai', 'gpt-transcribe'), true);
  assert.equal(api.providerServiceModelAllowed('audio_transcription', 'openai', 'whisper-large-v3'), false);
});


test('PACC-G0-036: multimodal service-binding API enforces provider-specific model capabilities before persisting bindings', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const createVerified = async (provider, models) => {
    const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider, api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
    const id = created.body.account.account_id;
    const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
    raw.status = 'verified'; raw.verification_status = 'verified'; raw.auth_grant.status = 'active'; raw.verified_models = models;
    await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
    return id;
  };
  const openaiId = await createVerified('openai', ['gpt-image-2.5-sunburst', 'gpt-transcribe', 'gpt-4o']);
  const invalidImage = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/image_generation', 'PUT', 'token-a', { provider_account_id: openaiId, provider_model: 'gpt-4o' }), env, new URL('https://worker.test/api/provider-account-bindings/image_generation')));
  assert.equal(invalidImage.status, 403);
  assert.equal(invalidImage.body.code, 'SERVICE_MODEL_CAPABILITY_UNSUPPORTED');
  const validImage = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/image_generation', 'PUT', 'token-a', { provider_account_id: openaiId, provider_model: 'gpt-image-2.5-sunburst' }), env, new URL('https://worker.test/api/provider-account-bindings/image_generation')));
  assert.equal(validImage.status, 200);
  const groqId = await createVerified('groq', ['whisper-large-v3-turbo', 'llama-3.3-70b-versatile']);
  const invalidAudio = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/audio_transcription', 'PUT', 'token-a', { provider_account_id: groqId, provider_model: 'llama-3.3-70b-versatile' }), env, new URL('https://worker.test/api/provider-account-bindings/audio_transcription')));
  assert.equal(invalidAudio.status, 403);
  assert.equal(invalidAudio.body.code, 'SERVICE_MODEL_CAPABILITY_UNSUPPORTED');
  const validAudio = await data(await api.providerServiceBindingEndpoint(req('/api/provider-account-bindings/audio_transcription', 'PUT', 'token-a', { provider_account_id: groqId, provider_model: 'whisper-large-v3-turbo' }), env, new URL('https://worker.test/api/provider-account-bindings/audio_transcription')));
  assert.equal(validAudio.status, 200);
});


test('PACC-G0-037: unsupported audio MIME types are rejected before Provider HTTP dispatch', async () => {
  let fetchCalls = 0;
  const api = load(async () => { fetchCalls++; return new Response(JSON.stringify({ text: 'unexpected' }), { status: 200 }); });
  const KV = makeKv(), env = envFor(KV);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'groq', api_key: 'gsk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const id = created.body.account.account_id;
  const raw = JSON.parse(KV.values.get(api.providerAccountPrefix('user-a') + id));
  raw.status = 'verified'; raw.verification_status = 'verified'; raw.auth_grant.status = 'active'; raw.verified_models = ['whisper-large-v3-turbo'];
  await KV.put(api.providerAccountPrefix('user-a') + id, JSON.stringify(raw));
  const result = await api.providerAccountTranscribe(env, 'user-a', id, 'whisper-large-v3-turbo', new Blob(['not audio'], { type: 'application/octet-stream' }));
  assert.equal(result.ok, false);
  assert.equal(result.status, 415);
  assert.equal(result.code, 'AUDIO_FORMAT_UNSUPPORTED');
  assert.equal(fetchCalls, 0);
});


test('PACC-G0-042: verify, rotate and revoke endpoints fail closed when the lifecycle Durable Object binding is absent', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  for (const [path,method,body] of [['/api/provider-accounts/'+id+'/verify','POST',undefined],['/api/provider-accounts/'+id+'/rotate','POST',{api_key:'sk-new-test-123456789012345'}],['/api/provider-accounts/'+id,'DELETE',undefined]]) {
    const result=await data(await api.providerAccountsEndpoint(req(path,method,'token-a',body),env,new URL('https://worker.test'+path)));
    assert.equal(result.status,503); assert.equal(result.body.code,'PROVIDER_ACCOUNT_MUTATION_COORDINATOR_UNAVAILABLE');
  }
});

test('PACC-G0-043: same-account verification and rotation are FIFO serialized by one Durable Object', async () => {
  const KV=makeKv(); let releaseProbe,signalProbe;
  const gate=new Promise(resolve=>{releaseProbe=resolve;}),started=new Promise(resolve=>{signalProbe=resolve;});
  const api=load(async()=>{signalProbe();await gate;return new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200});});
  const env=envFor(KV),objects=new Map();
  env.PROVIDER_ACCOUNT_MUTATIONS={
    idFromName:name=>name,
    get:id=>({fetch:async(url,init)=>{
      if(!objects.has(id))objects.set(id,new api.ProviderAccountMutationDO({},env));
      return objects.get(id).fetch(new Request(url,init));
    }})
  };
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  const verifying=api.providerAccountMutationDispatch(env,'user-a',id,'verify');
  await started;
  const rotating=api.providerAccountMutationDispatch(env,'user-a',id,'rotate',{api_key:'sk-new-test-123456789012345'});
  await waitForMutationQueue(objects);
  releaseProbe();
  const results=await Promise.all([verifying,rotating]);
  assert.equal(results[0].ok,true); assert.equal(results[1].ok,true);
  const record=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  assert.equal(record.status,'unverified'); assert.equal(record.auth_grant.status,'registered');
  assert.equal(await api.providerCredentialOpen(env,{user:'user-a',account_id:id,provider:'openai'},KV.values.get(api.providerCredentialStorageKey('user-a',id))),'sk-new-test-123456789012345');
  assert.equal(objects.size,1);
});

test('PACC-G0-044: Durable Object rejects malformed mutation requests and owner/account identities do not collide', async () => {
  const api=load(),object=new api.ProviderAccountMutationDO({},envFor(makeKv()));
  const bad=await object.fetch(new Request('https://do/mutate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:'user-a',account_id:'../other',operation:'revoke'})}));
  assert.equal(bad.status,400); assert.equal((await bad.json()).code,'MUTATION_INPUT_INVALID');
  const ids=[
    'provider-account:'+encodeURIComponent('user-a')+':'+'a'.repeat(32),
    'provider-account:'+encodeURIComponent('user-b')+':'+'a'.repeat(32),
    'provider-account:'+encodeURIComponent('user-a')+':'+'b'.repeat(32)
  ];
  assert.equal(new Set(ids).size,3);
});

test('PACC-G0-045: different ProviderAccounts use independent Durable Objects and can verify concurrently', async () => {
  const KV=makeKv(); let entered=0,release,signal;
  const gate=new Promise(resolve=>{release=resolve;}),bothEntered=new Promise(resolve=>{signal=resolve;});
  const api=load(async()=>{entered++;if(entered===2)signal();await gate;return new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200});});
  const env=envFor(KV),objects=new Map();
  env.PROVIDER_ACCOUNT_MUTATIONS={idFromName:name=>name,get:id=>({fetch:async(url,init)=>{
    if(!objects.has(id))objects.set(id,new api.ProviderAccountMutationDO({},env));
    return objects.get(id).fetch(new Request(url,init));
  }})};
  const create=async()=>{const r=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));return r.body.account.account_id;};
  const [a,b]=await Promise.all([create(),create()]);
  const one=api.providerAccountMutationDispatch(env,'user-a',a,'verify');
  const two=api.providerAccountMutationDispatch(env,'user-a',b,'verify');
  await bothEntered;
  assert.equal(objects.size,2);
  release();
  const results=await Promise.all([one,two]);
  assert.equal(results.every(x=>x.ok),true);
});

test('PACC-G0-046: revocation queued behind verification remains revoked and deletes the credential', async () => {
  const KV=makeKv(); let release,signal;
  const gate=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{signal=resolve;});
  const api=load(async()=>{signal();await gate;return new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200});});
  const env=envFor(KV),objects=new Map();
  env.PROVIDER_ACCOUNT_MUTATIONS={idFromName:name=>name,get:id=>({fetch:async(url,init)=>{
    if(!objects.has(id))objects.set(id,new api.ProviderAccountMutationDO({},env));
    return objects.get(id).fetch(new Request(url,init));
  }})};
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  const verify=api.providerAccountMutationDispatch(env,'user-a',id,'verify');
  await started;
  const revoke=api.providerAccountMutationDispatch(env,'user-a',id,'revoke');
  await waitForMutationQueue(objects);
  release();
  const results=await Promise.all([verify,revoke]);
  assert.equal(results[0].ok,true); assert.equal(results[1].ok,true);
  const record=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  assert.equal(record.status,'revoked'); assert.equal(record.auth_grant.status,'revoked');
  assert.equal(KV.values.has(api.providerCredentialStorageKey('user-a',id)),false);
});

test('PACC-G0-047: chat success cannot resurrect capability state after a queued account revocation', async () => {
  const KV=makeKv();let release,signal;
  const gate=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{signal=resolve;});
  const api=load(async(url,init)=>{
    if(String(url).endsWith('/models'))return new Response(JSON.stringify({data:[{id:'gpt-test'}]}),{status:200});
    signal();await gate;
    return new Response(JSON.stringify({choices:[{message:{content:'completed before revoke'}}],usage:{prompt_tokens:2,completion_tokens:3}}),{status:200});
  });
  const env=envFor(KV),objects=attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  const verified=await api.providerAccountMutationDispatch(env,'user-a',id,'verify');
  assert.equal(verified.ok,true);
  const chat=api.providerAccountChat(env,'user-a',id,{task_id:'task-race',agent_id:'executor',model:'gpt-test',messages:[{role:'user',content:'run'}]});
  await started;
  const revoke=api.providerAccountMutationDispatch(env,'user-a',id,'revoke');
  await waitForMutationQueue(objects);
  release();
  const [chatResult,revokeResult]=await Promise.all([chat,revoke]);
  assert.equal(revokeResult.ok,true);
  assert.equal(chatResult.ok,false);
  assert.equal(chatResult.status,409);
  assert.equal(chatResult.code,'ACCOUNT_NOT_ACTIVE_AFTER_CALL');
  const record=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  assert.equal(record.status,'revoked');
  assert.equal(record.auth_grant.status,'revoked');
  assert.equal((record.verified_capabilities||[]).includes('chat:completions'),false);
  assert.equal(objects.size,1);
  assert.equal(KV.values.has(api.providerCredentialStorageKey('user-a',id)),false);
});

test('PACC-G0-048: capability audit failure rolls back chat capability before returning failure', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerAccountMutationDispatch(env,'user-a',id,'verify')).ok,true);
  const correlationId='a'.repeat(32),agentRunId='b'.repeat(32),policyDecisionId='c'.repeat(32);
  KV.values.set('provider-audit:user-a:'+policyDecisionId,JSON.stringify({
    event_id:policyDecisionId,event_type:'policy.decision',policy_version:api.PROVIDER_POLICY_VERSION,
    action:'provider.model.invoke',decision:'allow',actor_user_id:'user-a',task_id:'audit-rollback',
    agent_id:'executor',account_id:id,model:'gpt-test',correlation_id:correlationId,agent_run_id:agentRunId,
    occurred_at:new Date().toISOString()
  }));
  let auditWrites=0;
  KV.fail.put=key=>key.startsWith('provider-audit:')&&++auditWrites===2;
  const result=await api.providerAccountMutationDispatch(env,'user-a',id,'record_chat_success',{
    task_id:'audit-rollback',agent_id:'executor',model:'gpt-test',correlation_id:correlationId,agent_run_id:agentRunId,
    policy_decision_id:policyDecisionId,policy_version:api.PROVIDER_POLICY_VERSION
  });
  assert.equal(result.ok,false);
  assert.equal(result.status,503);
  assert.equal(result.code,'CAPABILITY_AUDIT_PERSIST_FAILED');
  const record=JSON.parse(KV.values.get(api.providerAccountPrefix('user-a')+id));
  assert.deepEqual(Array.from(record.verified_capabilities),['models:list']);
  assert.deepEqual(Array.from(record.auth_grant.allowed_operations),['models:list']);
});

test('PACC-G0-049: chat capability metadata is written only through the lifecycle mutation dispatcher', () => {
  const start=worker.indexOf('async function providerAccountChat');
  const end=worker.indexOf('async function providerAuditList',start);
  assert.ok(start>=0&&end>start,'Provider chat helper boundaries exist');
  const chat=worker.slice(start,end);
  assert.match(chat,/providerAccountMutationDispatch\(env,user,id,"record_chat_success"/);
  assert.doesNotMatch(chat,/KV\.put\(providerAccountPrefix\(user\)\+id/);
});


test('PACC-G0-054: Meta consumer login and Meta Model API are separate and aggregator use is gated', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const listed=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','GET','token-a'),env,new URL('https://worker.test/api/provider-accounts')));
  const meta=listed.body.auth_capabilities.meta;
  assert.equal(meta.consumer_meta_ai.status,'official_consumer_service_no_public_third_party_model_api_auth_verified');
  assert.equal(meta.meta_model_api.status,'official_api_documented_written_authorization_required_for_aggregator');
  assert.equal(meta.meta_model_api.enabled_in_gateway,false);
  assert.equal(meta.meta_model_api.key_sharing,'prohibited_without_prior_written_permission');
  assert.match(meta.meta_model_api.aggregator_or_gateway,/prohibited unless Meta expressly authorizes it in writing/);
});

test('PACC-G0-055: Meta Model API key cannot enter remote ProviderAccount without written Meta aggregator authorization', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{
    provider:'meta',auth_mode:'meta_model_api',api_key:'meta-model-api-key-placeholder'
  }),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,403);
  assert.equal(result.body.code,'PROVIDER_TERMS_REQUIRE_WRITTEN_AUTHORIZATION');
  assert.equal((await api.providerAccountList(env,'user-a')).length,0);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-credential:v1:user-a:')),false);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-account:v1:user-a:')),false);
});

test('PACC-G0-050: ProviderAccount discovery exposes per-provider official auth capability boundaries', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const listed=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','GET','token-a'),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(listed.status,200);
  assert.equal(listed.body.auth_capabilities.openai.api_key.status,'implemented');
  assert.equal(listed.body.auth_capabilities.openai.workload_identity_federation.status,'official_documented_not_implemented');
  assert.equal(listed.body.auth_capabilities.anthropic.claude_ai_subscription_login.status,'prohibited_for_third_party_apps');
  assert.equal(listed.body.auth_capabilities.google.gemini_developer_api_oauth.status,'not_available_for_general_api');
  assert.equal(listed.body.auth_capabilities.google.gemini_cli_google_account_login.status,'prohibited_for_third_party_apps');
  assert.equal(listed.body.auth_capabilities.google.vertex_ai_adc.status,'official_documented_not_implemented');
  assert.equal(listed.body.auth_capabilities.google.vertex_ai_adc.runtime,'user-controlled local runtime for user ADC; service-account/workload identity is a separate cloud principal');
  assert.ok(listed.body.providers.includes('cerebras'));
  assert.equal(listed.body.auth_capabilities.cerebras.api_key.status,'implemented');
  assert.equal(listed.body.auth_capabilities.cerebras.api_key.auth,'Bearer');
  assert.equal(listed.body.auth_capabilities.cerebras.api_key.gateway_surface.function_calling,'not_exposed_by_current_gateway');
  assert.equal(listed.body.auth_capabilities.cerebras.api_key.gateway_surface.streaming,'not_exposed_by_current_gateway');
  assert.equal(listed.body.auth_capabilities.deepseek.official_account_oauth.status,'not_verified_disabled');
});


test('PACC-G0-056: Google Gemini CLI subscription OAuth is denied before ProviderAccount persistence', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{
    provider:'google',
    auth_mode:'google_gemini_cli_oauth',
    access_token:'google-cli-oauth-placeholder',
    refresh_token:'google-cli-refresh-placeholder'
  }),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,403);
  assert.equal(result.body.code,'PROVIDER_TERMS_PROHIBIT_THIRD_PARTY_OAUTH');
  assert.equal((await api.providerAccountList(env,'user-a')).length,0);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-credential:v1:user-a:')),false);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-account:v1:user-a:')),false);
});

test('PACC-G0-057: Google Vertex AI user ADC is rejected by cloud ProviderAccount until Local Runtime transport exists', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{
    provider:'google',
    auth_mode:'google_vertex_ai_adc',
    access_token:'user-adc-placeholder'
  }),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,400);
  assert.equal(result.body.code,'AUTH_MODE_REQUIRES_USER_CONTROLLED_RUNTIME');
  assert.equal((await api.providerAccountList(env,'user-a')).length,0);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-credential:v1:user-a:')),false);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-account:v1:user-a:')),false);
});

test('PACC-G0-058: Cerebras BYOK account verifies models and invokes the official OpenAI-compatible endpoint', async () => {
  const calls=[];
  const api=load(async(url,init)=>{
    calls.push({url:String(url),method:init.method,headers:init.headers,body:init.body?JSON.parse(init.body):null});
    if(!init.method||init.method==='GET')return new Response(JSON.stringify({object:'list',data:[{id:'zai-glm-4.7'},{id:'gpt-oss-120b'}]}),{status:200});
    return new Response(JSON.stringify({choices:[{message:{content:'Cerebras model response'}}],usage:{prompt_tokens:12,completion_tokens:18}}),{status:200});
  });
  const KV=makeKv(),env=envFor(KV,{PROVIDER_MODEL_PRICING_JSON:JSON.stringify({'zai-glm-4.7':{input_per_million:1,output_per_million:2}})});
  attachMutationCoordinator(api,env);
  const secret='csk_live_owner_scoped_secret_123456';
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'cerebras',display_name:'My Cerebras',api_key:secret}),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(created.status,201);
  assert.equal(created.body.account.provider,'cerebras');
  assert.equal(created.body.account.auth_mode,'api_key');
  assert.equal(JSON.stringify(created.body).includes(secret),false);
  const id=created.body.account.account_id;
  const stored=KV.values.get(api.providerCredentialStorageKey('user-a',id));
  assert.match(stored,/^pcred:v1:k1:/);
  assert.equal(stored.includes(secret),false);
  const verified=await api.providerVerifyAccount(env,'user-a',id);
  assert.equal(verified.ok,true);
  assert.deepEqual(Array.from(verified.models),['zai-glm-4.7','gpt-oss-120b']);
  assert.equal(calls[0].url,'https://api.cerebras.ai/v1/models');
  assert.equal(calls[0].headers.Authorization,'Bearer '+secret);
  const result=await api.providerAccountChat(env,'user-a',id,{task_id:'cerebras-task',agent_id:'planner',model:'zai-glm-4.7',messages:[{role:'user',content:'hello'}],max_output_tokens:128,max_cost_usd:0.01});
  assert.equal(result.ok,true);
  assert.equal(result.provider,'cerebras');
  assert.equal(result.text,'Cerebras model response');
  assert.equal(calls[1].url,'https://api.cerebras.ai/v1/chat/completions');
  assert.equal(calls[1].headers.Authorization,'Bearer '+secret);
  assert.equal(calls[1].body.model,'zai-glm-4.7');
  assert.equal(calls[1].body.max_completion_tokens,128);
  assert.equal(Object.prototype.hasOwnProperty.call(calls[1].body,'max_tokens'),false);
  assert.equal((await api.providerAuditList(env,'user-a')).some(e=>e.event_type==='model_call.completed'&&e.provider==='cerebras'),true);
});

test('PACC-G0-059: Cerebras account credentials remain owner-scoped and cross-user model calls are denied', async () => {
  let calls=0;
  const api=load(async(url,init)=>{calls++;return new Response(JSON.stringify({object:'list',data:[{id:'zai-glm-4.7'}]}),{status:200});});
  const KV=makeKv(),env=envFor(KV);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'cerebras',api_key:'csk_test_owner_key_123456789'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  const before=calls;
  const denied=await api.providerAccountChat(env,'user-b',id,{task_id:'cross-user',agent_id:'executor',model:'zai-glm-4.7',messages:[{role:'user',content:'hello'}]});
  assert.equal(denied.ok,false);
  assert.equal(denied.code,'ACCOUNT_NOT_VERIFIED_OR_REVOKED');
  assert.equal(calls,before,'cross-user access must not issue another Provider request');
  assert.equal((await api.providerAccountList(env,'user-b')).length,0);
});

test('PACC-G0-052: OpenAI SIWC identity and ChatGPT plan usage are distinct official capabilities', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const listed=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','GET','token-a'),env,new URL('https://worker.test/api/provider-accounts')));
  const siwc=listed.body.auth_capabilities.openai.chatgpt_sign_in_with_chatgpt;
  assert.equal(siwc.identity.status,'official_documented_not_implemented');
  assert.deepEqual(Array.from(siwc.identity.scopes),['openid','profile','email']);
  assert.equal(siwc.plan_usage.status,'official_documented_not_implemented');
  assert.ok(siwc.plan_usage.scopes.includes('chatgpt.tokens.use.direct'));
  assert.ok(siwc.plan_usage.scopes.includes('resource.invoke'));
  assert.equal(siwc.plan_usage.runtime,'user-controlled local runtime or a remote runtime controlled only by that user');
  assert.equal(siwc.plan_usage.token_storage,'persistent access/refresh tokens must remain local and under user control');
  assert.equal(siwc.plan_usage.cloudflare_worker_kv_do,'prohibited');
  assert.equal(siwc.plan_usage.pooling_or_cross_user_use,'prohibited');
  assert.equal(listed.body.auth_capabilities.openai.official_account_oauth.status,'not_available_for_general_api');
});

test('PACC-G0-053: OpenAI SIWC credentials are rejected before any remote ProviderAccount persistence', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{
    provider:'openai',auth_mode:'openai_chatgpt_siwc',api_key:'siwc-access-token-placeholder'
  }),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,400);
  assert.equal(result.body.code,'AUTH_MODE_REQUIRES_USER_CONTROLLED_RUNTIME');
  assert.equal((await api.providerAccountList(env,'user-a')).length,0);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-credential:v1:user-a:')),false);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-account:v1:user-a:')),false);
});

test('PACC-G0-051: requested OAuth auth_mode cannot silently fall through to API-key account creation', async () => {
  const api=load(),KV=makeKv(),env=envFor(KV);
  const result=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'google',auth_mode:'google_oauth',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  assert.equal(result.status,400);
  assert.equal(result.body.code,'AUTH_MODE_NOT_IMPLEMENTED');
  assert.equal((await api.providerAccountList(env,'user-a')).length,0);
  assert.equal([...KV.values.keys()].some(key=>key.startsWith('provider-credential:v1:user-a:')),false);
});


test('PACC-G0-060: UEAP correlation and per-agent run identity span the complete three-provider handoff', async () => {
  const api=load(async(url,init)=>{
    const u=String(url);
    if(!init.method||init.method==='GET'){
      if(u.includes('generativelanguage.googleapis.com'))return new Response(JSON.stringify({models:[{name:'models/gemini-test'}]}),{status:200});
      return new Response(JSON.stringify({data:[{id:'team-model'}]}),{status:200});
    }
    if(u.includes('generativelanguage.googleapis.com'))return new Response(JSON.stringify({candidates:[{content:{parts:[{text:'PASS Google role'}]}}]}),{status:200});
    if(u.includes('anthropic.com'))return new Response(JSON.stringify({content:[{type:'text',text:'PASS Anthropic role'}]}),{status:200});
    return new Response(JSON.stringify({choices:[{message:{content:'PASS OpenAI role'}}],usage:{prompt_tokens:10,completion_tokens:10}}),{status:200});
  });
  const KV=makeKv(),env=envFor(KV),ids=[];
  attachMutationCoordinator(api,env);
  for(const provider of ['openai','anthropic','google']){
    const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider,api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
    ids.push(created.body.account.account_id);
    assert.equal((await api.providerVerifyAccount(env,'user-a',ids.at(-1))).ok,true);
  }
  const result=await api.aiTeamRun(env,'user-a',{task:'Draft a test strategy',acceptance:'Include edge cases and review',roles:{
    planner:{account_id:ids[0],model:'team-model'},
    executor:{account_id:ids[1],model:'team-model'},
    reviewer:{account_id:ids[2],model:'gemini-test'}
  }});
  assert.equal(result.ok,true);
  assert.match(result.correlation_id,/^[a-f0-9]{32}$/);
  assert.deepEqual(Object.keys(result.agent_run_ids).sort(),['executor','planner','reviewer']);
  assert.equal(new Set(Object.values(result.agent_run_ids)).size,3);
  const events=await api.providerAuditList(env,'user-a');
  const taskEvents=events.filter(event=>event.task_id===result.task_id);
  assert.ok(taskEvents.length>=14,'task, handoff, model and capability events are all retained');
  assert.ok(taskEvents.every(event=>event.correlation_id===result.correlation_id),'every task event shares one correlation ID');
  assert.ok(taskEvents.every(event=>event.schema_version===2),'correlated events use Audit Event Schema v2');
  for(const role of ['planner','executor','reviewer']){
    assert.ok(taskEvents.some(event=>event.agent_id===role&&event.agent_run_id===result.agent_run_ids[role]),role+' model events bind the correct agent run');
  }
  const handoffs=taskEvents.filter(event=>event.event_type==='ai_team.handoff');
  assert.equal(handoffs.length,2);
  const handoffPairs=new Set(handoffs.map(event=>JSON.stringify([event.from_agent_run_id,event.to_agent_run_id])));
  assert.equal(handoffPairs.has(JSON.stringify([result.agent_run_ids.planner,result.agent_run_ids.executor])),true);
  assert.equal(handoffPairs.has(JSON.stringify([result.agent_run_ids.executor,result.agent_run_ids.reviewer])),true);
  assert.equal(taskEvents.some(event=>Object.hasOwn(event,'messages')||Object.hasOwn(event,'credential')||Object.hasOwn(event,'api_key')),false,'audit events must not copy prompts or credentials');
});

test('PACC-G0-061: malformed caller correlation or agent-run identifiers are rejected before Provider dispatch', async () => {
  let calls=0;
  const api=load(async(url,init)=>{
    if(!init.method||init.method==='GET')return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});
    calls++;
    return new Response(JSON.stringify({choices:[{message:{content:'ok'}}]}),{status:200});
  });
  const KV=makeKv(),env=envFor(KV);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  const base={task_id:'ueap-invalid',agent_id:'executor',model:'m',messages:[{role:'user',content:'hello'}]};
  const badCorrelation=await api.providerAccountChat(env,'user-a',id,{...base,correlation_id:'not-a-correlation-id'});
  const badAgentRun=await api.providerAccountChat(env,'user-a',id,{...base,agent_run_id:'not-an-agent-run-id'});
  assert.equal(badCorrelation.code,'MODEL_EXECUTION_CONTEXT_INVALID');
  assert.equal(badAgentRun.code,'MODEL_EXECUTION_CONTEXT_INVALID');
  assert.equal(calls,0,'only the verification GET is permitted; invalid execution context cannot dispatch chat');
});


test('PACC-G0-062: Web Chat, Code Agent, Feishu, and translation adapters propagate one server-created UEAP correlation', () => {
  const codeStart=worker.indexOf('async function codeLLM');
  const codeEnd=worker.indexOf('const codeGhHeaders',codeStart);
  assert.ok(codeStart>=0&&codeEnd>codeStart);
  const codeBlock=worker.slice(codeStart,codeEnd);
  assert.match(codeBlock,/providerContext\.correlationId = providerContext\.correlationId \|\| crypto\.randomUUID\(\)/);
  assert.match(codeBlock,/correlation_id: providerContext\.correlationId/);
  assert.match(codeBlock,/agent_run_id: providerContext\.agentRunId/);

  const promptStart=worker.indexOf('async function providerAccountPrompt');
  const promptEnd=worker.indexOf('async function providerAccountChat',promptStart);
  assert.ok(promptStart>=0&&promptEnd>promptStart);
  const promptBlock=worker.slice(promptStart,promptEnd);
  assert.match(promptBlock,/executionContext=\{\}/);
  assert.match(promptBlock,/correlation_id:executionContext\.correlationId/);
  assert.match(promptBlock,/agent_run_id:executionContext\.agentRunId/);

  const feishuStart=worker.indexOf('async function fsLLMMsgs');
  const feishuEnd=worker.indexOf('// ===== v99z 模型探针',feishuStart);
  assert.ok(feishuStart>=0&&feishuEnd>feishuStart);
  const feishuBlock=worker.slice(feishuStart,feishuEnd);
  assert.match(feishuBlock,/providerContext\.correlationId = providerContext\.correlationId/);
  assert.match(feishuBlock,/correlation_id: providerContext\.correlationId/);
  assert.match(feishuBlock,/agent_run_id: providerContext\.agentRunId/);

  const chatStart=worker.indexOf('async function runWorkChat');
  assert.ok(chatStart>=0);
  const chatBlock=worker.slice(chatStart,chatStart+45000);
  assert.match(chatBlock,/cx\.correlationId = cx\.correlationId \|\| crypto\.randomUUID\(\)/);
  assert.match(chatBlock,/cx\.agentRunId = cx\.agentRunId \|\| crypto\.randomUUID\(\)/);
  assert.match(chatBlock,/correlationId: cx\.correlationId, agentRunId: cx\.agentRunId/);

  const rivaStart=worker.indexOf('async function rivaTranslate');
  const rivaEnd=worker.indexOf('async function preTranslate',rivaStart);
  assert.ok(rivaStart>=0&&rivaEnd>rivaStart);
  const rivaBlock=worker.slice(rivaStart,rivaEnd);
  assert.match(rivaBlock,/correlation_id: providerContext\.correlationId/);
  assert.match(rivaBlock,/agent_run_id: crypto\.randomUUID/);
});


test('PACC-G0-063: direct ProviderAccount chat derives task, actor, correlation, and agent-run identity on the server', async () => {
  let providerCalls=0;
  const api=load(async(url,init)=>{
    providerCalls++;
    if(!init.method||init.method==='GET')return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});
    return new Response(JSON.stringify({choices:[{message:{content:'server identity accepted'}}],usage:{prompt_tokens:2,completion_tokens:3}}),{status:200});
  });
  const KV=makeKv(),env=envFor(KV);
  attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  const spoofCorrelation='a'.repeat(32),spoofAgentRun='b'.repeat(32);
  const response=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts/'+id+'/chat/completions','POST','token-a',{
    task_id:'client-chosen-task',agent_id:'admin-agent',correlation_id:spoofCorrelation,agent_run_id:spoofAgentRun,
    project_id:'victim-project',resource_scope:{repo:'victim/repo',ref:'main'},policy_decision_id:'forged-approval',approval_ref:'forged-approval-ref',
    model:'m',messages:[{role:'user',content:'hello'}]
  }),env,new URL('https://worker.test/api/provider-accounts/'+id+'/chat/completions')));
  assert.equal(response.status,200);
  assert.equal(response.body.ok,true);
  assert.equal(response.body.client_task_ref,'client-chosen-task');
  assert.notEqual(response.body.task_id,'client-chosen-task');
  assert.notEqual(response.body.correlation_id,spoofCorrelation);
  assert.notEqual(response.body.agent_run_id,spoofAgentRun);
  assert.match(response.body.task_id,/^[a-f0-9]{32}$/);
  assert.match(response.body.correlation_id,/^[a-f0-9]{32}$/);
  assert.match(response.body.agent_run_id,/^[a-f0-9]{32}$/);
  const events=await api.providerAuditList(env,'user-a');
  const intent=events.find(event=>event.event_type==='model_call.intent'&&event.task_id===response.body.task_id);
  assert.ok(intent);
  assert.equal(intent.actor_user_id,'user-a');
  assert.equal(intent.agent_id,'provider-account-api');
  assert.notEqual(intent.correlation_id,spoofCorrelation);
  assert.notEqual(intent.agent_run_id,spoofAgentRun);
  assert.equal(Object.hasOwn(intent,'project_id')||Object.hasOwn(intent,'resource_scope')||Object.hasOwn(intent,'approval_ref'),false,'client resource and approval claims are not persisted as trusted execution context');
  assert.match(intent.policy_decision_id,/^[a-f0-9]{32}$/,'policy decision id is generated by the server');
  assert.notEqual(intent.policy_decision_id,'forged-approval');
  const policyDecision=events.find(event=>event.event_type==='policy.decision'&&event.event_id===intent.policy_decision_id);
  assert.ok(policyDecision);
  assert.equal(policyDecision.decision,'allow');
  assert.equal(intent.policy_version,api.PROVIDER_POLICY_VERSION);
  assert.equal(providerCalls,2,'only the account verification and one authorized model call reach the provider');
});


test('PACC-G0-064: all public model routes derive canonical execution IDs and Agent identity server-side', () => {
  const accountRouteStart=worker.indexOf('if (match && request.method === "POST" && match[2] === "chat/completions")');
  const accountRouteEnd=worker.indexOf('if (request.method === "DELETE" && match',accountRouteStart);
  assert.ok(accountRouteStart>=0&&accountRouteEnd>accountRouteStart);
  const accountRoute=worker.slice(accountRouteStart,accountRouteEnd);
  assert.match(accountRoute,/task_id: crypto\.randomUUID\(\)/);
  assert.match(accountRoute,/agent_id: "provider-account-api"/);
  assert.match(accountRoute,/correlation_id: crypto\.randomUUID\(\)/);
  assert.match(accountRoute,/agent_run_id: crypto\.randomUUID\(\)/);
  assert.doesNotMatch(accountRoute,/task_id:\s*body\.task_id|agent_id:\s*body\.agent_id/);

  assert.match(worker,/taskId: crypto\.randomUUID\(\)\.replace\(/);
  assert.match(worker,/clientTaskRef: typeof b\.task_id === "string"/);
  assert.match(worker,/task_id: crypto\.randomUUID\(\)\.replace\(/);
  assert.match(worker,/agent_id: "openai-compatible-api"/);

  const fileAiStart=worker.indexOf('if (path === "/api/file/ai"');
  const fileAiEnd=worker.indexOf('// ---- 翻译诊断',fileAiStart);
  assert.ok(fileAiStart>=0&&fileAiEnd>fileAiStart);
  const fileAi=worker.slice(fileAiStart,fileAiEnd);
  assert.match(fileAi,/task_id: crypto\.randomUUID\(\)/);
  assert.match(fileAi,/correlation_id: crypto\.randomUUID\(\)/);
  assert.match(fileAi,/agent_run_id: crypto\.randomUUID\(\)/);

  const translateStart=worker.indexOf('if (path === "/api/translate" && request.method === "POST")');
  const translateEnd=worker.indexOf('// ---- v29 记忆',translateStart);
  assert.ok(translateStart>=0&&translateEnd>translateStart);
  const translate=worker.slice(translateStart,translateEnd);
  assert.match(translate,/taskId: crypto\.randomUUID\(\)/);
  assert.match(translate,/correlationId: crypto\.randomUUID\(\)/);
  assert.match(translate,/task_id: providerContext\.taskId/);

  const aggStart=worker.indexOf('async function aggTranslate');
  const aggEnd=worker.indexOf('const mtText',aggStart);
  assert.ok(aggStart>=0&&aggEnd>aggStart);
  const agg=worker.slice(aggStart,aggEnd);
  assert.match(agg,/correlation_id: providerContext\.correlationId/);
  assert.match(agg,/agent_run_id: providerContext\.agentRunId/);
});


test('PACC-G0-065: unverified project/resource claims fail closed and Workbench scope is attached only after server task-manifest reload', async () => {
  let providerCalls=0;
  const api=load(async(url,init)=>{
    if(!init.method||init.method==='GET')return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});
    providerCalls++;
    return new Response(JSON.stringify({choices:[{message:{content:'should not be called'}}]}),{status:200});
  });
  const KV=makeKv(),env=envFor(KV);
  attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  for(const agent_id of ['code-project','code-auto-repair']){
    const missingScope=await api.providerAccountChat(env,'user-a',id,{
      task_id:'task-no-scope-0001',agent_id,model:'m',messages:[{role:'user',content:'edit file'}]
    });
    assert.equal(missingScope.status,403);
    assert.equal(missingScope.code,'EXECUTION_RESOURCE_SCOPE_REQUIRED');
  }
  assert.equal(providerCalls,0,'Workbench and auto-repair agents cannot dispatch without an explicit resource scope');
  const forgedTaskId='task-forged-scope-0001';
  const denied=await api.providerAccountChat(env,'user-a',id,{
    task_id:forgedTaskId,agent_id:'code-project',model:'m',messages:[{role:'user',content:'edit file'}],
    project_id:'owner/alpha',
    resource_scope:{repo:'owner/alpha',ref:'main',allowed_paths:['worker.js']}
  });
  assert.equal(denied.status,403);
  assert.equal(denied.code,'EXECUTION_RESOURCE_SCOPE_INVALID');
  const forgedFlag=await api.providerAccountChat(env,'user-a',id,{
    task_id:forgedTaskId,agent_id:'code-project',model:'m',messages:[{role:'user',content:'edit file'}],
    project_id:'owner/alpha',resource_scope:{verified:true,repo:'owner/alpha',ref:'main',allowed_paths:['worker.js']}
  });
  assert.equal(forgedFlag.code,'EXECUTION_RESOURCE_SCOPE_INVALID');
  assert.equal(providerCalls,0,'missing task manifests and caller-supplied verified flags are both rejected before Provider dispatch');
  const validTaskId='task-scope-valid-0001';
  const manifest={version:1,objective:'edit one file',base_ref:'main',allowed_paths:['worker.js'],expected_outputs:['bounded change'],exit_checks:['tests pass']};
  KV.values.set('code:task:user-a:owner/alpha:'+validTaskId,JSON.stringify({task_id:validTaskId,owner_user:'user-a',repo:'owner/alpha',task_manifest:manifest}));
  const accepted=await api.providerAccountChat(env,'user-a',id,{
    task_id:validTaskId,agent_id:'code-project',model:'m',messages:[{role:'user',content:'edit file'}],
    project_id:'owner/alpha',
    resource_scope:{repo:'owner/alpha',ref:'main',allowed_paths:['worker.js']}
  });
  assert.equal(accepted.ok,true);
  assert.equal(providerCalls,1);
  const scopedEvents=await api.providerAuditList(env,'user-a');
  const scopedPolicy=scopedEvents.find(event=>event.event_type==='policy.decision'&&event.task_id===validTaskId&&event.decision==='allow');
  assert.ok(scopedPolicy);
  assert.equal(scopedPolicy.policy_version,api.PROVIDER_POLICY_VERSION);
  const scopedIntent=scopedEvents.find(event=>event.event_type==='model_call.intent'&&event.task_id===validTaskId);
  assert.ok(scopedIntent);
  assert.equal(scopedIntent.policy_decision_id,scopedPolicy.event_id);
  assert.equal(scopedIntent.policy_version,api.PROVIDER_POLICY_VERSION);
  assert.equal(scopedIntent.project_id,'owner/alpha');
  assert.deepEqual(scopedIntent.resource_scope,{version:1,repo:'owner/alpha',ref:'main',allowed_paths:['worker.js']});
  const scopedCapability=scopedEvents.find(event=>event.event_type==='provider_account.capability_verified'&&event.task_id===validTaskId);
  assert.ok(scopedCapability);
  assert.equal(scopedCapability.policy_decision_id,scopedPolicy.event_id);
  assert.equal(scopedCapability.project_id,'owner/alpha');
  const widened=await api.providerAccountChat(env,'user-a',id,{
    task_id:validTaskId,agent_id:'code-project',model:'m',messages:[{role:'user',content:'edit file'}],
    project_id:'owner/alpha',resource_scope:{repo:'owner/alpha',ref:'main',allowed_paths:['worker.js','secrets.txt']}
  });
  assert.equal(widened.code,'EXECUTION_RESOURCE_SCOPE_INVALID');
  assert.equal(providerCalls,1,'scope widening beyond the immutable task manifest is rejected before another Provider call');

  const codeStart=worker.indexOf('async function codeProject');
  const manifestSaved=worker.indexOf('const manifestSaved = await codeTaskRecord',codeStart);
  const taskReload=worker.indexOf('const authoritativeTask = await codeTaskLoad',manifestSaved);
  const scopeAttach=worker.indexOf('providerContext.resourceScope =',taskReload);
  const firstModelCall=worker.indexOf('await codeLLM',scopeAttach);
  assert.ok(codeStart>=0&&manifestSaved>codeStart&&taskReload>manifestSaved&&scopeAttach>taskReload&&firstModelCall>scopeAttach,
    'Workbench must reload the owner-scoped task manifest before attaching its resource scope to Provider calls');
  assert.match(worker,/resource_scope: providerContext\.resourceScope/);
  assert.match(worker,/const executionScopeFields=hasScopeClaim\?await providerExecutionScopeResolve/);
  assert.match(worker,/\.\.\.executionScopeFields/);
});


test('PACC-G0-066: versioned Provider policy decision defaults to deny, is written before dispatch and binds capability writeback', async () => {
  let KV,providerCalls=0,policySeenAtDispatch=false;
  const api=load(async(url,init)=>{
    if(!init.method||init.method==='GET')return new Response(JSON.stringify({data:[{id:'m'}]}),{status:200});
    providerCalls++;
    const rows=[...KV.values.entries()].filter(([key])=>key.startsWith('provider-audit:user-a:')).map(([,value])=>JSON.parse(value));
    const decision=rows.find(event=>event.event_type==='policy.decision'&&event.decision==='allow');
    const intent=rows.find(event=>event.event_type==='model_call.intent'&&decision&&event.policy_decision_id===decision.event_id);
    assert.ok(decision,'policy decision must be persisted before Provider dispatch');
    assert.ok(intent,'model intent must reference the persisted policy decision before Provider dispatch');
    policySeenAtDispatch=true;
    return new Response(JSON.stringify({choices:[{message:{content:'policy-bound response'}}],usage:{prompt_tokens:2,completion_tokens:3}}),{status:200});
  });
  KV=makeKv();const env=envFor(KV);attachMutationCoordinator(api,env);
  const created=await data(await api.providerAccountsEndpoint(req('/api/provider-accounts','POST','token-a',{provider:'openai',api_key:'sk-test-123456789012345'}),env,new URL('https://worker.test/api/provider-accounts')));
  const id=created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env,'user-a',id)).ok,true);
  const allowed=await api.providerAccountChat(env,'user-a',id,{task_id:'policy-task',agent_id:'provider-account-probe',model:'m',messages:[{role:'user',content:'hello'}]});
  assert.equal(allowed.ok,true);
  assert.equal(policySeenAtDispatch,true);
  const events=await api.providerAuditList(env,'user-a');
  const decision=events.find(event=>event.event_type==='policy.decision'&&event.task_id==='policy-task');
  assert.equal(decision.decision,'allow');
  assert.equal(decision.action,'provider.model.invoke');
  assert.equal(decision.policy_version,api.PROVIDER_POLICY_VERSION);
  for(const type of ['model_call.intent','model_call.dispatched','provider_account.capability_verified','model_call.completed']){
    const event=events.find(row=>row.event_type===type&&row.task_id==='policy-task');
    assert.ok(event,'missing '+type);
    assert.equal(event.policy_decision_id,decision.event_id);
    assert.equal(event.policy_version,api.PROVIDER_POLICY_VERSION);
  }
  const denied=await api.providerAccountChat(env,'user-a',id,{task_id:'policy-denied',agent_id:'unregistered-agent',model:'m',messages:[{role:'user',content:'hello'}]});
  assert.equal(denied.status,403);
  assert.equal(denied.code,'POLICY_AGENT_NOT_REGISTERED');
  assert.equal(providerCalls,1,'only the allowed model request may reach the Provider; verification is a GET probe');
  const denyEvent=events.find(event=>event.event_type==='policy.decision'&&event.task_id==='policy-denied');
  assert.equal(denyEvent,undefined,'denial is written to the same audit ledger after the read above');
  const refreshed=await api.providerAuditList(env,'user-a');
  assert.equal(refreshed.find(event=>event.event_type==='policy.decision'&&event.task_id==='policy-denied').decision,'deny');
  assert.equal(api.providerPolicyEvaluateModelCall({action:'provider.tool.execute'}).reason_code,'POLICY_ACTION_UNSUPPORTED');
});


test('PACC-G0-067: service-binding audit rollback failure leaves the persisted binding disabled', async () => {
  const api = load(async (_url, init) => {
    if (!init.method || init.method === 'GET') return new Response(JSON.stringify({ data: [{ id: 'test-model' }] }), { status: 200 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
  });
  const KV = makeKv(), env = envFor(KV);
  attachMutationCoordinator(api, env);
  const created = await data(await api.providerAccountsEndpoint(req('/api/provider-accounts', 'POST', 'token-a', { provider: 'openai', api_key: 'sk-test-123456789012345' }), env, new URL('https://worker.test/api/provider-accounts')));
  const accountId = created.body.account.account_id;
  assert.equal((await api.providerVerifyAccount(env, 'user-a', accountId)).ok, true);
  let auditWrites = 0, rollbackFails = false;
  KV.fail.put = key => {
    if (String(key).startsWith('provider-audit:user-a:')) { auditWrites++; return auditWrites === 2; }
    return false;
  };
  KV.fail.delete = key => rollbackFails && String(key).includes('cron_issue_agent');
  rollbackFails = true;
  const response = await data(await api.providerServiceBindingEndpoint(
    req('/api/provider-account-bindings/cron_issue_agent', 'PUT', 'token-a', { provider_account_id: accountId, provider_model: 'test-model' }),
    env, new URL('https://worker.test/api/provider-account-bindings/cron_issue_agent')
  ));
  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'SERVICE_BINDING_AUDIT_ROLLBACK_FAILED');
  const bindingEntry = [...KV.values.entries()].find(([key]) => String(key).includes('cron_issue_agent'));
  assert.ok(bindingEntry, 'failed rollback leaves the intermediate record available for inspection');
  const persisted = JSON.parse(bindingEntry[1]);
  assert.equal(persisted.enabled, false, 'no binding may remain usable without durable audit authorization');
  assert.equal(persisted.state, 'pending_audit');
  const loaded = await api.providerServiceBindingLoad(env, 'user-a', 'cron_issue_agent');
  assert.equal(loaded.ok, false);
  assert.equal(loaded.code, 'SERVICE_BINDING_NOT_CONFIGURED');
});


test('PACC-G0-0900: credential-store outage is not misreported as an authorization denial', async () => {
  const api = load(), KV = makeKv(), env = envFor(KV);
  const id = 'a'.repeat(32);
  KV.fail.get = true;
  const loaded = await api.providerCredentialLoad(env, 'user-a', id);
  assert.equal(loaded.ok, false);
  assert.equal(loaded.status, 503);
  assert.equal(loaded.code, 'CREDENTIAL_UNAVAILABLE');
  const context = await api.providerAccountRouteContext(req('/api/provider-accounts/' + id + '/chat/completions', 'POST', 'token-a', { provider_account_id: id }), env, new URL('https://worker.test/api/provider-accounts/' + id + '/chat/completions'), { provider_account_id: id });
  assert.equal(context.ok, false);
  assert.equal(context.status, 503, 'storage outage must remain service-unavailable');
  assert.equal(context.code, 'CREDENTIAL_UNAVAILABLE');
});
