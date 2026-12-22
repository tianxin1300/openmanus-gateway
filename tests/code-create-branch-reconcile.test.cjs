'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { createHash, generateKeyPairSync } = require('node:crypto');

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.from(content, 'utf8');
    const deflated = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(deflated.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(deflated.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, deflated);
    centralParts.push(central);
    offset += local.length + deflated.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(centralParts.length, 8);
  eocd.writeUInt16LE(centralParts.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeKV(seed = {}) {
  const rows = new Map();
  for (const [k, v] of Object.entries(seed)) {
    rows.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return {
    rows,
    async get(key, type) {
      const val = rows.get(String(key));
      if (val == null) return null;
      return type === 'json' ? JSON.parse(String(val)) : String(val);
    },
    async put(key, value) {
      rows.set(String(key), String(value));
    },
    async delete(key) {
      rows.delete(String(key));
    },
    async list({ prefix = '', limit = 1000 } = {}) {
      const keys = [...rows.keys()].filter(k => k.startsWith(prefix)).slice(0, limit).map(name => ({ name }));
      return { keys, list_complete: true };
    }
  };
}

function makeDOStorage() {
  const data = new Map();
  let alarm = null;
  const storage = {
    data,
    getAlarm: () => alarm,
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : undefined; },
    async put(key, value) { data.set(key, structuredClone(value)); },
    async delete(key) { data.delete(key); },
    async setAlarm(ts) { alarm = ts; },
    async deleteAlarm() { alarm = null; },
    async transaction(fn) { return fn(storage); }
  };
  return storage;
}

function makeGitHubAppSeed(user, repo, token) {
  const userHash = createHash('sha256').update(user).digest('hex');
  return {
    ['token:' + token]: user,
    ['github:app:installation:v1:' + userHash]: {
      version: 1,
      user,
      installation_id: '193439823',
      account_login: 'tianxin1300',
      account_type: 'User',
      repository_selection: 'selected',
      selected_repository_ids: ['1'],
      repositories: [{ id: '1', owner: 'tianxin1300', full_name: repo, name: 'openmanus-gateway', private: true }],
      updated_at: '2026-12-22T00:00:00.000Z'
    }
  };
}

function installGitHubAppMocks(repo, handler) {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/access_tokens')) {
      return new Response(JSON.stringify({ token: 'ghs_mock', expires_at: '2099-01-01T00:00:00Z', permissions: { contents: 'read', pull_requests: 'write', actions: 'write', metadata: 'read' } }), { status: 201 });
    }
    if (u.endsWith('/app/installations/193439823')) {
      return new Response(JSON.stringify({ id: 193439823, account: { login: 'tianxin1300', type: 'User' }, repository_selection: 'selected', permissions: { contents: 'read', pull_requests: 'write', actions: 'write', metadata: 'read' } }), { status: 200 });
    }
    if (u.includes('/installation/repositories')) {
      return new Response(JSON.stringify({ total_count: 1, repositories: [{ id: 1, name: 'openmanus-gateway', full_name: repo, owner: { login: 'tianxin1300' }, private: true, default_branch: 'main' }] }), { status: 200 });
    }
    if (u.endsWith('/repos/' + repo)) {
      return new Response(JSON.stringify({ id: 1, name: 'openmanus-gateway', full_name: repo, owner: { login: 'tianxin1300' }, private: true, default_branch: 'main' }), { status: 200 });
    }
    return handler(u, init);
  };
  return () => { globalThis.fetch = origFetch; };
}

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const TEST_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

function makeBaseEnv(kv, user, repo, extra = {}) {
  return {
    KV: kv,
    CODE_OWNER: user,
    CODE_REPOS: repo,
    GITHUB_APP_ID: '12345',
    GITHUB_APP_CLIENT_ID: 'Iv1.testclient',
    GITHUB_APP_CLIENT_SECRET: 'test-client-secret',
    GITHUB_APP_PRIVATE_KEY: TEST_PEM,
    GITHUB_APP_SLUG: 'openmanus-test',
    MCP_DISPATCH_TOKEN: 'mcp-secret',
    ...extra
  };
}

