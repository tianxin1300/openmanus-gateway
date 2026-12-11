'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const { URL } = require('node:url');

const OPENAI_ISSUER = 'https://auth.openai.com';
const AUTHORIZATION_ENDPOINT = OPENAI_ISSUER + '/api/accounts/authorize';
const TOKEN_ENDPOINT = OPENAI_ISSUER + '/api/accounts/oauth/token';
const DISCOVERY_ENDPOINT = OPENAI_ISSUER + '/.well-known/openid-configuration';
const JWKS_ENDPOINT = OPENAI_ISSUER + '/.well-known/jwks.json';
const RESOURCE = 'https://api.openai.com/v1';
const CALLBACK_PATH = '/auth/callback';
const IDENTITY_SCOPES = ['openid', 'profile', 'email'];
const PLAN_SCOPES = ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];

function fail(code, status = 0) {
  const error = new Error(code);
  error.code = code;
  if (status) error.status = status;
  return error;
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function validHostId(value) {
  return typeof value === 'string' &&
    /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function createPkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function validateLoopbackRedirect(uri) {
  let parsed;
  try { parsed = new URL(uri); } catch { throw fail('SIWC_REDIRECT_URI_INVALID'); }
  if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1' ||
      !parsed.port || parsed.pathname !== CALLBACK_PATH || parsed.search || parsed.hash ||
      parsed.username || parsed.password) throw fail('SIWC_REDIRECT_URI_INVALID');
  return parsed;
}

function buildAuthorizationUrl({ clientId, agentName, hostId, redirectUri, state, nonce, challenge, planUsage, idTokenHint }) {
  validateLoopbackRedirect(redirectUri);
  if (!validHostId(hostId)) throw fail('SIWC_HOST_ID_INVALID');
  const isNew = clientId === 'dynamic_agent_client';
  if (!isNew && !/^oaiapp_[A-Za-z0-9_-]{8,160}$/.test(String(clientId || ''))) {
    throw fail('SIWC_ISSUED_CLIENT_ID_REQUIRED');
  }
  if (isNew && (typeof agentName !== 'string' || !agentName.trim() || agentName.length > 80)) {
    throw fail('SIWC_AGENT_NAME_REQUIRED');
  }
  const url = new URL(AUTHORIZATION_ENDPOINT);
  url.searchParams.set('client_id', clientId);
  if (isNew) url.searchParams.set('agent_name_hint', agentName.trim());
  url.searchParams.set('ext_agent_host_id', hostId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', [...IDENTITY_SCOPES, ...(planUsage ? PLAN_SCOPES : [])].join(' '));
  url.searchParams.set('resource', RESOURCE);
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('code_challenge', challenge);
  if (!isNew && idTokenHint) url.searchParams.set('id_token_hint', idTokenHint);
  return url.toString();
}

async function startSiwcAuthorization({ hostId, agentName = 'OpenManus Gateway', account = null, planUsage = false, timeoutMs = 5 * 60 * 1000 }) {
  if (!validHostId(hostId)) throw fail('SIWC_HOST_ID_INVALID');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 10000 || timeoutMs > 15 * 60 * 1000) {
    throw fail('SIWC_CALLBACK_TIMEOUT_INVALID');
  }
  const isNew = !account;
  if (account && (!/^oaiapp_[A-Za-z0-9_-]{8,160}$/.test(account.client_id || '') ||
      (account.id_token && account.id_token.split('.').length !== 3) ||
      (!account.id_token && account.status !== 'reauth_required') ||
      account.ext_agent_host_id !== hostId)) throw fail('SIWC_EXISTING_ACCOUNT_INVALID');

  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  const pkce = createPkcePair();
  const clientId = isNew ? 'dynamic_agent_client' : account.client_id;
  const server = http.createServer();
  let settled = false;
  let timer = null;
  let resolveResult;
  let rejectResult;
  const callbackResult = new Promise((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  // Attach a handler immediately so a callback error cannot become an unhandled
  // rejection before the caller awaits waitForCallback(); the original promise
  // still rejects for the caller.
  callbackResult.catch(() => {});

  function finish(error, result) {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    server.close();
    if (error) rejectResult(error);
    else resolveResult(result);
  }

  server.on('request', (request, response) => {
    const remote = request.socket.remoteAddress || '';
    if (remote !== '127.0.0.1' && remote !== '::ffff:127.0.0.1') {
      response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Loopback callback only.');
      return;
    }
    const expectedHost = '127.0.0.1:' + server.address().port;
    if (request.method !== 'GET' || request.headers.host !== expectedHost) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Invalid callback request.');
      return;
    }
    let callback;
    try { callback = new URL(request.url, 'http://' + expectedHost); }
    catch {
      response.writeHead(400);
      response.end('Invalid callback.');
      return;
    }
    if (callback.pathname !== CALLBACK_PATH) {
      response.writeHead(404);
      response.end('Not found.');
      return;
    }
    if (!constantTimeEqual(callback.searchParams.get('state'), state)) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Sign-in state did not match. Return to the app and retry.');
      return;
    }
    const oauthError = callback.searchParams.get('error');
    if (oauthError) {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Sign-in was not completed. You may close this window.');
      finish(fail(oauthError === 'access_denied' ? 'SIWC_ACCESS_DENIED' : 'SIWC_AUTHORIZATION_FAILED'));
      return;
    }
    const code = callback.searchParams.get('code');
    const returnedClientId = callback.searchParams.get('client_id');
    if (!code || code.length > 4096) {
      response.writeHead(400);
      response.end('Authorization code is missing.');
      return;
    }
    let issuedClientId;
    if (isNew) {
      if (!/^oaiapp_[A-Za-z0-9_-]{8,160}$/.test(returnedClientId || '')) {
        response.writeHead(400);
        response.end('Client registration was not completed.');
        finish(fail('SIWC_ISSUED_CLIENT_ID_MISSING'));
        return;
      }
      issuedClientId = returnedClientId;
    } else {
      if (returnedClientId && returnedClientId !== clientId) {
        response.writeHead(400);
        response.end('The returned account registration did not match.');
        finish(fail('SIWC_CLIENT_ID_MISMATCH'));
        return;
      }
      issuedClientId = clientId;
    }
    const scope = callback.searchParams.get('scope') || '';
    response.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff'
    });
    response.end('Sign-in callback received. You may close this window and return to the local runtime.');
    finish(null, { code, clientId: issuedClientId, scope });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const redirectUri = 'http://127.0.0.1:' + address.port + CALLBACK_PATH;
  const authorizationUrl = buildAuthorizationUrl({
    clientId, agentName, hostId, redirectUri, state, nonce,
    challenge: pkce.challenge, planUsage,
    idTokenHint: account && account.id_token
  });
  timer = setTimeout(() => finish(fail('SIWC_CALLBACK_TIMEOUT')), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    authorizationUrl,
    redirectUri,
    hostId,
    planUsage: !!planUsage,
    waitForCallback: () => callbackResult,
    close: () => { finish(null, { cancelled: true }); return callbackResult.catch(() => {}); },
    exchange: async (callback, fetchImpl = globalThis.fetch) => exchangeSiwcAuthorizationCode({
      callback, clientId: callback.clientId, redirectUri, codeVerifier: pkce.verifier, fetchImpl
    }),
    verify: async (idToken, issuedClientId, fetchImpl = globalThis.fetch, now = Date.now) =>
      verifySiwcIdToken({ idToken, clientId: issuedClientId, nonce, fetchImpl, now })
  };
}

async function fetchJson(fetchImpl, url, options, errorCode) {
  let response;
  try { response = await fetchImpl(url, { ...options, redirect: 'error' }); }
  catch { throw fail(errorCode + '_NETWORK'); }
  if (!response || !response.ok) throw fail(errorCode, response ? response.status : 0);
  try { return await response.json(); } catch { throw fail(errorCode + '_INVALID_JSON'); }
}

async function exchangeSiwcAuthorizationCode({ callback, clientId, redirectUri, codeVerifier, fetchImpl = globalThis.fetch }) {
  validateLoopbackRedirect(redirectUri);
  if (!callback || !callback.code || callback.code.length > 4096 ||
      !/^oaiapp_[A-Za-z0-9_-]{8,160}$/.test(String(clientId || '')) ||
      callback.clientId !== clientId ||
      typeof codeVerifier !== 'string' || codeVerifier.length < 43 || codeVerifier.length > 128) {
    throw fail('SIWC_CODE_EXCHANGE_INPUT_INVALID');
  }
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code: callback.code,
    client_id: clientId,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
    resource: RESOURCE
  });
  return fetchJson(fetchImpl, TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  }, 'SIWC_TOKEN_EXCHANGE_FAILED');
}

