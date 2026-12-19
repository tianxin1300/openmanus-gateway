"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const worker = fs.readFileSync(path.join(root, "worker.js"), "utf8");
const chat = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
const studio = fs.readFileSync(path.join(root, "frontend/studio.js"), "utf8");
const targetWorkflow = fs.readFileSync(path.join(root, ".github/workflows/test-project.yml"), "utf8");

test("DISPATCH-CLOSURE-01: test-project dispatch is limited to authorized ci/fix-p0 refs and explicit L4=no", () => {
  const start = worker.indexOf('if (name === "dispatch_workflow" && args.target_workflow === "test-project.yml")');
  const end = worker.indexOf("\n  let expectedHeadSha", start);
  assert.ok(start >= 0 && end > start, "test-project dispatch policy guard exists");
  const guard = worker.slice(start, end);
  assert.match(guard, /targetRef/);
  assert.match(guard, /ci\\\//);
  assert.match(guard, /fix\\\/p0-/);
  assert.match(guard, /inputs\.ref\s*\|\|?\s*""/);
  assert.match(guard, /inputs\.authorize_l4\s*\|\|?\s*""/);
  assert.match(guard, /!== "no"/);
  assert.match(guard, /task_id: taskId/);
  assert.doesNotMatch(guard, /main.*allow|allow.*main/i);
});

test("DISPATCH-CLOSURE-02: each tracked dispatch writes one owner/task/request/workflow/ref correlation record", () => {
  const start = worker.indexOf('const runnerWorkflow = name === "dispatch_workflow"');
  const end = worker.indexOf("\n  if (name !== " + '"get_file"' + ")", start);
  assert.ok(start >= 0 && end > start, "runner task correlation block exists");
  const block = worker.slice(start, end);
  assert.match(block, /runnerWorkflow === "test-project\.yml"/);
  assert.match(block, /test-project\.yml/);
  assert.doesNotMatch(block, /workbench-github-write\.yml/);
  assert.match(worker, /saved\.tool === "update_file"/);
  assert.match(worker, /saved\.target_workflow === "workbench-github-write\.yml"/);
  assert.match(worker, /const targetRequestId = runnerTracked\s*\?\s*String\(runInfo\.target_request_id \|\| runInfo\.request_id \|\| requestId \|\| ""\)/);
  assert.match(block, /code:mcp-runner:/);
  assert.match(block, /code:mcp-task:/);
  assert.match(block, /code:mcp-task-repo:/);
  assert.match(block, /owner_user: principal/);
  assert.match(block, /task_id: taskId/);
  assert.match(block, /target_workflow: runnerWorkflow/);
  assert.match(block, /target_ref: String\(args\.target_ref/);
  assert.match(block, /codeTaskRecord\(env, principal, scope, taskId/);
});

test("DISPATCH-CLOSURE-03: status lookup is task_id-first and returns Relay, Target and conclusion fields", () => {
  const start = worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")');
  const end = worker.indexOf("// ---- v105", start);
  assert.ok(start >= 0 && end > start, "general task status route exists");
  const route = worker.slice(start, end);
  assert.match(route, /code:mcp-task:/);
  assert.match(route, /codeTaskLoad\(env, user, index\.repo, taskId/);
  assert.match(route, /runner\.target_workflow !== index\.target_workflow/);
  assert.match(route, /workflow: index\.target_workflow/);
  assert.match(route, /relay_run_id: runner\.relay_run_id/);
  assert.match(route, /target_run_id: runner\.target_run_id/);
  assert.match(route, /conclusion: runner\.conclusion/);
  assert.match(route, /saved\.tool === "update_file"/);
  assert.match(route, /const manifest = task/);
  assert.doesNotMatch(route, /saved\.target_workflow !== "workbench-github-write\.yml"/);
  const genericStatusStart = route.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', 1);
  assert.ok(genericStatusStart > 0, "legacy Workbench status route remains available");
  const runnerStatus = route.slice(0, genericStatusStart);
  assert.ok(runnerStatus.includes('env.KV.get("code:mcp-runner:" + index.request_id, "json")'));
  assert.ok(runnerStatus.includes("runner_dispatches"));
  assert.ok(runnerStatus.includes("log_sequence"));
  assert.ok(runnerStatus.includes("last_received_record"));
  assert.ok(!runnerStatus.includes("saved.target_workflow"));
  assert.ok(!runnerStatus.includes("saved.target_ref"));
  assert.ok(!runnerStatus.includes("mcp_request: {"), "terminal status persistence must not overwrite the latest task operation pointer");
});

test("DISPATCH-CLOSURE-04: chat dispatch receipt replaces the generic task timeline and polls the same task id", () => {
  assert.match(chat, /function createDispatchReceiptUI\(m\)/);
  assert.match(chat, /dispatchIntent = commandMode/);
  assert.match(chat, /createTaskStatusUI\(am\)/);
  assert.match(chat, /\/api\/code\/mcp\/status\?task_id=/);
  assert.match(chat, /window\.location\.origin \+ "\/\?task_id="/);
  assert.match(chat, /conclusion=/);
  const receiptStart = chat.indexOf("function createDispatchReceiptUI(m)");
  const receiptEnd = chat.indexOf("function createTaskStatusUI(m)", receiptStart);
  const receipt = chat.slice(receiptStart, receiptEnd);
  assert.match(receipt, /test_conclusion/);
  assert.match(receipt, /delivery_conclusion/);
  assert.match(receipt, /target_run_url/);
  assert.match(receipt, /appendDispatchCompletionReceipt/);
});

test("DISPATCH-CLOSURE-05: developer workbench resolves task_id from URL, opens task/terminal view and subscribes to SSE", () => {
  assert.match(studio, /new URLSearchParams\(window\.location\.search/);
  assert.match(studio, /requestedTaskId/);
  assert.match(studio, /window\.omStudio = \{/);
  assert.match(studio, /openTask: function \(taskId, repo\)/);
  assert.match(studio, /openRunnerTerminalPage\(requestedTaskId\)/);
  assert.match(studio, /runner-terminal-page/);
  assert.match(studio, /connectRunnerTerminal\(j\.request_id, taskId, j\.repo \|\| state\.project\)/);
  assert.match(studio, /\/api\/code\/runner\/events/);
  assert.match(studio, /Last-Event-ID/);
});

test("DISPATCH-CLOSURE-06: task-bound test-project Runner job uses OIDC and passes its task correlation", () => {
  assert.ok(targetWorkflow.includes("task_id:"));
  assert.ok(targetWorkflow.includes("id-token: write"));
  assert.ok(targetWorkflow.includes("TASK_ID: ${{ inputs.task_id }}"));
  assert.ok(targetWorkflow.includes("REQUEST_ID: ${{ inputs.request_id }}"));
  assert.ok(targetWorkflow.includes("RUNNER_LOG_WORKFLOW: test-project.yml"));
  assert.ok(targetWorkflow.includes("RUNNER_LOG_SOURCE_JOB: runner-log-stream"));
  assert.ok(targetWorkflow.includes('STREAM_LOGS: "true"'));
  assert.ok(targetWorkflow.includes("bash scripts/run-test-project-validation.sh"));
  const jobStart = targetWorkflow.lastIndexOf("  runner-log-stream:");
  assert.ok(jobStart > 0);
  const job = targetWorkflow.slice(jobStart);
  assert.ok(job.includes("if: ${{ github.event_name == 'workflow_dispatch' && inputs.task_id != ''"));
  assert.ok(job.includes("id-token: write"));
  const validation = fs.readFileSync(path.join(root, "scripts/run-test-project-validation.sh"), "utf8");
  assert.ok(validation.includes("python3 scripts/runner-log-stream.py"));
  assert.ok(job.includes("GATEWAY_RUNNER_LOG_URL:"));
  const script = fs.readFileSync(path.join(root, "scripts/runner-log-stream.py"), "utf8");
  assert.ok(script.includes('task_id = os.environ.get("TASK_ID"'));
  assert.ok(script.includes('"task_id": task_id'));
});
test("DISPATCH-CLOSURE-07: OIDC log ingress binds repo, workflow, ref, task id, run attempt and SHA to the stored request", () => {
  const start = worker.indexOf('if (path === "/api/code/runner/logs" && request.method === "POST")');
  const end = worker.indexOf('if (path === "/api/code/runner/events" && request.method === "GET")', start);
  assert.ok(start >= 0 && end > start);
  const route = worker.slice(start, end);
  for (const token of ["claims.repository !== repo", "claims.ref !== expectedRef", "claims.workflow_ref", "codeTaskId(body.task_id)", "index.task_id !== taskId", "index.target_request_id !== targetRequestId", "index.target_workflow !== workflow", "index.target_ref", "run_attempt: String(body.source_attempt || \"1\")", "sha,", "request_id: requestId", "task_id: taskId"]) {
    assert.ok(route.includes(token), "OIDC log route must bind " + token);
  }
  assert.match(route, /workbench-github-write\.yml/);
  assert.match(route, /test-project\.yml/);
});

test("DISPATCH-CLOSURE-08: Gateway request_id and Relay target request_id remain distinct and correlated", () => {
  const requestIdStart = worker.indexOf("if (targetInputsBeforeRequestId) {");
  const requestIdEnd = worker.indexOf("const targetInputs =", requestIdStart);
  assert.ok(requestIdStart >= 0 && requestIdEnd > requestIdStart);
  const requestIdBlock = worker.slice(requestIdStart, requestIdEnd);
  assert.match(requestIdBlock, /args\.target_workflow === "test-project\.yml"/);
  assert.match(requestIdBlock, /targetInputsBeforeRequestId/);
  assert.match(requestIdBlock, /args\.target_workflow === "test-project\.yml"[\s\S]*?\? \{ \.\.\.targetInputsBeforeRequestId \}/, "test-project preserves the Gateway/Relay request-id boundary");
  assert.match(requestIdBlock, /: \{ \.\.\.targetInputsBeforeRequestId, request_id: requestId \}/, "Workbench dispatch still forwards its request id");
  const relayIdStart = worker.indexOf("const relayRunId = String(runInfo.relay_run_id");
  const relayIdEnd = worker.indexOf('await codeRunnerCall(env, principal, requestId, "update"', relayIdStart);
  assert.ok(relayIdStart >= 0 && relayIdEnd > relayIdStart);
  const relayIdBlock = worker.slice(relayIdStart, relayIdEnd);
  assert.match(relayIdBlock, /runInfo\.request_id/);
  assert.match(relayIdBlock, /requestId/);
  assert.doesNotMatch(relayIdBlock, /relay-/);
  assert.match(relayIdBlock, /target_request_id/);
  assert.match(worker, /record\.target_request_id \|\| record\.request_id/);
});

test("DISPATCH-CLOSURE-09: stop endpoint cancels only the authenticated task-bound Target Run", () => {
  const start = worker.indexOf('if (path === "/api/code/mcp/cancel" && request.method === "POST")');
  const end = worker.indexOf("// ---- v105", start);
  assert.ok(start >= 0 && end > start);
  const route = worker.slice(start, end);
  assert.match(route, /ownerGuard/);
  assert.match(route, /index\.owner_user !== String\(user\)/);
  assert.match(route, /index\.target_workflow !== "test-project\.yml"/);
  assert.match(route, /runner\.task_id !== taskId/);
  assert.match(route, /runner\.target_run_id/);
  assert.match(route, /codeGhApi/);
  assert.match(route, /status: "cancelling"/);
});

test("test-project status monitoring always reaches a terminal conclusion", () => {
  const start = worker.indexOf("export class CodeRunnerDO");
  const end = worker.indexOf("export default WORKER_DEFAULT", start);
  assert.ok(start >= 0 && end > start, "Runner Durable Object must exist");
  const runner = worker.slice(start, end);
  assert.match(runner, /async failTestProjectMonitor\(record, reason\)/);
  assert.match(runner, /record\.watch_attempts < 120/);
  assert.match(runner, /record\.conclusion = "target_run_monitor_timeout"/);
  assert.match(runner, /record\.evidence_error = "target_run_not_terminal_after_120_polls"/);
  assert.match(runner, /record\.watch_attempts >= 40/);
});


test("DISPATCH-CLOSURE-10: receipt state normalization recognizes success and all terminal variants", () => {
  assert.match(chat, /function normalizeDispatchReceiptStatus\(status, conclusion\)/);
  assert.match(chat, /\["success", "completed", "failure", "failed", "cancelled", "canceled", "timed_out", "action_required"\]/);
  assert.match(chat, /normalizeDispatchReceiptStatus\("completed", conclusion\)/);
});

test("DISPATCH-CLOSURE-11: server target_status is considered and stale status cannot move terminal state backwards", () => {
  const start = chat.indexOf("const applyServerState = data =>");
  const end = chat.indexOf("const appendCompletionReceipt", start);
  const block = chat.slice(start, end);
  assert.match(block, /\[data\.status, data\.target_status\]/);
  assert.match(block, /terminal\.has\(currentStatus\) && !terminal\.has\(nextStatus\)/);
  assert.match(block, /incomingVersion/);
  assert.match(block, /incomingAt/);
});

test("DISPATCH-CLOSURE-12: server state is persisted into chat history after a real state change", () => {
  assert.match(chat, /const persist = \(\) => \{[\s\S]*?chat\.updated = Date\.now\(\)[\s\S]*?save\(false\)/);
  assert.match(chat, /receipt\.serverStatusConfirmed = true/);
});

test("DISPATCH-CLOSURE-13: refresh does not render a stale local queued snapshot as authoritative", () => {
  const start = chat.indexOf("const refresh = () =>", chat.indexOf("function createDispatchReceiptUI(m)"));
  const end = chat.indexOf("const poll = async", start);
  const block = chat.slice(start, end);
  assert.match(block, /正在从服务端恢复任务状态/);
  assert.match(block, /receipt\.serverStatusConfirmed/);
});

test("DISPATCH-CLOSURE-14: terminal completion receipt is appended once per task_id and survives re-render", () => {
  const start = chat.indexOf("const appendCompletionReceipt =");
  const end = chat.indexOf("const refresh =", start);
  const block = chat.slice(start, end);
  assert.match(block, /dispatchCompletionForTaskId === taskId/);
  assert.match(block, /chat\.msgs\.push/);
  assert.match(block, /receipt\.completionReceiptAppended = true/);
});

test("DISPATCH-CLOSURE-15: completion receipt and card expose overall, test, delivery, Target Run and SHA separately", () => {
  const start = chat.indexOf("const appendCompletionReceipt =");
  const end = chat.indexOf("const refresh =", start);
  const block = chat.slice(start, end);
  for (const field of ["整体结论:", "测试结论:", "投递结论:", "Target Run:", "HEAD SHA:"]) assert.ok(block.includes(field));
  assert.match(chat, /testValue = row\("测试结论"/);
  assert.match(chat, /deliveryValue = row\("投递结论"/);
});

test("DISPATCH-CLOSURE-16: terminal receipt stops polling immediately and refresh remains terminal", () => {
  const start = chat.indexOf("const poll = async", chat.indexOf("function createDispatchReceiptUI(m)"));
  const end = chat.indexOf("function createTaskStatusUI(m)", start);
  const block = chat.slice(start, end);
  assert.match(block, /terminal\.has\(String\(receipt\.status \|\| ""\)\.toLowerCase\(\)\)/);
  assert.match(block, /stopped = true; clearTimeout\(timer\); return/);
  assert.match(chat, /appendCompletionReceipt\(\); stopped = true/);
});
