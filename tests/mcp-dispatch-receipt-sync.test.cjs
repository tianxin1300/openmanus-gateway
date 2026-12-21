"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const chat = fs.readFileSync(path.join(root, "frontend/index.html"), "utf8");
const worker = fs.readFileSync(path.join(root, "worker.js"), "utf8");

function receiptHelpers(overrides = {}) {
  const start = chat.indexOf("function dispatchReceiptStatusRank(value)");
  const end = chat.indexOf("function createDispatchReceiptUI(m)", start);
  assert.ok(start >= 0 && end > start, "dispatch receipt helpers must be defined before the UI");
  const sandbox = { chats: [], cur: "", busy: false, save() {}, render() {}, Date, ...overrides };
  vm.runInNewContext(chat.slice(start, end) + "\nglobalThis.__helpers = { dispatchReceiptStatusRank, dispatchReceiptIsTerminal, dispatchReceiptOverallStatus, dispatchReceiptAwaitingTerminalConfirmation, dispatchReceiptStatusLabel, mergeDispatchReceiptValues, mergeDispatchReceiptChatSnapshots, appendDispatchCompletionReceipt };", sandbox);
  return sandbox;
}

test("DISPATCH-RECEIPT-01: queued to running to completed-success normalizes and advances monotonically", () => {
  const h = receiptHelpers().__helpers;
  let receipt = { task_id: "task-12345678", status: "queued", updated_at: "2026-12-19T08:00:00.000Z" };
  receipt = h.mergeDispatchReceiptValues(receipt, { status: "running", updated_at: "2026-12-19T08:01:00.000Z" });
  assert.equal(receipt.status, "running");
  const normalized = h.dispatchReceiptOverallStatus({ status: "completed", conclusion: "success" }, "queued");
  assert.equal(normalized, "success");
  receipt = h.mergeDispatchReceiptValues(receipt, { status: normalized, conclusion: "success", updated_at: "2026-12-19T08:02:00.000Z" });
  assert.equal(receipt.status, "success");
  assert.equal(receipt.conclusion, "success");
  assert.equal(h.dispatchReceiptIsTerminal(receipt.status), true);
});

test("DISPATCH-RECEIPT-02: a late queued response cannot regress running", () => {
  const h = receiptHelpers().__helpers;
  const receipt = h.mergeDispatchReceiptValues(
    { status: "running", updated_at: "2026-12-19T08:02:00.000Z" },
    { status: "queued", updated_at: "2026-12-19T08:01:00.000Z" }
  );
  assert.equal(receipt.status, "running");
});

test("DISPATCH-RECEIPT-03: refresh merges a terminal local receipt over an older queued cloud snapshot", () => {
  const h = receiptHelpers().__helpers;
  const preferred = { id: "chat-1", msgs: [{ role: "assistant", dispatchReceipt: { task_id: "task-12345678", status: "success", conclusion: "success", updated_at: "2026-12-19T08:04:00.000Z" } }] };
  const stale = { id: "chat-1", msgs: [{ role: "assistant", dispatchReceipt: { task_id: "task-12345678", status: "queued", updated_at: "2026-12-19T08:01:00.000Z" } }] };
  const merged = h.mergeDispatchReceiptChatSnapshots(preferred, stale);
  assert.equal(merged.msgs[0].dispatchReceipt.status, "success");
});

test("DISPATCH-RECEIPT-04: success is a terminal state and is not polled as running", () => {
  const h = receiptHelpers().__helpers;
  assert.equal(h.dispatchReceiptStatusRank("success"), 3);
  assert.equal(h.dispatchReceiptIsTerminal("success"), true);
  assert.match(chat, /if \(dispatchReceiptIsTerminal\(receipt\.status\)\)/);
});

test("DISPATCH-RECEIPT-05: Target success never overrides a still-running overall task status", () => {
  const h = receiptHelpers().__helpers;
  const stillRunning = h.mergeDispatchReceiptValues(
    { status: "running", target_status: "running", updated_at: "2026-12-19T08:00:00.000Z" },
    { status: "running", target_status: "success", target_conclusion: "success", updated_at: "2026-12-19T08:01:00.000Z" }
  );
  assert.equal(stillRunning.status, "running");
  assert.equal(stillRunning.target_status, "success");
  assert.equal(stillRunning.target_conclusion, "success");
  assert.equal(h.dispatchReceiptOverallStatus({
    status: "running", target_status: "success", target_conclusion: "success", conclusion: null
  }, "queued"), "running");

  const normalizedCompleted = h.dispatchReceiptOverallStatus(
    { status: "completed", conclusion: "success" },
    "running"
  );
  assert.equal(normalizedCompleted, "success");
  const completed = h.mergeDispatchReceiptValues(
    { status: "running" },
    { status: normalizedCompleted, target_status: "success", conclusion: "success" }
  );
  assert.equal(completed.status, "success");
  assert.equal(completed.target_status, "success");
  assert.equal(completed.conclusion, "success");
});