async function loadOpenAiDiscovery(fetchImpl) {
  const discovery = await fetchJson(fetchImpl, DISCOVERY_ENDPOINT, { headers: { Accept: 'application/json' } }, 'SIWC_DISCOVERY_FAILED');
  if (discovery.issuer !== OPENAI_ISSUER ||
      discovery.authorization_endpoint !== AUTHORIZATION_ENDPOINT ||
      discovery.token_endpoint !== TOKEN_ENDPOINT ||
      discovery.jwks_uri !== JWKS_ENDPOINT) throw fail('SIWC_DISCOVERY_ENDPOINT_MISMATCH');
  return discovery;
}

async function loadOpenAiJwks(fetchImpl) {
  await loadOpenAiDiscovery(fetchImpl);
  const jwks = await fetchJson(fetchImpl, JWKS_ENDPOINT, { headers: { Accept: 'application/json' } }, 'SIWC_JWKS_FAILED');
  if (!jwks || !Array.isArray(jwks.keys) || jwks.keys.length > 100) throw fail('SIWC_JWKS_INVALID');
  return jwks.keys;
}

function decodeJwtPart(part) {
  if (typeof part !== 'string' || !/^[A-Za-z0-9_-]+$/.test(part)) throw fail('SIWC_ID_TOKEN_INVALID');
  try { return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); }
  catch { throw fail('SIWC_ID_TOKEN_INVALID'); }
}

