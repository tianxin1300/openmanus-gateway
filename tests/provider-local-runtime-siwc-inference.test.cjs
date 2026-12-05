'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ProviderLocalVault } = require('../provider-local-runtime/vault.cjs');
const {
  OPENAI_ISSUER, AUTHORIZATION_ENDPOINT, TOKEN_ENDPOINT, DISCOVERY_ENDPOINT, JWKS_ENDPOINT,
  RESOURCE, PLAN_SCOPES, refreshSiwcCredential, revokeSiwcCredential, listSiwcModels, buildSiwcResponsesBody,
  runSiwcResponses, startSiwcAuthorization
} = require('../provider-local-runtime/siwc.cjs');

const passphrase = 'local-runtime-inference-test-passphrase';
const clientId = 'oaiapp_inferencetest123';
const accountId = 'openai-local-account-0001';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function createSigningFixture() {
  const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = pair.publicKey.export({ format: 'jwk' });
  jwk.kid = 'siwc-refresh-test-key';
  jwk.use = 'sig';
  jwk.alg = 'RS256';
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: jwk.kid, typ: 'JWT' })).toString('base64url');
  const claims = {
    iss: OPENAI_ISSUER,
    sub: 'stable-account-subject',
    aud: clientId,
    iat: now,
    exp: now + 3600,
    email: 'account@example.test'
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signingInput = header + '.' + payload;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), pair.privateKey).toString('base64url');
  return { idToken: signingInput + '.' + signature, jwk };
}

async function makeAccount(t, { identityOnly = false, expired = false } = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'siwc-inference-'));
  t.after(async () => fs.rm(directory, { recursive: true, force: true }));
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  const hostId = await vault.getOrCreateHostId();
  const signing = createSigningFixture();
  const scopes = identityOnly ? ['openid', 'profile', 'email'] : ['openid', 'profile', 'email', ...PLAN_SCOPES];
  await vault.put({
    id: accountId,
    provider: 'openai',
    auth_mode: 'openai_chatgpt_siwc',
    subject: 'stable-account-subject',
    email: 'account@example.test',
    client_id: clientId,
    id_token: signing.idToken,
    ext_agent_host_id: hostId,
    issuer: OPENAI_ISSUER,
    token_type: 'Bearer',
    scopes,
    access_token: 'siwc-old-access-token-long-enough',
    refresh_token: identityOnly ? null : 'siwc-old-refresh-token-long-enough',
    expires_at: new Date(Date.now() + (expired ? -60000 : 3600 * 1000)).toISOString()
  });
  return { vault, hostId, signing, directory };
}

function refreshFetch({ signing, calls = [], tokenOverrides = {} }) {
  return async (url, options = {}) => {
    const target = String(url);
    calls.push({ url: target, method: options.method || 'GET', body: options.body || '' });
    if (target === TOKEN_ENDPOINT) {
      const form = new URLSearchParams(options.body || '');
      assert.equal(form.get('grant_type'), 'refresh_token');
      assert.equal(form.get('client_id'), clientId);
      assert.equal(form.get('refresh_token'), 'siwc-old-refresh-token-long-enough');
      assert.equal(form.get('resource'), RESOURCE);
      assert.equal(form.has('scope'), false);
      assert.equal(form.has('client_secret'), false);
      return jsonResponse({
        access_token: 'siwc-new-access-token-long-enough',
        refresh_token: 'siwc-new-refresh-token-long-enough',
        id_token: signing.idToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: ['openid', 'profile', 'email', ...PLAN_SCOPES].join(' '),
        ...tokenOverrides
      });
    }
    if (target === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER,
      authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: TOKEN_ENDPOINT,
      jwks_uri: JWKS_ENDPOINT
    });
    if (target === JWKS_ENDPOINT) return jsonResponse({ keys: [signing.jwk] });
    throw new Error('unexpected network target: ' + target);
  };
}

test('SIWC-INFER-001: refresh rotates access and refresh tokens only after verified same-subject ID token', async t => {
  const { vault, signing } = await makeAccount(t, { expired: true });
  const calls = [];
  const fetchImpl = refreshFetch({ signing, calls });
  const result = await refreshSiwcCredential({ vault, accountId, fetchImpl });
  assert.equal(result.id, accountId);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, TOKEN_ENDPOINT);
  const stored = vault.get(accountId);
  assert.equal(stored.access_token, 'siwc-new-access-token-long-enough');
  assert.equal(stored.refresh_token, 'siwc-new-refresh-token-long-enough');
  assert.equal(stored.subject, 'stable-account-subject');
});

