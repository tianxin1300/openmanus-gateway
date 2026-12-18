const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'index.html'), 'utf8');

function between(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  assert.notEqual(start, -1, `missing marker: ${startMarker}`);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing marker: ${endMarker}`);
  return html.slice(start, end);
}

test('composer box is a single-layer message input', () => {
  const box = between('<div id="box"', '<div id="tr-tray"');
  assert.match(box.trim(), /<button id="clip"[\s\S]*?<\/button>\s*<textarea id="inp"[\s\S]*?<\/textarea>\s*<button id="composer-terminal-open"[\s\S]*?<\/button>\s*<button id="send"[\s\S]*?<\/button>\s*<\/div>$/);
  assert.match(box, /id="composer-terminal-open"[^>]*aria-label="打开任务终端"/);
  assert.match(box, /class="runner-terminal-dot" data-terminal-status-dot/);
  assert.doesNotMatch(box, /composer-field|id="loc-toggle"|id="mic"/);
});

test('location and microphone controls stay outside the message input box', () => {
  const toolbar = between('<div id="composer-toolbar"', '<div id="box"');
  assert.match(toolbar, /class="composer-toolbar composer-controls"/);
  assert.match(toolbar, /id="loc-toggle"/);
  assert.match(toolbar, /id="mic"/);
});

test('collapsed composer does not duplicate the microphone control', () => {
  const pill = between('<div id="comp-pill"', '<div id="composer-inner"');
  assert.doesNotMatch(pill, /pill-mic|id="mic"/);
});
