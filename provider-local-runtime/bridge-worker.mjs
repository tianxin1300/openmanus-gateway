const encoder = new TextEncoder();
const PLAN_SCOPES = ['offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];
const ACCOUNT_ID_RE = /^[A-Za-z0-9._:-]{1,128}$/;
const SUBJECT_HASH_RE = /^[a-f0-9]{64}$/;
const TASK_ID_RE = /^[a-f0-9-]{36}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
function fail(code, status = 400) {
  const error = new Error(code);
  error.code = code;
  error.status = status;
  return error;
}
function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function decodeB64url(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw fail('LOCAL_RUNTIME_SIGNATURE_ENCODING_INVALID', 401);
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}
function validPublicJwk(value) {
  return value && value.kty === 'OKP' && value.crv === 'Ed25519' &&
    typeof value.x === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value.x) &&
    !Object.prototype.hasOwnProperty.call(value, 'd');
}
function validateAccounts(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) throw fail('LOCAL_RUNTIME_ACCOUNTS_INVALID');
  const seen = new Set();
  return value.map(account => {
    if (!account || !ACCOUNT_ID_RE.test(String(account.account_id || '')) ||
        account.provider !== 'openai' || account.auth_mode !== 'openai_chatgpt_siwc' ||
        !SUBJECT_HASH_RE.test(String(account.subject_hash || '')) ||
        !Array.isArray(account.scopes) || !PLAN_SCOPES.every(scope => account.scopes.includes(scope)) ||
        !Array.isArray(account.models) || account.models.length < 1 || account.models.length > 200) {
      throw fail('LOCAL_RUNTIME_ACCOUNT_BINDING_INVALID');
    }
    if (seen.has(account.account_id)) throw fail('LOCAL_RUNTIME_ACCOUNT_DUPLICATE');
    seen.add(account.account_id);
    const models = account.models.map(model => {
      if (!model || typeof model.slug !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(model.slug)) {
        throw fail('LOCAL_RUNTIME_MODEL_BINDING_INVALID');
      }
      return { slug: model.slug, display_name: String(model.display_name || model.slug).slice(0, 160) };
    });
    return {
      account_id: account.account_id,
      provider: 'openai',
      auth_mode: 'openai_chatgpt_siwc',
      subject_hash: account.subject_hash,
      scopes: PLAN_SCOPES.slice(),
      models
    };
  });
}
function safeTaskView(task) {
  return {
    task_id: task.task_id,
    runtime_id: task.runtime_id,
    account_id: task.account_id,
    provider: task.provider,
    model: task.model,
    status: task.status,
    created_at: task.created_at,
    expires_at: task.expires_at,
    consent_expires_at: task.consent_expires_at,
    result: task.result || null,
    error_code: task.error_code || null,
    event_id: task.event_id || null
  };
}

