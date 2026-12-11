'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ProviderLocalVault } = require('../provider-local-runtime/vault.cjs');

const passphrase = 'local-runtime-test-passphrase';
const identityCredential = (overrides = {}) => ({
  id: 'openai-user-account-01',
  provider: 'openai',
  auth_mode: 'openai_chatgpt_siwc',
  subject: 'user-subject-01',
  email: 'user@example.test',
  client_id: 'oaiapp_testclient12345',
  id_token: 'eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3QifQ.eyJzdWIiOiJ1c2VyLXN1YmplY3QtMDEifQ.' + 'A'.repeat(120),
  ext_agent_host_id: 'urn:uuid:12345678-1234-4234-8234-123456789abc',
  issuer: 'https://auth.openai.com',
  token_type: 'Bearer',
  scopes: ['openid', 'profile', 'email'],
  access_token: 'siwc-access-token-secret-value',
  refresh_token: null,
  expires_at: '2030-01-01T00:00:00.000Z',
  ...overrides
});

async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'provider-local-vault-'));
  t.after(async () => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

async function putIdentity(vault, overrides = {}) {
  const hostId = await vault.getOrCreateHostId();
  return vault.put(identityCredential({ ext_agent_host_id: hostId, ...overrides }));
}

test('PLR-VAULT-001: credential bytes are encrypted at rest and files are owner-only', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const result = await putIdentity(vault);
  assert.equal(result.id, 'openai-user-account-01');
  assert.equal(Object.hasOwn(result, 'access_token'), false);
  assert.equal(Object.hasOwn(result, 'refresh_token'), false);

  const filePath = path.join(directory, 'provider-credentials.v1.json');
  const raw = await fs.readFile(filePath, 'utf8');
  assert.equal(raw.includes('siwc-access-token-secret-value'), false);
  assert.equal(raw.includes('user-subject-01'), false);
  if (process.platform !== 'win32') {
    const dirMode = (await fs.stat(directory)).mode & 0o777;
    const fileMode = (await fs.stat(filePath)).mode & 0o777;
    assert.equal(dirMode & 0o077, 0);
    assert.equal(fileMode & 0o077, 0);
  }
  vault.close();
});

test('PLR-VAULT-002: correct passphrase reopens vault; wrong passphrase fails closed', async t => {
  const directory = await fixture(t);
  const first = await new ProviderLocalVault(directory).unlock(passphrase);
  await putIdentity(first);
  first.close();

  const reopened = await new ProviderLocalVault(directory).unlock(passphrase);
  assert.equal(reopened.get('openai-user-account-01').access_token, 'siwc-access-token-secret-value');
  reopened.close();

  await assert.rejects(
    new ProviderLocalVault(directory).unlock('wrong-local-runtime-passphrase'),
    error => error.code === 'LOCAL_VAULT_UNLOCK_FAILED'
  );
});

test('PLR-VAULT-003: listing is metadata-only and account ids are isolated', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await putIdentity(vault);
  await vault.put({
    id: 'google-vertex-account-02',
    provider: 'google',
    auth_mode: 'google_vertex_ai_adc',
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    access_token: 'google-adc-access-token-secret',
    refresh_token: 'google-adc-refresh-token-secret',
    expires_at: '2030-01-01T00:00:00.000Z'
  });

  const listed = vault.list();
  assert.equal(listed.length, 2);
  assert.equal(JSON.stringify(listed).includes('secret'), false);
  assert.equal(vault.get('missing-account'), null);
  assert.equal(vault.get('google-vertex-account-02').provider, 'google');
  assert.equal(vault.get('openai-user-account-01').provider, 'openai');
  vault.close();
});