async function verifySiwcIdToken({ idToken, clientId, nonce, fetchImpl = globalThis.fetch, now = Date.now }) {
  if (typeof idToken !== 'string' || idToken.length > 32768) throw fail('SIWC_ID_TOKEN_INVALID');
  const parts = idToken.split('.');
  if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[2])) throw fail('SIWC_ID_TOKEN_INVALID');
  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  const signature = Buffer.from(parts[2], 'base64url');
  if (!header.kid || !['RS256', 'ES256'].includes(header.alg) || !signature.length) throw fail('SIWC_ID_TOKEN_ALGORITHM_UNSUPPORTED');
  const jwks = await loadOpenAiJwks(fetchImpl);
  const jwk = jwks.find(key => key.kid === header.kid && key.use !== 'enc' && (!key.alg || key.alg === header.alg));
  if (!jwk || (header.alg === 'RS256' && jwk.kty !== 'RSA') ||
      (header.alg === 'ES256' && (jwk.kty !== 'EC' || jwk.crv !== 'P-256'))) throw fail('SIWC_ID_TOKEN_SIGNING_KEY_NOT_FOUND');
  let publicKey;
  try { publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' }); }
  catch { throw fail('SIWC_JWKS_KEY_INVALID'); }
  const signed = Buffer.from(parts[0] + '.' + parts[1], 'utf8');
  const validSignature = header.alg === 'RS256'
    ? crypto.verify('RSA-SHA256', signed, publicKey, signature)
    : crypto.verify('sha256', signed, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature);
  if (!validSignature) throw fail('SIWC_ID_TOKEN_SIGNATURE_INVALID');

  const current = Math.floor(now() / 1000);
  if (claims.iss !== OPENAI_ISSUER || typeof claims.sub !== 'string' || !claims.sub ||
      !(claims.aud === clientId || (Array.isArray(claims.aud) && claims.aud.includes(clientId))) ||
      (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== clientId) ||
      !Number.isFinite(claims.exp) || claims.exp <= current ||
      !Number.isFinite(claims.iat) || claims.iat > current + 60 ||
      (claims.nbf != null && (!Number.isFinite(claims.nbf) || claims.nbf > current + 60))) {
    throw fail('SIWC_ID_TOKEN_CLAIMS_INVALID');
  }
  if (nonce != null && !constantTimeEqual(claims.nonce, nonce)) throw fail('SIWC_ID_TOKEN_NONCE_MISMATCH');
  return claims;
}