test("DISPATCH-RECEIPT-09: completed without a conclusion stays nonterminal and visibly waits for server confirmation", () => {
  const h = receiptHelpers().__helpers;
  const ambiguous = { status: "completed" };
  assert.equal(h.dispatchReceiptAwaitingTerminalConfirmation(ambiguous), true);
  assert.equal(h.dispatchReceiptAwaitingTerminalConfirmation({ status: "completed", conclusion: "success" }), false);
  assert.equal(h.dispatchReceiptOverallStatus(ambiguous, "running"), "running");
  assert.equal(h.dispatchReceiptStatusLabel("running", true), "等待服务端终态确认");
  assert.equal(h.dispatchReceiptIsTerminal(h.dispatchReceiptOverallStatus(ambiguous, "running")), false);

  const stillRunning = h.mergeDispatchReceiptValues(
    { status: "running", statusLabel: "执行中" },
    { status: "completed", updated_at: "2026-12-21T08:00:00.000Z" }
  );
  assert.equal(stillRunning.status, "running");
  assert.equal(stillRunning.statusLabel, "执行中");
  assert.match(chat, /const awaitingTerminalConfirmation = dispatchReceiptAwaitingTerminalConfirmation\(data\) &&\s*!dispatchReceiptIsTerminal\(currentStatus\)/);
  assert.match(chat, /receipt\.statusLabel = nextStatusLabel/);
});

test("DISPATCH-RECEIPT-06: terminal completion receipt appends once with independent conclusions, Run URL and SHA", () => {
  const messages = [{ role: "assistant", dispatchReceipt: { task_id: "task-12345678", request_id: "mcp-" + "a".repeat(48), status: "success", conclusion: "success", test_conclusion: "success", delivery_conclusion: "success", target_run_url: "https://github.com/tianxin1300/openmanus-gateway/actions/runs/123", head_sha: "b".repeat(40) } }];
  let saves = 0;
  const sandbox = receiptHelpers({ chats: [{ id: "chat-1", msgs: messages }], cur: "other-chat", save: () => { saves++; } });
  const fn = sandbox.__helpers.appendDispatchCompletionReceipt;
  assert.equal(fn(messages[0].dispatchReceipt), true);
  assert.equal(fn(messages[0].dispatchReceipt), false);
  assert.equal(messages.filter(x => x.dispatchCompletionReceiptId).length, 1);
  const text = messages.find(x => x.dispatchCompletionReceiptId).text;
  assert.match(text, /整体结论：success/);
  assert.match(text, /测试结论：success/);
  assert.match(text, /投递结论：success/);
  assert.match(text, /actions\/runs\/123/);
  assert.match(text, /b{40}/);
  assert.equal(saves, 1);
});

test("DISPATCH-RECEIPT-07: Gateway exposes uploader-confirmed source sequence separately from received log sequence", () => {
  const start = worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")');
  const end = worker.indexOf("// ---- v105", start);
  const route = worker.slice(start, end);
  assert.match(route, /log_sequence: Number\(logSnapshot && logSnapshot\.sequence/);
  assert.match(route, /gateway_received_count: Number\(logSnapshot && logSnapshot\.sequence/);
  assert.match(route, /last_success_sequence: Number\(logSnapshot && logSnapshot\.uploader_confirmed_count/);
  assert.match(route, /uploader_confirmed_count: Number\(logSnapshot && logSnapshot\.uploader_confirmed_count/);
  assert.match(route, /stream_complete_received:[\s\S]*?event_type === "stream_complete"/);
});
test("DISPATCH-RECEIPT-08: a cached terminal receipt still performs a server read on mount", () => {
  const mount = chat.indexOf("function createDispatchReceiptUI(m)");
  const poll = chat.indexOf("const poll = async () =>", mount);
  const end = chat.indexOf("\nfunction createTaskStatusUI", poll);
  const source = chat.slice(mount, end);
  assert.match(source, /if \(receipt\.accepted !== false\) timer = setTimeout\(poll, 0\)/);
  assert.doesNotMatch(source, /if \(dispatchReceiptIsTerminal\(receipt\.status\) && \(receipt\.serverStatusConfirmed \|\| receipt\.persistedServerState\)\)\s*\{\s*appendCompletionReceipt\(\); stopped = true;/);
  assert.match(source, /if \(dispatchReceiptAwaitingTerminalConfirmation\(receipt\) && !dispatchReceiptIsTerminal\(receipt\.status\)\)\s*\{\s*receipt\.status = "running";\s*receipt\.statusLabel = dispatchReceiptStatusLabel\("running", true\);\s*\}/);
  assert.match(source, /const awaitingTerminalConfirmation = dispatchReceiptAwaitingTerminalConfirmation\(data\) &&\s*!dispatchReceiptIsTerminal\(currentStatus\)/);
  assert.match(source, /receipt\.statusLabel = nextStatusLabel/);
  assert.match(source, /const response = await authFetch\(GATEWAY \+ "\/api\/code\/mcp\/status"/);
  assert.match(source, /if \(dispatchReceiptIsTerminal\(receipt\.status\)\) \{ stopped = true; clearTimeout\(timer\); return; \}/);
});
