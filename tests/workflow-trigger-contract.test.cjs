'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('test-project exposes parsed PR/manual triggers and gates L3/L4 by authorization and impact', async () => {
  const { parseYamlFiles } = await import('../scripts/preflight-checks.mjs');
  const workflowPath = path.resolve(__dirname, '../.github/workflows/test-project.yml');
  const workflow = parseYamlFiles([workflowPath])[workflowPath];
  assert.ok(workflow.on.pull_request, 'PR submission must start the fast validation lane');
  assert.ok(workflow.on.workflow_dispatch, 'expensive acceptance layers must remain manually triggerable');
  assert.equal(workflow.on.push, undefined, 'main merge must not repeat validation already completed on the PR merge tree');
  assert.ok(workflow.jobs['fast-validation'].outputs.docs_only, 'the fast lane must expose docs-only classification');
  const l3Condition = workflow.jobs['l3-e2e'].if || '';
  assert.match(l3Condition, /workflow_dispatch/);
  assert.doesNotMatch(l3Condition, /pull_request/, 'L3 must not run automatically on PR submission');
  const l4Condition = workflow.jobs['l4-device-matrix'].if || '';
  assert.match(l4Condition, /pull_request/);
  assert.match(l4Condition, /workflow_dispatch/);
  assert.match(l4Condition, /l4_required/);
  for (const name of ['target-job-negative-merge-branch', 'target-job-negative-rollback']) {
    assert.match(workflow.jobs[name].if || '', /workflow_dispatch/, name + ' belongs to manual L3 validation');
  }
  const steps = workflow.jobs['fast-validation'].steps;
  for (const name of ['Execute L1 unit tests', 'Execute L2 affected module integration tests']) {
    const step = steps.find(item => item.name === name);
    assert.ok(step && typeof step.run === 'string', name + ' must remain an executable test step');
    const buffer = /maxBuffer:\s*(\d+)\s*\*\s*1024\s*\*\s*1024/.exec(step.run);
    assert.ok(buffer && Number(buffer[1]) >= 16, name + ' must reserve at least 16 MiB for test output capture');
  }
});

test('Cloudflare Git integration owns automatic main deployments; Actions production deploys have no push trigger', () => {
  for (const file of ["deploy-worker.yml", "deploy-project.yml"]) {
    const source = fs.readFileSync(path.join(__dirname, "../.github/workflows", file), "utf8");
    assert.match(source, /^  workflow_dispatch:\s*$/m, file + " retains the owner-authorized emergency dispatch entrypoint");
    assert.doesNotMatch(source, /^  push:\s*$/m, file + " must not race Cloudflare Git integration on main pushes");
    assert.doesNotMatch(source, /github\.event_name == 'push'/, file + " must not retain a push-only deploy job path");
  }
});

test('inline run scalars do not contain YAML mapping indicators', () => {
  const workflowDir = path.join(__dirname, '../.github/workflows');
  const files = fs.readdirSync(workflowDir).filter(name => name.endsWith('.yml') || name.endsWith('.yaml'));
  for (const name of files) {
    const source = fs.readFileSync(path.join(workflowDir, name), 'utf8');
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      const match = line.match(/^\s*run:\s+(?![|>])(.+)$/);
      if (!match) continue;
      assert.doesNotMatch(match[1], /:\\s/, `${name}:${index + 1} has a colon-space in an inline YAML run scalar; use run: | instead`);
    }
  }
});


test('production deployment dispatch is restricted to the two existing main-only workflows', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /production_deploys = \{"deploy-project\.yml", "deploy-worker\.yml"\}/);
  assert.match(relay, /if ref != "main" or set\(inputs\) != \{"ref", "request_id", "authorize_deploy"\} or inputs\.get\("ref"\) != "main":/);
  assert.match(relay, /inputs\.get\("authorize_deploy"\) != "yes"/);
  assert.match(relay, /agentos-main-\[a-z0-9-\]\{8,120\}/);
  assert.match(relay, /blocked = \{"apply-v105\.yml"\}/);
  assert.match(relay, /not explicit_cleanup and not explicit_installation and not explicit_workbench_write and lower not in production_deploys and not any\(re\.fullmatch\(p, lower\) for p in category_patterns\)/);
  for (const file of ["deploy-worker.yml", "deploy-project.yml"]) {
    const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows", file), "utf8");
    assert.match(workflow, /authorize_deploy:/);
    assert.match(workflow, /inputs\.authorize_deploy == 'yes'/);
  }
});

test('merged-branch cleanup dispatch is exact-name, main-only, and requires deletion confirmation', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /explicit_cleanup = lower == "cleanup-merged-branches\.yml"/);
  assert.match(relay, /if ref != "main" or not required\.issubset\(inputs\) or set\(inputs\) - allowed:/);
  assert.match(relay, /mode not in \{"preview", "delete"\}/);
  assert.match(relay, /0 <= int\(age_text\) <= 3650/);
  assert.match(relay, /mode == "delete" and confirmation != "DELETE"/);
  assert.match(relay, /mode == "preview" and confirmation/);
});


