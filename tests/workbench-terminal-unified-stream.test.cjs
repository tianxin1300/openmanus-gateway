"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const workerSrc = fs.readFileSync(path.join(ROOT, "worker.js"), "utf8");
const studioSrc = fs.readFileSync(path.join(ROOT, "frontend/studio.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "frontend/index.html"), "utf8");
const pySrc = fs.readFileSync(path.join(ROOT, "scripts/runner-log-stream.py"), "utf8");

function makeMemoryStorage() {
  const map = new Map();
  const storage = {
    async get(key) {
      const val = map.get(key);
      return val === undefined ? undefined : structuredClone(val);
    },
    async put(key, val) {
      map.set(key, structuredClone(val));
    },
    async delete(key) {
      map.delete(key);
    },
    async deleteAlarm() {},
    async setAlarm() {},
    async transaction(fn) {
      return await fn(storage);
    }
  };
  return storage;
}

function makeDoNamespace(DoClass) {
  const instances = new Map();
  return {
    instances,
    idFromName(name) {
      return { name: String(name) };
    },
    get(id) {
      const key = id && id.name ? id.name : String(id);
      if (!instances.has(key)) {
        const storage = makeMemoryStorage();
        instances.set(key, new DoClass({ storage }, {}));
      }
      const inst = instances.get(key);
      return {
        fetch(url, init) {
          return inst.fetch(new Request(url, init));
        }
      };
    }
  };
}

function loadCodeRunnerDO() {
  const start = workerSrc.indexOf("export class CodeRunnerDO {");
  const end = workerSrc.indexOf("export default WORKER_DEFAULT", start);
  assert.ok(start >= 0 && end > start, "CodeRunnerDO class must exist");
  const code = workerSrc.slice(start, end).replace("export class CodeRunnerDO", "class CodeRunnerDO") + "\nmodule.exports = { CodeRunnerDO };";
  const sandbox = {
    module: { exports: {} },
    Response,
    Request,
    Headers,
    URL,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    RegExp,
    JSON,
    setTimeout,
    clearTimeout,
    console
  };
  vm.runInNewContext(code, sandbox, { filename: "CodeRunnerDO.slice.js" });
  return sandbox.module.exports.CodeRunnerDO;
}

function parseSse(text) {
  const events = [];
  for (const block of String(text || "").split("\n\n")) {
    let event = "message";
    let id = "";
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("id:")) id = line.slice(3).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (!data.length) continue;
    events.push({ event, id, data: JSON.parse(data.join("\n")) });
  }
  return events;
}

function loadTaskStreamHelpers() {
  const start = workerSrc.indexOf("function codeTaskStreamId(env, user, taskId)");
  const end = workerSrc.indexOf("const codeTaskKey =", start);
  const redactStart = workerSrc.indexOf("function codeVerifyRedact(text)");
  const redactEnd = workerSrc.indexOf("function codeVerifyErrorLines(text)", redactStart);
  assert.ok(start >= 0 && end > start && redactStart >= 0 && redactEnd > redactStart);
  const code = [
    "function codeRunnerNamespace(env) { return env.CODE_RUNNER || env.RUNNER || null; }",
    workerSrc.slice(redactStart, redactEnd),
    workerSrc.slice(start, end),
    "module.exports = { codeTaskStreamCall, codeTaskStreamEmit, codeTaskStreamEmitBatch, codeTaskStreamReconcileGithubLogs, codeTaskStreamExtractTestResult, codeTaskIsTrueTerminal };"
  ].join("\n");
  const sandbox = {
    module: { exports: {} },
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    RegExp,
    JSON,
    encodeURIComponent,
    codeGhApi: async () => ({ ok: false, status: 404 })
  };
  vm.runInNewContext(code, sandbox, { filename: "task-stream-helpers.slice.js" });
  return {
    exports: sandbox.module.exports,
    setCodeGhApi(fn) {
      sandbox.codeGhApi = fn;
    }
  };
}

function loadEventsRoute() {
  const start = workerSrc.indexOf('if (path === "/api/code/runner/events" && request.method === "GET")');
  const end = workerSrc.indexOf('if (path === "/api/internal/mcp/direct-access"', start);
  assert.ok(start >= 0 && end > start, "runner events route must exist");
  const code = "async function handleEvents(path, request, env, url) {\n" +
    workerSrc.slice(start, end) +
    "\nreturn null;\n}\nmodule.exports = { handleEvents };";
  return code;
}

test("TERMINAL-01: interleaved ai_mcp + actions_runner monotonic seq, >250 backlog drain, last_seq + Last-Event-ID reconnect, and stream_complete", async () => {
  const CodeRunnerDO = loadCodeRunnerDO();
  const ns = makeDoNamespace(CodeRunnerDO);
  const helpers = loadTaskStreamHelpers().exports;
  const env = { CODE_RUNNER: ns, KV: { puts: [], async put(k, v) { this.puts.push([k, v]); } } };

  await helpers.codeTaskStreamEmit(env, "alice", "task-term-0001", {
    source: "ai_mcp", type: "ai_tool", tool: "dispatch_workflow", text: "dispatch test-project", dedupe_key: "ai:1"
  });
  // Duplicate dedupe_key must not advance seq or duplicate row.
  await helpers.codeTaskStreamEmit(env, "alice", "task-term-0001", {
    source: "ai_mcp", type: "ai_tool", tool: "dispatch_workflow", text: "dispatch test-project", dedupe_key: "ai:1"
  });
  const runnerBatch = [];
  for (let i = 1; i <= 265; i++) {
    runnerBatch.push({
      source: "actions_runner", type: "log", run_id: "90001", job_id: "build", step: "test",
      source_sequence: i, line: "line-" + i, text: "line-" + i, dedupe_key: "rl:" + i
    });
  }
  await helpers.codeTaskStreamEmitBatch(env, "alice", "task-term-0001", runnerBatch);

  const routeCode = loadEventsRoute();
  const sandbox = {
    module: { exports: {} },
    Response, Request, Headers, URL, TextEncoder, ReadableStream, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON,
    setTimeout,
    CORS: {},
    json: (obj, status = 200) => new Response(JSON.stringify(obj), { status }),
    userFromReq: async () => "alice",
    codeTaskId: (v) => /^task-[A-Za-z0-9_-]{6,}$/.test(String(v || "")) ? String(v) : "",
    codeRepoReadAccess: async () => ({ ok: true }),
    codeTaskStreamCall: helpers.codeTaskStreamCall,
    codeTaskIsTrueTerminal: helpers.codeTaskIsTrueTerminal,
    codeTaskLoad: async () => ({
      task_id: "task-term-0001", repo: "acme/demo", status: "completed", conclusion: "success", stage: "done"
    }),
    codeRunnerCall: async () => null
  };
  vm.runInNewContext(routeCode, sandbox, { filename: "events-route.slice.js" });
  const handleEvents = sandbox.module.exports.handleEvents;

  const fullRes = await handleEvents(
    "/api/code/runner/events",
    new Request("https://gw.test/api/code/runner/events?mode=task&repo=acme/demo&task_id=task-term-0001"),
    env,
    new URL("https://gw.test/api/code/runner/events?mode=task&repo=acme/demo&task_id=task-term-0001")
  );
  assert.equal(fullRes.status, 200);
  const fullEvents = parseSse(await fullRes.text());
  const dataEvents = fullEvents.filter(e => e.event === "ai_tool" || e.event === "log");
  assert.equal(dataEvents.length, 266, "must drain all 1 + 265 events across >250 page boundary");
  const seqs = dataEvents.map(e => Number(e.id));
  assert.deepEqual(seqs, Array.from({ length: 266 }, (_, i) => i + 1));
  assert.equal(dataEvents[0].data.source, "ai_mcp");
  assert.equal(dataEvents[1].data.source, "actions_runner");
  const completeEvt = fullEvents.find(e => e.event === "stream_complete");
  assert.ok(completeEvt, "must emit stream_complete at terminal state");
  assert.equal(completeEvt.data.final_seq, 266);

  // Reconnect using last_seq + Last-Event-ID = 260 -> only 261..266 returned (0 drops, 0 dupes).
  const resumeReq = new Request(
    "https://gw.test/api/code/runner/events?mode=task&repo=acme/demo&task_id=task-term-0001&last_seq=260",
    { headers: { "Last-Event-ID": "260" } }
  );
  const resumeRes = await handleEvents("/api/code/runner/events", resumeReq, env, new URL(resumeReq.url));
  const resumeEvents = parseSse(await resumeRes.text());
  const resumedLogs = resumeEvents.filter(e => e.event === "log");
  assert.deepEqual(resumedLogs.map(e => Number(e.id)), [261, 262, 263, 264, 265, 266]);
  assert.equal(env.KV.puts.length, 0, "streaming and reconnect must never write KV");
});

test("TERMINAL-02: post-run GitHub log reconciliation backfills missed logs once, extracts test_result, and does zero KV puts", async () => {
  const CodeRunnerDO = loadCodeRunnerDO();
  const ns = makeDoNamespace(CodeRunnerDO);
  const { exports: helpers, setCodeGhApi } = loadTaskStreamHelpers();
  let ghCalls = 0;
  setCodeGhApi(async (_env, url) => {
    ghCalls++;
    if (url.includes("/actions/runs/555666/jobs")) {
      return { ok: true, data: { jobs: [{ id: 777888, name: "unit-tests" }] } };
    }
    if (url.includes("/actions/jobs/777888/logs")) {
      return {
        ok: true,
        data: [
          "2026-12-22T10:00:00.000Z ##[group]Run npm test",
          "2026-12-22T10:00:01.000Z Authorization: Bearer supersecretvalue12345",
          "2026-12-22T10:00:02.000Z ℹ tests 12",
          "2026-12-22T10:00:02.001Z ℹ pass 12",
          "2026-12-22T10:00:02.002Z ℹ fail 0",
          "2026-12-22T10:00:02.003Z ##[endgroup]"
        ].join("\n")
      };
    }
    return { ok: false, status: 404 };
  });
  const env = { CODE_RUNNER: ns, KV: { puts: [], async put(k, v) { this.puts.push([k, v]); } } };

  await helpers.codeTaskStreamReconcileGithubLogs(env, "alice", "acme/demo", "task-rec-0001", {
    run_id: "555666", workflow: "test-project.yml", request_id: "mcp-" + "a".repeat(48), conclusion: "success"
  });
  assert.equal(ghCalls, 2);
  // Repeat call must be a no-op (claimed once in DO).
  await helpers.codeTaskStreamReconcileGithubLogs(env, "alice", "acme/demo", "task-rec-0001", {
    run_id: "555666", workflow: "test-project.yml", request_id: "mcp-" + "a".repeat(48), conclusion: "success"
  });
  assert.equal(ghCalls, 2, "repeat reconciliation must not re-fetch GitHub logs");
  assert.equal(env.KV.puts.length, 0, "reconciliation must not write KV");

  const snap = await helpers.codeTaskStreamCall(env, "alice", "task-rec-0001", "task-events", { after: 0, limit: 100 });
  assert.ok(snap && snap.ok);
  const ghLogs = snap.events.filter(e => e.source === "github_reconcile" && e.type === "log");
  assert.equal(ghLogs.length, 5);
  assert.ok(ghLogs.every(e => !e.text.includes("supersecretvalue12345")), "secrets must be redacted");
  const testEvt = snap.events.find(e => e.type === "test_result");
  assert.ok(testEvt, "must emit extracted test_result block");
  assert.equal(testEvt.tests, 12);
  assert.equal(testEvt.pass, 12);
  assert.equal(testEvt.fail, 0);
  const reconcileEvt = snap.events.find(e => e.type === "reconcile");
  assert.ok(reconcileEvt, "must emit reconcile alignment event");
  assert.equal(reconcileEvt.backfilled_lines, 5);
  assert.equal(reconcileEvt.aligned, true);
});

test("TERMINAL-03: POST /api/code/mcp/cancel cancels active workbench-github-write.yml run", async () => {
  const start = workerSrc.indexOf('if (path === "/api/code/mcp/cancel" && request.method === "POST")');
  const end = workerSrc.indexOf("// ---- v105", start);
  assert.ok(start >= 0 && end > start);
  const routeCode = "async function handleCancel(path, request, env, url) {\n" +
    workerSrc.slice(start, end) +
    "\nreturn null;\n}\nmodule.exports = { handleCancel };";

  const reqId = "mcp-" + "b".repeat(48);
  const ghCancelCalls = [];
  const runnerUpdates = [];
  const taskRecords = [];
  const sandbox = {
    module: { exports: {} },
    Response, Request, Headers, URL, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON,
    encodeURIComponent,
    json: (obj, status = 200) => new Response(JSON.stringify(obj), { status }),
    userFromReq: async () => "alice",
    codeOwnerGuard: () => "",
    codeTaskId: (v) => String(v || ""),
    codeRepoReadAccess: async () => ({ ok: true }),
    codeTaskLoad: async () => ({
      task_id: "task-wb-0001", owner_user: "alice", repo: "acme/demo", status: "running",
      mcp_request: {
        task_id: "task-wb-0001", request_id: reqId, target_workflow: "workbench-github-write.yml",
        status: "running", target_run_id: "888999"
      }
    }),
    codeRunnerCall: async (_e, _u, _r, action, payload) => {
      if (action === "state") return { ok: true, runner: { request_id: reqId, status: "running", target_run_id: "888999" } };
      if (action === "update") { runnerUpdates.push(payload); return { ok: true }; }
      return null;
    },
    codeGhApi: async (_e, url, init) => {
      ghCancelCalls.push({ url, method: init && init.method });
      return { ok: true };
    },
    codeTaskRecord: async (_e, _u, _repo, _tid, patch) => { taskRecords.push(patch); return { ok: true }; }
  };
  vm.runInNewContext(routeCode, sandbox, { filename: "cancel-route.slice.js" });

  const env = { KV: { async get() { return null; } } };
  const req = new Request("https://gw.test/api/code/mcp/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task_id: "task-wb-0001", repo: "acme/demo" })
  });
  const res = await sandbox.module.exports.handleCancel("/api/code/mcp/cancel", req, env, new URL(req.url));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.workflow, "workbench-github-write.yml");
  assert.equal(body.target_run_id, "888999");
  assert.equal(body.status, "cancelling");
  assert.equal(ghCancelCalls.length, 1);
  assert.equal(ghCancelCalls[0].method, "POST");
  assert.ok(ghCancelCalls[0].url.endsWith("/repos/acme/demo/actions/runs/888999/cancel"));
  assert.equal(runnerUpdates.length, 1);
  assert.equal(taskRecords.length, 1);
  assert.equal(taskRecords[0].status, "cancelling");
});

