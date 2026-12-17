"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const index = fs.readFileSync(path.join(__dirname, "../frontend/index.html"), "utf8");
const studio = fs.readFileSync(path.join(__dirname, "../frontend/studio.js"), "utf8");
const worker = fs.readFileSync(path.join(__dirname, "../worker.js"), "utf8");
const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/workbench-github-write.yml"), "utf8");
const streamScript = fs.readFileSync(path.join(__dirname, "../scripts/runner-log-stream.py"), "utf8");

test("studio readiness marker is published only after initialization", () => {
  const init = studio.indexOf("function init()");
  const marker = studio.indexOf("window.__omStudio = true;");
  const api = studio.indexOf("window.omStudio = { state: state");
  assert.ok(init >= 0 && marker > init, "readiness marker must follow init");
  assert.ok(api > init && api < marker, "studio API must be exposed before readiness");
  assert.equal(studio.slice(0, init).includes("window.__omStudio = true;"), false);
});

test("Workbench renders a real Runner terminal beside historical deployment logs", () => {
  assert.match(index, /id="wb-term-tabs"/);
  assert.match(index, /id="wb-terminal"[^>]*aria-label="GitHub Actions Runner 实时日志"/);
  assert.match(index, /id="wb-terminal-output"/);
  assert.match(index, /id="wb-runlogs"/);
  assert.match(index, /此处只显示经 GitHub OIDC 验证并持久化的真实 Actions 输出/);
});

test("Workbench terminal consumes authenticated SSE with sequence replay and no simulated EventSource output", () => {
  assert.match(studio, /api\("\/api\/code\/runner\/events"/);
  assert.match(studio, /Last-Event-ID/);
  assert.match(studio, /runnerLastSeq/);
  assert.match(studio, /appendRunnerTerminalEntry/);
  assert.match(studio, /output\.textContent/);
  assert.match(studio, /connectRunnerTerminal\(j\.request_id, taskId, state\.project\)/);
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
  assert.match(worker, /claims\.workflow_ref !== repo \+ "\/\.github\/workflows\/" \+ workflow \+ "@refs\/heads\/main"/);
  assert.match(worker, /claims\.run_id/);
  assert.match(worker, /claims\.run_attempt/);
  assert.match(worker, /body\.source_attempt/);
  assert.match(worker, /claims\.sha/);
});
