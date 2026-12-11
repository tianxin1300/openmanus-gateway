'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  LocalRuntimeTaskDO,
  handleLocalRuntimeRoute
} = require('../provider-local-runtime/bridge-worker.mjs');

class MemoryStorage {
  constructor() { this.values = new Map(); }
  async get(key) { return this.values.get(key) ?? null; }
  async put(key, value) { this.values.set(key, structuredClone(value)); }
  async delete(key) { return this.values.delete(key); }
  async list(options = {}) {
    const prefix = options.prefix || '';
    const entries = [...this.values.entries()].filter(([key]) => key.startsWith(prefix));
    return new Map(entries.slice(0, options.limit || entries.length));
  }
}

const runtimeId = 'local-runtime-do-id-001';
const owner = 'user-owner-001';
const accountId = 'openai-local-account-01';
const hostId = 'urn:uuid:123e4567-e89b-42d3-a456-426614174000';
const scopes = ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];

function accountBinding(overrides = {}) {
  return {
    account_id: accountId,
    provider: 'openai',
    auth_mode: 'openai_chatgpt_siwc',
    subject_hash: 'a'.repeat(64),
    scopes,
    models: [{ slug: 'gpt-local', display_name: 'GPT Local' }],
    ...overrides
  };
}

function taskEnvelope(overrides = {}) {
  const now = Date.now();
  return {
    owner,
    runtime_id: runtimeId,
    task_id: crypto.randomUUID(),
    account_id: accountId,
    provider: 'openai',
    model: 'gpt-local',
    request: { model: 'gpt-local', input: [{ role: 'user', content: 'hello local runtime' }] },
    consent_id: crypto.randomUUID(),
    consent_expires_at: now + 5 * 60 * 1000,
    expires_at: now + 10 * 60 * 1000,
    ...overrides
  };
}

async function makeRuntime(t) {
  const storage = new MemoryStorage();
  const state = { id: { toString: () => runtimeId }, storage };
  const runtime = new LocalRuntimeTaskDO(state, {});
  const keys = crypto.generateKeyPairSync('ed25519');
  const publicKeyJwk = keys.publicKey.export({ format: 'jwk' });
  const start = await runtime.fetch(new Request('https://do/pair/start', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ owner, expires_at: Date.now() + 5 * 60 * 1000 })
  }));
  assert.equal(start.status, 200);
  const paired = await runtime.fetch(new Request('https://do/pair/complete', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      host_id: hostId, public_key_jwk: publicKeyJwk,
      device_label: 'test runtime', accounts: [accountBinding()]
    })
  }));
  assert.equal(paired.status, 200);
  t.after(async () => {});
  return { runtime, storage, keys, publicKeyJwk };
}

async function call(runtime, path, body) {
  const response = await runtime.fetch(new Request('https://do' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  }));
  return { status: response.status, body: await response.json() };
}

async function enqueueApproved(runtime, overrides = {}) {
  const envelope = taskEnvelope(overrides);
  const prepared = await call(runtime, '/tasks/prepare', envelope);
  assert.equal(prepared.status, 201);
  const approved = await call(runtime, '/tasks/approve', {
    owner: envelope.owner, runtime_id: envelope.runtime_id,
    approval_ref: prepared.body.approval_ref
  });
  assert.equal(approved.status, 200);
  return call(runtime, '/tasks/enqueue', {
    ...envelope, approval_ref: prepared.body.approval_ref
  });
}

test('LRTB-001: pairing binds one owner, host, Ed25519 public key and verified local account metadata', async t => {
  const { runtime } = await makeRuntime(t);
  const status = await call(runtime, '/runtime/status', { owner });
  assert.equal(status.status, 200);
  assert.equal(status.body.runtime.runtime_id, runtimeId);
  assert.equal(status.body.runtime.host_id, hostId);
  assert.equal(status.body.runtime.accounts[0].account_id, accountId);
  assert.equal(status.body.runtime.status, 'active');
  assert.equal((await call(runtime, '/runtime/status', { owner: 'another-user' })).status, 403);
});