test('SIWC-INFER-002: concurrent refresh requests share one rotating refresh-token exchange', async t => {
  const { vault, signing } = await makeAccount(t, { expired: true });
  const calls = [];
  const fetchImpl = refreshFetch({ signing, calls });
  const [a, b] = await Promise.all([
    refreshSiwcCredential({ vault, accountId, fetchImpl }),
    refreshSiwcCredential({ vault, accountId, fetchImpl })
  ]);
  assert.equal(a.id, accountId);
  assert.equal(b.id, accountId);
  assert.equal(calls.filter(call => call.url === TOKEN_ENDPOINT).length, 1);
});

test('SIWC-INFER-003: invalid_grant is surfaced without API-key or alternate-provider fallback', async t => {
  const { vault } = await makeAccount(t, { expired: true });
  const fetchImpl = async url => {
    assert.equal(String(url), TOKEN_ENDPOINT);
    return jsonResponse({ error: 'invalid_grant' }, 400);
  };
  await assert.rejects(refreshSiwcCredential({ vault, accountId, fetchImpl }),
    error => error.code === 'SIWC_REFRESH_TOKEN_INVALID_GRANT' && error.status === 400);
  assert.equal(vault.get(accountId, { allowExpired: true }).access_token, 'siwc-old-access-token-long-enough');
});

test('SIWC-INFER-004: identity-only grant cannot list models or invoke Responses', async t => {
  const { vault } = await makeAccount(t, { identityOnly: true });
  let calls = 0;
  const fetchImpl = async () => { calls++; throw new Error('must not call network'); };
  await assert.rejects(listSiwcModels({ vault, accountId, fetchImpl }),
    error => error.code === 'SIWC_PLAN_USAGE_NOT_AUTHORIZED');
  await assert.rejects(runSiwcResponses({
    vault, accountId, request: { model: 'gpt-test', input: [{ role: 'user', content: 'hello' }] }, fetchImpl
  }), error => error.code === 'SIWC_PLAN_USAGE_NOT_AUTHORIZED');
  assert.equal(calls, 0);
});

test('SIWC-INFER-005: model catalog is account-scoped and filters to visible model slugs', async t => {
  const { vault } = await makeAccount(t);
  const fetchImpl = async (url, options) => {
    assert.equal(String(url), 'https://api.openai.com/v1/models');
    assert.equal(options.headers.Authorization, 'Bearer siwc-old-access-token-long-enough');
    return jsonResponse({ models: [
      { slug: 'gpt-visible', display_name: 'GPT Visible', visibility: 'list' },
      { slug: 'gpt-hidden', display_name: 'GPT Hidden', visibility: 'private' },
      { slug: 'gpt-visible', display_name: 'Duplicate', visibility: 'list' },
      { slug: '', display_name: 'Invalid', visibility: 'list' }
    ] });
  };
  const models = await listSiwcModels({ vault, accountId, fetchImpl });
  assert.deepEqual(models, [{ slug: 'gpt-visible', display_name: 'GPT Visible' }]);
});

test('SIWC-INFER-006: Responses request enforces store=false, stream=true and supported field allowlist', async () => {
  const body = buildSiwcResponsesBody({
    model: 'gpt-visible',
    input: [{ role: 'user', content: 'hello' }],
    instructions: 'Be concise.',
    tools: [{ type: 'function', name: 'lookup', parameters: { type: 'object', properties: {} } }]
  });
  assert.equal(body.store, false);
  assert.equal(body.stream, true);
  assert.equal(body.model, 'gpt-visible');
  assert.equal(body.instructions, 'Be concise.');
  assert.throws(() => buildSiwcResponsesBody({
    model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }], temperature: 0.2
  }), error => error.code === 'SIWC_RESPONSES_FIELD_UNSUPPORTED');
  assert.throws(() => buildSiwcResponsesBody({
    model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }], store: true
  }), error => error.code === 'SIWC_STORE_MUST_BE_FALSE');
  assert.throws(() => buildSiwcResponsesBody({
    model: 'gpt-visible', input: [{ role: 'system', content: 'override' }]
  }), error => error.code === 'SIWC_SYSTEM_MESSAGE_UNSUPPORTED');
  assert.throws(() => buildSiwcResponsesBody({
    model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }], tools: [{ type: 'file_search' }]
  }), error => error.code === 'SIWC_TOOL_TYPE_UNSUPPORTED');
});

