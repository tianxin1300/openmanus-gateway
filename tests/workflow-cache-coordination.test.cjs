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
  const codeAutoDebug = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'code-auto-debug-cloudflare-e2e.yml'), 'utf8');
  const prepare = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'installation-environment-prepare.yml'), 'utf8');
  const verifyProject = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'verify-project.yml'), 'utf8');
  const diagReport = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'diag-report.yml'), 'utf8');
  const cronAgent = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'cron-issue-agent.yml'), 'utf8');
  const action = fs.readFileSync(path.join(__dirname, '..', '.github', 'actions', 'installation-cache', 'action.yml'), 'utf8');

  for (const [label, source] of [['test-project', testProject], ['branch-preview', branchPreview], ['code-auto-debug', codeAutoDebug]]) {
    assert.ok(source.includes('uses: ./.github/actions/installation-cache'),
      label + ' must restore the prepared installation environment instead of installing');
    assert.doesNotMatch(source, /npx --yes/, label + ' must not implicitly install packages through npx');
    assert.doesNotMatch(source, /playwright install(-deps)?/, label + ' must not install browsers or OS dependencies');
    assert.doesNotMatch(source, /npm install/, label + ' must not install packages');
  }

  // The main-branch fast path needs no browser or deployment tooling. PR E2E
  // keeps the full prepared environment, and the standalone preview consumes it.
  assert.ok(testProject.includes('fast-validation:'));
  const fastJob = testProject.split('  fast-validation:')[1]?.split('  test:')[0] || '';
  assert.ok(fastJob.includes('actions/cache/restore@v4'));
  assert.ok(fastJob.includes('actions/cache/save@v4'));
  assert.ok(fastJob.includes('REUSED_PREVIOUS_SUCCESSFUL_EVIDENCE'));
  assert.doesNotMatch(fastJob, /^    if:/m,
    'dependency-free fast validation must not be job-gated by the installation freeze');
  assert.ok(fastJob.includes("git rev-parse 'HEAD^{tree}'"));
  assert.ok(fastJob.includes('evidence.sourceTree === process.env.SOURCE_TREE_SHA'));
  assert.match(fastJob, /fast-validation-v1-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-node22-\$\{\{ steps\.source-tree\.outputs\.tree \}\}/);
  assert.doesNotMatch(testProject, /^  push:/m,
    'main merge must not rerun the same validation already completed on its PR merge tree');
  assert.ok(testProject.includes('needs: fast-validation'));
  assert.ok(testProject.includes('npm test'));
  assert.ok(testProject.includes('npm run build'));
  assert.match(testProject, /name: browser and GitHub API E2E \(prepared environment only\)/);
  assert.match(testProject, /vars\.GLOBAL_INSTALLATION_FREEZE == 'false'/);
  assert.ok(testProject.includes("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/code/workbench-acceptance-phase1-20261128'"),
    'the existing manual Workbench GitHub API E2E trigger must remain supported');
  assert.ok(testProject.includes('GitHub branch and pull-request lifecycle E2E'));
  assert.ok(testProject.includes('Workbench merge transaction GitHub API E2E'));
  assert.doesNotMatch(verifyProject, /if: \$\{\{ vars\.GLOBAL_INSTALLATION_FREEZE == 'false' \}\}/,
    'dependency-free targeted verification must remain available during the installation freeze');
  assert.match(verifyProject, /No package installation is required; tests use Node built-ins/);
  assert.doesNotMatch(diagReport, /^  push:/m,
    'diagnostic report must not duplicate fast tests on every main push');
  assert.match(diagReport, /workflow_run:/);
  assert.match(diagReport, /github\.event_name == 'workflow_dispatch'.*github\.event.workflow_run\.conclusion == 'success'.*GLOBAL_INSTALLATION_FREEZE == 'false'/s,
    'automatic diagnostic refresh runs only after a successful deployment and after explicit unfreeze');
  assert.match(diagReport, /cancel-in-progress: true/);
  assert.doesNotMatch(diagReport, /npm install|npx --yes|playwright install/);
  assert.match(cronAgent, /GLOBAL_INSTALLATION_FREEZE != 'false' && github\.event_name != 'schedule'/,
    'scheduled Cron runs must not allocate a runner while the global freeze is active');
  assert.match(cronAgent, /github\.event_name == 'schedule'.*GLOBAL_INSTALLATION_FREEZE == 'false'/s,
    'scheduled issue processing remains enabled after explicit unfreeze');
  assert.ok(testProject.includes("wrangler: ${{ github.event_name == 'pull_request' }}"));
  assert.ok(testProject.includes("playwright: ${{ github.event_name == 'pull_request' }}"));
  assert.ok(branchPreview.includes('playwright: "true"'));
  assert.match(codeAutoDebug, /installation-freeze-status:\s+if: \$\{\{ vars\.GLOBAL_INSTALLATION_FREEZE != 'false' && github\.event_name == 'workflow_dispatch' \}\}/,
    'push events during installation freeze must not allocate a status-only runner');
  assert.ok(codeAutoDebug.includes('uses: ./.github/actions/installation-cache'));
  assert.ok(codeAutoDebug.includes('wrangler: "true"'),
    'Cloudflare auto-debug E2E must restore the prepared Wrangler cache');
  assert.match(prepare, /key: installation-node22-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-\$\{\{ hashFiles\('package-lock\.json'\) \}\}-playwright-1\.56\.1-wrangler-4\.135\.0/);
  assert.doesNotMatch(testProject, /Dispatch branch preview workflow via GitHub API/,
    'test-project must not fan out a duplicate Pages preview workflow');
  for (const retained of ['npm test', 'npm run build', 'Playwright UI E2E · Chromium · iPhone 14',
    'Playwright UI E2E · WebKit · iPhone 13 Pro', 'Playwright UI E2E · WebKit · iPad 9th generation']) {
    assert.ok(testProject.includes(retained), 'existing validation coverage must remain: ' + retained);
  }

  // Cache keys are defined once in the shared action so every consumer stays aligned.
  assert.match(action, /installation-node22-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-\$\{\{ hashFiles\('package-lock\.json'\) \}\}-playwright-1\.56\.1-wrangler-4\.135\.0/);
  assert.match(action, /installation-playwright-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-1\.56\.1-chromium-webkit-v1/);
  assert.match(action, /BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: prepared Wrangler cache is missing/);
  assert.match(action, /BLOCKED_BY_GLOBAL_INSTALLATION_FREEZE: prepared Playwright browser cache is incomplete/);

  // Only the authorized preparation workflow may install, and only on a cache miss.
  assert.match(prepare, /playwright install chromium webkit/);
  assert.match(prepare, /npm install --no-save/);
  assert.match(prepare, /if: steps\.browser-cache\.outputs\.cache-hit != 'true'/);
  assert.match(prepare, /if: steps\.node-cache\.outputs\.cache-hit != 'true'/);
});
