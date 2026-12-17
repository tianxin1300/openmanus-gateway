'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const workerPromise = import('../integrations/my-github-mcp/worker.js').then(m => m.default);
const secret = 'mcp-dispatch-test-secret';
const requestId = 'mcp-test-req-0001';
const context = {
  aud: 'my-github-mcp',
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 60,
  user: 'user-a',
  installation_id: '9001',
  installation_token: 'installation-token-a',
  repo: 'tianxin1300/openmanus-gateway',
  task_id: 'task-mcp-test-0001',
  request_id: requestId,
  operation: 'update_file',
  branch: 'code/mcp-test',
  base_ref: 'main',
  expected_head_sha: 'a'.repeat(40),
  expected_blob_sha: 'b'.repeat(40),
  allowed_paths: ['README.md'],
  confirmed: false
};
function signedHeaders(value = context) {
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return {
    Authorization: 'Bearer ' + secret,
    'X-Openmanus-Context': payload,
    'X-Openmanus-Signature': signature,
    'Content-Type': 'application/json'
  };
}
function rpc(method, params, headers = signedHeaders()) {
  return new Request('https://mcp.test/mcp?access_token=' + encodeURIComponent(secret), {
    method: 'POST', headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
}
test('my-github-mcp preserves original tool names and parameter schemas', async () => {
  const worker = await workerPromise;
  const response = await worker.fetch(rpc('tools/list', {}), { MCP_DISPATCH_TOKEN: secret }, {});
  const payload = await response.json();
  assert.deepEqual(payload.result.tools.map(tool => tool.name), ['dispatch_workflow', 'get_file', 'update_file']);
  const [dispatch, getFile, updateFile] = payload.result.tools;
  assert.deepEqual(dispatch.inputSchema.required, ['target_workflow', 'target_ref', 'target_inputs']);
  assert.deepEqual(Object.keys(dispatch.inputSchema.properties), ['target_workflow', 'target_ref', 'target_inputs']);
  assert.deepEqual(getFile.inputSchema.required, ['repo', 'path']);
  assert.deepEqual(Object.keys(getFile.inputSchema.properties), ['repo', 'path', 'branch']);
  assert.deepEqual(updateFile.inputSchema.required, ['repo', 'path', 'content']);
  assert.deepEqual(Object.keys(updateFile.inputSchema.properties), ['repo', 'path', 'branch', 'content', 'message']);
});
test('my-github-mcp rejects tool calls without a signed Gateway identity context', async () => {
  const worker = await workerPromise;
  const response = await worker.fetch(rpc('tools/call', { name: 'get_file', arguments: { repo: context.repo, path: 'README.md' } }, {
    Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret }, {});
  const payload = await response.json();
  assert.equal(payload.error.code, -32001);
  assert.match(payload.error.message, /Gateway authorization context required/);
});
test('my-github-mcp update_file uses Installation Token and the original Relay, never Contents PUT', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 10, display_title: 'Dispatch relay · ' + requestId, html_url: 'https://github.com/actions/runs/10', status: 'completed', conclusion: 'success' }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/workbench-github-write.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 11, display_title: 'Workbench Git write · ' + requestId, html_url: 'https://github.com/actions/runs/11', status: 'completed', conclusion: 'success', head_sha: 'c'.repeat(40) }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch, content: 'new content', message: 'test update' }
    }), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.result.content[0].text.startsWith('Update pending:'), true);
    assert.ok(calls.some(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST'));
    assert.ok(calls.every(call => call.authorization === 'Bearer installation-token-a'));
    assert.equal(calls.some(call => call.path.includes('/contents/') && call.method === 'PUT'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('my-github-mcp source has no PAT binding dependency or direct Contents PUT path', () => {
  const source = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  assert.doesNotMatch(source, /env\.GITHUB_TOKEN/);
  assert.match(source, /context\.installation_token/);
  assert.match(source, /workbench-github-write\.yml/);
  assert.match(source, /X-Openmanus-Signature/);
  assert.match(source, /access_token/);
});
