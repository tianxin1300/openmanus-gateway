'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
test('temporary injected failure proves verification diagnostics preserve the failing assertion', () => {
  assert.equal('intentionally-wrong', 'expected-value');
});
