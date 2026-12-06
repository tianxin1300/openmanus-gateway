'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const { constants } = require('node:fs');
const { AsyncLocalStorage } = require('node:async_hooks');
const path = require('node:path');

const FORMAT_VERSION = 1;
const SCRYPT = Object.freeze({ N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const PROVIDER_AUTH = Object.freeze({
  openai: new Set(['openai_chatgpt_siwc']),
  google: new Set(['google_vertex_ai_adc'])
});
const OPENAI_IDENTITY_SCOPES = new Set(['openid', 'profile', 'email']);
const OPENAI_PLAN_SCOPES = new Set(['chatgpt.tokens.use.direct', 'resource.invoke', 'offline_access']);
const MAX_VAULT_BYTES = 1024 * 1024;
const MAX_CREDENTIALS = 100;

function fail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function requirePassphrase(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 1024) {
    throw fail('LOCAL_VAULT_PASSPHRASE_INVALID');
  }
  return value;
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(requirePassphrase(passphrase), salt, 32, SCRYPT);
}

function decodeBase64(value, expectedBytes, code) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw fail(code);
  const decoded = Buffer.from(value, 'base64');
  if (decoded.length !== expectedBytes || decoded.toString('base64') !== value) throw fail(code);
  return decoded;
}

function validateCredential(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('LOCAL_CREDENTIAL_INVALID');
  const allowed = new Set(['id', 'provider', 'auth_mode', 'subject', 'scopes', 'access_token', 'refresh_token', 'expires_at', 'client_id', 'id_token', 'ext_agent_host_id', 'issuer', 'email', 'token_type']);
  if (Object.keys(input).some(key => !allowed.has(key))) throw fail('LOCAL_CREDENTIAL_FIELD_UNSUPPORTED');
  const id = String(input.id || '');
  const provider = String(input.provider || '').toLowerCase();
  const authMode = String(input.auth_mode || '');
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw fail('LOCAL_CREDENTIAL_ID_INVALID');
  if (!PROVIDER_AUTH[provider] || !PROVIDER_AUTH[provider].has(authMode)) throw fail('LOCAL_AUTH_MODE_UNSUPPORTED');
  if (typeof input.access_token !== 'string' || input.access_token.length < 16 || input.access_token.length > 16384) {
    throw fail('LOCAL_ACCESS_TOKEN_INVALID');
  }
  if (input.refresh_token != null && (typeof input.refresh_token !== 'string' || input.refresh_token.length < 16 || input.refresh_token.length > 16384)) {
    throw fail('LOCAL_REFRESH_TOKEN_INVALID');
  }
  if (!Array.isArray(input.scopes) || input.scopes.length > 32 ||
      input.scopes.some(scope => typeof scope !== 'string' || !scope || scope.length > 256) ||
      new Set(input.scopes).size !== input.scopes.length) throw fail('LOCAL_SCOPES_INVALID');

  let siwcMetadata = {};
  if (provider === 'openai') {
    const scopes = new Set(input.scopes);
    if (!scopes.has('openid')) throw fail('SIWC_IDENTITY_SCOPE_REQUIRED');
    const hasPlanScope = [...OPENAI_PLAN_SCOPES].some(scope => scopes.has(scope));
    if (hasPlanScope && [...OPENAI_PLAN_SCOPES].some(scope => !scopes.has(scope))) throw fail('SIWC_PLAN_SCOPES_INCOMPLETE');
    if (hasPlanScope && !input.refresh_token) throw fail('SIWC_REFRESH_TOKEN_REQUIRED');
    if ([...scopes].some(scope => !OPENAI_IDENTITY_SCOPES.has(scope) && !OPENAI_PLAN_SCOPES.has(scope))) {
      throw fail('SIWC_SCOPE_UNSUPPORTED');
    }
    const clientId = String(input.client_id || '');
    const idToken = String(input.id_token || '');
    const hostId = String(input.ext_agent_host_id || '');
    if (!/^oaiapp_[A-Za-z0-9_-]{8,160}$/.test(clientId)) throw fail('SIWC_ISSUED_CLIENT_ID_REQUIRED');
    if (idToken.length < 100 || idToken.length > 32768 || idToken.split('.').length !== 3) throw fail('SIWC_ID_TOKEN_INVALID');
    if (!/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(hostId)) throw fail('SIWC_HOST_ID_INVALID');
    if (input.issuer !== 'https://auth.openai.com') throw fail('SIWC_ISSUER_INVALID');
    if (input.token_type !== 'Bearer') throw fail('SIWC_TOKEN_TYPE_INVALID');
    if (typeof input.subject !== 'string' || !input.subject || input.subject.length > 256) throw fail('SIWC_SUBJECT_REQUIRED');
    if (input.email != null && (typeof input.email !== 'string' || input.email.length > 320)) throw fail('SIWC_EMAIL_INVALID');
    siwcMetadata = {
      client_id: clientId, id_token: idToken, ext_agent_host_id: hostId,
      issuer: input.issuer, email: input.email || null, token_type: input.token_type
    };
  }
  if (provider === 'google' && !input.scopes.includes('https://www.googleapis.com/auth/cloud-platform')) {
    throw fail('VERTEX_ADC_CLOUD_PLATFORM_SCOPE_REQUIRED');
  }
  if (provider === 'google' && ['client_id', 'id_token', 'ext_agent_host_id', 'issuer', 'email', 'token_type'].some(key => input[key] != null)) {
    throw fail('VERTEX_ADC_SIWC_FIELD_UNSUPPORTED');
  }

  let expiresAt = null;
  if (input.expires_at != null) {
    const time = Date.parse(input.expires_at);
    if (!Number.isFinite(time)) throw fail('LOCAL_EXPIRY_INVALID');
    expiresAt = new Date(time).toISOString();
  }
  const subject = input.subject == null ? null : String(input.subject).slice(0, 256);
  return {
    id, provider, auth_mode: authMode, subject,
    scopes: [...input.scopes].sort(),
    access_token: input.access_token,
    refresh_token: input.refresh_token || null,
    expires_at: expiresAt,
    ...siwcMetadata
  };
}

