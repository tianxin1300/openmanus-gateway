'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');
const theme = html.match(/<style id="aggregator-dark-minimal-theme">([\s\S]*?)<\/style>/);
test('production app forces a dark neutral theme independent of device preference', () => {
  assert.ok(theme, 'dark minimal stylesheet must be present in the deployed app entry');
  assert.ok(theme[1].includes('--om-bg:#09090b!important'));
  assert.ok(theme[1].includes('--om-ok-bg:rgba(34,197,94,.18)!important'));
  assert.match(theme[1], /color-scheme:\s*dark\s*!important/);
  assert.match(theme[1], /--canvas:\s*#09090b\s*!important/);
  assert.match(theme[1], /#auth-card[\s\S]*?background:\s*#18181b\s*!important/);
  assert.match(theme[1], /#side[\s\S]*?background:\s*#18181b\s*!important/);
  assert.match(theme[1], /button,[\s\S]*?background:\s*#27272a\s*!important/);
});
