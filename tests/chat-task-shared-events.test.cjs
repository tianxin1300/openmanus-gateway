"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const workerSrc = fs.readFileSync(path.join(ROOT, "worker.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "frontend/index.html"), "utf8");
const studioSrc = fs.readFileSync(path.join(ROOT, "frontend/studio.js"), "utf8");

function loadEventsRoute() {
  const start = workerSrc.indexOf('if (path === "/api/code/runner/events" && request.method === "GET")');
  const end = workerSrc.indexOf('if (path === "/api/internal/mcp/direct-access"', start);
  assert.ok(start >= 0 && end > start, "runner events route must exist");
  const code = "async function handleEvents(path, request, env, url) {\n" +
    workerSrc.slice(start, end) +
    "\nreturn null;\n}\nmodule.exports = { handleEvents };";
  const sandbox = {
    module: { exports: {} },
    Response, Request, Headers, URL, TextEncoder, ReadableStream, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON,
    setTimeout,
    CORS: {},
    json: (obj, status = 200) => new Response(JSON.stringify(obj), { status }),
    userFromReq: async () => "alice",
    codeTaskId: (v) => /^task-[A-Za-z0-9_-]{6,}$/.test(String(v || "")) ? String(v) : "",
    codeRepoReadAccess: async () => ({ ok: true }),
    codeTaskLoad: async () => ({ owner_user: "alice", repo: "acme/demo", task_id: "task-chat-0001", chat_id: "chat-original" }),
    codeTaskStreamCall: async () => { throw new Error("stream must not be read for a mismatched chat"); },
    codeTaskIsTrueTerminal: () => false
  };
  vm.runInNewContext(code, sandbox, { filename: "chat-task-events-route.slice.js" });
  return sandbox.module.exports.handleEvents;
}

test("CHAT-EVENT-001: chat task event stream is bound to the originating chat", async () => {
  const handleEvents = loadEventsRoute();
  const request = new Request("https://gw.test/api/code/runner/events?mode=task&repo=acme/demo&task_id=task-chat-0001&chat_id=chat-other");
  const response = await handleEvents("/api/code/runner/events", request, {
    KV: { async get() { return { owner_user: "alice", task_id: "task-chat-0001", repo: "acme/demo", chat_id: "chat-original" }; } }
  }, new URL(request.url));
  assert.equal(response.status, 404);
  const body = await response.json();
  assert.equal(body.error_code, "chat_task_mismatch");
});

test("CHAT-EVENT-002: chat cards subscribe to the same persisted sequenced task stream as Workbench", () => {
  assert.match(indexHtml, /function ensureChatTaskEventStream\(chat, binding\)/);
  assert.match(indexHtml, /\/api\/code\/runner\/events/);
  assert.match(indexHtml, /chat_id=.*encodeURIComponent\(chat\.id\)/);
  assert.match(indexHtml, /Last-Event-ID/);
  assert.match(indexHtml, /eventName === "status"/);
  assert.match(indexHtml, /eventName === "stream_complete" \|\| eventName === "done"/);
});

test("CHAT-EVENT-003: authorizing and verification-pending tasks retain a visible stop action even after Runner completion", () => {
  assert.match(studioSrc, /"verify_pending".*"authorizing".*"pr_creation_authorized"/);
  assert.match(studioSrc, /hasAuthoritativeTaskStatus/);
  assert.match(studioSrc, /!hasAuthoritativeTaskStatus && \(isTerminalTaskStatus\(terminalStatus\)/);
});