async function completeSiwcAuthorization({ pending, vault, existingAccountId = null, fetchImpl = globalThis.fetch, now = Date.now }) {
  if (!pending || typeof pending.waitForCallback !== 'function' || !vault || typeof vault.put !== 'function') {
    throw fail('SIWC_COMPLETION_INPUT_INVALID');
  }
  const callback = await pending.waitForCallback();
  if (!callback || callback.cancelled) throw fail('SIWC_AUTHORIZATION_CANCELLED');
  const tokenSet = await pending.exchange(callback, fetchImpl);
  if (!tokenSet || typeof tokenSet.access_token !== 'string' || tokenSet.access_token.length < 16 ||
      tokenSet.token_type !== 'Bearer' || !Number.isFinite(tokenSet.expires_in) ||
      tokenSet.expires_in <= 0 || tokenSet.expires_in > 86400 ||
      typeof tokenSet.scope !== 'string' || typeof tokenSet.id_token !== 'string') {
    throw fail('SIWC_TOKEN_RESPONSE_INVALID');
  }
  const claims = await pending.verify(tokenSet.id_token, callback.clientId, fetchImpl, now);
  const scopes = [...new Set(tokenSet.scope.split(/\s+/).filter(Boolean))].sort();
  if (!scopes.includes('openid')) throw fail('SIWC_IDENTITY_SCOPE_NOT_GRANTED');
  const hasPlan = PLAN_SCOPES.every(scope => scopes.includes(scope));
  if (pending.planUsage && (!hasPlan || typeof tokenSet.refresh_token !== 'string' || tokenSet.refresh_token.length < 16)) {
    throw fail('SIWC_PLAN_USAGE_NOT_GRANTED');
  }
  const prior = existingAccountId ? vault.get(existingAccountId, { allowExpired: true, allowDisconnected: true }) : null;
  if (existingAccountId && !prior) throw fail('SIWC_SELECTED_ACCOUNT_NOT_FOUND');
  if (prior && (prior.subject !== claims.sub || prior.client_id !== callback.clientId ||
      prior.ext_agent_host_id !== pending.hostId)) throw fail('SIWC_ACCOUNT_IDENTITY_MISMATCH');

  const hostId = await vault.getOrCreateHostId();
  if (hostId !== pending.hostId) throw fail('SIWC_HOST_IDENTITY_MISMATCH');
  const record = {
    id: existingAccountId || crypto.randomBytes(16).toString('hex'),
    provider: 'openai',
    auth_mode: 'openai_chatgpt_siwc',
    subject: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
    client_id: callback.clientId,
    id_token: tokenSet.id_token,
    ext_agent_host_id: hostId,
    issuer: OPENAI_ISSUER,
    token_type: tokenSet.token_type,
    scopes,
    access_token: tokenSet.access_token,
    refresh_token: tokenSet.refresh_token || null,
    expires_at: new Date(now() + tokenSet.expires_in * 1000).toISOString()
  };
  const saved = typeof vault.withAccountLock === 'function'
    ? await vault.withAccountLock(record.id, () => vault.put(record))
    : await vault.put(record);
  return { account: saved, plan_usage_enabled: hasPlan };
}