function validateRuntimeIdentity(value) {
  if (value == null) return null;
  const publicKey = value.public_key_jwk;
  const privateKey = value.private_key_jwk;
  if (!publicKey || !privateKey || publicKey.kty !== 'OKP' || privateKey.kty !== 'OKP' ||
      publicKey.crv !== 'Ed25519' || privateKey.crv !== 'Ed25519' ||
      typeof publicKey.x !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(publicKey.x) ||
      typeof privateKey.x !== 'string' || privateKey.x !== publicKey.x ||
      typeof privateKey.d !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(privateKey.d) ||
      Object.prototype.hasOwnProperty.call(publicKey, 'd')) {
    throw fail('LOCAL_RUNTIME_IDENTITY_INVALID');
  }
  try {
    const key = crypto.createPrivateKey({ key: privateKey, format: 'jwk' });
    const derived = crypto.createPublicKey(key).export({ format: 'jwk' });
    if (derived.x !== publicKey.x) throw fail('LOCAL_RUNTIME_IDENTITY_INVALID');
  } catch {
    throw fail('LOCAL_RUNTIME_IDENTITY_INVALID');
  }
  const runtimeId = value.runtime_id == null ? null : String(value.runtime_id);
  if (runtimeId != null && !/^[A-Za-z0-9_-]{16,128}$/.test(runtimeId)) {
    throw fail('LOCAL_RUNTIME_IDENTITY_INVALID');
  }
  let gatewayUrl = null;
  if (value.gateway_url != null) {
    let parsed;
    try { parsed = new URL(String(value.gateway_url)); } catch { throw fail('LOCAL_RUNTIME_GATEWAY_URL_INVALID'); }
    const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === '::1' || parsed.hostname === 'localhost';
    if ((parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) ||
        parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
      throw fail('LOCAL_RUNTIME_GATEWAY_URL_INVALID');
    }
    gatewayUrl = parsed.origin;
  }
  if ((runtimeId == null) !== (gatewayUrl == null)) throw fail('LOCAL_RUNTIME_REGISTRATION_INCOMPLETE');
  const deviceLabel = String(value.device_label || 'Local Runtime').trim().slice(0, 80);
  let pendingAck = null;
  if (value.pending_ack != null) {
    const body = value.pending_ack.body;
    if (!runtimeId || !body || body.runtime_id !== runtimeId ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(body.task_id || '')) ||
        typeof body.lease_token !== 'string' || body.lease_token.length < 20 || body.lease_token.length > 128 ||
        typeof body.account_id !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(body.account_id) ||
        !['completed', 'failed', 'rejected'].includes(body.outcome)) {
      throw fail('LOCAL_RUNTIME_PENDING_ACK_INVALID');
    }
    if (body.outcome === 'completed' && (!body.result || typeof body.result.text !== 'string' || body.result.text.length > 200000)) {
      throw fail('LOCAL_RUNTIME_PENDING_ACK_INVALID');
    }
    if (body.outcome !== 'completed' && !/^[A-Z0-9_]{1,96}$/.test(String(body.error_code || ''))) {
      throw fail('LOCAL_RUNTIME_PENDING_ACK_INVALID');
    }
    const createdAt = Date.parse(value.pending_ack.created_at);
    if (!Number.isFinite(createdAt)) throw fail('LOCAL_RUNTIME_PENDING_ACK_INVALID');
    pendingAck = { body: structuredClone(body), created_at: new Date(createdAt).toISOString() };
  }
  return {
    public_key_jwk: { kty: 'OKP', crv: 'Ed25519', x: publicKey.x },
    private_key_jwk: { kty: 'OKP', crv: 'Ed25519', x: privateKey.x, d: privateKey.d },
    runtime_id: runtimeId,
    gateway_url: gatewayUrl,
    device_label: deviceLabel,
    pending_ack: pendingAck
  };
}

