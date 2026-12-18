"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const index = fs.readFileSync(path.join(__dirname, "../frontend/index.html"), "utf8");
const studio = fs.readFileSync(path.join(__dirname, "../frontend/studio.js"), "utf8");
const worker = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");
const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/workbench-github-write.yml"), "utf8");
const targetWorkflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/test-project.yml"), "utf8");
const streamScript = fs.readFileSync(path.join(__dirname, "../scripts/runner-log-stream.py"), "utf8");
const validationScript = fs.readFileSync(path.join(__dirname, "../scripts/run-test-project-validation.sh"), "utf8");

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

test("Runner log OIDC is restricted to the task-bound validation job", () => {
  assert.match(workflow, /id-token:\\s*write/);
  assert.match(streamScript, /ACTIONS_ID_TOKEN_REQUEST_URL/);
  assert.match(streamScript, /openmanus-runner-log-v1/);
  assert.match(targetWorkflow, /task_id:\\s*\\n\\s+description:/);
  assert.match(targetWorkflow, /RUNNER_LOG_WORKFLOW: test-project\\.yml/);
  assert.match(targetWorkflow, /TASK_ID: \\$\\{\\{ inputs\\.task_id \\}\\}/);

  const logJobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  assert.ok(logJobStart > 0, "task-bound OIDC Runner job must exist");
  const logJob = targetWorkflow.slice(logJobStart);
  assert.match(logJob, /if: \\$\\{\\{ github\\.event_name == 'workflow_dispatch' && inputs\\.task_id != ''/);
  assert.match(logJob, /id-token:\\s*write/);
  assert.match(logJob, /STREAM_LOGS: "true"/);
  assert.match(logJob, /RUNNER_LOG_SOURCE_JOB: runner-log-stream/);
  assert.match(logJob, /bash scripts\\/run-test-project-validation\\.sh/);
  assert.match(logJob, /Upload sanitized task-bound Runner output artifact/);

  const fastStart = targetWorkflow.indexOf("  fast-validation:");
  const fastEnd = targetWorkflow.indexOf("  target-job-negative-merge-branch:", fastStart);
  assert.ok(fastStart > 0 && fastEnd > fastStart, "fast-validation job boundary exists");
  assert.doesNotMatch(targetWorkflow.slice(fastStart, fastEnd), /id-token:\\s*write/,
    "untrusted PR validation must not receive an OIDC token");
  assert.match(targetWorkflow, /Run planned L1\\/L2 tests without task-bound streaming/);
  assert.match(targetWorkflow, /l1_files: \\$\\{\\{ steps\\.plan\\.outputs\\.l1_files \\}\\}/);

  assert.match(worker, /claims\\.workflow_ref !== repo \\+ "\\/\\.github\\/workflows\\/" \\+ workflow \\+ "@" \\+ expectedRef/);
  assert.match(worker, /index\\.target_ref/);
  assert.match(worker, /codeTaskId\\(body\\.task_id\\)/);
  assert.match(worker, /index\\.task_id !== taskId/);
  assert.match(worker, /claims\\.run_id/);
  assert.match(worker, /claims\\.run_attempt/);
  assert.match(worker, /body\\.source_attempt/);
  assert.match(worker, /claims\\.sha/);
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

test("task-bound validation streams real Runner output while tests execute and redacts secrets", () => {
  const logJobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  const logJob = targetWorkflow.slice(logJobStart);
  assert.ok(logJobStart > 0);
  assert.match(validationScript, /python3 scripts\\/runner-log-stream\\.py --file "\\$TEST_LOG" --done-file "\\$DONE_FILE".*&/);
  assert.match(validationScript, /spawn\\(process\\.execPath, \\['--test'/);
  assert.match(validationScript, /tee -a "\\$TEST_LOG"/);
  assert.match(validationScript, /node scripts\\/secret-canary-scan\\.mjs --paths "\\$TEST_LOG"/);
  assert.match(validationScript, /touch "\\$DONE_FILE"/);
  assert.match(validationScript, /wait "\\$STREAM_PID"/);
  assert.doesNotMatch(validationScript, /sleep\\s+0\\.05/);
  assert.match(streamScript, /def secret_values\\(\\)/);
  assert.match(streamScript, /def redact_line\\(line, secrets\\)/);
  assert.match(streamScript, /line = redact_line\\(raw_line, secrets/);
  assert.match(streamScript, /ACTIONS_ID_TOKEN_REQUEST_TOKEN/);
  assert.match(logJob, /RUNNER_LOG_SOURCE_JOB: runner-log-stream/);
  assert.match(logJob, /GATEWAY_RUNNER_LOG_URL:/);
  assert.doesNotMatch(logJob, /Download sanitized fast-validation Runner output/);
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
  ].join("; ") , path.join(__dirname, "../scripts/runner-log-stream.py")], { encoding: "utf8" });
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stdout.trim(), "prefix [REDACTED] [REDACTED] suffix");
});
