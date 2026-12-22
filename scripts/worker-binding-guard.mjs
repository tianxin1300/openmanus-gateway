#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = resolve(ROOT, "ops/worker-binding-manifest.json");
const API_BASE = "https://api.cloudflare.com/client/v4";
const WORKER_NAME = "openmanus-gateway";

export function normalizeBindings(bindings) {
  if (!Array.isArray(bindings)) throw new Error("Cloudflare settings did not return a bindings array");
  const rows = bindings.map((binding) => {
    if (!binding || typeof binding.name !== "string" || !binding.name || typeof binding.type !== "string" || !binding.type) {
      throw new Error("Cloudflare returned a binding without a valid name/type");
    }
    return { name: binding.name, type: binding.type };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const names = new Set();
  for (const row of rows) {
    if (names.has(row.name)) throw new Error("Cloudflare returned duplicate binding names");
    names.add(row.name);
  }
  return rows;
}

export function compareBindings(actual, expected) {
  const actualRows = normalizeBindings(actual);
  const expectedRows = normalizeBindings(expected);
  const actualByName = new Map(actualRows.map((row) => [row.name, row.type]));
  const expectedByName = new Map(expectedRows.map((row) => [row.name, row.type]));
  const missing = expectedRows.filter((row) => !actualByName.has(row.name)).map((row) => row.name);
  const unexpected = actualRows.filter((row) => !expectedByName.has(row.name)).map((row) => row.name);
  const typeChanged = expectedRows.filter((row) => actualByName.has(row.name) && actualByName.get(row.name) !== row.type)
    .map((row) => ({ name: row.name, expected: row.type, actual: actualByName.get(row.name) }));
  return { ok: missing.length === 0 && unexpected.length === 0 && typeChanged.length === 0, missing, unexpected, typeChanged };
}

export function validateManifest(manifest) {
  if (!manifest || manifest.schema_version !== 1 || manifest.worker !== WORKER_NAME || !Array.isArray(manifest.bindings)) {
    throw new Error("Worker binding manifest schema/worker identity is invalid");
  }
  const normalized = normalizeBindings(manifest.bindings);
  if (manifest.binding_count !== normalized.length) throw new Error("Worker binding manifest binding_count does not match bindings");
  if (normalized.length !== 60) throw new Error("Worker binding manifest must contain the reviewed 60 production bindings");
  const plainText = normalized.filter((row) => row.type === "plain_text").length;
  if (plainText !== 51) throw new Error("Worker binding manifest must preserve exactly 51 plain_text bindings");
  return { ...manifest, bindings: normalized };
}

export async function runGuardedDeploy({ manifest, getBindings, getPreviousVersionId, deploy, rollback, verifyRollback }) {
  const expected = validateManifest(manifest).bindings;
  const before = normalizeBindings(await getBindings());
  const baselineDiff = compareBindings(before, expected);
  if (!baselineDiff.ok) {
    throw new Error("Pre-deploy binding guard blocked deployment: " + JSON.stringify(baselineDiff));
  }

  const previousVersionId = await getPreviousVersionId();
  if (typeof previousVersionId !== "string" || !/^[0-9a-f-]{36}$/i.test(previousVersionId)) {
    throw new Error("Pre-deploy binding guard could not identify the active 100% rollback version");
  }

  let deployError = null;
  try {
    await deploy();
  } catch (error) {
    deployError = error;
  }

  let after;
  let verificationError = null;
  try {
    after = normalizeBindings(await getBindings());
  } catch (error) {
    verificationError = error;
  }
  const postDiff = verificationError
    ? { ok: false, missing: [], unexpected: [], typeChanged: [], verificationError: "post-deploy settings read failed" }
    : compareBindings(after, before);

  if (postDiff.ok) {
    if (deployError) throw new Error("Worker deploy command failed; binding snapshot remains intact: " + deployError.message);
    return { ok: true, bindingCount: after.length, previousVersionId };
  }

  let rollbackError = null;
  try {
    await rollback(previousVersionId, postDiff);
    const restored = normalizeBindings(await getBindings());
    const rollbackDiff = compareBindings(restored, before);
    if (!rollbackDiff.ok) throw new Error("Rollback binding verification failed: " + JSON.stringify(rollbackDiff));
    if (verifyRollback && await verifyRollback() !== previousVersionId) {
      throw new Error("Rollback did not restore the previous active Worker version");
    }
  } catch (error) {
    rollbackError = error;
  }

  const detail = verificationError ? "post-deploy binding settings could not be read" : JSON.stringify(postDiff);
  if (rollbackError) {
    throw new Error("Worker binding guard FAILED; automatic rollback also failed: " + detail + "; rollback error: " + rollbackError.message);
  }
  throw new Error("Worker binding guard FAILED; automatic rollback completed and verified: " + detail);
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: "utf8", env: process.env, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    const reason = result.error ? result.error.message : "exit " + result.status;
    throw new Error("Command failed: " + command + " " + args[0] + " (" + reason + "); output suppressed");
  }
  return result.stdout || "";
}

async function resolveAccountId() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const output = run("npx", ["wrangler", "whoami", "--json"]);
  let parsed;
  try { parsed = JSON.parse(output); } catch { throw new Error("wrangler whoami did not return valid JSON"); }
  const accounts = parsed.accounts || parsed.result?.accounts || [];
  if (!Array.isArray(accounts) || accounts.length !== 1 || !accounts[0]?.id) {
    throw new Error("Set CLOUDFLARE_ACCOUNT_ID; Wrangler did not resolve exactly one Cloudflare account");
  }
  return accounts[0].id;
}

