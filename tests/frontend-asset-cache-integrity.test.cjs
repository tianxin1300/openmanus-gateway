'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const frontend = path.resolve(__dirname, '..', 'frontend');
const html = fs.readFileSync(path.join(frontend, 'index.html'), 'utf8');
const headers = fs.readFileSync(path.join(frontend, '_headers'), 'utf8');

function gitBlobSha(buffer) {
  return createHash('sha1')
    .update('blob ' + buffer.length + '\0')
    .update(buffer)
    .digest('hex');
}

test('every local script and stylesheet URL is content-addressed by its exact Git blob SHA', () => {
  const markup = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  const tags = [...markup.matchAll(/<(?:script|link)\b[^>]*>/gi)].map(match => match[0]);
  const assets = [];
  for (const tag of tags) {
    const attr = /(?:src|href)=["']([^"']+)["']/i.exec(tag);
    if (!attr) continue;
    const raw = attr[1];
    if (/^(?:https?:|\/\/|data:|#)/i.test(raw)) continue;
    const url = new URL(raw, 'https://pages.invalid/');
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!relative || !/\.(?:css|js)$/i.test(relative)) continue;
    const file = path.join(frontend, relative);
    assert.ok(fs.existsSync(file), 'referenced local asset must exist: ' + relative);
    const source = fs.readFileSync(file);
    const expected = gitBlobSha(source);
    assert.equal(url.searchParams.get('v'), expected, relative + ' URL must carry the current Git blob SHA');
    assets.push(relative);
  }
  assert.ok(assets.length >= 9, 'the page must version all active CSS/JS assets');
  assert.equal(new Set(assets).size, assets.length, 'active local assets should not be duplicated in the entry HTML');
});

test('Pages revalidates HTML and permits immutable caching only for content-addressed root assets', () => {
  assert.match(headers, /^\/\s*\n\s*Cache-Control:\s*no-cache,\s*max-age=0,\s*must-revalidate/im);
  assert.match(headers, /^\/index\.html\s*\n\s*Cache-Control:\s*no-cache,\s*max-age=0,\s*must-revalidate/im);
  assert.match(headers, /^\/\*\.html\s*\n\s*Cache-Control:\s*no-cache,\s*max-age=0,\s*must-revalidate/im);
  assert.match(headers, /^\/\*\.css\s*\n\s*Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/im);
  assert.match(headers, /^\/\*\.js\s*\n\s*Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/im);
});

test('Control Tower local assets are content-addressed by their exact Git blob SHA', () => {
  const page = fs.readFileSync(path.join(frontend, 'control-tower.html'), 'utf8');
  for (const relative of [
    'control-tower/styles.css',
    'control-tower/i18n.js',
    'control-tower/data.js',
    'control-tower/api.js',
    'control-tower/app.js'
  ]) {
    const name = relative.split('/').pop();
    const escaped = relative.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = page.match(new RegExp('(?:src|href)=["\\']\\./' + escaped + '\\?v=([a-f0-9]{40})["\\']'));
    assert.ok(match, relative + ' must have a content-addressed URL');
    const source = fs.readFileSync(path.join(frontend, relative));
    assert.equal(match[1], gitBlobSha(source), relative + ' URL must carry the current Git blob SHA');
  }
});