const refreshLocks = new WeakMap();

function publicAccount(vault, id) {
  return vault.list().find(record => record.id === id) || null;
}

function hasPlanUsageGrant(record) {
  return PLAN_SCOPES.every(scope => record.scopes.includes(scope)) &&
    typeof record.refresh_token === 'string' && record.refresh_token.length >= 16;
}

async function postTokenForm(form, fetchImpl, purpose) {
  let response;
  try {
    response = await fetchImpl(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      redirect: 'error'
    });
  } catch {
    throw fail('SIWC_' + purpose + '_NETWORK');
  }
  if (!response || !response.ok) {
    let payload = null;
    try { payload = await response.json(); } catch {}
    if (purpose === 'TOKEN_REFRESH' && payload && payload.error === 'invalid_grant') {
      throw fail('SIWC_REFRESH_TOKEN_INVALID_GRANT', response.status);
    }
    throw fail('SIWC_' + purpose + '_FAILED', response ? response.status : 0);
  }
  try { return await response.json(); }
  catch { throw fail('SIWC_' + purpose + '_INVALID_JSON'); }
}

async function refreshSiwcCredential({ vault, accountId, fetchImpl = globalThis.fetch, now = Date.now, force = false }) {
  if (!vault || typeof vault.get !== 'function' || typeof vault.put !== 'function') throw fail('SIWC_REFRESH_INPUT_INVALID');
  let locks = refreshLocks.get(vault);
  if (!locks) {
    locks = new Map();
    refreshLocks.set(vault, locks);
  }
  if (locks.has(accountId)) return locks.get(accountId);

  const refreshOperation = async () => {
    const current = vault.get(accountId, { allowExpired: true });
    if (!current || current.provider !== 'openai' || current.auth_mode !== 'openai_chatgpt_siwc') {
      throw fail('SIWC_ACCOUNT_NOT_FOUND');
    }
    if (!hasPlanUsageGrant(current)) throw fail('SIWC_PLAN_USAGE_NOT_AUTHORIZED');
    const expiry = current.expires_at ? Date.parse(current.expires_at) : 0;
    if (!force && expiry > now() + 60000) return publicAccount(vault, accountId);

    const form = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: current.refresh_token,
      client_id: current.client_id,
      resource: RESOURCE
    });
    const tokenSet = await postTokenForm(form, fetchImpl, 'TOKEN_REFRESH');
    if (!tokenSet || typeof tokenSet.access_token !== 'string' || tokenSet.access_token.length < 16 ||
        typeof tokenSet.refresh_token !== 'string' || tokenSet.refresh_token.length < 16 ||
        typeof tokenSet.id_token !== 'string' || tokenSet.token_type !== 'Bearer' ||
        !Number.isFinite(tokenSet.expires_in) || tokenSet.expires_in <= 0 || tokenSet.expires_in > 86400 ||
        (tokenSet.client_id && tokenSet.client_id !== current.client_id)) {
      throw fail('SIWC_REFRESH_RESPONSE_INVALID');
    }
    const claims = await verifySiwcIdToken({
      idToken: tokenSet.id_token,
      clientId: current.client_id,
      fetchImpl,
      now
    });
    if (claims.sub !== current.subject) throw fail('SIWC_REFRESH_SUBJECT_MISMATCH');
    const scopes = typeof tokenSet.scope === 'string'
      ? [...new Set(tokenSet.scope.split(/\s+/).filter(Boolean))].sort()
      : [...current.scopes];
    if (JSON.stringify(scopes) !== JSON.stringify([...current.scopes].sort()) || !PLAN_SCOPES.every(scope => scopes.includes(scope))) {
      throw fail('SIWC_REFRESH_SCOPE_CHANGED');
    }
    const saved = await vault.put({
      id: current.id,
      provider: current.provider,
      auth_mode: current.auth_mode,
      subject: current.subject,
      email: typeof claims.email === 'string' ? claims.email : current.email,
      client_id: current.client_id,
      id_token: tokenSet.id_token,
      ext_agent_host_id: current.ext_agent_host_id,
      issuer: OPENAI_ISSUER,
      token_type: 'Bearer',
      scopes,
      access_token: tokenSet.access_token,
      refresh_token: tokenSet.refresh_token,
      expires_at: new Date(now() + tokenSet.expires_in * 1000).toISOString()
    });
    return saved;
  };

  const task = typeof vault.withAccountLock === 'function'
    ? vault.withAccountLock(accountId, refreshOperation)
    : refreshOperation();
  locks.set(accountId, task);
  try { return await task; }
  finally { if (locks.get(accountId) === task) locks.delete(accountId); }
}

