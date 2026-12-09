'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');
const visual = fs.readFileSync(path.join(root, 'frontend/visual-system.css'), 'utf8');
const studio = fs.readFileSync(path.join(root, 'frontend/studio-components.css'), 'utf8');
const studioJs = fs.readFileSync(path.join(root, 'frontend/studio.js'), 'utf8');
const workbench = fs.readFileSync(path.join(root, 'frontend/aggregator-studio.css'), 'utf8');

test('visual system is loaded after legacy styles and dynamic studio UI', () => {
  assert.match(html, /aggregator-studio\.css[^>]*>[\s\S]*visual-system\.css/);
  assert.match(html, /visual-system\.css[^>]*>[\s\S]*studio-components\.css/);
  assert.doesNotMatch(studioJs, /id\s*=\s*["']om-studio-css/);
});

test('system theme owns shared surfaces and semantic colors', () => {
  for (const token of ['--om-canvas', '--om-surface', '--om-surface-2', '--om-text', '--om-border', '--om-link', '--om-success', '--om-danger', '--om-code-bg']) {
    assert.match(visual, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(visual, /prefers-color-scheme:\s*dark/);
  assert.match(visual, /#msgs \.user \.bub[\s\S]*background:\s*var\(--om-surface\)/);
  assert.match(visual, /#box[\s\S]*background:\s*var\(--om-surface-2\)/);
});

test('dynamic code mode classes have static themed CSS', () => {
  for (const selector of ['#om-code-panel', '.om-chip', '.om-diff', '.om-warn', '.om-tree', '.om-history', '.om-btn']) {
    assert.match(studio, new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('workbench has one explicit desktop/mobile layout switch', () => {
  assert.match(workbench, /@media \(max-width:900px\)/);
  assert.match(workbench, /#wb-main\[data-panel=/);
  assert.doesNotMatch(workbench, /prefers-color-scheme/);
  assert.doesNotMatch(html, /wb-mobile-runlogs-final/);
});
