'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const wrangler = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');

test('Gateway binds only the dedicated my-github-mcp Worker service', () => {
  assert.match(wrangler, /^\[\[services\]\]\s*\nbinding = "MY_GITHUB_MCP"\s*\nservice = "my-github-mcp"\s*$/m);
  assert.doesNotMatch(wrangler, /global_fetch_strictly_public/);
});

test('MCP calls use the Service Binding and never fall back to public global fetch', () => {
  const start = worker.indexOf('const mcpService = env.MY_GITHUB_MCP;');
  const end = worker.indexOf('const responseText = await response.text()', start);
  assert.ok(start >= 0, 'MCP Service Binding must be required');
  assert.ok(end > start, 'MCP response handling must follow the bound request');
  const block = worker.slice(start, end);
  const endpointLine = worker.split("\n").find(line => line.includes('const endpoint = "https://my-github-mcp.tianxinyuan881.workers.dev/mcp";'));
  assert.ok(endpointLine, 'MCP endpoint must not contain credentials');
  assert.doesNotMatch(endpointLine, /access_token=/);
  assert.match(worker, /mcp_gateway_request/);
  assert.match(worker, /mcp_installation_token_ready/);
  assert.match(worker, /mcp_tool_call_response/);
  assert.match(worker, /mcp_tool_execution_result/);
  assert.match(block, /MCP_SERVICE_BINDING_MISSING/);

  assert.match(block, /mcpService\.fetch\(new Request\(endpoint/);
  assert.doesNotMatch(block, /\bfetch\(endpoint/);
  assert.match(block, /X-Openmanus-Context/);
  assert.match(block, /X-Openmanus-Signature/);
  assert.match(block, /method: "tools\/list"/);
  assert.match(block, /MCP_TOOL_CONTRACT_MISMATCH/);
  assert.match(block, /listedTools\.length >= Object\.keys\(expectedSchemas\)\.length/);
  assert.match(block, /method: "tools\/call"/);
  assert.match(block, /mcp_tools_list_preflight/);
});

test('Cloudflare Git integration owns Worker main-push deployments; Pages keeps its separate authorized path', () => {
  const workerWorkflow = path.join(root, '.github', 'workflows', 'deploy-worker.yml');
  assert.equal(fs.existsSync(workerWorkflow), false, 'retired Worker Actions deployment workflow must stay absent');
  const pages = fs.readFileSync(path.join(root, '.github', 'workflows', 'deploy-project.yml'), 'utf8');
  assert.match(pages, /^on:\s*$/m);
  assert.match(pages, /^  workflow_dispatch:\s*$/m);
  assert.doesNotMatch(pages, /^  push:\s*$/m);
  assert.doesNotMatch(pages, /github\.event_name == 'push'/);
});


test('Gateway L4 adapter requires signed MCP service context and constructs only the fixed main test request', () => {
  const verifierStart = worker.indexOf('async function codeMcpVerifyL4DispatchContext(');
  const verifierEnd = worker.indexOf('async function codeRunnerUpdate(', verifierStart);
  assert.ok(verifierStart >= 0 && verifierEnd > verifierStart);
  const verifier = worker.slice(verifierStart, verifierEnd);
  assert.match(verifier, /env && env\.MCP_DISPATCH_TOKEN/);
  assert.match(verifier, /request\.headers\.get\("Authorization"\) !== "Bearer " \+ secret/);
  assert.match(verifier, /crypto\.subtle\.verify\("HMAC"/);
  assert.match(verifier, /aud !== "openmanus-gateway-l4-dispatch"/);
  assert.match(verifier, /scope !== "workflow\.dispatch\.l4"/);
  assert.match(verifier, /path !== "\/api\/internal\/mcp\/l4-dispatch"/);
  assert.match(verifier, /mcp-\[0-9a-f\]\{48\}/);
  assert.match(verifier, /codeTaskId\(context\.task_id\)/);

  const routeStart = worker.indexOf('if (path === "/api/internal/mcp/l4-dispatch"');
  const routeEnd = worker.indexOf('if (path === "/api/internal/mcp/task-status"', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = worker.slice(routeStart, routeEnd);
  assert.match(route, /codeMcpVerifyL4DispatchContext\(request, env\)/);
  assert.match(route, /Object\.keys\(body\)\.sort\(\)\.join\(", "\)/);
  assert.match(route, /target_workflow: "test-project\.yml"/);
  assert.match(route, /target_ref: "main"/);
  assert.match(route, /ref: "main", authorize_l4: "yes", task_id: service\.task_id/);
  assert.match(route, /internalL4Validation: true/);
  assert.match(route, /requestId: service\.request_id/);
  assert.match(route, /env\.AGENT_USER/);
});

test('Gateway ordinary MCP dispatch cannot use main L4; only the internal L4 flag can satisfy the exact input contract', () => {
  const start = worker.indexOf('async function codeMcpCall(env, user, repo, taskIdValue, name, args, options = {})');
  const end = worker.indexOf('\nasync function ', start + 30);
  assert.ok(start >= 0 && end > start);
  const codeMcpCall = worker.slice(start, end);
  assert.match(codeMcpCall, /options\.internalL4Validation === true/);
  assert.match(codeMcpCall, /options\.entrypoint !== "gateway_internal"/);
  assert.match(codeMcpCall, /targetRef !== "main"/);
  assert.match(codeMcpCall, /inputs\.authorize_l4 !== "yes"/);
  assert.match(codeMcpCall, /Object\.keys\(inputs\)\.sort\(\)\.join\(", "\) !== "authorize_l4,ref,task_id"/);
  assert.match(codeMcpCall, /targetRef === "main"/);
  assert.match(codeMcpCall, /dispatch_scope: options\.internalL4Validation === true \? "l4_main_only"/);
});

test('test-project manual authorize_l4=yes forces the L4 matrix even when impact analysis reports no frontend changes', () => {
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'test-project.yml'), 'utf8');
  assert.match(workflow, /l4_required: \$\{\{ steps\.plan\.outputs\.l4_required == 'true' \|\| \(github\.event_name == 'workflow_dispatch' && inputs\.authorize_l4 == 'yes'\) \}\}/);
  assert.match(workflow, /Chromium · iPhone 14|Chromium · iPhone 14/);
  assert.match(workflow, /WebKit · iPhone 14/);
  assert.match(workflow, /WebKit · iPhone 13 Pro/);
  assert.match(workflow, /WebKit · iPad 9th generation/);
});
