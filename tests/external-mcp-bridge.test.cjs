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
const writeValidator = fs.readFileSync(path.join(root, 'scripts', 'workbench-github-write-validate.py'), 'utf8');
const relayWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'controlled-workflow-dispatch-relay.yml'), 'utf8');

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
    codePathProtected: p => /(^|\/)\.git(?:\/|$)|(^|\/)\.env(?:$|[.\/])|(^|\/)(?:\.aws|\.ssh|\.azure|\.gcloud|\.docker|\.kube)(?:\/|$)|(^|\/)(?:secrets?|credentials?|private|certs?|certificates?|keys?|tokens?|backups?)(?:\/|$)|(^|\/)(?:id_rsa|id_ed25519|id_ecdsa|credentials\.json|service-account[^/]*\.json|service[_-]?account[^/]*\.(?:json|ya?ml)|client[_-]?secret[^/]*\.(?:json|ya?ml)|oauth[_-]?token[^/]*\.(?:json|ya?ml))$|(^|\/)(?:secrets?|credentials?|tokens?|private(?:[-_]?key)?|api[-_]?keys?)(?:\.(?:json|ya?ml|toml|ini|txt|env|config|db))?$|(^|\/)(?:\.npmrc|\.pypirc|\.netrc|\.git-credentials|kubeconfig)$|\.(?:pem|p12|pfx|key|keystore|jks)$|(^|\/)[^/]*\.(?:secret|token|credentials)(?:\.[^/]*)?$|_\.key|_token_|_secret[^/]*$/i.test(String(p)),
    codeVerifyRef: ref => typeof ref === 'string' && /^[A-Za-z0-9._/-]{1,120}$/.test(ref) && !ref.split('/').some(x => !x || x === '.' || x === '..') ? ref : null,
    codeNewTaskId: () => 'task-bridge-12345678',
    codeTaskManifestBuild: (_objective, base, paths) => ({ version: 1, objective: 'external MCP', base_ref: base, allowed_paths: paths, expected_outputs: ['test'], exit_checks: ['test'] }),
    codeTaskRecord: async (_env, user, repo, taskId, patch) => ({ owner_user: user, repo, task_id: taskId, ...patch }),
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
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
  assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'c'.repeat(48));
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

test('external MCP bridge rejects protected secret paths with repository-wide default access', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'secrets/prod.env', branch: 'main' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 403);
  assert.match(payload.error.message, /protected/);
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
      branch: 'feature/bridge-test', content: 'updated'
    } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', MCP_EXTERNAL_ALLOWED_PATHS: '["worker.js"]', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
  assert.equal(observed[4], 'update_file');
  assert.equal(observed[5].branch, 'feature/bridge-test');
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


test('external MCP bridge defaults to repository-wide path access when no path list is configured', async () => {
  let observed;
  const handle = loadBridge({ codeMcpCall: async (...args) => {
    observed = args;
    return { ok: true, request_id: 'mcp-' + 'f'.repeat(48), result: { content: [{ type: 'text', text: 'ok' }] } };
  } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 5, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'docs/architecture.md', branch: 'feature/new-branch' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 200);
  assert.equal(observed[5].path, 'docs/architecture.md');
  assert.equal(observed[5].branch, 'feature/new-branch');
});

test('external MCP bridge blocks update_file directly to main', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 6, method: 'tools/call',
    params: { name: 'update_file', arguments: {
      repo: 'tianxin1300/openmanus-gateway', path: 'worker.js', branch: 'main', content: 'updated'
    } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 403);
  assert.equal(called, false);
});

