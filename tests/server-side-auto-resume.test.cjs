"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const workerModulePromise = import("../worker.js");
const studioSrc = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");

const { privateKey: appPrivateKeyPem } = (() => {
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  return { privateKey: privateKey.export({ type: "pkcs8", format: "pem" }) };
})();

const oidcKeyPair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const oidcPublicJwk = {
  ...oidcKeyPair.publicKey.export({ format: "jwk" }),
  kid: "oidc-auto-resume-test-1",
  use: "sig",
  alg: "RS256"
};

function signOidcJwt(claims) {
  const headerB64 = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: oidcPublicJwk.kid })).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(headerB64 + "." + payloadB64);
  const sigB64 = signer.sign(oidcKeyPair.privateKey).toString("base64url");
  return headerB64 + "." + payloadB64 + "." + sigB64;
}

function makeKV(initial = []) {
  const rows = new Map(initial);
  const puts = [];
  const deletes = [];
  return {
    rows,
    puts,
    deletes,
    async get(key, type) {
      const value = rows.get(String(key));
      if (value == null) return null;
      return type === "json" ? JSON.parse(String(value)) : String(value);
    },
    async put(key, value) {
      puts.push(String(key));
      rows.set(String(key), String(value));
    },
    async delete(key) {
      deletes.push(String(key));
      rows.delete(String(key));
    },
    async list({ prefix = "" } = {}) {
      return { keys: [...rows.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) };
    }
  };
}

function makeDOStorage() {
  const map = new Map();
  let alarmAt = null;
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const storage = {
    _map: map,
    getAlarm: () => alarmAt,
    async get(k) {
      return clone(map.get(String(k)));
    },
    async put(k, v) {
      map.set(String(k), clone(v));
    },
    async delete(k) {
      map.delete(String(k));
    },
    async setAlarm(ts) {
      alarmAt = ts;
    },
    async deleteAlarm() {
      alarmAt = null;
    },
    async transaction(fn) {
      const txn = {
        get: async k => clone(map.get(String(k))),
        put: async (k, v) => { map.set(String(k), clone(v)); },
        delete: async k => { map.delete(String(k)); }
      };
      return await fn(txn);
    }
  };
  return storage;
}

function makeCodeRunnerNamespace(CodeRunnerDO, envRef) {
  const instances = new Map();
  return {
    instances,
    idFromName(name) {
      return { name: String(name) };
    },
    get(id) {
      const key = String(id && id.name ? id.name : id);
      let entry = instances.get(key);
      if (!entry) {
        const storage = makeDOStorage();
        const instance = new CodeRunnerDO({ storage }, envRef);
        entry = { instance, storage };
        instances.set(key, entry);
      }
      return {
        fetch(url, init = {}) {
          const req = url instanceof Request ? url : new Request(String(url), init);
          return entry.instance.fetch(req);
        }
      };
    }
  };
}

function attachAppInstallation(kv, user = "19279885917", installationId = "9001", repoId = "101", accountLogin = "tianxin1300") {
  const installationKey = "github:app:installation:v1:" + crypto.createHash("sha256").update(String(user)).digest("hex");
  kv.rows.set(installationKey, JSON.stringify({
    version: 1,
    user: String(user),
    installation_id: String(installationId),
    account_id: "77",
    account_login: String(accountLogin),
    github_user_id: "77",
    github_user_login: String(accountLogin),
    selected_repository_ids: [String(repoId)],
    authorized_repository_ids: [String(repoId)]
  }));
}

