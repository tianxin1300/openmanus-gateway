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

const repo = "tianxin1300/openmanus-gateway";
const user = "test-user";
const taskId = "task-patch-sha-12345678";
const branch = "code/patch-sha-test";
const headSha = "a".repeat(40);
const blobSha = "b".repeat(40);
const allowedPath = "src/app.js";

function makeSubject(overrides = {}) {
  const calls = { github: [], fetch: [], runner: [] };
  const sandbox = {
    URL, Request, Response, TextEncoder, TextDecoder, Date, console, Buffer,
    crypto: webcrypto,
    codeTaskId: value => String(value || ""),
    codeVerifyRef: value => typeof value === "string" && value ? value : null,
    codePathOk: value => typeof value === "string" && !!value && !value.startsWith("/") && !value.split("/").some(part => !part || part === "." || part === ".."),
    codePathProtected: () => false,
    codeTaskManifestNormalize: value => value,
    codeTaskLoad: async () => ({
      status: "running",
      task_manifest: { version: 1, allowed_paths: [allowedPath] },
      checkpoint: { version: 1, branch, base_ref: "main", base_sha: headSha, files: { [allowedPath]: { base_blob_sha: blobSha } } }
    }),
    githubAppAccess: async () => ({
      ok: true, token: "installation-token", installation_id: "123",
      repositories: [{ full_name: repo }]
    }),
    codeMcpRequestId: async () => "mcp-" + "c".repeat(48),
    codeGhApi: async (_env, url) => {
      calls.github.push(url);
      if (url.includes("/git/ref/heads/")) return overrides.refResult || { ok: true, data: { object: { sha: headSha } } };
      return overrides.fileResult || { ok: true, data: { sha: blobSha } };
    },
    codeRunnerCall: async (...args) => {
      calls.runner.push(args);
      if (args[3] === "mcp-claim" && overrides.claimResult) return overrides.claimResult;
      return { ok: true };
    },
    codeMcpClaimReplay: claim => overrides.replayResult || null,
    codeMcpB64url: bytes => Buffer.from(bytes).toString("base64url"),
    fetch: async (url, init) => {
      calls.fetch.push({ url, init });
      return new Response(JSON.stringify({
        result: { content: [{ type: "text", text: JSON.stringify({ status: "running", run_id: "98765" }) }] }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
  };
  vm.runInNewContext(sourceFor("codeMcpCall") + "\nglobalThis.subject = codeMcpCall;", sandbox, {
    filename: "worker-codeMcpCall-patch-sha.vm.js",
    timeout: 1000
  });
  return { subject: sandbox.subject, calls };
}

function patchArgs(extra = {}) {
  return {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: {
      operation: "patch_file",
      repo,
      branch,
      base_ref: "main",
      path: allowedPath,
      patch_b64: Buffer.from("diff --git a/src/app.js b/src/app.js\\n").toString("base64"),
      allowed_paths_json: JSON.stringify([allowedPath]),
      message: "patch one file",
      ...extra
    }
  };
}

test("MCP-PATCH-SHA-01: internal patch_file dispatch signs live branch HEAD and file Blob SHA", async () => {
  const { subject, calls } = makeSubject();
  const result = await subject(
    { MCP_DISPATCH_TOKEN: "test-dispatch-secret" },
    user, repo, taskId, "dispatch_workflow", patchArgs(),
    { internalWorkbench: true }
  );

  assert.equal(result.ok, true);
  assert.equal(calls.github.length, 2);
  assert.match(calls.github[0], new RegExp("/git/ref/heads/" + branch.replace("/", "\\/")));
  assert.ok(calls.github[1].includes("/contents/src/app.js?ref=" + encodeURIComponent(branch)));
  assert.equal(calls.fetch.length, 1);

  const request = calls.fetch[0].init;
  const signedContext = JSON.parse(Buffer.from(request.headers["X-Openmanus-Context"], "base64url").toString("utf8"));
  const rpc = JSON.parse(request.body);
  assert.equal(signedContext.expected_head_sha, headSha);
  assert.equal(signedContext.expected_blob_sha, blobSha);
  assert.equal(signedContext.internal_workbench, true);
  assert.deepEqual(signedContext.allowed_paths, [allowedPath]);
  assert.equal(rpc.params.arguments.target_inputs.expected_head_sha, headSha);
  assert.equal(rpc.params.arguments.target_inputs.expected_blob_sha, blobSha);
  assert.equal(rpc.params.arguments.target_inputs.repo, repo);
  assert.equal(rpc.params.arguments.target_inputs.branch, branch);
});

test("MCP-PATCH-SHA-02: stale caller SHA is rejected before MCP dispatch", async () => {
  const { subject, calls } = makeSubject();
  const result = await subject(
    { MCP_DISPATCH_TOKEN: "test-dispatch-secret" },
    user, repo, taskId, "dispatch_workflow", patchArgs({ expected_blob_sha: "d".repeat(40) }),
    { internalWorkbench: true }
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.match(result.msg, /Blob SHA 已变化/);
  assert.equal(calls.fetch.length, 0);
});

test("MCP-PATCH-SHA-03: stale caller branch HEAD is rejected before MCP dispatch", async () => {
  const { subject, calls } = makeSubject();
  const result = await subject(
    { MCP_DISPATCH_TOKEN: "test-dispatch-secret" },
    user, repo, taskId, "dispatch_workflow", patchArgs({ expected_head_sha: "e".repeat(40) }),
    { internalWorkbench: true }
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.match(result.msg, /HEAD SHA 已变化/);
  assert.equal(calls.fetch.length, 0);
});

test("MCP-PATCH-SHA-04: patch_file cannot resolve a missing live Blob SHA", async () => {
  const { subject, calls } = makeSubject({ fileResult: { ok: false, status: 404 } });
  const result = await subject(
    { MCP_DISPATCH_TOKEN: "test-dispatch-secret" },
    user, repo, taskId, "dispatch_workflow", patchArgs(),
    { internalWorkbench: true }
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.match(result.msg, /无法读取 patch_file 当前文件 Blob SHA/);
  assert.equal(calls.fetch.length, 0);
});

test("MCP-PATCH-SHA-05: patch_file rejects paths outside the task Manifest before GitHub lookup", async () => {
  const { subject, calls } = makeSubject();
  const args = patchArgs();
  args.target_inputs.path = "src/other.js";
  const result = await subject(
    { MCP_DISPATCH_TOKEN: "test-dispatch-secret" },
    user, repo, taskId, "dispatch_workflow", args,
    { internalWorkbench: true }
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 403);
  assert.match(result.msg, /Manifest.allowed_paths/);
  assert.equal(calls.github.length, 0);
});


test("MCP-PATCH-SHA-06: running duplicate rechecks reuse the original signed SHA context", async () => {
  const priorHead = "f".repeat(40), priorBlob = "e".repeat(40);
  const priorArgs = patchArgs({ expected_head_sha: priorHead, expected_blob_sha: priorBlob });
  const priorContext = { branch, base_ref: "main", allowed_paths: [allowedPath], expected_head_sha: priorHead,
    expected_blob_sha: priorBlob, confirmed: false, internal_workbench: true };
  const { subject, calls } = makeSubject({
    claimResult: { ok: true, duplicate: true, runner: { status: "running", dispatch_args: priorArgs, dispatch_context: priorContext } },
    replayResult: { ok: true, status: 202, pending: true, request_id: "mcp-" + "c".repeat(48) }
  });
  const result = await subject({ MCP_DISPATCH_TOKEN: "test-dispatch-secret" }, user, repo, taskId, "dispatch_workflow", patchArgs(), { internalWorkbench: true });
  assert.equal(result.ok, true);
  assert.equal(calls.fetch.length, 1);
  const request = calls.fetch[0].init;
  const signedContext = JSON.parse(Buffer.from(request.headers["X-Openmanus-Context"], "base64url").toString("utf8"));
  const rpc = JSON.parse(request.body);
  assert.equal(signedContext.expected_head_sha, priorHead);
  assert.equal(signedContext.expected_blob_sha, priorBlob);
  assert.equal(rpc.params.arguments.target_inputs.expected_head_sha, priorHead);
  assert.equal(rpc.params.arguments.target_inputs.expected_blob_sha, priorBlob);
});

test("MCP-PATCH-SHA-07: the production codeProject caller uses only the internal Relay patch_file path", () => {
  const project = sourceFor("codeProject");
  assert.match(project, /codePatchUnifiedDiff\(path, files\[path\], final\.out\[path\]\)/);
  assert.match(project, /operation: "patch_file"/);
  assert.match(project, /codeMcpCall\(env, user, scopeRepo, taskId, "dispatch_workflow"/);
  assert.match(project, /internalWorkbench: true/);
  assert.doesNotMatch(project, /codeUpdateFile\(/);
});


test("MCP-PATCH-SHA-08: live SHA changes do not create a second idempotency key for the same patch", async () => {
  const sandbox = { crypto: webcrypto, TextEncoder };
  vm.runInNewContext(sourceFor("codeMcpCanonicalJson") + "\n" + sourceFor("codeMcpRequestId") +
    "\nglobalThis.makeId = codeMcpRequestId;", sandbox);
  const first = patchArgs({ expected_head_sha: "1".repeat(40), expected_blob_sha: "2".repeat(40) });
  const second = patchArgs({ expected_head_sha: "3".repeat(40), expected_blob_sha: "4".repeat(40) });
  const firstId = await sandbox.makeId(user, taskId, "dispatch_workflow", first);
  const secondId = await sandbox.makeId(user, taskId, "dispatch_workflow", second);
  assert.equal(firstId, secondId);
});


test("MCP-PATCH-SHA-09: internal create_branch dispatch is bound to the persisted base SHA", async () => {
  const { subject, calls } = makeSubject();
  const args = {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: { operation: "create_branch", repo, branch, base_ref: "main",
      expected_head_sha: headSha, allowed_paths_json: JSON.stringify([allowedPath]) }
  };
  const result = await subject({ MCP_DISPATCH_TOKEN: "test-dispatch-secret" }, user, repo, taskId,
    "dispatch_workflow", args, { internalWorkbench: true });
  assert.equal(result.ok, true);
  assert.equal(calls.github.length, 1);
  assert.equal(calls.fetch.length, 1);
  const request = calls.fetch[0].init;
  const signedContext = JSON.parse(Buffer.from(request.headers["X-Openmanus-Context"], "base64url").toString("utf8"));
  const rpc = JSON.parse(request.body);
  assert.equal(signedContext.internal_workbench, true);
  assert.equal(signedContext.expected_head_sha, headSha);
  assert.equal(rpc.params.arguments.target_inputs.expected_head_sha, headSha);
});

test("MCP-PATCH-SHA-10: create_branch rejects a changed base before Relay dispatch", async () => {
  const { subject, calls } = makeSubject({ refResult: { ok: true, data: { object: { sha: "9".repeat(40) } } } });
  const args = {
    target_workflow: "workbench-github-write.yml",
    target_ref: "main",
    target_inputs: { operation: "create_branch", repo, branch, base_ref: "main",
      expected_head_sha: headSha, allowed_paths_json: JSON.stringify([allowedPath]) }
  };
  const result = await subject({ MCP_DISPATCH_TOKEN: "test-dispatch-secret" }, user, repo, taskId,
    "dispatch_workflow", args, { internalWorkbench: true });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.equal(calls.fetch.length, 0);
});

test("MCP-PATCH-SHA-11: AI code branch creation occurs only after its task checkpoint is persisted", () => {
  const project = sourceFor("codeProject");
  const checkpoint = project.indexOf("checkpointRecord = await codeTaskRecord");
  const create = project.indexOf("await codeCreateTempBranch(env, user, proj.repo");
  assert.ok(checkpoint >= 0 && create > checkpoint);
  const helper = sourceFor("codeCreateTempBranch");
  assert.match(helper, /codeMcpCall\(env, user, repo, taskId, "dispatch_workflow"/);
  assert.match(helper, /operation: "create_branch"/);
  assert.match(helper, /internalWorkbench: true/);
  assert.doesNotMatch(helper, /method: "POST"/);
});


test("MCP-PATCH-SHA-12: running update_file retries reuse original SHA context instead of dispatching a new write", async () => {
  const priorHead = "d".repeat(40), priorBlob = "e".repeat(40);
  const priorArgs = { repo, path: allowedPath, branch, content: "const safe = true;\\n", message: "retry update" };
  const priorContext = { branch, base_ref: "main", allowed_paths: [allowedPath], expected_head_sha: priorHead,
    expected_blob_sha: priorBlob, confirmed: false, internal_workbench: false };
  const { subject, calls } = makeSubject({
    fileResult: { ok: true, data: { sha: "9".repeat(40) } },
    claimResult: { ok: true, duplicate: true, runner: { status: "running", tool: "update_file",
      dispatch_args: priorArgs, dispatch_context: priorContext } },
    replayResult: { ok: true, status: 202, pending: true, request_id: "mcp-" + "c".repeat(48) }
  });
  const result = await subject({ MCP_DISPATCH_TOKEN: "test-dispatch-secret" }, user, repo, taskId,
    "update_file", { ...priorArgs }, { expectedBlobSha: blobSha });
  assert.equal(result.ok, true);
  assert.equal(calls.fetch.length, 1);
  const request = calls.fetch[0].init;
  const signedContext = JSON.parse(Buffer.from(request.headers["X-Openmanus-Context"], "base64url").toString("utf8"));
  const rpc = JSON.parse(request.body);
  assert.equal(signedContext.internal_workbench, false);
  assert.equal(signedContext.expected_head_sha, priorHead);
  assert.equal(signedContext.expected_blob_sha, priorBlob);
  assert.equal(rpc.params.arguments.content, priorArgs.content);
});

test("MCP-PATCH-SHA-13: legacy codeUpdateFile helper uses MCP update_file and no direct Contents PUT", () => {
  const helper = sourceFor("codeUpdateFile");
  assert.match(helper, /codeMcpCall\(env, user, repo, taskId, "update_file"/);
  assert.doesNotMatch(helper, /method:\s*"PUT"/);
});
