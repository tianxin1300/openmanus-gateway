'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Guard the trigger map: duplicate YAML keys can leave an Actions run with zero jobs.
test('test-project workflow declares workflow_dispatch exactly once', () => {
  const source = fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8');
  const declarations = source.match(/^  workflow_dispatch:\s*$/gm) || [];
  assert.equal(declarations.length, 1, 'duplicate workflow_dispatch YAML keys can invalidate workflow loading');
  assert.match(source, /^  pull_request:\s*$/m);
  assert.match(source, /^  push:\s*$/m);
});


test('AgentOS production rollout relay exception is restricted to explicit main-only authorized PR comments', () => {
  const source = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(source, /agentos_production_rollout = \(/);
  assert.match(source, /lower in \{"deploy-worker\.yml", "deploy-project\.yml"\}/);
  assert.match(source, /os\.environ\["EVENT_NAME"\] == "issue_comment"/);
  assert.match(source, /ref == "main"/);
  assert.match(source, /set\(inputs\) == \{"request_id", "ref"\}/);
  assert.match(source, /inputs\.get\("ref"\) == "main"/);
  assert.match(source, /agentos-rollout-\[0-9\]\{8\}/);
  assert.match(source, /lower in \{"deploy-worker\.yml", "deploy-project\.yml"\} and not agentos_production_rollout/);
  assert.match(source, /Production deploy requires the explicit AgentOS main rollout request/);
});
