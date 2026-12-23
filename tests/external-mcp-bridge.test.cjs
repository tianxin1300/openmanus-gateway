'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const gateway = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const mcpWorker = fs.readFileSync(path.join(root, 'integrations', 'my-github-mcp', 'worker.js'), 'utf8');

function loadBridge(stubs = {}) {
  const start = gateway.indexOf('function codeExternalMcpTokenMatches(');
  const end = gateway.indexOf('\nasync function handle(request, env, ctx)', start);
  assert.ok(start >= 0 && end > start, 'external MCP bridge implementation must exist');
  const source = gateway.slice(start, end) + '\nglobalThis.externalMcpHandle = codeExternalMcpHandle;';
  const sandbox = {
    TextEncoder, TextDecoder, Request, Response, URL, JSON, String, Number, Math, Array, Object, Set,
    JH: { 'Content-Type': 'application/json; charset=utf-8' },
    console: { info() {}, warn() {}, error() {} },
    codePathOk: p => /^[A-Za-z0-9._\-\/]{1,200}$/.test(String(p)) && !String(p).split('/').some(x => !x || x === '.' || x === '..'),
    codePathProtected: p => /(^|\/)\.git(?:\/|$)|(^|\/)\.env(?:$|[.\/])|(^|\/)(?:secrets?|credentials?|private|certs?|keys?|tokens?)(?:\/|$)/i.test(String(p)),
    codeVerifyRef: ref => typeof ref === 'string' && /^[A-Za-z0-9._/-]{1,120}$/.test(ref) && !ref.split('/').some(x => !x || x === '.' || x === '..') ? ref : null,
    codeNewTaskId: () => 'task-bridge-12345678',
    codeTaskManifestBuild: (_objective, base, paths) => ({ version: 1, objective: 'external MCP', base_ref: base, allowed_paths: paths, expected_outputs: ['test'], exit_checks: ['test'] }),
    codeTaskRecord: stubs.codeTaskRecord || (async (_env, user, repo, taskId, patch) => ({ owner_user: user, repo, task_id: taskId, ...patch })),
    githubAppAccess: async () => ({ ok: true, token: 'installation-token', installation_id: '42', repositories: [{ full_name: 'tianxin1300/openmanus-gateway' }] }),
    codeGhApi: async (_env, url) => url.includes('/git/ref/heads/')
      ? { ok: true, data: { object: { sha: 'a'.repeat(40) } } }
      : { ok: true, data: { sha: 'b'.repeat(40) } },
    codeMcpCall: stubs.codeMcpCall || (async () => ({
      ok: true, request_id: 'mcp-' + 'c'.repeat(48),
      result: { content: [{ type: 'text', text: 'accepted' }] }
    }))
  };
  vm.runInNewContext(source, sandbox);
  return sandbox.externalMcpHandle;
}
function request(body, token = 'bridge-secret') {
  return new Request('https://gateway.test/api/external/mcp', {
    method: 'POST',
    headers: token ? { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('external MCP bridge accepts a valid token, creates a server task and preserves the legacy tool call', async () => {
  let observed;
  const handle = loadBridge({
    codeMcpCall: async (...args) => {
      observed = args;
      return { ok: true, request_id: 'mcp-' + 'c'.repeat(48), result: { content: [{ type: 'text', text: 'file contents' }] } };
    }
  });
  const response = await handle(request({
    jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'worker.js', branch: 'main' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', CODE_OWNER: 'canonical-owner', AGENT_USER: 'legacy-agent', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
  assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'c'.repeat(48));
  assert.equal(observed[1], 'canonical-owner', 'canonical CODE_OWNER takes precedence over historical AGENT_USER');
  assert.equal(observed[3], 'task-bridge-12345678');
  assert.equal(observed[4], 'get_file');
  assert.deepEqual(JSON.parse(JSON.stringify(observed[6])), { entrypoint: 'mcp_proxy' });
});

test('external MCP bridge rejects a missing service token before creating a task', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'worker.js' } }
  }, ''), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test('external MCP bridge rejects a path outside the server-side allowlist', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'secrets/prod.env', branch: 'main' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 403);
  assert.match(payload.error.message, /allowlist/);
  assert.equal(called, false);
});

test('external MCP bridge builds an optimistic checkpoint for a scoped code/* update_file call', async () => {
  let observed;
  const handle = loadBridge({
    codeMcpCall: async (...args) => {
      observed = args;
      return { ok: true, request_id: 'mcp-' + 'e'.repeat(48), result: { content: [{ type: 'text', text: 'updated' }] } };
    }
  });
  const response = await handle(request({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'update_file', arguments: {
      repo: 'tianxin1300/openmanus-gateway', path: 'worker.js',
      branch: 'code/bridge-test', content: 'updated'
    } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
  assert.equal(observed[4], 'update_file');
  assert.equal(observed[5].branch, 'code/bridge-test');
  assert.equal(observed[5].path, 'worker.js');
});

test('MCP Worker still rejects a forged Gateway HMAC signature', async () => {
  const start = mcpWorker.indexOf('async function verifyContext(request, env)');
  const end = mcpWorker.indexOf('\nasync function unzipTextEntries(', start);
  assert.ok(start >= 0 && end > start, 'MCP Worker signature verifier must exist');
  const source = mcpWorker.slice(start, end) + '\nglobalThis.verifyGatewayContext = verifyContext;';
  const decode64url = value => {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(Buffer.from(normalized + '='.repeat((4 - normalized.length % 4) % 4), 'base64'));
  };
  const sandbox = { crypto: webcrypto, enc: new TextEncoder(), TextEncoder, TextDecoder, Uint8Array, JSON, Number, String, decode64url };
  vm.runInNewContext(source, sandbox);
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    aud: 'my-github-mcp', iat: now, exp: now + 60,
    user: 'agent-user', installation_id: '42', installation_token: 'not-a-real-token',
    repo: 'tianxin1300/openmanus-gateway', task_id: 'task-bridge-12345678',
    request_id: 'mcp-' + 'd'.repeat(48), operation: 'get_file', allowed_paths: ['worker.js']
  })).toString('base64url');
  const forged = new Request('https://mcp.test/mcp', { method: 'POST', headers: {
    'X-Openmanus-Context': payload, 'X-Openmanus-Signature': 'forged-signature'
  }});
  await assert.rejects(() => sandbox.verifyGatewayContext(forged, { MCP_DISPATCH_TOKEN: 'bridge-secret' }), /signed_gateway_context_invalid/);
});

test('external MCP bridge preserves the existing Service Binding call path', () => {
  assert.match(gateway, /if \(path === "\/api\/external\/mcp"\) return await codeExternalMcpHandle\(request, env\)/);
  assert.match(gateway, /codeMcpCall\(env, user, repo, taskId, name, args, \{ entrypoint: "mcp_proxy" \}\)/);
  assert.match(gateway, /const mcpService = env\.MY_GITHUB_MCP/);
  assert.match(mcpWorker, /await verifyContext\(request, env\)/);
});


test('external MCP bridge fails closed when the server-side path allowlist is not configured', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 5, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'worker.js' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 503);
  assert.equal(called, false);
});


