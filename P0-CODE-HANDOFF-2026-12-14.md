# P0 Code Handoff — Task Correlation and Event Envelope

Updated: 2026-12-14

## Scope and ownership

- Workstream: P0 / UEAP task lineage and audit-event envelope.
- Base main SHA: `18a8c2b889e6a16610806d147be2de30607adf8d`.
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
3. Generate an event ID and bind event `task_id`, `correlation_id`, `parent_task_id`, type and timestamp from the server-side task record.
4. Prevent a patch-provided `correlation_id` from overriding the server-derived value.
5. Preserve event-specific payload fields and existing bounded 100-event history / 50-run history.

## Validation boundary

- New tests: `tests/task-correlation-envelope.test.cjs`, cases P0-UEAP-001..003.
- Tests and Actions: pending exact-head execution.
- Build: not run; current repository policy disables Build.
- L2/L3/L4 and real runtime: not claimed.
- This is a focused task-record/event-envelope increment, not a claim that cross-entry UEAP, Audit Core, durable state machine or Evidence Ledger is complete.

## Next steps

- Run the new focused tests and existing task-lineage / Workbench policy suites on the exact branch SHA.
- Inspect exact diff and Actions results.
- Only then open/merge according to the required checks and current repository ownership. Do not modify PR #1436 or its files.
