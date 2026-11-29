# Workbench behavior test coverage — Phase 2

- Scope: second-phase development workbench only.
- Test branch: `code/workbench-behavior-tests-20261129`.
- Base: PR #102 head `f87d36ee0f145c23b32f8015d61023a44091af0c` (itself stacked on the existing Phase 2 project-registry branch).
- Status: added tests are pending GitHub Actions execution; this file is a coverage map, not a pass declaration.

## Why a separate suite

The previous workbench behavior checks were concentrated in `tests/code-mode-providers.test.cjs`. This addition creates `tests/workbench-behavior.test.cjs`, which isolates workbench authorization, project scoping, file review, merge/cleanup, rollback, lock and preview behavior. The package script on the base branch runs `node --test tests/*.test.cjs`, so the new suite is included automatically.

## New executable cases

| Area | IDs | Cases | What is exercised |
|---|---|---:|---|
| Permission boundary | WB-PERM-01–06 | 6 | Missing token/owner, non-owner and automation identity, repo allowlist, path traversal, protected files, authorized owner path |
| Project isolation | WB-ISO-01–04 | 4 | CODE_REPOS deduplication and registry source, pending repo mismatch, missing Durable Object fail-closed behavior, cross-repo discard rejection |
| File review and save | WB-REVIEW-01–07 | 7 | Stale SHA, changed branch, actor/SHA audit, rename rejection, added-file rejection, unsafe path, GitHub deletion failure |
| Merge and conflict | WB-MERGE-01–08 | 8 | Base advancement, mixed accept/reject, reject failure, protected paths, GitHub CAS conflict, post-merge cleanup failure, idempotent cleanup retry, empty branch cleanup |
| Discard and recovery | WB-DISCARD-01–04 | 4 | Wrong branch, deletion failure retention, already-absent idempotency, audit failure recovery record |
| History and rollback | WB-ROLLBACK-01–03 | 3 | Missing changed-file manifest, path-limited rollback/new commit, concurrent ref update failure |
| Durable Object lock | WB-LOCK-01–03 | 3 | Duplicate project lock, stale/foreign token release, expired lock reacquisition |
| Preview | WB-PREVIEW-01–04 | 4 | Unsupported repo no fabricated URL, failed preview clears stale URL, valid generated host, malformed host rejected |
| **Total** | | **39** | |

## Evidence levels

- **L1 — source-level unit tests with mocked dependencies:** all new cases in this file. They execute extracted production Worker functions or the actual Durable Object class in an isolated VM, with GitHub/KV/DO storage dependencies stubbed.
- **L2 — browser E2E:** existing Playwright checks in the base branch; the new file does not claim additional browser coverage.
- **L3 — real GitHub API E2E:** existing disposable-ref/PR lifecycle checks in the base branch; the new tests do not call live GitHub APIs.
- **L5 — deployed Worker Preview / real Durable Object:** not established by this test file. The lock tests exercise DO code against a deterministic in-memory storage adapter, not Cloudflare's deployed Durable Object runtime.
- **L6 — production:** not performed or authorized.

## Nine required standards and remaining live checks

1. **Permission boundary:** L1 tests cover owner, token, repository and path gates. Still needs an isolated real-account permission test, including the automation identity.
2. **Idempotency:** L1 tests cover duplicate lock, repeated discard and post-merge cleanup retry. True concurrent requests must be tested against a deployed DO instance.
3. **Multi-file review:** L1 tests cover rename rejection, new-file deletion, mixed accept/reject and failure-stop behavior. Still needs a browser + Preview run to compare UI decisions with actual GitHub commit contents.
4. **Failure cleanup:** L1 tests cover deletion, audit and post-merge cleanup failures. Real GitHub transient failures and recovery must be exercised in Preview.
5. **Branch isolation:** L1 tests cover allowlist and repository-scoped pending state. Multi-project DO namespace isolation still needs deployed validation.
6. **Conflict protection:** L1 tests cover stale file SHA, branch mismatch, advanced base and merge/ref CAS failure. Real concurrent GitHub updates need a disposable repository/ref test.
7. **History and rollback:** L1 tests cover partial path restoration and non-force ref updates. Real rollback must be tested against a disposable repository before claiming L3.
8. **Preview:** L1 tests cover supported/unsupported repository routing and stale/malformed URLs. The branch preview workflow and Worker Preview must be checked against the exact same commit SHA.
9. **Review and push consistency:** L1 tests assert that only accepted paths enter merge history and that save/review audit records contain actor/path/SHA. Still needs a live GitHub diff-to-commit comparison.

## Counting rule

Do not inflate totals with repeated assertions or parameter variants that do not represent distinct behavior. Report the repository's complete TAP count from the Actions log, not the number of top-level `test()` declarations. Keep simulated L1 results separate from browser, live GitHub API and deployed DO evidence.

## Verified run on this branch

Run: [test-project #46204908871](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46204908871), commit `7946a02080fc9589bc626d5751fbbb88e544e9a4`.

- Node TAP: **308 passed, 0 failed, 0 skipped** (the prior 269-test stack plus 39 new workbench behavior tests).
- Worker/frontend build checks: passed.
- Pages Preview: [`code/workbench-behavior-tests-20261129`](https://code-workbench-behavior-test.zhineng-et5.pages.dev/) deployed; curl returned HTTP 200 and Playwright opened it with HTTP 200. Separate deployment run: [#46204941800](https://github.com/tianxin1300/openmanus-gateway/actions/runs/46204941800).
- Browser E2E: Chromium iPhone 14, WebKit iPhone 14, WebKit iPhone 13 Pro, and WebKit iPad 9 each passed (10/10 assertions per project).
- Real GitHub branch/PR lifecycle E2E: passed. It created disposable branches and PR #134, verified it open/unmerged, closed it, deleted disposable refs, and confirmed the `main` SHA was unchanged.
- Real Worker merge/CAS GitHub API E2E: passed against disposable refs. It verified a merge commit and history record, branch cleanup, rejection of a competing non-fast-forward update, and unchanged `main` SHA.
- These L2/L3 checks are tied to the exact commit above. They do not prove deployed Worker Preview or real Cloudflare Durable Object concurrency. The added WB-LOCK cases remain L1 tests against an in-memory storage adapter.