async function getPlanUsageCredential({ vault, accountId, fetchImpl, now }) {
  await refreshSiwcCredential({ vault, accountId, fetchImpl, now });
  const credential = vault.get(accountId);
  if (!hasPlanUsageGrant(credential)) throw fail('SIWC_PLAN_USAGE_NOT_AUTHORIZED');
  return credential;
}

async function listSiwcModels({ vault, accountId, fetchImpl = globalThis.fetch, now = Date.now }) {
  const credential = await getPlanUsageCredential({ vault, accountId, fetchImpl, now });
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/models', {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + credential.access_token, 'Accept': 'application/json' },
      redirect: 'error'
    });
  } catch { throw fail('SIWC_MODEL_LIST_NETWORK'); }
  const requestId = response && response.headers && response.headers.get('x-request-id');
  if (!response || !response.ok) {
    const error = fail('SIWC_MODEL_LIST_HTTP_ERROR', response ? response.status : 0);
    error.requestId = requestId || null;
    throw error;
  }
  let payload;
  try { payload = await response.json(); } catch { throw fail('SIWC_MODEL_LIST_INVALID_JSON'); }
  if (!payload || !Array.isArray(payload.models)) throw fail('SIWC_MODEL_LIST_SCHEMA_INVALID');
  const seen = new Set();
  return payload.models.filter(model => model && model.visibility === 'list' &&
    typeof model.slug === 'string' && model.slug && typeof model.display_name === 'string' &&
    !seen.has(model.slug) && seen.add(model.slug))
    .map(model => ({ slug: model.slug, display_name: model.display_name }));
}

function buildSiwcResponsesBody(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) throw fail('SIWC_RESPONSES_INPUT_INVALID');
  const allowed = new Set(['model', 'input', 'instructions', 'tools', 'tool_choice', 'parallel_tool_calls', 'reasoning', 'text', 'store', 'stream']);
  if (Object.keys(request).some(key => !allowed.has(key))) throw fail('SIWC_RESPONSES_FIELD_UNSUPPORTED');
  if (typeof request.model !== 'string' || !request.model || request.model.length > 200 ||
      !Array.isArray(request.input) || request.input.length === 0 || request.input.length > 1000) {
    throw fail('SIWC_RESPONSES_INPUT_INVALID');
  }
  if (request.store != null && request.store !== false) throw fail('SIWC_STORE_MUST_BE_FALSE');
  if (request.stream != null && request.stream !== true) throw fail('SIWC_STREAM_MUST_BE_TRUE');
  if (request.instructions != null && (typeof request.instructions !== 'string' || request.instructions.length > 200000)) {
    throw fail('SIWC_INSTRUCTIONS_INVALID');
  }
  if (request.input.some(item => item && (item.role === 'system' ||
      (item.type === 'message' && item.role === 'system')))) throw fail('SIWC_SYSTEM_MESSAGE_UNSUPPORTED');
  if (request.tools != null) {
    if (!Array.isArray(request.tools) || request.tools.length > 64) throw fail('SIWC_TOOLS_INVALID');
    const supported = new Set(['function', 'custom', 'web_search']);
    if (request.tools.some(tool => !tool || typeof tool !== 'object' || !supported.has(tool.type))) {
      throw fail('SIWC_TOOL_TYPE_UNSUPPORTED');
    }
  }
  const body = {};
  for (const key of ['model', 'input', 'instructions', 'tools', 'tool_choice', 'parallel_tool_calls', 'reasoning', 'text']) {
    if (request[key] !== undefined) body[key] = request[key];
  }
  body.store = false;
  body.stream = true;
  return body;
}

