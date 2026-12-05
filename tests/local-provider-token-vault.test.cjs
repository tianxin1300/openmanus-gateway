const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

let LocalProviderTokenVault;

test.before(async () => {
  ({ LocalProviderTokenVault } = await import("../runtime/local/provider-token-vault.mjs"));
});

async function fixture(t, options = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "openmanus-local-vault-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const key = options.key || randomBytes(32);
  const version = options.version || "test-v1";
  const vault = new LocalProviderTokenVault({
    directory,
    resolveOwner: async (principal) => {
      if (!principal || principal.authenticated !== true || typeof principal.ownerId !== "string") throw new Error("unauthorized");
      return principal.ownerId;
    },
    keyProvider: options.keyProvider || (async ({ keyVersion } = {}) => {
      if (keyVersion && keyVersion !== version) throw new Error("key unavailable");
      return { version, key };
    }),
  });
  return { directory, key, vault };
}

const sample = Object.freeze({
  access_token: "access-secret-value",
  refresh_token: "refresh-secret-value",
  id_token: "signed-oidc-id-token",
  token_type: "Bearer",
  scopes: ["openid", "profile"],
  expires_at: 1893456000,
});

test("LRV-001: encrypted token round-trip is bound to the exact owner/provider/grant", async (t) => {
  const { directory, vault } = await fixture(t);
  await vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "siwc-main", tokens: sample });
  assert.deepEqual((await vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "siwc-main" })).tokens, sample);
  assert.equal(await vault.get({ principal: { authenticated: true, ownerId: "user-b" }, provider: "openai", grantId: "siwc-main" }), null);
  assert.equal(await vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "google", grantId: "siwc-main" }), null);
  assert.equal(await vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "other-grant" }), null);
  const files = await fs.readdir(directory);
  assert.equal(files.length, 1);
  const stored = await fs.readFile(path.join(directory, files[0]), "utf8");
  assert.equal(stored.includes(sample.access_token), false);
  assert.equal(stored.includes(sample.refresh_token), false);
  assert.equal(stored.includes(sample.id_token), false);
});

test("LRV-002: persisted record uses private file permissions", async (t) => {
  const { directory, vault } = await fixture(t);
  await vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample });
  if (process.platform !== "win32") {
    const [name] = await fs.readdir(directory);
    const stat = await fs.stat(path.join(directory, name));
    assert.equal(stat.mode & 0o077, 0);
    const dir = await fs.stat(directory);
    assert.equal(dir.mode & 0o077, 0);
  }
});

test("LRV-003: tampered ciphertext fails authentication and never returns token material", async (t) => {
  const { directory, vault } = await fixture(t);
  await vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample });
  const [name] = await fs.readdir(directory);
  const file = path.join(directory, name);
  const envelope = JSON.parse(await fs.readFile(file, "utf8"));
  const bytes = Buffer.from(envelope.ciphertext, "base64");
  bytes[0] ^= 0x01;
  envelope.ciphertext = bytes.toString("base64");
  await fs.writeFile(file, JSON.stringify(envelope), { mode: 0o600 });
  await assert.rejects(vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant" }), { code: "VAULT_AUTHENTICATION_FAILED" });
});

test("LRV-004: missing or mismatched key material fails closed", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "openmanus-local-vault-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const vault = new LocalProviderTokenVault({ directory, resolveOwner: async (principal) => principal.ownerId, keyProvider: async () => null });
  await assert.rejects(vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample }), { code: "VAULT_KEY_UNAVAILABLE" });
  assert.deepEqual(await fs.readdir(directory), []);
});

test("LRV-005: invalid identity, unsupported fields and malformed tokens are rejected", async (t) => {
  const { vault } = await fixture(t);
  await assert.rejects(vault.put({ principal: { authenticated: true, ownerId: "../user" }, provider: "openai", grantId: "grant", tokens: sample }), { code: "VAULT_PRINCIPAL_UNAUTHORIZED" });
  await assert.rejects(vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "../openai", grantId: "grant", tokens: sample }), { code: "VAULT_PROVIDER_INVALID" });
  await assert.rejects(vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: { ...sample, cookie: "session" } }), { code: "VAULT_TOKEN_FIELD_UNSUPPORTED" });
  await assert.rejects(vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: { access_token: "" } }), { code: "VAULT_TOKEN_MISSING" });
});

test("LRV-006: delete is owner-scoped and idempotent", async (t) => {
  const { vault } = await fixture(t);
  await vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample });
  assert.equal(await vault.delete({ principal: { authenticated: true, ownerId: "user-b" }, provider: "openai", grantId: "grant" }), false);
  assert.equal(await vault.delete({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant" }), true);
  assert.equal(await vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant" }), null);
  assert.equal(await vault.delete({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant" }), false);
});

test("LRV-007: concurrent mutation of the same grant is rejected while a write is in flight", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "openmanus-local-vault-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const key = randomBytes(32);
  let releaseKey;
  let enteredKey;
  const entered = new Promise((resolve) => { enteredKey = resolve; });
  const gate = new Promise((resolve) => { releaseKey = resolve; });
  let firstCall = true;
  const vault = new LocalProviderTokenVault({
    directory,
    resolveOwner: async (principal) => {
      if (!principal || principal.authenticated !== true) throw new Error("unauthorized");
      return principal.ownerId;
    },
    keyProvider: async () => {
      if (firstCall) {
        firstCall = false;
        enteredKey();
        await gate;
      }
      return { version: "test-v1", key };
    },
  });
  const first = vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample });
  await entered;
  await assert.rejects(
    vault.put({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant", tokens: sample }),
    { code: "VAULT_BUSY" },
  );
  releaseKey();
  assert.equal((await first).stored, true);
});

test("LRV-008: unsupported browser cookies and arbitrary session state cannot be persisted", async (t) => {
  const { directory, vault } = await fixture(t);
  await assert.rejects(vault.put({
    principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant",
    tokens: { access_token: "token", cookie: "browser-session" },
  }), { code: "VAULT_TOKEN_FIELD_UNSUPPORTED" });
  assert.deepEqual(await fs.readdir(directory), []);
});

test("LRV-009: vault derives owner from a trusted local principal and rejects caller-supplied owner IDs", async (t) => {
  const { vault } = await fixture(t);
  await assert.rejects(vault.get({ principal: { authenticated: true, ownerId: "user-a" }, provider: "openai", grantId: "grant" }), { code: "VAULT_OWNER_FIELD_FORBIDDEN" });
  await assert.rejects(vault.get({ principal: { ownerId: "user-a" }, provider: "openai", grantId: "grant" }), { code: "VAULT_PRINCIPAL_UNAUTHORIZED" });
});