test('external MCP bridge blocks merge operations', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async () => { called = true; return { ok: true }; } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 7, method: 'tools/call',
    params: { name: 'dispatch_workflow', arguments: {
      target_workflow: 'workbench-github-write.yml', target_ref: 'feature/merge-attempt',
      target_inputs: { operation: 'merge_pr' }
    } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 403);
  assert.equal(called, false);
});
test('external MCP bridge defaults to repository-wide access but still blocks protected secret paths', async () => {
  let called = false;
  const handle = loadBridge({ codeMcpCall: async (...args) => { called = true; return { ok: true, request_id: 'mcp-' + 'g'.repeat(48), result: { content: [{ type: 'text', text: 'ok' }] } }; } });
  const allowed = await handle(request({
    jsonrpc: '2.0', id: 8, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'src/deep/module.js', branch: 'release/candidate' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(allowed.status, 200);
  assert.equal(called, true);
  called = false;
  const denied = await handle(request({
    jsonrpc: '2.0', id: 9, method: 'tools/call',
    params: { name: 'get_file', arguments: { repo: 'tianxin1300/openmanus-gateway', path: 'secrets.json', branch: 'main' } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(denied.status, 403);
  assert.equal(called, false);
});

test('MCP Worker accepts a valid HMAC context carrying repository-wide path scope', async () => {
  const start = mcpWorker.indexOf('async function verifyContext(request, env)');
  const end = mcpWorker.indexOf('\nasync function unzipTextEntries(', start);
  const source = mcpWorker.slice(start, end) + '\nglobalThis.verifyGatewayContext = verifyContext;';
  const decode64url = value => {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(Buffer.from(normalized + '='.repeat((4 - normalized.length % 4) % 4), 'base64'));
  };
  const sandbox = { crypto: webcrypto, enc: new TextEncoder(), TextEncoder, TextDecoder, Uint8Array, JSON, Number, String, decode64url, REPO: 'tianxin1300/openmanus-gateway' };
  vm.runInNewContext(source, sandbox);
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    aud: 'my-github-mcp', iat: now, exp: now + 60,
    user: 'agent-user', installation_id: '42', installation_token: 'installation-token',
    repo: 'tianxin1300/openmanus-gateway', task_id: 'task-bridge-12345678',
    request_id: 'mcp-' + 'h'.repeat(48), operation: 'get_file',
    allowed_paths: ['*']
  })).toString('base64url');
  const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('bridge-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = Buffer.from(await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))).toString('base64url');
  const request = new Request('https://mcp.test/mcp', { method: 'POST', headers: {
    'X-Openmanus-Context': payload, 'X-Openmanus-Signature': signature
  }});
  const context = await sandbox.verifyGatewayContext(request, { MCP_DISPATCH_TOKEN: 'bridge-secret' });
  assert.equal(context.allowed_paths[0], '*');
});

test('MCP Worker and Relay validator independently block main writes and merge operations', () => {
  assert.match(mcpWorker, /targetBranch === "main"[^\n]*direct_main_write_forbidden/);
  assert.match(mcpWorker, /merge_operations_forbidden/);
  assert.match(writeValidator, /if v\["BRANCH"\] == "main":/);
  assert.match(writeValidator, /v\["OPERATION"\] == "merge_pr"[\s\S]*?PR merge is blocked/);
  assert.match(writeValidator, /v\["OPERATION"\] in \{"merge_branch", "rollback"\}[\s\S]*?Direct main mutation/);
  assert.match(relayWorkflow, /inputs\.get\("branch"\) == "main"/);
  assert.match(relayWorkflow, /protected_path\.search\(path_value\)/);
});

test('external MCP bridge permits safe workflow dispatches on main while keeping file writes off main', async () => {
  let observed;
  const handle = loadBridge({ codeMcpCall: async (...args) => {
    observed = args;
    return { ok: true, request_id: 'mcp-' + 'j'.repeat(48), result: { content: [{ type: 'text', text: 'dispatched' }] } };
  } });
  const response = await handle(request({
    jsonrpc: '2.0', id: 10, method: 'tools/call',
    params: { name: 'dispatch_workflow', arguments: {
      target_workflow: 'verify-project.yml', target_ref: 'main', target_inputs: {}
    } }
  }), { MCP_DISPATCH_TOKEN: 'bridge-secret', AGENT_USER: 'agent-user', KV: { get: async () => null, put: async () => {} } });
  assert.equal(response.status, 200);
  assert.equal(observed[4], 'dispatch_workflow');
  assert.equal(observed[5].target_ref, 'main');
});