test('external MCP bridge creates a task-bound dispatch identity for code/* test-project runs', async () => {
  let observed = null;
  const handle = loadBridge({
    codeMcpCall: async (...args) => {
      observed = args;
      return { ok: true, request_id: 'mcp-' + 'e'.repeat(48), result: { content: [{ type: 'text', text: 'dispatch accepted' }] } };
    }
  });
  const response = await handle(request({
    jsonrpc: '2.0', id: 7, method: 'tools/call',
    params: { name: 'dispatch_workflow', arguments: {
      target_workflow: 'test-project.yml', target_ref: 'code/connector-test',
      target_inputs: { ref: 'code/connector-test', authorize_l4: 'no' }
    } }
  }), {
    MCP_DISPATCH_TOKEN: 'bridge-secret',
    MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]',
    AGENT_USER: 'agent-user',
    KV: { get: async () => null, put: async () => {} }
  });
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.error, undefined, JSON.stringify(payload));
  assert.equal(observed[3], 'task-bridge-12345678');
  assert.equal(observed[4], 'dispatch_workflow');
  assert.equal(observed[5].target_workflow, 'test-project.yml');
  assert.equal(observed[5].target_ref, 'code/connector-test');
  assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
  assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'e'.repeat(48));
  assert.match(gateway, /args = \{ \.\.\.args, target_inputs: \{ \.\.\.inputs, task_id: taskId \} \}/);
});


test('external file-read task Manifest is narrowed to the requested path, not the global allowlist', async () => {
  let savedPatch = null;
  const handle = loadBridge({
    codeTaskRecord: async (_env, user, repo, taskId, patch) => {
      savedPatch = patch;
      return { owner_user: user, repo, task_id: taskId, ...patch };
    }
  });
  const response = await handle(request({
    jsonrpc: '2.0', id: 11, method: 'tools/call',
    params: { name: 'get_file', arguments: {
      repo: 'tianxin1300/openmanus-gateway', path: 'worker.js', branch: 'main'
    } }
  }), {
    MCP_DISPATCH_TOKEN: 'bridge-secret',
    MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js","tests/external-mcp-bridge.test.cjs"]',
    CODE_OWNER: 'canonical-owner',
    KV: { get: async () => null, put: async () => {} }
  });
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  assert.deepEqual(JSON.parse(JSON.stringify(savedPatch.task_manifest.allowed_paths)), ['worker.js']);
});


test('external MCP bridge persists terminal task failure when Gateway dispatch rejects', async () => {
  const patches = [];
  const secret = 'bridge-secret';
  const handle = loadBridge({
    codeTaskRecord: async (_env, user, repo, taskId, patch) => {
      patches.push(JSON.parse(JSON.stringify(patch)));
      return { owner_user: user, repo, task_id: taskId, ...patch };
    },
    codeMcpCall: async () => ({ ok: false, status: 404, msg: 'target_ref_not_found:code/mcp-bridge-smoke' })
  });
  const response = await handle(request({
    jsonrpc: '2.0', id: 10, method: 'tools/call',
    params: { name: 'dispatch_workflow', arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'code/mcp-bridge-smoke',
      target_inputs: { ref: 'code/mcp-bridge-smoke', authorize_l4: 'no' }
    } }
  }), {
    MCP_DISPATCH_TOKEN: secret,
    MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]',
    CODE_OWNER: 'canonical-owner',
    KV: { get: async () => null, put: async () => {} }
  }, {});
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.error?.code, -32000);
  assert.match(payload.error?.message || '', /target_ref_not_found/);
  assert.equal(patches.length, 2);
  assert.equal(patches[0].status, 'running');
  assert.equal(patches[1].status, 'failure');
  assert.equal(patches[1].stage, 'external_mcp_failed');
  assert.equal(patches[1].error_code, 'MCP_TOOL_EXECUTION_FAILED');
  assert.equal(patches[1].error_stage, 'external_mcp');
  assert.equal(patches[1].retryable, false);
});