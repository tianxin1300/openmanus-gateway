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
  assert.match(visual, /#intent-mode-switch \\[data-exec-mode="direct"\\]\\[aria-pressed="true"\\]/);
  assert.match(visual, /#intent-mode-switch \\[data-exec-mode="plan"\\]\\[aria-pressed="true"\\]/);
  assert.match(visual, /#intent-mode-switch #agent-mode-toggle\\[aria-pressed="true"\\]/);
});

test('disabled controls retain semantic color instead of a blanket gray opacity wash', () => {
  assert.match(visual, /button:disabled,[\\s\\S]*?opacity:\\s*1\\s*!important/);
  assert.match(visual, /filter:\\s*none\\s*!important/);
  const theme = html.match(/<style id="aggregator-dark-minimal-theme">([\\s\\S]*?)<\\/style>/);
  assert.ok(theme);
  assert.doesNotMatch(theme[1], /button:disabled\\{opacity:\\.48!important\\}/);
});

test('diff renderer classifies each complete line and preserves line text safely', () => {
  assert.match(html, /wb-diff-add/);
  assert.match(html, /wb-diff-del/);
  assert.match(html, /wb-diff-meta/);
  assert.match(html, /line\\.textContent = text/);
  assert.match(visual, /\\.wb-file-diff pre > span\\s*\\{[\\s\\S]*?width:\\s*100%/);
});

test('dispatch receipt shows target, test and delivery conclusions independently', () => {
  assert.match(html, /row\("目标结论", "dispatch-receipt-conclusion dispatch-receipt-target"\)/);
  assert.match(html, /row\("测试结论", "dispatch-receipt-conclusion dispatch-receipt-test"\)/);
  assert.match(html, /row\("投递结论", "dispatch-receipt-conclusion dispatch-receipt-delivery"\)/);
  assert.match(html, /targetValue\\.textContent = String\\(receipt\\.target_conclusion/);
  assert.match(html, /testValue\\.textContent = String\\(receipt\\.test_conclusion/);
  assert.match(html, /deliveryValue\\.textContent = String\\(receipt\\.delivery_conclusion/);
});
