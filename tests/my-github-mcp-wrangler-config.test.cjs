'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const mcpRoot = path.join(root, 'integrations', 'my-github-mcp');
const mcpWrangler = fs.readFileSync(path.join(mcpRoot, 'wrangler.toml'), 'utf8');
const mcpWorker = path.join(mcpRoot, 'worker.js');
const gatewayWrangler = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');

test('my-github-mcp has a dedicated Wrangler entrypoint, not the Gateway root config', () => {
  assert.match(mcpWrangler, /^name = "my-github-mcp"$/m);
  assert.match(mcpWrangler, /^main = "worker\.js"$/m);
  assert.ok(fs.statSync(mcpWorker).isFile(), 'dedicated entrypoint must exist');
  assert.doesNotMatch(mcpWrangler, /^name = "openmanus-gateway"$/m);
  assert.doesNotMatch(mcpWrangler, /(?:^|\/)wrangler\.toml/);
  assert.match(gatewayWrangler, /^name = "openmanus-gateway"$/m);
  assert.match(gatewayWrangler, /^main = "worker\.js"$/m);
});

test('my-github-mcp Wrangler config preserves production secret binding out-of-band', () => {
  assert.match(mcpWrangler, /^keep_vars = true$/m);
  assert.match(mcpWrangler, /Required production secret_text bindings: MCP_DISPATCH_TOKEN and/);
  assert.match(mcpWrangler, /GATEWAY_GITHUB_TOKEN/);
  assert.match(mcpWrangler, /GATEWAY/);
  assert.match(mcpWrangler, /intentionally stores neither secret value/);
  assert.match(mcpWrangler, /Never copy secret values/);
  assert.match(mcpWrangler, /^\[vars\]$/m);
  const allowedMatch = mcpWrangler.match(/^MCP_ALLOWED_REPOSITORIES = '([^']+)'$/m);
  assert.ok(allowedMatch, 'the MCP repository allowlist must be configured');
  assert.deepEqual(JSON.parse(allowedMatch[1]), ['tianxin1300/openmanus-gateway', 'tianxin1300/openmanus-v2']);
  assert.doesNotMatch(mcpWrangler, /^MCP_DISPATCH_TOKEN\s*=/m);
  assert.equal((mcpWrangler.match(/^\[\[services\]\]$/gm) || []).length, 1, 'only one dedicated service binding is allowed');
  assert.match(mcpWrangler, /^binding = "GATEWAY"$/m);
  assert.match(mcpWrangler, /^service = "openmanus-gateway"$/m);
  assert.doesNotMatch(mcpWrangler, /^\[\[(?:durable_objects|kv_namespaces)\]\]$/m);
});


test('Gateway external MCP keeps an explicit path allowlist and never enables repository-wide wildcard access', () => {
  const match = gatewayWrangler.match(/^MCP_EXTERNAL_ALLOWED_PATHS = '([^']+)'$/m);
  assert.ok(match, 'Gateway declares the external MCP path policy');
  const paths = JSON.parse(match[1]);
  assert.ok(Array.isArray(paths) && paths.length > 0);
  assert.ok(!paths.includes('*'), 'repository-wide wildcard access remains disabled');
  for (const required of [
    'integrations/my-github-mcp/worker.js',
    'integrations/my-github-mcp/README.md',
    'integrations/my-github-mcp/wrangler.toml',
    'tests/my-github-mcp-contract.test.cjs',
    'tests/my-github-mcp-wrangler-config.test.cjs',
    'tests/runner-log-delivery-closure.test.cjs',
    'tests/branch-cleanup-policy.test.cjs',
    '.github/workflows/controlled-workflow-dispatch-relay.yml',
    '.github/workflows/cleanup-merged-branches.yml',
    'PROJECT-MEMORY.md',
    'P0-EXECUTION-CONTEXT-MATRIX-2026-12-11.md',
    'ACCEPTANCE.md'
  ]) assert.ok(paths.includes(required), 'external MCP explicitly permits ' + required);
});