export class LocalRuntimeTaskDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.tail = Promise.resolve();
  }

  runSerialized(operation) {
    const next = this.tail.then(operation);
    this.tail = next.catch(() => {});
    return next;
  }

  async appendEvent(type, fields = {}) {
    const event_id = crypto.randomUUID();
    const event = {
      event_id, type, at: new Date().toISOString(),
      runtime_id: this.state.id.toString(),
      ...(fields.task_id ? { task_id: fields.task_id } : {}),
      ...(fields.account_id ? { account_id: fields.account_id } : {}),
      ...(fields.actor ? { actor: fields.actor } : {}),
      ...(fields.code ? { code: fields.code } : {}),
      ...(fields.model ? { model: fields.model } : {}),
      ...(fields.approval_ref_hash ? { approval_ref_hash: fields.approval_ref_hash } : {}),
      ...(fields.request_fingerprint ? { request_fingerprint: fields.request_fingerprint } : {})
    };
    await this.state.storage.put('event:' + event_id, event);
    return event_id;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'POST') return json(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
    let body;
    try { body = await request.json(); } catch { return json(400, { ok: false, code: 'INVALID_JSON' }); }
    try {
      switch (url.pathname) {
        case '/pair/start': return await this.pairStart(body);
        case '/pair/complete': return await this.pairComplete(body);
        case '/pair/cancel': return await this.pairCancel(body);
        case '/auth/runtime': return await this.authRuntime(body);
        case '/auth/nonce': return await this.consumeNonce(body);
        case '/runtime/status': return await this.runtimeStatus(body);
        case '/runtime/revoke': return await this.revokeRuntime(body);
        case '/tasks/prepare': return await this.prepareTask(body);
        case '/tasks/approve': return await this.approveTask(body);
        case '/tasks/enqueue': return await this.enqueue(body);
        case '/tasks/claim': return await this.claim(body);
        case '/tasks/ack': return await this.ack(body);
        case '/tasks/cancel': return await this.cancel(body);
        case '/tasks/status': return await this.taskStatus(body);
        case '/events/list': return await this.eventsList(body);
        default: return json(404, { ok: false, code: 'LOCAL_RUNTIME_DO_ROUTE_NOT_FOUND' });
      }
    } catch (error) {
      return json(error.status || 500, { ok: false, code: error.code || 'LOCAL_RUNTIME_DO_FAILED' });
    }
  }

  async pairStart(body) {
    return this.runSerialized(async () => {
      if (typeof body.owner !== 'string' || !body.owner || !Number.isInteger(body.expires_at) ||
          body.expires_at <= Date.now() || body.expires_at > Date.now() + 5 * 60 * 1000) {
        throw fail('LOCAL_RUNTIME_PAIRING_INVALID');
      }
      const existing = await this.state.storage.get('runtime');
      if (existing && existing.status === 'active') throw fail('LOCAL_RUNTIME_ALREADY_PAIRED', 409);
      const pairing = { owner: body.owner, expires_at: body.expires_at, status: 'pending', created_at: new Date().toISOString() };
      await this.state.storage.put('pairing', pairing);
      const event_id = await this.appendEvent('local_runtime.pairing_started', { actor: 'owner' });
      return json(200, { ok: true, expires_at: pairing.expires_at, event_id });
    });
  }

  async pairComplete(body) {
    return this.runSerialized(async () => {
      const pairing = await this.state.storage.get('pairing');
      if (!pairing || pairing.status !== 'pending') throw fail('LOCAL_RUNTIME_PAIRING_NOT_FOUND', 404);
      if (pairing.expires_at <= Date.now()) {
        await this.state.storage.put('pairing', { ...pairing, status: 'expired' });
        throw fail('LOCAL_RUNTIME_PAIRING_EXPIRED', 410);
      }
      if (!/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(body.host_id || '')) ||
          !validPublicJwk(body.public_key_jwk)) throw fail('LOCAL_RUNTIME_DEVICE_IDENTITY_INVALID');
      const accounts = validateAccounts(body.accounts);
      const runtime_id = this.state.id.toString();
      const runtime = {
        runtime_id,
        owner: pairing.owner,
        host_id: body.host_id,
        public_key_jwk: { kty: 'OKP', crv: 'Ed25519', x: body.public_key_jwk.x },
        device_label: String(body.device_label || 'Local Runtime').trim().slice(0, 80),
        accounts,
        status: 'active',
        created_at: new Date().toISOString(),
        last_seen_at: null
      };
      await this.state.storage.put('runtime', runtime);
      await this.state.storage.put('pairing', { ...pairing, status: 'consumed', consumed_at: new Date().toISOString() });
      const event_id = await this.appendEvent('local_runtime.paired', { actor: 'runtime' });
      return json(200, { ok: true, runtime_id, status: 'active', event_id });
    });
  }

  async pairCancel(body) {
    return this.runSerialized(async () => {
      const pairing = await this.state.storage.get('pairing');
      if (!pairing || pairing.owner !== body.owner) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
      await this.state.storage.put('pairing', { ...pairing, status: 'cancelled' });
      await this.appendEvent('local_runtime.pairing_cancelled', { actor: 'owner' });
      return json(200, { ok: true });
    });
  }

  async authRuntime(body) {
    const runtime = await this.state.storage.get('runtime');
    if (!runtime || runtime.status !== 'active' || runtime.runtime_id !== body.runtime_id) throw fail('LOCAL_RUNTIME_NOT_ACTIVE', 403);
    return json(200, { ok: true, runtime });
  }

  async consumeNonce(body) {
    return this.runSerialized(async () => {
      const nonce = String(body.nonce || '');
      if (!/^[A-Za-z0-9_-]{20,64}$/.test(nonce)) throw fail('LOCAL_RUNTIME_NONCE_INVALID', 401);
      const key = 'nonce:' + nonce;
      if (await this.state.storage.get(key)) throw fail('LOCAL_RUNTIME_REPLAY_DETECTED', 409);
      await this.state.storage.put(key, true, { expirationTtl: 300 });
      return json(200, { ok: true });
    });
  }

  async runtimeStatus(body) {
    const runtime = await this.state.storage.get('runtime');
    if (!runtime || runtime.owner !== body.owner) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
    const tasks = await this.state.storage.list({ prefix: 'task:' });
    return json(200, {
      ok: true,
      runtime: {
        runtime_id: runtime.runtime_id,
        host_id: runtime.host_id,
        device_label: runtime.device_label,
        accounts: runtime.accounts,
        status: runtime.status,
        created_at: runtime.created_at,
        last_seen_at: runtime.last_seen_at
      },
      pending_tasks: [...tasks.values()].filter(task => task.status === 'pending' || task.status === 'leased').length
    });
  }

  async revokeRuntime(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      if (!runtime || runtime.owner !== body.owner) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
      await this.state.storage.put('runtime', { ...runtime, status: 'revoked', revoked_at: new Date().toISOString() });
      const tasks = await this.state.storage.list({ prefix: 'task:' });
      for (const [key, task] of tasks) {
        if (task.status === 'pending' || task.status === 'leased') {
          await this.state.storage.put(key, { ...task, status: 'cancelled', lease_token: null, lease_expires_at: null, cancelled_at: new Date().toISOString() });
          await this.appendEvent('local_runtime.task_cancelled', {
            actor: 'owner', task_id: task.task_id, account_id: task.account_id, code: 'LOCAL_RUNTIME_REVOKED'
          });
        }
      }
      const event_id = await this.appendEvent('local_runtime.revoked', { actor: 'owner' });
      return json(200, { ok: true, event_id });
    });
  }

  validateBoundTaskRequest(runtime, body) {
    if (!runtime || runtime.status !== 'active' || runtime.owner !== body.owner ||
        runtime.runtime_id !== body.runtime_id) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
    if (!ACCOUNT_ID_RE.test(String(body.account_id || '')) || body.provider !== 'openai' ||
        typeof body.model !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(body.model)) {
      throw fail('LOCAL_RUNTIME_TASK_ENVELOPE_INVALID');
    }
    const account = runtime.accounts.find(item => item.account_id === body.account_id && item.provider === body.provider);
    if (!account) throw fail('LOCAL_RUNTIME_ACCOUNT_NOT_BOUND', 403);
    if (!account.models.some(item => item.slug === body.model)) throw fail('LOCAL_RUNTIME_MODEL_NOT_BOUND', 403);
    const request = body.request;
    const allowedRequestKeys = new Set(['model', 'input', 'instructions', 'max_output_tokens']);
    if (!request || Object.keys(request).some(key => !allowedRequestKeys.has(key)) ||
        request.model !== body.model || !Array.isArray(request.input) ||
        request.input.length < 1 || request.input.length > 40 ||
        request.input.some(item => !item || Object.keys(item).some(key => !['role', 'content'].includes(key)) ||
          !['user', 'assistant', 'developer'].includes(item.role) ||
          typeof item.content !== 'string' || item.content.length > 16000) ||
        (request.instructions != null && (typeof request.instructions !== 'string' || request.instructions.length > 8000)) ||
        (request.max_output_tokens != null && (!Number.isInteger(request.max_output_tokens) || request.max_output_tokens < 1 || request.max_output_tokens > 32768)) ||
        JSON.stringify(request).length > 128000) {
      throw fail('LOCAL_RUNTIME_TASK_REQUEST_INVALID');
    }
    return request;
  }

  async taskFingerprint(body) {
    return sha256Hex(canonicalJson({
      runtime_id: body.runtime_id, account_id: body.account_id,
      provider: body.provider, model: body.model, request: body.request
    }));
  }

  async prepareTask(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      this.validateBoundTaskRequest(runtime, body);
      const request_fingerprint = await this.taskFingerprint(body);
      const approval_ref = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const approval_ref_hash = await sha256Hex(approval_ref);
      const now = Date.now();
      const approval = {
        approval_ref_hash, runtime_id: runtime.runtime_id, owner: runtime.owner,
        account_id: body.account_id, provider: body.provider, model: body.model,
        request_fingerprint, status: 'pending',
        created_at: new Date(now).toISOString(), expires_at: now + 5 * 60 * 1000
      };
      await this.state.storage.put('approval:' + approval_ref_hash, approval);
      const event_id = await this.appendEvent('local_runtime.task_approval_prepared', {
        actor: 'owner', account_id: body.account_id, model: body.model,
        approval_ref_hash, request_fingerprint
      });
      return json(201, {
        ok: true, approval_ref, request_fingerprint,
        expires_at: approval.expires_at, event_id
      });
    });
  }

  async approveTask(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      if (!runtime || runtime.status !== 'active' || runtime.owner !== body.owner ||
          runtime.runtime_id !== body.runtime_id) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
      if (typeof body.approval_ref !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(body.approval_ref)) {
        throw fail('LOCAL_RUNTIME_APPROVAL_REQUIRED', 403);
      }
      const approval_ref_hash = await sha256Hex(body.approval_ref);
      const key = 'approval:' + approval_ref_hash;
      const approval = await this.state.storage.get(key);
      if (!approval || approval.owner !== runtime.owner || approval.runtime_id !== runtime.runtime_id) {
        throw fail('LOCAL_RUNTIME_APPROVAL_NOT_FOUND', 404);
      }
      if (approval.status !== 'pending') throw fail('LOCAL_RUNTIME_APPROVAL_ALREADY_USED', 409);
      if (approval.expires_at <= Date.now()) throw fail('LOCAL_RUNTIME_APPROVAL_EXPIRED', 409);
      const approved = { ...approval, status: 'approved', approved_at: new Date().toISOString() };
      await this.state.storage.put(key, approved);
      const event_id = await this.appendEvent('local_runtime.task_approved', {
        actor: 'owner', account_id: approval.account_id, model: approval.model,
        approval_ref_hash, request_fingerprint: approval.request_fingerprint
      });
      return json(200, {
        ok: true, approval_ref_hash, request_fingerprint: approval.request_fingerprint,
        expires_at: approval.expires_at, event_id
      });
    });
  }

  async enqueue(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      const request = this.validateBoundTaskRequest(runtime, body);
      if (!UUID_RE.test(String(body.task_id || '')) || !Number.isInteger(body.expires_at) ||
          body.expires_at <= Date.now() || body.expires_at > Date.now() + 10 * 60 * 1000) {
        throw fail('LOCAL_RUNTIME_TASK_ENVELOPE_INVALID');
      }
      if (typeof body.approval_ref !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(body.approval_ref)) {
        throw fail('LOCAL_RUNTIME_APPROVAL_REQUIRED', 403);
      }
      const approval_ref_hash = await sha256Hex(body.approval_ref);
      const request_fingerprint = await this.taskFingerprint({ ...body, request });
      const key = 'task:' + body.task_id;
      const existing = await this.state.storage.get(key);
      if (existing) {
        if (existing.runtime_id === body.runtime_id && existing.account_id === body.account_id &&
            existing.request_fingerprint === request_fingerprint && existing.approval_ref_hash === approval_ref_hash) {
          return json(200, { ok: true, task: safeTaskView(existing), idempotent: true });
        }
        throw fail('LOCAL_RUNTIME_TASK_ID_CONFLICT', 409);
      }
      const approvalKey = 'approval:' + approval_ref_hash;
      const approval = await this.state.storage.get(approvalKey);
      if (!approval || approval.owner !== runtime.owner || approval.runtime_id !== runtime.runtime_id) {
        throw fail('LOCAL_RUNTIME_APPROVAL_NOT_FOUND', 404);
      }
      if (approval.status !== 'approved') throw fail('LOCAL_RUNTIME_APPROVAL_REQUIRED', 403);
      if (approval.expires_at <= Date.now()) throw fail('LOCAL_RUNTIME_APPROVAL_EXPIRED', 409);
      if (approval.account_id !== body.account_id || approval.provider !== body.provider ||
          approval.model !== body.model || approval.request_fingerprint !== request_fingerprint) {
        throw fail('LOCAL_RUNTIME_APPROVAL_BINDING_MISMATCH', 403);
      }
      const tasks = await this.state.storage.list({ prefix: 'task:' });
      if (tasks.size >= 100) throw fail('LOCAL_RUNTIME_QUEUE_FULL', 429);
      const now = Date.now();
      const consent_id = crypto.randomUUID();
      const task = {
        task_id: body.task_id,
        runtime_id: runtime.runtime_id,
        owner: runtime.owner,
        account_id: body.account_id,
        provider: body.provider,
        model: body.model,
        request,
        request_fingerprint,
        approval_ref_hash,
        consent_id,
        consent_expires_at: Math.min(now + 5 * 60 * 1000, body.expires_at),
        created_at: new Date(now).toISOString(),
        expires_at: body.expires_at,
        status: 'pending',
        lease_token: null,
        lease_expires_at: null,
        result: null,
        error_code: null
      };
      await this.state.storage.put(approvalKey, {
        ...approval, status: 'consumed', consumed_at: new Date(now).toISOString(), task_id: task.task_id
      });
      await this.state.storage.put(key, task);
      const event_id = await this.appendEvent('local_runtime.task_enqueued', {
        actor: 'owner', task_id: task.task_id, account_id: task.account_id,
        model: task.model, approval_ref_hash, request_fingerprint
      });
      task.event_id = event_id;
      await this.state.storage.put(key, task);
      return json(202, { ok: true, task: safeTaskView(task), event_id });
    });
  }

  async claim(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      if (!runtime || runtime.status !== 'active' || runtime.runtime_id !== body.runtime_id) throw fail('LOCAL_RUNTIME_NOT_ACTIVE', 403);
      const now = Date.now();
      const tasks = await this.state.storage.list({ prefix: 'task:' });
      const ordered = [...tasks.entries()].sort((a, b) => String(a[1].created_at).localeCompare(String(b[1].created_at)));
      for (const [key, task] of ordered) {
        if ((task.status === 'pending' || task.status === 'leased') && task.expires_at <= now) {
          await this.state.storage.put(key, { ...task, status: 'expired', lease_token: null, lease_expires_at: null });
          await this.appendEvent('local_runtime.task_expired', { actor: 'runtime', task_id: task.task_id, account_id: task.account_id });
          continue;
        }
        if (task.status === 'leased' && task.lease_expires_at <= now) {
          await this.state.storage.put(key, { ...task, status: 'pending', lease_token: null, lease_expires_at: null });
          await this.appendEvent('local_runtime.task_lease_expired', {
            actor: 'runtime', task_id: task.task_id, account_id: task.account_id
          });
          task.status = 'pending';
        }
        if (task.status !== 'pending' || task.runtime_id !== runtime.runtime_id) continue;
        if (task.consent_expires_at <= now) {
          await this.state.storage.put(key, { ...task, status: 'expired', error_code: 'LOCAL_CONSENT_EXPIRED' });
          await this.appendEvent('local_runtime.task_expired', {
            actor: 'runtime', task_id: task.task_id, account_id: task.account_id, code: 'LOCAL_CONSENT_EXPIRED'
          });
          continue;
        }
        const lease_token = b64url(crypto.getRandomValues(new Uint8Array(24)));
        const leased = {
          ...task, status: 'leased', lease_token,
          lease_expires_at: Math.min(now + 120000, task.expires_at),
          claimed_at: new Date(now).toISOString()
        };
        await this.state.storage.put(key, leased);
        const event_id = await this.appendEvent('local_runtime.task_claimed', { actor: 'runtime', task_id: task.task_id, account_id: task.account_id });
        return json(200, { ok: true, task: {
          task_id: leased.task_id, runtime_id: leased.runtime_id, account_id: leased.account_id,
          provider: leased.provider, model: leased.model, request: leased.request,
          consent_id: leased.consent_id, consent_expires_at: leased.consent_expires_at,
          expires_at: leased.expires_at, lease_token, lease_expires_at: leased.lease_expires_at,
          event_id
        } });
      }
      await this.state.storage.put('runtime', { ...runtime, last_seen_at: new Date(now).toISOString() });
      return json(200, { ok: true, task: null });
    });
  }

  async ack(body) {
    return this.runSerialized(async () => {
      const runtime = await this.state.storage.get('runtime');
      if (!runtime || runtime.status !== 'active' || runtime.runtime_id !== body.runtime_id) throw fail('LOCAL_RUNTIME_NOT_ACTIVE', 403);
      const key = 'task:' + String(body.task_id || '');
      const task = await this.state.storage.get(key);
      if (!task || task.runtime_id !== runtime.runtime_id) throw fail('LOCAL_RUNTIME_TASK_NOT_FOUND', 404);
      if (!['completed', 'failed', 'rejected'].includes(body.outcome)) throw fail('LOCAL_RUNTIME_TASK_OUTCOME_INVALID');
      const ackFingerprint = await sha256Hex(JSON.stringify({
        runtime_id: body.runtime_id, task_id: body.task_id, account_id: body.account_id,
        lease_token: body.lease_token, outcome: body.outcome,
        result: body.outcome === 'completed' ? body.result : null,
        error_code: body.outcome === 'completed' ? null : body.error_code || null
      }));
      if (['completed', 'failed', 'rejected'].includes(task.status)) {
        if (task.ack_fingerprint === ackFingerprint) {
          return json(200, { ok: true, task: safeTaskView(task), event_id: task.event_id || null, idempotent: true });
        }
        throw fail('LOCAL_RUNTIME_TASK_LEASE_INVALID', 409);
      }
      if (task.status !== 'leased' || task.lease_expires_at <= Date.now() || task.expires_at <= Date.now() ||
          task.consent_expires_at <= Date.now() || typeof body.lease_token !== 'string' || body.lease_token !== task.lease_token ||
          body.account_id !== task.account_id) throw fail('LOCAL_RUNTIME_TASK_LEASE_INVALID', 409);
      let result = null, error_code = null;
      if (body.outcome === 'completed') {
        if (!body.result || typeof body.result.text !== 'string' || body.result.text.length > 200000) throw fail('LOCAL_RUNTIME_TASK_RESULT_INVALID');
        const usage = body.result.usage && typeof body.result.usage === 'object' ? body.result.usage : {};
        result = { text: body.result.text, usage: {
          input_tokens: Number.isSafeInteger(usage.input_tokens) && usage.input_tokens >= 0 ? usage.input_tokens : null,
          output_tokens: Number.isSafeInteger(usage.output_tokens) && usage.output_tokens >= 0 ? usage.output_tokens : null,
          total_tokens: Number.isSafeInteger(usage.total_tokens) && usage.total_tokens >= 0 ? usage.total_tokens : null
        } };
      } else {
        error_code = /^[A-Z0-9_]{1,96}$/.test(String(body.error_code || '')) ? body.error_code : 'LOCAL_RUNTIME_TASK_FAILED';
      }
      const updated = {
        ...task, status: body.outcome, result, error_code, ack_fingerprint: ackFingerprint,
        lease_token: null, lease_expires_at: null, completed_at: new Date().toISOString()
      };
      await this.state.storage.put(key, updated);
      const event_id = await this.appendEvent('local_runtime.task_' + body.outcome, {
        actor: 'runtime', task_id: task.task_id, account_id: task.account_id, code: error_code
      });
      updated.event_id = event_id;
      await this.state.storage.put(key, updated);
      return json(200, { ok: true, task: safeTaskView(updated), event_id });
    });
  }

  async cancel(body) {
    return this.runSerialized(async () => {
      const task = await this.state.storage.get('task:' + String(body.task_id || ''));
      if (!task || task.owner !== body.owner) throw fail('LOCAL_RUNTIME_TASK_NOT_FOUND', 404);
      if (['completed', 'failed', 'rejected', 'expired', 'cancelled'].includes(task.status)) return json(200, { ok: true, task: safeTaskView(task), idempotent: true });
      const updated = { ...task, status: 'cancelled', lease_token: null, lease_expires_at: null, cancelled_at: new Date().toISOString() };
      await this.state.storage.put('task:' + task.task_id, updated);
      const event_id = await this.appendEvent('local_runtime.task_cancelled', { actor: 'owner', task_id: task.task_id, account_id: task.account_id });
      updated.event_id = event_id;
      await this.state.storage.put('task:' + task.task_id, updated);
      return json(200, { ok: true, task: safeTaskView(updated), event_id });
    });
  }

  async taskStatus(body) {
    const task = await this.state.storage.get('task:' + String(body.task_id || ''));
    if (!task || task.owner !== body.owner) throw fail('LOCAL_RUNTIME_TASK_NOT_FOUND', 404);
    return json(200, { ok: true, task: safeTaskView(task) });
  }

  async eventsList(body) {
    const runtime = await this.state.storage.get('runtime');
    if (!runtime || runtime.owner !== body.owner) throw fail('LOCAL_RUNTIME_OWNER_MISMATCH', 403);
    const rows = await this.state.storage.list({ prefix: 'event:', limit: 200 });
    return json(200, { ok: true, events: [...rows.values()].sort((a, b) => a.at.localeCompare(b.at)) });
  }
}

