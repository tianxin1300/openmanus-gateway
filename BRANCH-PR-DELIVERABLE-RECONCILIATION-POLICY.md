# Branch, PR, and Deliverable Reconciliation Policy

**Effective:** 2026-12-14  
**Authority:** Mandatory repository-wide execution gate. This policy supplements (and does not replace) the owning architecture, security, acceptance, and test contracts.

## 1. Non-negotiable rule

No agent, GPT session, Manus run, automation, or contributor may create a new branch, start a repair, refactor, duplicate test suite, or open a replacement PR for an existing architectural/work item until the prior implementation and evidence have been reconciled across the current repository. A gap written in a document is not proof that code is absent. `IMPLEMENTED_NOT_INTEGRATED` means reuse the implementation and close the integration gap; it does not authorize reimplementation.

## 2. Mandatory pre-work repository scan

Before every development, repair, refactor, test-expansion, integration, or cleanup task, refresh and record:

1. Current `main` SHA and repository tree.
2. **All** remote branches, paginated to completion; include branch name, HEAD SHA, protection state, and last commit metadata.
3. **All** open PRs and all closed/merged PRs, paginated to completion; include head/base SHA, merge SHA, changed files, commits, status, reviews, and check runs.
4. Commit history and ancestry/compare results for candidate branches against current `main`.
5. Actual file-level diffs, tests, call paths, contracts, and documentation—not branch names or PR titles alone.
6. Actions runs and test evidence tied to exact commit SHAs; distinguish PASS, FAIL, SKIPPED, CANCELLED, and ENVIRONMENT_BLOCKED.
7. Existing branch-cleanup workflow, relay contract, branch protections, and available connector permissions before any deletion or dispatch.

A scan is complete only when pagination reaches the end and counts reconcile. If permissions, API limits, or connector coverage prevent this, state exactly what was not inspected; do not describe a partial scan as full-repository review.

## 3. Reconciliation classifications

Every candidate branch/PR/work item must receive one explicit disposition:

- `ALREADY_IN_MAIN`: implementation is present in current main; close duplicate work without rewriting it.
- `VERIFIED_REUSABLE`: implementation and relevant tests are evidenced; reuse as-is unless a new incompatibility or threat is demonstrated.
- `IMPLEMENTED_NOT_INTEGRATED`: code exists but lacks a specific adapter, entry-point connection, policy integration, or end-to-end verification; preserve the implementation and add only the smallest integration delta.
- `DUPLICATE_IMPLEMENTATION`: compare actual code, call paths, data contracts, tests, and docs; select one canonical implementation and recover unique value before retiring duplicates.
- `UNIQUE_UNMERGED_DELIVERABLE`: preserve and integrate its unique code/tests/docs through an existing suitable PR or minimal-diff path.
- `GAP_NOT_VERIFIED`: evidence does not establish presence or absence; investigate before authorizing implementation.
- `CONFIRMED_GAP`: current main and all relevant historical work have been inspected and a concrete missing behavior/test is demonstrated.
- `SAFE_TO_ARCHIVE_OR_DELETE`: no unique commits, unmerged value, open PR dependency, protection, workflow reference, or other consumer remains; record evidence before removal.
- `KEEP_ACTIVE`: branch remains the canonical active work or contains valuable unfinished work.

Do not infer semantic duplication from matching branch names or infer safety from matching HEADs alone. Do not delete a branch merely because its PR is closed. Preserve unique commits, tests, documentation, and evidence first.

## 4. Single-owner / no-repeat implementation ledger

For each architecture item, maintain one canonical record containing: item ID; behavior/contract; classification; canonical implementation paths; originating branch(es); related PR(s); relevant commit SHA(s); tests and exact Actions run IDs; current-main presence; unique unmerged delta; integration owner; final disposition. Update the existing authoritative ledger/handoff rather than creating competing status documents.

A new branch is permitted only when the scan proves that no suitable active branch or PR can safely own the work, or a separate isolation boundary is technically necessary. The task record must explain why reuse is not possible and link the reconciled prior work. Prefer the existing branch/PR and minimal-diff continuation.

## 5. Test evidence and anti-loop controls

