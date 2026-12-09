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

test('layered validation runs L1/L2 independently and permits prepared isolated Preview', () => {
  const root = path.join(__dirname, '..');
  const testProject = fs.readFileSync(path.join(root, '.github/workflows/test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(root, '.github/workflows/deploy-branch-preview.yml'), 'utf8');
  const codeAutoDebug = fs.readFileSync(path.join(root, '.github/workflows/code-auto-debug-cloudflare-e2e.yml'), 'utf8');
  const prepare = fs.readFileSync(path.join(root, '.github/workflows/installation-environment-prepare.yml'), 'utf8');
  const verifyProject = fs.readFileSync(path.join(root, '.github/workflows/verify-project.yml'), 'utf8');
  const diagReport = fs.readFileSync(path.join(root, '.github/workflows/diag-report.yml'), 'utf8');
  const cronAgent = fs.readFileSync(path.join(root, '.github/workflows/cron-issue-agent.yml'), 'utf8');
  const action = fs.readFileSync(path.join(root, '.github/actions/installation-cache/action.yml'), 'utf8');

  for (const [label, source] of [['test-project', testProject], ['branch-preview', branchPreview], ['code-auto-debug', codeAutoDebug]]) {
    assert.ok(source.includes('uses: ./.github/actions/installation-cache'), label + ' must restore prepared tools');
    assert.doesNotMatch(source, /npx --yes|playwright install(-deps)?|npm install/, label + ' must not install tools');
  }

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
  assert.ok(l4Job.includes('uses: ./.github/actions/installation-cache'));
  assert.ok(l4Job.includes('wrangler: ${{ github.event_name == \'pull_request\' }}'));
  assert.ok(l4Job.includes('playwright: ${{ github.event_name == \'pull_request\' }}'));
  assert.ok(l4Job.includes('Deploy isolated Cloudflare Pages PR preview'));
  assert.ok(l4Job.includes('Verify Pages Preview in Chromium before device E2E'));
  assert.ok(l4Job.includes('Playwright UI E2E · WebKit · iPad 9th generation'));
  assert.match(l4Job, /id: output-canary/);
  assert.match(l4Job, /steps\.output-canary\.outcome == 'success'/);
  assert.match(l4Job, /DIAGNOSTICS_SKIPPED: output canary was not generated/);
  assert.match(l4Job, /DIAGNOSTICS_FAILURE: bounded output scan failed/);
  assert.doesNotMatch(testProject, /^  push:/m);
  assert.doesNotMatch(testProject, /npm run build/);
  assert.doesNotMatch(testProject, /npm install|npx --yes|playwright install/);

  assert.doesNotMatch(verifyProject, /npm install|npx --yes|playwright install/);
  assert.match(verifyProject, /No package installation is required; tests use Node built-ins/);
  assert.doesNotMatch(diagReport, /^  push:/m);
  assert.match(diagReport, /workflow_run:/);
  assert.match(diagReport, /cancel-in-progress: true/);
  assert.doesNotMatch(cronAgent, /GLOBAL_INSTALLATION_FREEZE/);

  assert.match(action, /ENVIRONMENT_BLOCKED: prepared Wrangler cache is missing/);
  assert.match(action, /ENVIRONMENT_BLOCKED: prepared Playwright browser cache is incomplete/);
  assert.match(action, /ENVIRONMENT_BLOCKED: runner image lacks browser libraries/);
  assert.match(action, /playwright-1\.56\.1-wrangler-4\.169\.1/);
  assert.doesNotMatch(action, /wrangler-4\.135\.0/);
  assert.match(action, /restored Wrangler version mismatch/);
  assert.match(action, /Linux-\$\{\{ runner\.arch \}\}-playwright-1\.56\.1-browsers-v2/);
  assert.match(prepare, /playwright install chromium webkit/);
  assert.match(prepare, /npm install --no-save/);
  assert.match(prepare, /playwright-1\.56\.1-wrangler-4\.169\.1/);
  assert.doesNotMatch(prepare, /wrangler-4\.135\.0/);
  assert.match(prepare, /if: steps\.browser-cache\.outputs\.cache-hit != 'true'/);
  assert.match(prepare, /if: steps\.node-cache\.outputs\.cache-hit != 'true'/);
  assert.match(prepare, /find ~\/\.cache\/ms-playwright.*MiniBrowser.*minibrowser-wpe/);
  assert.match(action, /find ~\/\.cache\/ms-playwright.*MiniBrowser.*minibrowser-wpe/);
  assert.doesNotMatch(prepare, /chromium\.executablePath\(\), webkit\.executablePath\(\)/);
  assert.doesNotMatch(action, /chromium\.executablePath\(\), webkit\.executablePath\(\)/);
});