test('PLR-VAULT-004: rejects unsupported auth, API-key substitution and malformed scopes', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await assert.rejects(vault.put(identityCredential({ auth_mode: 'claude_ai_subscription_cookie' })),
    error => error.code === 'LOCAL_AUTH_MODE_UNSUPPORTED');
  await assert.rejects(vault.put({ ...identityCredential(), api_key: 'sk-do-not-accept' }),
    error => error.code === 'LOCAL_CREDENTIAL_FIELD_UNSUPPORTED');
  await assert.rejects(vault.put(identityCredential({ scopes: ['openid', 'unknown.scope'] })),
    error => error.code === 'SIWC_SCOPE_UNSUPPORTED');
  await assert.rejects(vault.put(identityCredential({
    scopes: ['openid', 'chatgpt.tokens.use.direct', 'resource.invoke']
  })), error => error.code === 'SIWC_PLAN_SCOPES_INCOMPLETE');
  await assert.rejects(vault.put(identityCredential({
    scopes: ['openid', 'chatgpt.tokens.use.direct', 'resource.invoke', 'offline_access']
  })), error => error.code === 'SIWC_REFRESH_TOKEN_REQUIRED');
  assert.equal(vault.list().length, 0);
  vault.close();
});

test('PLR-VAULT-005: authenticated encryption detects ciphertext tampering', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await putIdentity(vault);
  vault.close();

  const filePath = path.join(directory, 'provider-credentials.v1.json');
  const envelope = JSON.parse(await fs.readFile(filePath, 'utf8'));
  envelope.ciphertext = (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1);
  await fs.writeFile(filePath, JSON.stringify(envelope), { mode: 0o600 });
  await assert.rejects(new ProviderLocalVault(directory).unlock(passphrase));
});

test('PLR-VAULT-006: refuses symlink vault files and symlink vault directories', async t => {
  const parent = await fixture(t);
  const outside = path.join(parent, 'outside');
  await fs.mkdir(outside, { mode: 0o700 });
  const victim = path.join(outside, 'victim.json');
  await fs.writeFile(victim, '{}', { mode: 0o600 });
  const linkedDirectory = path.join(parent, 'linked-directory');
  await fs.symlink(outside, linkedDirectory, 'dir');
  await assert.rejects(new ProviderLocalVault(linkedDirectory).unlock(passphrase),
    error => error.code === 'LOCAL_VAULT_DIRECTORY_UNSAFE');

  const directory = path.join(parent, 'normal');
  await fs.mkdir(directory, { mode: 0o700 });
  await fs.symlink(victim, path.join(directory, 'provider-credentials.v1.json'));
  await assert.rejects(new ProviderLocalVault(directory).unlock(passphrase),
    error => error.code === 'LOCAL_VAULT_FILE_UNSAFE');
});

test('PLR-VAULT-007: expiry, delete and locked-state behavior are enforced', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await putIdentity(vault, { expires_at: '2000-01-01T00:00:00.000Z' });
  assert.throws(() => vault.get('openai-user-account-01'),
    error => error.code === 'LOCAL_CREDENTIAL_EXPIRED');
  assert.equal(await vault.delete('openai-user-account-01'), true);
  assert.equal(await vault.delete('openai-user-account-01'), false);
  assert.equal(vault.list().length, 0);
  vault.close();
  assert.throws(() => vault.list(), error => error.code === 'LOCAL_VAULT_LOCKED');
});


test('PLR-VAULT-008: failed atomic writes roll back in-memory create and delete mutations', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  const originalRename = fs.rename;
  try {
    fs.rename = async () => { throw new Error('injected atomic rename failure'); };
    await assert.rejects(vault.put(identityCredential({ ext_agent_host_id: hostId })), /injected atomic rename failure/);
    assert.equal(vault.list().length, 0, 'failed create must not leave an in-memory credential');
  } finally {
    fs.rename = originalRename;
  }

  await vault.put(identityCredential({ ext_agent_host_id: hostId }));
  try {
    fs.rename = async () => { throw new Error('injected atomic rename failure'); };
    await assert.rejects(vault.delete('openai-user-account-01'), /injected atomic rename failure/);
    assert.equal(vault.list().length, 1, 'failed delete must restore the prior in-memory credential');
    assert.equal(vault.get('openai-user-account-01').access_token, 'siwc-access-token-secret-value');
  } finally {
    fs.rename = originalRename;
  }
  vault.close();
});


