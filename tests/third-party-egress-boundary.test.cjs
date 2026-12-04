'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
function sliceBetween(a,b){const i=worker.indexOf(a),j=worker.indexOf(b,i);assert.ok(i>=0&&j>i,a+' source exists');return worker.slice(i,j);}

test('EGRESS-001: screenshot endpoint fails closed before contacting third-party screenshot providers', () => {
  const route = sliceBetween('if (path === "/api/connectors/screenshot/execute"', '    // ---- v25 飞书连接器');
  assert.match(route, /SCREENSHOT_EGRESS_UNVERIFIED/);
  assert.match(route, /}, 503\)/);
  assert.doesNotMatch(route, /api\.microlink\.io|image\.thum\.io|fetch\s*\(/);
});

test('EGRESS-002: URL reader no longer forwards arbitrary targets to Jina or another third-party fetch proxy', async () => {
  const source = sliceBetween('const RP_LOGIN =', '\n// ---------- v61');
  let calls = 0;
  const sandbox = {
    URL, String, Number, RegExp, Array, Set, Promise,
    RP_MAX: 1000, T: () => undefined,
    rpHtml: raw => ({ title: '', desc: '', body: String(raw) }),
    fetch: async () => { calls++; return { ok: true, status: 200, headers: { get: () => 'text/plain' }, text: async () => 'short page' }; }
  };
  vm.runInNewContext(source + '\nglobalThis.readPage = readPage;', sandbox);
  const result = await sandbox.readPage('https://public.example/article');
  assert.equal(result.read_ok, false);
  assert.equal(calls, 1, 'only the direct Worker request is allowed; no proxy fallback');
  assert.doesNotMatch(source, /r\.jina\.ai|microlink|thum\.io/i);
});

test('EGRESS-003: direct URL reader validates every redirect hop before following it', async () => {
  let calls = 0;
  const sandbox = {
    URL, String, Number, RegExp, Array, Set, Promise,
    RP_MAX: 1000, T: () => undefined,
    rpHtml: raw => ({ title: '', desc: '', body: String(raw) }),
    fetch: async (_url, init) => { calls++; assert.equal(init.redirect, 'manual'); return { ok: false, status: 302, headers: { get: key => key === 'location' ? 'http://127.0.0.1/admin' : null }, text: async () => '' }; }
  };
  const source = sliceBetween('const RP_LOGIN =', '\n// ---------- v61');
  vm.runInNewContext(source + '\nglobalThis.readPage = readPage;', sandbox);
  const result = await sandbox.readPage('https://public.example/redirect');
  assert.equal(result.read_ok, false);
  assert.equal(calls, 1, 'private redirect destination must never be fetched');
});
