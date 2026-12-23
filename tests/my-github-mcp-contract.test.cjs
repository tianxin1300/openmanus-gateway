'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, createHmac } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const workerPromise = import('../integrations/my-github-mcp/worker.js').then(m => m.default);
const secret = 'mcp-dispatch-test-secret';
const requestId = 'mcp-test-req-0001';
async function workflowContentResponse(url) {
  if (url.pathname.endsWith('/git/ref/heads/main')) {
    return new Response(JSON.stringify({ ref: 'refs/heads/main', object: { sha: 'a'.repeat(40) } }), { status: 200 });
  }
  if (url.pathname.endsWith('/git/ref/tags/main')) {
    return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
  }
  const files = {
    ".github/workflows/controlled-workflow-dispatch-relay.yml": fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8'),
    ".github/workflows/workbench-github-write.yml": fs.readFileSync(path.join(__dirname, '../.github/workflows/workbench-github-write.yml'), 'utf8'),
    ".github/workflows/verify-project.yml": fs.readFileSync(path.join(__dirname, '../.github/workflows/verify-project.yml'), 'utf8'),
    ".github/workflows/test-project.yml": fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8'),
    "scripts/workbench-github-write-validate.py": fs.readFileSync(path.join(__dirname, '../scripts/workbench-github-write-validate.py'), 'utf8'),
    "scripts/runner-log-stream.py": fs.readFileSync(path.join(__dirname, '../scripts/runner-log-stream.py'), 'utf8')
  };
  const filename = Object.keys(files).find(name => url.pathname.endsWith('/contents/' + name));
  if (!filename) return null;
  const bytes = new TextEncoder().encode(files[filename]);
  const prefix = new TextEncoder().encode('blob ' + bytes.length + String.fromCharCode(0));
  const payload = new Uint8Array(prefix.length + bytes.length);
  payload.set(prefix); payload.set(bytes, prefix.length);
  const digest = new Uint8Array(await webcrypto.subtle.digest('SHA-1', payload));
  const sha = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return new Response(JSON.stringify({ encoding: 'base64', content: btoa(binary), sha }), { status: 200 });
}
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

function storedZip(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, value] of Object.entries(entries)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(value);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    local.push(localHeader, nameBytes, data);
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    central.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + data.length;
  }
  const centralBuffer = Buffer.concat(central);
  const localBuffer = Buffer.concat(local);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(localBuffer.length, 16);
  return Buffer.concat([localBuffer, centralBuffer, end]);
}

