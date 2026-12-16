'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');

test('Workbench preview snapshots one branch commit and receives its Git Blob SHA manifest', () => {
  const start = worker.indexOf('async function codeFileTree(');
  const end = worker.indexOf('const CODE_PROJECT_CONTEXT_PATH', start);
  assert.ok(start >= 0 && end > start);
  const source = worker.slice(start, end);
  assert.match(source, /commit_sha:\\s*sha/);
  assert.match(source, /file_shas/);
  assert.match(source, /Object\\.fromEntries/);
});

test('Workbench editor preview pins every local resource to the immutable selected commit', () => {
  assert.match(html, /async function loadWorkbenchPreviewSnapshot\\(\\)/);
  assert.match(html, /\\/api\\/code\\/tree/);
  assert.match(html, /tree\\.commit_sha/);
  assert.match(html, /tree\\.file_shas/);
  assert.match(html, /raw\\.githubusercontent\\.com/);
  assert.match(html, /snapshot\\.commitSha/);
  assert.match(html, /snapshot\\.fileShas\\[repoPath\\]/);
  assert.match(html, /requestedSha !== blobSha/);
  assert.match(html, /当前编辑 HTML 的 Blob SHA 与所选 Git commit 不一致/);
});

test('Workbench editor preview never falls back to production Pages assets', () => {
  const start = html.indexOf('function srcdocOf(code, snapshot)');
  const end = html.indexOf('function updateWorkbenchPreviewSource()', start);
  assert.ok(start >= 0 && end > start);
  const source = html.slice(start, end);
  assert.doesNotMatch(source, /zhineng-et5\\.pages\\.dev/);
  assert.doesNotMatch(source, /location\\.origin/);
  assert.match(source, /raw\\.githubusercontent\\.com/);
  assert.match(source, /base\\.href = baseHref/);
  assert.match(source, /sourceMeta\\.content = snapshot\\.repo \\+ "\\@" \\+ snapshot\\.branch \\+ "#" \\+ snapshot\\.commitSha/);
});

test('Workbench preview iframe remains opaque-origin and does not receive parent credentials', () => {
  const iframe = html.match(/<iframe[^>]*id="wb-preview"[^>]*>/)?.[0] || '';
  assert.match(iframe, /sandbox=/);
  assert.doesNotMatch(iframe, /allow-same-origin/);
  const start = html.indexOf('function srcdocOf(code, snapshot)');
  const end = html.indexOf('function updateWorkbenchPreviewSource()', start);
  const source = html.slice(start, end);
  assert.match(source, /__OM_WORKBENCH_PREVIEW__=true/);
  assert.doesNotMatch(source, /openmanus_token/);
  assert.doesNotMatch(source, /Authorization/);
});
