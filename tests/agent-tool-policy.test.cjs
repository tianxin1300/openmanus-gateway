'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const start = worker.indexOf('function fsToolPolicyCheck(');
const end = worker.indexOf('const fsIsWrite =', start);
assert.ok(start >= 0 && end > start, 'server-side tool policy helper exists');
const source = worker.slice(start, end);

function policyFor(tool, args, registry = [tool]) {
  const sandbox = { FS_TOOLS: registry, Set, Array, Object, String };
  vm.runInNewContext(source + '\nglobalThis.check = fsToolPolicyCheck;', sandbox);
  return sandbox.check(tool, args);
}

test('TOOL-POLICY-001: only the exact registered tool object is accepted', () => {
  const registered = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(registered, { query: 'x' }).ok, true);
  const foreign = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(foreign, { query: 'x' }, [registered]).reason, 'tool_not_registered');
});

test('TOOL-POLICY-002: malformed argument containers fail closed', () => {
  const tool = { name: 'read_data', params: 'query: search text' };
  assert.equal(policyFor(tool, null).reason, 'args_not_object');
  assert.equal(policyFor(tool, ['x']).reason, 'args_not_object');
});

test('TOOL-POLICY-003: undeclared top-level arguments are rejected', () => {
  const tool = { name: 'read_data', params: 'query: search text; limit: result count' };
  assert.equal(policyFor(tool, { query: 'x', limit: 3 }).ok, true);
  const result = policyFor(tool, { query: 'x', bypass: true });
  assert.equal(result.reason, 'unknown_args');
  assert.deepEqual(Array.from(result.fields), ['bypass']);
});

test('TOOL-POLICY-004: the policy gate runs before confirmation, ownership checks and tool side effects', () => {
  const execAt = worker.indexOf('async function fsAgentExec(');
  const gateAt = worker.indexOf('const policy = fsToolPolicyCheck(tool, args);', execAt);
  const dangerAt = worker.indexOf('const danger =', execAt);
  const runAt = worker.indexOf('return await tool.run(cx, args)', execAt);
  assert.ok(execAt >= 0 && gateAt > execAt && dangerAt > gateAt && runAt > dangerAt);
});