test("TERMINAL-04: runner-log-stream.py tags actions_runner; compact 8-step bar, structured diff/test blocks, approve gating, and stream_complete abort", () => {
  // Python syntax check + source tag check.
  execFileSync("python3", ["-B", "-c", "import ast; ast.parse(open('scripts/runner-log-stream.py').read())"], { cwd: ROOT });
  const sourceMatches = pySrc.match(/"source":\s*"actions_runner"/g) || [];
  assert.equal(sourceMatches.length, 2, "both payload and marker in runner-log-stream.py must tag actions_runner");

  // Compact 8-column desktop pipeline + preserved mobile rule + approve button inside .wb-terminal-head.
  assert.match(indexHtml, /\.rt-pipe-grid\{display:grid;grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/);
  assert.match(indexHtml, /@media\(max-width:760px\)\{[\s\S]{0,120}\.rt-pipe-grid\{grid-template-columns:1fr!important/);
  assert.match(indexHtml, /class="wb-terminal-head"[\s\S]*?id="runner-terminal-approve"[^>]*hidden/);
  assert.match(indexHtml, /\.wb-diff-add\{[^}]*background:/);
  assert.match(indexHtml, /\.wb-diff-del\{[^}]*background:/);
  assert.match(indexHtml, /\.wb-terminal-test-block\[data-conclusion="success"\]/);

  // Execute frontend structured block & approve button logic in a minimal DOM sandbox.
  function makeEl(tag) {
    const el = {
      tagName: String(tag || "div").toUpperCase(),
      className: "",
      textContent: "",
      dataset: {},
      children: [],
      hidden: false,
      disabled: false,
      attrs: {},
      scrollTop: 0,
      scrollHeight: 100,
      append(...nodes) { this.children.push(...nodes); },
      appendChild(n) { this.children.push(n); return n; },
      remove() {},
      setAttribute(k, v) { this.attrs[k] = v; },
      querySelector(sel) {
        if (sel === ".runner-log-lines") return this.children.find(c => c.className === "runner-log-lines") || null;
        if (sel === ".wb-terminal-status-line") return this.children.find(c => c.className === "wb-terminal-status-line") || null;
        return null;
      },
      get lastElementChild() { return this.children[this.children.length - 1] || null; },
      get firstElementChild() { return this.children[0] || null; }
    };
    return el;
  }

  const approveBtn = makeEl("button");
  approveBtn.hidden = true;
  approveBtn.disabled = true;
  const outputEl = makeEl("div");
  const statusEl = makeEl("span");
  const abortedRef = { aborted: false };

  const start = studioSrc.indexOf("function runnerSourceTag(source)");
  const end = studioSrc.indexOf("function parseRunnerSseBlock(block)", start);
  assert.ok(start >= 0 && end > start);

  const sandbox = {
    runnerLastSeq: 0,
    requestedTaskId: "task-ui-0001",
    requestedTaskRepo: "acme/demo",
    state: { project: "acme/demo" },
    runnerEventController: { abort() { abortedRef.aborted = true; } },
    runnerTerminalStatus(v) { statusEl.textContent = String(v || ""); },
    runnerTerminalNotice() {},
    document: {
      createElement: makeEl,
      getElementById(id) {
        if (id === "runner-terminal-approve") return approveBtn;
        if (id === "wb-terminal-output") return outputEl;
        if (id === "wb-terminal-status") return statusEl;
        return null;
      }
    },
    requestAnimationFrame: null
  };
  vm.runInNewContext(studioSrc.slice(start, end), sandbox, { filename: "studio-terminal.slice.js" });

  // Diff block with full-line green/red classes.
  sandbox.applyRunnerTerminalEvent("diff", {
    source: "actions_runner", type: "diff", branch: "code/demo",
    diff: "diff --git a/a.txt b/a.txt\n@@ -1,1 +1,1 @@\n-old\n+new"
  }, "1");
  const diffBlock = outputEl.children[0];
  assert.ok(diffBlock.className.includes("wb-terminal-diff-block"));
  const diffLines = diffBlock.children[1].children;
  assert.ok(diffLines.some(l => l.className.includes("wb-diff-del") && l.textContent === "-old"));
  assert.ok(diffLines.some(l => l.className.includes("wb-diff-add") && l.textContent === "+new"));

  // Test result block class matches CSS (.wb-terminal-test-block).
  sandbox.applyRunnerTerminalEvent("test_result", {
    source: "github_reconcile", type: "test_result", conclusion: "success", tests: 4, pass: 4, fail: 0
  }, "2");
  const testBlock = outputEl.children[1];
  assert.ok(testBlock.className.includes("wb-terminal-test-block"), "must use wb-terminal-test-block class");
  assert.equal(testBlock.dataset.conclusion, "success");

  // Approve button hidden during running or missing PR; shown ONLY on awaiting_approval + valid PR.
  sandbox.syncRunnerApproveButton({ status: "running", pr_number: "12", pr_url: "https://github.com/acme/demo/pull/12" });
  assert.equal(approveBtn.hidden, true);
  sandbox.syncRunnerApproveButton({ status: "awaiting_approval", pr_number: "", pr_url: "" });
  assert.equal(approveBtn.hidden, true);
  sandbox.syncRunnerApproveButton({ status: "awaiting_approval", pr_number: "12", pr_url: "https://github.com/acme/demo/pull/12" });
  assert.equal(approveBtn.hidden, false);
  assert.equal(approveBtn.disabled, false);

  // stream_complete aborts SSE controller and appends terminal status line.
  sandbox.applyRunnerTerminalEvent("stream_complete", {
    status: "awaiting_approval", final_seq: 9, pr_number: "12", pr_url: "https://github.com/acme/demo/pull/12"
  }, "9");
  assert.equal(abortedRef.aborted, true);
  assert.ok(outputEl.querySelector(".wb-terminal-status-line"));
  assert.equal(sandbox.runnerLastSeq, 9);
});