async function consumeSiwcResponsesStream(response, { requestId = null, onEvent = null } = {}) {
  if (!response || !response.body || typeof response.body.getReader !== 'function') {
    throw fail('SIWC_RESPONSES_STREAM_MISSING');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let dataLines = [];
  let eventName = '';
  let completed = false;
  let text = '';
  let responseId = null;
  let usage = null;
  let finished = false;

  async function dispatch() {
    if (!dataLines.length) { eventName = ''; return; }
    const raw = dataLines.join('\n');
    const name = eventName;
    dataLines = [];
    eventName = '';
    if (raw === '[DONE]') return;
    let event;
    try { event = JSON.parse(raw); } catch { throw fail('SIWC_RESPONSES_EVENT_INVALID'); }
    if (!event.type && name) event.type = name;
    if (['response.failed', 'response.incomplete', 'error'].includes(event.type)) {
      const error = fail('SIWC_RESPONSES_STREAM_FAILED');
      error.requestId = requestId;
      error.providerErrorCode = event.response && event.response.error && event.response.error.code || event.code || null;
      throw error;
    }
    if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') text += event.delta;
    if (event.type === 'response.completed') {
      completed = true;
      responseId = event.response && event.response.id || null;
      usage = event.response && event.response.usage || null;
    }
    if (typeof onEvent === 'function') await onEvent(event);
  }

  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      buffer += decoder.decode(next.value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        let line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        if (!line) { await dispatch(); continue; }
        if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
        else if (line.startsWith('event:')) eventName = line.slice(6).trim();
      }
    }
    buffer += decoder.decode();
    if (buffer) {
      const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
      if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
      else if (line.startsWith('event:')) eventName = line.slice(6).trim();
    }
    await dispatch();
    if (!completed) {
      const error = fail('SIWC_RESPONSES_STREAM_INCOMPLETE');
      error.requestId = requestId;
      throw error;
    }
    finished = true;
    return { text, completed: true, requestId, responseId, usage };
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function runSiwcResponses({ vault, accountId, request, fetchImpl = globalThis.fetch, now = Date.now, signal, onEvent = null }) {
  const body = buildSiwcResponsesBody(request);
  const credential = await getPlanUsageCredential({ vault, accountId, fetchImpl, now });
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + credential.access_token,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify(body),
      redirect: 'error',
      ...(signal ? { signal } : {})
    });
  } catch { throw fail('SIWC_RESPONSES_NETWORK'); }
  const requestId = response && response.headers && response.headers.get('x-request-id');
  if (!response || !response.ok) {
    let providerCode = null;
    try {
      const payload = await response.json();
      providerCode = payload && payload.error && payload.error.code || null;
    } catch {}
    const error = fail(providerCode || 'SIWC_RESPONSES_HTTP_ERROR', response ? response.status : 0);
    error.requestId = requestId || null;
    throw error;
  }
  const contentType = response.headers && response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('text/event-stream')) throw fail('SIWC_RESPONSES_CONTENT_TYPE_INVALID');
  return consumeSiwcResponsesStream(response, { requestId, onEvent });
}



