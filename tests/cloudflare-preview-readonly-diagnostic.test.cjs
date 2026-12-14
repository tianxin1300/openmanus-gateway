'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.join(__dirname, '..', '.github/workflows/verify-cloudflare-build-incident.yml'),
  'utf8'
);
const marker = "      - name: Inspect isolated Preview Worker bindings, active deployment, versions and audit logs (GET only)";
const start = workflow.indexOf(marker);
assert.notEqual(start, -1, 'preview diagnostic step must exist');
const previewStep = workflow.slice(start);

test('CF-PREVIEW-001: Preview diagnostic target and Cloudflare resource identifiers are fixed', () => {
  assert.match(workflow, /^\s+- preview\s*$/m);
  assert.match(workflow, /PREVIEW_WORKER_NAME:\s*openmanus-gateway-pr60-preview/);
  assert.match(previewStep, /CLOUDFLARE_API_TOKEN:\s*\$\{\{\s*secrets\.CLOUDFLARE_API_TOKEN\s*\}\}/);
  assert.match(previewStep, /CLOUDFLARE_ACCOUNT_ID:\s*\$\{\{\s*secrets\.CLOUDFLARE_ACCOUNT_ID\s*\}\}/);
  assert.match(previewStep, /AUDIT_SINCE:\s*\$\{\{\s*inputs\.audit_since\s*\}\}/);
  assert.match(previewStep, /AUDIT_BEFORE:\s*\$\{\{\s*inputs\.audit_before\s*\}\}/);
  assert.doesNotMatch(previewStep, /:\s*\\\$\{\{/);
  assert.match(previewStep, /worker != "openmanus-gateway-pr60-preview"/);
  assert.doesNotMatch(previewStep, /inputs\.worker_name|inputs\.script_name/);
  assert.match(previewStep, /b7af651ce05a42049c6da51921ccbcd7/);
  assert.match(previewStep, /64c76b72f3a24a8a9d0d209e11a154c6/);
});

test('CF-PREVIEW-002: every Preview Cloudflare request is explicitly GET-only', () => {
  assert.match(previewStep, /method="GET"/);
  assert.doesNotMatch(previewStep, /method\s*=\s*["'](?:POST|PUT|PATCH|DELETE)["']/i);
  assert.doesNotMatch(previewStep, /curl\s+-X\s+(?:POST|PUT|PATCH|DELETE)|wrangler\s+deploy|wrangler\s+secret\s+put/i);
  assert.match(previewStep, /NO_WORKER_DEPLOYMENT_OR_CLOUDFLARE_RESOURCE_MUTATION=true/);
  assert.match(previewStep, /NO_KV_DATA_READ_OR_WRITE_PERFORMED=true/);
});

test('CF-PREVIEW-003: current settings, active deployment and exact active versions are inspected', () => {
  assert.match(previewStep, /worker_path \+ "\/settings"/);
  assert.match(previewStep, /worker_path \+ "\/deployments"/);
  assert.match(previewStep, /deployments\[0\]/);
  assert.match(previewStep, /\/workers\/workers\/.*\/versions\//);
  assert.match(previewStep, /version\.get\("resources"\)/);
  assert.match(previewStep, /summarize_kv\("ACTIVE_VERSION_"/);
  assert.doesNotMatch(previewStep, /include=modules|modules,sourcemaps/);
});

test('CF-PREVIEW-004: KV bindings are classified without emitting namespace IDs', () => {
  assert.match(previewStep, /classification = "PRODUCTION_KV"/);
  assert.match(previewStep, /classification = "ISOLATED_PREVIEW_KV"/);
  assert.match(previewStep, /classification = "UNKNOWN_KV_NAMESPACE"/);
  assert.match(previewStep, /CURRENT_SETTINGS_KV_BINDINGS/);
  assert.match(previewStep, /ACTIVE_VERSION_/);
  assert.doesNotMatch(previewStep, /"namespace_id":\s*namespace_id/);
});

test('CF-PREVIEW-008: existing branch Preview objects are inspected without creation or deployment', () => {
  assert.match(previewStep, /preview_names = \(/);
  assert.match(previewStep, /ops\/cloudflare-preview-readonly-20261214/);
  assert.match(previewStep, /p0\/task-correlation-event-envelope-20261214/);
  assert.match(previewStep, /ci\/relay-serialize-duplicate-dispatch-20261204/);
  assert.match(previewStep, /\/previews\//);
  assert.match(previewStep, /collect_preview_metadata/);
  assert.match(previewStep, /PREVIEW_OBJECT_/);
  assert.match(previewStep, /summarize_kv\("PREVIEW_OBJECT_"/);
});

test('CF-PREVIEW-005: Observability settings are read but request-log query is not invoked', () => {
  assert.match(previewStep, /worker_path \+ "\/script-settings"/);
  assert.match(previewStep, /PREVIEW_REQUEST_LOGS_ENABLED/);
  assert.match(previewStep, /PREVIEW_REQUEST_LOGS_PERSIST/);
  assert.match(previewStep, /PREVIEW_REQUEST_LOGS_SAMPLE_RATE/);
  assert.match(previewStep, /PREVIEW_SCRIPT_SETTINGS_KEYS/);
  assert.match(previewStep, /PREVIEW_OBSERVABILITY_CONFIG_PRESENT/);
  assert.match(previewStep, /PREVIEW_OBSERVABILITY_CONFIG_STATE/);
  assert.match(previewStep, /PREVIEW_LOGS_CONFIG_KEYS/);
  assert.match(previewStep, /PREVIEW_REQUEST_LOG_QUERY=NOT_RUN_POST_REQUIRED_BY_LOG_QUERY_API/);
});

test('CF-PREVIEW-006: Audit Logs v2 query is bounded, cursor-paginated and reports coverage limits', () => {
  assert.match(workflow, /audit_since:/);
  assert.match(workflow, /audit_before:/);
  assert.match(previewStep, /"since": since/);
  assert.match(previewStep, /"before": before/);
  assert.match(previewStep, /"limit": 1000/);
  assert.match(previewStep, /params\["cursor"\] = cursor/);
  assert.match(previewStep, /def query_audit\(/);
  assert.match(previewStep, /"resource_id": worker/);
  assert.match(previewStep, /WORKER_RESOURCE_ID_AUDIT/);
  assert.match(previewStep, /\(production_kv, "PRODUCTION_KV"\)/);
  assert.match(previewStep, /\(preview_kv, "ISOLATED_PREVIEW_KV"\)/);
  assert.match(previewStep, /"resource_id": production_kv/);
  assert.match(previewStep, /"resource_id": preview_kv/);
  assert.match(previewStep, /label \+ "_PAGINATION_TRUNCATED="/);
  assert.match(previewStep, /_AGGREGATE=/);
  assert.match(previewStep, /_SAMPLE=/);
  assert.match(previewStep, /AUDIT_LOGS_COVERAGE_LIMITATION/);
  assert.match(previewStep, /control-plane audit events, not a complete KV data-plane access ledger/);
  assert.match(previewStep, /No matching entry does not prove no read occurred/);
});

test('CF-PREVIEW-007: diagnostic output redacts credentials and excludes actor identity and raw payloads', () => {
  assert.match(previewStep, /def redact\(value\)/);
  assert.match(previewStep, /REDACTED_TOKEN/);
  assert.match(previewStep, /REDACTED_ACCOUNT_ID/);
  assert.doesNotMatch(previewStep, /actor\.get\("email"|actor\.get\("ip_address"|print\(.*token/);
  assert.doesNotMatch(previewStep, /print\(json\.dumps\(entry/);
});
