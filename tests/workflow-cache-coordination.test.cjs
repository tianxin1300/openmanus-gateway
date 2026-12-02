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

test('test-project caches both browsers while branch preview uses a separate Chromium-only cache', () => {
  const testProject = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'deploy-branch-preview.yml'), 'utf8');
  const fullE2EKey = 'key: ${{ runner.os }}-${{ runner.arch }}-playwright-1.56.1-browsers-v2';
  const chromiumOnlyKey = 'key: ${{ runner.os }}-${{ runner.arch }}-playwright-1.56.1-chromium-only-v1';
  assert.ok(testProject.includes(fullE2EKey));
  assert.ok(branchPreview.includes(chromiumOnlyKey));
  assert.doesNotMatch(testProject, /chromium-only-v1/);
  assert.doesNotMatch(branchPreview, /browsers-v2/);
  assert.match(testProject, /Ensure Chromium and WebKit browsers are cached/);
  assert.match(testProject, /npx playwright install chromium webkit/);
  assert.match(testProject, /--prefer-offline --fetch-retries=5/);
  assert.match(branchPreview, /--prefer-offline --fetch-retries=5/);
  assert.ok(testProject.includes('npx playwright install-deps chromium webkit'));
  assert.ok(testProject.includes('browserType.launch({ headless: true })'));
  assert.ok(testProject.includes('await page.goto("data:text/html,<title>playwright-smoke</title>")'));
  assert.ok(testProject.includes('PASS: ${name} headless launch and page navigation.'));
  assert.ok(!testProject.includes('ldd "$CHROMIUM_PATH"'));
  assert.ok(!testProject.includes('minibrowser-wpe/bin/MiniBrowser'));
  assert.ok(!testProject.includes('minibrowser-gtk/bin/MiniBrowser'));
  assert.match(branchPreview, /Prepare Chromium runtime only when required/);
  assert.match(branchPreview, /npx playwright install chromium/);
  assert.equal(branchPreview.includes('webkit.executablePath'), false);
});
