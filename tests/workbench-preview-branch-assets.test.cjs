'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');

test('Workbench preview snapshots one branch commit and receives its Git Blob SHA manifest', () => {
  const start = worker.indexOf('async function codeFileTree(');
  const end = worker.indexOf('const CODE_PROJECT_CONTEXT_PATH', start);
  assert.ok(start >= 0 && end > start);
  const source = worker.slice(start, end);
  assert.match(source, /commit_sha:\s*sha/);
  assert.match(source, /file_shas/);
  assert.match(source, /Object\.fromEntries/);
});

test('Workbench preview has one renderer and recognizes HTML paths', () => {
  assert.equal((html.match(/async function renderPreview\\(\\) \\{/g) || []).length, 1);
  assert.match(html, /if \\(\\/\\\\.html\\?\\$\\/i\\.test\\(FILE\\)\\)/);
});

test('Workbench editor preview pins local assets to the immutable selected commit', () => {
  assert.match(html, /async function loadWorkbenchPreviewSnapshot\(\)/);
  assert.match(html, /\/api\/code\/tree/);
  assert.match(html, /tree\.commit_sha/);
  assert.match(html, /tree\.file_shas/);
  assert.match(html, /raw\.githubusercontent\.com/);
  assert.match(html, /snapshot\.commitSha/);
  assert.match(html, /snapshot\.fileShas\[repoPath\]/);
  assert.match(html, /requestedSha !== blobSha/);
  assert.match(html, /当前编辑 HTML 的 Blob SHA 与所选 Git commit 不一致/);
});

test('Workbench editor preview does not use the parent or production Pages origin as its asset base', () => {
  const start = html.indexOf('function srcdocOf(code)');
  const end = html.indexOf('function updateWorkbenchPreviewSource()', start);
  assert.ok(start >= 0 && end > start);
  const source = html.slice(start, end);
  assert.doesNotMatch(source, /location\.origin/);
  assert.doesNotMatch(source, /previewBaseOrigin/);
  assert.match(source, /const baseHref = "https:\/\/raw\.githubusercontent\.com\//);
  assert.match(source, /Content-Security-Policy/);
  assert.match(source, /connect-src 'none'/);
  assert.match(source, /base\.href = baseHref/);
  assert.match(source, /sourceMeta\.content = snapshot\.repo \+ "@" \+ snapshot\.branch \+ "#" \+ snapshot\.commitSha/);
  assert.ok(source.includes("zhineng-et5"), "preview blocks production Pages host");
});

test('Workbench preview iframe remains opaque-origin and does not receive parent credentials', () => {
  const iframe = html.match(/<iframe[^>]*id="wb-preview"[^>]*>/)?.[0] || '';
  assert.match(iframe, /sandbox=/);
  assert.doesNotMatch(iframe, /allow-same-origin/);
  const start = html.indexOf('function srcdocOf(code)');
  const end = html.indexOf('function updateWorkbenchPreviewSource()', start);
  const source = html.slice(start, end);
  assert.match(source, /__OM_WORKBENCH_PREVIEW__=true/);
  assert.doesNotMatch(source, /openmanus_token/);
  assert.doesNotMatch(source, /Authorization/);
});
test('Workbench preview asset resolver verifies Blob SHA and rejects production or floating branch URLs', () => {
  const start = html.indexOf('function workbenchPreviewAssetUrl(value, baseHref, snapshot)');
  const end = html.indexOf('function srcdocOf(code)', start);
  assert.ok(start >= 0 && end > start);
  const context = { URL };
  vm.runInNewContext(html.slice(start, end) + '\nglobalThis.resolvePreviewAsset = workbenchPreviewAssetUrl;', context);
  const commitSha = 'a'.repeat(40);
  const blobSha = 'b'.repeat(40);
  const snapshot = {
    repo: 'tianxin1300/openmanus-gateway',
    commitSha,
    fileShas: { 'frontend/visual-system.css': blobSha }
  };
  const base = 'https://raw.githubusercontent.com/tianxin1300/openmanus-gateway/' + commitSha + '/frontend/';
  assert.equal(
    context.resolvePreviewAsset('/visual-system.css?v=' + blobSha, base, snapshot),
    base + 'visual-system.css?v=' + blobSha
  );
  assert.throws(
    () => context.resolvePreviewAsset('/visual-system.css?v=' + 'c'.repeat(40), base, snapshot),
    /预览资源版本不匹配/
  );
  assert.throws(
    () => context.resolvePreviewAsset('https://raw.githubusercontent.com/tianxin1300/openmanus-gateway/main/frontend/visual-system.css', base, snapshot),
    /不属于固定 Git commit/
  );
  assert.throws(
    () => context.resolvePreviewAsset('https://zhineng-et5.pages.dev/visual-system.css', base, snapshot),
    /预览禁止加载生产/
  );
});
