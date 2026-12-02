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

test('main push seeds the shared Playwright browser cache for PR and workflow_dispatch runs', () => {
  const testProject = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'deploy-branch-preview.yml'), 'utf8');
  const sharedKey = 'key: ${{ runner.os }}-${{ runner.arch }}-playwright-1.56.1-browsers-v2';
  assert.ok(testProject.includes(sharedKey));
  assert.ok(branchPreview.includes(sharedKey));
  for (const step of [
    'Install Playwright and Wrangler',
    'Cache Playwright browsers',
    'Install Chromium and WebKit system dependencies with diagnostics'
  ]) {
    const start = testProject.indexOf('- name: ' + step);
    assert.ok(start >= 0, step);
    const end = testProject.indexOf('\n      - name:', start + 1);
    const block = testProject.slice(start, end < 0 ? undefined : end);
    assert.match(block, /github\.event_name == 'push'/, step + ' must seed cache on main push');
  }
  assert.doesNotMatch(testProject, /Save Playwright browser cache before branch preview dispatch/);
  assert.match(branchPreview, /Ensure pinned Playwright package is available/);
  assert.match(branchPreview, /p\\.version === '1\\.56\\.1'/, 'reuse the pinned Playwright package when already installed');
  assert.match(branchPreview, /Prepare Chromium runtime only when required/);
  assert.match(branchPreview, /ldd "\\$CHROMIUM_PATH"/, 'check Chromium runtime libraries before apt installation');
  assert.match(branchPreview, /npx playwright install-deps chromium/, 'install OS dependencies only when missing');
  assert.match(branchPreview, /npx playwright install chromium/, 'install only the browser used by branch preview');
  assert.doesNotMatch(branchPreview, /webkit\\.executablePath\\(\\)/, 'branch preview must not require or install WebKit');
});