function publicCredential(record) {
  return {
    id: record.id,
    provider: record.provider,
    auth_mode: record.auth_mode,
    subject: record.subject,
    email: record.email || null,
    client_id: record.client_id || null,
    ext_agent_host_id: record.ext_agent_host_id || null,
    issuer: record.issuer || null,
    token_type: record.token_type || null,
    status: record.status || 'connected',
    scopes: [...record.scopes],
    expires_at: record.expires_at,
    created_at: record.created_at,
    updated_at: record.updated_at
  };
}

function encryptDocument(document, key, salt) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from('openmanus-provider-local-vault:v1', 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(document), 'utf8'), cipher.final()]);
  return {
    version: FORMAT_VERSION,
    kdf: 'scrypt-32768-8-1',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64')
  };
}

function decryptDocument(envelope, key) {
  if (!envelope || envelope.version !== FORMAT_VERSION || envelope.kdf !== 'scrypt-32768-8-1' ||
      envelope.cipher !== 'aes-256-gcm') throw fail('LOCAL_VAULT_FORMAT_UNSUPPORTED');
  const iv = decodeBase64(envelope.iv, 12, 'LOCAL_VAULT_ENVELOPE_INVALID');
  const tag = decodeBase64(envelope.tag, 16, 'LOCAL_VAULT_ENVELOPE_INVALID');
  if (typeof envelope.ciphertext !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.ciphertext)) {
    throw fail('LOCAL_VAULT_ENVELOPE_INVALID');
  }
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from('openmanus-provider-local-vault:v1', 'utf8'));
  decipher.setAuthTag(tag);
  let plaintext;
  try {
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const document = JSON.parse(plaintext.toString('utf8'));
    if (!document || document.schema_version !== FORMAT_VERSION || !document.credentials ||
        typeof document.credentials !== 'object' || Array.isArray(document.credentials)) {
      throw fail('LOCAL_VAULT_DOCUMENT_INVALID');
    }
    if (!Object.hasOwn(document, 'runtime_identity')) document.runtime_identity = null;
    document.runtime_identity = validateRuntimeIdentity(document.runtime_identity);
    return document;
  } finally {
    if (plaintext) plaintext.fill(0);
  }
}

