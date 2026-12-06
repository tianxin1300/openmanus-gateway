'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { ProviderLocalVault } = require('../provider-local-runtime/vault.cjs');
const {
  OPENAI_ISSUER, AUTHORIZATION_ENDPOINT, TOKEN_ENDPOINT, DISCOVERY_ENDPOINT, JWKS_ENDPOINT,
  RESOURCE, PLAN_SCOPES, startSiwcAuthorization, completeSiwcAuthorization, verifySiwcIdToken
} = require('../provider-local-runtime/siwc.cjs');

const passphrase = 'local-runtime-siwc-test-passphrase';
const clientId = 'oaiapp_testclient12345';
const hostId = 'urn:uuid:12345678-1234-4234-8234-123456789abc';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function createSigningFixture(nonce, overrides = {}) {
  const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = pair.publicKey.export({ format: 'jwk' });
  jwk.kid = 'siwc-test-key';
  jwk.use = 'sig';
  jwk.alg = 'RS256';
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: jwk.kid, typ: 'JWT' })).toString('base64url');
  const claims = {
    iss: OPENAI_ISSUER,
    sub: 'verified-openai-subject',
    aud: clientId,
    iat: now,
    exp: now + 3600,
    nonce,
    email: 'person@example.test',
    email_verified: true,
    ...overrides
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signingInput = header + '.' + payload;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), pair.privateKey).toString('base64url');
  return { idToken: signingInput + '.' + signature, jwk, claims };
}

function fakeOpenAiFetch({ idToken, jwk, tokenOverrides = {}, calls = [], expectedRedirectUri = null, expectedChallenge = null }) {
  return async (url, options = {}) => {
    const target = String(url);
    calls.push({ url: target, method: options.method || 'GET', body: options.body || '' });
    if (target === DISCOVERY_ENDPOINT) {
      return jsonResponse({
        issuer: OPENAI_ISSUER,
        authorization_endpoint: AUTHORIZATION_ENDPOINT,
        token_endpoint: TOKEN_ENDPOINT,
        jwks_uri: JWKS_ENDPOINT
      });
    }
    if (target === JWKS_ENDPOINT) return jsonResponse({ keys: [jwk] });
    if (target === TOKEN_ENDPOINT) {
      const form = new URLSearchParams(options.body || '');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
      assert.equal(form.get('grant_type'), 'authorization_code');
      assert.equal(form.get('client_id'), clientId);
      assert.equal(form.get('code'), 'one-time-auth-code');
      assert.ok(form.get('code_verifier'));
      if (expectedRedirectUri) assert.equal(form.get('redirect_uri'), expectedRedirectUri);
      else assert.ok(form.get('redirect_uri').startsWith('http://127.0.0.1:'));
      if (expectedChallenge) assert.equal(crypto.createHash('sha256').update(form.get('code_verifier')).digest('base64url'), expectedChallenge);
      assert.equal(form.get('resource'), RESOURCE);
      assert.equal(form.has('client_secret'), false);
      return jsonResponse({
        access_token: 'siwc-access-token-value-long-enough',
        refresh_token: 'siwc-refresh-token-value-long-enough',
        id_token: idToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: ['openid', 'profile', 'email', ...PLAN_SCOPES].join(' '),
        ...tokenOverrides
      });
    }
    throw new Error('unexpected network target');
  };
}

async function makeVault(t) {
  const fs = require('node:fs/promises');
  const os = require('node:os');
  const path = require('node:path');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'siwc-local-runtime-'));
  t.after(async () => fs.rm(directory, { recursive: true, force: true }));
  const vault = await new ProviderLocalVault(directory).unlock(passphrase);
  await vault.getOrCreateHostId();
  return vault;
}

test('SIWC-LOCAL-001: new registration uses official dynamic client, loopback PKCE and optional plan scopes', async t => {
  const pending = await startSiwcAuthorization({ hostId, agentName: 'OpenManus Gateway', planUsage: true });
  t.after(() => pending.close().catch(() => {}));
  const url = new URL(pending.authorizationUrl);
  assert.equal(url.origin, OPENAI_ISSUER);
  assert.equal(url.pathname, '/api/accounts/authorize');
  assert.equal(url.searchParams.get('client_id'), 'dynamic_agent_client');
  assert.equal(url.searchParams.get('agent_name_hint'), 'OpenManus Gateway');
  assert.equal(url.searchParams.get('ext_agent_host_id'), hostId);
  assert.equal(url.searchParams.get('redirect_uri'), pending.redirectUri);
  assert.equal(url.searchParams.get('resource'), RESOURCE);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge').length, 43);
  assert.deepEqual(url.searchParams.get('scope').split(' ').sort(), ['openid', 'profile', 'email', ...PLAN_SCOPES].sort());
  assert.equal(new URL(pending.redirectUri).hostname, '127.0.0.1');
  assert.equal(new URL(pending.redirectUri).pathname, '/auth/callback');
});

