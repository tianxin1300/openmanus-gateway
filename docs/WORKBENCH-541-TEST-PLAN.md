# Workbench 541-case expansion plan

## Target and counting rule

The requested baseline is **221 second-stage workbench acceptance cases**. This count is intentionally separate from the repository-wide Node TAP total (which also includes provider, chat, and other project tests). The expansion adds exactly **320 new, independently identified cases**, targeting **541 second-stage workbench cases**.

| Track | Category | New cases | IDs |
|---|---|---:|---|
| A | Permission boundaries | 25 | WB2-PERM-001–025 |
| A | Idempotency | 25 | WB2-IDEM-001–025 |
| A | Multi-file review | 20 | WB2-REVIEW-001–020 |
| A | Failure cleanup | 25 | WB2-CLEAN-001–025 |
| A | Branch isolation | 20 | WB2-ISO-001–020 |
| A | Conflict protection | 25 | WB2-CONFLICT-001–025 |
| A | History and rollback | 20 | WB2-ROLLBACK-001–020 |
| A | Preview isolation | 20 | WB2-PREVIEW-001–020 |
| A | Review-to-push consistency | 20 | WB2-PUSH-001–020 |
| | **Track A subtotal** | **200** | |
| B | Online real verification | 30 | WB3-ONLINE-001–030 |
| B | Multi-project dynamic management | 25 | WB3-PROJECT-001–025 |
| B | Security and permissions | 20 | WB3-SEC-001–020 |
| B | Concurrency and conflicts | 20 | WB3-RACE-001–020 |
| B | Failure recovery and rollback | 15 | WB3-RECOVER-001–015 |
| B | Mobile experience | 10 | WB3-MOBILE-001–010 |
| | **Track B subtotal** | **120** | |
| | **Total new cases** | **320** | |
| | **Target total** | **541** | 221 + 320 |

## Required record for every case

Every case must carry all of the following fields. A title-only assertion or a row that merely checks its own metadata does not count as a behavior test.

- Stable unique ID and category.
- Concrete input: identity, repository/project, branch, paths, payload, response/status, or viewport as applicable.
- Operation: the exact function, HTTP request, GitHub API mutation, browser action, or Durable Object request.
- Expected result: exact return/status/state/ref/file list/audit event/visible UI condition.
- Failure判据: a concrete condition that makes the case fail.
- Evidence tier and execution link/run ID once executed.
- Cleanup requirements and postcondition for any disposable resource.

## Evidence tiers — do not conflate

- **L1 — isolated behavior test:** executes the repository's actual Worker/frontend function with explicitly identified stubbed external dependencies. Useful for branch logic, validation and error paths; never called a real GitHub/Cloudflare test.
- **L2 — real preview browser:** Playwright opens the actual Pages branch preview. Browser layout and DOM behavior are real; any stubbed API calls are called out and cannot prove backend behavior.
- **L3 — real GitHub API:** creates disposable refs/PRs/commits, verifies actual GitHub state, then closes/deletes only those disposable resources. Main SHA must be unchanged.
- **L4 — isolated Cloudflare runtime:** deploys a uniquely named temporary Worker, KV namespace and SQLite Durable Object class; requests traverse real Worker HTTP routes and real DO storage. Cleanup must verify resource deletion.
- **L5 — real cross-layer acceptance:** combines L2/L3/L4 evidence for the same run and proves the reviewed file list equals the resulting GitHub commit diff.
- **L6 — physical-device confirmation:** actual iPhone/iPad interaction. Emulated viewport/browser tests are not physical-device confirmation.

## Track A — 200 behavior cases

The nine requested categories are separate quotas. Cases must target distinct branch conditions, not repeat the same assertion with only an ID or cosmetic input changed.

### Permission boundaries — 25

Cover owner identity, automation identity, missing/expired/malformed token, repository allowlist, project ownership, read-vs-write scope, protected branches, absolute paths, traversal, encoded traversal, Unicode separators, dotfiles, secret/key/token patterns, symlink-like paths, invalid ref names, missing audit actor, actor mismatch, and fail-closed behavior when authorization context is incomplete.

### Idempotency — 25

Cover repeated create, repeated save with same blob, same request ID with changed payload, duplicate review action, repeated discard, repeated merge, retry after timeout before/after remote commit, duplicate history append, duplicate cleanup, lock reacquisition, lease expiry, token mismatch, unlock retry, and operation identity normalization. Verify both final state and number of external mutations.