test('PLR-VAULT-009: SIWC issued client, host and subject identity cannot be replaced during token updates', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  await vault.put(identityCredential({ ext_agent_host_id: hostId }));
  await assert.rejects(vault.put(identityCredential({
    ext_agent_host_id: hostId,
    subject: 'different-user-subject'
  })), error => error.code === 'LOCAL_CREDENTIAL_IDENTITY_IMMUTABLE');
  await assert.rejects(vault.put(identityCredential({
    ext_agent_host_id: hostId,
    client_id: 'oaiapp_differentclient123'
  })), error => error.code === 'LOCAL_CREDENTIAL_IDENTITY_IMMUTABLE');
  const reopened = await new ProviderLocalVault(directory).unlock(passphrase);
  assert.equal(await reopened.getOrCreateHostId(), hostId);
  assert.equal(reopened.get('openai-user-account-01').id_token.startsWith('eyJ'), true);
  assert.equal(Object.hasOwn(reopened.list()[0], 'id_token'), false);
  vault.close();
  reopened.close();
});


test('PLR-VAULT-010: verified reauthorization may replace granted scopes without changing account identity', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  await vault.put(identityCredential({ ext_agent_host_id: hostId }));
  const upgraded = identityCredential({
    ext_agent_host_id: hostId,
    scopes: ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'],
    refresh_token: 'siwc-refresh-token-value-long-enough'
  });
  await vault.put(upgraded);
  const saved = vault.get('openai-user-account-01');
  assert.ok(saved.scopes.includes('chatgpt.tokens.use.direct'));
  assert.equal(saved.client_id, 'oaiapp_testclient12345');
  assert.equal(saved.subject, 'user-subject-01');
  assert.equal(saved.ext_agent_host_id, hostId);
  vault.close();
});


test('PLR-VAULT-011: sign-out clears local tokens but preserves account registration and host mapping', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  await vault.put(identityCredential({ ext_agent_host_id: hostId }));
  const cleared = await vault.clearTokens('openai-user-account-01');
  assert.equal(cleared.status, 'reauth_required');
  assert.equal(cleared.client_id, 'oaiapp_testclient12345');
  assert.equal(cleared.subject, 'user-subject-01');
  assert.equal(cleared.ext_agent_host_id, hostId);
  assert.throws(() => vault.get('openai-user-account-01'),
    error => error.code === 'LOCAL_CREDENTIAL_REAUTH_REQUIRED');
  const disconnected = vault.get('openai-user-account-01', { allowDisconnected: true, allowExpired: true });
  assert.equal(disconnected.access_token, null);
  assert.equal(disconnected.refresh_token, null);
  assert.equal(disconnected.id_token, null);

  await vault.put(identityCredential({
    ext_agent_host_id: hostId,
    scopes: ['openid', 'profile', 'email'],
    refresh_token: null
  }));
  assert.equal(vault.get('openai-user-account-01').status, 'connected');
  assert.equal(vault.get('openai-user-account-01').access_token, 'siwc-access-token-secret-value');
  vault.close();
});

test('PLR-VAULT-012: same-account lock serializes independent vault instances', async t => {
  const directory = await fixture(t);
  const first = await new ProviderLocalVault(directory).unlock(passphrase);
  await first.getOrCreateHostId();
  await putIdentity(first);
  const second = await new ProviderLocalVault(directory).unlock(passphrase);
  await second.getOrCreateHostId();
  let active = 0;
  let maximum = 0;
  const order = [];
  await Promise.all([
    first.withAccountLock('openai-user-account-01', async () => {
      active++; maximum = Math.max(maximum, active); order.push('first-enter');
      await new Promise(resolve => setTimeout(resolve, 60));
      order.push('first-exit'); active--;
    }),
    second.withAccountLock('openai-user-account-01', async () => {
      active++; maximum = Math.max(maximum, active); order.push('second-enter');
      await new Promise(resolve => setTimeout(resolve, 10));
      order.push('second-exit'); active--;
    })
  ]);
  assert.equal(maximum, 1);
  assert.ok(order.indexOf('first-exit') < order.indexOf('second-enter') ||
    order.indexOf('second-exit') < order.indexOf('first-enter'));
  const lockPath = path.join(directory, '.provider-vault-write.lock');
  await assert.rejects(fs.stat(lockPath), error => error.code === 'ENOENT');
  first.close();
  second.close();
});

