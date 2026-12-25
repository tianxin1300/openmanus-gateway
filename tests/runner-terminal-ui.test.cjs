"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");

const index = fs.readFileSync(path.join(__dirname, "../frontend/index.html"), "utf8");
const studio = fs.readFileSync(path.join(__dirname, "../frontend/studio.js"), "utf8");
const worker = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");
const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/workbench-github-write.yml"), "utf8");
const targetWorkflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/test-project.yml"), "utf8");
const streamScript = fs.readFileSync(path.join(__dirname, "../scripts/runner-log-stream.py"), "utf8");
const validationScript = fs.readFileSync(path.join(__dirname, "../scripts/run-test-project-validation.sh"), "utf8");

test("all inline classic scripts in the main page parse before UI initialization", () => {
  const scripts = [...index.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  let parsed = 0;
  for (const [scriptIndex, match] of scripts.entries()) {
    const attributes = match[1] || "";
    const source = match[2] || "";
    if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
    assert.doesNotThrow(
      () => new vm.Script(source, { filename: "frontend/index.html:inline-script-" + (scriptIndex + 1) }),
      "inline script " + (scriptIndex + 1) + " must parse before chat/auth/Workbench globals initialize"
    );
    parsed++;
  }
  assert.ok(parsed > 0, "main page contains inline scripts to validate");
});

test("studio readiness marker is published only after initialization", () => {
  const init = studio.indexOf("function init()");
  const marker = studio.indexOf("window.__omStudio = true;");
  const api = studio.indexOf("window.omStudio = {");
  assert.ok(init >= 0 && marker > init, "readiness marker must follow init");
  assert.ok(api > init && api < marker, "studio API must be exposed before readiness");
  assert.equal(studio.slice(0, init).includes("window.__omStudio = true;"), false);
});

test("Runner terminal is a dedicated same-chat full-screen overlay", () => {
  for (const token of ['id="runner-terminal-page"', 'id="runner-terminal-toolbar"', 'id="runner-terminal-task-id"', 'id="runner-terminal-run-id"', 'id="runner-terminal-stage"', 'id="wb-terminal-status"', 'id="runner-terminal-stop"', 'id="runner-terminal-back"', 'id="runner-terminal-inspector"', 'id="runner-terminal-approval"', 'id="wb-terminal-output" role="log"']) {
    assert.ok(index.includes(token), "terminal includes " + token);
  }
  assert.ok(studio.includes("function openRunnerTerminalPage(taskId, repo)"));
  assert.ok(studio.includes("function closeRunnerTerminalPage()"));
  const open = studio.slice(studio.indexOf("function openRunnerTerminalPage"), studio.indexOf("function closeRunnerTerminalPage"));
  const close = studio.slice(studio.indexOf("function closeRunnerTerminalPage"), studio.indexOf("async function stopCurrentMcpTask"));
  assert.ok(!open.includes("wb-open") && !open.includes("wb-studio-tabs"));
  assert.ok(!close.includes("wb-open") && !close.includes("wb-studio-tabs"));
  assert.ok(index.includes('aria-label="GitHub Actions Runner 实时日志"'));
});
test("Workbench terminal consumes authenticated SSE with sequence replay and no simulated EventSource output", () => {
  assert.match(studio, /api\("\/api\/code\/runner\/events"/);
  assert.match(studio, /Last-Event-ID/);
  assert.match(studio, /runnerLastSeq/);
  assert.match(studio, /appendRunnerTerminalEntry/);
  assert.match(studio, /output\.textContent/);
  assert.match(studio, /connectRunnerTerminal\(j\.request_id, taskId, j\.repo \|\| state\.project\)/);
  assert.match(studio, /terminalPage && !terminalPage\.hidden/);
  assert.match(studio, /new URLSearchParams\(window\.location\.search/);
  assert.match(studio, /requestedTaskId/);
  assert.match(studio, /var statusPath = "\/api\/code\/mcp\/status\?task_id="/);
  assert.doesNotMatch(studio, /new EventSource/);
  assert.match(worker, /path === "\/api\/code\/runner\/events"/);
  assert.match(worker, /request\.headers\.get\("Last-Event-ID"\)/);
  assert.match(worker, /snapshot\.gap/);
  assert.match(studio, /type === "gap"/);
});

test("terminal keeps a closed stream sentinel after a done event to prevent polling reconnect loops", () => {
  const done = studio.match(/else if \(type === "done"\) \{([\s\S]*?)\n    \} else if \(type === "error"\)/);
  assert.ok(done, "terminal done handler must exist");
  assert.match(done[1], /runnerEventController\.abort\(\)/);
  assert.doesNotMatch(done[1], /runnerEventController = null/);
});

test("Runner log OIDC is restricted to the task-bound validation job", () => {
  assert.ok(workflow.includes("id-token: write"));
  assert.match(workflow, /task_id:\s*\n\s+description: Gateway-bound immutable Workbench task id/);
  assert.ok(workflow.includes("TASK_ID: ${{ inputs.task_id }}"));
  assert.ok(streamScript.includes("ACTIONS_ID_TOKEN_REQUEST_URL"));
  assert.ok(streamScript.includes("openmanus-runner-log-v1"));
  assert.ok(targetWorkflow.includes("task_id:"));
  assert.ok(targetWorkflow.includes("RUNNER_LOG_WORKFLOW: test-project.yml"));
  assert.ok(targetWorkflow.includes("TASK_ID: ${{ inputs.task_id }}"));

  const logJobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  assert.ok(logJobStart > 0, "task-bound OIDC Runner job must exist");
  const logJob = targetWorkflow.slice(logJobStart);
  assert.ok(logJob.includes("github.event_name == 'workflow_dispatch' && inputs.task_id != ''"));
  assert.ok(logJob.includes("id-token: write"));
  assert.ok(logJob.includes('STREAM_LOGS: "true"'));
  assert.ok(logJob.includes("RUNNER_LOG_SOURCE_JOB: runner-log-stream"));
  assert.ok(logJob.includes("bash scripts/run-test-project-validation.sh"));
  assert.ok(logJob.includes("Upload sanitized task-bound Runner output artifact"));

  const fastStart = targetWorkflow.indexOf("  fast-validation:");
  const fastEnd = targetWorkflow.indexOf("  target-job-negative-merge-branch:", fastStart);
  assert.ok(fastStart > 0 && fastEnd > fastStart, "fast-validation job boundary exists");
  assert.equal(targetWorkflow.slice(fastStart, fastEnd).includes("id-token: write"), false,
    "untrusted PR validation must not receive an OIDC token");
  assert.ok(targetWorkflow.includes("Run planned L1/L2 tests without task-bound streaming"));
  assert.ok(targetWorkflow.includes("l1_files: ${{ steps.plan.outputs.l1_files }}"));

  assert.ok(worker.includes("claims.workflow_ref !== expectedClaims.workflow_ref"));
  assert.ok(worker.includes("index.target_ref"));
  assert.ok(worker.includes("codeTaskId(body.task_id)"));
  assert.ok(worker.includes("index.task_id !== taskId"));
  assert.ok(worker.includes("run_id: runId"));
  assert.ok(worker.includes('run_attempt: String(body.source_attempt || "1")'));
  assert.ok(worker.includes("body.source_attempt"));
  assert.ok(worker.includes("sha,"));
});
test("full-screen Stop control calls the authenticated task-scoped cancellation endpoint", () => {
  assert.match(studio, /api\("\/api\/code\/mcp\/cancel"/);
  assert.match(studio, /runner-terminal-stop/);
  assert.match(worker, /path === "\/api\/code\/mcp\/cancel"/);
  const start = worker.indexOf('if (path === "/api/code/mcp/cancel" && request.method === "POST")');
  const end = worker.indexOf("// ---- v105", start);
  assert.ok(start >= 0 && end > start);
  const route = worker.slice(start, end);
  for (const token of ["codeOwnerGuard", "code:mcp-task:", "codeTaskLoad", "codeRepoReadAccess", "runner.target_run_id", "codeGhApi", "/cancel", "status: \"cancelling\""]) {
    assert.ok(route.includes(token), "cancel route must enforce " + token);
  }
});

test("chat dispatch receipt labels pending and cancelling as nonterminal states", () => {
  const start = index.indexOf("function dispatchReceiptStatusRank(value)");
  const end = index.indexOf("function createDispatchReceiptUI(m)", start);
  assert.ok(start >= 0 && end > start, "receipt status helpers are defined before the UI");
  const sandbox = {};
  vm.runInNewContext(index.slice(start, end) + "\nglobalThis.__statusLabel = dispatchReceiptStatusLabel;", sandbox);
  assert.equal(sandbox.__statusLabel("pending"), "等待执行");
  assert.equal(sandbox.__statusLabel("cancelling"), "正在请求停止");
  assert.equal(sandbox.__statusLabel("running", true), "等待服务端终态确认");
  assert.ok(!index.includes('receipt.status === "completed" ? "任务完成"'));
});
test("dispatch status polling continues while the Target Run is cancelling", () => {
  const start = studio.indexOf("function refreshMcpStatus()");
  const end = studio.indexOf("function openRunnerTerminalPage", start);
  assert.ok(start >= 0 && end > start, "task status polling function exists");
  const poll = studio.slice(start, end);
  assert.ok(poll.includes('["queued", "pending", "submitting", "requested", "waiting", "running", "in_progress", "cancelling"].includes'));
});

test("task-bound validation streams real Runner output while tests execute and redacts secrets", () => {
  const logJobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  const logJob = targetWorkflow.slice(logJobStart);
  assert.ok(logJobStart > 0);
  assert.ok(validationScript.includes('python3 scripts/runner-log-stream.py --file "$TEST_LOG" --done-file "$DONE_FILE"'));
  assert.ok(validationScript.includes('while IFS= read -r file; do'));
  assert.ok(validationScript.includes('node --test "$file" 2>&1 | tee -a "$TEST_LOG"'));
  assert.ok(validationScript.includes("FILE_TIMING: level=%s file=%s duration_ms=%s exit=%s"));
  assert.ok(validationScript.includes('tee -a "$TEST_LOG"'));
  assert.ok(validationScript.includes('node scripts/secret-canary-scan.mjs --paths "$TEST_LOG"'));
  assert.ok(validationScript.includes('touch "$DONE_FILE"'));
  assert.ok(validationScript.includes('wait "$STREAM_PID"'));
  assert.equal(validationScript.includes("sleep 0.05"), false);
  assert.ok(streamScript.includes("def secret_values()"));
  assert.ok(streamScript.includes("def redact_line(line, secrets)"));
  assert.ok(streamScript.includes("line = redact_line(raw_line, secrets"));
  assert.ok(streamScript.includes("ACTIONS_ID_TOKEN_REQUEST_TOKEN"));
  assert.ok(logJob.includes("RUNNER_LOG_SOURCE_JOB: runner-log-stream"));
  assert.ok(logJob.includes("GATEWAY_RUNNER_LOG_URL:"));
  assert.equal(logJob.includes("Download sanitized fast-validation Runner output"), false);
});

test("live validation shell syntax and credential redaction are executable", () => {
  const shell = spawnSync("bash", ["-n", path.join(__dirname, "../scripts/run-test-project-validation.sh")], { encoding: "utf8" });
  assert.equal(shell.status, 0, shell.stderr || shell.stdout);

  const probe = spawnSync("python3", ["-c", [
    "import os, runpy, sys",
    "os.environ['SECRET_CANARY'] = 'canary-secret-value-123456'",
    "os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN'] = 'oidc-request-token-value-123456'",
    "ns = runpy.run_path(sys.argv[1], run_name='runner_log_stream_test')",
    "values = ns['secret_values']()",
    "print(ns['redact_line']('prefix ' + os.environ['SECRET_CANARY'] + ' ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN'] + ' suffix', values))"
  ].join("; "), path.join(__dirname, "../scripts/runner-log-stream.py")], { encoding: "utf8" });
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stdout.trim(), "prefix [REDACTED] [REDACTED] suffix");
});


test("mobile terminal header keeps all metadata rows non-overlapping", () => {
  const start = index.indexOf('@media(max-width:760px){', index.indexOf('id="runner-terminal-page-style"'));
  const end = index.indexOf("\n}", start);
  assert.ok(start >= 0 && end > start);
  const mobile = index.slice(start, end);
  for (const slot of [1,2,3,4,5]) assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(" + slot + ")"));
  assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(1){grid-column:1 / -1;grid-row:2}"));
  assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(3){grid-column:1 / -1;grid-row:3}"), "branch metadata precedes Run ID on mobile");
  assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(2){grid-column:1 / -1;grid-row:4}"), "Run ID follows branch metadata on mobile");
  assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(4){grid-column:1 / -1;grid-row:5}"));
  assert.ok(mobile.includes("runner-terminal-meta:nth-of-type(5){grid-column:1 / -1;grid-row:6}"));
});
test("Runner SSE preflight explicitly permits the authenticated Last-Event-ID header", () => {
  assert.match(worker, /"Access-Control-Allow-Headers": "Content-Type,Authorization,Last-Event-ID"/);
  const routeStart = worker.indexOf('if (path === "/api/code/runner/events" && request.method === "GET")');
  assert.ok(routeStart > 0);
  assert.match(worker, /"Access-Control-Allow-Origin": "\*"/);
});


test("dispatch receipt keeps raw JSON out of the plain chat reply without a details panel", () => {
  const start = index.indexOf("function dispatchReceiptHumanReply(");
  const end = index.indexOf("\nasync function requestReply(", start);
  assert.ok(start >= 0 && end > start, "dispatch receipt helpers exist");
  const sandbox = {};
  vm.runInNewContext(
    index.slice(start, end) +
      "\nglobalThis.humanReply = dispatchReceiptHumanReply; globalThis.rawDetails = dispatchReceiptRawDetails;",
    sandbox
  );
  const rawJson = '{"ok":true,"request_id":"mcp-' + "a".repeat(48) + '"}';
  const step = { ok: true, text: rawJson };
  assert.equal(sandbox.humanReply(rawJson, step), "已受理，正在等待 Runner 执行。");
  assert.equal(sandbox.rawDetails(rawJson, step), rawJson, "reply equal to raw JSON is retained in details");
  const replyContainingJson = "调度返回内容：" + rawJson + "；等待后续状态。";
  assert.equal(sandbox.humanReply(replyContainingJson, step), "已受理，正在等待 Runner 执行。");
  assert.equal(sandbox.rawDetails(replyContainingJson, step), rawJson + "\n\n" + replyContainingJson,
    "reply containing JSON and dispatchStep raw text are both retained only in details");
  assert.equal(sandbox.humanReply(replyContainingJson, { ok: false, text: rawJson }),
    "调度未受理。");
  assert.ok(!sandbox.humanReply(replyContainingJson, step).includes(rawJson));
  assert.equal(sandbox.rawDetails(rawJson, { ok: true, text: "" }), rawJson,
    "raw reply is retained when dispatchStep.text is empty");
});

test("Runner terminal folds job/step prefixes and colors each line by semantic severity", () => {
  assert.ok(studio.includes("group.dataset.groupKey = prefix"));
  assert.ok(studio.includes("lineNode.dataset.level = level"));
  assert.ok(studio.includes("runner-log-lines"));
  assert.ok(index.includes('id="wb-terminal-output" role="log"'));
  assert.ok(index.includes('id="runner-terminal-inspector"'));
  assert.ok(index.includes('openButton.textContent = isTerminal ? "查看详情" : "查看任务"'));
  assert.ok(!index.includes('row("目标结论"') && !index.includes('row("测试结论"') && !index.includes('row("投递结论"'));
  assert.ok(studio.includes('add("Diff SHA", task.diff_head_sha)'));
  assert.ok(studio.includes("openTaskApproval"));
});
test("terminal page has a real scroll viewport, visible stream notice and compact inspector", () => {
  assert.ok(!index.includes(".runner-terminal-open{display:inline-flex"));
  assert.ok(index.includes("body.runner-terminal-open{overflow:hidden"));
  assert.ok(index.includes("#runner-terminal-page #wb-terminal{display:flex;flex:1 1 0;flex-direction:column"));
  assert.ok(index.includes("overflow-y:auto;overscroll-behavior:contain"));
  assert.ok(index.includes("#runner-terminal-inspector{flex:0 0 auto;min-width:0;max-height:34vh"));
  assert.ok(studio.includes("function runnerTerminalNotice(message)"));
  assert.ok(studio.includes("requestAnimationFrame(scrollToLatest)"));
});
test("inline task status is unboxed, updates phase and opens the same-page terminal", () => {
  const start = index.indexOf("function createDispatchReceiptUI(m)");
  const end = index.indexOf("\nfunction ", start);
  assert.ok(start >= 0 && end > start);
  const card = index.slice(start, end);
  assert.ok(card.includes("isLiveSessionTaskMessage(m)"));
  assert.ok(card.includes("dispatch-receipt-status"));
  assert.ok(card.includes("dispatch-receipt-id"));
  assert.ok(card.includes("dispatch-receipt-branch"));
  assert.ok(card.includes("dispatch-receipt-pr"));
  assert.ok(card.includes("/api/code/tasks"));
  assert.ok(card.includes('(taskRepo() ? "&repo=" + encodeURIComponent(taskRepo()) : "")'), "status polling sends the repository string, not the taskRepo function object");
  assert.ok(card.includes("window.omStudio.openTerminal(taskId, taskRepo())"));
  assert.ok(!card.includes("dispatch-receipt-conclusion") && !card.includes("HEAD SHA") && !card.includes("rawDetails"));
  assert.ok(!card.includes("appendDispatchCompletionReceipt"));
  assert.ok(studio.includes("openTerminal: openRunnerTerminalPage"));
  assert.ok(studio.includes("closeRunnerTerminalPage"));
});

test("conversation and task process details render without boxes", () => {
  assert.match(index, /#msgs \.row \.bub,[\s\S]*?padding:0!important;[\s\S]*?border:0!important;[\s\S]*?background:transparent!important/);
  assert.match(index, /#msgs \.assistant \.bub \.task-live\s*\{[\s\S]*?border:0!important;[\s\S]*?background:transparent!important/);
  assert.match(index, /#runner-terminal-inspector,[\s\S]*?#runner-terminal-approval\s*\{[\s\S]*?border:0!important;[\s\S]*?background:transparent!important/);
  assert.match(index, /#runner-terminal-inspector-body \.runner-terminal-diff\s*\{[\s\S]*?border:0!important;[\s\S]*?background:transparent!important/);
});

test("Workbench refreshes shared GitHub App status even when the document is backgrounded", () => {
  assert.match(studio, /window\.refreshGitHubAppStatus = function \(\) \{ return ghAppRefresh\(false, false\); \};/);
});