test('relay skips only overlapping test-project dispatches for the same source commit', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /request\["workflow"\] == "test-project\.yml"/);
  assert.match(relay, /run\.get\("head_sha"\) == target_sha/);
  assert.match(relay, /run\.get\("status"\) in \{"queued", "in_progress"\}/);
  assert.match(relay, /SKIP_DUPLICATE_ACTIVE_DISPATCH/);
  assert.match(relay, /Completed runs remain retryable/);
});

test('relay permits only the exact authorized P0 test-project input schema and matching ref', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8');
  assert.match(relay, /not \{"ref", "authorize_l4"\}\.issubset\(inputs\) or set\(inputs\) - \{"ref", "authorize_l4", "request_id"\}/);
  assert.match(relay, /inputs\.get\("ref"\) != ref or not \(ref\.startswith\("fix\/p0-"\) or ref\.startswith\("ci\/"\)\)/);
  assert.match(relay, /inputs\.get\("authorize_l4"\) not in \{"no", "yes"\}/);
  assert.match(workflow, /inputs\.ref != ''.*github\.ref == format\('refs\/heads\/\{0\}', inputs\.ref\).*inputs\.authorize_l4 == 'yes'/);
  assert.match(workflow, /github\.ref == format\('refs\/heads\/\{0\}', inputs\.ref\)/);
});

test('installation preparation dispatch is main-only and requires exact one-run authorization', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  assert.match(relay, /explicit_installation = lower == "installation-environment-prepare\.yml"/);
  assert.match(relay, /not explicit_installation and not explicit_workbench_write and lower not in production_deploys/);
  assert.match(relay, /if ref != "main" or set\(inputs\) != required or inputs\.get\("ref"\) != "main":/);
  assert.match(relay, /inputs\.get\("authorize_installation"\) != "yes"/);
  assert.match(relay, /agentos-install-main-\[a-z0-9-\]\{8,80\}/);
});


test('Workbench Git writes are admitted only through the existing Relay with a request-scoped idempotency key', () => {
  const relay = fs.readFileSync(path.join(__dirname, '../.github/workflows/controlled-workflow-dispatch-relay.yml'), 'utf8');
  const target = fs.readFileSync(path.join(__dirname, '../.github/workflows/workbench-github-write.yml'), 'utf8');
  assert.ok(relay.includes('description: Server-generated idempotency key'));
  assert.ok(relay.includes('explicit_workbench_write = lower == "workbench-github-write.yml"'));
  assert.ok(relay.includes('SKIP_DUPLICATE_REQUEST_ID'));
  assert.ok(relay.includes('inputs.get("operation") not in {"create_branch", "update_file", "patch_file", "delete_file", "delete_branch", "merge_branch", "rollback"}'));
  assert.ok(relay.includes('inputs.get("request_id") != request_id'));
  assert.ok(target.includes('run-name: Workbench Git write'));
  assert.ok(target.includes('contents: write'));
  assert.ok(target.includes('allowed_paths_json'));
  assert.ok(target.includes('expected_head_sha'));
  assert.ok(target.includes('expected_blob_sha'));
  assert.ok(target.includes('confirm_main_write'));
  assert.ok(target.includes('actions/upload-artifact@v4'));
});


test('test-project concurrency supersedes stale PR runs but isolates dispatch tasks', () => {
  const source = fs.readFileSync(path.join(__dirname, '../.github/workflows/test-project.yml'), 'utf8');
  assert.ok(source.includes("group: test-project-${{ github.event_name }}-${{ github.event.pull_request.number || github.run_id }}"));
  assert.ok(source.includes("cancel-in-progress: ${{ github.event_name == 'pull_request' }}"));
  assert.ok(source.includes("run-name: test-project · ${{ github.event_name }} · ${{ github.event.pull_request.number || inputs.request_id || github.run_id }} · ${{ github.sha }}"));
  assert.match(source, /inputs\.request_id \|\| github\.run_id/);
  assert.match(source, /branches-ignore:[\s\S]*- 'e2e\/workbench-\*'/);
  assert.match(source, /startsWith\(github\.head_ref, 'code\/e2e-workbench-'\)/);
  assert.match(source, /needs\.l3-e2e\.result != 'skipped'/, 'L3 cleanup must not run when no L3 probe refs were created');
  const l4Start = source.indexOf('  l4-device-matrix:');
  const l4Header = source.slice(l4Start, source.indexOf('    runs-on:', l4Start));
  assert.match(l4Header, /needs\.fast-validation\.result == 'success'/, 'L4 must not survive cancellation or failure of its prerequisite');
  assert.doesNotMatch(l4Header, /always\(\)/, 'L4 job must not use always() to bypass prerequisite cancellation');
});
