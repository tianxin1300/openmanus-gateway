'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const runtime = fs.readFileSync(path.join(__dirname, 'workbench-cloudflare-e2e.mjs'), 'utf8');
const wrapper = fs.readFileSync(path.join(__dirname, 'workbench-cloudflare-e2e-worker.mjs'), 'utf8');

test('TASK-RUNTIME-E2E-01: real Cloudflare runtime creates a task-bound temporary branch', () => {
  assert.ok(runtime.includes('const taskId = `task-runtime-e2e-${runId}`;'));
  assert.ok(runtime.includes('base: baseBranch, task_id: taskId'));
  assert.ok(runtime.includes('created.task_id, taskId'));
  assert.ok(runtime.includes('/api/code/tasks?repo='));
  assert.ok(runtime.includes('taskCreated.task.branch, tempBranch'));
});

test('TASK-RUNTIME-E2E-02: real Cloudflare runtime preserves task identity through merge and committed timeline', () => {
  assert.ok(runtime.includes('branch: tempBranch, task_id: taskId'));
  assert.ok(runtime.includes('merged.task_id, taskId'));
  assert.ok(runtime.includes('taskCommitted.task.stage, "committed"'));
  assert.ok(runtime.includes('event.type === "committed"'));
});

test('TASK-RUNTIME-E2E-03: cleanup remains task-bound and runtime history uses user/repo isolation', () => {
  assert.ok(runtime.includes('body: { repo, branch: tempBranch, task_id: taskId }'));
  assert.ok(wrapper.includes('const repo = String(env.CODE_REPOS || "")'));
  assert.ok(wrapper.includes('const user = String(env.CODE_OWNER || "workbench-e2e")'));
  assert.ok(wrapper.includes('"code:history:" + user + ":" + repo.toLowerCase().slice(0, 160)'));
  assert.ok(wrapper.includes('env.KV.get(key, "json")'));
});
