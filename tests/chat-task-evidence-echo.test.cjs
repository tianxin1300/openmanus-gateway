const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const renderer = fs.readFileSync(path.join(root, "frontend/task-evidence.js"), "utf8");
const worker = fs.readFileSync(path.join(root, "worker.js"), "utf8");
const home = fs.readFileSync(path.join(root, "frontend/workspace-home.js"), "utf8");

function loadBuilder() {
  const window = { location: { href: "https://zhineng-et5.pages.dev/" } };
  const document = { readyState: "loading", addEventListener() {} };
  vm.runInNewContext(renderer, { window, document, URL, Map, Set, String, Array, Object, RegExp });
  return window.__omTaskEvidenceBuild;
}

const sampleTask = {
  task_id: "task-ab65bf43-7aeb-401e-aab7-5423164356f5",
  repo: "tianxin1300/openmanus-gateway",
  branch: "code/openmanus-gateway-1797931244157-1d1c32f14ed59586",
  status: "failed",
  stage: "mcp_request_reconcile_error",
  error: "runner_request_not_found",
  mcp_requests: [
    { operation: "create_branch", attempt: 1, relay_run_id: "51020868434", target_run_id: "51020898256" },
    { operation: "update_file", attempt: 1, relay_run_id: "51021063964", target_run_id: "51021098893", error: "runner_request_not_found" }
  ],
  mcp_request: {
    operation: "update_file", attempt: 1,
    relay_run_id: "51021063964", target_run_id: "51021098893",
    error: "runner_request_not_found"
  }
};

test("task-ab65bf43 recovers task, branch, all Relay/Write Run links and terminal breakpoint", () => {
  const model = loadBuilder()(sampleTask, {}, "https://zhineng-et5.pages.dev/");
  assert.equal(model.taskId, sampleTask.task_id);
  assert.match(model.taskUrl, /task_id=task-ab65bf43/);
  assert.match(model.taskUrl, /repo=tianxin1300%2Fopenmanus-gateway/);
  assert.equal(model.branch, sampleTask.branch);
  assert.match(model.branchUrl, /github\.com\/tianxin1300\/openmanus-gateway\/tree\//);
  for (const id of ["51020868434", "51020898256", "51021063964", "51021098893"]) {
    assert.ok(model.requests.some(item => item.url.endsWith("/" + id)), "missing run " + id);
  }
  assert.equal(model.requests.length, 4, "duplicate current status must not duplicate stage links");
  assert.equal(model.terminal, true);
  assert.match(model.failure, /runner_request_not_found/);
});

test("chat renderer keeps task id and branch visible in terminal states and exposes PR/failure", () => {
  assert.match(renderer, /taskRow\.hidden = false/);
  assert.match(renderer, /branchRow\.hidden = false/);
  assert.match(renderer, /model\.terminal && model\.failure/);
  assert.match(renderer, /model\.prUrl/);
  assert.match(home, /\/task-evidence\.js/);
});

test("update_file initializes Runner identity before MCP dispatch and logs stay a separate outcome", () => {
  const init = worker.indexOf('if (name === "update_file" && workbenchLogTracked && options.reconcile !== true)');
  const dispatch = worker.indexOf('response = await mcpService.fetch', init);
  assert.ok(init >= 0 && dispatch > init, "Runner identity must be initialized before the MCP request");
  const block = worker.slice(init, dispatch);
  assert.match(block, /target_workflow: "workbench-github-write\.yml"/);
  assert.match(block, /target_request_id: requestId/);
  assert.match(block, /operation: "update_file"/);
  assert.match(worker, /log_delivery_state/);
  assert.match(worker, /write_commit_verified/);
  assert.match(worker, /runner_request_not_found/);
  assert.ok(worker.includes('const runnerWorkflow = name === "dispatch_workflow" ? String(args.target_workflow || "") : (name === "update_file" ? "workbench-github-write.yml" : "");'));
  assert.match(worker, /if \(workbenchLogTracked && options\.reconcile !== true\)/);
  assert.ok(worker.includes('const runnerWorkflow = name === "dispatch_workflow" ? String(args.target_workflow || "") : (name === "update_file" ? "workbench-github-write.yml" : "");'));
});