test('PLR-VAULT-013: concurrent writes for different accounts cannot overwrite each other', async t => {
  const directory = await fixture(t);
  const first = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await first.getOrCreateHostId();
  const second = await new ProviderLocalVault(directory).unlock(passphrase);
  await second.getOrCreateHostId();
  await Promise.all([
    first.put(identityCredential({ ext_agent_host_id: hostId })),
    second.put(identityCredential({
      id: 'openai-user-account-02',
      subject: 'second-user-subject',
      client_id: 'oaiapp_secondclient12345',
      ext_agent_host_id: hostId,
      id_token: 'eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3QifQ.eyJzdWIiOiJzZWNvbmQifQ.' + 'B'.repeat(120)
    }))
  ]);
  const reopened = await new ProviderLocalVault(directory).unlock(passphrase);
  assert.deepEqual(reopened.list().map(item => item.id).sort(), [
    'openai-user-account-01', 'openai-user-account-02'
  ]);
  first.close();
  second.close();
  reopened.close();
});

test('PLR-VAULT-014: dead same-host lock owner is recovered without deleting an active foreign-host lock', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  const lockPath = path.join(directory, '.provider-vault-write.lock');
  await fs.writeFile(lockPath, JSON.stringify({
    pid: 2147483647, host_id: hostId, host_name: os.hostname(),
    token: 'stale-lock-token', created_at: new Date(0).toISOString()
  }), { mode: 0o600 });
  let ran = false;
  await vault.withVaultLock(async () => { ran = true; });
  assert.equal(ran, true);
  await assert.rejects(fs.stat(lockPath), error => error.code === 'ENOENT');

  await fs.writeFile(lockPath, JSON.stringify({
    pid: process.pid, host_id: hostId, host_name: 'different-host',
    token: 'foreign-lock-token', created_at: new Date().toISOString()
  }), { mode: 0o600 });
  await assert.rejects(
    vault.withVaultLock(async () => {}, { timeoutMs: 100, pollMs: 10 }),
    error => error.code === 'LOCAL_VAULT_WRITE_LOCK_TIMEOUT'
  );
  await fs.unlink(lockPath);
  vault.close();
});

test('PLR-VAULT-015: concurrent mutations on one vault instance remain serialized across async tasks', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  await Promise.all([
    vault.put(identityCredential({ ext_agent_host_id: hostId })),
    vault.put(identityCredential({
      id: 'openai-user-account-03',
      subject: 'third-user-subject',
      client_id: 'oaiapp_thirdclient12345',
      ext_agent_host_id: hostId,
      id_token: 'eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3QifQ.eyJzdWIiOiJ0aGlyZCJ9.' + 'C'.repeat(120)
    }))
  ]);
  assert.deepEqual(vault.list().map(item => item.id).sort(), [
    'openai-user-account-01', 'openai-user-account-03'
  ]);
  vault.close();
});

test('PLR-VAULT-016: vault persistence requires the write lock and missing initialized state fails closed', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await vault.getOrCreateHostId();
  await assert.rejects(vault.persist(), error => error.code === 'LOCAL_VAULT_WRITE_LOCK_REQUIRED');
  await fs.unlink(vault.filePath);
  await assert.rejects(vault.withVaultLock(async () => {}),
    error => error.code === 'LOCAL_VAULT_FILE_MISSING');
  vault.close();
});


