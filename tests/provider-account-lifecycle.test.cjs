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
