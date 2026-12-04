'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('local Worker E2E has no push trigger and requires both runtime gates', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'workbench-local-runtime-e2e.yml'), 'utf8');
  assert.ok(workflow.includes("vars.GLOBAL_INSTALLATION_FREEZE == 'false' && vars.AUTOMATION_BUILD_ENABLED == 'true'"));
  assert.ok(workflow.includes("vars.GLOBAL_INSTALLATION_FREEZE != 'false' || vars.AUTOMATION_BUILD_ENABLED != 'true'"));
  assert.ok(workflow.includes('uses: ./.github/actions/installation-cache'));
  assert.ok(workflow.includes('./node_modules/.bin/wrangler dev --local'));
  assert.match(workflow, /cancel-in-progress: true/);
  assert.doesNotMatch(workflow, /^  push:/m);
  assert.ok(workflow.includes('BLOCKED_BY_EXECUTION_GOVERNANCE'));
  assert.doesNotMatch(workflow, /npm ci|npm install|npx --yes|setup-node/);
});