test('SIWC-LOCAL-002: callback state is one-time, loopback-only, and issued client id is mandatory', async t => {
  const pending = await startSiwcAuthorization({ hostId, planUsage: false });
  t.after(() => pending.close().catch(() => {}));
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  const wrong = await fetch(pending.redirectUri + '?code=bad&state=wrong&client_id=' + clientId);
  assert.equal(wrong.status, 400);
  const valid = await fetch(pending.redirectUri + '?code=one-time-auth-code&state=' + state + '&client_id=' + clientId);
  assert.equal(valid.status, 200);
  const result = await waiting;
  assert.equal(result.code, 'one-time-auth-code');
  assert.equal(result.clientId, clientId);
  await assert.rejects(fetch(pending.redirectUri + '?code=replay&state=' + state + '&client_id=' + clientId));
});

test('SIWC-LOCAL-003: existing account reuses issued client id and id_token_hint without dynamic registration hint', async t => {
  const account = { client_id: clientId, id_token: 'old.id.token', ext_agent_host_id: hostId };
  const pending = await startSiwcAuthorization({ hostId, account, planUsage: false });
  t.after(() => pending.close().catch(() => {}));
  const url = new URL(pending.authorizationUrl);
  assert.equal(url.searchParams.get('client_id'), clientId);
  assert.equal(url.searchParams.get('id_token_hint'), 'old.id.token');
  assert.equal(url.searchParams.has('agent_name_hint'), false);
  assert.equal(url.searchParams.get('scope'), 'openid profile email');
  const state = url.searchParams.get('state');
  const waiting = pending.waitForCallback();
  const response = await fetch(pending.redirectUri + '?code=one-time-auth-code&state=' + state);
  assert.equal(response.status, 200);
  assert.equal((await waiting).clientId, clientId);
});

test('SIWC-LOCAL-004: returned client id cannot replace the selected account registration', async t => {
  const pending = await startSiwcAuthorization({
    hostId,
    account: { client_id: clientId, id_token: 'old.id.token', ext_agent_host_id: hostId }
  });
  t.after(() => pending.close().catch(() => {}));
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  const response = await fetch(pending.redirectUri + '?code=code&state=' + state + '&client_id=oaiapp_anotherclient123');
  assert.equal(response.status, 400);
  await assert.rejects(waiting, error => error.code === 'SIWC_CLIENT_ID_MISMATCH');
});

test('SIWC-LOCAL-005: authorization denial is terminal and does not exchange a code', async t => {
  const pending = await startSiwcAuthorization({ hostId });
  t.after(() => pending.close().catch(() => {}));
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  const response = await fetch(pending.redirectUri + '?error=access_denied&state=' + state);
  assert.equal(response.status, 400);
  await assert.rejects(waiting, error => error.code === 'SIWC_ACCESS_DENIED');
});

test('SIWC-LOCAL-006: code exchange verifies the ID token and stores the user grant only in the local vault', async t => {
  const vault = await makeVault(t);
  const pending = await startSiwcAuthorization({ hostId: await vault.getOrCreateHostId(), planUsage: true });
  t.after(() => pending.close().catch(() => {}));
  const nonce = new URL(pending.authorizationUrl).searchParams.get('nonce');
  const signing = createSigningFixture(nonce);
  const calls = [];
  const fakeFetch = fakeOpenAiFetch({
    idToken: signing.idToken, jwk: signing.jwk, calls,
    expectedRedirectUri: pending.redirectUri,
    expectedChallenge: new URL(pending.authorizationUrl).searchParams.get('code_challenge')
  });
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  const callbackResponse = await fetch(pending.redirectUri + '?code=one-time-auth-code&state=' + state + '&client_id=' + clientId);
  assert.equal(callbackResponse.status, 200);
  const result = await completeSiwcAuthorization({ pending, vault, fetchImpl: fakeFetch });
  assert.equal(result.plan_usage_enabled, true);
  assert.equal(result.account.provider, 'openai');
  assert.equal(result.account.client_id, clientId);
  assert.equal(result.account.subject, 'verified-openai-subject');
  assert.equal(result.account.email, 'person@example.test');
  assert.equal(Object.hasOwn(result.account, 'access_token'), false);
  assert.equal(Object.hasOwn(result.account, 'id_token'), false);
  assert.equal(vault.get(result.account.id).access_token, 'siwc-access-token-value-long-enough');
  assert.equal(vault.get(result.account.id).id_token, signing.idToken);
  assert.equal(vault.get(result.account.id).refresh_token, 'siwc-refresh-token-value-long-enough');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, TOKEN_ENDPOINT);
  assert.equal(calls[1].url, DISCOVERY_ENDPOINT);
  assert.equal(calls[2].url, JWKS_ENDPOINT);
  await waiting;
});

