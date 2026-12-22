'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../ops/worker-binding-manifest.json'), 'utf8'));

test('WORKER-BINDING-GUARD-01: manifest is a values-free exact production binding inventory', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  const validated = guard.validateManifest(manifest);
  assert.equal(validated.bindings.length, 60);
  assert.equal(validated.bindings.filter((item) => item.type === 'plain_text').length, 51);
  assert.equal(validated.bindings.filter((item) => item.type === 'secret_text').length, 5);
  assert.equal(validated.bindings.filter((item) => item.type === 'durable_object_namespace').length, 2);
  assert.equal(validated.bindings.filter((item) => item.type === 'kv_namespace').length, 1);
  assert.equal(validated.bindings.filter((item) => item.type === 'service').length, 1);
  assert.ok(!JSON.stringify(manifest).includes('"value"'));
});

test('WORKER-BINDING-GUARD-02: exact names and types pass', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  assert.deepEqual(guard.compareBindings(manifest.bindings, manifest.bindings), {
    ok: true, missing: [], unexpected: [], typeChanged: []
  });
});

test('WORKER-BINDING-GUARD-03: a missing binding is detected', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  const actual = manifest.bindings.filter((item) => item.name !== 'MY_GITHUB_MCP');
  const diff = guard.compareBindings(actual, manifest.bindings);
  assert.equal(diff.ok, false);
  assert.deepEqual(diff.missing, ['MY_GITHUB_MCP']);
});

test('WORKER-BINDING-GUARD-04: changing a binding type is detected', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  const actual = manifest.bindings.map((item) => item.name === 'AGENT_TOOL_KEY'
    ? { ...item, type: 'secret_text' } : item);
  const diff = guard.compareBindings(actual, manifest.bindings);
  assert.equal(diff.ok, false);
  assert.deepEqual(diff.typeChanged, [{ name: 'AGENT_TOOL_KEY', expected: 'plain_text', actual: 'secret_text' }]);
});

test('WORKER-BINDING-GUARD-05: unexpected bindings are blocked pending manifest review', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  const actual = [...manifest.bindings, { name: 'UNREVIEWED_BINDING', type: 'plain_text' }];
  const diff = guard.compareBindings(actual, manifest.bindings);
  assert.equal(diff.ok, false);
  assert.deepEqual(diff.unexpected, ['UNREVIEWED_BINDING']);
});

test('WORKER-BINDING-GUARD-06: pre-deploy drift blocks deploy before Wrangler is called', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  let deployCalls = 0;
  await assert.rejects(() => guard.runGuardedDeploy({
    manifest,
    getBindings: async () => manifest.bindings.slice(1),
    getPreviousVersionId: async () => '11111111-1111-4111-8111-111111111111',
    deploy: async () => { deployCalls++; },
    rollback: async () => {}
  }), /Pre-deploy binding guard blocked deployment/);
  assert.equal(deployCalls, 0);
});

test('WORKER-BINDING-GUARD-07: post-deploy binding loss triggers rollback and fails the build', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  const previousVersion = '11111111-1111-4111-8111-111111111111';
  let reads = 0;
  let rollbackTarget = null;
  let deployCalls = 0;
  await assert.rejects(() => guard.runGuardedDeploy({
    manifest,
    getBindings: async () => {
      reads++;
      return reads === 2 ? manifest.bindings.filter((item) => item.name !== 'MY_GITHUB_MCP') : manifest.bindings;
    },
    getPreviousVersionId: async () => previousVersion,
    deploy: async () => { deployCalls++; },
    rollback: async (versionId) => { rollbackTarget = versionId; },
    verifyRollback: async () => previousVersion
  }), /automatic rollback completed and verified/);
  assert.equal(deployCalls, 1);
  assert.equal(rollbackTarget, previousVersion);
  assert.equal(reads, 3);
});

test('WORKER-BINDING-GUARD-08: intact bindings allow deployment without rollback', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  let rollbackCalls = 0;
  const result = await guard.runGuardedDeploy({
    manifest,
    getBindings: async () => manifest.bindings,
    getPreviousVersionId: async () => '11111111-1111-4111-8111-111111111111',
    deploy: async () => {},
    rollback: async () => { rollbackCalls++; }
  });
  assert.equal(result.ok, true);
  assert.equal(result.bindingCount, 60);
  assert.equal(rollbackCalls, 0);
});

test('WORKER-BINDING-GUARD-09: failed rollback verification is surfaced as a hard failure', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  let reads = 0;
  await assert.rejects(() => guard.runGuardedDeploy({
    manifest,
    getBindings: async () => {
      reads++;
      return reads === 2 ? manifest.bindings.filter((item) => item.name !== 'KV') : manifest.bindings;
    },
    getPreviousVersionId: async () => '11111111-1111-4111-8111-111111111111',
    deploy: async () => {},
    rollback: async () => {},
    verifyRollback: async () => '22222222-2222-4222-8222-222222222222'
  }), /automatic rollback also failed/);
});


test('WORKER-BINDING-GUARD-10: deploy command failure still performs post-deploy verification', async () => {
  const guard = await import('../scripts/worker-binding-guard.mjs');
  await assert.rejects(() => guard.runGuardedDeploy({
    manifest,
    getBindings: async () => manifest.bindings,
    getPreviousVersionId: async () => '11111111-1111-4111-8111-111111111111',
    deploy: async () => { throw new Error('simulated deploy command failure'); },
    rollback: async () => { assert.fail('rollback is not needed when bindings remain intact'); }
  }), /deploy command failed; binding snapshot remains intact/);
});
