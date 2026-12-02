import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const configPath = path.join(root, "wrangler.agentos-local-e2e.toml");
const varsPath = path.join(root, ".dev.vars");
const stateDir = path.join(os.tmpdir(), "wrangler-agentos-local-e2e-" + process.pid);
const originals = new Map();
for (const file of [configPath, varsPath]) {
  originals.set(file, fs.existsSync(file) ? fs.readFileSync(file) : null);
}
const serviceKey = randomBytes(32).toString("hex");
const agentUser = "agentos-local-" + randomBytes(6).toString("hex");
const todoText = "agentos-local-e2e-" + randomBytes(6).toString("hex");
const config = [
  'name = "openmanus-agentos-local-e2e"',
  'main = "worker.js"',
  'compatibility_date = "2025-01-01"',
  "keep_vars = true",
  "",
  "[[kv_namespaces]]",
  'binding = "KV"',
  'id = "00000000000000000000000000000001"',
  "",
  "[[durable_objects.bindings]]",
  'name = "CODE_CLAIMS"',
  'class_name = "CodeClaimDO"',
  "",
  "[[durable_objects.bindings]]",
  'name = "CODE_RUNNER"',
  'class_name = "CodeRunnerDO"',
  "",
  "[[migrations]]",
  'tag = "code-claims-v1"',
  'new_sqlite_classes = ["CodeClaimDO"]',
  "",
  "[[migrations]]",
  'tag = "code-runner-v1"',
  'new_sqlite_classes = ["CodeRunnerDO"]',
  ""
].join("\n");
let child;
let stdout = "";
let stderr = "";
let passed = 0;
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const url = (port, route) => "http://127.0.0.1:" + port + route;

async function request(base, route, { method = "POST", body, token, rawBody } = {}) {
  const headers = {};
  if (token) headers.authorization = "Bearer " + token;
  let payload;
  if (rawBody !== undefined) {
    headers["content-type"] = "application/json";
    payload = rawBody;
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const response = await fetch(base + route, { method, headers, body: payload, signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status: response.status, data, text };
}

function pass(name) {
  passed += 1;
  process.stdout.write("PASS " + name + "\n");
}

async function stopChild() {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([once(child, "exit"), wait(3000)]);
  if (child.exitCode === null) child.kill("SIGKILL");
}

try {
  fs.writeFileSync(configPath, config);
  fs.writeFileSync(varsPath, "AGENT_USER=" + agentUser + "\nAGENT_TOOL_KEY=" + serviceKey + "\n");
  fs.mkdirSync(stateDir, { recursive: true });

  const probe = createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  process.stdout.write("Starting local Wrangler dev with --local; no Cloudflare account credentials are supplied.\\n");
  const base = "http://127.0.0.1:" + port;

  child = spawn("npx", [
    "--yes", "wrangler@4", "dev", "--local",
    "--config", configPath,
    "--ip", "127.0.0.1",
    "--port", String(port),
    "--persist-to", stateDir,
    "--log-level", "error"
  ], {
    cwd: root,
    env: { ...process.env, NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stdout.on("data", chunk => { stdout = (stdout + chunk.toString()).slice(-12000); });
  child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-12000); });

  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    try {
      const probeResponse = await fetch(base + "/", { signal: AbortSignal.timeout(1500) });
      if (probeResponse.status >= 100 && probeResponse.status < 600) { ready = true; break; }
    } catch {}
    await wait(500);
  }
  if (!ready) {
    const safe = (stdout + "\n" + stderr).replaceAll(serviceKey, "[REDACTED]");
    throw new Error("Local Worker did not become ready. " + safe.slice(-5000));
  }
  process.stdout.write("Local Workerd server ready on port " + port + ".\\n");
  pass("workerd local server starts with local KV and local Durable Object bindings");

  const unauth = await request(base, "/api/agent/tool/todo/add", { body: { text: todoText } });
  assert.equal(unauth.status, 401, "anonymous tool write must be rejected");
  pass("anonymous tool write rejected");

  const add = await request(base, "/api/agent/tool/todo/add", { body: { text: todoText }, token: serviceKey });
  assert.equal(add.status, 200, "service principal may use declared todo write capability: " + add.text.slice(0, 300));
  assert.equal(add.data?.ok, true);
  pass("fixed service principal can execute declared todo write");

  const list = await request(base, "/api/agent/tool/todo/list", { body: {}, token: serviceKey });
  assert.equal(list.status, 200, "todo list should be readable by service principal");
  assert.ok(Array.isArray(list.data?.items));
  assert.ok(list.data.items.some(item => item.text === todoText), "local KV must persist the todo");
  pass("local KV persists and returns the service principal todo");

  const clear = await request(base, "/api/agent/tool/todo/clear", { body: {}, token: serviceKey });
  assert.equal(clear.status, 403, "service principal must not clear user todos");
  pass("destructive todo clear denied to service principal");

  const spoofText = todoText + "-spoof";
  const spoof = await request(base, "/api/agent/tool/todo/add", {
    body: { text: spoofText, user_id: "attacker-selected-user" },
    token: serviceKey
  });
  assert.equal(spoof.status, 400, "request body identity spoof must be rejected");
  pass("request-body identity spoof rejected");

  for (const body of [null, [], "not-an-object", 7]) {
    const invalid = await request(base, "/api/agent/tool/todo/add", { body, token: serviceKey });
    assert.equal(invalid.status, 400, "non-object body must fail closed");
  }
  pass("null, array, string and numeric request bodies fail closed");

  const invalidJson = await request(base, "/api/agent/tool/todo/add", {
    rawBody: "{invalid-json",
    token: serviceKey
  });
  assert.equal(invalidJson.status, 400);
  pass("malformed JSON request body fails closed");

  const translate = await request(base, "/api/translate", { body: null, token: serviceKey });
  assert.equal(translate.status, 400, "translate must reject non-object body before model invocation");
  pass("translate rejects non-object body before model invocation");

  const chat = await request(base, "/api/agent/chat", {
    body: { query: "must not run" },
    token: serviceKey
  });
  assert.equal(chat.status, 401, "service principal must not impersonate an account chat session");
  pass("service principal cannot impersonate account-level Agent Chat");

  const cronGet = await request(base, "/api/agent/cron/run", { method: "GET", token: serviceKey });
  assert.equal(cronGet.status, 405, "cron side effect must not be reachable via GET");
  pass("GET cannot trigger cron side effects");

  const after = await request(base, "/api/agent/tool/todo/list", { body: {}, token: serviceKey });
  assert.equal(after.status, 200);
  assert.ok(!after.data.items.some(item => item.text === spoofText), "spoofed todo must not be persisted");
  pass("rejected identity/body requests create no todo side effect");

  process.stdout.write("LOCAL_WORKER_RUNTIME_E2E_PASS " + passed + " checks; no remote Cloudflare resources used\n");
} finally {
  await stopChild();
  for (const [file, original] of originals.entries()) {
    if (original === null) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, original);
  }
  fs.rmSync(stateDir, { recursive: true, force: true });
}