async function ensurePrivateDirectory(directory) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw fail('LOCAL_VAULT_DIRECTORY_UNSAFE');
  const realDirectory = await fs.realpath(directory);
  if (realDirectory !== directory) throw fail('LOCAL_VAULT_DIRECTORY_UNSAFE');
  if (process.platform !== 'win32') {
    await fs.chmod(directory, 0o700);
    const secured = await fs.stat(directory);
    if ((secured.mode & 0o077) !== 0) throw fail('LOCAL_VAULT_DIRECTORY_PERMISSIONS');
  }
}

async function readPrivateFile(filePath) {
  let before;
  try { before = await fs.lstat(filePath); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (!before.isFile() || before.isSymbolicLink()) throw fail('LOCAL_VAULT_FILE_UNSAFE');
  if (before.size > MAX_VAULT_BYTES) throw fail('LOCAL_VAULT_FILE_TOO_LARGE');
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW || 0);
  const handle = await fs.open(filePath, flags);
  try {
    const after = await handle.stat();
    if (!after.isFile() || after.ino !== before.ino || after.dev !== before.dev) throw fail('LOCAL_VAULT_FILE_RACE');
    if (process.platform !== 'win32' && (after.mode & 0o077) !== 0) throw fail('LOCAL_VAULT_FILE_PERMISSIONS');
    return await handle.readFile('utf8');
  } finally {
    await handle.close();
  }
}

async function atomicPrivateWrite(directory, filePath, contents) {
  const temporary = path.join(directory, '.vault-' + process.pid + '-' + crypto.randomBytes(8).toString('hex') + '.tmp');
  let handle;
  try {
    handle = await fs.open(temporary, 'wx', 0o600);
    await handle.writeFile(contents, 'utf8');
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(temporary, filePath);
    if (process.platform !== 'win32') await fs.chmod(filePath, 0o600);
    const dirHandle = await fs.open(directory, constants.O_RDONLY);
    try { await dirHandle.sync(); } finally { await dirHandle.close(); }
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await fs.unlink(temporary).catch(() => {});
    throw error;
  }
}

class ProviderLocalVault {
  constructor(directory) {
    this.directory = path.resolve(directory);
    this.filePath = path.join(this.directory, 'provider-credentials.v1.json');
    this.key = null;
    this.salt = null;
    this.document = null;
    this.closed = true;
    this.lockContext = new AsyncLocalStorage();
  }

  async unlock(passphrase) {
    if (!this.closed) this.close();
    await ensurePrivateDirectory(this.directory);
    const raw = await readPrivateFile(this.filePath);
    if (raw == null) {
      this.salt = crypto.randomBytes(16);
      this.key = deriveKey(passphrase, this.salt);
      this.document = { schema_version: FORMAT_VERSION, host_id: null, credentials: {}, runtime_identity: null };
    } else {
      let envelope;
      try { envelope = JSON.parse(raw); } catch { throw fail('LOCAL_VAULT_ENVELOPE_INVALID'); }
      this.salt = decodeBase64(envelope.salt, 16, 'LOCAL_VAULT_ENVELOPE_INVALID');
      const key = deriveKey(passphrase, this.salt);
      try { this.document = decryptDocument(envelope, key); if (!Object.hasOwn(this.document, 'host_id')) this.document.host_id = null; }
      catch (error) { key.fill(0); throw error.code ? error : fail('LOCAL_VAULT_UNLOCK_FAILED'); }
      this.key = key;
    }
    this.closed = false;
    return this;
  }

  assertUnlocked() {
    if (this.closed || !this.key || !this.document) throw fail('LOCAL_VAULT_LOCKED');
  }

  async getOrCreateHostId() {
    this.assertUnlocked();
    if (this.document.host_id) return this.document.host_id;
    return this.withVaultLock(async () => {
      if (this.document.host_id) return this.document.host_id;
      this.document.host_id = 'urn:uuid:' + crypto.randomUUID();
      try { await this.persist(); }
      catch (error) { this.document.host_id = null; throw error; }
      return this.document.host_id;
    });
  }

