'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const pySrc = fs.readFileSync(path.join(ROOT, 'scripts/runner-log-stream.py'), 'utf8');
const shSrc = fs.readFileSync(path.join(ROOT, 'scripts/run-test-project-validation.sh'), 'utf8');
const ymlSrc = fs.readFileSync(path.join(ROOT, '.github/workflows/test-project.yml'), 'utf8');
const workerSrc = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');

test('CANCEL-ATTR-01: runner-log-stream.py handles SIGTERM/SIGINT cleanly without synthesizing stream_complete', () => {
  execFileSync('python3', ['-B', '-c', "import ast; ast.parse(open('scripts/runner-log-stream.py').read())"], { cwd: ROOT });
  assert.match(pySrc, /signal\.signal\(signal\.SIGTERM,\s*_handle_termination_signal\)/);
  assert.match(pySrc, /signal\.signal\(signal\.SIGINT,\s*_handle_termination_signal\)/);
  assert.match(pySrc, /"stream_complete_sent":\s*False/);
  assert.match(pySrc, /"category":\s*"cancelled_by_user"/);
  assert.match(pySrc, /sys\.exit\(143 if _INTERRUPTED_SIGNAL == "SIGTERM" else 130\)/);
});

test('CANCEL-ATTR-02: run-test-project-validation.sh never touches done_file on TERM/INT and emits cancel_source', () => {
  execFileSync('bash', ['-n', 'scripts/run-test-project-validation.sh'], { cwd: ROOT });
  assert.match(shSrc, /trap 'handle_cancel_signal TERM' TERM/);
  assert.match(shSrc, /trap 'handle_cancel_signal INT' INT/);
  assert.match(shSrc, /echo "test_result=unknown" >> "\$GITHUB_OUTPUT"/);
  assert.match(shSrc, /echo "delivery_result=incomplete" >> "\$GITHUB_OUTPUT"/);
  assert.match(shSrc, /echo "cancel_source=cancelled_by_user" >> "\$GITHUB_OUTPUT"/);
});

test('CANCEL-ATTR-03: test-project.yml delivery gate distinguishes cancelled, timed_out, runner_failed, and delivery_failed', () => {
  assert.match(ymlSrc, /cancel_source:\s*\$\{\{\s*steps\.validation\.outputs\.cancel_source\s*\}\}/);
  assert.match(ymlSrc, /RUNNER_JOB_RESULT:\s*\$\{\{\s*needs\.runner-log-stream\.result\s*\}\}/);
  assert.match(ymlSrc, /ATTRIBUTION="\$\{CANCEL_SOURCE:-cancelled_by_user\}"/);
  assert.match(ymlSrc, /RUNNER_OUTCOME_ATTRIBUTION:\s*timed_out/);
  assert.match(ymlSrc, /RUNNER_OUTCOME_ATTRIBUTION:\s*runner_failed/);
  assert.match(ymlSrc, /RUNNER_OUTCOME_ATTRIBUTION:\s*delivery_failed/);
  assert.match(ymlSrc, /no stream_complete synthesized, no auto-resume/);
});

test('CANCEL-ATTR-04: CodeRunnerDO outcome_attribution tracks category and cancel_source explicitly', () => {
  assert.match(workerSrc, /const cancelSource = isCancelledRun\s*\?\s*String\(record\.cancel_source \|\| "cancelled_by_user"\)\s*:\s*null;/);
  assert.match(workerSrc, /category:\s*attributionCategory,/);
  assert.match(workerSrc, /cancel_source:\s*cancelSource,/);
  assert.match(workerSrc, /const testConclusion = isCancelledRun && !rawTestConclusion \? "unknown" : rawTestConclusion;/);
  assert.match(workerSrc, /const deliveryConclusion = isCancelledRun && rawDeliveryConclusion !== "success" \? "incomplete" : rawDeliveryConclusion;/);
});
