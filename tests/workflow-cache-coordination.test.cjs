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

test('test-project saves the shared Playwright cache before dispatching branch preview', () => {
  const testProject = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'test-project.yml'), 'utf8');
  const branchPreview = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'deploy-branch-preview.yml'), 'utf8');
  const browserCache = testProject.indexOf('key: ${{ runner.os }}-${{ runner.arch }}-playwright-1.56.1-browsers-v2');
  const browserInstall = testProject.indexOf('- name: Install Chromium and WebKit for iPhone and iPad emulation');
  const cacheSave = testProject.indexOf('uses: actions/cache/save@v4');
  const previewDispatch = testProject.indexOf('- name: Dispatch branch preview workflow via GitHub API');
  assert.ok(browserCache >= 0 && browserCache < browserInstall);
  assert.ok(browserInstall < cacheSave && cacheSave < previewDispatch);
  assert.match(testProject, /id: playwright-cache/);
  assert.match(testProject, /steps\.playwright-cache\.outputs\.cache-hit != 'true'/);
  assert.ok(branchPreview.includes('key: ${{ runner.os }}-${{ runner.arch }}-playwright-1.56.1-browsers-v2'));
});
