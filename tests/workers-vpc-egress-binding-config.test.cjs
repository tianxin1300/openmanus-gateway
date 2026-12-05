'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Worker EGRESS is bound exactly once to the approved default VPC network', () => {
  const config = fs.readFileSync(path.join(__dirname, '..', 'wrangler.toml'), 'utf8');
  const blocks = config.split('[[vpc_networks]]').slice(1);
  const egress = blocks.filter(block => /^binding\s*=\s*"EGRESS"\s*$/m.test(block));

  assert.equal(egress.length, 1, 'exactly one EGRESS VPC binding must exist');
  assert.match(egress[0], /^network_id\s*=\s*"cf1:network"\s*$/m);
  assert.match(egress[0], /^remote\s*=\s*true\s*$/m);
  assert.match(config, /TLS decryption remains pending user confirmation/);
});
