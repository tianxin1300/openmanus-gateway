"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const worker = fs.readFileSync(path.resolve(__dirname, "../worker.js"), "utf8");
const githubApp = fs.readFileSync(path.resolve(__dirname, "../github-app.js"), "utf8");

test("MCP failure diagnostics include tool, code, request/task IDs, and a redacted summary", () => {
  const start = worker.indexOf("function codeMcpSafeErrorSummary(");
  const end = worker.indexOf("\nasync function codeMcpCall(", start);
  assert.ok(start >= 0 && end > start, "MCP diagnostic helpers must exist before codeMcpCall");
  const sandbox = {};
  vm.runInNewContext(worker.slice(start, end) +
    "\nglobalThis.codeMcpFailureResult = codeMcpFailureResult;", sandbox);
  const failure = sandbox.codeMcpFailureResult(
    "dispatch_workflow", 404, "HTTP_404", "mcp-" + "a".repeat(48),
    "task-" + "b".repeat(32), "Not found Bearer secret-value?access_token=hidden"
  );
  assert.equal(failure.ok, false);
  assert.equal(failure.code, "HTTP_404");
  assert.equal(failure.tool, "dispatch_workflow");
  assert.match(failure.msg, /工具名：dispatch_workflow/);
  assert.match(failure.msg, /错误码：HTTP_404/);
  assert.match(failure.msg, /request_id：mcp-a{48}/);
  assert.match(failure.msg, /task_id：task-b{32}/);
  assert.match(failure.msg, /服务端错误摘要：Not found/);
  assert.doesNotMatch(failure.msg, /secret-value|hidden/);
  assert.ok(failure.error_summary.length <= 240);
});

test("Gateway preserves upstream HTTP and JSON-RPC errors instead of replacing them with a generic message", () => {
  const start = worker.indexOf("async function codeMcpCall(");
  const end = worker.indexOf("\nfunction codeRunnerOidcBytes(", start + 1);
  assert.ok(start >= 0 && end > start);
  const body = worker.slice(start, end);
  assert.match(body, /const responseText = await response\.text\(\)/);
  assert.match(body, /JSONRPC_/);
  assert.match(body, /HTTP_" \+ String\(response\.status\)/);
  assert.match(body, /error_code: failure\.code/);
  assert.match(body, /error_summary: failure\.error_summary/);
  assert.match(body, /return failure;/);
});

test("chat and GitHub App dispatch surfaces retain structured MCP failure fields", () => {
  const fsCallStart = worker.indexOf("async function fsTMcpCall(");
  const fsCallEnd = worker.indexOf("\nasync function fsTDispatchWorkflow(", fsCallStart);
  assert.ok(fsCallStart >= 0 && fsCallEnd > fsCallStart);
  const fsCall = worker.slice(fsCallStart, fsCallEnd);
  assert.match(fsCall, /text: failure\.msg/);
  assert.match(fsCall, /code: failure\.code/);
  assert.match(fsCall, /request_id: failure\.request_id/);
  assert.match(fsCall, /task_id: failure\.task_id/);
  assert.match(githubApp, /code: dispatched && dispatched\.code/);
  assert.match(githubApp, /tool: dispatched && dispatched\.tool/);
  assert.match(githubApp, /task_id: dispatched && dispatched\.task_id/);
  assert.match(githubApp, /request_id: dispatched && dispatched\.request_id/);
  assert.match(githubApp, /error_summary: dispatched && dispatched\.error_summary/);
});
