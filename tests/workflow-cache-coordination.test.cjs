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

test('layered validation runs L1/L2 independently and permits prepared isolated Preview under install freeze', () => {
  const root = path.join(__dirname, '..');
  const testProject = fs.readFileSync(path.join(root, '.github/workflows/test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(root, '.github/workflows/deploy-branch-preview.yml'), 'utf8');
  const codeAutoDebug = fs.readFileSync(path.join(root, '.github/workflows/code-auto-debug-cloudflare-e2e.yml'), 'utf8');
  const prepare = fs.readFileSync(path.join(root, '.github/workflows/installation-environment-prepare.yml'), 'utf8');
  const verifyProject = fs.readFileSync(path.join(root, '.github/workflows/verify-project.yml'), 'utf8');
  const diagReport = fs.readFileSync(path.join(root, '.github/workflows/diag-report.yml'), 'utf8');
  const cronAgent = fs.readFileSync(path.join(root, '.github/workflows/cron-issue-agent.yml'), 'utf8');
  const action = fs.readFileSync(path.join(root, '.github/actions/installation-cache/action.yml'), 'utf8');
  const deployWorker = fs.readFileSync(path.join(root, '.github/workflows/deploy-worker.yml'), 'utf8');

  for (const [label, source] of [['branch-preview', branchPreview], ['code-auto-debug', codeAutoDebug]]) {
    assert.ok(source.includes('uses: ./.github/actions/installation-cache'), label + ' must restore prepared tools');
    assert.doesNotMatch(source, /npx --yes|playwright install(-deps)?|npm install/, label + ' must not install tools');
  }
  assert.ok(testProject.includes('uses: actions/github-script@v7'), 'test-project must locate the authorized prepared artifact');
  assert.ok(testProject.includes('uses: actions/download-artifact@v4'), 'test-project must download the authorized prepared artifact');

  const fastJob = testProject.split('  fast-validation:')[1]?.split('  l3-e2e:')[0] || '';
  const l3Job = testProject.split('  l3-e2e:')[1]?.split('  l4-device-matrix:')[0] || '';
  const l4Job = testProject.split('  l4-device-matrix:')[1] || '';
  assert.ok(fastJob.includes('Build L1/L2 test plan from changed files'));
  assert.ok(fastJob.includes('Execute L1 unit tests'));
  assert.ok(fastJob.includes('Execute L2 affected module integration tests'));
  assert.ok(fastJob.includes('REUSED_PASS_EVIDENCE'));
  assert.ok(fastJob.includes('layered-validation-v1-${{ runner.os }}-${{ runner.arch }}-node22-${{ github.sha }}'));
  assert.doesNotMatch(fastJob, /npm run build|npm test/);
  assert.ok(l3Job.includes("needs.fast-validation.outputs.l3_required == 'true'"));
  assert.doesNotMatch(l3Job, /GLOBAL_INSTALLATION_FREEZE/);
  assert.ok(l3Job.includes('GitHub branch and pull-request lifecycle E2E'));
  assert.ok(l3Job.includes('Workbench merge transaction GitHub API E2E'));
  assert.ok(l4Job.includes("needs.fast-validation.outputs.l4_required == 'true'"));
  assert.doesNotMatch(l4Job, /GLOBAL_INSTALLATION_FREEZE/);
  assert.ok(l4Job.includes('Locate matching prepared Node tooling artifact'));
  assert.ok(l4Job.includes('listWorkflowRunArtifacts'));
  assert.ok(l4Job.includes('Download prepared Node tooling artifact'));
  assert.ok(l4Job.includes('Rebuild executable CLI shims after artifact extraction'));
  assert.ok(l4Job.includes('path: node_modules'));
  assert.ok(l4Job.includes('pr978-node-tooling-'));
  assert.ok(l4Job.includes('image: mcr.microsoft.com/playwright:v1.56.1-noble'));
  assert.ok(l4Job.includes('PLAYWRIGHT_BROWSERS_PATH: /ms-playwright'));
  assert.ok(l4Job.includes('Verify container browser runtime and pinned Playwright package'));
  assert.ok(l4Job.includes('browser launch PASS'));
  assert.ok(l4Job.includes('Deploy isolated Cloudflare Pages PR preview'));
  assert.ok(l4Job.includes('Verify Pages Preview in Chromium before device E2E'));
  assert.ok(l4Job.includes('Playwright UI E2E · WebKit · iPad 9th generation'));
  assert.doesNotMatch(testProject, /^  push:/m);
  assert.doesNotMatch(testProject, /npm run build/);
  assert.doesNotMatch(testProject, /npm install|npx --yes|playwright install/);

  assert.doesNotMatch(verifyProject, /npm install|npx --yes|playwright install/);
  assert.match(verifyProject, /No package installation is required; tests use Node built-ins/);
  assert.doesNotMatch(diagReport, /^  push:/m);
  assert.match(diagReport, /workflow_run:/);
  assert.match(diagReport, /cancel-in-progress: true/);
  assert.match(cronAgent, /GLOBAL_INSTALLATION_FREEZE != 'false' && github\.event_name != 'schedule'/);
  assert.match(cronAgent, /github\.event_name == 'schedule'.*GLOBAL_INSTALLATION_FREEZE == 'false'/s);

  assert.match(action, /ENVIRONMENT_BLOCKED: prepared Wrangler cache is missing/);
  assert.match(action, /ENVIRONMENT_BLOCKED: prepared Playwright browser cache is incomplete/);
  assert.match(action, /ENVIRONMENT_BLOCKED: runner image lacks browser libraries/);
  assert.match(prepare, /npm install --no-save/);
  assert.match(prepare, /if: steps\.node-cache\.outputs\.cache-hit != 'true'/);
  assert.ok(prepare.includes('-tooling-v2'), 'prepare cache key must invalidate stale tooling archives');
  assert.ok(prepare.includes("require('./node_modules/wrangler/package.json').version"), 'prepare must verify Wrangler package version directly');
  assert.ok(prepare.includes("require('./node_modules/@playwright/test/package.json').version"), 'prepare must verify Playwright package version directly');
  assert.ok(prepare.includes('./node_modules/.bin/wrangler --version'), 'prepare must retain CLI-level Wrangler verification');
  assert.ok(action.includes('-tooling-v2'), 'consumer cache key must match refreshed tooling namespace');
  const nodeToolingCacheBlock = action.split('    - name: Restore prepared Playwright browser cache')[0];
  assert.doesNotMatch(nodeToolingCacheBlock, /restore-keys:/, 'consumer must not fall back to older Node tooling caches');
  assert.ok(deployWorker.includes("workflow_id: 'installation-environment-prepare.yml'"), 'Worker deployment must locate a successful prepare run');
  assert.ok(deployWorker.includes("item.name.startsWith('pr978-node-tooling-')"), 'Worker deployment must locate the prepared tooling artifact independent of branch lockfile hash');
  assert.ok(deployWorker.includes('uses: actions/download-artifact@v4'), 'Worker deployment must download the prepared artifact from its source run');
  assert.ok(deployWorker.includes('chmod 755 node_modules/@esbuild/linux-x64/bin/esbuild'), 'Worker deployment must restore the executable esbuild binary after artifact extraction');
  assert.ok(deployWorker.includes('steps.prepared-tooling.outputs.run_id'), 'Worker deployment must download from the exact prepare run');
  assert.ok(deployWorker.includes("test \"$package_version\" = \"4.169.1\""), 'Worker deployment must verify the pinned Wrangler package version');
  assert.doesNotMatch(deployWorker, /uses: \.\/\.github\/actions\/installation-cache/, 'Worker deployment must not restore a branch-scoped cache from a different deployment ref');
  assert.match(deployWorker, /actions: read/, 'Worker deployment needs read access to locate prepared workflow artifacts');
  assert.doesNotMatch(prepare, /playwright install chromium webkit/);
});