async function parseBody(request) {
  try { return await request.json(); } catch { throw fail('INVALID_JSON'); }
}
function namespace(env) {
  if (!env || !env.LOCAL_RUNTIME_TASKS || typeof env.LOCAL_RUNTIME_TASKS.idFromName !== 'function') {
    throw fail('LOCAL_RUNTIME_BRIDGE_UNAVAILABLE', 503);
  }
  return env.LOCAL_RUNTIME_TASKS;
}
async function callDo(stub, path, body) {
  const response = await stub.fetch('https://local-runtime.internal' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.ok !== true) throw fail(result && result.code || 'LOCAL_RUNTIME_DO_FAILED', response.status || 502);
  return result;
}
async function authenticateRuntime(request, url, body, env, rawBody) {
  const runtimeId = String(request.headers.get('x-local-runtime-id') || '');
  const timestamp = String(request.headers.get('x-local-runtime-timestamp') || '');
  const nonce = String(request.headers.get('x-local-runtime-nonce') || '');
  const signature = String(request.headers.get('x-local-runtime-signature') || '');
  if (!runtimeId || runtimeId !== body.runtime_id || !/^\d{13}$/.test(timestamp) ||
      Math.abs(Date.now() - Number(timestamp)) > 60000 || !/^[A-Za-z0-9_-]{20,64}$/.test(nonce) ||
      !signature) throw fail('LOCAL_RUNTIME_AUTH_INVALID', 401);
  const ns = namespace(env);
  let id;
  try { id = ns.idFromString(runtimeId); } catch { throw fail('LOCAL_RUNTIME_ID_INVALID', 401); }
  const stub = ns.get(id);
  const { runtime } = await callDo(stub, '/auth/runtime', { runtime_id: runtimeId });
  const canonical = [request.method.toUpperCase(), url.pathname, timestamp, nonce, await sha256Hex(rawBody)].join('\n');
  const key = await crypto.subtle.importKey('jwk', runtime.public_key_jwk, { name: 'Ed25519' }, false, ['verify']);
  const valid = await crypto.subtle.verify({ name: 'Ed25519' }, key, decodeB64url(signature), encoder.encode(canonical));
  if (!valid) throw fail('LOCAL_RUNTIME_SIGNATURE_INVALID', 401);
  await callDo(stub, '/auth/nonce', { nonce });
  return { stub, runtime };
}

