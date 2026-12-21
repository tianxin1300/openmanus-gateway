"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const workerSource = fs.readFileSync(path.join(root, "worker.js"), "utf8");

function sourceFor(name) {
  const marker = new RegExp("^(?:async\\s+)?function\\s+" + name + "\\s*\\(", "m");
  const match = marker.exec(workerSource);
  assert.ok(match, "worker function exists: " + name);
  const restStart = match.index + match[0].length;
  const rest = workerSource.slice(restStart);
  const next = /\n(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|\nexport class\s+[A-Za-z_$][\w$]*/.exec(rest);
  return workerSource.slice(match.index, next ? restStart + next.index : workerSource.length);
}

test("PR5A-REQID-HASH-01: codeMcpRequestId produces identical hash before and after task_id injection", async () => {
  const sandbox = { crypto: webcrypto, TextEncoder };
  vm.runInNewContext(
    sourceFor("codeMcpCanonicalJson") + "\n" +
    sourceFor("codeMcpRequestId") + "\n" +
    "globalThis.makeId = codeMcpRequestId;",
    sandbox
  );
  const user = "19279885917";
  const taskId = "task-0844d299-a2bd-4e84-8169-e07fbadf5100";
  const baseInputs = {
    operation: "create_branch",
    repo: "tianxin1300/openmanus-gateway",
    branch: "code/openmanus-gateway-1797846465553-f4527516fa689d55",
    base_ref: "main",
    expected_head_sha: "35d6150ea7b98e9c06f2307d3e6a5fabac6d52bd",
    allowed_paths_json: JSON.stringify(["docs/acceptance/task-sha-live-trial.md"]),
    message: "Workbench: create code/openmanus-gateway-1797846465553-f4527516fa689d55"
  };
  const idWithoutTaskId = await sandbox.makeId(user, taskId, "dispatch_workflow", {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: baseInputs
  });
  const idWithTaskId = await sandbox.makeId(user, taskId, "dispatch_workflow", {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: { ...baseInputs, task_id: taskId }
  });
  assert.equal(idWithoutTaskId, "mcp-9ab348ea492183f11e7dc6b4cf988885b08c6e176994124b");
  assert.equal(idWithTaskId, idWithoutTaskId);
});

test("PR5A-RECONCILE-0844D299-01: reconcile:true never discards suppliedRequestId or dispatches second create_branch", async () => {
  const repo = "tianxin1300/openmanus-gateway";
  const user = "19279885917";
  const taskId = "task-0844d299-a2bd-4e84-8169-e07fbadf5100";
  const branch = "code/openmanus-gateway-1797846465553-f4527516fa689d55";
  const baseSha = "35d6150ea7b98e9c06f2307d3e6a5fabac6d52bd";
  const allowedPath = "docs/acceptance/task-sha-live-trial.md";

  const kv = new Map();
  const recordedEvents = [];
  const bindingCalls = [];
  const runnerOps = [];
  let savedTask = {
    task_id: taskId,
    owner_user: user,
    repo,
    status: "running",
    stage: "branch_creation_pending",
    attempt: 1,
    task_manifest: { version: 1, allowed_paths: [allowedPath] },
    checkpoint: { version: 1, branch, base_ref: "main", base_sha: baseSha, files: { [allowedPath]: { base_blob_sha: null } } },
    mcp_request: null,
    mcp_requests: [],
    events: []
  };

  const sandbox = {
    URL, Request, Response, TextEncoder, TextDecoder, Date, console, Buffer,
    crypto: webcrypto,
    codeTaskId: v => String(v || ""),
    codeVerifyRef: v => (typeof v === "string" && v ? v : null),
    codePathOk: v => typeof v === "string" && !!v && !v.startsWith("/") && !v.split("/").some(p => !p || p === "." || p === ".."),
    codePathProtected: () => false,
    codeTaskManifestNormalize: v => v,
    codeTaskLoad: async () => savedTask,
    codeTaskRecord: async (_env, _u, _r, _t, patch) => {
      savedTask = {
        ...savedTask,
        ...patch,
        events: [...savedTask.events, ...(patch.event ? [patch.event] : [])]
      };
      if (patch.event) recordedEvents.push(patch.event);
      return savedTask;
    },
    codeExtractRunIdsFromPayload: (p) => ({
      relay_run_id: String(p && p.relay_run_id || ""),
      relay_run_url: "",
      target_run_id: String(p && p.target_run_id || ""),
      target_run_url: "",
      commit_sha: String(p && p.commit_sha || "")
    }),
    codeUpsertMcpRequestHistory: (arr, entry) => [...(Array.isArray(arr) ? arr.filter(x => x.request_id !== entry.request_id) : []), entry],
    githubAppAccess: async () => ({
      ok: true, token: "installation-token", installation_id: "123",
      repositories: [{ full_name: repo }]
    }),
    codeMcpFailureResult: (name, status, code, requestId, tId, summary) => ({
      ok: false, status, code, request_id: requestId, task_id: tId, msg: summary
    }),
    codeMcpSafeErrorSummary: v => String(v || "").slice(0, 300),
    codeGhApi: async () => ({ ok: true, data: { object: { sha: baseSha } } }),
    codeRunnerCall: async (_env, _u, reqId, action, payload) => {
      runnerOps.push({ reqId, action, payload });
      return { ok: true };
    },
    codeMcpClaimReplay: () => null,
    codeMcpB64url: bytes => Buffer.from(bytes).toString("base64url"),
    fetch: async () => { throw new Error("PUBLIC_FETCH_FORBIDDEN"); }
  };

  vm.runInNewContext(
    sourceFor("codeMcpCanonicalJson") + "\n" +
    sourceFor("codeMcpRequestId") + "\n" +
    sourceFor("codeMcpCall") + "\n" +
    "globalThis.subject = codeMcpCall;\nglobalThis.makeId = codeMcpRequestId;",
    sandbox
  );

  const tools = [
    { name: "dispatch_workflow", inputSchema: { type: "object", properties: { target_workflow: {}, target_ref: {}, target_inputs: {} }, required: ["target_workflow", "target_ref", "target_inputs"], additionalProperties: false } },
    { name: "get_file", inputSchema: { type: "object", properties: { repo: {}, path: {}, branch: {} }, required: ["repo", "path"], additionalProperties: false } },
    { name: "update_file", inputSchema: { type: "object", properties: { repo: {}, path: {}, branch: {}, content: {}, message: {} }, required: ["repo", "path", "content"], additionalProperties: false } }
  ];

  const env = {
    MCP_DISPATCH_TOKEN: "test-dispatch-secret",
    KV: {
      get: async (k, type) => {
        const v = kv.get(String(k));
        if (v === undefined) return null;
        return type === "json" ? JSON.parse(v) : v;
      },
      put: async (k, v) => { kv.set(String(k), String(v)); }
    },
    MY_GITHUB_MCP: {
      fetch: async (request) => {
        const rpc = await request.json();
        if (rpc.method === "tools/list") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result: { tools } }), { status: 200 });
        }
        const ctx = JSON.parse(Buffer.from(request.headers.get("X-Openmanus-Context"), "base64url").toString("utf8"));
        bindingCalls.push({ rpcId: rpc.id, contextRequestId: ctx.request_id, inputs: rpc.params.arguments.target_inputs });
        return new Response(JSON.stringify({
          jsonrpc: "2.0", id: rpc.id,
          result: { content: [{ type: "text", text: JSON.stringify({ status: "running", operation: "create_branch", relay_run_id: "50773506336", target_run_id: "50773532623" }) }] }
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
    }
  };

  const baseArgs = {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: {
      operation: "create_branch",
      repo,
      branch,
      base_ref: "main",
      expected_head_sha: baseSha,
      allowed_paths_json: JSON.stringify([allowedPath]),
      message: "Workbench: create " + branch
    }
  };

  const firstId = await sandbox.makeId(user, taskId, "dispatch_workflow", baseArgs);
  const firstArgs = {
    ...baseArgs,
    target_inputs: { ...baseArgs.target_inputs, task_id: taskId, request_id: firstId }
  };

  // Call 1: Initial create_branch dispatch (writes code:mcp-runner:<firstId> to KV)
  const r1 = await sandbox.subject(env, user, repo, taskId, "dispatch_workflow", firstArgs, {
    internalWorkbench: true,
    requestId: firstId
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.request_id, firstId);
  assert.ok(kv.has("code:mcp-runner:" + firstId), "workbench-github-write.yml runner correlation persisted");

  // Call 2: Status poll / reconcile:true while Call 1's code:mcp-runner:<firstId> is already in KV
  const r2 = await sandbox.subject(env, user, repo, taskId, "dispatch_workflow", savedTask.mcp_request.target_inputs ? {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: savedTask.mcp_request.target_inputs
  } : firstArgs, {
    internalWorkbench: true,
    requestId: firstId,
    reconcile: true
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.request_id, firstId, "reconcile:true MUST keep the exact same request_id");
  assert.equal(bindingCalls.length, 2);
  assert.equal(bindingCalls[0].contextRequestId, firstId);
  assert.equal(bindingCalls[1].contextRequestId, firstId, "NO second create_branch request_id (e.g. mcp-b33a436a...) may be minted on reconcile");
  assert.equal(recordedEvents.filter(e => e.type === "workbench_operation_started").length, 1, "reconcile must NOT emit a duplicate workbench_operation_started event");
  assert.equal(runnerOps.filter(op => op.action === "update" && op.payload && op.payload.status === "queued").length, 1, "reconcile must NOT queue a second runner");

  // Guardrail preserved: if reconcile !== true and suppliedRequestId belongs to test-project.yml runner, still allocate a distinct request_id
  const testRunnerId = "mcp-" + "e".repeat(48);
  kv.set("code:mcp-runner:" + testRunnerId, JSON.stringify({
    owner_user: user, repo, task_id: taskId, request_id: testRunnerId, target_workflow: "test-project.yml"
  }));
  const r3 = await sandbox.subject(env, user, repo, taskId, "dispatch_workflow", firstArgs, {
    internalWorkbench: true,
    requestId: testRunnerId
  });
  assert.equal(r3.ok, true);
  assert.notEqual(r3.request_id, testRunnerId, "in-flight test-project.yml runner request_id must still not be reused");
});

test("PR5A-PROPOSAL-PERSIST-01: validates allowed_paths, stores sha256 + sizes, rejects out-of-scope & oversized without truncation", async () => {
  const sandbox = { TextEncoder, Buffer, crypto: webcrypto, Date };
  sandbox.codePathOk = v => typeof v === "string" && !!v && !v.startsWith("/") && !v.split("/").some(p => !p || p === "." || p === "..");
  sandbox.codePathProtected = () => false;
  sandbox.codeTaskId = v => String(v || "");
  sandbox.codeTaskManifestNormalize = v => v;

  vm.runInNewContext(
    sourceFor("codeUnifiedPatch") + "\n" +
    sourceFor("codeMcpBase64") + "\n" +
    sourceFor("codeMcpCanonicalJson") + "\n" +
    "const CODE_PROPOSAL_MAX_UPDATE_FILE_BYTES = 37500;\n" +
    "const CODE_PROPOSAL_MAX_PATCH_B64_CHARS = 50000;\n" +
    "const CODE_PROPOSAL_MAX_FILE_BYTES = 262144;\n" +
    "const CODE_PROPOSAL_MAX_TOTAL_BYTES = 524288;\n" +
    sourceFor("codeTaskProposalKey") + "\n" +
    sourceFor("codeProposalSha256Hex") + "\n" +
    sourceFor("codeTaskProposalBuild") + "\n" +
    sourceFor("codeTaskProposalPersist") + "\n" +
    "globalThis.buildProp = codeTaskProposalBuild;\nglobalThis.persistProp = codeTaskProposalPersist;",
    sandbox
  );

  const user = "19279885917";
  const repo = "tianxin1300/openmanus-gateway";
  const taskId = "task-0844d299-a2bd-4e84-8169-e07fbadf5100";
  const allowedPath = "docs/acceptance/task-sha-live-trial.md";
  const manifest = { version: 1, base_ref: "main", allowed_paths: [allowedPath] };

  // 1. Valid new file in allowed_paths
  const builtOk = await sandbox.buildProp({
    user, repo, taskId, manifest, summary: "live trial",
    filesBefore: { [allowedPath]: "<!-- OPENMANUS_NEW_FILE -->\n" },
    filesAfter: { [allowedPath]: "# Live Trial\nContent OK\n" },
    newPaths: [allowedPath],
    baseShaMap: {}
  });
  assert.equal(builtOk.ok, true);
  assert.equal(builtOk.proposal.files[allowedPath].mode, "update_file");
  assert.match(builtOk.proposal.files[allowedPath].content_sha256, /^[0-9a-f]{64}$/);
  assert.match(builtOk.proposal.proposal_sha256, /^[0-9a-f]{64}$/);
  assert.ok(builtOk.proposal.total_bytes > 0 && builtOk.proposal.total_bytes <= 524288);

  const kv = new Map();
  const saved = await sandbox.persistProp({ KV: { put: async (k, v) => kv.set(k, v) } }, user, repo, taskId, builtOk);
  assert.equal(saved.ok, true);
  assert.equal(saved.proposal_sha256, builtOk.proposal.proposal_sha256);
  assert.equal(JSON.parse(kv.get(saved.key)).files[allowedPath].content, "# Live Trial\nContent OK\n");

  // 2. Out-of-scope path rejected
  const builtOutOfScope = await sandbox.buildProp({
    user, repo, taskId, manifest, summary: "escape",
    filesBefore: { "worker.js": "a\n" },
    filesAfter: { "worker.js": "b\n" },
    newPaths: [],
    baseShaMap: { "worker.js": "a".repeat(40) }
  });
  assert.equal(builtOutOfScope.ok, false);
  assert.equal(builtOutOfScope.error_code, "manifest_path_violation");

  // 3. Oversized update_file (> 37500 B) fails closed without truncation
  const bigNew = "x".repeat(38000) + "\n";
  const builtTooBig = await sandbox.buildProp({
    user, repo, taskId, manifest, summary: "too big",
    filesBefore: { [allowedPath]: "<!-- OPENMANUS_NEW_FILE -->\n" },
    filesAfter: { [allowedPath]: bigNew },
    newPaths: [allowedPath],
    baseShaMap: {}
  });
  assert.equal(builtTooBig.ok, false);
  assert.equal(builtTooBig.error_code, "proposal_persist_size_exceeded");
});

test("PR5A-CODECHAT-WIRING-01: codeProject persists validated proposal before create_branch and aborts on size limit or KV failure", () => {
  const start = workerSource.indexOf("async function codeProject(");
  const end = workerSource.indexOf("async function codeConfirm(", start);
  assert.ok(start >= 0 && end > start);
  const body = workerSource.slice(start, end);
  const persistIdx = body.indexOf("codeTaskProposalPersist(");
  const branchIdx = body.indexOf("codeCreateTempBranch(");
  assert.ok(persistIdx > 0 && branchIdx > persistIdx, "proposal MUST be built & persisted before codeCreateTempBranch");
  assert.match(body, /error_code:\s*builtProposal\.error_code\s*\|\|\s*"proposal_persist_size_exceeded"/);
  assert.match(body, /error_code:\s*savedProp\.error_code\s*\|\|\s*"proposal_persist_failed"/);
  assert.match(body, /type:\s*"proposal_persisted"/);
  assert.match(body, /proposal_key:\s*persistedProposal\.key/);
});