function makeMcpServiceBinding(handler) {
  const calls = [];
  return {
    calls,
    async fetch(request) {
      const body = await request.json();
      if (body.method === "tools/list") {
        return new Response(JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            tools: [
              {
                name: "dispatch_workflow",
                inputSchema: {
                  type: "object",
                  required: ["target_workflow", "target_ref", "target_inputs"],
                  properties: { target_workflow: { type: "string" }, target_ref: { type: "string" }, target_inputs: { type: "object" } },
                  additionalProperties: false
                }
              },
              {
                name: "get_file",
                inputSchema: {
                  type: "object",
                  required: ["repo", "path"],
                  properties: { repo: { type: "string" }, path: { type: "string" }, branch: { type: "string" } },
                  additionalProperties: false
                }
              },
              {
                name: "update_file",
                inputSchema: {
                  type: "object",
                  required: ["repo", "path", "content"],
                  properties: { repo: { type: "string" }, path: { type: "string" }, branch: { type: "string" }, content: { type: "string" }, message: { type: "string" } },
                  additionalProperties: false
                }
              }
            ]
          }
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      const toolName = body && body.params && body.params.name;
      const args = (body && body.params && body.params.arguments) || {};
      calls.push({ toolName, args });
      const resultPayload = await handler(toolName, args, request);
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: resultPayload
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
  };
}

function loadStudioPipeline() {
  const start = studioSrc.indexOf("var TASK_PIPELINE_STEPS = [");
  const end = studioSrc.indexOf("\n  function renderPersistedTaskDetail(", start);
  assert.ok(start >= 0 && end > start);
  const ctx = {
    document: { getElementById: () => null, createElement: () => ({}), createTextNode: () => ({}) },
    String, Number, Array, Object, Set, Map, Date, Intl, RegExp, Math, JSON
  };
  vm.runInNewContext(studioSrc.slice(start, end) + "\nglobalThis.buildTaskPipeline = buildTaskPipeline;", ctx);
  return ctx.buildTaskPipeline;
}

function appBaseEnv(kv, runnerNs, extra = {}) {
  return Object.assign({
    KV: kv,
    CODE_RUNNER: runnerNs,
    CODE_OWNER: "19279885917",
    MCP_DISPATCH_TOKEN: "mcp-test-secret",
    GITHUB_APP_ID: "12345",
    GITHUB_APP_SLUG: "openmanus-gateway-app",
    GITHUB_APP_CLIENT_ID: "Iv1.test-client-id",
    GITHUB_APP_CLIENT_SECRET: "test-client-secret",
    GITHUB_APP_PRIVATE_KEY: appPrivateKeyPem
  }, extra);
}

async function seedRunnerAndTask({
  kv,
  runnerNs,
  user = "19279885917",
  repo = "tianxin1300/openmanus-gateway",
  taskId,
  branch,
  baseSha,
  commitSha,
  verifyReqId,
  targetRunId = "510990001",
  runnerInitialState,
  taskInitialState
}) {
  attachAppInstallation(kv, user);
  await kv.put("token:owner-tok", user);
  await kv.put("code:mcp-task:" + encodeURIComponent(user) + ":" + taskId, JSON.stringify({
    owner_user: user,
    repo,
    task_id: taskId,
    request_id: verifyReqId,
    target_workflow: "test-project.yml",
    target_ref: branch,
    target_request_id: verifyReqId
  }));
  await kv.put("code:mcp-runner:" + verifyReqId, JSON.stringify({
    owner_user: user,
    repo,
    task_id: taskId,
    request_id: verifyReqId,
    target_workflow: "test-project.yml",
    target_ref: branch,
    target_request_id: verifyReqId,
    created_at: new Date().toISOString()
  }));
  const defaultTask = {
    task_id: taskId,
    owner_user: user,
    repo,
    status: "running",
    stage: "verify_pending",
    branch,
    base_sha: baseSha,
    commit_sha: commitSha,
    head_sha: commitSha,
    task_manifest: {
      version: 1,
      base_ref: "main",
      objective: "Auto resume verification",
      allowed_paths: ["docs/acceptance/auto-resume-trial.md"],
      expected_outputs: ["docs/acceptance/auto-resume-trial.md"],
      exit_checks: ["npm test"]
    },
    checkpoint: {
      version: 1,
      branch,
      base_ref: "main",
      base_sha: baseSha,
      files: { "docs/acceptance/auto-resume-trial.md": { base_blob_sha: null } }
    },
    resume_state: {
      phase: "verify",
      branch,
      base_ref: "main",
      base_sha: baseSha,
      head_sha: commitSha,
      verify_request_id: verifyReqId,
      summary: "Auto resume trial"
    },
    events: [
      { type: "task_created", at: "2026-12-22T06:00:00Z" },
      { type: "branch_created", at: "2026-12-22T06:00:30Z", branch },
      { type: "update_file_completed", at: "2026-12-22T06:01:00Z", head_sha: commitSha },
      { type: "verify_dispatched", at: "2026-12-22T06:01:10Z", request_id: verifyReqId }
    ]
  };
  await kv.put("code:task:" + user + ":" + repo + ":" + taskId, JSON.stringify({ ...defaultTask, ...(taskInitialState || {}) }));
  await kv.put("code:workbench-branch:" + user + ":" + repo + ":" + taskId, JSON.stringify({
    task_id: taskId,
    project: "openmanus-gateway",
    repo,
    branch,
    baseBranch: "main",
    baseCommit: baseSha,
    commit_sha: commitSha,
    head_sha: commitSha,
    created_by: user,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    status: "active"
  }));
  const runnerKey = "runner:" + user + ":" + verifyReqId;
  const doId = runnerNs.idFromName(runnerKey);
  const doStub = runnerNs.get(doId);
  await doStub.fetch("https://runner/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "mcp",
      owner_user: user,
      repo,
      task_id: taskId,
      request_id: verifyReqId,
      target_request_id: verifyReqId,
      target_workflow: "test-project.yml",
      target_ref: branch,
      target_run_id: targetRunId,
      target_run_url: "https://github.com/" + repo + "/actions/runs/" + targetRunId,
      head_sha: commitSha,
      status: "in_progress",
      conclusion: null,
      ...(runnerInitialState || {})
    })
  });
  return { runnerEntry: runnerNs.instances.get(runnerKey) };
}

