'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

async function load() {
  return import('../runtime/local-runtime-core.mjs');
}

const base = () => ({
  principal: { userId: 'user-a' },
  runtime: { runtimeId: 'runtime-a', ownerUserId: 'user-a', control: 'user_controlled' },
  grant: { status: 'active', userId: 'user-a', runtimeId: 'runtime-a', provider: 'openai', authMode: 'openai_chatgpt_siwc' },
  request: { executionTarget: 'local', initiator: 'user', provider: 'openai', authMode: 'openai_chatgpt_siwc', model: 'gpt-test', payload: { input: 'hello' } },
  localCredentialStore: { async getCredential() { return { accessToken: 'local-only-secret' }; } },
  providerTransport: { async invoke(args) { return { text: 'ok', receivedToken: args.accessToken }; } },
});

test('LR-G0-001: valid owner-bound local call uses only the local credential store', async () => {
  const { executeUserControlledModelCall } = await load();
  const input = base();
  let lookup, invoked;
  input.localCredentialStore.getCredential = async value => {
    lookup = value;
    return { accessToken: 'local-only-secret' };
  };
  input.providerTransport.invoke = async value => {
    invoked = value;
    return { text: 'ok' };
  };
  const result = await executeUserControlledModelCall(input);
  assert.deepEqual(lookup, { userId: 'user-a', runtimeId: 'runtime-a', provider: 'openai', authMode: 'openai_chatgpt_siwc' });
  assert.equal(invoked.accessToken, 'local-only-secret');
  assert.equal(result.ok, true);
  assert.equal(JSON.stringify(result).includes('local-only-secret'), false);
});

test('LR-G0-002: cross-user runtime ownership is denied before credential lookup or transport', async () => {
  const { executeUserControlledModelCall } = await load();
  const input = base(); input.principal.userId = 'user-b';
  let calls = 0;
  input.localCredentialStore.getCredential = async () => { calls++; return { accessToken: 'secret' }; };
  input.providerTransport.invoke = async () => { calls++; };
  await assert.rejects(executeUserControlledModelCall(input), e => e.code === 'LOCAL_RUNTIME_OWNER_MISMATCH');
  assert.equal(calls, 0);
});

test('LR-G0-003: shared/cloud execution target is denied before credential lookup', async () => {
  const { executeUserControlledModelCall } = await load();
  const input = base(); input.request.executionTarget = 'cloud';
  let calls = 0;
  input.localCredentialStore.getCredential = async () => { calls++; return { accessToken: 'secret' }; };
  await assert.rejects(executeUserControlledModelCall(input), e => e.code === 'LOCAL_RUNTIME_EXECUTION_TARGET_DENIED');
  assert.equal(calls, 0);
});

test('LR-G0-004: revoked, mismatched, or foreign grants are denied before credential lookup', async () => {
  const { executeUserControlledModelCall } = await load();
  for (const patch of [
    { status: 'revoked' },
    { userId: 'user-b' },
    { runtimeId: 'runtime-b' },
    { provider: 'google' },
    { authMode: 'google_vertex_ai_adc' },
  ]) {
    const input = base(); Object.assign(input.grant, patch);
    let calls = 0;
    input.localCredentialStore.getCredential = async () => { calls++; return { accessToken: 'secret' }; };
    await assert.rejects(executeUserControlledModelCall(input), e => e.code === 'LOCAL_RUNTIME_GRANT_INVALID');
    assert.equal(calls, 0);
  }
});

test('LR-G0-005: background automation requires an explicit approval id', async () => {
  const { executeUserControlledModelCall } = await load();
  const input = base(); input.request.initiator = 'authorized_automation';
  await assert.rejects(executeUserControlledModelCall(input), e => e.code === 'LOCAL_RUNTIME_USER_CONSENT_REQUIRED');
  input.request.approvalId = 'approval-123';
  const result = await executeUserControlledModelCall(input);
  assert.equal(result.ok, true);
});

test('LR-G0-006: absent local credential fails closed and never invokes provider transport', async () => {
  const { executeUserControlledModelCall } = await load();
  const input = base(); let calls = 0;
  input.localCredentialStore.getCredential = async () => null;
  input.providerTransport.invoke = async () => { calls++; };
  await assert.rejects(executeUserControlledModelCall(input), e => e.code === 'LOCAL_CREDENTIAL_NOT_FOUND');
  assert.equal(calls, 0);
});
