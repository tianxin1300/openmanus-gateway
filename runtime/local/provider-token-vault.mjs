import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import {
  mkdir,
  chmod,
  open,
  readFile,
  lstat,
  rename,
  unlink,
} from "node:fs/promises";
import path from "node:path";

const FORMAT = "openmanus-local-provider-vault";
const VERSION = 1;
const MAX_RECORD_BYTES = 64 * 1024;
const ID_RE = /^[a-zA-Z0-9._:-]{1,256}$/;
const PROVIDER_RE = /^[a-z][a-z0-9_-]{1,63}$/;
const KEY_VERSION_RE = /^[a-zA-Z0-9._-]{1,64}$/;

function invalid(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function validateContext(ownerId, provider, grantId) {
  if (typeof ownerId !== "string" || !ID_RE.test(ownerId)) throw invalid("VAULT_OWNER_INVALID");
  if (typeof provider !== "string" || !PROVIDER_RE.test(provider)) throw invalid("VAULT_PROVIDER_INVALID");
  if (typeof grantId !== "string" || !ID_RE.test(grantId)) throw invalid("VAULT_GRANT_INVALID");
}

function validateTokens(tokens) {
  if (!tokens || typeof tokens !== "object" || Array.isArray(tokens)) throw invalid("VAULT_TOKENS_INVALID");
  const allowed = new Set(["access_token", "refresh_token", "id_token", "token_type", "scope", "scopes", "expires_at", "issued_at"]);
  if (Object.keys(tokens).some((key) => !allowed.has(key))) throw invalid("VAULT_TOKEN_FIELD_UNSUPPORTED");
  for (const key of ["access_token", "refresh_token", "id_token", "token_type", "scope"]) {
    if (tokens[key] !== undefined && (typeof tokens[key] !== "string" || tokens[key].length > 16384)) {
      throw invalid("VAULT_TOKEN_FIELD_INVALID");
    }
  }
  for (const key of ["expires_at", "issued_at"]) {
    if (tokens[key] !== undefined && (!Number.isFinite(tokens[key]) || tokens[key] < 0)) {
      throw invalid("VAULT_TOKEN_TIME_INVALID");
    }
  }
  if (tokens.scopes !== undefined && (!Array.isArray(tokens.scopes) || tokens.scopes.length > 128 ||
      tokens.scopes.some((scope) => typeof scope !== "string" || scope.length > 256))) {
    throw invalid("VAULT_SCOPES_INVALID");
  }
  if (!tokens.access_token && !tokens.refresh_token) throw invalid("VAULT_TOKEN_MISSING");
  return tokens;
}

function recordId(ownerId, provider, grantId) {
  return createHash("sha256").update(ownerId).update("\0").update(provider).update("\0").update(grantId).digest("hex");
}

function aad(ownerId, provider, grantId, keyVersion) {
  return Buffer.from([FORMAT, VERSION, ownerId, provider, grantId, keyVersion].join("\0"), "utf8");
}

async function ensurePrivateDirectory(directory) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw invalid("VAULT_DIRECTORY_UNSAFE");
  if (process.platform !== "win32" && (stat.mode & 0o077) !== 0) {
    await chmod(directory, 0o700);
    const checked = await lstat(directory);
    if ((checked.mode & 0o077) !== 0) throw invalid("VAULT_DIRECTORY_PERMISSIONS");
  }
}

async function readSafeFile(file) {
  let stat;
  try { stat = await lstat(file); } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) throw invalid("VAULT_FILE_UNSAFE");
  if (stat.size > MAX_RECORD_BYTES) throw invalid("VAULT_RECORD_TOO_LARGE");
  if (process.platform !== "win32" && (stat.mode & 0o077) !== 0) throw invalid("VAULT_FILE_PERMISSIONS");
  return readFile(file);
}

export class LocalProviderTokenVault {
  constructor({ directory, keyProvider, resolveOwner }) {
    if (typeof directory !== "string" || !directory.trim()) throw invalid("VAULT_DIRECTORY_REQUIRED");
    if (typeof keyProvider !== "function") throw invalid("VAULT_KEY_PROVIDER_REQUIRED");
    if (typeof resolveOwner !== "function") throw invalid("VAULT_OWNER_RESOLVER_REQUIRED");
    this.directory = path.resolve(directory);
    this.keyProvider = keyProvider;
    this.resolveOwner = resolveOwner;
  }

