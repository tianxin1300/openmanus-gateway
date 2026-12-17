const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../frontend/index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../frontend/aggregator-studio.css'), 'utf8');
const visualCss = fs.readFileSync(path.join(__dirname, '../frontend/visual-system.css'), 'utf8');
const worker = fs.readFileSync(path.join(__dirname, '../worker.js'), 'utf8');

test('Build Studio composes the existing Agent chat, project editor and live preview as three real panes', () => {
  for (const id of ['wb-chat', 'wb-left', 'wb-right', 'wb-studio-tabs']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' must exist in the actual workbench DOM');
  }
  assert.ok(html.includes('const wbChatNodeIds = ["status", "msgs", "msel-bar", "tobottom", "comp"]'));
  assert.ok(html.includes('const node = g(id)'));
  assert.match(html, /function mountWorkbenchChat\(\)/);
  assert.match(html, /function restoreWorkbenchChat\(\)/);
  assert.match(html, /mountWorkbenchChat\(\); setWorkbenchPanel\("chat"\)/);
  assert.match(html, /restoreWorkbenchChat\(\)/);
  assert.match(html, /aggregator-studio\.css\?v=[a-f0-9]{40}/);
  assert.match(css, /grid-template-columns:\s*minmax\(270px,\s*30fr\) minmax\(390px,\s*40fr\) minmax\(300px,\s*30fr\)/);
  assert.match(css, /#wb-main\[data-panel="chat"\] #wb-chat/);
  assert.match(css, /#wb-studio-tabs button\[aria-pressed="true"\]/);
  assert.match(css, /@media\s*\(max-width:\s*900px\)/);
});

test('mobile code mode keeps the editor and result pane mounted together', () => {
  assert.match(css, /#wb-main\[data-panel="code"\] #wb-left,/);
  assert.match(css, /#wb-main\[data-panel="code"\] #wb-right,#wb-main\[data-panel="preview"\] #wb-right\{display:flex!important\}/,
    'mobile code mode must not hide the result pane while the editor is selected');
  assert.match(css, /#wb-chat,#wb-left,#wb-right\{display:none!important/);
  assert.match(visualCss, /#wb-main\{position:relative!important;display:grid!important;grid-template-rows:minmax\(0,1fr\) minmax\(120px,25%\)!important/,
    'mobile workbench must use non-overlapping editor and result rows');
  assert.match(visualCss, /#wb-chat,#wb-left,#wb-right\{position:static!important;inset:auto!important/,
    'mobile panes must not retain absolute inset positioning that lets the preview intercept editor clicks');
  assert.doesNotMatch(html, /#wb-right\{display:flex!important;position:absolute!important;top:auto!important;left:0!important;right:0!important;bottom:0!important/,
    'mobile result pane must not be implemented as an overlay');
  assert.match(visualCss, /#wb\{display:grid!important;grid-template-rows:46px auto auto minmax\(0,1fr\) 90px!important/,
    'legacy short-viewport grid rule remains detectable for regression coverage');
  assert.match(html, /#wb\{grid-template-rows:46px auto auto minmax\(0,1fr\)!important\}/,
    'short viewports must not reserve a permanent bottom row for run logs');
  assert.match(visualCss, /#wb-bar\{height:46px!important;min-height:46px!important;max-height:46px!important/,
    'short mobile toolbar must have a bounded row so it cannot consume the editor');
  assert.match(html, /#wb-term\{display:none!important\}/,
    'run logs must not render as a permanent workbench pane');
  assert.match(html, /<dialog id="wb-logs-dialog" aria-labelledby="wb-runlogs-title">[\s\S]*<div id="wb-term"/,
    'the existing run-log DOM must live inside an accessible modal dialog');
  assert.match(html, /#wb-logs-dialog #wb-term\{display:flex!important/,
    'the run-log content must become visible inside the dialog');
  assert.match(html, /logsDialog\.showModal\(\)/,
    'the dedicated run-log button must open the dialog');
});

test('run logs are opened on demand without switching the selected workbench page', () => {
  assert.match(html, /id="wb-open-logs"[^>]*>运行日志<\/button>/);
  assert.match(html, /g\("wb-open-logs"\)\.addEventListener\("click", \(\) => \{[\s\S]*?loadRunHistory\(\);[\s\S]*?\}\);/);
  assert.match(html, /g\("wb-logs-close"\)\.addEventListener\("click"/);
  assert.match(html, /logsDialog\.addEventListener\("click", event => \{ if \(event\.target === logsDialog\) logsDialog\.close\(\); \}\)/);
  assert.match(html, /logsDialog\.addEventListener\("close", \(\) => g\("wb-open-logs"\)\.setAttribute\("aria-expanded", "false"\)\)/);
  assert.doesNotMatch(html, /g\("wb-open-logs"\)\.addEventListener\("click", \(\) => \{ showTab\("run"\)/);
  for (const id of ['wb-history', 'wb-run-detail-content', 'wb-front-log', 'wb-back-log', 'wb-pages-run-link', 'wb-worker-run-link']) {
    assert.ok(html.includes('id="' + id + '"'), 'existing run-log feature must remain: ' + id);
  }
});

test('Build Studio reuses the authenticated chat and existing Workbench Worker contracts', () => {
  for (const route of ['/api/code/projects', '/api/code/file', '/api/code/tree', '/api/code/branch/save-file', '/api/code/branch/preview']) {
    assert.ok(html.includes(route), 'frontend must continue using ' + route);
  }
  assert.ok(worker.includes('path === "/api/chat"'), 'Worker chat route must remain present');
  for (const route of ['/api/code/projects', '/api/code/file', '/api/code/tree', '/api/code/branch/save-file', '/api/code/branch/preview']) {
    assert.ok(worker.includes('path === "' + route + '"'), 'Worker route must remain present: ' + route);
  }
});

test('Build Studio toolbar is a horizontally scrollable navigation row and never ellipsizes status labels', () => {
  assert.match(html, /#wb-bar\{[^}]*overflow-x:auto!important/);
  assert.match(html, /#wb-bar\{[^}]*flex-wrap:nowrap/);
  assert.match(css, /#wb-bar\{[^}]*overflow-x:auto!important/);
  assert.match(css, /#wb-bar>\*\{flex:0 0 auto!important\}/);
  assert.match(visualCss, /@media \(max-width: 820px\)[\s\S]*#wb-bar #wb-branch[\s\S]*text-overflow: ellipsis !important/);
  assert.match(css, /#wb-bar #wb-github-state\{[^}]*text-overflow:clip!important;white-space:nowrap!important/);
  assert.match(css, /#wb-state\{[^}]*text-overflow:clip/);
});