  async getOrCreateRuntimeIdentity() {
    this.assertUnlocked();
    if (this.document.runtime_identity) return structuredClone(this.document.runtime_identity);
    return this.withVaultLock(async () => {
      if (this.document.runtime_identity) return structuredClone(this.document.runtime_identity);
      const pair = crypto.generateKeyPairSync('ed25519');
      const identity = {
        public_key_jwk: pair.publicKey.export({ format: 'jwk' }),
        private_key_jwk: pair.privateKey.export({ format: 'jwk' }),
        runtime_id: null,
        gateway_url: null,
        device_label: 'Local Runtime'
      };
      this.document.runtime_identity = validateRuntimeIdentity(identity);
      try { await this.persist(); }
      catch (error) { this.document.runtime_identity = null; throw error; }
      return structuredClone(this.document.runtime_identity);
    });
  }

  getRuntimeIdentity() {
    this.assertUnlocked();
    return this.document.runtime_identity ? structuredClone(this.document.runtime_identity) : null;
  }

  async saveRuntimeRegistration({ runtimeId, gatewayUrl, deviceLabel } = {}) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
      if (!this.document.runtime_identity) throw fail('LOCAL_RUNTIME_IDENTITY_NOT_INITIALIZED');
      const previous = this.document.runtime_identity;
      this.document.runtime_identity = validateRuntimeIdentity({
        ...previous,
        runtime_id: runtimeId,
        gateway_url: gatewayUrl,
        device_label: deviceLabel || previous.device_label
      });
      try { await this.persist(); }
      catch (error) { this.document.runtime_identity = previous; throw error; }
      return {
        runtime_id: this.document.runtime_identity.runtime_id,
        gateway_url: this.document.runtime_identity.gateway_url,
        device_label: this.document.runtime_identity.device_label,
        public_key_jwk: { ...this.document.runtime_identity.public_key_jwk }
      };
    });
  }

  getPendingRuntimeAck() {
    this.assertUnlocked();
    const pending = this.document.runtime_identity && this.document.runtime_identity.pending_ack;
    return pending ? structuredClone(pending.body) : null;
  }

  async savePendingRuntimeAck(body) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
      const identity = this.document.runtime_identity;
      if (!identity || !identity.runtime_id) throw fail('LOCAL_RUNTIME_NOT_PAIRED');
      const previous = identity;
      const next = validateRuntimeIdentity({
        ...identity,
        pending_ack: { body: structuredClone(body), created_at: new Date().toISOString() }
      });
      this.document.runtime_identity = next;
      try { await this.persist(); }
      catch (error) {
        this.document.runtime_identity = previous;
        throw error;
      }
      return true;
    });
  }

  async clearPendingRuntimeAck(taskId) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
      const identity = this.document.runtime_identity;
      if (!identity || !identity.pending_ack) return false;
      if (identity.pending_ack.body.task_id !== taskId) throw fail('LOCAL_RUNTIME_PENDING_ACK_MISMATCH');
      const previous = identity.pending_ack;
      identity.pending_ack = null;
      try { await this.persist(); }
      catch (error) { identity.pending_ack = previous; throw error; }
      return true;
    });
  }

  async clearRuntimeRegistration() {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
      if (!this.document.runtime_identity) return false;
      if (this.document.runtime_identity.pending_ack) throw fail('LOCAL_RUNTIME_PENDING_ACK_EXISTS');
      const previous = this.document.runtime_identity;
      this.document.runtime_identity = { ...previous, runtime_id: null, gateway_url: null };
      try { await this.persist(); }
      catch (error) { this.document.runtime_identity = previous; throw error; }
      return true;
    });
  }

  async reload() {
    this.assertUnlocked();
    const raw = await readPrivateFile(this.filePath);
    if (raw == null) {
      if (this.document.host_id || this.document.runtime_identity || Object.keys(this.document.credentials || {}).length) throw fail('LOCAL_VAULT_FILE_MISSING');
      return false;
    }
    let envelope;
    try { envelope = JSON.parse(raw); } catch { throw fail('LOCAL_VAULT_ENVELOPE_INVALID'); }
    const next = decryptDocument(envelope, this.key);
    if (!Object.hasOwn(next, 'host_id')) next.host_id = null;
    if (!Object.hasOwn(next, 'runtime_identity')) next.runtime_identity = null;
    next.runtime_identity = validateRuntimeIdentity(next.runtime_identity);
    if (next.host_id != null && !/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(next.host_id)) {
      throw fail('LOCAL_VAULT_HOST_ID_INVALID');
    }
    if (this.document.host_id && next.host_id !== this.document.host_id) throw fail('LOCAL_VAULT_HOST_ID_CHANGED');
    this.document = next;
    return true;
  }

  async withVaultLock(operation, options = {}) {
    this.assertUnlocked();
    if (typeof operation !== 'function') throw fail('LOCAL_VAULT_LOCK_OPERATION_INVALID');
    if (this.lockContext.getStore() === this) return operation();
    const timeoutMs = options.timeoutMs == null ? 30000 : options.timeoutMs;
    const pollMs = options.pollMs == null ? 25 : options.pollMs;
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120000 ||
        !Number.isInteger(pollMs) || pollMs < 5 || pollMs > 1000) throw fail('LOCAL_VAULT_LOCK_OPTIONS_INVALID');
    const lockPath = path.join(this.directory, '.provider-vault-write.lock');
    const lockToken = crypto.randomBytes(16).toString('hex');
    const deadline = Date.now() + timeoutMs;
    let handle = null;
    let lockIdentity = null;

    while (!handle) {
      try {
        handle = await fs.open(lockPath, 'wx', 0o600);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        // Recover a stale lock only when it belongs to this same persisted host
        // and its owning process is definitely gone. Unknown owners fail closed.
        try {
          const raw = await readPrivateFile(lockPath);
          const owner = JSON.parse(raw || 'null');
          if (owner && owner.host_id === this.document.host_id && owner.host_name === os.hostname() &&
              Number.isInteger(owner.pid) && owner.pid > 0) {
            try { process.kill(owner.pid, 0); }
            catch (probeError) {
              if (probeError.code === 'ESRCH') await fs.unlink(lockPath).catch(unlinkError => {
                if (unlinkError.code !== 'ENOENT') throw unlinkError;
              });
            }
          }
        } catch (readError) {
          if (!(readError instanceof SyntaxError) && readError.code !== 'ENOENT' &&
              readError.code !== 'LOCAL_VAULT_FILE_UNSAFE' && readError.code !== 'LOCAL_VAULT_FILE_PERMISSIONS') throw readError;
        }
        if (Date.now() >= deadline) throw fail('LOCAL_VAULT_WRITE_LOCK_TIMEOUT');
        await new Promise(resolve => setTimeout(resolve, pollMs));
      }
    }

    try {
      return await this.lockContext.run(this, async () => {
      const lockStat = await handle.stat();
      lockIdentity = { dev: lockStat.dev, ino: lockStat.ino };
      await handle.writeFile(JSON.stringify({
        pid: process.pid,
        host_id: this.document.host_id,
        host_name: os.hostname(),
        token: lockToken,
        created_at: new Date().toISOString()
      }), 'utf8');
      await handle.sync();
      await this.reload();
      if (!this.document.host_id) {
        this.document.host_id = 'urn:uuid:' + crypto.randomUUID();
        await this.persist();
      }
      const ownerBytes = Buffer.from(JSON.stringify({
        pid: process.pid,
        host_id: this.document.host_id,
        host_name: os.hostname(),
        token: lockToken,
        created_at: new Date().toISOString()
      }), 'utf8');
      await handle.truncate(0);
      await handle.write(ownerBytes, 0, ownerBytes.length, 0);
      await handle.sync();
      return await operation();
      });
    } finally {
      if (handle) await handle.close().catch(() => {});
      if (lockIdentity) {
        try {
          const current = await fs.lstat(lockPath);
          if (current.isFile() && !current.isSymbolicLink() &&
              current.dev === lockIdentity.dev && current.ino === lockIdentity.ino) {
            await fs.unlink(lockPath);
          }
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
  }

  async withAccountLock(accountId, operation, options = {}) {
    if (typeof accountId !== 'string' || !accountId) throw fail('LOCAL_ACCOUNT_LOCK_ID_INVALID');
    return this.withVaultLock(operation, options);
  }

  async persist() {
    this.assertUnlocked();
    if (this.lockContext.getStore() !== this) throw fail('LOCAL_VAULT_WRITE_LOCK_REQUIRED');
    const envelope = encryptDocument(this.document, this.key, this.salt);
    await atomicPrivateWrite(this.directory, this.filePath, JSON.stringify(envelope) + '\n');
  }

  async put(input) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
    const record = validateCredential(input);
    if (record.provider === 'openai') {
      const hostId = await this.getOrCreateHostId();
      if (record.ext_agent_host_id !== hostId) throw fail('LOCAL_HOST_ID_MISMATCH');
    }
    const previous = this.document.credentials[record.id];
    if (previous && (
      previous.provider !== record.provider ||
      previous.auth_mode !== record.auth_mode ||
      previous.subject !== record.subject ||
      (previous.client_id || null) !== (record.client_id || null) ||
      (previous.ext_agent_host_id || null) !== (record.ext_agent_host_id || null)
    )) throw fail('LOCAL_CREDENTIAL_IDENTITY_IMMUTABLE');
    const now = new Date().toISOString();
    this.document.credentials[record.id] = {
      ...record,
      created_at: previous ? previous.created_at : now,
      updated_at: now,
      status: 'connected'
    };
    if (Object.keys(this.document.credentials).length > MAX_CREDENTIALS) {
      if (previous) this.document.credentials[record.id] = previous;
      else delete this.document.credentials[record.id];
      throw fail('LOCAL_VAULT_CREDENTIAL_LIMIT');
    }
    try { await this.persist(); }
    catch (error) {
      if (previous) this.document.credentials[record.id] = previous;
      else delete this.document.credentials[record.id];
      throw error;
    }
    return publicCredential(this.document.credentials[record.id]);
    });
  }

  get(id, options = {}) {
    this.assertUnlocked();
    const record = this.document.credentials[String(id)];
    if (!record) return null;
    if (record.status === 'reauth_required' && !options.allowDisconnected) throw fail('LOCAL_CREDENTIAL_REAUTH_REQUIRED');
    if (!options.allowExpired && record.expires_at && Date.parse(record.expires_at) <= Date.now()) throw fail('LOCAL_CREDENTIAL_EXPIRED');
    return { ...record, scopes: [...record.scopes] };
  }

  list() {
    this.assertUnlocked();
    return Object.values(this.document.credentials).map(publicCredential);
  }

  async clearTokens(id) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
    const key = String(id);
    const record = this.document.credentials[key];
    if (!record) return null;
    const previous = { ...record, scopes: [...record.scopes] };
    record.access_token = null;
    record.refresh_token = null;
    record.id_token = null;
    record.expires_at = null;
    record.status = 'reauth_required';
    record.updated_at = new Date().toISOString();
    try { await this.persist(); }
    catch (error) { this.document.credentials[key] = previous; throw error; }
    return publicCredential(record);
    });
  }

  async delete(id) {
    this.assertUnlocked();
    return this.withVaultLock(async () => {
    const key = String(id);
    const previous = this.document.credentials[key];
    if (!previous) return false;
    delete this.document.credentials[key];
    try { await this.persist(); }
    catch (error) { this.document.credentials[key] = previous; throw error; }
    return true;
    });
  }

  close() {
    if (this.key) this.key.fill(0);
    if (this.salt) this.salt.fill(0);
    if (this.document) {
      if (this.document.runtime_identity && this.document.runtime_identity.private_key_jwk) this.document.runtime_identity.private_key_jwk.d = '';
      for (const record of Object.values(this.document.credentials || {})) {
        if (record.access_token) record.access_token = '';
        if (record.refresh_token) record.refresh_token = '';
      }
    }
    this.key = null;
    this.salt = null;
    this.document = null;
    this.closed = true;
  }
}

module.exports = {
  ProviderLocalVault,
  validateCredential,
  publicCredential,
  deriveKey
};