### Multi-file review — 20

Cover accept/reject combinations over 2/3/10 files; rename accepted/rejected; delete accepted/rejected; add then reject; reject then re-add; same basename in different directories; path encoding; missing file SHA; stale SHA; duplicate paths; and review decision persistence after refresh.

### Failure cleanup — 25

Inject failures at each boundary: branch creation, blob/tree/commit creation, ref update, audit write, KV write/delete, branch delete, preview dispatch, preview status polling, cancellation, lock release, and cleanup retry. Assert which durable records remain and that recovery can continue without losing the user's work.

### Branch isolation — 20

Use two projects in one repository, one project across two repositories, two users, same project name under different owners, wrong base branch, wrong active branch, main/master/release refs, stale KV branch record, missing GitHub ref, and simultaneous project switching. Verify no cross-project read/write/merge.

### Conflict protection — 25

Cover base advancing before review, same-file base edit, disjoint base edit, delete/modify, rename/modify, identical blob, divergent blob, stale expected SHA, compare API 404/409/422/5xx, CAS race immediately before ref update, non-fast-forward rejection, retry after conflict, and preservation of the competing commit.

### History and rollback — 20

Cover ordered history, actor/repo/branch/commit/file metadata, pagination/retention, incomplete history, missing previous SHA, invalid commit, deleted path, binary file, large tree, partial rollback, multiple sequential rollbacks, rollback after a new commit, protected paths, and audit continuity. Rollback must create a new commit on current HEAD and must not force-rewrite history.

### Preview isolation — 20

Cover branch-to-preview mapping, two concurrent preview branches, invalid branch alias, URL encoding, wrong domain, stale URL, deployment failure, polling timeout, cancelled deployment, expired preview, preview metadata ownership, main/prod URL rejection, and no preview for unconfigured repositories.

### Review-to-push consistency — 20

Cover file-tree loading, search, opening a file, diff refresh, per-file accept/reject, accepted-path serialization, duplicate decisions, rename source/destination mapping, delete path mapping, refresh/reopen persistence, and final GitHub commit tree/diff equality. A UI decision is not proven until the final real GitHub commit contains exactly the accepted paths.

## Track B — 120 live cases

These are not to be implemented as mocked tests. They must use the temporary Cloudflare runtime workflow and disposable GitHub refs. If a capability cannot be reached through an isolated runtime, mark it blocked/unverified instead of substituting a mock.

### Online real verification — 30

Real HTTP requests to a uniquely provisioned Worker; verify deployment identity, routes, auth, branch state, GitHub refs, commit contents, history persistence, error statuses, health/readiness, and cleanup. Every write uses a disposable target branch, never main.

### Multi-project dynamic management — 25

Create and inspect multiple real projects/branches, switch context, repeat requests, interleave reads/writes, reject cross-project operations, remove one project while retaining another, and verify all GitHub refs and KV records independently.

### Security and permissions — 20

Exercise missing/invalid credentials, unauthorized actor, disallowed repository, protected refs, malformed request bodies, path traversal variants, secret-like paths, wrong E2E header, and unauthenticated access against the real temporary Worker. Verify denied requests do not create refs or mutate KV.

### Concurrency and conflicts — 20

Send overlapping HTTP requests to the real SQLite-backed Durable Object; verify exclusive lock acquisition, competing lock rejection, wrong-token unlock rejection, renewal, expiry, retry, and concurrent GitHub ref movement/CAS rejection. Record actual response and resulting ref SHA.

### Failure recovery and rollback — 15

Cause real not-found/stale-ref/conflict outcomes using disposable refs; verify the system retains recoverable records, can retry cleanup, can discard safely, and can roll back a real disposable commit without changing main. No fake upstream responses.

### Mobile experience — 10

Run Playwright against the real Pages preview on iPhone 14, iPhone 13 Pro and iPad 9 viewport profiles. Check viewport sizing, horizontal overflow, file tree/editor layout, review controls, navigation, preview visibility and scroll reachability. Keyboard overlap and touch feel still require L6 physical-device confirmation.

## Workflow and safety constraints