test('CREATE-BRANCH-RECONCILE-01: watchMcp accepts create_branch artifact with changed_paths=[] without commit diff and /api/code/mcp/status returns needs_resume=true, resume_phase=save_file', async () => {
  const { default: worker, CodeRunnerDO } = await import('../worker.js');
  const user = '19279885917';
  const token = 'tok-cb-01';
  const repo = 'tianxin1300/openmanus-gateway';
  const taskId = 'task-df94a19d-99c4-48cd-b3a7-e4d780b1a4da';
  const reqId = 'mcp-ee2c6181b06af1e8f10d3e285c52b1805c4a3efd639a0f1f';
  const branch = 'code/openmanus-gateway-1797897874494-c39c26bde342b8fc';
  const baseSha = 'b60f4f5f36d604b482a62d27c476ca7d157cdf6d';
  const runId = '50931415693';
  const relayRunId = '50931386828';
  const artifactId = '17494530706';

  const zipBuf = buildZip({
    'workbench-result.json': JSON.stringify({
      request_id: reqId,
      operation: 'create_branch',
      branch,
      commit_sha: baseSha,
      changed_paths: []
    }),
    'workbench-run.log': `RESULT_COMMIT_SHA=${baseSha}\nRESULT_REQUEST_ID=${reqId}\n`
  });

  const targetInputs = {
    operation: 'create_branch',
    repo,
    branch,
    base_ref: 'main',
    allowed_paths_json: JSON.stringify(['docs/acceptance/task-sha-live-trial.md']),
    expected_head_sha: baseSha,
    task_id: taskId,
    request_id: reqId
  };
  const taskKey = `code:task:${user}:${repo}:${taskId}`;
  const kv = makeKV({
    ...makeGitHubAppSeed(user, repo, token),
    [taskKey]: {
      task_id: taskId,
      owner_user: user,
      repo,
      status: 'running',
      stage: 'runner_executing',
      branch,
      base_sha: baseSha,
      relay_run_id: relayRunId,
      target_run_id: runId,
      task_manifest: { version: 1, objective: 'Live trial', base_ref: 'main', allowed_paths: ['docs/acceptance/task-sha-live-trial.md'], expected_outputs: ['pr'], exit_checks: ['verify'], created_at: '2026-12-22T00:03:25.000Z' },
      checkpoint: { version: 1, base_ref: 'main', base_sha: baseSha, branch, files: { 'docs/acceptance/task-sha-live-trial.md': { base_blob_sha: null } } },
      resume_state: { phase: 'create_branch', request_id: reqId, branch, base_ref: 'main', base_sha: baseSha },
      mcp_request: {
        request_id: reqId,
        task_id: taskId,
        repo,
        attempt: 1,
        tool: 'dispatch_workflow',
        target_workflow: 'workbench-github-write.yml',
        target_ref: 'main',
        target_inputs: targetInputs,
        relay_run_id: relayRunId,
        target_run_id: runId,
        status: 'running'
      },
      events: []
    }
  });

  const storage = makeDOStorage();
  const initialRecord = {
    kind: 'mcp',
    request_id: reqId,
    owner_user: user,
    repo,
    task_id: taskId,
    tool: 'dispatch_workflow',
    target_workflow: 'workbench-github-write.yml',
    target_ref: 'main',
    target_request_id: reqId,
    relay_run_id: relayRunId,
    target_run_id: runId,
    operation: 'create_branch',
    branch,
    base_sha: baseSha,
    status: 'running',
    watch_attempts: 0,
    text: JSON.stringify({ status: 'running', relay_run_id: relayRunId, target_run_id: runId })
  };
  await storage.put('runner', initialRecord);
  await storage.put('active', { request_id: reqId, lease_expires_at: Date.now() + 60000 });

  const env = makeBaseEnv(kv, user, repo, {
    CODE_RUNNER: {
      idFromName: name => name,
      get: () => ({
        async fetch(req, init) {
          return doInstance.fetch(req instanceof Request ? req : new Request(req, init));
        }
      })
    },
    MY_GITHUB_MCP: {
      async fetch() {
        throw new Error('MY_GITHUB_MCP must not be called when replaying completed CodeRunnerDO record');
      }
    }
  });
  const doInstance = new CodeRunnerDO({ storage }, env);

  const calls = [];
  const restore = installGitHubAppMocks(repo, async (u, init) => {
    calls.push({ url: u, headers: init && init.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {}, redirect: init && init.redirect });
    if (u.endsWith('/actions/runs/' + runId)) {
      return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: baseSha, html_url: `https://github.com/${repo}/actions/runs/${runId}` }), { status: 200 });
    }
    if (u.includes('/actions/runs/' + runId + '/jobs')) {
      return new Response(JSON.stringify({ jobs: [{ id: 1, name: 'Execute', status: 'completed', conclusion: 'success', steps: [] }] }), { status: 200 });
    }
    if (u.includes('/actions/runs/' + runId + '/artifacts')) {
      return new Response(JSON.stringify({ artifacts: [{ id: Number(artifactId), name: 'workbench-result-' + reqId, expired: false, size_in_bytes: zipBuf.length, created_at: '2026-12-22T00:05:26Z' }] }), { status: 200 });
    }
    if (u.endsWith('/actions/artifacts/' + artifactId + '/zip')) {
      assert.equal(init.redirect, 'manual', 'artifact zip fetch must use manual redirect to avoid leaking auth header');
      return new Response(null, { status: 302, headers: { Location: 'https://blob.example.test/artifact.zip?sig=mock' } });
    }
    if (u === 'https://blob.example.test/artifact.zip?sig=mock') {
      const hdrs = new Headers(init && init.headers || {});
      assert.equal(hdrs.get('authorization'), null, 'signed storage redirect must not receive GitHub Authorization header');
      return new Response(zipBuf, { status: 200, headers: { 'Content-Type': 'application/zip' } });
    }
    if (u.endsWith('/git/ref/heads/' + branch.split('/').map(encodeURIComponent).join('/'))) {
      return new Response(JSON.stringify({ object: { sha: baseSha } }), { status: 200 });
    }
    if (u.endsWith('/actions/runs/' + relayRunId)) {
      return new Response(JSON.stringify({ id: Number(relayRunId), status: 'completed', conclusion: 'success', html_url: `https://github.com/${repo}/actions/runs/${relayRunId}` }), { status: 200 });
    }
    if (u.includes('/commits/')) {
      assert.fail('create_branch reconciliation must NOT fetch commit diff: ' + u);
    }
    return new Response(JSON.stringify({ ok: false, url: u }), { status: 404 });
  });

  try {
    await doInstance.watchMcp(await storage.get('runner'));
    const saved = await storage.get('runner');
    assert.equal(saved.status, 'completed', JSON.stringify(saved));
    assert.equal(saved.conclusion, 'success');
    assert.equal(saved.evidence_valid, true);
    assert.equal(saved.evidence_error, '');
    assert.equal(saved.operation, 'create_branch');
    assert.equal(saved.branch, branch);
    assert.equal(saved.commit_sha, baseSha);
    assert.deepEqual(saved.changed_paths, []);
    assert.equal(saved.branch_verified, true);
    assert.equal(saved.branch_head_sha, baseSha);
    assert.equal(saved.diff, undefined);
    assert.equal(saved.watch_attempts, 1);
    assert.equal(await storage.get('active'), undefined, 'active lock must be cleared on completion');
    assert.equal(storage.getAlarm(), null, 'alarm must be cleared on completion');
    assert.equal(calls.some(c => c.url.includes('/commits/')), false);

    // Confirm CodeRunnerDO update with completed create_branch & evidence_valid=true does NOT reschedule diff watch
    const updRes = await doInstance.fetch(new Request('https://runner/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed', conclusion: 'success', commit_sha: baseSha, operation: 'create_branch' })
    }));
    assert.equal(updRes.status, 200);
    assert.equal(storage.getAlarm(), null, 'create_branch must not schedule alarm just because diff is absent');

    // Confirm /api/code/mcp/status replays completed record and returns needs_resume=true, resume_phase=save_file
    const statusRes = await worker.fetch(new Request(`https://worker.test/api/code/mcp/status?task_id=${taskId}&repo=${encodeURIComponent(repo)}`, {
      headers: { Authorization: 'Bearer ' + token }
    }), env, { waitUntil() {} });
    const statusJson = await statusRes.json();
    assert.equal(statusRes.status, 200, JSON.stringify(statusJson));
    assert.equal(statusJson.status, 'completed', JSON.stringify(statusJson));
    assert.equal(statusJson.operation, 'create_branch');
    assert.equal(statusJson.needs_resume, true);
    assert.equal(statusJson.resume_phase, 'save_file');
    assert.equal(statusJson.commit_sha, '', 'create_branch base SHA must not be exposed as a new commit SHA');
    assert.equal(statusJson.base_sha, baseSha);
  } finally {
    restore();
  }
});

