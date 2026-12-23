'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const workerPromise = import('../integrations/my-github-mcp/worker.js').then(m => m.default);
const secret = 'mcp-repo-allowlist-test-secret';

function rpc(name, args) {
  return new Request('https://mcp.test/mcp?access_token=' + encodeURIComponent(secret), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  });
}

async function call(worker, name, args) {
  const response = await worker.fetch(rpc(name, args), {
    MCP_DISPATCH_TOKEN: secret,
    GATEWAY_GITHUB_TOKEN: 'test-github-token'
  }, {});
  return { response, payload: await response.json() };
}

test('all repository-bound public tools expose a generic repo parameter', async () => {
  const worker = await workerPromise;
  const response = await worker.fetch(new Request('https://mcp.test/mcp?access_token=' + secret, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
  }), { MCP_DISPATCH_TOKEN: secret }, {});
  const payload = await response.json();
  const tools = new Map(payload.result.tools.map(tool => [tool.name, tool]));
  for (const name of ['get_file', 'update_file', 'get_branch_protection', 'search_code', 'delete_branch', 'get_token_permissions']) {
    const schema = tools.get(name)?.inputSchema;
    assert.ok(schema, name + ' must remain registered');
    assert.match(schema.properties.repo.pattern, /^\^tianxin1300/);
    assert.equal(schema.properties.repo.enum, undefined, name + ' must not publish a fixed repository enum');
  }
});

test('delete_branch supports V2, preserves protection checks and verifies 404; rejects non-allowlisted repo before API access', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  let branchReads = 0, deleteCalls = 0, calls = 0;
  globalThis.fetch = async (input, init = {}) => {
    calls++;
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/work%2Fprobe') {
      branchReads++;
      if (branchReads === 1) return new Response(JSON.stringify({ protected: false, commit: { sha: 'e'.repeat(40) } }), { status: 200 });
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-v2') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/work%2Fprobe/protection') return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/git/refs/heads/work/probe' && method === 'DELETE') {
      deleteCalls++;
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + url.pathname }), { status: 404 });
  };
  try {
    const result = await call(worker, 'delete_branch', { repo: 'tianxin1300/openmanus-v2', branch: 'work/probe' });
    assert.equal(result.payload.error, undefined, JSON.stringify(result.payload));
    const deleted = JSON.parse(result.payload.result.content[0].text);
    assert.equal(deleted.repository, 'tianxin1300/openmanus-v2');
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.verified_absent, true);
    assert.equal(deleted.head_sha_before, 'e'.repeat(40));
    assert.equal(deleteCalls, 1);
    assert.equal(branchReads, 2);

    const before = calls;
    const rejected = await call(worker, 'delete_branch', { repo: 'tianxin1300/not-allowlisted', branch: 'work/probe' });
    assert.match(rejected.payload.error.message, /repository_outside_configured_allowlist/);
    assert.equal(calls, before, 'non-allowlisted repository must be rejected before any GitHub API call');
  } finally { globalThis.fetch = originalFetch; }
});

test('update_file writes an allowlisted V2 branch through the guarded generic writer', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const head = 'a'.repeat(40), oldBlob = 'b'.repeat(40), newBlob = 'c'.repeat(40), commit = 'd'.repeat(40);
  let puts = 0, bodySeen = null;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/work%2Fupdate') {
      return new Response(JSON.stringify({ protected: false, commit: { sha: head } }), { status: 200 });
    }
    if (url.pathname === '/repos/tianxin1300/openmanus-v2') return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/work%2Fupdate/protection') return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/contents/README.md' && method === 'GET') return new Response(JSON.stringify({ sha: oldBlob }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/contents/README.md' && method === 'PUT') {
      puts++;
      bodySeen = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ content: { sha: newBlob, html_url: 'https://github.com/tianxin1300/openmanus-v2/blob/work/update/README.md' }, commit: { sha: commit } }), { status: 200 });
    }
    return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + url.pathname }), { status: 404 });
  };
  try {
    const result = await call(worker, 'update_file', {
      repo: 'tianxin1300/openmanus-v2', branch: 'work/update', path: 'README.md', content: '# V2 updated', message: 'test V2 update'
    });
    assert.equal(result.payload.error, undefined, JSON.stringify(result.payload));
    const value = JSON.parse(result.payload.result.content[0].text);
    assert.equal(value.repository, 'tianxin1300/openmanus-v2');
    assert.equal(value.commit_sha, commit);
    assert.equal(puts, 1);
    assert.equal(bodySeen.sha, oldBlob);
    assert.equal(bodySeen.branch, 'work/update');
  } finally { globalThis.fetch = originalFetch; }
});

test('get_file, get_branch_protection, search_code and get_token_permissions target allowlisted V2', async () => {
  const worker = await workerPromise;
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    calls.push({ path: url.pathname, method });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/contents/README.md') return new Response('V2 README body', { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2/branches/main/protection') return new Response(JSON.stringify({ required_status_checks: { strict: true, contexts: ['ci'] } }), { status: 200 });
    if (url.pathname === '/search/code') return new Response(JSON.stringify({ total_count: 1, items: [{ path: 'README.md' }] }), { status: 200 });
    if (url.pathname === '/user') return new Response(JSON.stringify({ login: 'test-user', id: 1 }), { status: 200, headers: { 'x-oauth-scopes': 'repo' } });
    if (url.pathname === '/rate_limit') return new Response(JSON.stringify({ resources: { core: { remaining: 99 } } }), { status: 200 });
    if (url.pathname === '/repos/tianxin1300/openmanus-v2') return new Response(JSON.stringify({ full_name: 'tianxin1300/openmanus-v2', permissions: { push: true }, default_branch: 'main' }), { status: 200 });
    return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + url.pathname }), { status: 404 });
  };
  try {
    const file = await call(worker, 'get_file', { repo: 'tianxin1300/openmanus-v2', path: 'README.md', branch: 'main' });
    assert.equal(file.payload.error, undefined, JSON.stringify(file.payload));
    assert.equal(file.payload.result.content[0].text, 'V2 README body');

    const protection = await call(worker, 'get_branch_protection', { repo: 'tianxin1300/openmanus-v2', branch: 'main' });
    assert.equal(protection.payload.error, undefined, JSON.stringify(protection.payload));
    assert.equal(JSON.parse(protection.payload.result.content[0].text).repository, 'tianxin1300/openmanus-v2');

    const search = await call(worker, 'search_code', { repo: 'tianxin1300/openmanus-v2', query: 'task_id' });
    assert.equal(search.payload.error, undefined, JSON.stringify(search.payload));
    assert.equal(JSON.parse(search.payload.result.content[0].text).total_count, 1);

    const permissions = await call(worker, 'get_token_permissions', { repo: 'tianxin1300/openmanus-v2' });
    assert.equal(permissions.payload.error, undefined, JSON.stringify(permissions.payload));
    assert.equal(JSON.parse(permissions.payload.result.content[0].text).repository.full_name, 'tianxin1300/openmanus-v2');
    assert.ok(calls.some(item => item.path === '/search/code'));
  } finally { globalThis.fetch = originalFetch; }
});