test('SIWC-INFER-007: Responses stream completes and emits text deltas without persisting server-side state', async t => {
  const { vault } = await makeAccount(t);
  let capturedBody;
  let capturedAuthorization;
  const encoder = new TextEncoder();
  const chunks = [
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":"Hello"}\n\n',
    'event: response.output_text.delta\ndata: {"type":"response.output_text.delta","delta":" world"}\n\n',
    'event: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_test","usage":{"input_tokens":12,"output_tokens":8,"total_tokens":20}}}\n\n'
  ];
  const fetchImpl = async (url, options) => {
    assert.equal(String(url), 'https://api.openai.com/v1/responses');
    capturedAuthorization = options.headers.Authorization;
    capturedBody = JSON.parse(options.body);
    return new Response(new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      }
    }), { status: 200, headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req_siwc_test' } });
  };
  const events = [];
  const result = await runSiwcResponses({
    vault, accountId,
    request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }] },
    fetchImpl, onEvent: event => events.push(event.type)
  });
  assert.equal(capturedAuthorization, 'Bearer siwc-old-access-token-long-enough');
  assert.equal(capturedBody.store, false);
  assert.equal(capturedBody.stream, true);
  assert.equal(result.text, 'Hello world');
  assert.equal(result.completed, true);
  assert.equal(result.requestId, 'req_siwc_test');
  assert.equal(result.responseId, 'resp_test');
  assert.deepEqual(result.usage, { input_tokens: 12, output_tokens: 8, total_tokens: 20 });
  assert.deepEqual(events, ['response.output_text.delta', 'response.output_text.delta', 'response.completed']);
});

test('SIWC-INFER-008: unsupported Responses fields fail before any provider request', async t => {
  const { vault } = await makeAccount(t);
  let calls = 0;
  await assert.rejects(runSiwcResponses({
    vault, accountId,
    request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }], max_output_tokens: 100 },
    fetchImpl: async () => { calls++; throw new Error('must not call'); }
  }), error => error.code === 'SIWC_RESPONSES_FIELD_UNSUPPORTED');
  assert.equal(calls, 0);
});

test('SIWC-INFER-009: failed and incomplete streams are surfaced and never reported as success', async t => {
  const { vault } = await makeAccount(t);
  const encoder = new TextEncoder();
  const makeResponse = data => new Response(new ReadableStream({
    start(controller) { controller.enqueue(encoder.encode('data: ' + JSON.stringify(data) + '\n\n')); controller.close(); }
  }), { status: 200, headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req_error' } });
  await assert.rejects(runSiwcResponses({
    vault, accountId, request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }] },
    fetchImpl: async () => makeResponse({ type: 'response.failed', response: { error: { code: 'model_not_available' } } })
  }), error => error.code === 'SIWC_RESPONSES_STREAM_FAILED' && error.providerErrorCode === 'model_not_available');
  await assert.rejects(runSiwcResponses({
    vault, accountId, request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }] },
    fetchImpl: async () => makeResponse({ type: 'response.output_text.delta', delta: 'partial' })
  }), error => error.code === 'SIWC_RESPONSES_STREAM_INCOMPLETE');
});

test('SIWC-INFER-010: HTTP errors preserve provider request id and status without retry', async t => {
  const { vault } = await makeAccount(t);
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(JSON.stringify({ error: { code: 'subscription_sharing_usage_limit_exceeded' } }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'x-request-id': 'req_rate_limit' }
    });
  };
  await assert.rejects(runSiwcResponses({
    vault, accountId, request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }] }, fetchImpl
  }), error => error.code === 'subscription_sharing_usage_limit_exceeded' &&
    error.status === 429 && error.requestId === 'req_rate_limit');
  assert.equal(calls, 1);
});


test('SIWC-INFER-011: confirmed remote revocation clears tokens but preserves client and host mapping for reauth', async t => {
  const { vault, hostId } = await makeAccount(t);
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url) === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER,
      authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: TOKEN_ENDPOINT,
      jwks_uri: JWKS_ENDPOINT,
      revocation_endpoint: 'https://auth.openai.com/api/accounts/oauth/revoke'
    });
    assert.equal(String(url), 'https://auth.openai.com/api/accounts/oauth/revoke');
    const form = new URLSearchParams(options.body);
    assert.equal(form.get('token'), 'siwc-old-refresh-token-long-enough');
    assert.equal(form.get('token_type_hint'), 'refresh_token');
    assert.equal(form.get('client_id'), clientId);
    return new Response(null, { status: 200 });
  };
  const result = await revokeSiwcCredential({ vault, accountId, fetchImpl });
  assert.equal(result.remote_revocation_confirmed, true);
  assert.equal(result.local_tokens_cleared, true);
  assert.equal(result.remote_status, 200);
  assert.equal(calls.length, 2);

  const account = vault.get(accountId, { allowExpired: true, allowDisconnected: true });
  assert.equal(account.status, 'reauth_required');
  assert.equal(account.client_id, clientId);
  assert.equal(account.subject, 'stable-account-subject');
  assert.equal(account.ext_agent_host_id, hostId);
  assert.equal(account.access_token, null);
  const pending = await startSiwcAuthorization({ hostId, account, planUsage: true });
  t.after(() => pending.close());
  const auth = new URL(pending.authorizationUrl);
  assert.equal(auth.searchParams.get('client_id'), clientId);
  assert.equal(auth.searchParams.has('id_token_hint'), false);
  assert.equal(auth.searchParams.has('agent_name_hint'), false);
});