function runRelayValidation(overrides = {}) {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  const match = relay.match(/python3 - <<'PY'\n([\s\S]*?)\n\s+PY/);
  assert.ok(match, 'the real Relay validation script must be present in the workflow');
  const script = match[1].replace(/^          /gm, '');
  const output = require('node:os').tmpdir() + '/relay-validation-' + process.pid + '-' + Math.random().toString(16).slice(2);
  const env = {
    ...process.env,
    EVENT_NAME: 'workflow_dispatch',
    CURRENT_REPOSITORY: 'tianxin1300/openmanus-gateway',
    MANUAL_WORKFLOW: 'verify-project.yml',
    MANUAL_REF: 'main',
    MANUAL_INPUTS: JSON.stringify({ ref: 'main' }),
    MANUAL_REQUEST_ID: 'relay-test-0001',
    GITHUB_RUN_ID: '123456789',
    TRIGGER_ACTOR: 'tianxin1300',
    COMMENT_BODY: '',
    COMMENT_NUMBER: '',
    COMMENT_IS_PULL_REQUEST: '',
    COMMENT_ASSOCIATION: '',
    GITHUB_OUTPUT: output,
    ...overrides
  };
  try {
    const result = spawnSync('python3', ['-c', script], { encoding: 'utf8', env, timeout: 5000 });
    return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
  } finally {
    try { fs.unlinkSync(output); } catch {}
  }
}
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
  assert.deepEqual(payload.result.tools.map(tool => tool.name), ["dispatch_workflow","get_task_status","get_file","update_file","get_branch_protection","get_repo","list_repos","search_code","search_repos","list_branches","get_branch","create_branch","delete_branch","list_commits","get_commit","compare_commits","create_file","delete_file","list_directory","list_prs","get_pr","create_pr","update_pr","close_pr","merge_pr","list_pr_files","list_pr_reviews","create_pr_review","add_pr_comment","list_issues","get_issue","create_issue","update_issue","close_issue","add_issue_comment","list_workflows","list_runs","get_run","list_run_jobs","get_job_logs","cancel_run","rerun_run","list_releases","get_release","list_tags","get_rate_limit","get_token_permissions"]);
  assert.equal(payload.result.tools.length, 47);
  assert.ok(payload.result.tools.every(tool => tool.inputSchema?.type === 'object' && tool.inputSchema.additionalProperties === false));
  const [dispatch, getTaskStatus, getFile, updateFile, branchProtection] = payload.result.tools;
  assert.deepEqual(dispatch.inputSchema.required, ['target_workflow', 'target_ref', 'target_inputs']);
  assert.deepEqual(Object.keys(dispatch.inputSchema.properties), ['target_workflow', 'target_ref', 'target_inputs']);
  assert.deepEqual(getTaskStatus.inputSchema.required, ['task_id']);
  assert.deepEqual(Object.keys(getTaskStatus.inputSchema.properties), ['task_id']);
  assert.equal(getTaskStatus.inputSchema.additionalProperties, false);
  assert.deepEqual(getFile.inputSchema.required, ['repo', 'path']);
  assert.deepEqual(Object.keys(getFile.inputSchema.properties), ['repo', 'path', 'branch']);
  assert.deepEqual(updateFile.inputSchema.required, ['repo', 'path', 'branch', 'content']);
  assert.deepEqual(Object.keys(updateFile.inputSchema.properties), ['repo', 'path', 'branch', 'content', 'message']);
  assert.equal(updateFile.inputSchema.properties.branch.pattern, '^code/[A-Za-z0-9._/-]+
  assert.deepEqual(branchProtection.inputSchema.required, ['repo', 'branch']);
  assert.deepEqual(Object.keys(branchProtection.inputSchema.properties), ['repo', 'branch']);
});
test('my-github-mcp get_task_status works with service auth alone via GATEWAY Service Binding and zero global fetch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const taskId = 'task-151144c0-785a-489f-afca-54aa1f156632';
  const expected = {
    ok: true, found: true, task_id: taskId, repo: 'tianxin1300/openmanus-gateway',
    status: 'success', conclusion: 'success', target_status: 'completed',
    log_sequence: 4, gateway_received_count: 4, uploader_confirmed_count: 3,
    last_success_sequence: 3, stream_complete_received: true
  };
  let serviceRequestVerified = false;
  globalThis.fetch = async (input) => {
    throw new Error('Unexpected global fetch for get_task_status: ' + String(input));
  };
  const gatewayBinding = {
    async fetch(req) {
      assert.equal(req.url, 'https://gateway.internal/api/internal/mcp/task-status');
      assert.equal(req.method.toUpperCase(), 'POST');
      assert.equal(req.redirect, 'error');
      assert.equal(req.headers.get('Authorization'), 'Bearer ' + secret);
      const payload = req.headers.get('X-Openmanus-Context');
      const signature = req.headers.get('X-Openmanus-Signature');
      assert.ok(payload && signature);
      assert.equal(signature, createHmac('sha256', secret).update(payload).digest('base64url'));
      const serviceContext = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      assert.equal(serviceContext.iss, 'my-github-mcp');
      assert.equal(serviceContext.aud, 'openmanus-gateway-task-status');
      assert.equal(serviceContext.scope, 'task.status.read');
      assert.equal(Object.prototype.hasOwnProperty.call(serviceContext, 'owner_user'), false);
      assert.equal(serviceContext.repo, 'tianxin1300/openmanus-gateway');
      assert.equal(serviceContext.task_id, taskId);
      assert.equal(serviceContext.method, 'POST');
      assert.equal(serviceContext.path, '/api/internal/mcp/task-status');
      assert.ok(serviceContext.exp > serviceContext.iat);
      assert.equal((await req.json()).task_id, taskId);
      serviceRequestVerified = true;
      return new Response(JSON.stringify(expected), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_task_status', arguments: { task_id: taskId }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(serviceRequestVerified, true);
    assert.deepEqual(JSON.parse(payload.result.content[0].text), expected);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp dispatch correlates the target workflow Run separately from the Relay Run', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-target-run-0001';
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: targetRequestId, branch: 'main' };
  let targetDispatchInputs = null;
  let relayDispatchInputs = null;
  let dispatched = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      const body = JSON.parse(String(init.body || '{}'));
      relayDispatchInputs = body.inputs;
      targetDispatchInputs = JSON.parse(body.inputs.target_inputs);
      dispatched = true;
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: dispatched ? [{
        id: 200, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success'
      }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/verify-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{
        id: 201, display_title: 'verify-project · ' + targetRequestId, status: 'in_progress',
        conclusion: null, head_sha: 'd'.repeat(40), html_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/201'
      }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/200/jobs') || url.pathname.endsWith('/actions/runs/201/jobs')) {
      return new Response(JSON.stringify({ jobs: [{
        id: 300, name: 'verify', status: 'in_progress', conclusion: null,
        steps: [{ name: 'npm test', status: 'in_progress', conclusion: null }]
      }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'verify-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    const resultText = payload.result.content[0].text;
    const result = JSON.parse(resultText);
    assert.equal(relayDispatchInputs.request_id, targetContext.request_id, 'Relay workflow_dispatch uses the signed server request_id');
    assert.equal(targetDispatchInputs.request_id, relayDispatchInputs.request_id, 'target workflow receives the exact same request_id as Relay');
    assert.equal(result.relay_run_id, 200);
    assert.equal(result.target_run_id, 201);
    assert.equal(result.status, 'in_progress');
    assert.equal(result.evidence_valid, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp rejects a caller target request_id that differs from the signed server request_id', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: 'mcp-canonical-request-0001', branch: 'main' };
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'verify-project.yml',
        target_ref: 'main',
        target_inputs: { ref: 'main', request_id: 'mcp-caller-supplied-different-0001' }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.equal(payload.error.message, 'request_id_mismatch');
    assert.equal(relayDispatches, 0, 'mismatched IDs must be rejected before Relay dispatch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp never treats Relay success as target workflow success when Target Run is missing', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-target-missing-0001';
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: targetRequestId, branch: 'main' };
  let dispatched = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      dispatched = true;
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: dispatched ? [{
        id: 210, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success'
      }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/verify-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/210/jobs')) {
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'verify-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.relay_run_id, 210);
    assert.equal(result.target_run_id, null);
    assert.equal(result.target_run_pending, true);
    assert.equal(result.status, 'queued');
    assert.equal(result.conclusion, null);
    assert.equal(result.evidence_valid, false);
    assert.equal(result.evidence_error, 'target_run_not_correlated');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp direct Bearer reads use the server-side GATEWAY_GITHUB_TOKEN without Gateway installation binding', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    githubCalls++;
    const url = new URL(String(input));
    assert.equal(url.pathname, '/repos/' + context.repo + '/contents/README.md');
    assert.equal(url.searchParams.get('ref'), 'main');
    assert.equal(new Headers(init.headers || {}).get('Authorization'), 'Bearer gateway-github-token');
    assert.equal(new Headers(init.headers || {}).get('Accept'), 'application/vnd.github.raw');
    assert.equal(init.redirect, 'manual');
    return new Response('# direct bearer read', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'README.md' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token'
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.result.content[0].text, '# direct bearer read');
    assert.equal(githubCalls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_file reads files larger than 1 MB through the GitHub raw media type', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const largeContent = '/* large-file-fixture */\\n' + 'x'.repeat(1024 * 1024 + 257);
  let calls = 0;
  globalThis.fetch = async (input, init = {}) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.pathname, '/repos/' + context.repo + '/contents/worker.js');
    assert.equal(url.searchParams.get('ref'), 'main');
    assert.equal(new Headers(init.headers || {}).get('Accept'), 'application/vnd.github.raw');
    assert.equal(init.redirect, 'manual');
    assert.equal(new Headers(init.headers || {}).get('Authorization'), 'Bearer gateway-github-token');
    return new Response(largeContent, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'worker.js' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token'
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined);
    assert.equal(payload.result.content[0].text.length, largeContent.length);
    assert.equal(payload.result.content[0].text, largeContent);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer reads fail closed when GATEWAY_GITHUB_TOKEN is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async () => { githubCalls++; throw new Error('unexpected GitHub call'); };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'README.md' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32001);
    assert.equal(payload.error.message, 'direct_bearer_github_token_unavailable');
    assert.equal(githubCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer path blocks main writes, merge operations and sensitive paths before GitHub writes', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async () => { githubCalls++; return new Response('{}', { status: 200 }); };
  try {
    const cases = [
      { name: 'update_file', arguments: { repo: context.repo, path: 'README.md', branch: 'main', content: 'no' }, expected: 'direct_main_write_forbidden' },
      { name: 'dispatch_workflow', arguments: { target_workflow: 'workbench-github-write.yml', target_ref: 'main',
        target_inputs: { operation: 'merge_pr', branch: 'main' } }, expected: 'merge_operations_forbidden' },
      { name: 'get_file', arguments: { repo: context.repo, path: 'secrets.json' }, expected: 'repository_or_path_not_allowed' }
    ];
    for (const item of cases) {
      const response = await worker.fetch(rpc('tools/call', { name: item.name, arguments: item.arguments }, {
        Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'
      }), { MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token' }, {});
      const payload = await response.json();
      assert.equal(payload.error.message, item.expected);
    }
    assert.equal(githubCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer dispatch_workflow uses the private Gateway external MCP bridge and returns task correlation', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let bridgeRequest = null;
  let bridgeCalls = 0;
  globalThis.fetch = async () => { throw new Error('public global fetch must not be used for Gateway dispatch'); };
  const gateway = {
    fetch: async request => {
      bridgeCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/external/mcp');
      assert.equal(request.method, 'POST');
      assert.equal(request.redirect, 'error');
      assert.equal(request.headers.get('Authorization'), 'Bearer ' + secret);
      bridgeRequest = await request.json();
      return new Response(JSON.stringify({
        jsonrpc: '2.0', id: bridgeRequest.id,
        result: { content: [{ type: 'text', text: 'dispatch accepted' }], structuredContent: {
          task_id: 'task-bridge-12345678', request_id: 'mcp-' + 'a'.repeat(48)
        } }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'test-project.yml', target_ref: 'code/connector-test', target_inputs: { ref: 'code/connector-test', authorize_l4: 'no' } }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY: gateway
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    assert.equal(bridgeCalls, 1);
    assert.equal(bridgeRequest.method, 'tools/call');
    assert.equal(bridgeRequest.params.name, 'dispatch_workflow');
    assert.deepEqual(bridgeRequest.params.arguments, {
      target_workflow: 'test-project.yml', target_ref: 'code/connector-test',
      target_inputs: { ref: 'code/connector-test', authorize_l4: 'no' }
    });
    assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
    assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'a'.repeat(48));
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer update_file uses the private Gateway task bridge, not a human-token Relay dispatch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let bridgeRequest = null;
  let bridgeCalls = 0;
  globalThis.fetch = async () => { throw new Error('public global fetch must not be used for task-bound writes'); };
  const gateway = {
    fetch: async request => {
      bridgeCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/external/mcp');
      assert.equal(request.method, 'POST');
      assert.equal(request.headers.get('Authorization'), 'Bearer ' + secret);
      bridgeRequest = await request.json();
      return new Response(JSON.stringify({
        jsonrpc: '2.0', id: bridgeRequest.id,
        result: { content: [{ type: 'text', text: 'Update committed: ' + 'd'.repeat(40) }], structuredContent: {
          task_id: 'task-bridge-87654321', request_id: 'mcp-' + 'b'.repeat(48)
        } }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated', message: 'test update' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY: gateway
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    assert.equal(bridgeCalls, 1);
    assert.equal(bridgeRequest.params.name, 'update_file');
    assert.deepEqual(bridgeRequest.params.arguments, {
      repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated', message: 'test update'
    });
    assert.equal(payload.result.structuredContent.task_id, 'task-bridge-87654321');
    assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'b'.repeat(48));
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer update_file fails closed when the Gateway Service Binding is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('global fetch fallback forbidden'); };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret
    }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32001);
    assert.match(payload.error.message, /external_mcp_gateway_binding_unavailable/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('Gateway direct-access token broker is HMAC-bound and uses the configured AGENT_USER Installation', () => {
  const gateway = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');
  assert.match(gateway, /codeMcpVerifyDirectAccessContext/);
  assert.match(gateway, /openmanus-gateway-mcp-direct-access/);
  assert.match(gateway, /githubAppAccess\(env, user, service\.repo\)/);
  assert.match(gateway, /installation_token: access\.token/);
  assert.match(gateway, /codeMcpVerifyTaskStatusContext/);
  assert.match(gateway, /codeMcpVerifyL4DispatchContext/);
});

test('my-github-mcp update_file uses Installation Token and the original Relay, never Contents PUT', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization'), body: init.body ? JSON.parse(init.body) : null });
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      const dispatched = calls.some(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST');
      const workflow_runs = dispatched ? [{ id: 10, display_title: 'Dispatch relay · ' + requestId, html_url: 'https://github.com/actions/runs/10', status: 'completed', conclusion: 'success' }] : [];
      return new Response(JSON.stringify({ workflow_runs }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/workbench-github-write.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 11, display_title: 'Workbench Git write · ' + requestId, html_url: 'https://github.com/actions/runs/11', status: 'completed', conclusion: 'success', head_sha: 'c'.repeat(40) }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/11/jobs')) {
      return new Response(JSON.stringify({ jobs: [{ id: 111, name: 'Execute one authorized Workbench Git operation', status: 'completed', conclusion: 'success', steps: [{ name: 'Validate request', status: 'completed', conclusion: 'success' }] }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/11/artifacts')) {
      return new Response(JSON.stringify({ artifacts: [{ id: 99, name: 'workbench-result-' + requestId, expired: false }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/artifacts/99/zip')) {
      const zip = storedZip({
        'workbench-result.json': JSON.stringify({ request_id: requestId, operation: 'update_file', branch: context.branch, commit_sha: 'd'.repeat(40), changed_paths: ['README.md'] }),
        'workbench-run.log': 'validated task scope\\nRESULT_COMMIT_SHA=' + 'd'.repeat(40) + '\\nRESULT_REQUEST_ID=' + requestId + '\\n'
      });
      return new Response(zip, { status: 200, headers: { 'Content-Type': 'application/zip' } });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch, content: 'new content', message: 'test update' }
    }), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    assert.equal(payload.result.content[0].text, 'Update committed: ' + 'd'.repeat(40));
    assert.match(payload.result.content[1].text, /RESULT_COMMIT_SHA=/);
    assert.match(payload.result.content[2].text, /"target_run_id":11/);
    assert.match(payload.result.content[2].text, /"id":111/);
    assert.match(payload.result.content[2].text, /"jobs_available":true/);
    assert.match(payload.result.content[2].text, /"relay_jobs_available":false/);
    assert.equal(calls.filter(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST').length, 1);
    const relayDispatch = calls.find(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST');
    assert.equal(relayDispatch.body.inputs.request_id, requestId, 'Relay and target must share the signed request_id');
    assert.ok(calls.every(call => call.authorization === 'Bearer installation-token-a'));
    assert.equal(calls.some(call => call.path.includes('/contents/') && call.method === 'PUT'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('my-github-mcp source uses GATEWAY_GITHUB_TOKEN for direct Bearer access while preserving signed Gateway contexts', () => {
  const source = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  assert.match(source, /env\.GATEWAY_GITHUB_TOKEN/);
  assert.match(source, /direct_bearer_github_token_unavailable/);
  const directContext = source.slice(source.indexOf('async function directBearerContext'), source.indexOf('async function prepareDirectBearerContext'));
  assert.doesNotMatch(directContext, /installation_id|AGENT_USER|GATEWAY\.fetch/);
  assert.doesNotMatch(source, /api\/internal\/mcp\/direct-access/);
  assert.match(source, /env\.MCP_DISPATCH_TOKEN/);
  assert.match(source, /verifyContext\(request, env\)/);
  assert.match(source, /workbench-github-write\.yml/);
  assert.match(source, /X-Openmanus-Signature/);
  assert.doesNotMatch(source, /method:\s*["']PUT["'][\s\S]{0,300}\/contents\//);
});

test('my-github-mcp get_file denies reads when the signed task Manifest has no allowed paths', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), method: init.method || 'GET' });
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const emptyScope = { ...context, operation: 'get_file', allowed_paths: [] };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch }
    }, signedHeaders(emptyScope)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.match(payload.error.message, /path_outside_task_manifest/);
    assert.equal(calls.length, 0, 'denied read must not issue a GitHub API request');
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('my-github-mcp does not report Workbench write success when target job evidence is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const pendingRequestId = requestId + '-missing-jobs';
  const pendingContext = { ...context, request_id: pendingRequestId };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 20, display_title: 'Dispatch relay · ' + pendingRequestId, status: 'completed', conclusion: 'success' }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/workbench-github-write.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 21, display_title: 'Workbench Git write · ' + pendingRequestId, status: 'completed', conclusion: 'success', head_sha: 'c'.repeat(40) }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/21/jobs')) {
      return new Response(JSON.stringify({ message: 'forbidden' }), { status: 403 });
    }
    if (url.pathname.endsWith('/actions/runs/21/artifacts')) {
      return new Response(JSON.stringify({ artifacts: [{ id: 101, name: 'workbench-result-' + pendingRequestId, expired: false }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/artifacts/101/zip')) {
      const zip = storedZip({
        'workbench-result.json': JSON.stringify({ request_id: pendingRequestId, operation: 'update_file', branch: context.branch, commit_sha: 'e'.repeat(40), changed_paths: ['README.md'] }),
        'workbench-run.log': 'RESULT_COMMIT_SHA=' + 'e'.repeat(40) + '\\nRESULT_REQUEST_ID=' + pendingRequestId + '\\n'
      });
      return new Response(zip, { status: 200, headers: { 'Content-Type': 'application/zip' } });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch, content: 'new content', message: 'test update' }
    }, signedHeaders(pendingContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    assert.match(payload.result.content[0].text, /^Update pending:/);
    assert.match(payload.result.content[0].text, /target_jobs_missing_or_not_successful|jobs_lookup_failed_http_403/);
    assert.doesNotMatch(payload.result.content[0].text, /^Update committed:/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('Relay accepts an allowlisted verification workflow with its exact input schema', () => {
  const result = runRelayValidation();
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('Relay rejects unlisted workflow names, unsafe refs, and unexpected workflow inputs', () => {
  const unknown = runRelayValidation({ MANUAL_WORKFLOW: 'arbitrary-script.yml' });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /outside the test\/preview\/E2E\/verification allowlist/);

  const unsafeRef = runRelayValidation({ MANUAL_REF: '../main', MANUAL_INPUTS: JSON.stringify({ ref: '../main' }) });
  assert.notEqual(unsafeRef.status, 0);
  assert.match(unsafeRef.stderr, /Invalid target ref/);

  const extraInput = runRelayValidation({ MANUAL_INPUTS: JSON.stringify({ ref: 'main', arbitrary_command: 'echo unsafe' }) });
  assert.notEqual(extraInput.status, 0);
  assert.match(extraInput.stderr, /verify-project requires only ref\/request_id and matching ref/);
});

test('Relay rejects the retired Worker production deployment workflow', () => {
  const result = runRelayValidation({
    MANUAL_WORKFLOW: 'deploy-worker.yml',
    MANUAL_INPUTS: JSON.stringify({ ref: 'main', request_id: 'agentos-main-test-0001' })
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Workflow filename is outside the test\/preview\/E2E\/verification allowlist/);
});

test('Relay rejects Workbench writes from human actors and the public PR-comment route', () => {
  const requestId = 'mcp-' + 'a'.repeat(48);
  const inputs = {
    request_id: requestId, operation: 'update_file', repo: 'tianxin1300/openmanus-gateway',
    branch: 'code/relay-test', base_ref: 'main', expected_head_sha: 'a'.repeat(40),
    allowed_paths_json: JSON.stringify(['README.md']), path: 'README.md',
    content_b64: 'bmV3', expected_blob_sha: 'b'.repeat(40), message: 'negative validation'
  };
  const human = runRelayValidation({
    MANUAL_WORKFLOW: 'workbench-github-write.yml',
    MANUAL_INPUTS: JSON.stringify(inputs),
    MANUAL_REQUEST_ID: requestId,
    TRIGGER_ACTOR: 'tianxin1300'
  });
  assert.notEqual(human.status, 0);
  assert.match(human.stderr, /require the OpenManus GitHub App Installation identity/);

  const publicComment = runRelayValidation({
    EVENT_NAME: 'issue_comment',
    COMMENT_NUMBER: '77',
    COMMENT_IS_PULL_REQUEST: 'true',
    COMMENT_ASSOCIATION: 'OWNER',
    COMMENT_BODY: '/dispatch ' + JSON.stringify({ workflow: 'workbench-github-write.yml', ref: 'main', inputs }),
    TRIGGER_ACTOR: 'openmanus-gateway-app[bot]'
  });
  assert.notEqual(publicComment.status, 0);
  assert.match(publicComment.stderr, /cannot be dispatched through the public PR comment relay/);
});

test('Workbench Git writes forward the immutable task id to the Runner workflow', () => {
  const connector = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  const start = connector.indexOf('const targetInputs = {', connector.indexOf('if (name === "update_file")'));
  const end = connector.indexOf('};', start);
  assert.ok(start >= 0 && end > start, 'update_file target input object exists');
  assert.match(connector.slice(start, end), /task_id: context\.task_id/);
});

test('Workbench write workflows reject public PR-comment and direct human dispatch paths', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  const write = fs.readFileSync(path.join(__dirname, '../.github/workflows/workbench-github-write.yml'), 'utf8');
  const writeValidator = fs.readFileSync(path.join(__dirname, '../scripts/workbench-github-write-validate.py'), 'utf8');
  const runnerLogScript = fs.readFileSync(path.join(__dirname, '../scripts/runner-log-stream.py'), 'utf8');
  assert.match(relay, /TRIGGER_ACTOR:\s*\$\{\{\s*github\.actor\s*\}\}/);
  assert.match(relay, /EVENT_NAME.*workflow_dispatch/);
  assert.match(relay, /Workbench writes cannot be dispatched through the public PR comment relay/);
  assert.match(relay, /TRIGGER_ACTOR.*openmanus-gateway-app\[bot\]/);
  assert.match(relay, /mcp-\[0-9a-f\]\{48\}/);
  assert.match(write, /TRIGGER_ACTOR:\s*\$\{\{\s*github\.actor\s*\}\}/);
  assert.match(writeValidator, /v\["TRIGGER_ACTOR"\] != "github-actions\[bot\]"/);
  assert.match(writeValidator, /mcp-\[0-9a-f\]\{48\}/);
  assert.match(relay, /"patch_file"/);
  assert.match(relay, /"delete_branch"/);
  assert.match(relay, /expected_branch_sha/);
  assert.match(write, /PATCH_B64/);
  assert.match(write, /git apply --check/);
  assert.match(writeValidator, /diff_paths != \[\(path, path\)\]/);
  assert.match(writeValidator, /"delete_branch"/);
  assert.match(write, /ACTUAL_BRANCH/);
  assert.match(write, /EXPECTED_BRANCH_SHA/);
  assert.match(write, /id-token:\s*write/);
  assert.match(write, /python3 scripts\/workbench-github-write-validate\.py/);
  assert.match(write, /python3 scripts\/runner-log-stream\.py/);
  assert.match(runnerLogScript, /ACTIONS_ID_TOKEN_REQUEST_TOKEN/);
  assert.match(runnerLogScript, /openmanus-runner-log-v1/);
  const mcpWorker = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  assert.match(mcpWorker, /workbench_expected_branch_sha_mismatch/);
});

test('my-github-mcp accepts only the exact unsigned-at-tool-layer main L4 request through its signed Gateway service binding', async () => {
  const worker = await workerPromise;
  let gatewayCalls = 0;
  const gatewayBinding = {
    fetch: async request => {
      gatewayCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/internal/mcp/l4-dispatch');
      assert.equal(request.method, 'POST');
      assert.equal(request.redirect, 'manual', 'the service adapter must never follow Gateway redirects');
      const headers = request.headers;
      assert.equal(headers.get('Authorization'), 'Bearer ' + secret);
      const payload = headers.get('X-Openmanus-Context');
      const signature = headers.get('X-Openmanus-Signature');
      assert.ok(payload && signature, 'Gateway service request must carry a signed context');
      assert.equal(createHmac('sha256', secret).update(payload).digest('base64url'), signature);
      const serviceContext = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      assert.equal(serviceContext.iss, 'my-github-mcp');
      assert.equal(serviceContext.aud, 'openmanus-gateway-l4-dispatch');
      assert.equal(serviceContext.scope, 'workflow.dispatch.l4');
      assert.equal(serviceContext.method, 'POST');
      assert.equal(serviceContext.path, '/api/internal/mcp/l4-dispatch');
      assert.equal(serviceContext.repo, 'tianxin1300/openmanus-gateway');
      assert.match(serviceContext.task_id, /^task-l4-[0-9a-f-]{36}$/);
      assert.match(serviceContext.request_id, /^mcp-[0-9a-f]{48}$/);
      const body = await request.clone().json();
      assert.deepEqual(Object.keys(body).sort(), ['request_id', 'task_id']);
      assert.equal(body.task_id, serviceContext.task_id);
      assert.equal(body.request_id, serviceContext.request_id);
      return new Response(JSON.stringify({
        ok: true, task_id: body.task_id, request_id: body.request_id,
        workflow: 'test-project.yml', ref: 'main', authorize_l4: 'yes',
        dispatch: { status: 'queued', target_run_pending: true }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
  const payload = await response.json();
  assert.equal(response.status, 200);
  const result = JSON.parse(payload.result.content[0].text);
  assert.equal(result.ok, true);
  assert.equal(result.workflow, 'test-project.yml');
  assert.equal(result.ref, 'main');
  assert.equal(result.authorize_l4, 'yes');
  assert.equal(gatewayCalls, 1);
});

test('my-github-mcp does not follow redirects returned by the Gateway service binding', async () => {
  const worker = await workerPromise;
  let calls = 0;
  const gatewayBinding = {
    fetch: async request => {
      calls++;
      assert.equal(request.url, 'https://gateway.internal/api/internal/mcp/l4-dispatch');
      assert.equal(request.redirect, 'manual');
      return new Response('redirect not followed', {
        status: 302,
        headers: { Location: 'https://attacker.invalid/collect' }
      });
    }
  };
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
  const payload = await response.json();
  assert.equal(payload.error.code, -32000);
  assert.match(payload.error.message, /l4_dispatch_failed_http_302/);
  assert.equal(calls, 1, 'a redirect response must not trigger a second request');
});

test('my-github-mcp fails closed when the Gateway service binding is unavailable', async () => {
  const worker = await workerPromise;
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret }, {});
  const payload = await response.json();
  assert.equal(payload.error.code, -32000);
  assert.equal(payload.error.message, 'l4_dispatch_gateway_binding_unavailable');
});

test('my-github-mcp rejects broader or modified main L4 requests before Relay dispatch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ ref: 'refs/heads/main', object: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.pathname.endsWith('/git/ref/tags/main')) return new Response('{}', { status: 404 });
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ workflow_runs: [], jobs: [] }), { status: 200 });
  };
  const invalid = [
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main', authorize_l4: 'no' } },
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: 'task-caller-controlled-1234', extra: 'no' } },
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
  ];
  try {
    for (const args of invalid) {
      const response = await worker.fetch(rpc('tools/call', { name: 'dispatch_workflow', arguments: args }, {
        Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'
      }), { MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token' }, {});
      const payload = await response.json();
      assert.equal(payload.error.code, -32000);
      assert.equal(payload.error.message, 'l4_main_dispatch_scope_required');
    }
    assert.equal(relayDispatches, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_branch_protection requires a signed internal read-only context and exact branch scope', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 200 }); };
  try {
    const unsignedForTool = { ...context, operation: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(unsignedForTool)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'internal_branch_protection_read_only_context_required');
    assert.equal(calls, 0);

    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const mismatch = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'develop' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const mismatchPayload = await mismatch.json();
    assert.equal(mismatchPayload.error.message, 'branch_outside_signed_context');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp accepts main L4 only with the explicit Gateway dispatch scope', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-' + 'a'.repeat(48);
  const targetTaskId = 'task-mcp-l4-scope-0001';
  const targetContext = {
    ...context, operation: 'dispatch_workflow', request_id: targetRequestId,
    task_id: targetTaskId, branch: 'main', dispatch_scope: 'l4_main_only'
  };
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      relayDispatches++;
      const body = JSON.parse(String(init.body || '{}'));
      assert.equal(body.ref, 'main');
      assert.equal(body.inputs.target_workflow, 'test-project.yml');
      assert.equal(body.inputs.target_ref, 'main');
      const targetInputs = JSON.parse(body.inputs.target_inputs);
      assert.deepEqual(Object.keys(targetInputs).sort(), ['authorize_l4', 'ref', 'request_id', 'task_id']);
      assert.equal(targetInputs.ref, 'main');
      assert.equal(targetInputs.authorize_l4, 'yes');
      assert.equal(targetInputs.task_id, targetTaskId);
      assert.equal(targetInputs.request_id, targetRequestId);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: relayDispatches ? [{ id: 310, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success' }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/test-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: relayDispatches ? [{ id: 311, display_title: 'test-project · ' + targetRequestId, status: 'queued', conclusion: null, head_sha: 'd'.repeat(40) }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/310/jobs') || url.pathname.endsWith('/actions/runs/311/jobs')) {
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'test-project.yml', target_ref: 'main',
        target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: targetTaskId }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined);
    assert.equal(relayDispatches, 1);
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.target_run_id, 311);
    assert.equal(result.status, 'queued');
    assert.equal(result.target_run_pending, false, 'a correlated queued Target Run is not an uncorrelated pending dispatch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection reads only the allowlisted branch and returns normalized protection data', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname.endsWith('/branches/main') && !url.pathname.endsWith('/protection')) {
      return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/main/protection')) {
      return new Response(JSON.stringify({
        required_status_checks: { strict: true, contexts: ['L1/L2', 'L3'], checks: [{ context: 'L4', app_id: 123 }] },
        enforce_admins: { enabled: true },
        required_pull_request_reviews: { dismiss_stale_reviews: true, require_code_owner_reviews: true, required_approving_review_count: 2, require_last_push_approval: true },
        restrictions: { users: [{ login: 'owner' }], teams: [{ slug: 'maintainers' }], apps: [{ slug: 'ci-app' }] },
        required_linear_history: { enabled: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
        required_conversation_resolution: { enabled: true },
        lock_branch: { enabled: false },
        allow_fork_syncing: { enabled: false },
        required_signatures: { enabled: true }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.repository, context.repo);
    assert.equal(result.branch, 'main');
    assert.equal(result.protected, true);
    assert.deepEqual(result.required_status_checks.contexts, ['L1/L2', 'L3']);
    assert.equal(result.required_pull_request_reviews.required_approving_review_count, 2);
    assert.deepEqual(result.restrictions.teams, ['maintainers']);
    assert.equal(result.required_signatures, true);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(call => call.method === 'GET'), 'the tool must never perform writes');
    assert.ok(calls.every(call => call.authorization === 'Bearer installation-token-a'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp refuses main L4 when the signed Gateway dispatch scope is absent', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ workflow_runs: [] }), { status: 200 });
  };
  try {
    const targetContext = {
      ...context, operation: 'dispatch_workflow', request_id: 'mcp-' + 'b'.repeat(48),
      task_id: 'task-mcp-l4-scope-0002', branch: 'main'
    };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'test-project.yml', target_ref: 'main',
        target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: targetContext.task_id }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.equal(payload.error.message, 'l4_main_dispatch_scope_required');
    assert.equal(relayDispatches, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection distinguishes an existing unprotected branch from a missing branch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let protectionCalls = 0;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/branches/main/protection')) {
      protectionCalls++;
      return new Response(JSON.stringify({ message: 'Branch not protected' }), { status: 404 });
    }
    if (url.pathname.endsWith('/branches/main')) return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    if (url.pathname.endsWith('/branches/missing')) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    return new Response('{}', { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(JSON.parse(payload.result.content[0].text).protected, false);
    assert.equal(protectionCalls, 1);

    const missingContext = { ...internalContext, branch: 'missing' };
    const missing = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'missing' }
    }, signedHeaders(missingContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const missingPayload = await missing.json();
    assert.equal(missingPayload.error.message, 'branch_not_found');
    assert.equal(protectionCalls, 1, 'a missing branch must not query its protection endpoint');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection classifies missing Administration read permission separately', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/branches/main') && !url.pathname.endsWith('/protection')) {
      return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/main/protection')) {
      return new Response(JSON.stringify({ message: 'Resource not accessible by integration' }), { status: 403 });
    }
    return new Response('{}', { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'administration_read_permission_required');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection classifies invalid Installation Token without attempting a protection read', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 }); };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'installation_token_invalid_or_expired');
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('delete_branch uses GATEWAY_GITHUB_TOKEN, returns pre-delete SHA, and verifies absence', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  const sha = 'c'.repeat(40);
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname.endsWith('/branches/code%2Fremove-me') && method === 'GET' && calls.filter(x => x.path.endsWith('/branches/code%2Fremove-me')).length === 1) {
      return new Response(JSON.stringify({ commit: { sha }, protected: false }), { status: 200 });
    }
    if (url.pathname.endsWith('/repos/tianxin1300/openmanus-gateway') && method === 'GET') {
      return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/code%2Fremove-me/protection')) return new Response(JSON.stringify({ message: 'Branch not protected' }), { status: 404 });
    if (url.pathname.endsWith('/git/refs/heads/code/remove-me') && method === 'DELETE') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/branches/code%2Fremove-me') && method === 'GET') return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + url.pathname }), { status: 500 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'code/remove-me' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.head_sha_before, sha);
    assert.equal(result.deleted, true);
    assert.equal(result.verified_absent, true);
    assert.ok(calls.some(x => x.method === 'DELETE'));
    assert.ok(calls.every(x => x.authorization === 'Bearer gateway-token-secret'));
    assert.ok(!JSON.stringify(payload).includes('gateway-token-secret'));
  } finally { globalThis.fetch = originalFetch; }
});

test('delete_branch refuses the repository default branch even when its name is not main/master', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let deletes = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (url.pathname.endsWith('/branches/stable')) return new Response(JSON.stringify({ commit: { sha: 'd'.repeat(40) }, protected: false }), { status: 200 });
    if (url.pathname.endsWith('/repos/tianxin1300/openmanus-gateway')) return new Response(JSON.stringify({ default_branch: 'stable' }), { status: 200 });
    if (method === 'DELETE') { deletes++; return new Response(null, { status: 204 }); }
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'stable' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const payload = await response.json();
    assert.match(payload.error.message, /protected_default_branch_delete_forbidden/);
    assert.equal(deletes, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_token_permissions probes the Worker GATEWAY_GITHUB_TOKEN without disclosing it', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ path: url.pathname, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname === '/user') return new Response(JSON.stringify({ login: 'tianxin1300', id: 42, type: 'User', html_url: 'https://github.com/tianxin1300' }), { status: 200, headers: { 'x-oauth-scopes': 'repo,workflow' } });
    if (url.pathname === '/rate_limit') return new Response(JSON.stringify({ resources: { core: { limit: 5000, remaining: 4990 } } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({ full_name: 'tianxin1300/openmanus-gateway', permissions: { admin: true, push: true, pull: true }, default_branch: 'main', private: true }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_token_permissions', arguments: {}
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.identity.login, 'tianxin1300');
    assert.equal(result.repository.permissions.admin, true);
    assert.equal(result.repository.default_branch, 'main');
    assert.equal(result.repository.permissions_semantics, 'repository_role_not_token_scopes');
    assert.equal(result.token_scope_visibility, 'header_present');
    assert.equal(result.write_permission_verification, 'not_individually_verified_by_read_only_probe');
    assert.match(result.token_scope_note, /absent or empty headers do not mean no access/);
    assert.equal(result.token_value_returned, false);
    assert.deepEqual(calls.map(x => x.path).sort(), ['/rate_limit', '/repos/tianxin1300/openmanus-gateway', '/user'].sort());
    assert.ok(calls.every(x => x.authorization === 'Bearer gateway-token-secret'));
    assert.ok(!JSON.stringify(payload).includes('gateway-token-secret'));
  } finally { globalThis.fetch = originalFetch; }
});



test('get_token_permissions marks missing OAuth scope headers as unknown, not denied', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname === '/user') return new Response(JSON.stringify({ login: 'tianxin1300', id: 42, type: 'User' }), { status: 200 });
    if (url.pathname === '/rate_limit') return new Response(JSON.stringify({ resources: { core: { limit: 5000, remaining: 4990 } } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({
      full_name: 'tianxin1300/openmanus-gateway', permissions: { admin: true, push: true, pull: true }, default_branch: 'main'
    }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_token_permissions', arguments: {}
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.token_scopes, null);
    assert.equal(result.token_scope_visibility, 'header_absent');
    assert.equal(result.repository.permissions.admin, true);
    assert.equal(result.repository.permissions_semantics, 'repository_role_not_token_scopes');
    assert.equal(result.write_permission_verification, 'not_individually_verified_by_read_only_probe');
    assert.equal(result.token_value_returned, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('all generic GitHub tool routes map to their intended REST endpoint and HTTP method', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const repoPath = '/repos/tianxin1300/openmanus-gateway';
  const cases = [
    ['get_repo', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath],
    ['list_repos', {}, 'GET', '/users/tianxin1300/repos'],
    ['search_code', { query: 'needle', repo: 'tianxin1300/openmanus-gateway' }, 'GET', '/search/code'],
    ['search_repos', { query: 'needle' }, 'GET', '/search/repositories'],
    ['list_branches', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/branches'],
    ['get_branch', { repo: 'tianxin1300/openmanus-gateway', branch: 'feature' }, 'GET', repoPath + '/branches/feature'],
    ['create_branch', { repo: 'tianxin1300/openmanus-gateway', branch: 'feature-new', base_ref: 'main' }, 'POST', repoPath + '/git/refs'],
    ['list_commits', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/commits'],
    ['get_commit', { repo: 'tianxin1300/openmanus-gateway', ref: 'abc1234' }, 'GET', repoPath + '/commits/abc1234'],
    ['compare_commits', { repo: 'tianxin1300/openmanus-gateway', base: 'main', head: 'feature' }, 'GET', repoPath + '/compare/main...feature'],
    ['create_file', { repo: 'tianxin1300/openmanus-gateway', path: 'docs/new.txt', content: 'hello', branch: 'feature' }, 'PUT', repoPath + '/contents/docs/new.txt'],
    ['delete_file', { repo: 'tianxin1300/openmanus-gateway', path: 'docs/old.txt', branch: 'feature' }, 'DELETE', repoPath + '/contents/docs/old.txt'],
    ['list_directory', { repo: 'tianxin1300/openmanus-gateway', path: 'docs' }, 'GET', repoPath + '/contents/docs'],
    ['list_prs', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/pulls'],
    ['get_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12'],
    ['create_pr', { repo: 'tianxin1300/openmanus-gateway', title: 't', head: 'feature', base: 'main' }, 'POST', repoPath + '/pulls'],
    ['update_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, title: 't2' }, 'PATCH', repoPath + '/pulls/12'],
    ['close_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'PATCH', repoPath + '/pulls/12'],
    ['merge_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'PUT', repoPath + '/pulls/12/merge'],
    ['list_pr_files', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12/files'],
    ['list_pr_reviews', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12/reviews'],
    ['create_pr_review', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, event: 'COMMENT' }, 'POST', repoPath + '/pulls/12/reviews'],
    ['add_pr_comment', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, comment: 'hello' }, 'POST', repoPath + '/issues/12/comments'],
    ['list_issues', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/issues'],
    ['get_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13 }, 'GET', repoPath + '/issues/13'],
    ['create_issue', { repo: 'tianxin1300/openmanus-gateway', title: 'issue' }, 'POST', repoPath + '/issues'],
    ['update_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13, title: 'updated' }, 'PATCH', repoPath + '/issues/13'],
    ['close_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13 }, 'PATCH', repoPath + '/issues/13'],
    ['add_issue_comment', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13, comment: 'hello' }, 'POST', repoPath + '/issues/13/comments'],
    ['list_workflows', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/actions/workflows'],
    ['list_runs', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/actions/runs'],
    ['get_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'GET', repoPath + '/actions/runs/123'],
    ['list_run_jobs', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'GET', repoPath + '/actions/runs/123/jobs'],
    ['get_job_logs', { repo: 'tianxin1300/openmanus-gateway', job_id: 456 }, 'GET', repoPath + '/actions/jobs/456/logs'],
    ['cancel_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'POST', repoPath + '/actions/runs/123/cancel'],
    ['rerun_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'POST', repoPath + '/actions/runs/123/rerun'],
    ['list_releases', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/releases'],
    ['get_release', { repo: 'tianxin1300/openmanus-gateway', release_id: 14 }, 'GET', repoPath + '/releases/14'],
    ['list_tags', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/tags'],
    ['get_rate_limit', {}, 'GET', '/rate_limit']
  ];
  for (const [name, args, expectedMethod, expectedPath] of cases) {
    const calls = [];
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      const method = String(init.method || 'GET').toUpperCase();
      calls.push({ path: url.pathname, method });
      if (url.pathname === repoPath + '/branches/feature/protection') return new Response('{}', { status: 404 });
      if (url.pathname === repoPath + '/branches/feature' || url.pathname === repoPath + '/branches/main') {
        return new Response(JSON.stringify({ commit: { sha: 'a'.repeat(40) }, protected: false }), { status: 200 });
      }
      if (url.pathname === repoPath && method === 'GET') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
      if (url.pathname === repoPath + '/contents/docs/new.txt' && method === 'GET') return new Response('{}', { status: 404 });
      if (url.pathname === repoPath + '/contents/docs/old.txt' && method === 'GET') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 200 });
      if (url.pathname === repoPath + '/actions/jobs/456/logs') return new Response('log output', { status: 200 });
      const data = { sha: 'c'.repeat(40), ref: 'refs/heads/feature-new', object: { sha: 'c'.repeat(40) }, commit: { sha: 'c'.repeat(40) }, content: { html_url: 'https://github.com/tianxin1300/openmanus-gateway/blob/feature/file' } };
      if (url.pathname === repoPath + '/issues' && method === 'GET') return new Response('[]', { status: 200 });
      return new Response(JSON.stringify(data), { status: method === 'POST' && url.pathname === repoPath + '/git/refs' ? 201 : 200 });
    };
    try {
      const response = await worker.fetch(rpc('tools/call', { name, arguments: args }, { Authorization: 'Bearer ' + secret }), {
        MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
      }, {});
      const payload = await response.json();
      assert.equal(payload.error, undefined, name + ': ' + JSON.stringify(payload));
      assert.ok(calls.some(call => call.method === expectedMethod && call.path === expectedPath), name + ' expected ' + expectedMethod + ' ' + expectedPath + ', got ' + JSON.stringify(calls));
    } catch (error) {
      throw new Error(name + ' route contract failed: ' + error.message);
    }
  }
  globalThis.fetch = originalFetch;
});


test('delete_branch fails closed for protected and missing branches and rejects another repository', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let deleteCalls = 0;
  let calls = 0;
  globalThis.fetch = async (input, init = {}) => {
    calls++;
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (method === 'DELETE') { deleteCalls++; return new Response(null, { status: 204 }); }
    if (url.pathname.endsWith('/branches/protected')) return new Response(JSON.stringify({ commit: { sha: 'e'.repeat(40) }, protected: true }), { status: 200 });
    if (url.pathname.endsWith('/branches/missing')) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    for (const branchName of ['protected', 'missing']) {
      const response = await worker.fetch(rpc('tools/call', {
        name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: branchName }
      }, { Authorization: 'Bearer ' + secret }), {
        MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
      }, {});
      const payload = await response.json();
      assert.ok(payload.error, branchName + ' must not be reported as deleted');
    }
    const beforeScopeCheck = calls;
    const outside = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/another-repo', branch: 'feature' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const outsidePayload = await outside.json();
    assert.match(outsidePayload.error.message, /delete_branch_repository_must_be_tianxin1300_openmanus_gateway/);
    assert.equal(calls, beforeScopeCheck, 'out-of-scope repository must be rejected before GitHub API access');
    assert.equal(deleteCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});


test('delete_branch verifies ownership, protection, pre-delete SHA, and post-delete absence', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let branchReads = 0;
  let deleteCalls = 0;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') {
      return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/branches/feature%2Fsafe-delete/protection') {
      return new Response('{}', { status: 404 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/branches/feature%2Fsafe-delete') {
      branchReads++;
      if (branchReads === 1) return new Response(JSON.stringify({
        commit: { sha: 'e'.repeat(40) }, protected: false
      }), { status: 200 });
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/git/refs/heads/feature/safe-delete' && method === 'DELETE') {
      deleteCalls++;
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'feature/safe-delete' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.deleted, true);
    assert.equal(result.head_sha_before, 'e'.repeat(40));
    assert.equal(result.verified_absent, true);
    assert.equal(deleteCalls, 1);
    assert.equal(branchReads, 2);
  } finally { globalThis.fetch = originalFetch; }
});
);
  assert.match(updateFile.description, /Gateway task authorization/);
  assert.match(dispatch.description, /Gateway creates task_id and request_id/);
  assert.deepEqual(branchProtection.inputSchema.required, ['repo', 'branch']);
  assert.deepEqual(Object.keys(branchProtection.inputSchema.properties), ['repo', 'branch']);
});
test('my-github-mcp get_task_status works with service auth alone via GATEWAY Service Binding and zero global fetch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const taskId = 'task-151144c0-785a-489f-afca-54aa1f156632';
  const expected = {
    ok: true, found: true, task_id: taskId, repo: 'tianxin1300/openmanus-gateway',
    status: 'success', conclusion: 'success', target_status: 'completed',
    log_sequence: 4, gateway_received_count: 4, uploader_confirmed_count: 3,
    last_success_sequence: 3, stream_complete_received: true
  };
  let serviceRequestVerified = false;
  globalThis.fetch = async (input) => {
    throw new Error('Unexpected global fetch for get_task_status: ' + String(input));
  };
  const gatewayBinding = {
    async fetch(req) {
      assert.equal(req.url, 'https://gateway.internal/api/internal/mcp/task-status');
      assert.equal(req.method.toUpperCase(), 'POST');
      assert.equal(req.redirect, 'error');
      assert.equal(req.headers.get('Authorization'), 'Bearer ' + secret);
      const payload = req.headers.get('X-Openmanus-Context');
      const signature = req.headers.get('X-Openmanus-Signature');
      assert.ok(payload && signature);
      assert.equal(signature, createHmac('sha256', secret).update(payload).digest('base64url'));
      const serviceContext = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      assert.equal(serviceContext.iss, 'my-github-mcp');
      assert.equal(serviceContext.aud, 'openmanus-gateway-task-status');
      assert.equal(serviceContext.scope, 'task.status.read');
      assert.equal(Object.prototype.hasOwnProperty.call(serviceContext, 'owner_user'), false);
      assert.equal(serviceContext.repo, 'tianxin1300/openmanus-gateway');
      assert.equal(serviceContext.task_id, taskId);
      assert.equal(serviceContext.method, 'POST');
      assert.equal(serviceContext.path, '/api/internal/mcp/task-status');
      assert.ok(serviceContext.exp > serviceContext.iat);
      assert.equal((await req.json()).task_id, taskId);
      serviceRequestVerified = true;
      return new Response(JSON.stringify(expected), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_task_status', arguments: { task_id: taskId }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(serviceRequestVerified, true);
    assert.deepEqual(JSON.parse(payload.result.content[0].text), expected);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp dispatch correlates the target workflow Run separately from the Relay Run', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-target-run-0001';
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: targetRequestId, branch: 'main' };
  let targetDispatchInputs = null;
  let relayDispatchInputs = null;
  let dispatched = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      const body = JSON.parse(String(init.body || '{}'));
      relayDispatchInputs = body.inputs;
      targetDispatchInputs = JSON.parse(body.inputs.target_inputs);
      dispatched = true;
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: dispatched ? [{
        id: 200, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success'
      }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/verify-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{
        id: 201, display_title: 'verify-project · ' + targetRequestId, status: 'in_progress',
        conclusion: null, head_sha: 'd'.repeat(40), html_url: 'https://github.com/tianxin1300/openmanus-gateway/actions/runs/201'
      }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/200/jobs') || url.pathname.endsWith('/actions/runs/201/jobs')) {
      return new Response(JSON.stringify({ jobs: [{
        id: 300, name: 'verify', status: 'in_progress', conclusion: null,
        steps: [{ name: 'npm test', status: 'in_progress', conclusion: null }]
      }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'verify-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    const resultText = payload.result.content[0].text;
    const result = JSON.parse(resultText);
    assert.equal(relayDispatchInputs.request_id, targetContext.request_id, 'Relay workflow_dispatch uses the signed server request_id');
    assert.equal(targetDispatchInputs.request_id, relayDispatchInputs.request_id, 'target workflow receives the exact same request_id as Relay');
    assert.equal(result.relay_run_id, 200);
    assert.equal(result.target_run_id, 201);
    assert.equal(result.status, 'in_progress');
    assert.equal(result.evidence_valid, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp rejects a caller target request_id that differs from the signed server request_id', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: 'mcp-canonical-request-0001', branch: 'main' };
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'verify-project.yml',
        target_ref: 'main',
        target_inputs: { ref: 'main', request_id: 'mcp-caller-supplied-different-0001' }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.equal(payload.error.message, 'request_id_mismatch');
    assert.equal(relayDispatches, 0, 'mismatched IDs must be rejected before Relay dispatch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp never treats Relay success as target workflow success when Target Run is missing', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-target-missing-0001';
  const targetContext = { ...context, operation: 'dispatch_workflow', request_id: targetRequestId, branch: 'main' };
  let dispatched = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      dispatched = true;
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: dispatched ? [{
        id: 210, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success'
      }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/verify-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/210/jobs')) {
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'verify-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.relay_run_id, 210);
    assert.equal(result.target_run_id, null);
    assert.equal(result.target_run_pending, true);
    assert.equal(result.status, 'queued');
    assert.equal(result.conclusion, null);
    assert.equal(result.evidence_valid, false);
    assert.equal(result.evidence_error, 'target_run_not_correlated');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp direct Bearer reads use the server-side GATEWAY_GITHUB_TOKEN without Gateway installation binding', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    githubCalls++;
    const url = new URL(String(input));
    assert.equal(url.pathname, '/repos/' + context.repo + '/contents/README.md');
    assert.equal(url.searchParams.get('ref'), 'main');
    assert.equal(new Headers(init.headers || {}).get('Authorization'), 'Bearer gateway-github-token');
    assert.equal(new Headers(init.headers || {}).get('Accept'), 'application/vnd.github.raw');
    assert.equal(init.redirect, 'manual');
    return new Response('# direct bearer read', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'README.md' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token'
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.result.content[0].text, '# direct bearer read');
    assert.equal(githubCalls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_file reads files larger than 1 MB through the GitHub raw media type', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const largeContent = '/* large-file-fixture */\\n' + 'x'.repeat(1024 * 1024 + 257);
  let calls = 0;
  globalThis.fetch = async (input, init = {}) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.pathname, '/repos/' + context.repo + '/contents/worker.js');
    assert.equal(url.searchParams.get('ref'), 'main');
    assert.equal(new Headers(init.headers || {}).get('Accept'), 'application/vnd.github.raw');
    assert.equal(init.redirect, 'manual');
    assert.equal(new Headers(init.headers || {}).get('Authorization'), 'Bearer gateway-github-token');
    return new Response(largeContent, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'worker.js' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token'
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined);
    assert.equal(payload.result.content[0].text.length, largeContent.length);
    assert.equal(payload.result.content[0].text, largeContent);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer reads fail closed when GATEWAY_GITHUB_TOKEN is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async () => { githubCalls++; throw new Error('unexpected GitHub call'); };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file', arguments: { repo: context.repo, path: 'README.md' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32001);
    assert.equal(payload.error.message, 'direct_bearer_github_token_unavailable');
    assert.equal(githubCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer path blocks main writes, merge operations and sensitive paths before GitHub writes', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async () => { githubCalls++; return new Response('{}', { status: 200 }); };
  try {
    const cases = [
      { name: 'update_file', arguments: { repo: context.repo, path: 'README.md', branch: 'main', content: 'no' }, expected: 'direct_main_write_forbidden' },
      { name: 'dispatch_workflow', arguments: { target_workflow: 'workbench-github-write.yml', target_ref: 'main',
        target_inputs: { operation: 'merge_pr', branch: 'main' } }, expected: 'merge_operations_forbidden' },
      { name: 'get_file', arguments: { repo: context.repo, path: 'secrets.json' }, expected: 'repository_or_path_not_allowed' }
    ];
    for (const item of cases) {
      const response = await worker.fetch(rpc('tools/call', { name: item.name, arguments: item.arguments }, {
        Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'
      }), { MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token' }, {});
      const payload = await response.json();
      assert.equal(payload.error.message, item.expected);
    }
    assert.equal(githubCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer dispatch_workflow uses the private Gateway external MCP bridge and returns task correlation', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let bridgeRequest = null;
  let bridgeCalls = 0;
  globalThis.fetch = async () => { throw new Error('public global fetch must not be used for Gateway dispatch'); };
  const gateway = {
    fetch: async request => {
      bridgeCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/external/mcp');
      assert.equal(request.method, 'POST');
      assert.equal(request.redirect, 'error');
      assert.equal(request.headers.get('Authorization'), 'Bearer ' + secret);
      bridgeRequest = await request.json();
      return new Response(JSON.stringify({
        jsonrpc: '2.0', id: bridgeRequest.id,
        result: { content: [{ type: 'text', text: 'dispatch accepted' }], structuredContent: {
          task_id: 'task-bridge-12345678', request_id: 'mcp-' + 'a'.repeat(48)
        } }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: { target_workflow: 'test-project.yml', target_ref: 'code/connector-test', target_inputs: { ref: 'code/connector-test', authorize_l4: 'no' } }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY: gateway
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    assert.equal(bridgeCalls, 1);
    assert.equal(bridgeRequest.method, 'tools/call');
    assert.equal(bridgeRequest.params.name, 'dispatch_workflow');
    assert.deepEqual(bridgeRequest.params.arguments, {
      target_workflow: 'test-project.yml', target_ref: 'code/connector-test',
      target_inputs: { ref: 'code/connector-test', authorize_l4: 'no' }
    });
    assert.equal(payload.result.structuredContent.task_id, 'task-bridge-12345678');
    assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'a'.repeat(48));
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer update_file uses the private Gateway task bridge, not a human-token Relay dispatch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let bridgeRequest = null;
  let bridgeCalls = 0;
  globalThis.fetch = async () => { throw new Error('public global fetch must not be used for task-bound writes'); };
  const gateway = {
    fetch: async request => {
      bridgeCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/external/mcp');
      assert.equal(request.method, 'POST');
      assert.equal(request.headers.get('Authorization'), 'Bearer ' + secret);
      bridgeRequest = await request.json();
      return new Response(JSON.stringify({
        jsonrpc: '2.0', id: bridgeRequest.id,
        result: { content: [{ type: 'text', text: 'Update committed: ' + 'd'.repeat(40) }], structuredContent: {
          task_id: 'task-bridge-87654321', request_id: 'mcp-' + 'b'.repeat(48)
        } }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated', message: 'test update' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY: gateway
    }, {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    assert.equal(bridgeCalls, 1);
    assert.equal(bridgeRequest.params.name, 'update_file');
    assert.deepEqual(bridgeRequest.params.arguments, {
      repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated', message: 'test update'
    });
    assert.equal(payload.result.structuredContent.task_id, 'task-bridge-87654321');
    assert.equal(payload.result.structuredContent.request_id, 'mcp-' + 'b'.repeat(48));
  } finally { globalThis.fetch = originalFetch; }
});

test('direct Bearer update_file fails closed when the Gateway Service Binding is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('global fetch fallback forbidden'); };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'worker.js', branch: 'code/connector-test', content: 'updated' }
    }, { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }), {
      MCP_DISPATCH_TOKEN: secret
    }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32001);
    assert.match(payload.error.message, /external_mcp_gateway_binding_unavailable/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('Gateway direct-access token broker is HMAC-bound and uses the configured AGENT_USER Installation', () => {
  const gateway = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');
  assert.match(gateway, /codeMcpVerifyDirectAccessContext/);
  assert.match(gateway, /openmanus-gateway-mcp-direct-access/);
  assert.match(gateway, /githubAppAccess\(env, user, service\.repo\)/);
  assert.match(gateway, /installation_token: access\.token/);
  assert.match(gateway, /codeMcpVerifyTaskStatusContext/);
  assert.match(gateway, /codeMcpVerifyL4DispatchContext/);
});

test('my-github-mcp update_file uses Installation Token and the original Relay, never Contents PUT', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization'), body: init.body ? JSON.parse(init.body) : null });
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      const dispatched = calls.some(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST');
      const workflow_runs = dispatched ? [{ id: 10, display_title: 'Dispatch relay · ' + requestId, html_url: 'https://github.com/actions/runs/10', status: 'completed', conclusion: 'success' }] : [];
      return new Response(JSON.stringify({ workflow_runs }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/workbench-github-write.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 11, display_title: 'Workbench Git write · ' + requestId, html_url: 'https://github.com/actions/runs/11', status: 'completed', conclusion: 'success', head_sha: 'c'.repeat(40) }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/11/jobs')) {
      return new Response(JSON.stringify({ jobs: [{ id: 111, name: 'Execute one authorized Workbench Git operation', status: 'completed', conclusion: 'success', steps: [{ name: 'Validate request', status: 'completed', conclusion: 'success' }] }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/11/artifacts')) {
      return new Response(JSON.stringify({ artifacts: [{ id: 99, name: 'workbench-result-' + requestId, expired: false }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/artifacts/99/zip')) {
      const zip = storedZip({
        'workbench-result.json': JSON.stringify({ request_id: requestId, operation: 'update_file', branch: context.branch, commit_sha: 'd'.repeat(40), changed_paths: ['README.md'] }),
        'workbench-run.log': 'validated task scope\\nRESULT_COMMIT_SHA=' + 'd'.repeat(40) + '\\nRESULT_REQUEST_ID=' + requestId + '\\n'
      });
      return new Response(zip, { status: 200, headers: { 'Content-Type': 'application/zip' } });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch, content: 'new content', message: 'test update' }
    }), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    assert.equal(payload.result.content[0].text, 'Update committed: ' + 'd'.repeat(40));
    assert.match(payload.result.content[1].text, /RESULT_COMMIT_SHA=/);
    assert.match(payload.result.content[2].text, /"target_run_id":11/);
    assert.match(payload.result.content[2].text, /"id":111/);
    assert.match(payload.result.content[2].text, /"jobs_available":true/);
    assert.match(payload.result.content[2].text, /"relay_jobs_available":false/);
    assert.equal(calls.filter(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST').length, 1);
    const relayDispatch = calls.find(call => call.path.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && call.method === 'POST');
    assert.equal(relayDispatch.body.inputs.request_id, requestId, 'Relay and target must share the signed request_id');
    assert.ok(calls.every(call => call.authorization === 'Bearer installation-token-a'));
    assert.equal(calls.some(call => call.path.includes('/contents/') && call.method === 'PUT'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('my-github-mcp source uses GATEWAY_GITHUB_TOKEN for direct Bearer access while preserving signed Gateway contexts', () => {
  const source = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  assert.match(source, /env\.GATEWAY_GITHUB_TOKEN/);
  assert.match(source, /direct_bearer_github_token_unavailable/);
  const directContext = source.slice(source.indexOf('async function directBearerContext'), source.indexOf('async function prepareDirectBearerContext'));
  assert.doesNotMatch(directContext, /installation_id|AGENT_USER|GATEWAY\.fetch/);
  assert.doesNotMatch(source, /api\/internal\/mcp\/direct-access/);
  assert.match(source, /env\.MCP_DISPATCH_TOKEN/);
  assert.match(source, /verifyContext\(request, env\)/);
  assert.match(source, /workbench-github-write\.yml/);
  assert.match(source, /X-Openmanus-Signature/);
  assert.doesNotMatch(source, /method:\s*["']PUT["'][\s\S]{0,300}\/contents\//);
});

test('my-github-mcp get_file denies reads when the signed task Manifest has no allowed paths', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), method: init.method || 'GET' });
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const emptyScope = { ...context, operation: 'get_file', allowed_paths: [] };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch }
    }, signedHeaders(emptyScope)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.match(payload.error.message, /path_outside_task_manifest/);
    assert.equal(calls.length, 0, 'denied read must not issue a GitHub API request');
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('my-github-mcp does not report Workbench write success when target job evidence is unavailable', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const pendingRequestId = requestId + '-missing-jobs';
  const pendingContext = { ...context, request_id: pendingRequestId };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 20, display_title: 'Dispatch relay · ' + pendingRequestId, status: 'completed', conclusion: 'success' }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/workbench-github-write.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: [{ id: 21, display_title: 'Workbench Git write · ' + pendingRequestId, status: 'completed', conclusion: 'success', head_sha: 'c'.repeat(40) }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/21/jobs')) {
      return new Response(JSON.stringify({ message: 'forbidden' }), { status: 403 });
    }
    if (url.pathname.endsWith('/actions/runs/21/artifacts')) {
      return new Response(JSON.stringify({ artifacts: [{ id: 101, name: 'workbench-result-' + pendingRequestId, expired: false }] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/artifacts/101/zip')) {
      const zip = storedZip({
        'workbench-result.json': JSON.stringify({ request_id: pendingRequestId, operation: 'update_file', branch: context.branch, commit_sha: 'e'.repeat(40), changed_paths: ['README.md'] }),
        'workbench-run.log': 'RESULT_COMMIT_SHA=' + 'e'.repeat(40) + '\\nRESULT_REQUEST_ID=' + pendingRequestId + '\\n'
      });
      return new Response(zip, { status: 200, headers: { 'Content-Type': 'application/zip' } });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'update_file',
      arguments: { repo: context.repo, path: 'README.md', branch: context.branch, content: 'new content', message: 'test update' }
    }, signedHeaders(pendingContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    assert.match(payload.result.content[0].text, /^Update pending:/);
    assert.match(payload.result.content[0].text, /target_jobs_missing_or_not_successful|jobs_lookup_failed_http_403/);
    assert.doesNotMatch(payload.result.content[0].text, /^Update committed:/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('Relay accepts an allowlisted verification workflow with its exact input schema', () => {
  const result = runRelayValidation();
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('Relay rejects unlisted workflow names, unsafe refs, and unexpected workflow inputs', () => {
  const unknown = runRelayValidation({ MANUAL_WORKFLOW: 'arbitrary-script.yml' });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /outside the test\/preview\/E2E\/verification allowlist/);

  const unsafeRef = runRelayValidation({ MANUAL_REF: '../main', MANUAL_INPUTS: JSON.stringify({ ref: '../main' }) });
  assert.notEqual(unsafeRef.status, 0);
  assert.match(unsafeRef.stderr, /Invalid target ref/);

  const extraInput = runRelayValidation({ MANUAL_INPUTS: JSON.stringify({ ref: 'main', arbitrary_command: 'echo unsafe' }) });
  assert.notEqual(extraInput.status, 0);
  assert.match(extraInput.stderr, /verify-project requires only ref\/request_id and matching ref/);
});

test('Relay rejects the retired Worker production deployment workflow', () => {
  const result = runRelayValidation({
    MANUAL_WORKFLOW: 'deploy-worker.yml',
    MANUAL_INPUTS: JSON.stringify({ ref: 'main', request_id: 'agentos-main-test-0001' })
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Workflow filename is outside the test\/preview\/E2E\/verification allowlist/);
});

test('Relay rejects Workbench writes from human actors and the public PR-comment route', () => {
  const requestId = 'mcp-' + 'a'.repeat(48);
  const inputs = {
    request_id: requestId, operation: 'update_file', repo: 'tianxin1300/openmanus-gateway',
    branch: 'code/relay-test', base_ref: 'main', expected_head_sha: 'a'.repeat(40),
    allowed_paths_json: JSON.stringify(['README.md']), path: 'README.md',
    content_b64: 'bmV3', expected_blob_sha: 'b'.repeat(40), message: 'negative validation'
  };
  const human = runRelayValidation({
    MANUAL_WORKFLOW: 'workbench-github-write.yml',
    MANUAL_INPUTS: JSON.stringify(inputs),
    MANUAL_REQUEST_ID: requestId,
    TRIGGER_ACTOR: 'tianxin1300'
  });
  assert.notEqual(human.status, 0);
  assert.match(human.stderr, /require the OpenManus GitHub App Installation identity/);

  const publicComment = runRelayValidation({
    EVENT_NAME: 'issue_comment',
    COMMENT_NUMBER: '77',
    COMMENT_IS_PULL_REQUEST: 'true',
    COMMENT_ASSOCIATION: 'OWNER',
    COMMENT_BODY: '/dispatch ' + JSON.stringify({ workflow: 'workbench-github-write.yml', ref: 'main', inputs }),
    TRIGGER_ACTOR: 'openmanus-gateway-app[bot]'
  });
  assert.notEqual(publicComment.status, 0);
  assert.match(publicComment.stderr, /cannot be dispatched through the public PR comment relay/);
});

test('Workbench Git writes forward the immutable task id to the Runner workflow', () => {
  const connector = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  const start = connector.indexOf('const targetInputs = {', connector.indexOf('if (name === "update_file")'));
  const end = connector.indexOf('};', start);
  assert.ok(start >= 0 && end > start, 'update_file target input object exists');
  assert.match(connector.slice(start, end), /task_id: context\.task_id/);
});

test('Workbench write workflows reject public PR-comment and direct human dispatch paths', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  const write = fs.readFileSync(path.join(__dirname, '../.github/workflows/workbench-github-write.yml'), 'utf8');
  const writeValidator = fs.readFileSync(path.join(__dirname, '../scripts/workbench-github-write-validate.py'), 'utf8');
  const runnerLogScript = fs.readFileSync(path.join(__dirname, '../scripts/runner-log-stream.py'), 'utf8');
  assert.match(relay, /TRIGGER_ACTOR:\s*\$\{\{\s*github\.actor\s*\}\}/);
  assert.match(relay, /EVENT_NAME.*workflow_dispatch/);
  assert.match(relay, /Workbench writes cannot be dispatched through the public PR comment relay/);
  assert.match(relay, /TRIGGER_ACTOR.*openmanus-gateway-app\[bot\]/);
  assert.match(relay, /mcp-\[0-9a-f\]\{48\}/);
  assert.match(write, /TRIGGER_ACTOR:\s*\$\{\{\s*github\.actor\s*\}\}/);
  assert.match(writeValidator, /v\["TRIGGER_ACTOR"\] != "github-actions\[bot\]"/);
  assert.match(writeValidator, /mcp-\[0-9a-f\]\{48\}/);
  assert.match(relay, /"patch_file"/);
  assert.match(relay, /"delete_branch"/);
  assert.match(relay, /expected_branch_sha/);
  assert.match(write, /PATCH_B64/);
  assert.match(write, /git apply --check/);
  assert.match(writeValidator, /diff_paths != \[\(path, path\)\]/);
  assert.match(writeValidator, /"delete_branch"/);
  assert.match(write, /ACTUAL_BRANCH/);
  assert.match(write, /EXPECTED_BRANCH_SHA/);
  assert.match(write, /id-token:\s*write/);
  assert.match(write, /python3 scripts\/workbench-github-write-validate\.py/);
  assert.match(write, /python3 scripts\/runner-log-stream\.py/);
  assert.match(runnerLogScript, /ACTIONS_ID_TOKEN_REQUEST_TOKEN/);
  assert.match(runnerLogScript, /openmanus-runner-log-v1/);
  const mcpWorker = fs.readFileSync(path.join(__dirname, '../integrations/my-github-mcp/worker.js'), 'utf8');
  assert.match(mcpWorker, /workbench_expected_branch_sha_mismatch/);
});

test('my-github-mcp accepts only the exact unsigned-at-tool-layer main L4 request through its signed Gateway service binding', async () => {
  const worker = await workerPromise;
  let gatewayCalls = 0;
  const gatewayBinding = {
    fetch: async request => {
      gatewayCalls++;
      assert.equal(request.url, 'https://gateway.internal/api/internal/mcp/l4-dispatch');
      assert.equal(request.method, 'POST');
      assert.equal(request.redirect, 'manual', 'the service adapter must never follow Gateway redirects');
      const headers = request.headers;
      assert.equal(headers.get('Authorization'), 'Bearer ' + secret);
      const payload = headers.get('X-Openmanus-Context');
      const signature = headers.get('X-Openmanus-Signature');
      assert.ok(payload && signature, 'Gateway service request must carry a signed context');
      assert.equal(createHmac('sha256', secret).update(payload).digest('base64url'), signature);
      const serviceContext = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      assert.equal(serviceContext.iss, 'my-github-mcp');
      assert.equal(serviceContext.aud, 'openmanus-gateway-l4-dispatch');
      assert.equal(serviceContext.scope, 'workflow.dispatch.l4');
      assert.equal(serviceContext.method, 'POST');
      assert.equal(serviceContext.path, '/api/internal/mcp/l4-dispatch');
      assert.equal(serviceContext.repo, 'tianxin1300/openmanus-gateway');
      assert.match(serviceContext.task_id, /^task-l4-[0-9a-f-]{36}$/);
      assert.match(serviceContext.request_id, /^mcp-[0-9a-f]{48}$/);
      const body = await request.clone().json();
      assert.deepEqual(Object.keys(body).sort(), ['request_id', 'task_id']);
      assert.equal(body.task_id, serviceContext.task_id);
      assert.equal(body.request_id, serviceContext.request_id);
      return new Response(JSON.stringify({
        ok: true, task_id: body.task_id, request_id: body.request_id,
        workflow: 'test-project.yml', ref: 'main', authorize_l4: 'yes',
        dispatch: { status: 'queued', target_run_pending: true }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
  const payload = await response.json();
  assert.equal(response.status, 200);
  const result = JSON.parse(payload.result.content[0].text);
  assert.equal(result.ok, true);
  assert.equal(result.workflow, 'test-project.yml');
  assert.equal(result.ref, 'main');
  assert.equal(result.authorize_l4, 'yes');
  assert.equal(gatewayCalls, 1);
});

test('my-github-mcp does not follow redirects returned by the Gateway service binding', async () => {
  const worker = await workerPromise;
  let calls = 0;
  const gatewayBinding = {
    fetch: async request => {
      calls++;
      assert.equal(request.url, 'https://gateway.internal/api/internal/mcp/l4-dispatch');
      assert.equal(request.redirect, 'manual');
      return new Response('redirect not followed', {
        status: 302,
        headers: { Location: 'https://attacker.invalid/collect' }
      });
    }
  };
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret, GATEWAY: gatewayBinding }, {});
  const payload = await response.json();
  assert.equal(payload.error.code, -32000);
  assert.match(payload.error.message, /l4_dispatch_failed_http_302/);
  assert.equal(calls, 1, 'a redirect response must not trigger a second request');
});

test('my-github-mcp fails closed when the Gateway service binding is unavailable', async () => {
  const worker = await workerPromise;
  const response = await worker.fetch(rpc('tools/call', {
    name: 'dispatch_workflow',
    arguments: {
      target_workflow: 'test-project.yml',
      target_ref: 'main',
      target_inputs: { ref: 'main', authorize_l4: 'yes' }
    }
  }, {
    Authorization: 'Bearer ' + secret,
    'Content-Type': 'application/json'
  }), { MCP_DISPATCH_TOKEN: secret }, {});
  const payload = await response.json();
  assert.equal(payload.error.code, -32000);
  assert.equal(payload.error.message, 'l4_dispatch_gateway_binding_unavailable');
});

test('my-github-mcp rejects broader or modified main L4 requests before Relay dispatch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/git/ref/heads/main')) return new Response(JSON.stringify({ ref: 'refs/heads/main', object: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.pathname.endsWith('/git/ref/tags/main')) return new Response('{}', { status: 404 });
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ workflow_runs: [], jobs: [] }), { status: 200 });
  };
  const invalid = [
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main', authorize_l4: 'no' } },
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: 'task-caller-controlled-1234', extra: 'no' } },
    { target_workflow: 'test-project.yml', target_ref: 'main', target_inputs: { ref: 'main' } }
  ];
  try {
    for (const args of invalid) {
      const response = await worker.fetch(rpc('tools/call', { name: 'dispatch_workflow', arguments: args }, {
        Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'
      }), { MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-github-token' }, {});
      const payload = await response.json();
      assert.equal(payload.error.code, -32000);
      assert.equal(payload.error.message, 'l4_main_dispatch_scope_required');
    }
    assert.equal(relayDispatches, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_branch_protection requires a signed internal read-only context and exact branch scope', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 200 }); };
  try {
    const unsignedForTool = { ...context, operation: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(unsignedForTool)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'internal_branch_protection_read_only_context_required');
    assert.equal(calls, 0);

    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const mismatch = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'develop' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const mismatchPayload = await mismatch.json();
    assert.equal(mismatchPayload.error.message, 'branch_outside_signed_context');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp accepts main L4 only with the explicit Gateway dispatch scope', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const targetRequestId = 'mcp-' + 'a'.repeat(48);
  const targetTaskId = 'task-mcp-l4-scope-0001';
  const targetContext = {
    ...context, operation: 'dispatch_workflow', request_id: targetRequestId,
    task_id: targetTaskId, branch: 'main', dispatch_scope: 'l4_main_only'
  };
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches') && method === 'POST') {
      relayDispatches++;
      const body = JSON.parse(String(init.body || '{}'));
      assert.equal(body.ref, 'main');
      assert.equal(body.inputs.target_workflow, 'test-project.yml');
      assert.equal(body.inputs.target_ref, 'main');
      const targetInputs = JSON.parse(body.inputs.target_inputs);
      assert.deepEqual(Object.keys(targetInputs).sort(), ['authorize_l4', 'ref', 'request_id', 'task_id']);
      assert.equal(targetInputs.ref, 'main');
      assert.equal(targetInputs.authorize_l4, 'yes');
      assert.equal(targetInputs.task_id, targetTaskId);
      assert.equal(targetInputs.request_id, targetRequestId);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: relayDispatches ? [{ id: 310, display_title: 'Dispatch relay · ' + targetRequestId, status: 'completed', conclusion: 'success' }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/workflows/test-project.yml/runs')) {
      return new Response(JSON.stringify({ workflow_runs: relayDispatches ? [{ id: 311, display_title: 'test-project · ' + targetRequestId, status: 'queued', conclusion: null, head_sha: 'd'.repeat(40) }] : [] }), { status: 200 });
    }
    if (url.pathname.endsWith('/actions/runs/310/jobs') || url.pathname.endsWith('/actions/runs/311/jobs')) {
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'test-project.yml', target_ref: 'main',
        target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: targetTaskId }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined);
    assert.equal(relayDispatches, 1);
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.target_run_id, 311);
    assert.equal(result.status, 'queued');
    assert.equal(result.target_run_pending, false, 'a correlated queued Target Run is not an uncorrelated pending dispatch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection reads only the allowlisted branch and returns normalized protection data', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname.endsWith('/branches/main') && !url.pathname.endsWith('/protection')) {
      return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/main/protection')) {
      return new Response(JSON.stringify({
        required_status_checks: { strict: true, contexts: ['L1/L2', 'L3'], checks: [{ context: 'L4', app_id: 123 }] },
        enforce_admins: { enabled: true },
        required_pull_request_reviews: { dismiss_stale_reviews: true, require_code_owner_reviews: true, required_approving_review_count: 2, require_last_push_approval: true },
        restrictions: { users: [{ login: 'owner' }], teams: [{ slug: 'maintainers' }], apps: [{ slug: 'ci-app' }] },
        required_linear_history: { enabled: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
        required_conversation_resolution: { enabled: true },
        lock_branch: { enabled: false },
        allow_fork_syncing: { enabled: false },
        required_signatures: { enabled: true }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request' }), { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.ok(payload.result?.content?.[0]?.text, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.repository, context.repo);
    assert.equal(result.branch, 'main');
    assert.equal(result.protected, true);
    assert.deepEqual(result.required_status_checks.contexts, ['L1/L2', 'L3']);
    assert.equal(result.required_pull_request_reviews.required_approving_review_count, 2);
    assert.deepEqual(result.restrictions.teams, ['maintainers']);
    assert.equal(result.required_signatures, true);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(call => call.method === 'GET'), 'the tool must never perform writes');
    assert.ok(calls.every(call => call.authorization === 'Bearer installation-token-a'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('my-github-mcp refuses main L4 when the signed Gateway dispatch scope is absent', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let relayDispatches = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const workflowResponse = await workflowContentResponse(url);
    if (workflowResponse) return workflowResponse;
    if (url.pathname.endsWith('/actions/workflows/controlled-workflow-dispatch-relay.yml/dispatches')) relayDispatches++;
    return new Response(JSON.stringify({ workflow_runs: [] }), { status: 200 });
  };
  try {
    const targetContext = {
      ...context, operation: 'dispatch_workflow', request_id: 'mcp-' + 'b'.repeat(48),
      task_id: 'task-mcp-l4-scope-0002', branch: 'main'
    };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'dispatch_workflow',
      arguments: {
        target_workflow: 'test-project.yml', target_ref: 'main',
        target_inputs: { ref: 'main', authorize_l4: 'yes', task_id: targetContext.task_id }
      }
    }, signedHeaders(targetContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.code, -32000);
    assert.equal(payload.error.message, 'l4_main_dispatch_scope_required');
    assert.equal(relayDispatches, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection distinguishes an existing unprotected branch from a missing branch', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let protectionCalls = 0;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/branches/main/protection')) {
      protectionCalls++;
      return new Response(JSON.stringify({ message: 'Branch not protected' }), { status: 404 });
    }
    if (url.pathname.endsWith('/branches/main')) return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    if (url.pathname.endsWith('/branches/missing')) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    return new Response('{}', { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(JSON.parse(payload.result.content[0].text).protected, false);
    assert.equal(protectionCalls, 1);

    const missingContext = { ...internalContext, branch: 'missing' };
    const missing = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'missing' }
    }, signedHeaders(missingContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const missingPayload = await missing.json();
    assert.equal(missingPayload.error.message, 'branch_not_found');
    assert.equal(protectionCalls, 1, 'a missing branch must not query its protection endpoint');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection classifies missing Administration read permission separately', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/branches/main') && !url.pathname.endsWith('/protection')) {
      return new Response(JSON.stringify({ name: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/main/protection')) {
      return new Response(JSON.stringify({ message: 'Resource not accessible by integration' }), { status: 403 });
    }
    return new Response('{}', { status: 404 });
  };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'administration_read_permission_required');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('get_branch_protection classifies invalid Installation Token without attempting a protection read', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 }); };
  try {
    const internalContext = { ...context, operation: 'get_branch_protection', internal_tool: 'get_branch_protection', branch: 'main' };
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_branch_protection', arguments: { repo: context.repo, branch: 'main' }
    }, signedHeaders(internalContext)), { MCP_DISPATCH_TOKEN: secret }, {});
    const payload = await response.json();
    assert.equal(payload.error.message, 'installation_token_invalid_or_expired');
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('delete_branch uses GATEWAY_GITHUB_TOKEN, returns pre-delete SHA, and verifies absence', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  const sha = 'c'.repeat(40);
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname.endsWith('/branches/code%2Fremove-me') && method === 'GET' && calls.filter(x => x.path.endsWith('/branches/code%2Fremove-me')).length === 1) {
      return new Response(JSON.stringify({ commit: { sha }, protected: false }), { status: 200 });
    }
    if (url.pathname.endsWith('/repos/tianxin1300/openmanus-gateway') && method === 'GET') {
      return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    }
    if (url.pathname.endsWith('/branches/code%2Fremove-me/protection')) return new Response(JSON.stringify({ message: 'Branch not protected' }), { status: 404 });
    if (url.pathname.endsWith('/git/refs/heads/code/remove-me') && method === 'DELETE') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/branches/code%2Fremove-me') && method === 'GET') return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + url.pathname }), { status: 500 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'code/remove-me' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.head_sha_before, sha);
    assert.equal(result.deleted, true);
    assert.equal(result.verified_absent, true);
    assert.ok(calls.some(x => x.method === 'DELETE'));
    assert.ok(calls.every(x => x.authorization === 'Bearer gateway-token-secret'));
    assert.ok(!JSON.stringify(payload).includes('gateway-token-secret'));
  } finally { globalThis.fetch = originalFetch; }
});

test('delete_branch refuses the repository default branch even when its name is not main/master', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let deletes = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (url.pathname.endsWith('/branches/stable')) return new Response(JSON.stringify({ commit: { sha: 'd'.repeat(40) }, protected: false }), { status: 200 });
    if (url.pathname.endsWith('/repos/tianxin1300/openmanus-gateway')) return new Response(JSON.stringify({ default_branch: 'stable' }), { status: 200 });
    if (method === 'DELETE') { deletes++; return new Response(null, { status: 204 }); }
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'stable' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const payload = await response.json();
    assert.match(payload.error.message, /protected_default_branch_delete_forbidden/);
    assert.equal(deletes, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('get_token_permissions probes the Worker GATEWAY_GITHUB_TOKEN without disclosing it', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ path: url.pathname, authorization: new Headers(init.headers || {}).get('Authorization') });
    if (url.pathname === '/user') return new Response(JSON.stringify({ login: 'tianxin1300', id: 42, type: 'User', html_url: 'https://github.com/tianxin1300' }), { status: 200, headers: { 'x-oauth-scopes': 'repo,workflow' } });
    if (url.pathname === '/rate_limit') return new Response(JSON.stringify({ resources: { core: { limit: 5000, remaining: 4990 } } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({ full_name: 'tianxin1300/openmanus-gateway', permissions: { admin: true, push: true, pull: true }, default_branch: 'main', private: true }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_token_permissions', arguments: {}
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.identity.login, 'tianxin1300');
    assert.equal(result.repository.permissions.admin, true);
    assert.equal(result.repository.default_branch, 'main');
    assert.equal(result.repository.permissions_semantics, 'repository_role_not_token_scopes');
    assert.equal(result.token_scope_visibility, 'header_present');
    assert.equal(result.write_permission_verification, 'not_individually_verified_by_read_only_probe');
    assert.match(result.token_scope_note, /absent or empty headers do not mean no access/);
    assert.equal(result.token_value_returned, false);
    assert.deepEqual(calls.map(x => x.path).sort(), ['/rate_limit', '/repos/tianxin1300/openmanus-gateway', '/user'].sort());
    assert.ok(calls.every(x => x.authorization === 'Bearer gateway-token-secret'));
    assert.ok(!JSON.stringify(payload).includes('gateway-token-secret'));
  } finally { globalThis.fetch = originalFetch; }
});



test('get_token_permissions marks missing OAuth scope headers as unknown, not denied', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.pathname === '/user') return new Response(JSON.stringify({ login: 'tianxin1300', id: 42, type: 'User' }), { status: 200 });
    if (url.pathname === '/rate_limit') return new Response(JSON.stringify({ resources: { core: { limit: 5000, remaining: 4990 } } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({
      full_name: 'tianxin1300/openmanus-gateway', permissions: { admin: true, push: true, pull: true }, default_branch: 'main'
    }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'get_token_permissions', arguments: {}
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token-secret'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.token_scopes, null);
    assert.equal(result.token_scope_visibility, 'header_absent');
    assert.equal(result.repository.permissions.admin, true);
    assert.equal(result.repository.permissions_semantics, 'repository_role_not_token_scopes');
    assert.equal(result.write_permission_verification, 'not_individually_verified_by_read_only_probe');
    assert.equal(result.token_value_returned, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('all generic GitHub tool routes map to their intended REST endpoint and HTTP method', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const repoPath = '/repos/tianxin1300/openmanus-gateway';
  const cases = [
    ['get_repo', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath],
    ['list_repos', {}, 'GET', '/users/tianxin1300/repos'],
    ['search_code', { query: 'needle', repo: 'tianxin1300/openmanus-gateway' }, 'GET', '/search/code'],
    ['search_repos', { query: 'needle' }, 'GET', '/search/repositories'],
    ['list_branches', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/branches'],
    ['get_branch', { repo: 'tianxin1300/openmanus-gateway', branch: 'feature' }, 'GET', repoPath + '/branches/feature'],
    ['create_branch', { repo: 'tianxin1300/openmanus-gateway', branch: 'feature-new', base_ref: 'main' }, 'POST', repoPath + '/git/refs'],
    ['list_commits', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/commits'],
    ['get_commit', { repo: 'tianxin1300/openmanus-gateway', ref: 'abc1234' }, 'GET', repoPath + '/commits/abc1234'],
    ['compare_commits', { repo: 'tianxin1300/openmanus-gateway', base: 'main', head: 'feature' }, 'GET', repoPath + '/compare/main...feature'],
    ['create_file', { repo: 'tianxin1300/openmanus-gateway', path: 'docs/new.txt', content: 'hello', branch: 'feature' }, 'PUT', repoPath + '/contents/docs/new.txt'],
    ['delete_file', { repo: 'tianxin1300/openmanus-gateway', path: 'docs/old.txt', branch: 'feature' }, 'DELETE', repoPath + '/contents/docs/old.txt'],
    ['list_directory', { repo: 'tianxin1300/openmanus-gateway', path: 'docs' }, 'GET', repoPath + '/contents/docs'],
    ['list_prs', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/pulls'],
    ['get_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12'],
    ['create_pr', { repo: 'tianxin1300/openmanus-gateway', title: 't', head: 'feature', base: 'main' }, 'POST', repoPath + '/pulls'],
    ['update_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, title: 't2' }, 'PATCH', repoPath + '/pulls/12'],
    ['close_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'PATCH', repoPath + '/pulls/12'],
    ['merge_pr', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'PUT', repoPath + '/pulls/12/merge'],
    ['list_pr_files', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12/files'],
    ['list_pr_reviews', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12 }, 'GET', repoPath + '/pulls/12/reviews'],
    ['create_pr_review', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, event: 'COMMENT' }, 'POST', repoPath + '/pulls/12/reviews'],
    ['add_pr_comment', { repo: 'tianxin1300/openmanus-gateway', pr_number: 12, comment: 'hello' }, 'POST', repoPath + '/issues/12/comments'],
    ['list_issues', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/issues'],
    ['get_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13 }, 'GET', repoPath + '/issues/13'],
    ['create_issue', { repo: 'tianxin1300/openmanus-gateway', title: 'issue' }, 'POST', repoPath + '/issues'],
    ['update_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13, title: 'updated' }, 'PATCH', repoPath + '/issues/13'],
    ['close_issue', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13 }, 'PATCH', repoPath + '/issues/13'],
    ['add_issue_comment', { repo: 'tianxin1300/openmanus-gateway', issue_number: 13, comment: 'hello' }, 'POST', repoPath + '/issues/13/comments'],
    ['list_workflows', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/actions/workflows'],
    ['list_runs', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/actions/runs'],
    ['get_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'GET', repoPath + '/actions/runs/123'],
    ['list_run_jobs', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'GET', repoPath + '/actions/runs/123/jobs'],
    ['get_job_logs', { repo: 'tianxin1300/openmanus-gateway', job_id: 456 }, 'GET', repoPath + '/actions/jobs/456/logs'],
    ['cancel_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'POST', repoPath + '/actions/runs/123/cancel'],
    ['rerun_run', { repo: 'tianxin1300/openmanus-gateway', run_id: 123 }, 'POST', repoPath + '/actions/runs/123/rerun'],
    ['list_releases', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/releases'],
    ['get_release', { repo: 'tianxin1300/openmanus-gateway', release_id: 14 }, 'GET', repoPath + '/releases/14'],
    ['list_tags', { repo: 'tianxin1300/openmanus-gateway' }, 'GET', repoPath + '/tags'],
    ['get_rate_limit', {}, 'GET', '/rate_limit']
  ];
  for (const [name, args, expectedMethod, expectedPath] of cases) {
    const calls = [];
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      const method = String(init.method || 'GET').toUpperCase();
      calls.push({ path: url.pathname, method });
      if (url.pathname === repoPath + '/branches/feature/protection') return new Response('{}', { status: 404 });
      if (url.pathname === repoPath + '/branches/feature' || url.pathname === repoPath + '/branches/main') {
        return new Response(JSON.stringify({ commit: { sha: 'a'.repeat(40) }, protected: false }), { status: 200 });
      }
      if (url.pathname === repoPath && method === 'GET') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
      if (url.pathname === repoPath + '/contents/docs/new.txt' && method === 'GET') return new Response('{}', { status: 404 });
      if (url.pathname === repoPath + '/contents/docs/old.txt' && method === 'GET') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 200 });
      if (url.pathname === repoPath + '/actions/jobs/456/logs') return new Response('log output', { status: 200 });
      const data = { sha: 'c'.repeat(40), ref: 'refs/heads/feature-new', object: { sha: 'c'.repeat(40) }, commit: { sha: 'c'.repeat(40) }, content: { html_url: 'https://github.com/tianxin1300/openmanus-gateway/blob/feature/file' } };
      if (url.pathname === repoPath + '/issues' && method === 'GET') return new Response('[]', { status: 200 });
      return new Response(JSON.stringify(data), { status: method === 'POST' && url.pathname === repoPath + '/git/refs' ? 201 : 200 });
    };
    try {
      const response = await worker.fetch(rpc('tools/call', { name, arguments: args }, { Authorization: 'Bearer ' + secret }), {
        MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
      }, {});
      const payload = await response.json();
      assert.equal(payload.error, undefined, name + ': ' + JSON.stringify(payload));
      assert.ok(calls.some(call => call.method === expectedMethod && call.path === expectedPath), name + ' expected ' + expectedMethod + ' ' + expectedPath + ', got ' + JSON.stringify(calls));
    } catch (error) {
      throw new Error(name + ' route contract failed: ' + error.message);
    }
  }
  globalThis.fetch = originalFetch;
});


test('delete_branch fails closed for protected and missing branches and rejects another repository', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let deleteCalls = 0;
  let calls = 0;
  globalThis.fetch = async (input, init = {}) => {
    calls++;
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (method === 'DELETE') { deleteCalls++; return new Response(null, { status: 204 }); }
    if (url.pathname.endsWith('/branches/protected')) return new Response(JSON.stringify({ commit: { sha: 'e'.repeat(40) }, protected: true }), { status: 200 });
    if (url.pathname.endsWith('/branches/missing')) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  try {
    for (const branchName of ['protected', 'missing']) {
      const response = await worker.fetch(rpc('tools/call', {
        name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: branchName }
      }, { Authorization: 'Bearer ' + secret }), {
        MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
      }, {});
      const payload = await response.json();
      assert.ok(payload.error, branchName + ' must not be reported as deleted');
    }
    const beforeScopeCheck = calls;
    const outside = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/another-repo', branch: 'feature' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const outsidePayload = await outside.json();
    assert.match(outsidePayload.error.message, /delete_branch_repository_must_be_tianxin1300_openmanus_gateway/);
    assert.equal(calls, beforeScopeCheck, 'out-of-scope repository must be rejected before GitHub API access');
    assert.equal(deleteCalls, 0);
  } finally { globalThis.fetch = originalFetch; }
});


test('delete_branch verifies ownership, protection, pre-delete SHA, and post-delete absence', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let branchReads = 0;
  let deleteCalls = 0;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method });
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway') {
      return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/branches/feature%2Fsafe-delete/protection') {
      return new Response('{}', { status: 404 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/branches/feature%2Fsafe-delete') {
      branchReads++;
      if (branchReads === 1) return new Response(JSON.stringify({
        commit: { sha: 'e'.repeat(40) }, protected: false
      }), { status: 200 });
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-gateway/git/refs/heads/feature/safe-delete' && method === 'DELETE') {
      deleteCalls++;
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ message: 'unexpected request: ' + url.pathname }), { status: 404 });
  };
  try {
    const response = await worker.fetch(rpc('tools/call', {
      name: 'delete_branch', arguments: { repo: 'tianxin1300/openmanus-gateway', branch: 'feature/safe-delete' }
    }, { Authorization: 'Bearer ' + secret }), {
      MCP_DISPATCH_TOKEN: secret, GATEWAY_GITHUB_TOKEN: 'gateway-token'
    }, {});
    const payload = await response.json();
    assert.equal(payload.error, undefined, JSON.stringify(payload));
    const result = JSON.parse(payload.result.content[0].text);
    assert.equal(result.deleted, true);
    assert.equal(result.head_sha_before, 'e'.repeat(40));
    assert.equal(result.verified_absent, true);
    assert.equal(deleteCalls, 1);
    assert.equal(branchReads, 2);
  } finally { globalThis.fetch = originalFetch; }
});
