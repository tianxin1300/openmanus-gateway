'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const worker = fs.readFileSync(path.join(__dirname, '..', 'worker.js'), 'utf8');
const studio = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'studio.js'), 'utf8');

test('P2-AUTO-001: project tasks dispatch a real verification workflow before exposing approval', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm(', start);
  const project = worker.slice(start, end);
  assert.ok(project.includes('const autoDebugEnabled = proj.repo === "tianxin1300/openmanus-gateway"'));
  assert.ok(project.indexOf('actions/workflows/" + CODE_VERIFY_WORKFLOW + "/dispatches') < project.indexOf('codePendingCreate(env, user, scopeRepo, pending)'));
  assert.match(project, /status: "verifying"/);
  assert.match(project, /max_attempts: 2/);
  assert.doesNotMatch(project, /actions\/workflows\/deploy-branch-preview\.yml\/dispatches/);
});

test('P2-AUTO-002: failed verification logs are redacted and sent to a bounded repair call', () => {
  assert.ok(worker.includes('codeVerifyErrorLines(log.text || log.msg'));
  assert.ok(worker.includes('await codeAutoDebugRepair(env, user, locked.pending)'));
  assert.ok(worker.includes('codeLLM(env, [{ role: "system", content: system }, { role: "user", content: userMessage }], 60000)'));
  assert.ok(worker.includes('codeApply(files, edits)'));
});

test('P2-AUTO-003: repairs are capped at two attempts and failure rolls back only the task branch', () => {
  assert.ok(worker.includes('Number(auto.attempts || 0) >= Number(auto.max_attempts || 2)'));
  assert.ok(worker.includes('codePendingDiscard(env, user, repo, rolling.pending, true)'));
  assert.ok(worker.includes('本次临时分支已回滚清理；原基线和用户已有改动未覆盖'));
});

test('P2-AUTO-004: approval is blocked until verification succeeds and preview dispatch follows success', () => {
  const confirmStart = worker.indexOf('async function codeConfirm(');
  const confirmEnd = worker.indexOf('async function codeChatEntry(', confirmStart);
  const confirm = worker.slice(confirmStart, confirmEnd);
  assert.ok(confirm.includes('["verifying", "repairing", "rolling_back"].includes(pending.status)'));
  const tickStart = worker.indexOf('async function codeAutoDebugTick(');
  const tickEnd = worker.indexOf('function codePendingView(', tickStart);
  const tick = worker.slice(tickStart, tickEnd);
  assert.ok(tick.indexOf('if (conclusion === "success")') < tick.indexOf('deploy-branch-preview.yml/dispatches'));
});

test('P2-AUTO-005: pending status exposes verification progress and the UI polls automatically', () => {
  assert.ok(worker.includes('"verifying", "repairing", "rolling_back"].includes(p.status'));
  assert.ok(worker.includes('const tick = await codeAutoDebugTick(env, user, repo, pend)'));
  assert.ok(studio.includes('autoDebugTimer = setTimeout(check, 2500)'));
  assert.ok(studio.includes('yesBtn.disabled = true; noBtn.disabled = true;'));
  assert.ok(studio.includes('j.auto_debug_result.message'));
});

test('P2-AUTO-006: non-gateway repositories are not sent to a workflow they do not own', () => {
  assert.ok(worker.includes('const autoDebugEnabled = proj.repo === "tianxin1300/openmanus-gateway"'));
  assert.ok(worker.includes('该仓库尚未配置自动测试/自动修复工作流'));
});

test('P2-AUTO-007: auto-repair only applies edits against files already changed by this task', () => {
  const start = worker.indexOf('async function codeAutoDebugRepair(');
  const end = worker.indexOf('async function codeAutoDebugTick(', start);
  const repair = worker.slice(start, end);
  assert.ok(repair.includes('const paths = [...new Set((pending.edits || []).map'));
  assert.ok(repair.includes('const applied = codeApply(files, edits)'));
  assert.ok(repair.includes('const changedPaths = [...new Set(applied.done.map'));
});


test('P2-AUTO-008: failed verification reads the request-matched structured Check Run, not the ZIP logs endpoint', () => {
  const start = worker.indexOf('async function codeAutoDebugTick(');
  const end = worker.indexOf('function codePendingView(', start);
  const tick = worker.slice(start, end);
  assert.ok(tick.includes('/check-runs?check_name='));
  assert.ok(tick.includes('String(item.external_id || "") === String(auto.request_id || "")'));
  assert.ok(tick.includes('diagnostic.output.summary'));
  assert.doesNotMatch(tick, /actions\/jobs\/.*\/logs/);
});

test('P2-AUTO-009: verification workflow captures and redacts command output into a failure Check Run', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'verify-project.yml'), 'utf8');
  assert.match(workflow, /checks: write/);
  assert.match(workflow, /tee \/tmp\/verify-test\.log/);
  assert.match(workflow, /Publish bounded failure diagnostics/);
  assert.match(workflow, /external_id: process\.env\.VERIFY_REQUEST_ID/);
  assert.match(workflow, /OpenManus verification diagnostics/);
  assert.match(workflow, /redact\(fs\.readFileSync/);
});


test('P2-AUTO-010: isolated Worker preview can use its own verified base branch while production defaults to main', () => {
  const start = worker.indexOf('async function codeProject(');
  const end = worker.indexOf('async function codeConfirm(', start);
  const project = worker.slice(start, end);
  assert.match(project, /const branch = String\(env\.CODE_BASE_BRANCH \|\| "main"\)/);
  assert.ok(project.includes('codeFileTree(env, proj.repo, branch)'));
  assert.ok(project.includes('codeProjectOverview(env, proj.repo, branch, tree)'));
  assert.ok(project.includes('codeCreateTempBranch(env, proj.repo, proj.repo.split("/") .pop(), branch)') || project.includes('codeCreateTempBranch(env, proj.repo, proj.repo.split("/").pop(), branch)'));
});

test('P2-AUTO-011: isolated real Worker E2E provisions and deletes CodeRunnerDO', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'code-auto-debug-cloudflare-e2e.yml'), 'utf8');
  const wrapper = fs.readFileSync(path.join(__dirname, 'code-auto-debug-e2e-wrapper.mjs'), 'utf8');
  assert.match(wrapper, /import worker, \{ CodeClaimDO, CodeRunnerDO \} from/);
  assert.match(wrapper, /export \{ CodeClaimDO, CodeRunnerDO \}/);
  assert.match(workflow, /name = "CODE_RUNNER"\s+class_name = "CodeRunnerDO"/);
  assert.match(workflow, /new_sqlite_classes = \["CodeClaimDO", "CodeRunnerDO", "E2EKV"\]/);
  assert.match(workflow, /deleted_classes = \["CodeClaimDO", "CodeRunnerDO", "E2EKV"\]/);
});

test('P2-AUTO-E2E-001: devrun bootstrap remains idempotent', () => {
  const devrun = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'devrun.js'), 'utf8');
  assert.match(devrun, /if\\s*\\(window\\.__omDev\\)\\s*return;/);
});
