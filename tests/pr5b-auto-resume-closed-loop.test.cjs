"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const root = path.resolve(__dirname, "..");
const workerSource = fs.readFileSync(path.join(root, "worker.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
const studioJs = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");

function sourceFor(name) {
  const marker = new RegExp("^(?:async\\s+)?function\\s+" + name + "\\s*\\(", "m");
  const match = marker.exec(workerSource);
  assert.ok(match, "worker function exists: " + name);
  const restStart = match.index + match[0].length;
  const rest = workerSource.slice(restStart);
  const next = /\n(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(|\nexport class\s+[A-Za-z_$][\w$]*/.exec(rest);
  return workerSource.slice(match.index, next ? restStart + next.index : workerSource.length);
}

test("PR5B-PROPOSAL-LOAD-01: codeTaskProposalLoad verifies scope, key, and sha256 integrity and fails closed on tampering or missing KV", async () => {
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
    sourceFor("codeTaskProposalLoad") + "\n" +
    "globalThis.buildProp = codeTaskProposalBuild;\nglobalThis.persistProp = codeTaskProposalPersist;\nglobalThis.loadProp = codeTaskProposalLoad;",
    sandbox
  );

  const user = "19279885917";
  const repo = "tianxin1300/openmanus-gateway";
  const taskId = "task-pr5b-load-001";
  const allowedPath = "docs/acceptance/task-sha-live-trial.md";
  const manifest = { version: 1, base_ref: "main", allowed_paths: [allowedPath] };

  const kv = new Map();
  const env = {
    KV: {
      get: async (k, type) => {
        const v = kv.get(String(k));
        if (v === undefined) return null;
        return type === "json" ? JSON.parse(v) : v;
      },
      put: async (k, v) => { kv.set(String(k), String(v)); }
    }
  };

  // Missing proposal fails closed
  const missing = await sandbox.loadProp(env, user, repo, taskId);
  assert.equal(missing.ok, false);
  assert.equal(missing.error_code, "proposal_missing");

  // Valid roundtrip
  const built = await sandbox.buildProp({
    user, repo, taskId, manifest, summary: "pr5b roundtrip",
    filesBefore: { [allowedPath]: "<!-- OPENMANUS_NEW_FILE -->\n" },
    filesAfter: { [allowedPath]: "# PR5B\nVerified content\n" },
    newPaths: [allowedPath],
    baseShaMap: {}
  });
  const saved = await sandbox.persistProp(env, user, repo, taskId, built);
  assert.equal(saved.ok, true);

  const loaded = await sandbox.loadProp(env, user, repo, taskId, saved.key, saved.proposal_sha256);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.proposal.files[allowedPath].content, "# PR5B\nVerified content\n");

  // Wrong expectedKey rejected
  const wrongKey = await sandbox.loadProp(env, user, repo, taskId, "code:task-proposal:other:key", saved.proposal_sha256);
  assert.equal(wrongKey.ok, false);
  assert.equal(wrongKey.error_code, "proposal_integrity_mismatch");

  // Wrong expectedSha256 rejected
  const wrongSha = await sandbox.loadProp(env, user, repo, taskId, saved.key, "0".repeat(64));
  assert.equal(wrongSha.ok, false);
  assert.equal(wrongSha.error_code, "proposal_integrity_mismatch");

  // Tampered KV content fails sha256 verification
  const tampered = JSON.parse(kv.get(saved.key));
  tampered.files[allowedPath].content = "# TAMPERED\n";
  kv.set(saved.key, JSON.stringify(tampered));
  const afterTamper = await sandbox.loadProp(env, user, repo, taskId, saved.key, saved.proposal_sha256);
  assert.equal(afterTamper.ok, false);
  assert.equal(afterTamper.error_code, "proposal_integrity_mismatch");
});

test("PR5B-RESUME-CLOSED-LOOP-01: /api/code/tasks/resume drives create_branch -> write -> test-project -> Diff/SHA -> create_pr -> awaiting_approval with real PR only", async () => {
  const resumeStart = workerSource.indexOf('if (path === "/api/code/tasks/resume" && request.method === "POST")');
  const resumeEnd = workerSource.indexOf('if (path === "/api/code/history" && request.method === "GET")', resumeStart);
  assert.ok(resumeStart > 0 && resumeEnd > resumeStart);
  const routeCode = workerSource.slice(resumeStart, resumeEnd);

  const user = "19279885917";
  const repo = "tianxin1300/openmanus-gateway";
  const taskId = "task-pr5b-loop-001";
  const branch = "code/openmanus-gateway-1797849999000-deadbeef01020304";
  const baseSha = "48ccf0e178f9ec2996409b41e62e179542c2ae7b";
  const commitSha = "1111111111111111111111111111111111111111";
  const allowedPath = "docs/acceptance/task-sha-live-trial.md";
  const manifest = { version: 1, base_ref: "main", allowed_paths: [allowedPath], objective: "PR5B trial" };

  const kv = new Map();
  const calls = [];
  let executionReady = false;
  let prCreated = false;
  let branchHeadSha = baseSha;
  let taskState = null;

  const sandbox = {
    TextEncoder, TextDecoder, Buffer, URL, Request, Response, Date, crypto: webcrypto,
    CODE_PROPOSAL_MAX_UPDATE_FILE_BYTES: 37500,
    CODE_PROPOSAL_MAX_PATCH_B64_CHARS: 50000,
    CODE_PROPOSAL_MAX_FILE_BYTES: 262144,
    CODE_PROPOSAL_MAX_TOTAL_BYTES: 524288,
    codeTaskId: v => String(v || ""),
    codePathOk: v => typeof v === "string" && !!v && !v.startsWith("/") && !v.split("/").some(p => !p || p === "." || p === ".."),
    codePathProtected: () => false,
    codeTaskManifestNormalize: v => v,
    codeWorkbenchBranchKey: (u, r) => "code:wb-branch:" + u + ":" + String(r).toLowerCase(),
    codePreviewConfig: () => null,
    codeGitRefUrl: (r, ref) => "https://api.github.com/repos/" + r + "/git/ref/" + ref,
    codeEnrichTaskEvidenceView: t => ({ ...t }),
    codeOwnerGuard: () => "",
    codeRepoReadAccess: async () => ({ ok: true }),
    codeTaskLoad: async () => taskState ? JSON.parse(JSON.stringify(taskState)) : null,
    codeTaskRecord: async (_env, _u, _r, _t, patch) => {
      const prevEvents = Array.isArray(taskState && taskState.events) ? taskState.events : [];
      taskState = {
        ...(taskState || {}),
        ...patch,
        events: [...prevEvents, ...(patch.event ? [patch.event] : [])]
      };
      return JSON.parse(JSON.stringify(taskState));
    },
    codeGhApi: async () => ({ ok: true, data: { object: { sha: branchHeadSha } } }),
    codeWorkbenchPolicyEvaluate: () => ({ ok: true, reason: "allowed" }),
    codeGetFile: async () => ({ ok: true, exists: false, sha: "", text: "" }),
    codeUpdateFile: async (_env, _repo, p, text, _msg, br) => {
      calls.push({ op: "update_file", path: p, branch: br, text });
      branchHeadSha = commitSha;
      return { ok: true, commit_sha: commitSha, request_id: "mcp-" + "1".repeat(48) };
    },
    codeWorkbenchExecutionEvidence: async () => executionReady
      ? { ok: true, execution_sha: commitSha, run_id: "999001" }
      : { ok: false, code: "workbench_execution_not_successful" },
    codeRunnerCall: async () => ({ ok: true, runner: { status: executionReady ? "completed" : "in_progress", conclusion: executionReady ? "success" : null } }),
    codeMcpCall: async (_env, _u, _r, _t, name, args) => {
      calls.push({ op: "mcp", name, workflow: args.target_workflow, ref: args.target_ref });
      return { ok: true, text: JSON.stringify({ status: "queued" }) };
    },
    codeExtractRunIdsFromPayload: () => ({ relay_run_id: "", relay_run_url: "", target_run_id: "", target_run_url: "" }),
    codeWorkbenchBranchMergeUnlocked: async () => {
      calls.push({ op: "create_pr" });
      if (!executionReady) return { ok: false, status: 409, code: "workbench_execution_not_successful", msg: "verify missing" };
      prCreated = true;
      return {
        ok: true, awaiting_approval: true,
        pr_number: 2301,
        pr_url: "https://github.com/" + repo + "/pull/2301",
        head_sha: commitSha, base_sha: baseSha
      };
    },
    userFromReq: async () => user,
    json: (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } })
  };

  vm.runInNewContext(
    sourceFor("codeUnifiedPatch") + "\n" +
    sourceFor("codeMcpBase64") + "\n" +
    sourceFor("codeMcpCanonicalJson") + "\n" +
    sourceFor("codeMcpRequestId") + "\n" +
    sourceFor("codeTaskProposalKey") + "\n" +
    sourceFor("codeProposalSha256Hex") + "\n" +
    sourceFor("codeTaskProposalBuild") + "\n" +
    sourceFor("codeTaskProposalPersist") + "\n" +
    sourceFor("codeTaskResumeLockKey") + "\n" +
    sourceFor("codeTaskProposalLoad") + "\n" +
    sourceFor("codeTaskResumeDrive") + "\n" +
    "globalThis.buildProp = codeTaskProposalBuild;\n" +
    "globalThis.persistProp = codeTaskProposalPersist;\n" +
    "globalThis.lockKeyFn = codeTaskResumeLockKey;\n" +
    "globalThis.handleResume = async (request, env, url, path) => {\n" + routeCode + "\n  return json({ ok: false }, 404);\n};",
    sandbox
  );

  const env = {
    KV: {
      get: async (k, type) => {
        const v = kv.get(String(k));
        if (v === undefined) return null;
        return type === "json" ? JSON.parse(v) : v;
      },
      put: async (k, v) => { kv.set(String(k), String(v)); },
      delete: async (k) => { kv.delete(String(k)); }
    }
  };

  const built = await sandbox.buildProp({
    user, repo, taskId, manifest, summary: "PR5B auto resume",
    filesBefore: { [allowedPath]: "<!-- OPENMANUS_NEW_FILE -->\n" },
    filesAfter: { [allowedPath]: "# Auto Resume Trial\nDone\n" },
    newPaths: [allowedPath],
    baseShaMap: {}
  });
  const savedProp = await sandbox.persistProp(env, user, repo, taskId, built);
  taskState = {
    task_id: taskId, owner_user: user, repo, status: "running", stage: "branch_created",
    branch, base_sha: baseSha, task_manifest: manifest,
    checkpoint: { version: 1, branch, base_ref: "main", base_sha: baseSha, files: { [allowedPath]: { base_blob_sha: null } } },
    resume_state: {
      phase: "create_branch", branch, base_ref: "main", base_sha: baseSha,
      paths: [allowedPath], summary: "PR5B auto resume",
      proposal_key: savedProp.key, proposal_sha256: savedProp.proposal_sha256
    },
    events: []
  };

  // Call 1: create_branch ready -> writes new file via update_file -> dispatches test-project.yml -> stays running (verify_pending)
  const req1 = new Request("https://example.test/api/code/tasks/resume", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo, task_id: taskId })
  });
  const res1 = await sandbox.handleResume(req1, env, new URL(req1.url), "/api/code/tasks/resume");
  const body1 = await res1.json();
  assert.equal(res1.status, 200);
  assert.equal(body1.ok, true);
  assert.equal(body1.pending, true);
  assert.equal(body1.status, "running");
  assert.equal(body1.stage, "verify_pending");
  assert.equal(body1.head_sha, commitSha);
  assert.equal(prCreated, false, "must NOT create PR or enter awaiting_approval before test-project.yml completes");
  assert.ok(calls.some(c => c.op === "update_file" && c.path === allowedPath && c.text === "# Auto Resume Trial\nDone\n"));
  assert.ok(calls.some(c => c.op === "mcp" && c.workflow === "test-project.yml" && c.ref === branch));
  assert.equal(kv.has(sandbox.lockKeyFn(user, repo, taskId)), false, "resume lock MUST be released in finally");

  // Call 2: while test-project.yml is still running, resume is idempotent and does NOT dispatch a second test-project.yml
  const req2 = new Request("https://example.test/api/code/tasks/resume", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo, task_id: taskId })
  });
  const res2 = await sandbox.handleResume(req2, env, new URL(req2.url), "/api/code/tasks/resume");
  const body2 = await res2.json();
  assert.equal(body2.ok, true);
  assert.equal(body2.pending, true);
  assert.equal(body2.stage, "verify_pending");
  assert.equal(calls.filter(c => c.op === "mcp" && c.workflow === "test-project.yml").length, 1);

  // Call 3: test-project.yml succeeds with execution_sha === commitSha -> creates PR -> awaiting_approval
  executionReady = true;
  const req3 = new Request("https://example.test/api/code/tasks/resume", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo, task_id: taskId })
  });
  const res3 = await sandbox.handleResume(req3, env, new URL(req3.url), "/api/code/tasks/resume");
  const body3 = await res3.json();
  assert.equal(body3.ok, true);
  assert.equal(body3.awaiting_approval, true);
  assert.equal(body3.status, "awaiting_approval");
  assert.equal(body3.stage, "awaiting_approval");
  assert.equal(body3.pr_number, 2301);
  assert.equal(body3.pr_url, "https://github.com/" + repo + "/pull/2301");
  assert.equal(prCreated, true);

  // Call 4: once awaiting_approval with real PR, repeat resume returns already_resumed
  const req4 = new Request("https://example.test/api/code/tasks/resume", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ repo, task_id: taskId })
  });
  const res4 = await sandbox.handleResume(req4, env, new URL(req4.url), "/api/code/tasks/resume");
  const body4 = await res4.json();
  assert.equal(body4.ok, true);
  assert.equal(body4.already_resumed, true);
  assert.equal(calls.filter(c => c.op === "create_pr").length, 1);
});

