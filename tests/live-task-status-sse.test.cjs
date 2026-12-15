'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'worker.js'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');

test('LIVE-TASK-001: streamed task events are server-stamped and correlated to the server task id', () => {
  assert.match(worker, /const emitTaskEvent = async \(type, detail = \{\}\) =>/);
  assert.match(worker, /task_id: apiTaskId, server_time: new Date\(\)\.toISOString\(\)/);
  assert.match(worker, /emitTaskEvent\("task_created"/);
  assert.match(worker, /emitTaskEvent\("task_queued"/);
  assert.match(worker, /emitTaskEvent\("task_done"/);
  assert.match(worker, /emitTaskEvent\("task_failed"/);
});

test('LIVE-TASK-002: provider rotation emits provider/model start, timeout, error and retry events', () => {
  assert.match(worker, /onModelEvent\("model_start", \{ provider: name, model/);
  assert.match(worker, /onModelEvent\(timedOut \? "model_timeout" : "model_error"/);
  assert.match(worker, /onModelEvent\("model_retry"/);
  assert.match(worker, /onModelEvent\("task_continue"/);
  assert.match(worker, /onModelEvent: emitTaskEvent/);
});

test('LIVE-TASK-003: streamed output emits progress every 200 characters and final total', () => {
  assert.match(worker, /nextProgressChars = 200/);
  assert.match(worker, /while \(progressChars >= nextProgressChars\)/);
  assert.match(worker, /nextProgressChars \+= 200/);
  assert.match(worker, /total_chars: progressChars/);
});

test('LIVE-TASK-004: chat frontend parses named SSE events and displays a mobile-safe timeline above the composer', () => {
  assert.match(frontend, /async function readSSE\(r, onDelta, extra = \{\}, onTaskEvent = \(\) => \{\}\)/);
  assert.match(frontend, /line\.startsWith\("event:"\)/);
  assert.match(frontend, /line\.startsWith\("data:"\)/);
  assert.match(frontend, /id="task-live"/);
  assert.match(frontend, /id="task-live-trigger"/);
  assert.match(frontend, /id="task-live-panel"/);
  assert.match(frontend, /超过 30 秒无进展，正在检查/);
  assert.match(frontend, /max-height:min\(42vh,340px\)/);
  assert.match(frontend, /@media\(max-width:600px\)/);
});
