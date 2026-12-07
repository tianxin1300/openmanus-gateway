'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('TSP-050: actual Worker fetch enforces owner/default-deny/grant/revoke and ACL KV outage before GitHub I/O', async () => {
  const { default: worker } = await import('../worker.js');
  const data = new Map([
    ['token:owner-token', 'owner'],
    ['token:guest-token', 'guest']
  ]);
  let failAclRead = false, kvPuts = 0, kvDeletes = 0;
  const kvReads = [];
  const kv = {
    async get(key, type) {
      kvReads.push(String(key));
      if (failAclRead && String(key).startsWith('code:repo-acl:')) throw new Error('ACL KV unavailable');
      const value = data.get(String(key));
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : value;
    },
    async put(key, value) { kvPuts++; data.set(String(key), String(value)); },
    async delete(key) { kvDeletes++; data.delete(String(key)); },
    async list({ prefix = '' } = {}) {
      return { keys: [...data.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })) };
    }
  };
  const env = { KV: kv, CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', GH_PAT: 'test-only' };
  const originalFetch = globalThis.fetch;
  let githubCalls = 0;
  globalThis.fetch = async input => {
    githubCalls++;
    const url = String(input);
    if (url.includes('/contents/')) {
      return new Response(JSON.stringify({
        type: 'file', content: Buffer.from('hello').toString('base64'), sha: 'abc123', size: 5
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/git/trees/')) {
      return new Response(JSON.stringify({ sha: 'tree-sha', tree: [] }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ message: 'unexpected GitHub request' }), {
      status: 404, headers: { 'Content-Type': 'application/json' }
    });
  };
  const request = (path, token, method = 'GET', body = null) => new Request('https://worker.test' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const call = async (path, token, method = 'GET', body = null) => worker.fetch(request(path, token, method, body), env, {});
  try {
    const pendingDenied = await call('/api/code/pending?repo=owner%2Fapp', 'guest-token');
    assert.equal(pendingDenied.status, 403);
    assert.equal(kvReads.some(key => key.startsWith('code:pend:')), false, 'pending contents must not be loaded before ACL approval');
    const guestDenied = await call('/api/code/file?repo=owner%2Fapp&path=README.md&ref=main', 'guest-token');
    assert.equal(guestDenied.status, 403);
    assert.equal(githubCalls, 0, 'default-denied user must be rejected before GitHub I/O');

    const ownerRead = await call('/api/code/file?repo=owner%2Fapp&path=README.md&ref=main', 'owner-token');
    assert.equal(ownerRead.status, 200);
    assert.equal((await ownerRead.json()).content, 'hello');
    assert.equal(githubCalls, 1, 'CODE_OWNER may read the allowlisted repository');

    const grant = await call('/api/code/repo-acl', 'owner-token', 'PUT', {
      user: 'guest', repo: 'owner/app', permission: 'read'
    });
    assert.equal(grant.status, 200);

    const guestAllowed = await call('/api/code/file?repo=owner%2Fapp&path=README.md&ref=main', 'guest-token');
    assert.equal(guestAllowed.status, 200);
    assert.equal((await guestAllowed.json()).content, 'hello');
    assert.equal(githubCalls, 2);

    // Legacy branch metadata must not be auto-linked, deleted or preview-refreshed by read-only routes.
    const legacyBranchKey = 'code:workbench-branch:guest:owner/app';
    data.set(legacyBranchKey, JSON.stringify({
      repo: 'owner/app', project: 'App', branch: 'code/legacy-guest',
      baseBranch: 'main', baseCommit: 'a'.repeat(40), status: 'active',
      preview_request_id: 'preview-pending-guest', preview_status: 'pending', preview_mode: 'pages'
    }));
    const putsBeforeLegacyRead = kvPuts, deletesBeforeLegacyRead = kvDeletes;
    const guestBranchCurrent = await call('/api/code/branch/current?repo=owner%2Fapp', 'guest-token');
    assert.equal(guestBranchCurrent.status, 409, 'legacy branch state without a task binding is not auto-repaired for read-only users');
    const guestBranchDiff = await call('/api/code/branch/diff?repo=owner%2Fapp', 'guest-token');
    assert.equal(guestBranchDiff.status, 409, 'branch diff does not trigger legacy branch repair');
    assert.equal(kvPuts, putsBeforeLegacyRead, 'read-only branch inspection must not create task records or refresh preview state');
    assert.equal(kvDeletes, deletesBeforeLegacyRead, 'read-only branch inspection must not delete stale branch metadata');
    assert.equal(githubCalls, 2, 'legacy read-only branch inspection must not issue GitHub requests');

    // A read-only ACL may inspect its own pending view, but the legacy KV fallback
    // must not turn an expired read into a destructive GitHub branch deletion.
    const expiredPendingKey = 'code:pend:guest:owner/app';
    data.set(expiredPendingKey, JSON.stringify({
      id: 'pending-expired-guest',
      repo: 'owner/app',
      branch: 'code/expired-guest-task',
      baseBranch: 'main',
      task_id: 'task-expired-guest',
      created_at: Date.now() - 60 * 60 * 1000,
      status: 'awaiting_approval',
      edits: [{ path: 'README.md', old: 'old', new: 'new' }]
    }));
    const guestPending = await call('/api/code/pending?repo=owner%2Fapp', 'guest-token');
    assert.equal(guestPending.status, 200);
    assert.equal(data.has(expiredPendingKey), true, 'read-only status lookup must not delete expired KV pending records');
    assert.equal(githubCalls, 2, 'read-only status lookup must not call GitHub to delete the expired branch');

    const guestConfirm = await call('/api/code/confirm', 'guest-token', 'POST', {
      yes: true, repo: 'owner/app', pending_id: 'pending-1', version: 1,
      project: 'app', operation_id: 'guest-confirm-1', task_id: 'task-1'
    });
    assert.equal(guestConfirm.status, 403, 'read ACL does not authorize confirmation or writes');

    const guestBranchCreate = await call('/api/code/branch/create', 'guest-token', 'POST', {
      repo: 'owner/app', project: 'App', base: 'main',
      task_objective: 'Update the README safely',
      allowed_paths: ['README.md']
    });
    assert.equal(guestBranchCreate.status, 403, 'read ACL cannot create a Workbench branch');
    assert.equal(githubCalls, 2, 'non-owner branch creation must be denied before GitHub I/O');
    assert.equal([...data.keys()].some(key => key.startsWith('code:task:guest:')), false, 'non-owner branch creation must not create task records');

    const guestGrantAttempt = await call('/api/code/repo-acl', 'guest-token', 'PUT', {
      user: 'guest-2', repo: 'owner/app', permission: 'read'
    });
    assert.equal(guestGrantAttempt.status, 403, 'non-owner cannot grant access');

    const revoke = await call('/api/code/repo-acl?user=guest&repo=owner%2Fapp', 'owner-token', 'DELETE');
    assert.equal(revoke.status, 200);
    const revokedRead = await call('/api/code/file?repo=owner%2Fapp&path=README.md&ref=main', 'guest-token');
    assert.equal(revokedRead.status, 403);
    assert.equal(githubCalls, 2, 'revoked user must not reach GitHub');

    failAclRead = true;
    const unavailable = await call('/api/code/file?repo=owner%2Fapp&path=README.md&ref=main', 'guest-token');
    assert.equal(unavailable.status, 503, 'ACL KV read failure is not treated as an absent grant');
    assert.equal(githubCalls, 2, 'ACL KV outage must fail closed before GitHub I/O');
    const confirmUnavailable = await call('/api/code/confirm', 'guest-token', 'POST', {
      yes: true, repo: 'owner/app', pending_id: 'pending-1', version: 1,
      project: 'app', operation_id: 'guest-confirm-2', task_id: 'task-1'
    });
    assert.equal(confirmUnavailable.status, 503, 'confirm route must preserve ACL KV outage status');
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('TSP-068: actual Worker branch-current route distinguishes task KV outage from missing task before mutations', async () => {
  const { default: worker } = await import('../worker.js');
  const branchKey = 'code:workbench-branch:owner:owner/app';
  const taskKey = 'code:task:owner:owner/app:task-abcdefgh1234';
  const branchRecord = { branch: 'code/task-abcdefgh', task_id: 'task-abcdefgh1234', baseCommit: 'a'.repeat(40), baseBranch: 'main' };
  const data = new Map([['token:owner-token', 'owner'], [branchKey, JSON.stringify(branchRecord)]]);
  let failTaskRead = true, puts = 0, deletes = 0, githubReads = 0;
  const kv = {
    async get(key, type) {
      key = String(key);
      if (key === taskKey && failTaskRead) throw new Error('task KV unavailable');
      const value = data.get(key);
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : value;
    },
    async put(key, value) { puts++; data.set(String(key), String(value)); },
    async delete(key) { deletes++; data.delete(String(key)); },
    async list({ prefix = '' } = {}) { return { keys: [...data.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })) }; }
  };
  const env = { KV: kv, CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', GH_PAT: 'test-only' };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    githubReads++;
    return new Response(JSON.stringify({ object: { sha: 'b'.repeat(40) } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const request = () => new Request('https://worker.test/api/code/branch/current?repo=owner%2Fapp', { headers: { Authorization: 'Bearer owner-token' } });
    const outage = await worker.fetch(request(), env, {});
    assert.equal(outage.status, 503, 'configured task KV read failure must remain a service-unavailable result');
    assert.match((await outage.json()).msg, /读取持久化任务记录失败/);
    assert.equal(puts, 0);
    assert.equal(deletes, 0);
    assert.equal(githubReads, 1, 'only the read-only branch-ref lookup may occur before task authorization is confirmed');

    failTaskRead = false;
    const missing = await worker.fetch(request(), env, {});
    assert.equal(missing.status, 403, 'a genuinely absent persisted task is forbidden, not a KV outage');
    assert.equal(puts, 0);
    assert.equal(deletes, 0);
    assert.equal(githubReads, 2);
  } finally { globalThis.fetch = originalFetch; }
});


test('TSP-070: actual Worker verify route fails closed on configured task-store outage before dispatch', async () => {
  const { default: worker } = await import('../worker.js');
  const branchKey = 'code:workbench-branch:owner:owner/app';
  const taskKey = 'code:task:owner:owner/app:task-abcdefgh1234';
  const data = new Map([['token:owner-token', 'owner'], [branchKey, JSON.stringify({ branch: 'code/task-abcdefgh', task_id: 'task-abcdefgh1234' })]]);
  let puts = 0, githubCalls = 0;
  const kv = {
    async get(key, type) {
      key = String(key);
      if (key === taskKey) throw new Error('task store unavailable');
      const value = data.get(key);
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : value;
    },
    async put(key, value) { puts++; data.set(String(key), String(value)); },
    async delete(key) { data.delete(String(key)); },
    async list({ prefix = '' } = {}) { return { keys: [...data.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })) }; }
  };
  const env = { KV: kv, CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', GH_PAT: 'test-only' };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { githubCalls++; return new Response('{}', { status: 204 }); };
  const request = (body) => new Request('https://worker.test/api/code/verify', { method: 'POST', headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const outage = await worker.fetch(request({ repo: 'owner/app', ref: 'code/task-abcdefgh', task_id: 'task-abcdefgh1234', confirm_command: true }), env, {});
    assert.equal(outage.status, 503, 'configured task-store read failure must stop verification before workflow dispatch');
    assert.equal(githubCalls, 0);
    assert.equal(puts, 0);

  } finally { globalThis.fetch = originalFetch; }
});


test('TSP-071: actual Worker save/reject/merge routes fail closed on task-store outage before GitHub writes', async () => {
  const { default: worker } = await import('../worker.js');
  const taskId = 'task-abcdefgh1234';
  const branch = 'code/task-abcdefgh';
  const branchKey = 'code:workbench-branch:owner:owner/app';
  const taskKey = 'code:task:owner:owner/app:' + taskId;
  const data = new Map([
    ['token:owner-token', 'owner'],
    [branchKey, JSON.stringify({
      repo: 'owner/app', branch, task_id: taskId,
      baseCommit: 'a'.repeat(40), baseBranch: 'main'
    })]
  ]);
  let taskReadAttempts = 0, kvPuts = 0, kvDeletes = 0;
  const kv = {
    async get(key, type) {
      key = String(key);
      if (key === taskKey) {
        taskReadAttempts++;
        throw new Error('task store unavailable');
      }
      const value = data.get(key);
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : value;
    },
    async put(key, value) { kvPuts++; data.set(String(key), String(value)); },
    async delete(key) { kvDeletes++; data.delete(String(key)); },
    async list({ prefix = '' } = {}) {
      return { keys: [...data.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })) };
    }
  };
  const env = { KV: kv, CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', GH_PAT: 'test-only', CODE_CLAIMS: {} };
  const originalFetch = globalThis.fetch;
  const githubRequests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input), method = String(init.method || 'GET').toUpperCase();
    githubRequests.push({ url, method });
    if (method === 'GET' && url.includes('/git/ref/heads/')) {
      return new Response(JSON.stringify({ object: { sha: 'a'.repeat(40) } }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ message: 'unexpected GitHub side effect' }), {
      status: 500, headers: { 'Content-Type': 'application/json' }
    });
  };
  const call = (path, body) => worker.fetch(new Request('https://worker.test' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }), env, {});
  try {
    const save = await call('/api/code/branch/save-file', {
      repo: 'owner/app', path: 'README.md', branch, task_id: taskId,
      content: 'changed', sha: 'b'.repeat(40)
    });
    assert.equal(save.status, 503, 'save-file must surface a task-store outage, not treat it as a missing task');
    assert.match((await save.json()).msg, /读取持久化任务记录失败|任务范围清单读取失败/);

    const reject = await call('/api/code/branch/reject-file', {
      repo: 'owner/app', path: 'README.md', branch, task_id: taskId,
      confirm_delete: true
    });
    assert.equal(reject.status, 503, 'reject-file must fail closed before reading/restoring files');
    assert.match((await reject.json()).msg, /读取持久化任务记录失败|任务范围清单读取失败/);

    const merge = await call('/api/code/branch/merge', {
      repo: 'owner/app', branch, task_id: taskId, confirm_merge: true
    });
    assert.equal(merge.status, 503, 'merge must fail closed when the task manifest cannot be read');
    assert.match((await merge.json()).msg, /读取持久化任务记录失败|任务范围清单读取失败/);

    assert.ok(taskReadAttempts >= 3, 'each real Worker route must reach the injected task-store failure');
    assert.equal(kvPuts, 0, 'no checkpoint or task state may be written after authorization-store failure');
    assert.equal(kvDeletes, 0, 'no pending/branch/task record may be deleted after authorization-store failure');
    assert.equal(githubRequests.filter(request => request.method !== 'GET').length, 0,
      'no GitHub write, preview dispatch or merge request may occur after task-store failure');
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('TSP-072: actual Worker pending route distinguishes pending KV outage from a genuinely absent pending record', async () => {
  const { default: worker } = await import('../worker.js');
  const pendingKey = 'code:pend:owner:owner/app';
  const autoDebugKey = 'code:auto-debug-result:owner:owner/app';
  const data = new Map([['token:owner-token', 'owner']]);
  let failPendingRead = true, pendingReads = 0, autoDebugReads = 0, puts = 0, deletes = 0, githubCalls = 0;
  const kv = {
    async get(key, type) {
      key = String(key);
      if (key === pendingKey) {
        pendingReads++;
        if (failPendingRead) throw new Error('pending KV unavailable');
      }
      if (key === autoDebugKey) autoDebugReads++;
      const value = data.get(key);
      if (value == null) return null;
      return type === 'json' ? JSON.parse(String(value)) : value;
    },
    async put(key, value) { puts++; data.set(String(key), String(value)); },
    async delete(key) { deletes++; data.delete(String(key)); },
    async list({ prefix = '' } = {}) {
      return { keys: [...data.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })) };
    }
  };
  const env = { KV: kv, CODE_OWNER: 'owner', CODE_REPOS: 'owner/app', GH_PAT: 'test-only' };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    githubCalls++;
    return new Response(JSON.stringify({ message: 'unexpected GitHub request' }), {
      status: 404, headers: { 'Content-Type': 'application/json' }
    });
  };
  const request = () => new Request('https://worker.test/api/code/pending?repo=owner%2Fapp', {
    headers: { Authorization: 'Bearer owner-token' }
  });
  try {
    const outage = await worker.fetch(request(), env, {});
    assert.equal(outage.status, 503, 'pending KV outage must not be presented as an empty pending list');
    assert.match((await outage.json()).msg, /读取持久化待处理任务状态失败/);
    assert.equal(pendingReads, 1);
    assert.equal(autoDebugReads, 0, 'must stop before reading the secondary auto-debug result as if pending were absent');
    assert.equal(githubCalls, 0);
    assert.equal(puts, 0);
    assert.equal(deletes, 0);

    failPendingRead = false;
    const missing = await worker.fetch(request(), env, {});
    assert.equal(missing.status, 200);
    const payload = await missing.json();
    assert.equal(payload.pending, null, 'a successful KV read with no record is a genuine empty state');
    assert.equal(pendingReads, 2);
    assert.equal(autoDebugReads, 1);
    assert.equal(githubCalls, 0);
    assert.equal(puts, 0);
    assert.equal(deletes, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
