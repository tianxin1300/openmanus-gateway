# P0 Code Handoff — Task Correlation and Event Envelope

Updated: 2026-12-14

## Scope and ownership

- Workstream: P0 / UEAP task lineage and audit-event envelope.
- Original baseline main SHA: `18a8c2b889e6a16610806d147be2de30607adf8d`.
- Branch: `p0/task-correlation-event-envelope-20261214`.
- This work is isolated from the active governance/document recovery PR #1436 and does not modify any existing PR branch.
- No AgentOS state machine rewrite, no new dependency, no Build-policy change, no Cloudflare resource/secret mutation, and no production deployment.

## Verified baseline

- `worker.js` already persists Workbench task records, parent_task_id, bounded event history, checkpoints, manifests, verification results, delivery evidence and Actions run links.
- Task identity and durable task ownership are already covered by `tests/task-id-lineage.test.cjs` and `tests/task-id-workflow-context.test.cjs`.
- The existing event append path accepted caller-supplied `schema_version`, `event_id`, `task_id`, `correlation_id` and `at` because event properties were spread after server-authored fields.
- Existing task records had no stable `correlation_id`; child task lineage did not expose a shared correlation value.

## Change in this branch

1. Persist a deterministic task correlation ID: top-level tasks use `corr-task-...`; children inherit `corr-parent task id`. Task IDs remain distinct.
2. Version each appended task event with `schema_version: 1`.
3. Resolve a child task's correlation ID from its persisted parent record, so nested descendants retain the root correlation ID; retain a deterministic fallback when the parent record is unavailable.
4. Extend the lineage test to cover parent → child → grandchild correlation continuity.
5. Keep `parent_task_id` immutable after creation while accepting the parent ID only when the child record is first created.
6. Generate an event ID and bind event `task_id`, `correlation_id`, `parent_task_id`, type and timestamp from the server-side task record.
7. Prevent a patch-provided `correlation_id` from overriding the server-derived value.
8. Preserve event-specific payload fields and existing bounded 100-event history / 50-run history.

## Validation boundary

- New tests: `tests/task-correlation-envelope.test.cjs`, cases P0-UEAP-001..005 (event integrity, nested lineage, immutable parent binding, user/repository isolation, correlation override rejection).
- Exact-head run `49272948089` on `397b2583c9dbb37a94f4f5be913aff375333bbb3`: L1 PASS (1,069 tests), L2 PASS, L3 PASS (GitHub lifecycle and Workbench merge/CAS E2E); L4 SKIPPED.
- Regression run `49273770242` on `4cdbece4bb90c1d8078a7a27f978b521bd8e1897`: L1 FAIL (two new parent-lineage tests exposed the initial-parent-ID regression), L2 PASS. Fixed by preferring the already-persisted parent ID and accepting the supplied parent ID only on initial record creation.
- Exact-head run `49273954015` on `009dd2ce08191329949993e29a163f81b09c2e3b`: L1 PASS, L2 PASS, L3 PASS; L4 SKIPPED. L1 passed all 1,069 tests, including the five new P0-UEAP tests.
- Cloudflare Pages PR preview deployed successfully. Cloudflare Workers Build preview was SKIPPED / not deployed. Neither check represents a production deployment.
- No separate Build workflow was run; no Build-policy change. L4 browser/device/isolated preview matrix and real production runtime are not claimed.
- This is a focused task-record/event-envelope increment, not a claim that cross-entry UEAP, Audit Core, durable state machine or Evidence Ledger is complete.

## Next steps

- Before merge, recheck current main SHA, latest PR Head/diff, PR #1436 isolation and all current check runs.
- Merge only after all applicable merge gates pass. Do not modify PR #1436 or its files.


## 2026-12-14 current-main recovery — Workbench UEAP task/agent/run lineage

- Current recovery base main SHA: `8aec5d73bd9877ed1061175d36e06d8dc2a6e87f`.
- Historical source: PR #403, head `9a148b3dcebefac36cb08da79b35d0b1f63f044b`; 48 commits ahead / 73 behind current main and 54 changed files. The old PR was not merged or rewritten. Only the missing Workbench UEAP runtime behavior and directly related tests were recovered into this clean mainline branch.
- Current implementation PR: #1454 (Draft), branch `p0/task-correlation-event-envelope-20261214`, exact code/test head `5cce7a149a538c23536d3dddecee31d55a1d1e71`.
- PR #1436 and its branch were not modified.

### Additional implementation

1. A Workbench Agent execution gets an `agent_run_id`; a task can contain multiple Agent runs, while each event preserves the run ID that produced it.
2. Task events now use a server-authored structured envelope: schema version, event ID/timestamp, Actor, action, project/task/parent IDs, correlation ID, agent run ID and bounded result.
3. Actor attribution distinguishes initiating user, Agent and Worker system events. Caller-supplied actor/event identity fields cannot override server-owned values.
4. `codeProject` persists `task.received`, `model.call.started` and `model.call.completed`; intent is written before the model call and outcome afterward. If task/model audit persistence fails, execution stops fail-closed.
5. Pending Workbench changes preserve task correlation and Agent run identity. Task-bound workflow context passes both IDs into verify/deploy/both run records; run-index summaries and child runs expose the same lineage.
6. Existing active pending work is checked before a new Agent run is persisted, preventing a rejected second request from replacing the active task's run identity.
7. No new dependencies and no AgentOS state-machine rewrite.

### Exact-head validation

- Run [49288785587](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49288785587) on exact head `5cce7a149a538c23536d3dddecee31d55a1d1e71`.
- L1: 1,040/1,040 PASS.
- L2 affected integration: 58/58 PASS.
- L3: GitHub branch/PR lifecycle E2E PASS; Workbench merge transaction E2E PASS.
- L4 browser/device/isolated Preview matrix: SKIPPED, not PASS.
- No production deployment or production configuration change was performed.

### Remaining boundary

This closes only the Workbench task/Agent/model-call/workflow-run lineage slice. It does not close cross-entry UEAP for Feishu, Dify, Tool Hub, AgentOS or every Model/Runtime Gateway path; it does not establish a unified Audit Event Core/Evidence Ledger; and it does not complete deadline/budget/cancellation/recovery/approvalRef/revocation propagation or L4 real browser/device/Worker runtime acceptance. Overall P0 UEAP remains `IMPLEMENTED_NOT_INTEGRATED`; Audit Core remains `GAP_NOT_VERIFIED`.

### Next execution gates

- Keep PR #1454 unmerged until the user authorizes main integration.
- Before merge, re-read current main, all open PR heads/diffs and exact Actions evidence; verify PR #1436 isolation.
- After authorized merge, rerun applicable tests on the merge SHA, update mainline evidence and only then close/reconcile historical source PR #403.


---

## Current repository-wide branch reconciliation rule (2026-12-14)

This dated record remains historical evidence for its original scope/date; it must not be treated as proof of today's repository state. For any new work, first reconcile current main against all remote branches, all open/closed PRs, commit ancestry, actual implementation/test diffs, and exact-SHA Actions evidence. Do not equate documented gaps with missing implementations. Reuse `VERIFIED_REUSABLE`; for `IMPLEMENTED_NOT_INTEGRATED`, preserve the existing code and implement only the missing adapter/integration/verification; investigate `GAP_NOT_VERIFIED` before coding. Recover unique value before retiring duplicate branches, avoid repeat tests without a concrete reason, and keep one canonical implementation/evidence ledger. Follow [BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md](./BRANCH-PR-DELIVERABLE-RECONCILIATION-POLICY.md); disclose any incomplete scan. This policy does not rewrite the historical facts recorded above.


---
