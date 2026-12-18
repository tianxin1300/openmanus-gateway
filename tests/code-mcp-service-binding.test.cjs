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

test('Cloudflare Git integration owns main-push deployments; Actions production deploys do not auto-run on push', () => {
  for (const file of ['deploy-worker.yml', 'deploy-project.yml']) {
    const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', file), 'utf8');
    assert.match(workflow, /^on:\s*$/m);
    assert.match(workflow, /^  workflow_dispatch:\s*$/m);
    assert.doesNotMatch(workflow, /^  push:\s*$/m);
    assert.doesNotMatch(workflow, /github\.event_name == 'push'/);
  }
});