test('CREATE-BRANCH-RECONCILE-02: watchMcp handles legacy record without operation field using validated create_branch artifact', async () => {
  const { CodeRunnerDO } = await import('../worker.js');
  const user = '19279885917';
  const repo = 'tianxin1300/openmanus-gateway';
  const reqId = 'mcp-ee2c6181b06af1e8f10d3e285c52b1805c4a3efd639a0f1f';
  const branch = 'code/openmanus-gateway-1797897874494-c39c26bde342b8fc';
  const baseSha = 'b60f4f5f36d604b482a62d27c476ca7d157cdf6d';
  const runId = '50931415693';

  const zipBuf = buildZip({
    'workbench-result.json': JSON.stringify({
      request_id: reqId,
      operation: 'create_branch',
      branch,
      commit_sha: baseSha,
      changed_paths: []
    })
  });

  const storage = makeDOStorage();
  await storage.put('runner', {
    kind: 'mcp',
    request_id: reqId,
    owner_user: user,
    repo,
    task_id: 'task-df94a19d-99c4-48cd-b3a7-e4d780b1a4da',
    target_workflow: 'workbench-github-write.yml',
    target_run_id: runId,
    status: 'running',
    watch_attempts: 0
  });
  const doInstance = new CodeRunnerDO({ storage }, makeBaseEnv(makeKV(makeGitHubAppSeed(user, repo, 'tok')), user, repo));

  const restore = installGitHubAppMocks(repo, async (u, init) => {
    if (u.endsWith('/actions/runs/' + runId)) return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: baseSha }), { status: 200 });
    if (u.includes('/jobs')) return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    if (u.includes('/artifacts?per_page=100')) return new Response(JSON.stringify({ artifacts: [{ id: 17494530706, name: 'workbench-result-' + reqId, expired: false }] }), { status: 200 });
    if (u.endsWith('/zip')) return new Response(zipBuf, { status: 200 });
    if (u.endsWith('/git/ref/heads/' + branch.split('/').map(encodeURIComponent).join('/'))) return new Response(JSON.stringify({ object: { sha: baseSha } }), { status: 200 });
    if (u.includes('/commits/')) assert.fail('must not fetch commit diff for create_branch');
    return new Response('{}', { status: 404 });
  });

  try {
    await doInstance.watchMcp(await storage.get('runner'));
    const saved = await storage.get('runner');
    assert.equal(saved.status, 'completed');
    assert.equal(saved.evidence_valid, true);
    assert.equal(saved.operation, 'create_branch');
    assert.deepEqual(saved.changed_paths, []);
    assert.equal(saved.branch_verified, true);
  } finally {
    restore();
  }
});