test('LRTB-002: pairing rejects expired codes, private JWK material and missing Plan Usage scopes', async t => {
  const expiredStorage = new MemoryStorage();
  const expired = new LocalRuntimeTaskDO({ id: { toString: () => runtimeId }, storage: expiredStorage }, {});
  await call(expired, '/pair/start', { owner, expires_at: Date.now() - 1 });
  const start = await call(expired, '/pair/start', { owner, expires_at: Date.now() + 1000 });
  assert.equal(start.status, 200);
  const badKey = crypto.generateKeyPairSync('ed25519').privateKey.export({ format: 'jwk' });
  assert.equal((await call(expired, '/pair/complete', {
    host_id: hostId, public_key_jwk: badKey, accounts: [accountBinding()]
  })).status, 400);

  const other = new LocalRuntimeTaskDO({ id: { toString: () => runtimeId }, storage: new MemoryStorage() }, {});
  await call(other, '/pair/start', { owner, expires_at: Date.now() + 1000 });
  const publicKeyJwk = crypto.generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
  const invalid = accountBinding({ scopes: ['openid', 'profile', 'email'] });
  assert.equal((await call(other, '/pair/complete', {
    host_id: hostId, public_key_jwk: publicKeyJwk, accounts: [invalid]
  })).status, 400);
});

test('LRTB-003: task enqueue is owner/account/model/consent bound and rejects unsafe request shapes', async t => {
  const { runtime } = await makeRuntime(t);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({ owner: 'other-user' }))).status, 403);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({ account_id: 'other-account' }))).status, 403);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({ model: 'unbound-model' }))).status, 403);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({ expires_at: Date.now() - 1 }))).status, 400);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({
    request: { model: 'gpt-local', input: [{ role: 'system', content: 'bypass' }] }
  }))).status, 400);
  assert.equal((await call(runtime, '/tasks/enqueue', taskEnvelope({
    request: { model: 'gpt-local', input: [{ role: 'user', content: 'x' }], store: true }
  }))).status, 400);
  const accepted = await enqueueApproved(runtime);
  assert.equal(accepted.status, 202);
  assert.equal(accepted.body.task.status, 'pending');
});

test('LRTB-004: claim lease, replay protection, account-bound acknowledgement and audit events', async t => {
  const { runtime } = await makeRuntime(t);
  const queued = await enqueueApproved(runtime);
  const taskId = queued.body.task.task_id;
  const claimed = await call(runtime, '/tasks/claim', { runtime_id: runtimeId });
  assert.equal(claimed.status, 200);
  assert.equal(claimed.body.task.task_id, taskId);
  assert.ok(claimed.body.task.lease_token);
  const lease = claimed.body.task.lease_token;

  const badAck = await call(runtime, '/tasks/ack', {
    runtime_id: runtimeId, task_id: taskId, lease_token: 'wrong',
    account_id: accountId, outcome: 'completed', result: { text: 'not accepted' }
  });
  assert.equal(badAck.status, 409);

  const goodAck = await call(runtime, '/tasks/ack', {
    runtime_id: runtimeId, task_id: taskId, lease_token: lease,
    account_id: accountId, outcome: 'completed',
    result: { text: 'local result', usage: { input_tokens: 3, output_tokens: 2, total_tokens: 5, secret: 'drop' } }
  });
  assert.equal(goodAck.status, 200);
  assert.deepEqual(goodAck.body.task.result, {
    text: 'local result', usage: { input_tokens: 3, output_tokens: 2, total_tokens: 5 }
  });
  const status = await call(runtime, '/tasks/status', { owner, task_id: taskId });
  assert.equal(status.body.task.status, 'completed');
  const events = await call(runtime, '/events/list', { owner });
  assert.ok(events.body.events.some(event => event.type === 'local_runtime.task_enqueued'));
  assert.ok(events.body.events.some(event => event.type === 'local_runtime.task_claimed'));
  assert.ok(events.body.events.some(event => event.type === 'local_runtime.task_completed'));
});