test('PLR-VAULT-017: Ed25519 runtime identity and gateway registration persist only inside the encrypted vault', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await vault.getOrCreateHostId();

  const originalPersist = vault.persist.bind(vault);
  vault.persist = async () => { throw Object.assign(new Error('injected persistence failure'), { code: 'INJECTED_PERSIST_FAILURE' }); };
  await assert.rejects(vault.getOrCreateRuntimeIdentity(), error => error.code === 'INJECTED_PERSIST_FAILURE');
  assert.equal(vault.getRuntimeIdentity(), null);
  vault.persist = originalPersist;

  const identity = await vault.getOrCreateRuntimeIdentity();
  assert.equal(identity.public_key_jwk.kty, 'OKP');
  assert.equal(identity.public_key_jwk.crv, 'Ed25519');
  assert.equal(typeof identity.private_key_jwk.d, 'string');
  assert.equal(identity.public_key_jwk.d, undefined);
  await assert.rejects(
    vault.saveRuntimeRegistration({ runtimeId: 'runtime-id-00000001', gatewayUrl: 'http://gateway.example.test/' }),
    error => error.code === 'LOCAL_RUNTIME_GATEWAY_URL_INVALID'
  );
  assert.equal(vault.getRuntimeIdentity().runtime_id, null);

  await vault.saveRuntimeRegistration({
    runtimeId: 'runtime-id-00000001',
    gatewayUrl: 'https://gateway.example.test/',
    deviceLabel: 'Test iPad'
  });
  const persisted = await fs.readFile(vault.filePath, 'utf8');
  assert.doesNotMatch(persisted, new RegExp(identity.private_key_jwk.d));
  vault.close();

  const reopened = await new ProviderLocalVault(directory).unlock(passphrase);
  const restored = reopened.getRuntimeIdentity();
  assert.equal(restored.runtime_id, 'runtime-id-00000001');
  assert.equal(restored.gateway_url, 'https://gateway.example.test');
  assert.equal(restored.device_label, 'Test iPad');
  assert.deepEqual(restored.public_key_jwk, identity.public_key_jwk);
  assert.equal(restored.private_key_jwk.d, identity.private_key_jwk.d);
  reopened.close();
});


test('PLR-VAULT-018: pending runtime acknowledgements are encrypted, validated, and replayable after restart', async t => {
  const directory = await fixture(t);
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await vault.getOrCreateHostId();
  await vault.getOrCreateRuntimeIdentity();
  await vault.saveRuntimeRegistration({
    runtimeId: 'runtime-id-00000001',
    gatewayUrl: 'https://gateway.example.test/'
  });
  const ack = {
    runtime_id: 'runtime-id-00000001',
    task_id: '123e4567-e89b-42d3-a456-426614174000',
    account_id: 'openai-local-account-01',
    lease_token: 'lease-token-value-0123456789',
    outcome: 'completed',
    result: { text: 'completed response', usage: { total_tokens: 4 } }
  };
  await assert.rejects(vault.savePendingRuntimeAck({ ...ack, task_id: 'not-a-uuid' }),
    error => error.code === 'LOCAL_RUNTIME_PENDING_ACK_INVALID');
  assert.equal(vault.getPendingRuntimeAck(), null);

  await vault.savePendingRuntimeAck(ack);
  assert.deepEqual(vault.getPendingRuntimeAck(), ack);
  const raw = await fs.readFile(vault.filePath, 'utf8');
  assert.doesNotMatch(raw, /completed response|lease-token-value/);
  vault.close();

  const reopened = await new ProviderLocalVault(directory).unlock(passphrase);
  assert.deepEqual(reopened.getPendingRuntimeAck(), ack);
  await assert.rejects(reopened.clearRuntimeRegistration(), error => error.code === 'LOCAL_RUNTIME_PENDING_ACK_EXISTS');
  await reopened.clearPendingRuntimeAck(ack.task_id);
  assert.equal(reopened.getPendingRuntimeAck(), null);
  reopened.close();
});
