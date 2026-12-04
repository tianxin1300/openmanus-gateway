'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('local Worker E2E respects the global freeze and consumes only prepared tooling', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'workbench-local-runtime-e2e.yml'), 'utf8');
  assert.match(workflow, /local-worker-runtime:\s+if: \$\{\{ vars\.GLOBAL_INSTALLATION_FREEZE == 'false' \}\}/);
  assert.match(workflow, /installation-freeze-status:\s+if: \$\{\{ vars\.GLOBAL_INSTALLATION_FREEZE != 'false' && github\.event_name == 'workflow_dispatch' \}\}/);
  assert.match(workflow, /uses: \.\/\.github\/actions\/installation-cache/);
  assert.match(workflow, /\.\/node_modules\/\.bin\/wrangler dev --local/);
  assert.match(workflow, /cancel-in-progress: true/);
  assert.doesNotMatch(workflow, /^\\s{2}push:/m);
  assert.match(workflow, /BLOCKED_BY_EXECUTION_GOVERNANCE/);
  assert.doesNotMatch(workflow, /npm ci|npm install|npx --yes|setup-node/);
});
