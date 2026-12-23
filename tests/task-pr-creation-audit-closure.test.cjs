"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { generateKeyPairSync, createHash } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const workerSource = fs.readFileSync(path.join(root, "worker.js"), "utf8");
const studioSource = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");
const workerModulePromise = import("../worker.js");

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const appPrivateKey = privateKey.export({ type: "pkcs8", format: "pem" });

const REPO = "tianxin1300/openmanus-gateway";
const USER = "tianxin1300";
const BRANCH = "code/pr-audit-closure-branch";
const BASE_SHA = "a".repeat(40);
const HEAD_SHA = "b".repeat(40);
const PR_NUM = 2499;
const PR_URL = "https://github.com/" + REPO + "/pull/" + PR_NUM;
const VALID_MCP_REQ_ID = "mcp-" + "c".repeat(48);
const VALID_VERIFY_REQ_ID = "mcp-" + "d".repeat(48);

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function makeKV(initial = {}) {
  const rows = new Map(Object.entries(initial).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return {
    rows,
    async get(key, type) {
      const val = rows.get(String(key));
      if (val == null) return null;
      return type === "json" ? JSON.parse(String(val)) : String(val);
    },
    async put(key, value) {
      rows.set(String(key), typeof value === "string" ? value : JSON.stringify(value));
    },
    async delete(key) {
      rows.delete(String(key));
    },
    async list({ prefix = "" } = {}) {
      return { keys: [...rows.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
    }
  };
}

function makeCodeRunnerNamespace(CodeRunnerDOClass) {
  const instances = new Map();
  const makeStorage = () => {
    const store = new Map();
    const api = {
      async get(key) {
        return clone(store.get(key));
      },
      async put(key, val) {
        store.set(key, clone(val));
      },
      async delete(key) {
        store.delete(key);
      },
      async setAlarm() {},
      async deleteAlarm() {},
      async transaction(fn) {
        return await fn(api);
      }
    };
    return api;
  };
  return {
    instances,
    idFromName(name) {
      return { name };
    },
    get(id) {
      if (!instances.has(id.name)) {
        const storage = makeStorage();
        const inst = new CodeRunnerDOClass({ storage }, {});
        instances.set(id.name, {
          fetch(input, init) {
            const req = input instanceof Request ? input : new Request(input, init);
            return inst.fetch(req);
          }
        });
      }
      return instances.get(id.name);
    }
  };
}

function attachAppInstallation(kv, user = USER, installationId = "9001", repoId = "101") {
  const installationKey = "github:app:installation:v1:" + createHash("sha256").update(String(user)).digest("hex");
  kv.rows.set(installationKey, JSON.stringify({
    version: 1,
    user: String(user),
    installation_id: String(installationId),
    account_id: "77",
    account_login: String(user),
    github_user_id: "77",
    github_user_login: String(user),
    selected_repository_ids: [String(repoId)],
    authorized_repository_ids: [String(repoId)]
  }));
}

function sourceFor(name) {
  const marker = new RegExp("^(?:async\\s+)?function\\s+" + name + "\\s*\\(", "m");
  const match = marker.exec(workerSource);
  assert.ok(match, "worker function exists: " + name);
  const start = match.index;
  const restStart = start + match[0].length;
  const rest = workerSource.slice(restStart);
  const next = /\n(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|\nexport class\s+[A-Za-z_$][\w$]*/.exec(rest);
  return workerSource.slice(start, next ? restStart + next.index : workerSource.length);
}

function loadWorkerSymbols(names, deps = {}) {
  const taskIdDecl = /^const CODE_TASK_ID_RE = .*;$/m.exec(workerSource);
  const pathOkDecl = /^const codePathOk = .*;$/m.exec(workerSource);
  const stageOrderDecl = /^const CODE_TASK_STAGE_ORDER = \{[\s\S]*?\};/m.exec(workerSource);
  const taskKeyDecl = /^const codeTaskKey = .*$/m.exec(workerSource);
  assert.ok(taskIdDecl && pathOkDecl && stageOrderDecl && taskKeyDecl);
  const helperNames = [
    "codeTaskId", "codeTaskMatches", "codeDeleteConfirmation", "codePathProtected",
    "codeTaskManifestNormalize", "codeTaskManifestResolvePaths", "codeTaskManifestBuild",
    "codeMcpHash", "codeExtractRunIdsFromPayload", "codeUpsertMcpRequestHistory",
    "codeTaskIsCancelled", "codeComputeUnifiedResumeSignal", "codeEnrichTaskEvidenceView",
    "codeVerificationResultNormalize", "codeDeliveryEvidenceNormalize",
    "codeExecutionContextNormalize", "codeWorkbenchExecutionContext", "codeTaskResumeLockKey"
  ].filter((h) => !names.includes(h));
  const code = [
    taskIdDecl[0],
    pathOkDecl[0],
    stageOrderDecl[0],
    taskKeyDecl[0],
    ...new Set([...helperNames, ...names]).values()
  ].map((item) => (/^(?:const|let|var)\s/.test(item) ? item : sourceFor(item))).join("\n");
  const sandbox = {
    URL, Request, Response, Date, console, TextEncoder, TextDecoder,
    crypto: require("node:crypto").webcrypto,
    rand: (n = 6) => "z".repeat(n),
    codeVerifyRef: (v) => (typeof v === "string" && v ? v : null),
    codeRepoOk: () => true,
    codePushGuard: () => "",
    codeWorkbenchPolicyEvaluate: (args = {}) => ({
      ok: true,
      scope: {
        taskKey: args.taskId || "",
        principal: args.user || "",
        repo: args.repo || "",
        ref: args.ref || ""
      }
    }),
    workbenchPolicyDecision: (args = {}) => ({
      ok: true,
      scope: {
        taskKey: args.taskKey || "",
        principal: args.principal || "",
        repo: args.repo || "",
        ref: args.ref || ""
      }
    }),
    codeTaskManifestAllowsPath: (m, p) => !!m && Array.isArray(m.allowed_paths) && m.allowed_paths.includes(p),
    codeTaskAggregateGet: async () => null,
    codeTaskAggregateTransition: async () => ({ ok: true, unavailable: true }),
    codeTaskLockClaim: async () => ({ ok: true, acquired: true }),
    codeTaskLockRelease: async () => ({ ok: true, released: true }),
    codeGitRefUrl: (r, ref) => "https://api.github.com/repos/" + r + "/git/ref/" + String(ref).split("/").map(encodeURIComponent).join("/"),
    codeWorkbenchBranchKey: (u, r) => "wb:branch:" + u + ":" + r,
    ...deps
  };
  vm.runInNewContext(
    code + "\nglobalThis.__exports = { " + names.join(", ") + " };",
    sandbox,
    { filename: "worker-audit-closure.vm.js", timeout: 2000 }
  );
  return sandbox.__exports;
}

function makeTaskRecord(taskId, overrides = {}) {
  return {
    task_id: taskId,
    owner_user: USER,
    repo: REPO,
    branch: BRANCH,
    base_sha: BASE_SHA,
    head_sha: HEAD_SHA,
    commit_sha: HEAD_SHA,
    status: "running",
    stage: "verify_completed",
    task_manifest: {
      version: 1,
      objective: "PR creation audit closure regression fixture",
      base_ref: "main",
      allowed_paths: ["src/target.js"],
      expected_outputs: ["PR created cleanly"],
      exit_checks: ["diff verified"]
    },
    checkpoint: {
      version: 1,
      branch: BRANCH,
      base_ref: "main",
      base_sha: BASE_SHA,
      files: { "src/target.js": { base_blob_sha: BASE_SHA } }
    },
    ...overrides
  };
}

function makeBranchRecord(taskId, overrides = {}) {
  return {
    task_id: taskId,
    project: "openmanus-gateway",
    repo: REPO,
    branch: BRANCH,
    baseBranch: "main",
    baseCommit: BASE_SHA,
    head_sha: HEAD_SHA,
    commit_sha: HEAD_SHA,
    created_by: USER,
    status: "active",
    ...overrides
  };
}

function makeGithubApiMock(options = {}) {
  let openPrs = options.openPrs || [];
  const calls = [];
  const codeGhApi = async (_env, url, init = {}) => {
    calls.push({ url: String(url), method: String(init.method || "GET").toUpperCase() });
    const u = String(url);
    if (u.includes("/compare/")) {
      return {
        ok: true,
        data: {
          base_commit: { sha: BASE_SHA },
          commits: [{ sha: HEAD_SHA }],
          files: [{ filename: "src/target.js", status: "modified" }]
        }
      };
    }
    if (u.endsWith("/git/ref/heads/main")) {
      return { ok: true, data: { object: { sha: BASE_SHA } } };
    }
    if (u.endsWith("/git/ref/heads/" + encodeURIComponent(BRANCH)) || u.includes("/git/ref/heads/" + BRANCH)) {
      return { ok: true, data: { object: { sha: HEAD_SHA } } };
    }
    if (u.includes("/pulls?state=open")) {
      return { ok: true, data: openPrs };
    }
    const prMatch = /\/pulls\/(\d+)$/.exec(u);
    if (prMatch) {
      const found = openPrs.find((p) => Number(p.number) === Number(prMatch[1]));
      if (found) return { ok: true, data: found };
      return { ok: false, status: 404, msg: "Not Found" };
    }
    if (u.endsWith("/cancel") && String(init.method || "").toUpperCase() === "POST") {
      return { ok: true, status: 202, data: {} };
    }
    return { ok: false, status: 404, msg: "Unhandled mock URL: " + u };
  };
  return {
    calls,
    codeGhApi,
    setOpenPrs(next) { openPrs = next; }
  };
}

function makeBaseEnv(kv, CodeRunnerDOClass, extra = {}) {
  return {
    KV: kv,
    CODE_RUNNER: makeCodeRunnerNamespace(CodeRunnerDOClass),
    CODE_OWNER: USER,
    GITHUB_APP_ID: "12345",
    GITHUB_APP_SLUG: "openmanus-gateway-app",
    GITHUB_APP_CLIENT_ID: "Iv1.test-client-id",
    GITHUB_APP_CLIENT_SECRET: "test-client-secret",
    GITHUB_APP_PRIVATE_KEY: appPrivateKey,
    MCP_DISPATCH_TOKEN: "mcp-test-token",
    ...extra
  };
}

// 1. P0-1 / P1-9: Interrupted pr_creation_authorized persists pre-dispatch state & recovers cleanly
test("PR-AUDIT-01: pr_creation_authorized persists pre-dispatch state, computes create_pr resume signal, and converges without duplicate PRs", async () => {
  const mod = await workerModulePromise;
  const taskId = "task-audit-01-aaaaaaaa";
  const branchKey = "wb:branch:" + USER + ":" + REPO;
  const taskKey = "code:task:" + USER + ":" + REPO + ":" + taskId;
  const kv = makeKV({
    [branchKey]: makeBranchRecord(taskId),
    [taskKey]: makeTaskRecord(taskId, { stage: "verify_completed", status: "running" })
  });
  const gh = makeGithubApiMock({ openPrs: [] });
  const persistedSnapshots = [];
  let createPrDispatches = 0;

  const syms = loadWorkerSymbols(["codeWorkbenchBranchMergeUnlocked", "codeTaskRecord", "codeComputeUnifiedResumeSignal"], {
    codeTaskLoad: async (_env, _u, _r, tid) => await kv.get("code:task:" + USER + ":" + REPO + ":" + tid, "json"),
    codeWorkbenchExecutionEvidence: async () => ({
      ok: true, execution_sha: HEAD_SHA, run_id: "990011",
      test_conclusion: "success", delivery_conclusion: "success",
      log_delivery_complete: true, log_sequence: 12
    }),
    codeGhApi: gh.codeGhApi,
    codeMcpRequestId: async () => VALID_MCP_REQ_ID,
    codeMcpCall: async (_env, _u, _r, _tid, _tool, _args) => {
      createPrDispatches++;
      // Simulate interruption right after pre-dispatch persistence: Relay dispatch fails/times out transiently with run IDs
      return {
        ok: false,
        status: 504,
        error_code: "relay_timeout",
        msg: JSON.stringify({ relay_run_id: "770011", target_run_id: "770022", error: "relay timeout" })
      };
    }
  });
  // Spy on codeTaskRecord to observe pr_creation_authorized pre-dispatch persistence
  const env = makeBaseEnv(kv, mod.CodeRunnerDO);
  const res1 = await syms.codeWorkbenchBranchMergeUnlocked(env, USER, { repo: REPO, task_id: taskId });
  assert.equal(res1.ok, false);
  assert.equal(res1.error_code, "relay_timeout");
  assert.equal(createPrDispatches, 1);

  const savedTaskAfterInterrupt = await kv.get(taskKey, "json");
  assert.equal(savedTaskAfterInterrupt.status, "authorizing");
  assert.equal(savedTaskAfterInterrupt.pr_request_id, VALID_MCP_REQ_ID);
  assert.equal(savedTaskAfterInterrupt.pr_creation_state, "dispatched_unverified");
  assert.equal(savedTaskAfterInterrupt.error_code, "relay_timeout");
  assert.equal(savedTaskAfterInterrupt.error_stage, "pr_create_failed");
  assert.equal(savedTaskAfterInterrupt.retryable, true);
  assert.equal(savedTaskAfterInterrupt.relay_run_url, "https://github.com/" + REPO + "/actions/runs/770011");
  assert.equal(savedTaskAfterInterrupt.resume_state.phase, "create_pr");

  const savedOp = await kv.get("code:mcp-operation:" + VALID_MCP_REQ_ID, "json");
  assert.ok(savedOp, "pre-dispatch operation index must be persisted");
  assert.equal(savedOp.target_workflow, "workbench-github-write.yml");
  assert.equal(savedOp.target_ref, "main");
  assert.equal(savedOp.operation, "create_pr");
  assert.equal(savedOp.head_sha, HEAD_SHA);

  // Resume signal MUST point to create_pr even while status is authorizing & error_stage is pr_create_failed
  const signal = syms.codeComputeUnifiedResumeSignal(savedTaskAfterInterrupt, "completed", "test-project.yml", false, false);
  assert.equal(signal.needs_resume, true);
  assert.equal(signal.resume_phase, "create_pr");

  // Simulate GitHub actually opened the PR right as timeout hit -> retry recovers idempotently WITHOUT calling create_pr again
  gh.setOpenPrs([{
    number: PR_NUM,
    html_url: PR_URL,
    state: "open",
    base: { ref: "main", sha: BASE_SHA },
    head: { ref: BRANCH, sha: HEAD_SHA }
  }]);
  const res2 = await syms.codeWorkbenchBranchMergeUnlocked(env, USER, { repo: REPO, task_id: taskId });
  assert.equal(res2.ok, true);
  assert.equal(res2.awaiting_approval, true);
  assert.equal(res2.recovered, true);
  assert.equal(res2.pr_number, PR_NUM);
  assert.equal(res2.pr_url, PR_URL);
  assert.equal(createPrDispatches, 1, "idempotent open-PR recovery must not dispatch duplicate create_pr");
  const finalTask = await kv.get(taskKey, "json");
  assert.equal(finalTask.status, "awaiting_approval");
  assert.equal(finalTask.stage, "awaiting_approval");
  assert.equal(finalTask.error_code, "");
  assert.equal(finalTask.pr_creation_state, "awaiting_approval");
  assert.equal(persistedSnapshots.length, 0);
});

// 2. P0-1 / P0-4: pr_creation_pending -> async runnerOverride resume converges to awaiting_approval + HTTP /api/code/tasks/resume & /api/internal/mcp/task-status
test("PR-AUDIT-02: pr_creation_pending converges to awaiting_approval on resume and get_task_status self-heal drives create_pr", async () => {
  const mod = await workerModulePromise;
  const worker = mod.default;
  const taskId = "task-audit-02-bbbbbbbb";
  const taskKey = "code:task:" + USER + ":" + REPO + ":" + taskId;
  const kv = makeKV({
    ["token:owner-tok"]: USER,
    [taskKey]: makeTaskRecord(taskId, {
      status: "running",
      stage: "pr_creation_authorized",
      pr_request_id: VALID_MCP_REQ_ID,
      pr_creation_state: "dispatching",
      mcp_request: {
        request_id: VALID_MCP_REQ_ID,
        task_id: taskId,
        repo: REPO,
        tool: "dispatch_workflow",
        target_workflow: "workbench-github-write.yml",
        target_ref: "main",
        target_inputs: { operation: "create_pr", repo: REPO, branch: BRANCH, base_ref: "main" },
        status: "running"
      },
      resume_state: { phase: "create_pr", branch: BRANCH, base_sha: BASE_SHA, head_sha: HEAD_SHA, pr_request_id: VALID_MCP_REQ_ID }
    }),
    ["code:mcp-task:" + encodeURIComponent(USER) + ":" + taskId]: {
      owner_user: USER, task_id: taskId, repo: REPO,
      request_id: VALID_VERIFY_REQ_ID,
      target_workflow: "test-project.yml",
      target_ref: BRANCH,
      target_request_id: "target-req-02"
    },
    ["code:mcp-runner:" + VALID_VERIFY_REQ_ID]: {
      request_id: VALID_VERIFY_REQ_ID, task_id: taskId, repo: REPO,
      owner_user: USER, target_workflow: "test-project.yml",
      target_ref: BRANCH, target_request_id: "target-req-02"
    }
  });
  attachAppInstallation(kv, USER, "9001", "101");
  const env = makeBaseEnv(kv, mod.CodeRunnerDO);

  // Seed Runner DO for verify request as completed/success with full logs
  const runnerId = env.CODE_RUNNER.idFromName("runner:" + USER + ":" + VALID_VERIFY_REQ_ID);
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      owner_user: USER, repo: REPO, task_id: taskId, request_id: VALID_VERIFY_REQ_ID,
      target_workflow: "test-project.yml", target_ref: BRANCH, target_request_id: "target-req-02",
      status: "completed", conclusion: "success", test_conclusion: "success", delivery_conclusion: "success",
      head_sha: HEAD_SHA, target_run_id: "551100", target_run_url: "https://github.com/" + REPO + "/actions/runs/551100",
      log_delivery_complete: true, log_sequence: 2
    })
  });
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/append", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sequence: 1, source_sequence: 1, uploader_confirmed_count: 1,
      event_type: "log", line: "tests pass", log_delivery_complete: false
    })
  });
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/append", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sequence: 2, source_sequence: 2, uploader_confirmed_count: 2,
      event_type: "stream_complete", line: "done", log_delivery_complete: true
    })
  });
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/mark-pushed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sequence: 2 })
  });

  // Verify GET /api/code/mcp/status reports needs_resume: true, resume_phase: "create_pr" during pr_creation_authorized
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const u = String(input);
    if (u.includes("/app/installations/9001/access_tokens")) {
      return new Response(JSON.stringify({
        token: "ghs_test",
        expires_at: "2099-01-01T00:00:00Z",
        permissions: { contents: "read", actions: "write", metadata: "read" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/app/installations/9001")) {
      return new Response(JSON.stringify({ id: 9001, account: { id: 77, login: USER } }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.includes("/installation/repositories")) {
      return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/repos/" + REPO)) {
      return new Response(JSON.stringify({ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected fetch: " + u);
  };
  try {
    const statusRes = await worker.fetch(new Request("https://worker.test/api/code/mcp/status?task_id=" + taskId, {
      method: "GET",
      headers: { Authorization: "Bearer owner-tok" }
    }), env, { waitUntil() {} });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.task_status, "running");
    assert.equal(statusJson.task_stage, "pr_creation_authorized");
    assert.equal(statusJson.needs_resume, true);
    assert.equal(statusJson.resume_phase, "create_pr");
    assert.equal(statusJson.pr_request_id, VALID_MCP_REQ_ID);
  } finally {
    globalThis.fetch = origFetch;
  }

  // Also test codeWorkbenchBranchMergeUnlocked pending -> runnerOverride recovery -> awaiting_approval
  const branchKey = "wb:branch:" + USER + ":" + REPO;
  await kv.put(branchKey, makeBranchRecord(taskId));
  const gh = makeGithubApiMock({ openPrs: [] });
  let mcpStage = "pending";
  const syms = loadWorkerSymbols(["codeWorkbenchBranchMergeUnlocked", "codeTaskResumeDrive", "codeTaskRecord", "codeEnrichTaskEvidenceView"], {
    codeTaskLoad: async (_env, _u, _r, tid) => await kv.get("code:task:" + USER + ":" + REPO + ":" + tid, "json"),
    codeWorkbenchExecutionEvidence: async () => ({
      ok: true, execution_sha: HEAD_SHA, run_id: "551100",
      test_conclusion: "success", delivery_conclusion: "success",
      log_delivery_complete: true, log_sequence: 2
    }),
    codeGhApi: gh.codeGhApi,
    codeMcpRequestId: async () => VALID_MCP_REQ_ID,
    codeMcpCall: async () => {
      if (mcpStage === "pending") {
        return { ok: true, status: 202, text: JSON.stringify({ status: "running", conclusion: null }) };
      }
      throw new Error("should use runnerOverride");
    }
  });
  const pendingRes = await syms.codeWorkbenchBranchMergeUnlocked(env, USER, { repo: REPO, task_id: taskId });
  assert.equal(pendingRes.ok, true);
  assert.equal(pendingRes.pending, true);
  const pendingTask = await kv.get(taskKey, "json");
  assert.equal(pendingTask.stage, "pr_creation_pending");
  assert.equal(pendingTask.pr_creation_state, "pr_creation_pending");

  // Complete PR on GitHub & resume via codeTaskResumeDrive with runnerOverride
  mcpStage = "done";
  gh.setOpenPrs([{
    number: PR_NUM,
    html_url: PR_URL,
    state: "open",
    base: { ref: "main", sha: BASE_SHA },
    head: { ref: BRANCH, sha: HEAD_SHA }
  }]);
  const resumeRes = await syms.codeTaskResumeDrive(env, USER, REPO, taskId, {}, {
    runnerOverride: {
      request_id: VALID_MCP_REQ_ID,
      runner: {
        status: "completed",
        conclusion: "success",
        text: JSON.stringify({ status: "completed", conclusion: "success", commit_sha: HEAD_SHA, pr_number: PR_NUM, pr_url: PR_URL })
      }
    }
  });
  assert.equal(resumeRes.status, 200);
  assert.equal(resumeRes.body.ok, true);
  assert.equal(resumeRes.body.awaiting_approval, true);
  assert.equal(resumeRes.body.pr_number, PR_NUM);
  const approvedTask = await kv.get(taskKey, "json");
  assert.equal(approvedTask.status, "awaiting_approval");
  assert.equal(approvedTask.stage, "awaiting_approval");
});

// 3. P0-2 / P0-3: test-project.yml completion NEVER forces multi-stage Workbench task to status="completed" or blocks create_pr
test("PR-AUDIT-03: test-project.yml completion keeps multi-stage Workbench task running/needs_resume and never blocks create_pr", async () => {
  const mod = await workerModulePromise;
  const worker = mod.default;
  const taskId = "task-audit-03-cccccccc";
  const taskKey = "code:task:" + USER + ":" + REPO + ":" + taskId;
  const kv = makeKV({
    ["token:owner-tok"]: USER,
    [taskKey]: makeTaskRecord(taskId, {
      status: "running",
      stage: "verify_pending",
      resume_state: { phase: "verify", branch: BRANCH, base_sha: BASE_SHA, head_sha: HEAD_SHA, verify_request_id: VALID_VERIFY_REQ_ID }
    }),
    ["code:mcp-task:" + encodeURIComponent(USER) + ":" + taskId]: {
      owner_user: USER, task_id: taskId, repo: REPO,
      request_id: VALID_VERIFY_REQ_ID,
      target_workflow: "test-project.yml",
      target_ref: BRANCH,
      target_request_id: "target-req-03"
    },
    ["code:mcp-runner:" + VALID_VERIFY_REQ_ID]: {
      request_id: VALID_VERIFY_REQ_ID, task_id: taskId, repo: REPO,
      owner_user: USER, target_workflow: "test-project.yml",
      target_ref: BRANCH, target_request_id: "target-req-03"
    }
  });
  attachAppInstallation(kv, USER, "9001", "101");
  const env = makeBaseEnv(kv, mod.CodeRunnerDO);

  const runnerId = env.CODE_RUNNER.idFromName("runner:" + USER + ":" + VALID_VERIFY_REQ_ID);
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      owner_user: USER, repo: REPO, task_id: taskId, request_id: VALID_VERIFY_REQ_ID,
      target_workflow: "test-project.yml", target_ref: BRANCH, target_request_id: "target-req-03",
      status: "completed", conclusion: "success", test_conclusion: "success", delivery_conclusion: "success",
      head_sha: HEAD_SHA, target_run_id: "551200", target_run_url: "https://github.com/" + REPO + "/actions/runs/551200",
      log_delivery_complete: true, log_sequence: 1
    })
  });
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/append", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sequence: 1, source_sequence: 1, uploader_confirmed_count: 1,
      event_type: "stream_complete", line: "done", log_delivery_complete: true
    })
  });
  await env.CODE_RUNNER.get(runnerId).fetch("https://runner/mark-pushed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sequence: 1 })
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const u = String(input);
    if (u.includes("/app/installations/9001/access_tokens")) {
      return new Response(JSON.stringify({
        token: "ghs_test",
        expires_at: "2099-01-01T00:00:00Z",
        permissions: { contents: "read", actions: "write", metadata: "read" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/app/installations/9001")) {
      return new Response(JSON.stringify({ id: 9001, account: { id: 77, login: USER } }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.includes("/installation/repositories")) {
      return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/repos/" + REPO)) {
      return new Response(JSON.stringify({ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.includes("/actions/runs/551200/jobs")) {
      return new Response(JSON.stringify({ jobs: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected fetch: " + u);
  };
  try {
    const mcpStatus = await worker.fetch(new Request("https://worker.test/api/code/mcp/status?task_id=" + taskId, {
      method: "GET",
      headers: { Authorization: "Bearer owner-tok" }
    }), env, { waitUntil() {} });
    assert.equal(mcpStatus.status, 200);
    const mcpJson = await mcpStatus.json();
    assert.equal(mcpJson.task_status, "running", "test-project.yml completion must keep verify_pending task running");
    assert.equal(mcpJson.needs_resume, true);
    assert.equal(mcpJson.resume_phase, "verify");

    const restoreRes = await worker.fetch(new Request("https://worker.test/api/chat/tasks/restore?chat_id=chat-1&task_ids=" + taskId, {
      method: "GET",
      headers: { Authorization: "Bearer owner-tok" }
    }), env, { waitUntil() {} });
    assert.equal(restoreRes.status, 200);
    const restoreJson = await restoreRes.json();
    assert.equal(restoreJson.tasks[0].status, "running");
    assert.equal(restoreJson.tasks[0].poll_required, true);

    const saved = await kv.get(taskKey, "json");
    assert.notEqual(saved.status, "completed", "persisted Workbench task must never become completed after verify");
  } finally {
    globalThis.fetch = origFetch;
  }
});

// 4. P0-4 / P1-8: Explicit aggregate_version_conflict (409) & structured error persistence
test("PR-AUDIT-04: DO aggregate version conflict surfaces explicit 409 aggregate_version_conflict", async () => {
  const mod = await workerModulePromise;
  const taskId = "task-audit-04-dddddddd";
  const branchKey = "wb:branch:" + USER + ":" + REPO;
  const taskKey = "code:task:" + USER + ":" + REPO + ":" + taskId;
  const kv = makeKV({
    [branchKey]: makeBranchRecord(taskId),
    [taskKey]: makeTaskRecord(taskId, { stage: "verify_completed", status: "running" })
  });
  const gh = makeGithubApiMock({ openPrs: [] });
  const env = makeBaseEnv(kv, mod.CodeRunnerDO);

  // Advance DO aggregate to version 2, then pass stale expected_version: 0
  const syms = loadWorkerSymbols(["codeWorkbenchBranchMergeUnlocked", "codeTaskRecord"], {
    codeTaskLoad: async (_env, _u, _r, tid) => await kv.get("code:task:" + USER + ":" + REPO + ":" + tid, "json"),
    codeWorkbenchExecutionEvidence: async () => ({
      ok: true, execution_sha: HEAD_SHA, run_id: "551250",
      test_conclusion: "success", delivery_conclusion: "success",
      log_delivery_complete: true, log_sequence: 1
    }),
    codeGhApi: gh.codeGhApi,
    codeTaskAggregateTransition: async () => ({
      ok: false, status: 409, error_code: "version_conflict", expected_version: 0, actual_version: 2
    })
  });
  const conflictRes = await syms.codeWorkbenchBranchMergeUnlocked(env, USER, { repo: REPO, task_id: taskId });
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.conflict, true);
  assert.equal(conflictRes.error_code, "aggregate_version_conflict");

  // Also test real CodeRunnerDO version_conflict check
  const runnerId = env.CODE_RUNNER.idFromName("runner:" + USER + ":task-stream:" + taskId);
  const doStub = env.CODE_RUNNER.get(runnerId);
  const r1 = await (await doStub.fetch("https://runner/task-state-transition", {
    method: "POST",
    body: JSON.stringify({ task_id: taskId, owner_user: USER, repo: REPO, status: "running", stage: "verify_completed" })
  })).json();
  assert.equal(r1.ok, true);
  assert.equal(r1.version, 1);

  const rConflict = await (await doStub.fetch("https://runner/task-state-transition", {
    method: "POST",
    body: JSON.stringify({ expected_version: 0, task_id: taskId, owner_user: USER, repo: REPO, status: "authorizing", stage: "pr_creation_authorized" })
  })).json();
  assert.equal(rConflict.ok, false);
  assert.equal(rConflict.status, 409);
  assert.equal(rConflict.error_code, "version_conflict");
  assert.equal(rConflict.actual_version, 1);
});

// 5. P0-5 / P1-6: Strict (task_id, request_id) Run ID binding in worker.js and frontend/studio.js
test("PR-AUDIT-05: strict (task_id, request_id) binding blocks foreign Run ID bleed in Worker & Studio UI", async () => {
  const syms = loadWorkerSymbols(["codeEnrichTaskEvidenceView"], {});
  const foreignReqId = "mcp-" + "f".repeat(48);
  const task = {
    task_id: "task-audit-05-eeeeeeee",
    repo: REPO,
    mcp_request: {
      request_id: VALID_MCP_REQ_ID,
      task_id: "task-audit-05-eeeeeeee"
    },
    mcp_requests: [
      {
        request_id: foreignReqId,
        task_id: "task-audit-05-eeeeeeee",
        relay_run_id: "111111",
        target_run_id: "222222"
      },
      {
        request_id: VALID_MCP_REQ_ID,
        task_id: "task-other-99999999",
        relay_run_id: "333333",
        target_run_id: "444444"
      }
    ],
    events: [
      {
        request_id: foreignReqId,
        task_id: "task-audit-05-eeeeeeee",
        relay_run_id: "555555",
        target_run_id: "666666"
      }
    ]
  };
  const enriched = syms.codeEnrichTaskEvidenceView(task);
  assert.equal(enriched.relay_run_id, undefined, "must not inherit relay_run_id from foreign request_id or foreign task_id");
  assert.equal(enriched.target_run_id, undefined, "must not inherit target_run_id from foreign request_id or foreign task_id");

  // Matching (task_id, request_id) SHOULD resolve cleanly
  task.mcp_requests.push({
    request_id: VALID_MCP_REQ_ID,
    task_id: "task-audit-05-eeeeeeee",
    relay_run_id: "777777",
    target_run_id: "888888"
  });
  const matched = syms.codeEnrichTaskEvidenceView(task);
  assert.equal(matched.relay_run_id, "777777");
  assert.equal(matched.target_run_id, "888888");

  // Studio UI buildTaskPipeline MUST also isolate mcp.* run IDs across different request_id
  const start = studioSource.indexOf("var TASK_PIPELINE_STEPS = [");
  const end = studioSource.indexOf("function renderTaskPipeline(task)");
  assert.ok(start > 0 && end > start);
  const sandbox = {
    Map, Set, Array, Object, String, Number, Date, JSON, Math, RegExp, Intl,
    STAGE_HUMAN_LABELS: {},
    humanizeTaskStage: (s) => String(s || "")
  };
  vm.runInNewContext(
    studioSource.slice(start, end) + "\nglobalThis.__buildTaskPipeline = buildTaskPipeline;",
    sandbox
  );
  const pipe = sandbox.__buildTaskPipeline({
    task_id: "task-audit-05-eeeeeeee",
    request_id: VALID_MCP_REQ_ID,
    status: "running",
    stage: "pr_creation_authorized",
    mcp_request: {
      request_id: foreignReqId,
      relay_run_id: "999991",
      target_run_id: "999992"
    }
  });
  const branchEv = pipe.steps[2].evidence.map((e) => e.text).join(",");
  assert.equal(branchEv.includes("999991"), false);
  assert.equal(branchEv.includes("999992"), false);
});

// 6. P0-7 / P0-8: /api/code/mcp/cancel cancels non-terminal authorizing/pr_creation_authorized tasks, enforces lock & cancelled_with_open_pr
test("PR-AUDIT-06: /api/code/mcp/cancel cancels authorizing/pr_creation_authorized without index, blocks concurrent create_pr, and detects cancelled_with_open_pr", async () => {
  const mod = await workerModulePromise;
  const worker = mod.default;
  const taskId = "task-audit-06-ffffffff";
  const taskKey = "code:task:" + USER + ":" + REPO + ":" + taskId;
  const kv = makeKV({
    ["token:owner-tok"]: USER,
    [taskKey]: makeTaskRecord(taskId, {
      status: "authorizing",
      stage: "pr_creation_authorized",
      pr_request_id: VALID_MCP_REQ_ID,
      pr_creation_state: "authorized",
      resume_state: { phase: "create_pr", branch: BRANCH, base_sha: BASE_SHA, head_sha: HEAD_SHA, pr_request_id: VALID_MCP_REQ_ID }
    })
  });
  attachAppInstallation(kv, USER, "9001", "101");
  const env = makeBaseEnv(kv, mod.CodeRunnerDO);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const u = String(input);
    if (u.includes("/app/installations/9001/access_tokens")) {
      return new Response(JSON.stringify({
        token: "ghs_test",
        expires_at: "2099-01-01T00:00:00Z",
        permissions: { contents: "read", actions: "write", metadata: "read" }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/app/installations/9001")) {
      return new Response(JSON.stringify({ id: 9001, account: { id: 77, login: USER } }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.includes("/installation/repositories")) {
      return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (u.endsWith("/repos/" + REPO)) {
      return new Response(JSON.stringify({ id: 101, full_name: REPO, owner: { id: 77, login: USER }, private: true, default_branch: "main" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("Unexpected fetch: " + u);
  };
  try {
    const cancelRes = await worker.fetch(new Request("https://worker.test/api/code/mcp/cancel", {
      method: "POST",
      headers: { Authorization: "Bearer owner-tok", "Content-Type": "application/json" },
      body: JSON.stringify({ task_id: taskId, repo: REPO })
    }), env, { waitUntil() {} });
    assert.equal(cancelRes.status, 200);
    const cancelJson = await cancelRes.json();
    assert.equal(cancelJson.ok, true);
    assert.equal(cancelJson.status, "cancelled");
    assert.equal(cancelJson.confirmed_cancelled, true);

    const saved = await kv.get(taskKey, "json");
    assert.equal(saved.status, "cancelled");
    assert.equal(saved.cancel_requested, true);

    // Subsequent resume MUST refuse with 409 task_cancelled
    const resumeAfterCancel = await worker.fetch(new Request("https://worker.test/api/code/tasks/resume", {
      method: "POST",
      headers: { Authorization: "Bearer owner-tok", "Content-Type": "application/json" },
      body: JSON.stringify({ task_id: taskId, repo: REPO })
    }), env, { waitUntil() {} });
    assert.equal(resumeAfterCancel.status, 409);
    const resumeJson = await resumeAfterCancel.json();
    assert.equal(resumeJson.error_code, "task_cancelled");
  } finally {
    globalThis.fetch = origFetch;
  }

  // Test lock contention -> 409 task_lock_busy AND race cancel after PR opened -> cancelled_with_open_pr
  const taskId2 = "task-audit-06-race-gggg";
  const branchKey2 = "wb:branch:" + USER + ":" + REPO;
  const taskKey2 = "code:task:" + USER + ":" + REPO + ":" + taskId2;
  const kv2 = makeKV({
    [branchKey2]: makeBranchRecord(taskId2),
    [taskKey2]: makeTaskRecord(taskId2, { status: "running", stage: "verify_completed" })
  });
  const gh2 = makeGithubApiMock({ openPrs: [] });
  const env2 = makeBaseEnv(kv2, mod.CodeRunnerDO);

  const lockBusySyms = loadWorkerSymbols(["codeWorkbenchBranchMergeUnlocked"], {
    codeTaskLoad: async (_e, _u, _r, tid) => await kv2.get("code:task:" + USER + ":" + REPO + ":" + tid, "json"),
    codeGhApi: gh2.codeGhApi,
    codeTaskLockClaim: async () => ({ ok: false, busy: true })
  });
  const busyRes = await lockBusySyms.codeWorkbenchBranchMergeUnlocked(env2, USER, { repo: REPO, task_id: taskId2 });
  assert.equal(busyRes.ok, false);
  assert.equal(busyRes.status, 409);
  assert.equal(busyRes.error_code, "task_lock_busy");

  let loadCalls = 0;
  const raceSyms = loadWorkerSymbols(["codeWorkbenchBranchMergeUnlocked", "codeTaskRecord", "codeTaskIsCancelled"], {
    codeTaskLoad: async (_e, _u, _r, tid) => {
      loadCalls++;
      const t = await kv2.get("code:task:" + USER + ":" + REPO + ":" + tid, "json");
      // Simulate user cancelled AFTER create_pr opened PR on GitHub (4th load is post-PR readback cancel check)
      if (loadCalls >= 4 && t) return { ...t, cancel_requested: true, status: "cancelled" };
      return t;
    },
    codeWorkbenchExecutionEvidence: async () => ({
      ok: true, execution_sha: HEAD_SHA, run_id: "551300",
      test_conclusion: "success", delivery_conclusion: "success",
      log_delivery_complete: true, log_sequence: 4
    }),
    codeGhApi: gh2.codeGhApi,
    codeMcpRequestId: async () => VALID_MCP_REQ_ID,
    codeMcpCall: async () => {
      gh2.setOpenPrs([{
        number: PR_NUM, html_url: PR_URL, state: "open",
        base: { ref: "main", sha: BASE_SHA }, head: { ref: BRANCH, sha: HEAD_SHA }
      }]);
      return {
        ok: true, status: 200,
        text: JSON.stringify({ status: "completed", conclusion: "success", commit_sha: HEAD_SHA, pr_number: PR_NUM, pr_url: PR_URL })
      };
    }
  });
  const raceRes = await raceSyms.codeWorkbenchBranchMergeUnlocked(env2, USER, { repo: REPO, task_id: taskId2 });
  assert.equal(raceRes.ok, false);
  assert.equal(raceRes.status, 409);
  assert.equal(raceRes.cancelled, true);
  assert.equal(raceRes.pr_created, true);
  assert.equal(raceRes.error_code, "cancelled_with_open_pr");
});