test("PR5B-FRONTEND-AUTORESUME-01: index.html and studio.js both auto-trigger POST /api/code/tasks/resume with cooldown guards", () => {
  assert.match(indexHtml, /const maybeAutoResume = async \(data\) => \{/);
  assert.match(indexHtml, /authFetch\(GATEWAY \+ "\/api\/code\/tasks\/resume"/);
  assert.match(indexHtml, /resumeInFlight/);
  assert.match(indexHtml, /if \(data\.needs_resume === true && !dispatchReceiptIsTerminal\(receipt\.status\)\) \{\s*await maybeAutoResume\(data\);/);

  assert.match(studioJs, /mcpResumeInFlight/);
  assert.match(studioJs, /api\("\/api\/code\/tasks\/resume"/);
  assert.match(studioJs, /j\.needs_resume === true \|\|/);
  assert.doesNotMatch(studioJs, /尚未自动恢复/);
});

test("PR5B-STATUS-UPDATE-FILE-01: /api/code/mcp/status handles update_file needs_resume, preserves advanced resumable stages, and stops after real PR", () => {
  const statusStart = workerSource.indexOf('if (path === "/api/code/mcp/status"');
  const statusEnd = workerSource.indexOf('if (path === "/api/code/mcp/cancel"', statusStart);
  assert.ok(statusStart > 0 && statusEnd > statusStart);
  const statusCode = workerSource.slice(statusStart, statusEnd);
  assert.match(statusCode, /const updateNeedsResume = status === "completed" && tool === "update_file"/);
  assert.match(statusCode, /const advancedResumableStage = \["branch_ready_for_write", "save_file_pending", "write_completed", "verify_pending", "pr_creation_pending"\]/);
  assert.match(statusCode, /&& !hasRealPrDone\) \|\| updateNeedsResume/);
  assert.match(statusCode, /\.\.\.\(hasRealPrDone \? \{ pr_number: String\(task\.pr_number\), pr_url: String\(task\.pr_url\) \} : \{\}\)/);
});


test("PR5B-VERIFY-AUTORESUME-01: successful test-project Runner terminal state re-arms verify_pending resume instead of stopping frontend polling", () => {
  const statusStart = workerSource.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")');
  const statusEnd = workerSource.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', statusStart + 1);
  assert.ok(statusStart > 0 && statusEnd > statusStart, "task-bound test-project status branch and MCP write reconciliation branch both exist");
  const runnerStatusCode = workerSource.slice(statusStart, statusEnd);
  assert.match(runnerStatusCode, /String\(task\.stage \|\| ""\) === "verify_pending"/);
  assert.match(runnerStatusCode, /String\(resumeState\.phase \|\| ""\) === "verify"/);
  assert.match(runnerStatusCode, /String\(runner\.conclusion \|\| ""\)\.toLowerCase\(\) === "success"/);
  assert.match(runnerStatusCode, /logSnapshot\.log_delivery_complete === true/);
  assert.match(runnerStatusCode, /const logsPersistedComplete = !!\(logSnapshot && logSnapshot\.log_delivery_complete === true/);
  assert.match(runnerStatusCode, /pushedSequence >= gatewayReceived/);
  assert.match(runnerStatusCode, /needs_resume: verifyResumeReady/);
  assert.match(runnerStatusCode, /resume_phase: verifyResumeReady \? "verify" : ""/);
  assert.match(runnerStatusCode, /task_status: verifyResumeReady \? "running"/);
});

test("PR5B-TASK-CANCEL-01: stop persists cancelled, immediately stops frontend polling, and hides stop for terminal tasks", () => {
  const cancelStart = workerSource.indexOf('if (path === "/api/code/mcp/cancel" && request.method === "POST")');
  const cancelEnd = workerSource.indexOf("// ---- v105：代码助手的预览面板接口", cancelStart);
  assert.ok(cancelStart > 0 && cancelEnd > cancelStart);
  const cancelCode = workerSource.slice(cancelStart, cancelEnd);
  assert.match(cancelCode, /codeTaskAggregateTransition/);
  assert.match(cancelCode, /status: "cancelling", stage: "mcp_request_cancelling", cancel_requested: true/);
  assert.match(cancelCode, /status: "cancelled", stage: "task_cancelled", cancel_requested: true/);
  assert.match(cancelCode, /confirmed_cancelled: true/);
  assert.match(cancelCode, /confirmed_cancelled: false/);
  assert.match(workerSource, /const prePrCancelled = typeof codeTaskIsCancelled === "function"/);
  assert.match(workerSource, /if \(prePrCancelled\)/);
  assert.match(workerSource, /任务已取消，已阻止创建 PR。/);

  const statusStart = studioJs.indexOf("function renderMcpTaskStatus");
  const statusEnd = studioJs.indexOf("function ", statusStart + 10);
  const statusCode = studioJs.slice(statusStart, statusEnd > statusStart ? statusEnd : undefined);
  assert.match(studioJs, /function isTerminalTaskStatus\(status\)/);
  assert.match(studioJs, /stopButton\.hidden = isTerminal;/);
  assert.match(studioJs, /stopButton\.disabled = isTerminal \|\| isCancelling \|\| !canCancel;/);
  assert.match(statusCode, /isTerminalTaskStatus\(taskStatusForStop\)/);
  assert.match(statusCode, /syncStopButtonState\(stopButton,/);
  assert.ok(statusCode.includes('String(data.task_status || data.status || "queued")'));

  const stopStart = studioJs.indexOf("async function stopCurrentMcpTask()");
  const stopEnd = studioJs.indexOf("function bindRunnerTerminalControls()", stopStart);
  assert.ok(stopStart > 0 && stopEnd > stopStart);
  const stopCode = studioJs.slice(stopStart, stopEnd);
  assert.match(stopCode, /clearTimeout\(mcpPollTimer\)/);
  assert.match(stopCode, /mcpPollTimer = 0/);
  assert.match(stopCode, /runnerEventController\.abort\(\)/);
  assert.match(stopCode, /window\.__omActiveTaskStatus = "cancelled"/);
  assert.match(stopCode, /syncStopButtonState\(button, \{ isTerminal: true, isCancelling: false, canCancel: false \}\)/);
});