async function cloudflareGet(path) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error("CLOUDFLARE_API_TOKEN is unavailable to the guarded Worker deploy; refusing to deploy without binding verification");
  const response = await fetch(API_BASE + path, { headers: { Authorization: "Bearer " + token } });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const code = body?.errors?.[0]?.code || response.status;
    throw new Error("Cloudflare binding guard API read failed (" + code + ")");
  }
  return body.result;
}

function readManifest() {
  return validateManifest(JSON.parse(readFileSync(MANIFEST_PATH, "utf8")));
}

async function main() {
  const mode = process.argv[2] || "validate";
  const manifest = readManifest();
  if (mode === "validate") {
    console.log("Worker binding manifest valid: " + manifest.bindings.length + " names/types; no values stored.");
    return;
  }
  if (mode !== "deploy") throw new Error("Usage: node scripts/worker-binding-guard.mjs [validate|deploy]");

  const accountId = await resolveAccountId();
  const basePath = "/accounts/" + accountId + "/workers/scripts/" + WORKER_NAME;
  const getActiveVersionId = async () => {
    const result = await cloudflareGet(basePath + "/deployments");
    const deployments = Array.isArray(result) ? result : result.deployments;
    const active = deployments?.[0];
    const versions = active?.versions || [];
    if (versions.length !== 1 || versions[0].percentage !== 100 || !versions[0].version_id) {
      throw new Error("Worker must have exactly one active 100% deployment before guarded deploy/rollback");
    }
    return versions[0].version_id;
  };
  const getBindings = async () => {
    const activeVersionId = await getActiveVersionId();
    const version = await cloudflareGet(basePath + "/versions/" + activeVersionId);
    return version.resources?.bindings;
  };

  const result = await runGuardedDeploy({
    manifest,
    getBindings,
    getPreviousVersionId: getActiveVersionId,
    deploy: async () => { run("npx", ["wrangler", "deploy", "--keep-vars"]); },
    rollback: async (versionId) => {
      run("npx", ["wrangler", "rollback", versionId, "--name", WORKER_NAME, "--message", "Automatic rollback: Worker binding guard detected a name/type mismatch"]);
    },
    verifyRollback: getActiveVersionId
  });
  console.log("Worker binding guard passed: " + result.bindingCount + " names/types preserved.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error("[worker-binding-guard] " + error.message);
    process.exitCode = 1;
  });
}