  async #resolveOwner(principal) {
    let ownerId;
    try { ownerId = await this.resolveOwner(principal); }
    catch { throw invalid("VAULT_PRINCIPAL_UNAUTHORIZED"); }
    if (typeof ownerId !== "string" || !ID_RE.test(ownerId)) throw invalid("VAULT_PRINCIPAL_UNAUTHORIZED");
    return ownerId;
  }

  #rejectCallerOwner(input) {
    if (input && Object.prototype.hasOwnProperty.call(input, "ownerId")) {
      throw invalid("VAULT_OWNER_FIELD_FORBIDDEN");
    }
  }

  async #key(keyVersion) {
    const material = await this.keyProvider(keyVersion ? { keyVersion } : {});
    if (!material || typeof material !== "object" || typeof material.version !== "string" ||
        !KEY_VERSION_RE.test(material.version) || !(material.key instanceof Uint8Array) ||
        material.key.byteLength !== 32 || (keyVersion && material.version !== keyVersion)) {
      throw invalid("VAULT_KEY_UNAVAILABLE");
    }
    return { version: material.version, key: Buffer.from(material.key) };
  }

  #file(ownerId, provider, grantId) {
    return path.join(this.directory, recordId(ownerId, provider, grantId) + ".vault");
  }

  async put(input) {
    this.#rejectCallerOwner(input);
    const { principal, provider, grantId, tokens } = input || {};
    const ownerId = await this.#resolveOwner(principal);
    validateContext(ownerId, provider, grantId);
    validateTokens(tokens);
    await ensurePrivateDirectory(this.directory);
    const file = this.#file(ownerId, provider, grantId);
    const lock = file + ".lock";
    let lockHandle;
    try {
      lockHandle = await open(lock, "wx", 0o600);
    } catch (error) {
      if (error && error.code === "EEXIST") throw invalid("VAULT_BUSY");
      throw error;
    }
    const temp = file + "." + randomBytes(12).toString("hex") + ".tmp";
    try {
      const { version, key } = await this.#key();
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(aad(ownerId, provider, grantId, version));
      const plaintext = Buffer.from(JSON.stringify(tokens), "utf8");
      let ciphertext;
      try { ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]); }
      finally { plaintext.fill(0); key.fill(0); }
      const envelope = {
        format: FORMAT,
        version: VERSION,
        key_version: version,
        iv: iv.toString("base64"),
        tag: cipher.getAuthTag().toString("base64"),
        ciphertext: ciphertext.toString("base64"),
      };
      const bytes = Buffer.from(JSON.stringify(envelope), "utf8");
      if (bytes.length > MAX_RECORD_BYTES) throw invalid("VAULT_RECORD_TOO_LARGE");
      const handle = await open(temp, "wx", 0o600);
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temp, file);
      if (process.platform !== "win32") {
        const dirHandle = await open(this.directory, "r");
        try { await dirHandle.sync(); } finally { await dirHandle.close(); }
      }
      return { stored: true, ownerId, provider, grantId };
    } finally {
      try { await unlink(temp); } catch {}
      try { await lockHandle.close(); } catch {}
      try { await unlink(lock); } catch {}
    }
  }

  async get(input) {
    this.#rejectCallerOwner(input);
    const { principal, provider, grantId } = input || {};
    const ownerId = await this.#resolveOwner(principal);
    validateContext(ownerId, provider, grantId);
    await ensurePrivateDirectory(this.directory);
    const bytes = await readSafeFile(this.#file(ownerId, provider, grantId));
    if (!bytes) return null;
    let envelope;
    try { envelope = JSON.parse(bytes.toString("utf8")); } catch { throw invalid("VAULT_RECORD_INVALID"); }
    if (!envelope || envelope.format !== FORMAT || envelope.version !== VERSION ||
        typeof envelope.key_version !== "string" || !KEY_VERSION_RE.test(envelope.key_version)) {
      throw invalid("VAULT_RECORD_INVALID");
    }
    const decode = (value, length) => {
      if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw invalid("VAULT_RECORD_INVALID");
      const decoded = Buffer.from(value, "base64");
      if (decoded.length !== length) throw invalid("VAULT_RECORD_INVALID");
      return decoded;
    };
    const iv = decode(envelope.iv, 12);
    const tag = decode(envelope.tag, 16);
    if (typeof envelope.ciphertext !== "string") throw invalid("VAULT_RECORD_INVALID");
    const ciphertext = Buffer.from(envelope.ciphertext, "base64");
    if (!ciphertext.length || ciphertext.length > MAX_RECORD_BYTES) throw invalid("VAULT_RECORD_INVALID");
    const { key } = await this.#key(envelope.key_version);
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAAD(aad(ownerId, provider, grantId, envelope.key_version));
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      const tokens = JSON.parse(plaintext.toString("utf8"));
      plaintext.fill(0);
      key.fill(0);
      return { ownerId, provider, grantId, tokens: validateTokens(tokens) };
    } catch {
      key.fill(0);
      throw invalid("VAULT_AUTHENTICATION_FAILED");
    }
  }

  async delete(input) {
    this.#rejectCallerOwner(input);
    const { principal, provider, grantId } = input || {};
    const ownerId = await this.#resolveOwner(principal);
    validateContext(ownerId, provider, grantId);
    await ensurePrivateDirectory(this.directory);
    const file = this.#file(ownerId, provider, grantId);
    const lock = file + ".lock";
    let lockHandle;
    try { lockHandle = await open(lock, "wx", 0o600); }
    catch (error) {
      if (error && error.code === "EEXIST") throw invalid("VAULT_BUSY");
      if (error && error.code === "ENOENT") return false;
      throw error;
    }
    try {
      const existing = await readSafeFile(file);
      if (!existing) return false;
      await unlink(file);
      return true;
    } finally {
      try { await lockHandle.close(); } catch {}
      try { await unlink(lock); } catch {}
    }
  }
}