export async function handleLocalRuntimeRoute(request, env, url, authUser) {
  const path = url.pathname;
  if (!path.startsWith('/api/local-runtime/')) return null;
  let ns;
  try { ns = namespace(env); } catch (error) { return json(error.status || 503, { ok: false, code: error.code }); }

  try {
    if (path === '/api/local-runtime/pair/start' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const code = b64url(crypto.getRandomValues(new Uint8Array(24)));
      const expires_at = Date.now() + 5 * 60 * 1000;
      const id = ns.idFromName('pair:' + await sha256Hex(code));
      const result = await callDo(ns.get(id), '/pair/start', { owner, expires_at });
      return json(200, { ok: true, pairing_code: code, expires_at, event_id: result.event_id });
    }

    if (path === '/api/local-runtime/pair/complete' && request.method === 'POST') {
      const body = await parseBody(request);
      const code = String(body.pairing_code || '');
      if (!/^[A-Za-z0-9_-]{30,40}$/.test(code)) return json(400, { ok: false, code: 'LOCAL_RUNTIME_PAIRING_CODE_INVALID' });
      const id = ns.idFromName('pair:' + await sha256Hex(code));
      const result = await callDo(ns.get(id), '/pair/complete', {
        host_id: body.host_id, public_key_jwk: body.public_key_jwk,
        device_label: body.device_label, accounts: body.accounts
      });
      return json(200, result);
    }

    if (path === '/api/local-runtime/status' && request.method === 'GET') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const runtimeId = String(url.searchParams.get('runtime_id') || '');
      let id;
      try { id = ns.idFromString(runtimeId); } catch { return json(400, { ok: false, code: 'LOCAL_RUNTIME_ID_INVALID' }); }
      return json(200, await callDo(ns.get(id), '/runtime/status', { owner }));
    }

    if (path === '/api/local-runtime/pair/cancel' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      const code = String(body.pairing_code || '');
      if (!/^[A-Za-z0-9_-]{30,40}$/.test(code)) return json(400, { ok: false, code: 'LOCAL_RUNTIME_PAIRING_CODE_INVALID' });
      const id = ns.idFromName('pair:' + await sha256Hex(code));
      return json(200, await callDo(ns.get(id), '/pair/cancel', { owner }));
    }

    if (path === '/api/local-runtime/revoke' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      const id = ns.idFromString(String(body.runtime_id || ''));
      return json(200, await callDo(ns.get(id), '/runtime/revoke', { owner }));
    }

    if (path === '/api/local-runtime/tasks/prepare' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      const runtimeId = String(body.runtime_id || '');
      let id;
      try { id = ns.idFromString(runtimeId); } catch { return json(400, { ok: false, code: 'LOCAL_RUNTIME_ID_INVALID' }); }
      const result = await callDo(ns.get(id), '/tasks/prepare', {
        owner, runtime_id: runtimeId, account_id: body.account_id,
        provider: body.provider, model: body.model, request: body.request
      });
      return json(201, result);
    }

    if (path === '/api/local-runtime/tasks/approve' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      const runtimeId = String(body.runtime_id || '');
      let id;
      try { id = ns.idFromString(runtimeId); } catch { return json(400, { ok: false, code: 'LOCAL_RUNTIME_ID_INVALID' }); }
      const result = await callDo(ns.get(id), '/tasks/approve', {
        owner, runtime_id: runtimeId, approval_ref: body.approval_ref
      });
      return json(200, result);
    }

    if (path === '/api/local-runtime/tasks/enqueue' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      if (typeof body.approval_ref !== 'string' || !body.approval_ref) {
        return json(403, { ok: false, code: 'LOCAL_RUNTIME_APPROVAL_REQUIRED' });
      }
      const runtimeId = String(body.runtime_id || '');
      let id;
      try { id = ns.idFromString(runtimeId); } catch { return json(400, { ok: false, code: 'LOCAL_RUNTIME_ID_INVALID' }); }
      const now = Date.now();
      const result = await callDo(ns.get(id), '/tasks/enqueue', {
        owner, runtime_id: runtimeId, task_id: crypto.randomUUID(),
        account_id: body.account_id, provider: body.provider, model: body.model,
        request: body.request, approval_ref: body.approval_ref,
        expires_at: now + 10 * 60 * 1000
      });
      return json(202, { ok: true, task: result.task, event_id: result.event_id });
    }

    if (path === '/api/local-runtime/tasks/status' && request.method === 'GET') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const runtimeId = String(url.searchParams.get('runtime_id') || '');
      const taskId = String(url.searchParams.get('task_id') || '');
      const id = ns.idFromString(runtimeId);
      return json(200, await callDo(ns.get(id), '/tasks/status', { owner, task_id: taskId }));
    }

    if (path === '/api/local-runtime/tasks/cancel' && request.method === 'POST') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const body = await parseBody(request);
      const id = ns.idFromString(String(body.runtime_id || ''));
      return json(200, await callDo(ns.get(id), '/tasks/cancel', { owner, task_id: body.task_id }));
    }

    if (path === '/api/local-runtime/tasks/claim' && request.method === 'POST') {
      const rawBody = await request.clone().text();
      const body = await parseBody(request);
      const { stub } = await authenticateRuntime(request, url, body, env, rawBody);
      return json(200, await callDo(stub, '/tasks/claim', { runtime_id: body.runtime_id }));
    }

    if (path === '/api/local-runtime/tasks/ack' && request.method === 'POST') {
      const rawBody = await request.clone().text();
      const body = await parseBody(request);
      const { stub } = await authenticateRuntime(request, url, body, env, rawBody);
      return json(200, await callDo(stub, '/tasks/ack', body));
    }

    if (path === '/api/local-runtime/events' && request.method === 'GET') {
      const owner = await authUser(request, env, url);
      if (!owner) return json(401, { ok: false, code: 'AUTH_REQUIRED' });
      const runtimeId = String(url.searchParams.get('runtime_id') || '');
      const id = ns.idFromString(runtimeId);
      return json(200, await callDo(ns.get(id), '/events/list', { owner }));
    }
    return json(404, { ok: false, code: 'LOCAL_RUNTIME_ROUTE_NOT_FOUND' });
  } catch (error) {
    return json(error.status || 500, { ok: false, code: error.code || 'LOCAL_RUNTIME_BRIDGE_FAILED' });
  }
}
