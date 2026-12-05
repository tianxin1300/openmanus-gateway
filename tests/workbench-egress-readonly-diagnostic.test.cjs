'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/verify-cloudflare-build-incident.yml'), 'utf8');

test('EGRESS-012: Cloudflare egress verification is GET-only and cannot mutate account resources', () => {
  assert.match(workflow, /CLOUDFLARE_API_TOKEN:\s*\$\{\{\s*secrets\.CLOUDFLARE_API_TOKEN\s*\}\}/);
  assert.match(workflow, /CLOUDFLARE_ACCOUNT_ID:\s*\$\{\{\s*secrets\.CLOUDFLARE_ACCOUNT_ID\s*\}\}/);
  assert.match(workflow, /permissions:\s*\n\s+contents:\s+read/);
  assert.match(workflow, /method="GET"/);
  assert.match(workflow, /WORKER_NAME:\s*openmanus-gateway/);
  assert.match(workflow, /worker != "openmanus-gateway"/);
  assert.doesNotMatch(workflow, /inputs\.worker_name/);
  assert.doesNotMatch(workflow, /method\s*=\s*["'](?:POST|PUT|PATCH|DELETE)["']/i);
  assert.doesNotMatch(workflow, /curl\s+-X\s+(?:POST|PUT|PATCH|DELETE)|wrangler\s+deploy|wrangler\s+secret\s+put/i);
  assert.match(workflow, /workers\/scripts\/.*\/settings/);
  assert.match(workflow, /gateway\/rules/);
  assert.match(workflow, /teamnet\/virtual_networks/);
  assert.match(workflow, /teamnet\/routes/);
  assert.match(workflow, /connectivity\/directory\/services/);
  assert.match(workflow, /DIAGNOSTIC_MODE=READ_ONLY_GET_ONLY/);
  assert.doesNotMatch(workflow, /print\([^)]*token/i);
});
