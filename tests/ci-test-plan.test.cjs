const test = require("node:test");
const assert = require("node:assert/strict");
const buildTestPlan = async input => (await import("../scripts/ci-test-plan.mjs")).buildTestPlan(input);

const allTests = [
  "tests/agent-context-unification.test.cjs",
  "tests/agent-conversation-capability.test.cjs",
  "tests/agent-tool-policy.test.cjs",
  "tests/code-auto-debug.test.cjs",
  "tests/code-mode-providers.test.cjs",
  "tests/ci-test-plan.test.cjs",
  "tests/task-manifest.test.cjs",
  "tests/workbench-acceptance.test.cjs",
  "tests/workbench-acceptance-phase1.test.cjs",
  "tests/workbench-behavior.test.cjs",
  "tests/workbench-project-read.test.cjs",
  "tests/workbench-project-registry.test.cjs",
  "tests/workbench-secret-isolation.test.cjs",
  "tests/workflow-cache-coordination.test.cjs",
  "tests/workflow-installation-freeze-inventory.test.cjs",
  "tests/workflow-trigger-contract.test.cjs",
  "tests/local-runtime-task-bridge.test.cjs",
  "tests/provider-local-runtime-cli.test.cjs",
  "tests/local-runtime-task-bridge.test.cjs",
  "tests/provider-local-runtime-cli.test.cjs",
  "tests/provider-local-runtime-vault.test.cjs",
  "tests/provider-local-runtime-siwc.test.cjs",
  "tests/provider-local-runtime-siwc-inference.test.cjs"
];

test("workflow changes select distinct L1 and L2 coverage", async () => {
  const plan = await buildTestPlan({ changed: [".github/workflows/test-project.yml"], allTests });
  assert.ok(plan.l1Files.includes("tests/workflow-trigger-contract.test.cjs"));
  assert.ok(plan.l2Files.includes("tests/workflow-cache-coordination.test.cjs"));
  assert.ok(plan.l2Files.length > 0);
  assert.equal(plan.l3Required, true);
  assert.equal(plan.l4Required, false);
});

test("module changes select unit tests and separate integration regression", async () => {
  const plan = await buildTestPlan({ changed: ["workbench/tool-policy.js"], allTests });
  assert.ok(plan.l1Files.includes("tests/agent-tool-policy.test.cjs"));
  assert.ok(plan.l2Files.includes("tests/workbench-behavior.test.cjs"));
  assert.ok(plan.l2Files.includes("tests/workbench-project-read.test.cjs"));
  assert.equal(plan.l3Required, true);
  assert.equal(plan.l4Required, false);
});

test("Workbench service policy changes do not trigger the device matrix", async () => {
  const plan = await buildTestPlan({ changed: ["workbench/tool-policy.js"], allTests });
  assert.equal(plan.l4Required, false);
});

test("workbench UI paths trigger the L4 matrix", async () => {
  const plan = await buildTestPlan({ changed: ["workbench/ui/panel.js"], allTests });
  assert.equal(plan.l4Required, true);
});

test("worker entry changes run all remaining Node tests as L2", async () => {
  const plan = await buildTestPlan({ changed: ["worker.js"], allTests });
  assert.ok(plan.l1Files.length > 0);
  assert.ok(plan.l2Files.length > 0);
  assert.equal(plan.l1Files.length + plan.l2Files.length, allTests.length);
});

test("unknown changes fall back to the full Node test set", async () => {
  const plan = await buildTestPlan({ changed: ["unknown/new-runtime-area/file.js"], allTests });
  assert.deepEqual(plan.l1Files, [...allTests].sort());
  assert.deepEqual(plan.l2Files, []);
  assert.match(plan.fallbackReason, /unmapped-change/);
});

test("provider local runtime source plus docs selects only its focused suites without L3", async () => {
  const plan = await buildTestPlan({
    changed: [
      "provider-local-runtime/vault.cjs",
      "provider-local-runtime/siwc.cjs",
      "provider-local-runtime/cli.cjs",
      "provider-local-runtime/bridge-worker.mjs",
      "PROVIDER-SIWC-LOCAL-AUTH.md"
    ],
    allTests
  });
  assert.deepEqual(plan.l1Files, [
    "tests/local-runtime-task-bridge.test.cjs",
    "tests/provider-local-runtime-cli.test.cjs",
    "tests/provider-local-runtime-siwc-inference.test.cjs",
    "tests/provider-local-runtime-siwc.test.cjs",
    "tests/provider-local-runtime-vault.test.cjs"
  ]);
  assert.deepEqual(plan.l2Files, []);
  assert.equal(plan.l3Required, false);
  assert.equal(plan.l4Required, false);
});

test("CI test planner implementation changes use focused contract tests without unrelated L3", async () => {
  const plan = await buildTestPlan({ changed: ["scripts/ci-test-plan.mjs"], allTests });
  assert.deepEqual(plan.l1Files, ["tests/ci-test-plan.test.cjs"]);
  assert.deepEqual(plan.l2Files, []);
  assert.equal(plan.l3Required, false);
  assert.equal(plan.l4Required, false);
});

test("empty diff falls back to the full Node test set", async () => {
  const plan = await buildTestPlan({ changed: [], allTests });
  assert.deepEqual(plan.l1Files, [...allTests].sort());
  assert.equal(plan.l3Required, true);
});
