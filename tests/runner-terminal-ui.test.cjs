"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const index = fs.readFileSync(path.join(__dirname, "../frontend/index.html"), "utf8");
const studio = fs.readFileSync(path.join(__dirname, "../frontend/studio.js"), "utf8");
const worker = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");
const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/workbench-github-write.yml"), "utf8");
const targetWorkflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/test-project.yml"), "utf8");
const streamScript = fs.readFileSync(path.join(__dirname, "../scripts/runner-log-stream.py"), "utf8");

test("studio readiness marker is published only after initialization", () => {
  const init = studio.indexOf("function init()");
  const marker = studio.indexOf("window.__omStudio = true;");
  const api = studio.indexOf("window.omStudio = {");
  assert.ok(init >= 0 && marker > init, "readiness marker must follow init");
  assert.ok(api > init && api < marker, "studio API must be exposed before readiness");
  assert.equal(studio.slice(0, init).includes("window.__omStudio = true;"), false);
});

test("Runner terminal is a dedicated full-screen page with file/code and composer entry points", () => {
  assert.match(index, /id="runner-terminal-page"[^>]*role="dialog"/);
  assert.match(index, /id="runner-terminal-toolbar"/);
  assert.match(index, /id="runner-terminal-task-id"/);
  assert.match(index, /id="runner-terminal-run-id"/);
  assert.match(index, /id="runner-terminal-branch"/);
  assert.match(index, /id="wb-terminal-status"/);
  assert.match(index, /id="runner-terminal-stop"/);
  assert.match(index, /id="runner-terminal-back"/);
  assert.match(index, /id="runner-terminal-mount">\s*<section id="wb-terminal"/);
  assert.doesNotMatch(index, /id="wb-open-logs"/);
  assert.doesNotMatch(index, /id="wb-logs-dialog"/);
  assert.match(index, /id="wb-terminal-open"/);
  assert.match(index, /id="composer-terminal-open"/);
  assert.match(index, /aria-label="GitHub Actions Runner 实时日志"/);
  assert.match(studio, /function mountRunnerTerminalPage\(\)/);
  assert.match(studio, /mount\.appendChild\(terminal\)/);
  assert.match(studio, /function openRunnerTerminalPage\(taskId\)/);
  assert.match(studio, /function closeRunnerTerminalPage\(\)/);
  assert.doesNotMatch(studio, /document\.getElementById\("wb-open-logs"\);\s*if \(logsButton\) logsButton\.click\(\);/);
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

test("Runner log uploader uses GitHub OIDC and the target job grants only id-token permission", () => {
  assert.match(workflow, /id-token:\s*write/);
  assert.match(workflow, /python3 scripts\/runner-log-stream\.py/);
  assert.match(workflow, /GATEWAY_RUNNER_LOG_URL:/);
  assert.match(streamScript, /ACTIONS_ID_TOKEN_REQUEST_URL/);
  assert.match(streamScript, /openmanus-runner-log-v1/);
  assert.match(targetWorkflow, /task_id:\s*\n\s+description:/);
  assert.match(targetWorkflow, /RUNNER_LOG_WORKFLOW: test-project\.yml/);
  assert.match(targetWorkflow, /TASK_ID: \$\{\{ inputs\.task_id \}\}/);
  assert.match(targetWorkflow, /python3 scripts\/runner-log-stream\.py/);
  const logJobStart = targetWorkflow.indexOf("  runner-log-stream:");
  assert.ok(logJobStart > 0, "OIDC upload must be isolated to the task-scoped Runner log job");
  assert.match(targetWorkflow.slice(logJobStart), /id-token:\s*write/);
  const fastStart = targetWorkflow.indexOf("  fast-validation:");
  const fastEnd = targetWorkflow.indexOf("  target-job-negative-merge-branch:", fastStart);
  assert.ok(fastStart > 0 && fastEnd > fastStart, "fast-validation job boundary exists");
  assert.doesNotMatch(targetWorkflow.slice(fastStart, fastEnd), /id-token:\\s*write/, "OIDC permission stays isolated to the uploader job");
  assert.match(worker, /claims\.workflow_ref !== repo \+ "\/\.github\/workflows\/" \+ workflow \+ "@" \+ expectedRef/);
  assert.match(worker, /index\.target_ref/);
  assert.match(worker, /codeTaskId\(body\.task_id\)/);
  assert.match(worker, /index\.task_id !== taskId/);
  assert.match(worker, /claims\.run_id/);
  assert.match(worker, /claims\.run_attempt/);
  assert.match(worker, /body\.source_attempt/);
  assert.match(worker, /claims\.sha/);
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

test("test-project delivers only secret-scanned Runner output and never simulates log pacing", () => {
  const jobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  assert.ok(jobStart > 0, "task-scoped OIDC delivery job must exist");
  const job = targetWorkflow.slice(jobStart);
  assert.match(targetWorkflow, /node scripts\/secret-canary-scan\.mjs --paths "\$TEST_OUTPUT"/);
  assert.match(targetWorkflow, /output_safe=true/);
  assert.match(targetWorkflow, /Prepare task-bound Runner log artifact[\s\S]*?OUTPUT_SAFE:/);
  assert.match(job, /Download sanitized fast-validation Runner output/);
  assert.match(job, /python3 scripts\/runner-log-stream\.py --file "\$SOURCE_LOG" --done-file "\$DONE_FILE"/);
  assert.match(job, /touch "\$DONE_FILE"/);
  assert.doesNotMatch(job, /sleep\s+0\.05|tee -a "\$STREAM_LOG"/, "do not add artificial delay or replay through a synthetic stream file");
  assert.match(job, /id-token:\s*write/);
});
