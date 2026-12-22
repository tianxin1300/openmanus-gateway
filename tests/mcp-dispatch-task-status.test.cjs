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

test("DISPATCH-CLOSURE-01: test-project dispatch allows ci/fix-p0 and task-bound code refs with explicit L4=no", () => {
  const start = worker.indexOf('if (name === "dispatch_workflow" && args.target_workflow === "test-project.yml")');
  const end = worker.indexOf("\n  let expectedHeadSha", start);
  assert.ok(start >= 0 && end > start, "test-project dispatch policy guard exists");
  const guard = worker.slice(start, end);
  assert.match(guard, /targetRef/);
  assert.match(guard, /ci\\\//);
  assert.match(guard, /fix\\\/p0-/);
  assert.match(guard, /taskBoundWorkbenchRef/);
  assert.match(guard, /inputs\.task_id/);
  assert.match(guard, /inputs\.ref\s*\|\|?\s*""/);
  assert.match(guard, /inputs\.authorize_l4\s*\|\|?\s*""/);
  assert.match(guard, /!== "no"/);
  assert.match(guard, /task_id: taskId/);
  assert.doesNotMatch(guard, /main.*allow|allow.*main/i);
});

test("DISPATCH-CLOSURE-02: each tracked dispatch writes one owner/task/request/workflow/ref correlation record", () => {
  const start = worker.indexOf('const runnerWorkflow = name === "dispatch_workflow"');
  const trackedStart = worker.indexOf("if (runnerTracked)", start);
  const end = worker.indexOf("\n  if (name !== " + '"get_file"' + ")", trackedStart);
  assert.ok(start >= 0 && trackedStart > start && end > trackedStart, "runner task correlation block exists");
  const setup = worker.slice(start, trackedStart);
  const block = worker.slice(trackedStart, end);
  assert.match(setup, /const runnerTracked = runnerWorkflow === "test-project\.yml"/);
  assert.doesNotMatch(block, /workbench-github-write\.yml/);
  assert.match(worker, /saved\.tool === "update_file"/);
  assert.match(worker, /saved\.target_workflow === "workbench-github-write\.yml"/);
  assert.match(worker, /const targetRequestId = runnerTracked\s*\?\s*String\(runInfo\.target_request_id \|\| runInfo\.request_id \|\| requestId \|\| ""\)\s*:\s*workbenchLogTracked \? requestId : ""/);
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
  assert.ok(runnerStatus.includes('target_status: runner.github_status || ""'));
  assert.ok(runnerStatus.includes("target_conclusion: runner.github_conclusion || null"));
  assert.ok(!runnerStatus.includes("target_status: runner.github_status || runner.status"));
  assert.ok(!runnerStatus.includes("saved.target_workflow"));
  assert.ok(!runnerStatus.includes("saved.target_ref"));
  assert.ok(!runnerStatus.includes("mcp_request: {"), "terminal status persistence must not overwrite the latest task operation pointer");
});

test("DISPATCH-CLOSURE-04: inline chat task status replaces cards and polls the same task", () => {
  assert.ok(chat.includes("function createDispatchReceiptUI(m)"));
  assert.ok(chat.includes("dispatchIntent = commandMode"));
  assert.ok(chat.includes("createTaskStatusUI(am)"));
  assert.ok(chat.includes('GATEWAY + "/api/code/mcp/status" + query'));
  const start = chat.indexOf("function createDispatchReceiptUI(m)");
  const end = chat.indexOf("\nfunction ", start);
  const card = chat.slice(start, end);
  for (const token of ["isLiveSessionTaskMessage(m)", "dispatch-receipt-status", "dispatch-receipt-id", "dispatch-receipt-branch", "dispatch-receipt-pr", "openTerminal(taskId, taskRepo())"]) {
    assert.ok(card.includes(token), "chat task line contains " + token);
  }
  assert.ok(card.includes('document.createElement("div")'), "task status is a plain chat-flow element, not a card section");
  assert.ok(card.includes('root.setAttribute("role", "group")'));
  assert.ok(card.includes('root.setAttribute("tabindex", "0")'));
  assert.ok(card.includes('root.addEventListener("click"'));
  assert.ok(card.includes('root.addEventListener("keydown"'));
  assert.ok(card.includes('openButton.textContent = isTerminal ? "查看详情" : "查看任务"'));
  assert.ok(!card.includes("Agent 任务卡"));
  assert.ok(!card.includes('document.createElement("button")'), "no boxed action button inside the chat status row");
  assert.ok(chat.includes("#msgs .assistant .bub .dispatch-receipt {"), "dispatch status uses the final flat chat style");
  assert.ok(chat.includes("#msgs .assistant .bub .dispatch-receipt-open {"), "terminal affordance remains inline rather than a boxed button");
  assert.ok(!card.includes("dispatch-receipt-conclusion"));
  assert.ok(!card.includes("appendDispatchCompletionReceipt"));
});
test("CHAT-FLAT-01: chat messages and task events render as unboxed native conversation content with collapsible grouped details", () => {
  const start = chat.indexOf("function createTaskStatusUI(m) {");
  const end = chat.indexOf("\nfunction bubble(m) {", start);
  assert.ok(start >= 0 && end > start, "task status renderer exists");
  const renderer = chat.slice(start, end);
  assert.ok(renderer.includes("isLiveSessionTaskMessage(m)"), "historical messages hide task status cards");
  assert.ok(renderer.includes('document.createElement("div")'));
  assert.ok(renderer.includes('className = "task-live-evidence"'));
  assert.ok(renderer.includes('className = "task-live-milestones"'));
  assert.ok(renderer.includes('className = "task-live-events"'));
  assert.ok(renderer.includes("groups.forEach"));
  assert.ok(renderer.includes("eventsHost.appendChild(row)"));
  assert.ok(renderer.includes("eventsHost.hidden = !state.expanded || eventsHost.childElementCount === 0;"));
  assert.ok(renderer.includes("milestonesHost.hidden = !state.expanded || milestonesHost.childElementCount === 0;"), "milestones collapse by default with events");
  assert.ok(renderer.includes("root.hidden = summary.hidden && evidenceHost.hidden && toggleBtn.hidden && milestonesHost.hidden && eventsHost.hidden"), "empty task activity does not occupy chat space");
  assert.ok(!renderer.includes("任务已提交，等待服务器状态"));
  assert.ok(!renderer.includes("task-live-panel"));
  assert.ok(renderer.includes('state.expanded = false'), "details default to collapsed");
  assert.ok(renderer.includes('aria-expanded'));
  assert.ok(!renderer.includes('"未获取"'), "minimal chat task line does not dump 未获取 evidence fields");
  assert.ok(renderer.includes('eventsHost.setAttribute("aria-live", "polite")'));
  const flat = chat.indexOf('<style id="om-flat-chat-no-boxes">');
  assert.ok(flat > chat.indexOf('href="/studio-components.css'), "flat overrides load after shared stylesheets");
  const css = chat.slice(flat, chat.indexOf("</style>", flat));
  for (const token of ["#msgs .row .bub", "border:0!important", "padding:0!important", "background:transparent!important", "#runner-terminal-inspector", ".task-live-event", ".task-live-toggle", ".task-live-evidence"]) {
    assert.ok(css.includes(token), "final flat style enforces " + token);
  }
  assert.ok(!css.includes("border-bottom:1px solid"), "no event timeline separators");
  assert.ok(!css.includes("task-live-panel") && !css.includes("task-live-trigger"), "no boxed task panel styles");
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
  assert.match(route, /codeRunnerExpectedRef\(workflow, index\.target_ref, index\.l4_validation === true\)/);
  const policyStart = worker.indexOf("function codeRunnerExpectedRef(");
  const policyEnd = worker.indexOf("\nfunction codeRunnerIdentityMismatches(", policyStart);
  assert.ok(policyStart >= 0 && policyEnd > policyStart, "OIDC workflow/ref policy helper must exist");
  const policy = worker.slice(policyStart, policyEnd);
  assert.match(policy, /name === "workbench-github-write\.yml" && ref === "main"/);
  assert.match(policy, /name === "test-project\.yml" && ref === "main" && l4Validation === true/);
  assert.match(worker, /l4_validation: options\.internalL4Validation === true/);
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
test("DISPATCH-CLOSURE-10: service-authenticated task status is read-only and does not require a browser session", () => {
  const start = worker.indexOf('if (path === "/api/internal/mcp/task-status" && request.method === "POST")');
  const end = worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', start);
  assert.ok(start >= 0 && end > start, "service-only task status route exists before the session route");
  const route = worker.slice(start, end);
  for (const token of [
    "codeMcpVerifyTaskStatusContext(request, env)",
    "code:mcp-task-repo:",
    "code:mcp-task:",
    "code:mcp-runner:",
    'codeRunnerCall(env, user, requestId, "state"',
    'codeRunnerCall(env, user, requestId, "events"',
    "gateway_received_count",
    "uploader_confirmed_count",
    "last_success_sequence",
    "stream_complete_received"
  ]) assert.ok(route.includes(token), "service status route must verify " + token);
  assert.doesNotMatch(route, /userFromReq|session|cookie/i, "service status must not depend on browser authentication");
  assert.ok(route.includes('const canonicalOwner = String(env.CODE_OWNER || "").trim()'), "owner prefers canonical server-side CODE_OWNER");
  assert.ok(route.includes('const legacyAgentUser = String(env.AGENT_USER || "").trim()'), "read-only historical AGENT_USER compatibility preserved");
  assert.ok(route.includes('code: "TASK_IDENTITY_MISMATCH"'), "identity mismatch returns structured error instead of silent found:false");
  assert.ok(route.includes('code: "TASK_STATUS_OWNER_UNCONFIGURED"'), "missing service owner fails closed");
  assert.ok(route.includes("task_status_route_entered"), "route emits safe structured diagnostic log");
  assert.ok(route.includes("task_status_identity_mismatch"), "mismatch emits safe structured diagnostic log");
  assert.ok(route.includes("last_received_record: lastReceivedRecord"));
  const authStart = worker.indexOf("async function codeMcpVerifyTaskStatusContext");
  const authEnd = worker.indexOf("\nasync function codeRunnerUpdate", authStart);
  assert.ok(authStart >= 0 && authEnd > authStart, "service authentication verifier exists");
  const auth = worker.slice(authStart, authEnd);
  for (const token of ['context.iss !== "my-github-mcp"', 'context.aud !== "openmanus-gateway-task-status"',
    'context.scope !== "task.status.read"', 'context.method !== "POST"', 'context.path !== "/api/internal/mcp/task-status"',
    "context.exp < now", "context.iat > now + 10", "context.repo !=="]) {
    assert.ok(auth.includes(token), "service auth must enforce " + token);
  }
});

test("DISPATCH-CLOSURE-12: AI Workbench edit and target dispatch preserve one server task_id", () => {
  assert.match(worker, /codeCreateTempBranch\(env, proj\.repo,[\s\S]{0,180}\{\s*user,\s*taskId,/);
  assert.match(worker, /codeMcpCall\(env, user, proj\.repo, taskId, "dispatch_workflow"/);
  assert.match(worker, /target_inputs: \{ \.\.\.inputs, task_id: taskId \}/);
  assert.match(worker, /runner\.task_id !== taskId/);
});

test("DISPATCH-CLOSURE-11: task evidence is compact and restored into the terminal inspector", () => {
  assert.ok(worker.includes('path === "/api/code/tasks" && request.method === "GET"'));
  assert.ok(worker.includes("codeTaskLoad(env, user, repo, taskId, { strictRead: true })"));
  assert.ok(studio.includes("function refreshPersistedTaskDetail(taskId, repo)"));
  assert.ok(studio.includes('api("/api/code/tasks" + query'));
  assert.ok(studio.includes('add("Diff SHA", task.diff_head_sha)'));
  assert.ok(studio.includes('add("执行 SHA", task.execution_sha)'));
  assert.ok(studio.includes('add("PR HEAD", task.pr_head_sha)'));
  assert.ok(studio.includes("openTaskApproval"));
  assert.ok(chat.includes('id="runner-terminal-inspector"'));
  assert.ok(chat.includes('id="runner-terminal-approval"'));
  assert.ok(!chat.includes('id="runner-terminal-task-details"'));
});
test("DISPATCH-CLOSURE-13: repeated MCP reconciliation does not append duplicate events and exposes Runner execution stage", () => {
  const routeStart = worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")') + 1);
  const routeEnd = worker.indexOf("// ---- v105", routeStart);
  const route = worker.slice(routeStart, routeEnd);
  assert.match(route, /const reconciliationChanged =/);
  assert.match(route, /if \(reconciliationChanged\)\s*\{[\s\S]*?mcp_request_reconciled/);
  assert.match(route, /nextTargetRunId \? "runner_executing" : nextRelayRunId \? "relay_running" : "mcp_request_pending"/);
  assert.match(route, /String\(saved\.target_run_id \|\| ""\) !== nextTargetRunId/);
});


test("CHAT-STATUS-COLORS-01: chat and Runner status colors use the shared semantic tokens without adding surfaces", () => {
  const visual = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
  for (const token of ["--om-ok-ink:", "--om-warn-ink:", "--om-err-ink:", "--om-info-ink:"]) {
    assert.ok(visual.includes(token), "shared visual system defines " + token);
  }
  for (const [selector, token] of [
    [".task-live-check{", "var(--om-ok-ink)"],
    [".task-live-check.pending{", "var(--om-info-ink)"],
    [".task-live-check.error{", "var(--om-err-ink)"],
    [".task-live-warning{", "var(--om-warn-ink)"],
    ['.runner-terminal-dot[data-state="queued"]', "var(--om-warn-ink)"],
    ['.runner-terminal-dot[data-state="running"]', "var(--om-info-ink)"],
    ['.runner-terminal-dot[data-state="completed"]', "var(--om-ok-ink)"],
    ['.runner-terminal-dot[data-state="failed"]', "var(--om-err-ink)"]
  ]) {
    const start = chat.indexOf(selector);
    assert.ok(start >= 0, "status selector exists: " + selector);
    const rule = chat.slice(start, chat.indexOf("}", start) + 1);
    assert.ok(rule.includes(token), selector + " uses " + token);
  }
  const warningRule = chat.slice(chat.indexOf(".task-live-warning{"), chat.indexOf("}", chat.indexOf(".task-live-warning{")) + 1);
  assert.match(warningRule, /background:transparent/);
  assert.match(warningRule, /border:0/);
  const runnerRule = chat.slice(chat.indexOf('.runner-terminal-dot[data-state="running"]'), chat.indexOf("}", chat.indexOf('.runner-terminal-dot[data-state="running"]')) + 1);
  assert.match(runnerRule, /box-shadow:none/);
});

test("CHAT-STATUS-COLORS-02: shared chat and Workbench status accents use semantic tokens", () => {
  const visual = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
  const components = fs.readFileSync(path.join(root, "frontend/studio-components.css"), "utf8");
  for (const [source, selector, token] of [
    [visual, ".composer-mic.rec", "var(--om-err-bg)"],
    [visual, "#send.is-stop", "var(--om-err-bg)"],
    [visual, ".om-chip.om-on i", "var(--om-ok-ink)"],
    [visual, ".loc-t.ping i", "var(--om-warn-ink)"],
    [visual, ".loc-t.err i", "var(--om-err-ink)"],
    [components, ".om-chip.om-on i", "var(--om-ok-ink"]
  ]) {
    const start = source.indexOf(selector);
    assert.ok(start >= 0, "shared status selector exists: " + selector);
    const rule = source.slice(start, source.indexOf("}", start) + 1);
    assert.ok(rule.includes(token), selector + " uses " + token);
  }
  for (const stale of ["#e5604f", "#dc2626", "#f59e0b", "#ef4444"]) {
    assert.ok(!chat.includes(stale), "chat status styles do not hardcode " + stale);
  }
});

test("CHAT-STATUS-COLORS-03: location and GitHub connection indicators share status tokens", () => {
  const visual = fs.readFileSync(path.join(root, "frontend/visual-system.css"), "utf8");
  for (const [source, selector, token] of [
    [chat, ".composer-mic.rec", "var(--om-err-ink)"],
    [chat, ".loc-t.ping i", "var(--om-warn-ink)"],
    [chat, ".loc-t.err i", "var(--om-err-ink)"],
    [visual, '.composer-github-status[data-state="connected"]', "var(--om-ok-ink)"],
    [visual, '.composer-github-status[data-state="error"]', "var(--om-err-ink)"]
  ]) {
    const start = source.indexOf(selector);
    assert.ok(start >= 0, "indicator selector exists: " + selector);
    const rule = source.slice(start, source.indexOf("}", start) + 1);
    assert.ok(rule.includes(token), selector + " uses " + token);
  }
});

test("CHAT-STATUS-COLORS-04: Control Tower and developer panel use the shared semantic status palette", () => {
  const controlTower = fs.readFileSync(path.join(root, "frontend/control-tower/styles.css"), "utf8");
  const devrun = fs.readFileSync(path.join(root, "frontend/devrun.js"), "utf8");
  for (const token of ["--ct-ok-ink: var(--om-ok-ink)", "--ct-warn-ink: var(--om-warn-ink)", "--ct-err-ink: var(--om-err-ink)", "--ct-info-ink: var(--om-info-ink)"]) {
    assert.ok(controlTower.includes(token), "Control Tower aliases " + token);
  }
  for (const token of ["var(--om-ok-ink", "var(--om-info-ink", "var(--om-err-ink"]) {
    assert.ok(devrun.includes(token), "developer panel uses shared token " + token);
  }
  for (const stale of ["background:#22c55e", "background:#2563eb", "background:#dc2626"]) {
    assert.ok(!devrun.includes(stale), "developer panel does not hardcode " + stale);
  }
});

test("DISPATCH-CLOSURE-14: authenticated get_task_status reconciles terminal Runner and log evidence server-side", () => {
  const start = worker.indexOf('if (path === "/api/internal/mcp/task-status" && request.method === "POST")');
  const end = worker.indexOf('if (path === "/api/code/mcp/status" && request.method === "GET")', start);
  assert.ok(start >= 0 && end > start);
  const route = worker.slice(start, end);
  assert.match(route, /"reconcile-mcp"/);
  assert.match(route, /task\.stage\s*\|\|\s*""\) === "verify_pending"/);
  assert.match(route, /codeTaskLoad\(env, user, repo, taskId/);
  assert.match(route, /repoIndex\.target_workflow === "test-project\.yml"/);
  const runnerAction = worker.indexOf('if (action === "reconcile-mcp")');
  assert.ok(runnerAction > 0);
  assert.match(worker.slice(runnerAction, runnerAction + 3500), /last_received_record/);
  assert.match(worker.slice(runnerAction, runnerAction + 3500), /last_pushed_sequence/);
  assert.match(worker.slice(runnerAction, runnerAction + 3500), /codeTaskAutoResumeFromRunner/);
});