test('LRTB-005: cancellation, lease expiry and runtime revocation fail closed', async t => {
  const { runtime } = await makeRuntime(t);
  const queued = await enqueueApproved(runtime);
  const taskId = queued.body.task.task_id;
  assert.equal((await call(runtime, '/tasks/cancel', { owner: 'other-user', task_id: taskId })).status, 404);
  assert.equal((await call(runtime, '/tasks/cancel', { owner, task_id: taskId })).status, 200);
  assert.equal((await call(runtime, '/tasks/claim', { runtime_id: runtimeId })).body.task, null);
  const revokeQueued = await enqueueApproved(runtime);
  const revokeTaskId = revokeQueued.body.task.task_id;
  assert.equal((await call(runtime, '/runtime/revoke', { owner })).status, 200);
  assert.equal((await call(runtime, '/tasks/claim', { runtime_id: runtimeId })).status, 403);
  const revokedTask = await call(runtime, '/tasks/status', { owner, task_id: revokeTaskId });
  assert.equal(revokedTask.body.task.status, 'cancelled');
  const events = await call(runtime, '/events/list', { owner });
  assert.ok(events.body.events.some(event =>
    event.type === 'local_runtime.task_cancelled' &&
    event.task_id === revokeTaskId &&
    event.code === 'LOCAL_RUNTIME_REVOKED'
  ));
});

test('LRTB-006: signed runtime routes bind method, path, body, timestamp and one-time nonce', async t => {
  const { runtime, keys, publicKeyJwk } = await makeRuntime(t);
  const queued = await enqueueApproved(runtime);
  const taskId = queued.body.task.task_id;
  const namespace = {
    idFromName: () => ({ toString: () => runtimeId }),
    idFromString: id => {
      if (id !== runtimeId) throw new Error('unknown runtime');
      return { toString: () => runtimeId };
    },
    get: () => ({ fetch: (url, init) => runtime.fetch(new Request(url, init)) })
  };
  const env = { LOCAL_RUNTIME_TASKS: namespace };
  const authUser = async request => request.headers.get('authorization') === 'Bearer user-token' ? owner : null;

  const signedRequest = async (pathname, body, nonce = crypto.randomBytes(18).toString('base64url')) => {
    const raw = JSON.stringify(body);
    const timestamp = String(Date.now());
    const digest = crypto.createHash('sha256').update(raw).digest('hex');
    const canonical = ['POST', pathname, timestamp, nonce, digest].join('\n');
    const signature = crypto.sign(null, Buffer.from(canonical), keys.privateKey).toString('base64url');
    return new Request('https://gateway.test' + pathname, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-local-runtime-id': runtimeId,
        'x-local-runtime-timestamp': timestamp,
        'x-local-runtime-nonce': nonce,
        'x-local-runtime-signature': signature
      },
      body: raw
    });
  };

  const claimPath = '/api/local-runtime/tasks/claim';
  const nonce = crypto.randomBytes(18).toString('base64url');
  const claimRequest = await signedRequest(claimPath, { runtime_id: runtimeId }, nonce);
  const claimResponse = await handleLocalRuntimeRoute(claimRequest, env, new URL(claimRequest.url), authUser);
  assert.equal(claimResponse.status, 200);
  const claim = await claimResponse.json();
  assert.equal(claim.task.task_id, taskId);

  const replayRequest = await signedRequest(claimPath, { runtime_id: runtimeId }, nonce);
  const replayResponse = await handleLocalRuntimeRoute(replayRequest, env, new URL(replayRequest.url), authUser);
  assert.equal(replayResponse.status, 409);

  const ackPath = '/api/local-runtime/tasks/ack';
  const ackBody = {
    runtime_id: runtimeId, task_id: taskId, lease_token: claim.task.lease_token,
    account_id: accountId, outcome: 'completed', result: { text: 'signed result' }
  };
  const ackRequest = await signedRequest(ackPath, ackBody);
  const ackResponse = await handleLocalRuntimeRoute(ackRequest, env, new URL(ackRequest.url), authUser);
  assert.equal(ackResponse.status, 200);

  const repeatedAck = await signedRequest(ackPath, ackBody);
  const repeatedResponse = await handleLocalRuntimeRoute(repeatedAck, env, new URL(repeatedAck.url), authUser);
  assert.equal(repeatedResponse.status, 200);
  assert.equal((await repeatedResponse.json()).idempotent, true);

  const alteredAck = await signedRequest(ackPath, { ...ackBody, result: { text: 'altered result' } });
  const alteredResponse = await handleLocalRuntimeRoute(alteredAck, env, new URL(alteredAck.url), authUser);
  assert.equal(alteredResponse.status, 409);
});