- All work stays on `code/workbench-541-expansion-20261129` and a Draft PR targeting the same non-main integration branch as the current second-stage work.
- The Cloudflare runtime suite must provision a run-unique Worker, KV namespace and SQLite DO namespace. It must not import production bindings, secrets or production URLs.
- GitHub integration tests may create only run-unique disposable refs/PRs. They must close/delete them in `finally`/always cleanup and assert main SHA unchanged.
- Pages preview must be branch-scoped. No production Pages or Worker deployment.
- No changes to `worker.js` unless a failing test demonstrates a product defect and the repair is separately scoped and reviewed. This expansion begins as test/verification work.
- PR #32, #60, #69, #102 and #133 are not modified by this work. PR #133 remains as-is.
- A case counts as passed only when its operation actually ran and its assertion passed. Skipped, blocked, unconfigured, or unexecuted cases do not count as passed.

## Execution ledger and acceptance status — 2026-11-29

### Evidence actually observed

- **L1 isolated logic:** `test-project` run 46208421126 completed with **469/469 passed, 0 failed, 0 skipped** on commit `e2d68ad1ef0ff88be3a8a596e122ec418d7c59cc`. This includes the 200 Track A cases, but those run with test harnesses/stubs for external services. They are unit/behavior evidence only and are **not** counted as real GitHub or Cloudflare integration.
- **L2 real Pages preview browser (previous accepted SHA):** the actual branch preview passed **20 distinct Playwright definitions** on each of Chromium iPhone 14, WebKit iPhone 14, WebKit iPhone 13 Pro, and WebKit iPad 9 (80 executions total). These are 20 unique definitions repeated across four browser profiles, not 80 unique acceptance cases. The original 10 mobile definitions check real preview DOM/layout at emulated viewports; they do not prove physical-device keyboard/touch behavior.
- **Additional mobile checks (not counted toward the 320-case quota):** 10 supplemental definitions `WB3-MOBILE-011`–`020` were added on commit `3ecf39440fa7b43f047ef542ff7f0eae431333be`. They inspect the real Pages DOM for search/editor sizing, project/branch toolbar bounds, preview/result separation, refresh control hit area, terminal containment, run-log reachability, and close-control reachability. They are supplemental regression checks, not a change to the requested 10-case Track B quota. Their fresh browser execution is pending.
- **L4 isolated Cloudflare runtime:** run 46209315401 provisioned a temporary Worker, KV namespace and SQLite Durable Object and executed real HTTP requests. It passed the initial merge/history setup and a number of live lock, authorization, project and contention requests, but the suite stopped at the rollback acceptance step. The real `/api/code/rollback` request returned HTTP 400 with `当前项目没有可回滚的历史记录` even though the preceding real merge had written a history row. The test therefore correctly remains failed; no rollback success is claimed. The run log confirms the main ref stayed at its pre-run SHA and disposable refs were cleaned.
- **Latest L4 run:** `46210108075` is still in progress at the time of this document update. No result from it is counted.
- The initial runtime matrix contains repeated lock and branch lifecycle repetitions. Repetition can be useful as a stress check, but **must not be counted as distinct acceptance cases** when only the run ID or project/lock suffix changes. Track B's 120-case target is not yet met.
- A generated, short-lived `WORKER_TEST_TOKEN` was not masked in the first provisioning run's Actions environment summary. The workflow now masks that ephemeral token before exporting it to the job environment. It was only used by the disposable test Worker, which the cleanup step removed; it was not a Cloudflare or GitHub long-lived credential. The old Actions log entry remains in that run's history.

### Not yet accepted as real coverage

The following Track A categories still need distinct real end-to-end paths, not just L1 helper tests: multi-file review through the browser to the final GitHub tree; accepted/rejected rename and delete propagation; failure cleanup after actual GitHub/Cloudflare failures; cross-project isolation with interleaved real reads/writes; real base/file conflicts and CAS retry; history metadata and rollback; branch preview failure/expiry and production URL isolation; and equality between the UI's accepted-path set and the actual commit diff.

The live rollback failure is a product-level acceptance blocker. No `worker.js` change has been made. The test must remain red until the real route works or the intended rollback contract is clarified; changing the test to accept HTTP 400 would conceal the defect.

### Counting rule reaffirmed

Only a unique scenario with a distinct input/operation/state assertion counts as a separate case. Re-running the same scenario with a different numeric suffix is a stress repetition, not a new acceptance case. A case that is mocked, skipped, blocked, or stops before its assertion is not a real integration pass. Evidence must name the exact commit and workflow run.