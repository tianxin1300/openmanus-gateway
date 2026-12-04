'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('diagnostic report labels its single-file smoke test accurately', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'diag_v110.py'), 'utf8');
  assert.match(script, /聚焦冒烟测试（仅 tests\/code-mode-providers\.test\.cjs；不是完整 npm test）/);
  assert.match(script, /"tests\/code-mode-providers\.test\.cjs"/);
  assert.doesNotMatch(script, /sec\("npm test（node --test tests\/\*\.cjs）"\)/);
});

test('consumer workflows restore a shared prepared cache and never install browsers or tooling', () => {
  const testProject = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'deploy-branch-preview.yml'), 'utf8');
  const prepare = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'installation-environment-prepare.yml'), 'utf8');
  const action = fs.readFileSync(path.join(__dirname, '..', '.github', 'actions', 'installation-cache', 'action.yml'), 'utf8');

  for (const [label, source] of [['test-project', testProject], ['branch-preview', branchPreview]]) {
    assert.ok(source.includes('uses: ./.github/actions/installation-cache'),
      label + ' must restore the prepared installation environment instead of installing');
    assert.ok(source.includes('playwright: "true"'),
      label + ' must request the prepared Playwright browser cache');
    assert.doesNotMatch(source, /npx --yes/, label + ' must not implicitly install packages through npx');
    assert.doesNotMatch(source, /playwright install(-deps)?/, label + ' must not install browsers or OS dependencies');
    assert.doesNotMatch(source, /npm install/, label + ' must not install packages');
  }

  // Cache keys are defined once in the shared action so every consumer stays aligned.
  assert.match(action, /installation-node22-\$\{\{ runner\.os \}\}-\$\{\{ hashFiles\('package-lock\.json'\) \}\}-playwright-1\.56\.1-wrangler-4\.135\.0/);
  assert.match(action, /installation-playwright-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-1\.56\.1-chromium-webkit-v1/);
  assert.match(action, /BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: prepared Node tooling cache is missing/);
  assert.match(action, /BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: prepared Playwright browser cache is incomplete/);

  // Only the authorized preparation workflow may install, and only on a cache miss.
  assert.match(prepare, /playwright install chromium webkit/);
  assert.match(prepare, /npm install --no-save/);
  assert.match(prepare, /if: steps\.browser-cache\.outputs\.cache-hit != 'true'/);
  assert.match(prepare, /if: steps\.node-cache\.outputs\.cache-hit != 'true'/);
});