test('LRTB-008: lease and consent expiry transitions are recorded in the runtime event ledger', async t => {
  const { runtime, storage } = await makeRuntime(t);
  const queued = await enqueueApproved(runtime);
  const taskId = queued.body.task.task_id;
  const taskKey = 'task:' + taskId;
  const task = await storage.get(taskKey);

  await storage.put(taskKey, {
    ...task, status: 'leased', lease_token: 'expired-lease-token',
    lease_expires_at: Date.now() - 1
  });
  const reclaimed = await call(runtime, '/tasks/claim', { runtime_id: runtimeId });
  assert.equal(reclaimed.body.task.task_id, taskId);

  await storage.put(taskKey, {
    ...task, status: 'pending', lease_token: null,
    lease_expires_at: null, consent_expires_at: Date.now() - 1
  });
  const noClaim = await call(runtime, '/tasks/claim', { runtime_id: runtimeId });
  assert.equal(noClaim.body.task, null);
  const events = await call(runtime, '/events/list', { owner });
  assert.ok(events.body.events.some(event =>
    event.type === 'local_runtime.task_lease_expired' && event.task_id === taskId
  ));
  assert.ok(events.body.events.some(event =>
    event.type === 'local_runtime.task_expired' && event.task_id === taskId &&
    event.code === 'LOCAL_CONSENT_EXPIRED'
  ));
});

test('LRTB-007: authenticated owner pairing and explicit enqueue consent are enforced at Worker routes', async t => {
  const storage = new MemoryStorage();
  const keys = crypto.generateKeyPairSync('ed25519');
  const publicKeyJwk = keys.publicKey.export({ format: 'jwk' });
  let activeRuntimeId = runtimeId;
  const runtime = new LocalRuntimeTaskDO({ id: { toString: () => activeRuntimeId }, storage }, {});
  const stub = { fetch: (url, init) => runtime.fetch(new Request(url, init)) };
  const namespace = {
    idFromName: () => ({ toString: () => activeRuntimeId }),
    idFromString: id => {
      if (id !== activeRuntimeId) throw new Error('unknown runtime');
      return { toString: () => activeRuntimeId };
    },
    get: () => stub
  };
  const env = { LOCAL_RUNTIME_TASKS: namespace };
  const authUser = async request => request.headers.get('authorization') === 'Bearer user-token' ? owner : null;

  const startRequest = new Request('https://gateway.test/api/local-runtime/pair/start', {
    method: 'POST', headers: { authorization: 'Bearer user-token' }
  });
  const startResponse = await handleLocalRuntimeRoute(startRequest, env, new URL(startRequest.url), authUser);
  assert.equal(startResponse.status, 200);
  const started = await startResponse.json();
  assert.ok(started.pairing_code);

  const completeRequest = new Request('https://gateway.test/api/local-runtime/pair/complete', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      pairing_code: started.pairing_code, host_id: hostId,
      public_key_jwk: publicKeyJwk, device_label: 'paired test',
      accounts: [accountBinding()]
    })
  });
  const completeResponse = await handleLocalRuntimeRoute(completeRequest, env, new URL(completeRequest.url), authUser);
  assert.equal(completeResponse.status, 200);
  const paired = await completeResponse.json();
  assert.equal(paired.runtime_id, runtimeId);

  const enqueueBody = {
    runtime_id: runtimeId, account_id: accountId, provider: 'openai',
    model: 'gpt-local', request: { model: 'gpt-local', input: [{ role: 'user', content: 'approved task' }] }
  };
  const ownerPost = (path, body) => new Request('https://gateway.test' + path, {
    method: 'POST', headers: { authorization: 'Bearer user-token', 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });

  const unauthenticatedPrepare = ownerPost('/api/local-runtime/tasks/prepare', enqueueBody);
  unauthenticatedPrepare.headers.delete('authorization');
  assert.equal((await handleLocalRuntimeRoute(
    unauthenticatedPrepare, env, new URL(unauthenticatedPrepare.url), authUser
  )).status, 401);

  const denied = ownerPost('/api/local-runtime/tasks/enqueue', enqueueBody);
  assert.equal((await handleLocalRuntimeRoute(denied, env, new URL(denied.url), authUser)).status, 403);

  const prepare = ownerPost('/api/local-runtime/tasks/prepare', enqueueBody);
  const prepareResponse = await handleLocalRuntimeRoute(prepare, env, new URL(prepare.url), authUser);
  assert.equal(prepareResponse.status, 201);
  const prepared = await prepareResponse.json();
  assert.ok(prepared.approval_ref);
  assert.equal((await call(runtime, '/tasks/approve', {
    owner: 'another-user', runtime_id: runtimeId, approval_ref: prepared.approval_ref
  })).status, 403);

  const approve = ownerPost('/api/local-runtime/tasks/approve', {
    runtime_id: runtimeId, approval_ref: prepared.approval_ref
  });
  const approveResponse = await handleLocalRuntimeRoute(approve, env, new URL(approve.url), authUser);
  assert.equal(approveResponse.status, 200);

  const accepted = ownerPost('/api/local-runtime/tasks/enqueue', {
    ...enqueueBody, approval_ref: prepared.approval_ref
  });
  const acceptedResponse = await handleLocalRuntimeRoute(accepted, env, new URL(accepted.url), authUser);
  assert.equal(acceptedResponse.status, 202);
  const queued = await acceptedResponse.json();
  assert.equal(queued.task.status, 'pending');
  assert.ok(queued.task.task_id);
  assert.equal(Object.hasOwn(queued, 'consent_id'), false);

  const replay = ownerPost('/api/local-runtime/tasks/enqueue', {
    ...enqueueBody, approval_ref: prepared.approval_ref
  });
  assert.equal((await handleLocalRuntimeRoute(replay, env, new URL(replay.url), authUser)).status, 403);

  const unauthenticated = new Request('https://gateway.test/api/local-runtime/status?runtime_id=' + runtimeId);
  assert.equal((await handleLocalRuntimeRoute(unauthenticated, env, new URL(unauthenticated.url), authUser)).status, 401);
});