test('SIWC-LOCAL-007: bad ID-token nonce or signature never persists credentials', async t => {
  const vault = await makeVault(t);
  const pending = await startSiwcAuthorization({ hostId: await vault.getOrCreateHostId(), planUsage: true });
  t.after(() => pending.close().catch(() => {}));
  const nonce = new URL(pending.authorizationUrl).searchParams.get('nonce');
  const signing = createSigningFixture('wrong-' + nonce);
  const fakeFetch = fakeOpenAiFetch({ idToken: signing.idToken, jwk: signing.jwk });
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  await fetch(pending.redirectUri + '?code=one-time-auth-code&state=' + state + '&client_id=' + clientId);
  await assert.rejects(
    completeSiwcAuthorization({ pending, vault, fetchImpl: fakeFetch }),
    error => error.code === 'SIWC_ID_TOKEN_NONCE_MISMATCH'
  );
  assert.equal(vault.list().length, 0);
  await waiting;
});

test('SIWC-LOCAL-008: plan-usage consent without refresh token fails before local account creation', async t => {
  const vault = await makeVault(t);
  const pending = await startSiwcAuthorization({ hostId: await vault.getOrCreateHostId(), planUsage: true });
  t.after(() => pending.close().catch(() => {}));
  const nonce = new URL(pending.authorizationUrl).searchParams.get('nonce');
  const signing = createSigningFixture(nonce);
  const fakeFetch = fakeOpenAiFetch({
    idToken: signing.idToken, jwk: signing.jwk,
    tokenOverrides: { refresh_token: undefined }
  });
  const state = new URL(pending.authorizationUrl).searchParams.get('state');
  const waiting = pending.waitForCallback();
  await fetch(pending.redirectUri + '?code=one-time-auth-code&state=' + state + '&client_id=' + clientId);
  await assert.rejects(
    completeSiwcAuthorization({ pending, vault, fetchImpl: fakeFetch }),
    error => error.code === 'SIWC_PLAN_USAGE_NOT_GRANTED'
  );
  assert.equal(vault.list().length, 0);
  await waiting;
});

test('SIWC-LOCAL-009: discovery endpoint substitution and unsupported JWT algorithms fail closed', async t => {
  const pending = await startSiwcAuthorization({ hostId });
  t.after(() => pending.close().catch(() => {}));
  const nonce = new URL(pending.authorizationUrl).searchParams.get('nonce');
  const signing = createSigningFixture(nonce);
  const badDiscovery = async url => {
    if (String(url) === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER,
      authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: 'https://attacker.example/token',
      jwks_uri: JWKS_ENDPOINT
    });
    throw new Error('unexpected target');
  };
  await assert.rejects(
    verifySiwcIdToken({ idToken: signing.idToken, clientId, nonce, fetchImpl: badDiscovery }),
    error => error.code === 'SIWC_DISCOVERY_ENDPOINT_MISMATCH'
  );
  const parts = signing.idToken.split('.');
  const unsupportedHeader = Buffer.from(JSON.stringify({ alg: 'none', kid: 'siwc-test-key' })).toString('base64url');
  await assert.rejects(
    verifySiwcIdToken({ idToken: unsupportedHeader + '.' + parts[1] + '.' + parts[2], clientId, nonce, fetchImpl: badDiscovery }),
    error => error.code === 'SIWC_ID_TOKEN_ALGORITHM_UNSUPPORTED'
  );
  const tampered = parts[0] + '.' + parts[1] + '.' + (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
  const validFetch = async url => {
    if (String(url) === DISCOVERY_ENDPOINT) return jsonResponse({
      issuer: OPENAI_ISSUER, authorization_endpoint: AUTHORIZATION_ENDPOINT,
      token_endpoint: TOKEN_ENDPOINT, jwks_uri: JWKS_ENDPOINT
    });
    if (String(url) === JWKS_ENDPOINT) return jsonResponse({ keys: [signing.jwk] });
    throw new Error('unexpected target');
  };
  await assert.rejects(
    verifySiwcIdToken({ idToken: tampered, clientId, nonce, fetchImpl: validFetch }),
    error => error.code === 'SIWC_ID_TOKEN_SIGNATURE_INVALID'
  );
});