- Do not rerun an already-passing test set unless code, test, environment, or required acceptance target changed, or a concrete reason is recorded.
- Do not create a new test suite that duplicates existing coverage. Extend the owning tests and preserve test-to-contract traceability.
- A test result applies only to its exact tested SHA and environment. Historical PASS does not prove current-main PASS.
- `SKIPPED`, `ENVIRONMENT_BLOCKED`, or unrun checks are never PASS.
- A failed run must be classified by root cause; fix the owning implementation or test harness rather than opening a parallel branch for the same defect.
- Stop repeated work when the evidence shows the behavior is already implemented and accepted. Record the evidence and move to the next distinct gap.

## 6. Integration and cleanup

Recover unique branch value before closing or deleting anything. Integrate verified deliverables through the existing canonical PR/branch, validate the integrated SHA, and update the owning architecture, acceptance, memory, and handoff records. Branch deletion is a separate, evidence-based operation; respect branch protections and the repository's controlled cleanup workflow. Never bypass an approved relay/allowlist or confirmation gate.

Merging code into `main` and production deployment are separate decisions. Follow the user's explicit authorization boundary for each; a lack of production-deployment authorization is not a reason to strand validated code outside the authorized integration path.

## 7. Required final accounting

Every task report must state: baseline main SHA; complete-scan counts and pagination status; branch/PR dispositions; reused historical deliverables; newly changed files and why each was necessary; branch and PR; exact commit SHA; test commands/results; Actions run IDs and exact tested SHAs; integration status; cleanup status; remaining blockers and uninspected surfaces. Never claim full completion from a plan, report, partial sample, or preview-only workflow.

## 8. Required reading

This policy is mandatory alongside [AGENTS.md](./AGENTS.md), [GPT-START-HERE.md](./GPT-START-HERE.md), [PROJECT-MEMORY.md](./PROJECT-MEMORY.md), [DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md](./DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md), [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md), and [ACCEPTANCE.md](./ACCEPTANCE.md). Those files retain ownership of their existing subjects; this document owns the repository-wide no-duplicate-work and reconciliation gate.


## 9. Anti-loop enforcement: one canonical implementation, one owner

The following controls are mandatory for GPT, Manus, automation, and every contributor:

- **One work item, one canonical owner.** Search the existing branch/PR/commit/test/evidence ledger before acting. Continue the existing suitable branch/PR; do not create a parallel branch, duplicate PR, second implementation, or competing acceptance document for the same work.
- **No repeated work by default.** Do not restart, re-plan, reimplement, or re-test a completed or active task merely because a new conversation, agent, or handoff begins. Reopen only when the baseline materially changed, new evidence invalidates the prior result, a distinct requirement was approved, or a reproducible defect is demonstrated. Record the reason and link prior work.
- **One canonical implementation per behavior.** Multiple implementations require a proven separate security/isolation boundary, provider/runtime adapter, compatibility contract, or independently versioned behavior, with documented rationale and parity tests.
- **One canonical test owner per contract.** Extend the owning test suite. New test files/suites require evidence existing tests cannot express the new contract. Do not copy test cases or rerun the same SHA/scope/environment without a concrete reason.
- **Evidence reuse is mandatory.** Reuse prior PASS only when tested SHA, scope, environment, and acceptance target remain unchanged. Otherwise run the smallest required delta. Fix failures in the owning implementation/harness, not a parallel repair branch.
- **Branch/PR creation is an exception.** A new branch requires a recorded explanation that no existing active branch/PR can own the delta safely, its baseline SHA, prior work compared, and integration destination. A new PR must be a distinct deliverable and link related/superseded PRs. Stacked branches need explicit dependency order and one integration destination.
- **Consolidate, then retire.** Recover every unique commit, code path, test, document, and evidence record before closing/deleting. Never delete based only on age, naming, matching HEAD, or closed PR state. Use the controlled cleanup workflow and confirmation gates.
- **Stop the loop.** When evidence proves a requirement is implemented and accepted, mark it complete and move to the next distinct gap. Do not repeat audits or implementation without a material state change. Maintain the existing authoritative ledger, not competing status reports.
- **Incomplete scan means no new implementation.** Mark missing surfaces precisely and limit activity to non-duplicative discovery; never claim full review or authorize duplicate work from partial evidence.

Any plan/report proposing repeated work without these gates is non-compliant. This policy does not authorize merging main, destructive branch deletion, production deployment, or core AgentOS/state-machine changes; those retain separate authorization gates.