test('CREATE-BRANCH-RECONCILE-03: watchMcp fails closed when create_branch artifact operation mismatches or branch ref is missing/wrong SHA', async () => {
  const { CodeRunnerDO } = await import('../worker.js');
  const user = '19279885917';
  const repo = 'tianxin1300/openmanus-gateway';
  const reqId = 'mcp-111111111111111111111111111111111111111111111111';
  const branch = 'code/openmanus-gateway-mismatch';
  const baseSha = 'b60f4f5f36d604b482a62d27c476ca7d157cdf6d';
  const wrongSha = 'a'.repeat(40);
  const runId = '50931415699';

  // Case A: artifact operation mismatch
  const mismatchZip = buildZip({
    'workbench-result.json': JSON.stringify({
      request_id: reqId,
      operation: 'patch_file',
      branch,
      commit_sha: baseSha,
      changed_paths: ['docs/a.md']
    })
  });
  const storageA = makeDOStorage();
  await storageA.put('runner', {
    kind: 'mcp', request_id: reqId, owner_user: user, repo, task_id: 'task-mismatch',
    target_workflow: 'workbench-github-write.yml', target_run_id: runId,
    operation: 'create_branch', branch, base_sha: baseSha, status: 'running', watch_attempts: 39
  });
  const doA = new CodeRunnerDO({ storage: storageA }, makeBaseEnv(makeKV(makeGitHubAppSeed(user, repo, 'tok')), user, repo));
  let restore = installGitHubAppMocks(repo, async (u) => {
    if (u.endsWith('/actions/runs/' + runId)) return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: baseSha }), { status: 200 });
    if (u.includes('/jobs')) return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    if (u.includes('/artifacts?per_page=100')) return new Response(JSON.stringify({ artifacts: [{ id: 1, name: 'workbench-result-' + reqId, expired: false }] }), { status: 200 });
    if (u.endsWith('/zip')) return new Response(mismatchZip, { status: 200 });
    return new Response('{}', { status: 404 });
  });
  try {
    await doA.watchMcp(await storageA.get('runner'));
    const saved = await storageA.get('runner');
    assert.equal(saved.status, 'failed');
    assert.equal(saved.evidence_valid, false);
    assert.equal(saved.evidence_error, 'artifact_operation_mismatch');
  } finally {
    restore();
  }

  // Case B: branch ref SHA mismatch
  const okZip = buildZip({
    'workbench-result.json': JSON.stringify({
      request_id: reqId,
      operation: 'create_branch',
      branch,
      commit_sha: baseSha,
      changed_paths: []
    })
  });
  const storageB = makeDOStorage();
  await storageB.put('runner', {
    kind: 'mcp', request_id: reqId, owner_user: user, repo, task_id: 'task-sha-mismatch',
    target_workflow: 'workbench-github-write.yml', target_run_id: runId,
    operation: 'create_branch', branch, base_sha: baseSha, status: 'running', watch_attempts: 39
  });
  const doB = new CodeRunnerDO({ storage: storageB }, makeBaseEnv(makeKV(makeGitHubAppSeed(user, repo, 'tok')), user, repo));
  restore = installGitHubAppMocks(repo, async (u) => {
    if (u.endsWith('/actions/runs/' + runId)) return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: baseSha }), { status: 200 });
    if (u.includes('/jobs')) return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    if (u.includes('/artifacts?per_page=100')) return new Response(JSON.stringify({ artifacts: [{ id: 2, name: 'workbench-result-' + reqId, expired: false }] }), { status: 200 });
    if (u.endsWith('/zip')) return new Response(okZip, { status: 200 });
    if (u.includes('/git/ref/heads/')) return new Response(JSON.stringify({ object: { sha: wrongSha } }), { status: 200 });
    return new Response('{}', { status: 404 });
  });
  try {
    await doB.watchMcp(await storageB.get('runner'));
    const saved = await storageB.get('runner');
    assert.equal(saved.status, 'failed');
    assert.equal(saved.evidence_valid, false);
    assert.equal(saved.evidence_error, 'create_branch_ref_sha_mismatch');
  } finally {
    restore();
  }
});

