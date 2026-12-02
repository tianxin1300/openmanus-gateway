'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const scanner = path.join(__dirname, '..', 'scripts', 'secret-canary-scan.mjs');

test('secret canary scanner fails closed when the canary or paths are missing', () => {
  const missing = spawnSync(process.execPath, [scanner, '--paths', os.tmpdir()], {
    encoding: 'utf8', env: { ...process.env, SECRET_CANARY: '' }
  });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /refusing to publish outputs/);
  const noPaths = spawnSync(process.execPath, [scanner], {
    encoding: 'utf8', env: { ...process.env, SECRET_CANARY: 'c'.repeat(64) }
  });
  assert.equal(noPaths.status, 2);
});

test('scanner detects canary in stdout, stderr, JSON, exceptions, summaries, artifacts and PR-output captures', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-canary-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const canary = process.env.SECRET_CANARY || crypto.randomBytes(32).toString('hex');
  assert.ok(canary.length >= 32, 'the test must use a real high-entropy canary');
  const surfaces = ['stdout.log', 'stderr.log', 'payload.json', 'exception.txt',
    'step-summary.md', 'artifact/report.bin', 'pr-output.txt'];
  for (const name of surfaces) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'safe output');
  }
  const clean = spawnSync(process.execPath, [scanner, '--paths', root], {
    encoding: 'utf8', env: { ...process.env, SECRET_CANARY: canary }
  });
  assert.equal(clean.status, 0, clean.stderr);
  for (const name of surfaces) {
    const file = path.join(root, name);
    fs.writeFileSync(file, Buffer.concat([Buffer.from('prefix:'), Buffer.from(canary), Buffer.from(':suffix')]));
    const leaked = spawnSync(process.execPath, [scanner, '--paths', root], {
      encoding: 'utf8', env: { ...process.env, SECRET_CANARY: canary }
    });
    assert.equal(leaked.status, 1, `scanner did not block ${name}`);
    assert.match(leaked.stderr, /publication blocked/);
    assert.doesNotMatch(leaked.stderr, new RegExp(canary));
    fs.writeFileSync(file, 'safe output');
  }
});