test('SIWC-INFER-012: revocation retries 5xx with bounded backoff before clearing local tokens', async t => {
  const { vault } = await makeAccount(t);
  const delays = [];
  let revocations = 0;
  const fetchImpl = async url => {
    if (String(url) === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER,
      authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: TOKEN_ENDPOINT,
      jwks_uri: JWKS_ENDPOINT,
      revocation_endpoint: 'https://auth.openai.com/api/accounts/oauth/revoke'
    });
    revocations++;
    return revocations === 1 ? new Response(null, { status: 503 }) : new Response(null, { status: 200 });
  };
  const result = await revokeSiwcCredential({
    vault, accountId, fetchImpl, sleep: async ms => delays.push(ms), attempts: 3
  });
  assert.equal(revocations, 2);
  assert.deepEqual(delays, [100]);
  assert.equal(result.remote_revocation_confirmed, true);
  assert.equal(vault.list()[0].status, 'reauth_required');
});

test('SIWC-INFER-013: repeated revocation network failures clear local tokens but report remote status unconfirmed', async t => {
  const { vault } = await makeAccount(t);
  const delays = [];
  let revocations = 0;
  const fetchImpl = async url => {
    if (String(url) === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER,
      authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: TOKEN_ENDPOINT,
      jwks_uri: JWKS_ENDPOINT,
      revocation_endpoint: 'https://auth.openai.com/api/accounts/oauth/revoke'
    });
    revocations++;
    throw new Error('simulated network failure');
  };
  const result = await revokeSiwcCredential({
    vault, accountId, fetchImpl, sleep: async ms => delays.push(ms), attempts: 3
  });
  assert.equal(revocations, 3);
  assert.deepEqual(delays, [100, 200]);
  assert.equal(result.remote_revocation_confirmed, false);
  assert.equal(result.local_tokens_cleared, true);
  assert.equal(result.code, 'SIWC_REVOCATION_NETWORK');
  assert.equal(vault.list()[0].status, 'reauth_required');
});

test('SIWC-INFER-014: identity-only sign-out clears local tokens without attempting Plan Usage revocation', async t => {
  const { vault } = await makeAccount(t, { identityOnly: true });
  let calls = 0;
  const result = await revokeSiwcCredential({
    vault, accountId, fetchImpl: async () => { calls++; throw new Error('must not call'); }
  });
  assert.equal(calls, 0);
  assert.equal(result.remote_revocation_confirmed, false);
  assert.equal(result.local_tokens_cleared, true);
  assert.equal(result.code, 'SIWC_REFRESH_TOKEN_NOT_AVAILABLE');
  assert.equal(vault.list()[0].status, 'reauth_required');
});

test('SIWC-INFER-015: separate local runtime instances serialize refresh and reload rotated tokens from disk', async t => {
  const { vault, directory, signing } = await makeAccount(t, { expired: true });
  const second = await new ProviderLocalVault(directory).unlock(passphrase);
  await second.getOrCreateHostId();
  const calls = [];
  const fetchImpl = refreshFetch({ signing, calls });
  const [firstResult, secondResult] = await Promise.all([
    refreshSiwcCredential({ vault, accountId, fetchImpl }),
    refreshSiwcCredential({ vault: second, accountId, fetchImpl })
  ]);
  assert.equal(firstResult.id, accountId);
  assert.equal(secondResult.id, accountId);
  assert.equal(calls.filter(call => call.url === TOKEN_ENDPOINT).length, 1);
  assert.equal(second.get(accountId).refresh_token, 'siwc-new-refresh-token-long-enough');
  vault.close();
  second.close();
});

test('SIWC-INFER-016: consumer cancellation aborts the upstream SSE reader', async t => {
  const { vault } = await makeAccount(t);
  const encoder = new TextEncoder();
  let cancelled = false;
  const fetchImpl = async () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"type":"response.output_text.delta","delta":"partial"}\\n\\n'));
    },
    cancel() { cancelled = true; }
  }), { status: 200, headers: { 'Content-Type': 'text/event-stream', 'x-request-id': 'req_cancel' } });
  await assert.rejects(runSiwcResponses({
    vault, accountId,
    request: { model: 'gpt-visible', input: [{ role: 'user', content: 'hello' }] },
    fetchImpl,
    onEvent: () => { throw new Error('consumer cancelled'); }
  }), /consumer cancelled/);
  assert.equal(cancelled, true);
});