async function revokeSiwcCredential({
  vault, accountId, fetchImpl = globalThis.fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  attempts = 3
}) {
  if (!vault || typeof vault.get !== 'function' || typeof vault.clearTokens !== 'function') {
    throw fail('SIWC_REVOCATION_INPUT_INVALID');
  }
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 5) throw fail('SIWC_REVOCATION_ATTEMPTS_INVALID');
  const revokeOperation = async () => {
  const current = vault.get(accountId, { allowExpired: true, allowDisconnected: true });
  if (!current) throw fail('SIWC_ACCOUNT_NOT_FOUND');

  let confirmed = false;
  let remoteStatus = null;
  let remoteCode = 'SIWC_REMOTE_REVOCATION_UNCONFIRMED';

  if (current.refresh_token) {
    let discovery = null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        discovery = await loadOpenAiDiscovery(fetchImpl);
        break;
      } catch (error) {
        remoteCode = error.code || remoteCode;
        if (attempt + 1 < attempts && (error.code && error.code.endsWith('_NETWORK') || error.status >= 500)) {
          await sleep(Math.min(1000, 100 * (2 ** attempt)));
          continue;
        }
        break;
      }
    }

    if (discovery && typeof discovery.revocation_endpoint === 'string') {
      let endpoint;
      try { endpoint = new URL(discovery.revocation_endpoint); } catch { endpoint = null; }
      if (!endpoint || endpoint.protocol !== 'https:' || endpoint.hostname !== 'auth.openai.com' ||
          endpoint.username || endpoint.password || endpoint.hash || endpoint.search) {
        remoteCode = 'SIWC_REVOCATION_ENDPOINT_INVALID';
      } else {
        const form = new URLSearchParams({
          token: current.refresh_token,
          token_type_hint: 'refresh_token',
          client_id: current.client_id
        });
        for (let attempt = 0; attempt < attempts; attempt++) {
          let response;
          try {
            response = await fetchImpl(endpoint.toString(), {
              method: 'POST',
              headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
              body: form.toString(),
              redirect: 'error'
            });
          } catch {
            remoteCode = 'SIWC_REVOCATION_NETWORK';
            if (attempt + 1 < attempts) {
              await sleep(Math.min(1000, 100 * (2 ** attempt)));
              continue;
            }
            break;
          }
          remoteStatus = response && response.status;
          if (response && response.status === 200) {
            confirmed = true;
            remoteCode = null;
            break;
          }
          remoteCode = 'SIWC_REMOTE_REVOCATION_UNCONFIRMED';
          if (response && response.status >= 500 && attempt + 1 < attempts) {
            await sleep(Math.min(1000, 100 * (2 ** attempt)));
            continue;
          }
          break;
        }
      }
    } else if (discovery) {
      remoteCode = 'SIWC_REVOCATION_ENDPOINT_MISSING';
    }
  } else {
    remoteCode = 'SIWC_REFRESH_TOKEN_NOT_AVAILABLE';
  }

  const cleared = await vault.clearTokens(accountId);
  if (!cleared) throw fail('SIWC_LOCAL_SIGNOUT_FAILED');
  return {
    remote_revocation_confirmed: confirmed,
    local_tokens_cleared: true,
    remote_status: remoteStatus,
    code: remoteCode
  };
  };
  return typeof vault.withAccountLock === 'function'
    ? vault.withAccountLock(accountId, revokeOperation)
    : revokeOperation();
}

module.exports = {
  OPENAI_ISSUER,
  AUTHORIZATION_ENDPOINT,
  TOKEN_ENDPOINT,
  DISCOVERY_ENDPOINT,
  JWKS_ENDPOINT,
  RESOURCE,
  IDENTITY_SCOPES,
  PLAN_SCOPES,
  createPkcePair,
  buildAuthorizationUrl,
  startSiwcAuthorization,
  exchangeSiwcAuthorizationCode,
  verifySiwcIdToken,
  completeSiwcAuthorization,
  revokeSiwcCredential,
  refreshSiwcCredential,
  listSiwcModels,
  buildSiwcResponsesBody,
  consumeSiwcResponsesStream,
  runSiwcResponses
};