test('LRTB-009: approval expires, binds the exact request fingerprint, and cannot authorize a second task', async t => {
  const { runtime, storage } = await makeRuntime(t);
  const envelope = taskEnvelope();
  const prepared = await call(runtime, '/tasks/prepare', envelope);
  assert.equal(prepared.status, 201);
  const approval_ref = prepared.body.approval_ref;
  assert.ok(approval_ref);

  const approved = await call(runtime, '/tasks/approve', {
    owner, runtime_id: runtimeId, approval_ref
  });
  assert.equal(approved.status, 200);

  const tamperedRequest = JSON.parse(JSON.stringify(envelope.request));
  tamperedRequest.input[0].content = 'tampered after approval';
  assert.equal((await call(runtime, '/tasks/enqueue', {
    ...envelope, request: tamperedRequest, approval_ref
  })).status, 403);

  const accepted = await call(runtime, '/tasks/enqueue', { ...envelope, approval_ref });
  assert.equal(accepted.status, 202);
  const idempotent = await call(runtime, '/tasks/enqueue', { ...envelope, approval_ref });
  assert.equal(idempotent.status, 200);
  assert.equal(idempotent.body.idempotent, true);

  const secondTask = taskEnvelope();
  assert.equal((await call(runtime, '/tasks/enqueue', {
    ...secondTask, approval_ref
  })).status, 403);

  const expiringEnvelope = taskEnvelope();
  const expiring = await call(runtime, '/tasks/prepare', expiringEnvelope);
  assert.equal(expiring.status, 201);
  const approvalHash = crypto.createHash('sha256').update(expiring.body.approval_ref).digest('hex');
  const approvalRecord = await storage.get('approval:' + approvalHash);
  assert.ok(approvalRecord);
  await storage.put('approval:' + approvalHash, {
    ...approvalRecord, expires_at: Date.now() - 1
  });
  assert.equal((await call(runtime, '/tasks/approve', {
    owner, runtime_id: runtimeId, approval_ref: expiring.body.approval_ref
  })).status, 409);
});
