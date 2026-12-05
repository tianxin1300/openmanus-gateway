'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
function sourceBetween(startToken, endToken) {
  const start = worker.indexOf(startToken), end = worker.indexOf(endToken, start);
  assert.ok(start >= 0 && end > start, 'expected Worker source boundary: ' + startToken);
  return worker.slice(start, end);
}

test('MPE-001: configured model-provider URLs share the reserved-host deny policy', () => {
  const ipPolicy = sourceBetween('function rpIpv6Groups(', 'async function readPage(');
  const providerPolicy = sourceBetween('function modelProviderUrl(', 'async function modelProviderFetch(');
  const sandbox = {
    URL, String, Number, Array, Set, RegExp,
    MODEL_PROVIDER_HOSTS: new Set(['api.groq.com'])
  };
  vm.runInNewContext(ipPolicy + '\n' + providerPolicy + '\nglobalThis.validate = modelProviderUrl;', sandbox);
  assert.equal(sandbox.validate('https://api.groq.com/v1/chat/completions', 'Groq'), 'https://api.groq.com/v1/chat/completions');
  assert.equal(sandbox.validate('https://api.toter.me/v1/chat/completions', 'Toter'), 'https://api.toter.me/v1/chat/completions');
  assert.equal(sandbox.validate('https://dify.example.net/v1/chat-messages', 'Dify'), 'https://dify.example.net/v1/chat-messages');
  assert.equal(sandbox.validate('https://gateway.tgmeng.example.net/v1/hot/search', 'Tgmeng'), 'https://gateway.tgmeng.example.net/v1/hot/search');
  assert.equal(sandbox.validate('https://bus-gateway.example.net/api', 'ShanghaiBus'), 'https://bus-gateway.example.net/api');
  assert.equal(sandbox.validate('https://tunnel.trycloudflare.com/api/tags', 'Kaggle'), 'https://tunnel.trycloudflare.com/api/tags');
  for (const host of [
    'metadata', 'metadata.svc', 'cache.default.svc', 'cache.cluster',
    'printer.home.arpa', 'hidden.onion', 'host.example', '127.0.0.1', '[::1]'
  ]) {
    assert.throws(() => sandbox.validate('https://' + host + '/v1/chat/completions', 'Toter'), /未获允许/, host);
  }
});
