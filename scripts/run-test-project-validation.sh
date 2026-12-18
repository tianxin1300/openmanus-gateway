#!/usr/bin/env bash
# Run the planned L1/L2 suites once, preserving the real Runner output.
# When STREAM_LOGS=true, a task-bound OIDC uploader tails the same file while
# tests execute; it redacts credential values before any Gateway submission.
set -uo pipefail

L1_FILES=${L1_FILES:-'[]'}
L2_FILES=${L2_FILES:-'[]'}
STREAM_LOGS=${STREAM_LOGS:-false}
TEST_LOG=${TEST_OUTPUT:-/tmp/test-project-runner.log}
DONE_FILE=${RUNNER_LOG_DONE_FILE:-/tmp/test-project-runner.done}
STREAM_PID=""

mkdir -p "$(dirname "$TEST_LOG")"
: > "$TEST_LOG"

if [[ "$STREAM_LOGS" == "true" ]]; then
  rm -f "$DONE_FILE" /tmp/runner-log-stream.stderr
  python3 scripts/runner-log-stream.py --file "$TEST_LOG" --done-file "$DONE_FILE" >/tmp/runner-log-stream.stderr 2>&1 &
  STREAM_PID=$!
fi

run_tests() {
  local label="$1"
  local files_json="$2"
  local test_files

  test_files="$(node -e 'const a=JSON.parse(process.argv[1]||"[]"); if(!Array.isArray(a)) process.exit(2); process.stdout.write(JSON.stringify(a));' "$files_json" 2>/dev/null)"
  if [[ "$label" == "L1 unit tests" && "$test_files" == "[]" ]]; then
    printf 'ENVIRONMENT_BLOCKED: L1 planner returned no tests; refusing an empty green run.\n' | tee -a "$TEST_LOG" >/dev/null
    return 78
  fi
  if [[ "$test_files" == "[]" ]]; then
    return 0
  fi

  printf '\n=== %s ===\n' "$label" | tee -a "$TEST_LOG" >/dev/null
  TEST_FILES="$test_files" node - <<'NODE' 2>&1 | tee -a "$TEST_LOG" >/dev/null
const { spawn } = require('node:child_process');
const files = JSON.parse(process.env.TEST_FILES || '[]');
if (!files.length) {
  console.error('ENVIRONMENT_BLOCKED: selected test list is empty.');
  process.exit(78);
}
const child = spawn(process.execPath, ['--test', ...files], { stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', chunk => process.stdout.write(chunk));
child.stderr.on('data', chunk => process.stderr.write(chunk));
child.on('error', error => {
  console.error('ENVIRONMENT_BLOCKED: unable to start Node test runner: ' + error.message);
  process.exit(78);
});
child.on('close', code => process.exit(code === null ? 1 : code));
NODE
  return "${PIPESTATUS[0]}"
}

run_tests "L1 unit tests" "$L1_FILES"
L1_STATUS=$?
L2_STATUS=0
if [[ "$L2_FILES" != "[]" ]]; then
  run_tests "L2 affected module integration tests" "$L2_FILES"
  L2_STATUS=$?
else
  printf '\nL2_NOT_REQUIRED: no affected module integration scope was identified.\n' | tee -a "$TEST_LOG" >/dev/null
fi

SCAN_STATUS=0
node scripts/secret-canary-scan.mjs --paths "$TEST_LOG" || SCAN_STATUS=$?

STREAM_STATUS=0
if [[ "$STREAM_LOGS" == "true" ]]; then
  touch "$DONE_FILE"
  if [[ -n "$STREAM_PID" ]]; then
    wait "$STREAM_PID" || STREAM_STATUS=$?
  fi
  mkdir -p .ci-evidence/runner-log
  if [[ -f /tmp/runner-log-stream.stderr ]]; then
    cp /tmp/runner-log-stream.stderr .ci-evidence/runner-log/runner-log-stream.stderr
  fi
  if [[ "$STREAM_STATUS" -ne 0 ]]; then
    echo "CODE_TEST_RESULT: L1=$L1_STATUS; L2=$L2_STATUS; test_output_security=$SCAN_STATUS." >> "$GITHUB_STEP_SUMMARY"
    echo "RUNNER_LOG_DELIVERY_RESULT: failed; see sanitized runner-log-stream.stderr artifact. This is a delivery failure, not a test assertion failure." >> "$GITHUB_STEP_SUMMARY"
  else
    echo "RUNNER_LOG_DELIVERY_RESULT: delivered; last Gateway sequence is recorded by the uploader." >> "$GITHUB_STEP_SUMMARY"
  fi
fi

if [[ "$SCAN_STATUS" -eq 0 ]]; then
  cat "$TEST_LOG"
  mkdir -p .ci-evidence/runner-log
  cp "$TEST_LOG" .ci-evidence/runner-log/validation.log
fi

if [[ "$L1_STATUS" -ne 0 ]]; then
  echo "CODE_TEST_FAILURE: L1 unit tests exited with status $L1_STATUS." >> "$GITHUB_STEP_SUMMARY"
fi
if [[ "$L2_STATUS" -ne 0 ]]; then
  echo "CODE_TEST_FAILURE: L2 integration tests exited with status $L2_STATUS." >> "$GITHUB_STEP_SUMMARY"
fi
if [[ "$SCAN_STATUS" -ne 0 ]]; then
  echo "TEST_OUTPUT_SECURITY_FAILURE: output failed secret-canary inspection; artifact publication blocked." >> "$GITHUB_STEP_SUMMARY"
fi

TEST_RESULT=passed
if [[ "$L1_STATUS" -ne 0 || "$L2_STATUS" -ne 0 || "$SCAN_STATUS" -ne 0 ]]; then
  TEST_RESULT=failed
fi
DELIVERY_RESULT=not_requested
if [[ "$STREAM_LOGS" == "true" ]]; then
  DELIVERY_RESULT=delivered
  if [[ "$STREAM_STATUS" -ne 0 ]]; then DELIVERY_RESULT=failed; fi
fi
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "test_result=$TEST_RESULT" >> "$GITHUB_OUTPUT"
  echo "delivery_result=$DELIVERY_RESULT" >> "$GITHUB_OUTPUT"
  if [[ "$SCAN_STATUS" -eq 0 ]]; then echo "output_safe=true" >> "$GITHUB_OUTPUT"; fi
fi

if [[ "$TEST_RESULT" != "passed" ]]; then
  exit 1
fi