test('CREATE-BRANCH-RECONCILE-04: save_file/patch_file still requires commit diff and fails closed when unavailable', async () => {
  const { CodeRunnerDO } = await import('../worker.js');
  const user = '19279885917';
  const repo = 'tianxin1300/openmanus-gateway';
  const reqId = 'mcp-222222222222222222222222222222222222222222222222';
  const branch = 'code/openmanus-gateway-save-file';
  const commitSha = 'c'.repeat(40);
  const runId = '50931415700';

  const zipBuf = buildZip({
    'workbench-result.json': JSON.stringify({
      request_id: reqId,
      operation: 'patch_file',
      branch,
      commit_sha: commitSha,
      changed_paths: ['docs/a.md']
    })
  });

  // Missing diff fails closed at poll 40 with target_result_artifact_or_commit_diff_unavailable
  const storageFail = makeDOStorage();
  await storageFail.put('runner', {
    kind: 'mcp', request_id: reqId, owner_user: user, repo, task_id: 'task-save-fail',
    target_workflow: 'workbench-github-write.yml', target_run_id: runId,
    operation: 'patch_file', branch, status: 'running', watch_attempts: 39
  });
  const doFail = new CodeRunnerDO({ storage: storageFail }, makeBaseEnv(makeKV(makeGitHubAppSeed(user, repo, 'tok')), user, repo));
  let restore = installGitHubAppMocks(repo, async (u) => {
    if (u.endsWith('/actions/runs/' + runId)) return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: commitSha }), { status: 200 });
    if (u.includes('/jobs')) return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    if (u.includes('/artifacts?per_page=100')) return new Response(JSON.stringify({ artifacts: [{ id: 3, name: 'workbench-result-' + reqId, expired: false }] }), { status: 200 });
    if (u.endsWith('/zip')) return new Response(zipBuf, { status: 200 });
    if (u.endsWith('/commits/' + commitSha)) return new Response(JSON.stringify({ message: 'not found' }), { status: 404 });
    return new Response('{}', { status: 404 });
  });
  try {
    await doFail.watchMcp(await storageFail.get('runner'));
    const saved = await storageFail.get('runner');
    assert.equal(saved.status, 'failed');
    assert.equal(saved.evidence_valid, false);
    assert.equal(saved.evidence_error, 'target_result_artifact_or_commit_diff_unavailable');
    assert.equal(saved.diff_error, 'commit_diff_http_404');
  } finally {
    restore();
  }

  // With valid diff, patch_file completes and schedules watch when diff missing
  const storageOk = makeDOStorage();
  await storageOk.put('runner', {
    kind: 'mcp', request_id: reqId, owner_user: user, repo, task_id: 'task-save-ok',
    target_workflow: 'workbench-github-write.yml', target_run_id: runId,
    operation: 'patch_file', branch, status: 'running', watch_attempts: 0
  });
  const doOk = new CodeRunnerDO({ storage: storageOk }, makeBaseEnv(makeKV(makeGitHubAppSeed(user, repo, 'tok')), user, repo));
  const schedRes = await doOk.fetch(new Request('https://runner/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'completed', conclusion: 'success', commit_sha: commitSha, operation: 'patch_file' })
  }));
  assert.equal(schedRes.status, 200);
  assert.ok(storageOk.getAlarm() !== null, 'patch_file without diff must still schedule watch alarm');

  restore = installGitHubAppMocks(repo, async (u) => {
    if (u.endsWith('/actions/runs/' + runId)) return new Response(JSON.stringify({ id: Number(runId), status: 'completed', conclusion: 'success', head_sha: commitSha }), { status: 200 });
    if (u.includes('/jobs')) return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    if (u.includes('/artifacts?per_page=100')) return new Response(JSON.stringify({ artifacts: [{ id: 4, name: 'workbench-result-' + reqId, expired: false }] }), { status: 200 });
    if (u.endsWith('/zip')) return new Response(zipBuf, { status: 200 });
    if (u.endsWith('/commits/' + commitSha)) {
      return new Response(JSON.stringify({ commit: { message: 'update a.md' }, files: [{ filename: 'docs/a.md', status: 'modified', additions: 1, deletions: 0, changes: 1, patch: '+ok' }] }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  });
  try {
    await doOk.watchMcp(await storageOk.get('runner'));
    const saved = await storageOk.get('runner');
    assert.equal(saved.status, 'completed');
    assert.equal(saved.evidence_valid, true);
    assert.equal(saved.diff.sha, commitSha);
    assert.deepEqual(saved.changed_paths, ['docs/a.md']);
  } finally {
    restore();
  }
});
