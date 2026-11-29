'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
test('temporary injected failure proves verification diagnostics are captured', () => {
  assert.equal('intentionally-wrong', 'expected-value');
});
