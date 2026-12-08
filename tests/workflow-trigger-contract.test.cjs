'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Guard the trigger map: duplicate YAML keys can leave an Actions run with zero jobs.
test('test-project validates on PR/manual entry and does not rerun on main merge push', () => {
  const source = fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8');
  const declarations = source.match(/^  workflow_dispatch:\s*$/gm) || [];
  assert.equal(declarations.length, 1, 'duplicate workflow_dispatch YAML keys can invalidate workflow loading');
  assert.match(source, /^  pull_request:\s*$/m);
  assert.doesNotMatch(source, /^  push:\s*$/m, 'main merge must not repeat validation already completed on the PR merge tree');
});

test('inline run scalars do not contain YAML mapping indicators', () => {
  const workflowDir = path.join(__dirname, '../.github/workflows');
  const files = fs.readdirSync(workflowDir).filter(name => name.endsWith('.yml') || name.endsWith('.yaml'));
  for (const name of files) {
    const source = fs.readFileSync(path.join(workflowDir, name), 'utf8');
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      const match = line.match(/^\s*run:\s+(?![|>])(.+)$/);
      if (!match) continue;
      assert.doesNotMatch(match[1], /:\\s/, `${name}:${index + 1} has a colon-space in an inline YAML run scalar; use run: | instead`);
    }
  }
});


test('production deployment dispatch is restricted to the two existing main-only workflows', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /production_deploys = \{"deploy-project\.yml", "deploy-worker\.yml"\}/);
  assert.match(relay, /if ref != "main" or set\(inputs\) != \{"ref", "request_id"\} or inputs\.get\("ref"\) != "main":/);
  assert.match(relay, /agentos-main-\[a-z0-9-\]\{8,120\}/);
  assert.match(relay, /blocked = \{"apply-v105\.yml"\}/);
  assert.match(relay, /lower not in production_deploys and not any\(re\.fullmatch\(p, lower\) for p in category_patterns\)/);
});


test('relay skips only overlapping test-project dispatches for the same source commit', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /request\["workflow"\] == "test-project\.yml"/);
  assert.match(relay, /run\.get\("head_sha"\) == target_sha/);
  assert.match(relay, /run\.get\("status"\) in \{"queued", "in_progress"\}/);
  assert.match(relay, /SKIP_DUPLICATE_ACTIVE_DISPATCH/);
  assert.match(relay, /Completed runs remain retryable/);
});


test('dispatch relay serializes requests for the same relay thread or manual target', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /^concurrency:\\s*$/m);
  assert.match(relay, /group: controlled-workflow-dispatch-relay-\\$\\{\\{/);
  assert.match(relay, /cancel-in-progress: false/);
  assert.match(relay, /github\\.event\\.issue\\.number \\|\\| format\\(/);
});

test('installation preparation is a single exact Relay exception with explicit one-run approval', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /explicit_installation_prepare = lower == "installation-environment-prepare\\.yml"/);
  assert.match(relay, /not explicit_installation_prepare/);
  assert.match(relay, /required = \\{"request_id", "ref", "authorize_installation"\\}/);
  assert.match(relay, /set\\(inputs\\) != required or ref != "main" or inputs\\.get\\("ref"\\) != "main" or inputs\\.get\\("authorize_installation"\\) != "yes"/);
  assert.match(relay, /preview-env-\\[a-z0-9-\\]\\{8,80\\}/);
});