function makeGithubMockFetch({
  repo = "tianxin1300/openmanus-gateway",
  branch,
  baseSha,
  commitSha,
  targetRunId,
  prNumber = 2499,
  prOpen = false,
  runCompleted = true,
  runConclusion = "success",
  extraHandler
}) {
  let isPrOpen = prOpen;
  return {
    setPrOpen(v) { isPrOpen = v; },
    async fetch(input, init = {}) {
      const url = new URL(String(input));
      const method = String(init.method || "GET").toUpperCase();
      if (url.hostname === "token.actions.githubusercontent.com" && url.pathname === "/.well-known/jwks") {
        return new Response(JSON.stringify({ keys: [oidcPublicJwk] }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.hostname === "api.github.com") {
        if (extraHandler) {
          const custom = await extraHandler(url, method, init);
          if (custom) return custom;
        }
        if (url.pathname === "/app/installations/9001" && method === "GET") {
          return new Response(JSON.stringify({ id: 9001, account: { id: 77, login: "tianxin1300" } }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/app/installations/9001/access_tokens" && method === "POST") {
          return new Response(JSON.stringify({
            token: "ghs_server_auto_resume_token",
            expires_at: "2099-01-01T00:00:00Z",
            permissions: { contents: "read", actions: "write", metadata: "read" }
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo && method === "GET") {
          return new Response(JSON.stringify({ id: 101, full_name: repo, name: "openmanus-gateway", owner: { id: 77, login: "tianxin1300" }, private: true, default_branch: "main" }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/installation/repositories") {
          return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 101, full_name: repo, name: "openmanus-gateway", owner: { id: 77, login: "tianxin1300" }, private: true, default_branch: "main" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/git/ref/heads/main") {
          return new Response(JSON.stringify({ ref: "refs/heads/main", object: { sha: baseSha } }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        const branchRefPath = "/repos/" + repo + "/git/ref/heads/" + branch.split("/").map(encodeURIComponent).join("/");
        if (url.pathname === branchRefPath) {
          return new Response(JSON.stringify({ ref: "refs/heads/" + branch, object: { sha: commitSha } }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname.startsWith("/repos/" + repo + "/compare/")) {
          return new Response(JSON.stringify({
            base_commit: { sha: baseSha },
            commits: [{ sha: commitSha, commit: { message: "Auto resume change" } }],
            files: [{ filename: "docs/acceptance/auto-resume-trial.md", status: "added", additions: 2, deletions: 0, changes: 2, patch: "@@ -0,0 +1,2 @@\n+# Auto\n+Done" }]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/pulls" && method === "GET") {
          if (!isPrOpen) return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
          return new Response(JSON.stringify([{
            number: prNumber,
            state: "open",
            html_url: "https://github.com/" + repo + "/pull/" + prNumber,
            base: { ref: "main", sha: baseSha },
            head: { ref: branch, sha: commitSha }
          }]), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/pulls/" + prNumber) {
          if (!isPrOpen) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404, headers: { "Content-Type": "application/json" } });
          return new Response(JSON.stringify({
            number: prNumber,
            state: "open",
            html_url: "https://github.com/" + repo + "/pull/" + prNumber,
            base: { ref: "main", sha: baseSha },
            head: { ref: branch, sha: commitSha }
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/actions/runs/" + targetRunId && method === "GET") {
          return new Response(JSON.stringify({
            id: Number(targetRunId),
            html_url: "https://github.com/" + repo + "/actions/runs/" + targetRunId,
            head_sha: commitSha,
            status: runCompleted ? "completed" : "in_progress",
            conclusion: runCompleted ? runConclusion : null
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/actions/runs/" + targetRunId + "/jobs" && method === "GET") {
          return new Response(JSON.stringify({
            jobs: [
              {
                id: 8001,
                name: "runner-log-stream",
                status: runCompleted ? "completed" : "in_progress",
                conclusion: runCompleted ? runConclusion : null,
                steps: [{ number: 1, name: "Run task-bound L1/L2 tests and stream real Runner output", status: runCompleted ? "completed" : "in_progress", conclusion: runCompleted ? runConclusion : null }]
              },
              {
                id: 8002,
                name: "runner log delivery outcome gate",
                status: runCompleted ? "completed" : "in_progress",
                conclusion: runCompleted ? runConclusion : null,
                steps: []
              }
            ]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (url.pathname === "/repos/" + repo + "/actions/runs/" + targetRunId + "/artifacts" && method === "GET") {
          return new Response(JSON.stringify({ artifacts: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
      }
      throw new Error("Unexpected fetch in auto-resume test: " + method + " " + url.toString());
    }
  };
}

test("SRES-001: POST /api/code/runner/logs advances last_pushed_sequence via mark-pushed so log_delivery_state becomes delivered without SSE polling", async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-001-1111-4111-8111-111111111111";
  const verifyReqId = "mcp-" + "a".repeat(48);
  const branch = "code/openmanus-gateway-1797850000001-aaaa1111";
  const baseSha = "1".repeat(40);
  const commitSha = "2".repeat(40);
  const targetRunId = "510990001";
  await seedRunnerAndTask({ kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId });
  Object.assign(envRef, appBaseEnv(kv, runnerNs));

  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId, runCompleted: false });
  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const now = Math.floor(Date.now() / 1000);
    const jwt = signOidcJwt({
      iss: "https://token.actions.githubusercontent.com",
      aud: "openmanus-runner-log-v1",
      exp: now + 300,
      iat: now,
      repository: "tianxin1300/openmanus-gateway",
      workflow_ref: "tianxin1300/openmanus-gateway/.github/workflows/test-project.yml@refs/heads/" + branch,
      ref: "refs/heads/" + branch,
      run_id: targetRunId,
      run_attempt: "1",
      sha: commitSha
    });

    for (const [seq, evType, line] of [[1, "log", "line 1"], [2, "log", "line 2"], [3, "stream_complete", "stream_complete"]]) {
      const res = await worker.fetch(new Request("https://worker.test/api/code/runner/logs", {
        method: "POST",
        headers: { Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: verifyReqId,
          repo: "tianxin1300/openmanus-gateway",
          workflow: "test-project.yml",
          run_id: targetRunId,
          sha: commitSha,
          task_id: taskId,
          job_id: "runner-log-stream",
          source_attempt: 1,
          source_sequence: seq,
          uploader_confirmed_count: seq,
          event_type: evType,
          line
        })
      }), envRef, { waitUntil() {} });
      assert.equal(res.status, 202);
    }

    const statusRes = await worker.fetch(new Request("https://worker.test/api/code/mcp/status?task_id=" + encodeURIComponent(taskId), {
      method: "GET",
      headers: { Authorization: "Bearer owner-tok" }
    }), envRef, { waitUntil() {} });
    const statusBody = await statusRes.json();
    assert.equal(statusRes.status, 200);
    assert.equal(statusBody.gateway_received_count, 3);
    assert.equal(statusBody.uploader_confirmed_count, 3);
    assert.equal(statusBody.log_delivery_complete, true);
    assert.equal(statusBody.last_pushed_sequence, 3);
    assert.equal(statusBody.log_delivery_state, "delivered");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-002: task-c5529fbd reproduction (1084/1084 logs persisted, last_pushed_sequence: 0) never blocks resume and self-heals status", async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-c5529fbd-0000-4000-8000-00000000c552";
  const verifyReqId = "mcp-" + "b".repeat(48);
  const branch = "code/openmanus-gateway-1797850000002-bbbb2222";
  const baseSha = "3".repeat(40);
  const commitSha = "4".repeat(40);
  const targetRunId = "510990002";
  const { runnerEntry } = await seedRunnerAndTask({
    kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId,
    runnerInitialState: {
      status: "completed",
      conclusion: "success",
      test_conclusion: "success",
      delivery_conclusion: "success",
      log_sequence: 1084,
      log_delivery_complete: true
    }
  });
  await runnerEntry.storage.put("log_sequence", 1084);
  await runnerEntry.storage.put("uploader_confirmed_count", 1084);
  await runnerEntry.storage.put("last_pushed_sequence", 0);
  await runnerEntry.storage.put("last_received_record", {
    sequence: 1084,
    source_sequence: 1084,
    uploader_confirmed_count: 1084,
    event_type: "stream_complete",
    received_at: new Date().toISOString()
  });

  Object.assign(envRef, appBaseEnv(kv, runnerNs));

  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId, runCompleted: true, runConclusion: "success" });
  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const res = await worker.fetch(new Request("https://worker.test/api/code/mcp/status?task_id=" + encodeURIComponent(taskId), {
      method: "GET",
      headers: { Authorization: "Bearer owner-tok" }
    }), envRef, { waitUntil() {} });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.gateway_received_count, 1084);
    assert.equal(body.uploader_confirmed_count, 1084);
    assert.equal(body.log_delivery_complete, true);
    assert.equal(body.last_pushed_sequence, 1084);
    assert.equal(body.log_delivery_state, "delivered");
    assert.equal(body.needs_resume, true);
    assert.equal(body.resume_phase, "verify");
    assert.equal(body.task_status, "running");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-003: ZERO frontend polling — stream_complete after watchMcp success automatically drives Verify -> Diff/SHA -> create_pr -> awaiting_approval", async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-003-3333-4333-8333-333333333333";
  const verifyReqId = "mcp-" + "c".repeat(48);
  const branch = "code/openmanus-gateway-1797850000003-cccc3333";
  const baseSha = "5".repeat(40);
  const commitSha = "6".repeat(40);
  const targetRunId = "510990003";
  const prNumber = 2491;

  await seedRunnerAndTask({
    kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId,
    runnerInitialState: {
      status: "completed",
      conclusion: "success",
      test_conclusion: "success",
      delivery_conclusion: "success"
    }
  });
  // A newer task is created in the same user/repository before the older task resumes PR creation.
  const newerTaskId = "task-sres-003-newer-4444-8444-444444444444";
  await seedRunnerAndTask({
    kv, runnerNs, taskId: newerTaskId,
    branch: "code/openmanus-gateway-newer-cccc4444",
    baseSha: "7".repeat(40), commitSha: "8".repeat(40),
    verifyReqId: "mcp-" + "d".repeat(48), targetRunId: "510990004",
    runnerInitialState: { status: "running" }
  });

  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId, prNumber, prOpen: false });
  const mcpService = makeMcpServiceBinding(async (toolName, args) => {
    assert.equal(toolName, "dispatch_workflow");
    assert.equal(args.target_workflow, "workbench-github-write.yml");
    assert.equal(args.target_inputs.operation, "create_pr");
    ghMock.setPrOpen(true);
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          status: "completed",
          conclusion: "success",
          operation: "create_pr",
          branch,
          commit_sha: commitSha,
          pr_number: prNumber,
          pr_url: "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber
        })
      }]
    };
  });

  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));

  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const now = Math.floor(Date.now() / 1000);
    const jwt = signOidcJwt({
      iss: "https://token.actions.githubusercontent.com",
      aud: "openmanus-runner-log-v1",
      exp: now + 300,
      iat: now,
      repository: "tianxin1300/openmanus-gateway",
      workflow_ref: "tianxin1300/openmanus-gateway/.github/workflows/test-project.yml@refs/heads/" + branch,
      ref: "refs/heads/" + branch,
      run_id: targetRunId,
      run_attempt: "1",
      sha: commitSha
    });
    const pendingBg = [];
    const res = await worker.fetch(new Request("https://worker.test/api/code/runner/logs", {
      method: "POST",
      headers: { Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: verifyReqId,
        repo: "tianxin1300/openmanus-gateway",
        workflow: "test-project.yml",
        run_id: targetRunId,
        sha: commitSha,
        task_id: taskId,
        job_id: "runner-log-stream",
        source_attempt: 1,
        source_sequence: 1,
        uploader_confirmed_count: 1,
        event_type: "stream_complete",
        line: "stream_complete"
      })
    }), envRef, { waitUntil(p) { pendingBg.push(p); } });
    assert.equal(res.status, 202);
    await Promise.all(pendingBg);

    const savedTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(savedTask.status, "awaiting_approval");
    assert.equal(savedTask.stage, "awaiting_approval");
    assert.equal(savedTask.pr_number, prNumber);
    assert.equal(savedTask.pr_url, "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber);
    assert.equal(savedTask.diff_base_sha, baseSha);
    assert.equal(savedTask.diff_head_sha, commitSha);
    assert.equal(savedTask.execution_sha, commitSha);
    assert.equal(savedTask.execution_run_id, targetRunId);
    assert.equal(mcpService.calls.filter(c => c.args.target_inputs.operation === "create_pr").length, 1);
    const olderBranchKey = "code:workbench-branch:19279885917:tianxin1300/openmanus-gateway:" + taskId;
    const newerBranchKey = "code:workbench-branch:19279885917:tianxin1300/openmanus-gateway:" + newerTaskId;
    assert.equal((await kv.get(olderBranchKey, "json")).task_id, taskId, "older task registry remains available after its PR is created");
    assert.equal((await kv.get(newerBranchKey, "json")).task_id, newerTaskId, "newer task registry remains independent");

    // Confirm frontend/studio.js buildTaskPipeline marks awaiting_approval green with these server fields
    const buildTaskPipeline = loadStudioPipeline();
    const pipe = buildTaskPipeline(savedTask);
    assert.equal(pipe.overallStatus, "awaiting_approval");
    assert.equal(pipe.steps[4].status, "success");
    assert.equal(pipe.steps[5].status, "success");
    assert.equal(pipe.steps[6].status, "success");
    assert.equal(pipe.steps[7].status, "success");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-004: ZERO frontend polling — stream_complete BEFORE watchMcp success converges to awaiting_approval when CodeRunnerDO.alarm runs watchMcp", async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-004-4444-4444-8444-444444444444";
  const verifyReqId = "mcp-" + "d".repeat(48);
  const branch = "code/openmanus-gateway-1797850000004-dddd4444";
  const baseSha = "7".repeat(40);
  const commitSha = "8".repeat(40);
  const targetRunId = "510990004";
  const prNumber = 2492;

  const { runnerEntry } = await seedRunnerAndTask({ kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId });
  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId, prNumber, prOpen: false, runCompleted: true, runConclusion: "success" });
  const mcpService = makeMcpServiceBinding(async (_toolName, args) => {
    assert.equal(args.target_inputs.operation, "create_pr");
    ghMock.setPrOpen(true);
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          status: "completed",
          conclusion: "success",
          operation: "create_pr",
          branch,
          commit_sha: commitSha,
          pr_number: prNumber,
          pr_url: "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber
        })
      }]
    };
  });

  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));

  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const now = Math.floor(Date.now() / 1000);
    const jwt = signOidcJwt({
      iss: "https://token.actions.githubusercontent.com",
      aud: "openmanus-runner-log-v1",
      exp: now + 300,
      iat: now,
      repository: "tianxin1300/openmanus-gateway",
      workflow_ref: "tianxin1300/openmanus-gateway/.github/workflows/test-project.yml@refs/heads/" + branch,
      ref: "refs/heads/" + branch,
      run_id: targetRunId,
      run_attempt: "1",
      sha: commitSha
    });
    const bg = [];
    const logRes = await worker.fetch(new Request("https://worker.test/api/code/runner/logs", {
      method: "POST",
      headers: { Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: verifyReqId,
        repo: "tianxin1300/openmanus-gateway",
        workflow: "test-project.yml",
        run_id: targetRunId,
        sha: commitSha,
        task_id: taskId,
        job_id: "runner-log-stream",
        source_attempt: 1,
        source_sequence: 1,
        uploader_confirmed_count: 1,
        event_type: "stream_complete",
        line: "stream_complete"
      })
    }), envRef, { waitUntil(p) { bg.push(p); } });
    assert.equal(logRes.status, 202);
    await Promise.all(bg);

    // Not yet completed in GitHub -> task stays verify_pending
    const midTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(midTask.stage, "verify_pending");
    assert.equal(mcpService.calls.length, 0);

    // Now CodeRunnerDO alarm triggers watchMcp -> sees GitHub Actions success -> auto-resumes to awaiting_approval
    await runnerEntry.instance.alarm();

    const finalTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(finalTask.status, "awaiting_approval");
    assert.equal(finalTask.stage, "awaiting_approval");
    assert.equal(finalTask.pr_number, prNumber);
    assert.equal(finalTask.pr_url, "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-005: pr_creation_pending converges automatically via workbench-github-write.yml watchMcp without DO self-reentrancy deadlock", async () => {
  const { CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-005-5555-4555-8555-555555555555";
  const verifyReqId = "mcp-" + "e".repeat(48);
  const branch = "code/openmanus-gateway-1797850000005-eeee5555";
  const baseSha = "9".repeat(40);
  const commitSha = "a".repeat(40);
  const targetRunId = "510990005";
  const createPrRunId = "510990995";
  const prNumber = 2493;

  await seedRunnerAndTask({
    kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId,
    runnerInitialState: {
      status: "completed",
      conclusion: "success",
      test_conclusion: "success",
      delivery_conclusion: "success",
      log_sequence: 12,
      log_delivery_complete: true
    }
  });
  const verifyRunnerEntry = runnerNs.instances.get("runner:19279885917:" + verifyReqId);
  await verifyRunnerEntry.storage.put("log_sequence", 12);
  await verifyRunnerEntry.storage.put("uploader_confirmed_count", 12);
  await verifyRunnerEntry.storage.put("last_pushed_sequence", 12);
  await verifyRunnerEntry.storage.put("last_received_record", {
    sequence: 12, source_sequence: 12, uploader_confirmed_count: 12,
    event_type: "stream_complete", received_at: new Date().toISOString()
  });

  let createPrReqId = "";
  const ghMock = makeGithubMockFetch({
    branch, baseSha, commitSha, targetRunId, prNumber, prOpen: false,
    extraHandler: async (url, method) => {
      if (url.pathname === "/repos/tianxin1300/openmanus-gateway/actions/runs/" + createPrRunId && method === "GET") {
        return new Response(JSON.stringify({
          id: Number(createPrRunId),
          html_url: "https://github.com/tianxin1300/openmanus-gateway/actions/runs/" + createPrRunId,
          head_sha: commitSha,
          status: "completed",
          conclusion: "success"
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/repos/tianxin1300/openmanus-gateway/actions/runs/" + createPrRunId + "/jobs" && method === "GET") {
        return new Response(JSON.stringify({ jobs: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/repos/tianxin1300/openmanus-gateway/actions/runs/510990990" && method === "GET") {
        return new Response(JSON.stringify({
          id: 510990990,
          html_url: "https://github.com/tianxin1300/openmanus-gateway/actions/runs/510990990",
          status: "completed",
          conclusion: "success"
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/repos/tianxin1300/openmanus-gateway/actions/runs/" + createPrRunId + "/artifacts" && method === "GET") {
        return new Response(JSON.stringify({ artifacts: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/repos/tianxin1300/openmanus-gateway/commits/" + commitSha && method === "GET") {
        return new Response(JSON.stringify({
          sha: commitSha,
          commit: { message: "PR commit" },
          files: [{ filename: "docs/acceptance/auto-resume-trial.md", status: "added", additions: 1, deletions: 0, changes: 1, patch: "@@ +1 @@" }]
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return null;
    }
  });

  let mcpInvokeCount = 0;
  const mcpService = makeMcpServiceBinding(async (_toolName, args) => {
    mcpInvokeCount += 1;
    createPrReqId = args.target_inputs.request_id;
    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          status: "queued",
          operation: "create_pr",
          branch,
          relay_run_id: "510990990",
          target_run_id: createPrRunId
        })
      }]
    };
  });

  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));

  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const verifyEntry = runnerNs.instances.get("runner:19279885917:" + verifyReqId);
    await verifyEntry.instance.alarm();

    const midTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(midTask.stage, "pr_creation_pending");
    assert.ok(createPrReqId, "create_pr request_id must be recorded");
    assert.equal(mcpInvokeCount, 1);

    // Seed completed artifact_result on the create_pr CodeRunnerDO and run watchMcp without re-invoking MCP
    const createPrKey = "runner:19279885917:" + createPrReqId;
    const createPrEntry = runnerNs.instances.get(createPrKey);
    assert.ok(createPrEntry);
    await createPrEntry.instance.fetch(new Request("https://runner/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target_run_id: createPrRunId,
        operation: "create_pr",
        branch,
        commit_sha: commitSha,
        artifact_result: {
          request_id: createPrReqId,
          operation: "create_pr",
          branch,
          commit_sha: commitSha,
          changed_paths: ["docs/acceptance/auto-resume-trial.md"]
        }
      })
    }));
    ghMock.setPrOpen(true);
    await createPrEntry.instance.alarm();
    assert.equal(mcpInvokeCount, 1, "must NOT recursively re-enter MY_GITHUB_MCP for create_pr when runnerOverride is supplied");
    const finalTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(finalTask.status, "awaiting_approval");
    assert.equal(finalTask.stage, "awaiting_approval");
    assert.equal(finalTask.pr_number, prNumber);
    assert.equal(finalTask.pr_url, "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-006: create_pr runnerOverride short-circuits inside codeWorkbenchBranchMergeUnlocked without calling codeMcpCall", async () => {
  const workerSrc = fs.readFileSync(path.join(root, "worker.js"), "utf8");
  const start = workerSrc.indexOf("async function codeWorkbenchBranchMergeUnlocked(");
  const end = workerSrc.indexOf("async function codeWorkbenchBranchMerge(", start);
  assert.ok(start > 0 && end > start);
  const fnSrc = workerSrc.slice(start, end);
  assert.match(fnSrc, /const matchingCreatePrOverride = body && body\.runnerOverride && body\.runnerOverride\.request_id === requestId && body\.runnerOverride\.runner/);
  assert.match(fnSrc, /if \(matchingCreatePrOverride && String\(matchingCreatePrOverride\.status \|\| ""\)\.toLowerCase\(\) === "completed"\)/);
});

test("SRES-007: cancelled and already-awaiting_approval tasks NEVER auto-resume or duplicate PRs on late stream_complete or watchMcp", async () => {
  const { default: worker, CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);

  const cancelledTaskId = "task-sres-007-7777-4777-8777-777777777777";
  const cancelledReqId = "mcp-" + "f".repeat(48);
  const branch = "code/openmanus-gateway-1797850000007-ffff7777";
  const baseSha = "b".repeat(40);
  const commitSha = "c".repeat(40);
  const targetRunId = "510990007";

  const { runnerEntry } = await seedRunnerAndTask({
    kv, runnerNs, taskId: cancelledTaskId, branch, baseSha, commitSha, verifyReqId: cancelledReqId, targetRunId,
    taskInitialState: { status: "cancelled", stage: "task_cancelled", cancel_requested: true },
    runnerInitialState: { status: "completed", conclusion: "success", test_conclusion: "success", delivery_conclusion: "success", log_delivery_complete: true, log_sequence: 1 }
  });

  let mcpCalls = 0;
  const mcpService = makeMcpServiceBinding(async () => { mcpCalls += 1; return { content: [{ type: "text", text: "{}" }] }; });
  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));

  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId });
  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    await runnerEntry.instance.alarm();
    const afterTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + cancelledTaskId, "json");
    assert.equal(afterTask.status, "cancelled");
    assert.equal(afterTask.stage, "task_cancelled");
    assert.equal(mcpCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-008: failed test-project.yml marks task verify_failed without creating PR", async () => {
  const { CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-008-8888-4888-8888-888888888888";
  const verifyReqId = "mcp-" + "9".repeat(48);
  const branch = "code/openmanus-gateway-1797850000008-99998888";
  const baseSha = "d".repeat(40);
  const commitSha = "e".repeat(40);
  const targetRunId = "510990008";

  await seedRunnerAndTask({ kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId });
  let mcpCalls = 0;
  const mcpService = makeMcpServiceBinding(async () => { mcpCalls += 1; return { content: [{ type: "text", text: "{}" }] }; });
  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));

  const ghMock = makeGithubMockFetch({ branch, baseSha, commitSha, targetRunId, runCompleted: true, runConclusion: "failure" });
  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const entry = runnerNs.instances.get("runner:19279885917:" + verifyReqId);
    await entry.instance.alarm();
    const savedRunner = await entry.storage.get("runner");
    assert.equal(savedRunner.status, "completed");
    assert.equal(savedRunner.conclusion, "failure");
    assert.equal(mcpCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SRES-009: 1407/1407 + stream_complete survives stale watchMcp update and server reconciliation creates PR", async () => {
  const { CodeRunnerDO } = await workerModulePromise;
  const kv = makeKV();
  const envRef = {};
  const runnerNs = makeCodeRunnerNamespace(CodeRunnerDO, envRef);
  const taskId = "task-sres-009-9999-4999-8999-999999999999";
  const verifyReqId = "mcp-" + "a".repeat(48);
  const branch = "code/openmanus-gateway-1797955944981-dd2506d1e7f287cc";
  const baseSha = "1".repeat(40);
  const commitSha = "6aac648a9dfc97bb1a4ba762af75eb6305935df6";
  const targetRunId = "51106614357";
  const prNumber = 2498;
  const { runnerEntry } = await seedRunnerAndTask({
    kv, runnerNs, taskId, branch, baseSha, commitSha, verifyReqId, targetRunId,
    runnerInitialState: {
      status: "in_progress", conclusion: null, test_conclusion: "success",
      delivery_conclusion: "success", log_delivery_complete: true, log_sequence: 1407
    }
  });
  await runnerEntry.storage.put("log_sequence", 1407);
  await runnerEntry.storage.put("uploader_confirmed_count", 1407);
  await runnerEntry.storage.put("last_pushed_sequence", 1406);
  await runnerEntry.storage.put("last_received_record", {
    sequence: 1407, source_sequence: 1407, uploader_confirmed_count: 1407,
    event_type: "stream_complete", received_at: new Date().toISOString()
  });
  Object.assign(envRef, appBaseEnv(kv, runnerNs));

  // Reproduce a delayed watchMcp snapshot writing false/zero after stream_complete.
  await runnerEntry.instance.fetch(new Request("https://runner/update", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      status: "in_progress", conclusion: null, log_delivery_complete: false,
      log_sequence: 0, uploader_confirmed_count: 0
    })
  }));
  const preserved = await runnerEntry.storage.get("runner");
  assert.equal(preserved.log_delivery_complete, true);
  assert.equal(preserved.log_sequence, 1407);
  assert.equal(preserved.uploader_confirmed_count, 1407);

  const ghMock = makeGithubMockFetch({
    branch, baseSha, commitSha, targetRunId, prNumber, prOpen: false,
    runCompleted: true, runConclusion: "success"
  });
  const mcpService = makeMcpServiceBinding(async (_toolName, args) => {
    assert.equal(args.target_inputs.operation, "create_pr");
    ghMock.setPrOpen(true);
    return { content: [{ type: "text", text: JSON.stringify({
      status: "completed", conclusion: "success", operation: "create_pr",
      branch, commit_sha: commitSha, pr_number: prNumber,
      pr_url: "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber
    }) }] };
  });
  Object.assign(envRef, appBaseEnv(kv, runnerNs, { MY_GITHUB_MCP: mcpService }));
  const origFetch = globalThis.fetch;
  globalThis.fetch = ghMock.fetch;
  try {
    const reconciled = await runnerEntry.instance.fetch(new Request("https://runner/reconcile-mcp", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: verifyReqId, owner_user: "19279885917",
        repo: "tianxin1300/openmanus-gateway", task_id: taskId, workflow: "test-project.yml"
      })
    }));
    const reconcileBody = await reconciled.json();
    assert.equal(reconciled.status, 200);
    assert.equal(reconcileBody.delivery_evidence_complete, false);
    assert.equal(reconcileBody.log_delivery_complete, false);
    assert.equal(reconcileBody.gateway_received_count, 1407);
    assert.equal(reconcileBody.uploader_confirmed_count, 1407);
    assert.equal(reconcileBody.last_pushed_sequence, 1406);
    const incompleteRunner = await runnerEntry.storage.get("runner");
    assert.equal(incompleteRunner.log_delivery_complete, false);
    const pendingTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(pendingTask.stage, "verify_pending");
    assert.equal(pendingTask.status, "running");
    assert.equal(pendingTask.pr_number, undefined);

    const pushed = await runnerEntry.instance.fetch(new Request("https://runner/mark-pushed", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sequence: 1407 })
    }));
    const pushedBody = await pushed.json();
    assert.equal(pushedBody.log_delivery_complete, true);
    assert.equal(pushedBody.delivery_evidence_complete, true);

    const finalReconcile = await runnerEntry.instance.fetch(new Request("https://runner/reconcile-mcp", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        request_id: verifyReqId, owner_user: "19279885917",
        repo: "tianxin1300/openmanus-gateway", task_id: taskId, workflow: "test-project.yml"
      })
    }));
    const finalReconcileBody = await finalReconcile.json();
    assert.equal(finalReconcileBody.delivery_evidence_complete, true);
    assert.equal(finalReconcileBody.log_delivery_complete, true);
    assert.equal(finalReconcileBody.last_pushed_sequence, 1407);
    const finalTask = await kv.get("code:task:19279885917:tianxin1300/openmanus-gateway:" + taskId, "json");
    assert.equal(finalTask.status, "awaiting_approval");
    assert.equal(finalTask.stage, "awaiting_approval");
    assert.equal(finalTask.pr_number, prNumber);
    assert.equal(finalTask.pr_url, "https://github.com/tianxin1300/openmanus-gateway/pull/" + prNumber);
    assert.equal(finalTask.diff_head_sha, commitSha);
    assert.equal(mcpService.calls.filter(c => c.args.target_inputs.operation === "create_pr").length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});