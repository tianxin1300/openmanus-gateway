'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const studio = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');
const visual = fs.readFileSync(path.join(root, 'frontend/visual-system.css'), 'utf8');

test('semantic route colors distinguish Direct, Plan and Agent without changing routing behavior', () => {
  for (const token of ['--om-info-bg:', '--om-plan-bg:', '--om-ok-bg:']) {
    assert.ok(visual.includes(token), 'missing route semantic token ' + token);
  }
  assert.ok(visual.includes('#intent-mode-switch [data-exec-mode="direct"][aria-pressed="true"]'));
  assert.ok(visual.includes('#intent-mode-switch [data-exec-mode="plan"][aria-pressed="true"]'));
  assert.ok(visual.includes('#intent-mode-switch #agent-mode-toggle[aria-pressed="true"]'));
});

test('disabled controls retain semantic color instead of a blanket gray opacity wash', () => {
  assert.ok(visual.includes('button:disabled,'));
  assert.ok(visual.includes('opacity: 1 !important;'));
  assert.ok(visual.includes('filter: none !important;'));
  const theme = html.match(/<style id="aggregator-dark-minimal-theme">([\s\S]*?)<\/style>/);
  assert.ok(theme);
  assert.ok(theme[1].includes('button:disabled{opacity:1!important;filter:none!important;'));
});

test('diff renderer classifies each complete line and preserves line text safely', () => {
  for (const token of ['wb-diff-add', 'wb-diff-del', 'wb-diff-meta', 'line.textContent = text']) {
    assert.ok(html.includes(token), 'missing diff renderer token ' + token);
  }
  assert.ok(visual.includes('.wb-file-diff pre > span'));
  assert.ok(visual.includes('min-width: max-content'));
});

test('dispatch completion is appended as ordinary chat text, not a separate conclusion panel', () => {
  const start = html.indexOf("function appendDispatchCompletionReceipt(receipt)");
  const end = html.indexOf("\nfunction normalizeDispatchReceiptStatus", start);
  const source = html.slice(start, end);
  assert.ok(start >= 0 && end > start, "completion receipt source exists");
  for (const token of ['"整体结论："', '"测试结论："', '"投递结论："']) {
    assert.ok(source.includes(token), "completion text retains " + token);
  }
  assert.ok(!source.includes('row("目标结论"'));
  assert.ok(!source.includes('row("测试结论"'));
  assert.ok(!source.includes('row("投递结论"'));
  assert.doesNotMatch(source, /dispatch-receipt-conclusion/);
});

test('Runner log lines are grouped by job/step and severity is semantic', () => {
  for (const token of [
    'group.dataset.groupKey = prefix',
    'runner-log-prefix',
    'lineNode.dataset.level = level',
    'runner-log-lines'
  ]) assert.ok(studio.includes(token), 'missing terminal behavior: ' + token);
  for (const token of ['.runner-log-line[data-level="success"]', '.runner-log-line[data-level="warn"]', '.runner-log-line[data-level="error"]']) {
    assert.ok(visual.includes(token), 'missing severity color: ' + token);
  }
});
