# Branch, PR, and Deliverable Reconciliation Policy

**Effective:** 2026-12-14  
**Authority:** The single repository-wide policy for duplicate-work prevention, branch/PR reuse, evidence reuse, and deliverable recovery. Subject documents retain their own architecture, security, acceptance, and test authority.

## 1. Required task-start reconciliation

Every engineering agent, GPT session, automation, and contributor must read this policy before investigating or changing project work. Before implementation, testing, repair, refactoring, integration, or cleanup:

1. Read the current `main` ref and full SHA from GitHub; fetch it locally before comparing code.
2. Enumerate remote branches to the last API page. Record the total, branch name, full HEAD SHA, protection state, and latest commit date/message. A partial page is not a complete scan.
3. Enumerate open and closed PRs to the last API page. Record total counts and, for relevant PRs, head/base refs and SHAs, merge SHA/status, changed files, commits, reviews, and check runs.
4. Search the existing task, acceptance, and handoff ledgers and identify every branch/PR that could own the same behavior. Match PRs by branch as well as by title or issue number.
5. For each relevant candidate, compare commit ancestry and actual file-level diffs against the refreshed `main`; inspect call paths, tests, and contracts. For an old base that diverged, compare both the PR's original base-to-head patch and the current-main tree; do not treat deletions caused by staleness as useful unique work. A branch name, PR title, matching HEAD SHA, or written gap is not evidence of code equivalence or absence.
6. Check the latest Actions run and every job for the exact candidate SHA and scope. Record PASS, FAIL, SKIPPED, CANCELLED, or ENVIRONMENT_BLOCKED separately.
7. For branch cleanup, trace creation, ownership, consumers, PR references, workflow completion, cleanup, permissions, and audit output. Read the existing cleanup workflow and its dispatch/Relay path; do not build a parallel cleaner.

Use the existing `ACCEPTANCE.md`, `PROJECT-MEMORY.md`, and `AGENT-CONTINUITY-AND-HANDOFF.md` (plus the owning workstream ledger) for records. Do not create a competing project-status document.

## 2. Evidence-based dispositions

Assign one disposition per relevant work item and record its evidence:

- `ALREADY_IN_MAIN`: current `main` contains the behavior and its owning tests; cite the paths and compare/commit evidence.
- `VERIFIED_REUSABLE`: an existing branch/PR contains the required implementation and applicable passing evidence on the same SHA, scope, and environment; continue or reuse it.
- `IMPLEMENTED_NOT_INTEGRATED`: the code exists but a named adapter, entry point, contract, or end-to-end proof is missing; preserve the implementation and make only that integration delta.
- `DUPLICATE_IMPLEMENTATION`: actual code, call paths, tests, and contracts overlap; first extract any unique value, then retain one named canonical owner.
- `UNIQUE_UNMERGED_DELIVERABLE`: a branch/PR has a specific valuable delta absent from `main`; preserve it and route it through the suitable existing integration line.
- `GAP_NOT_VERIFIED`: evidence is insufficient to say whether the behavior exists; investigate before implementing.
- `CONFIRMED_GAP`: the refreshed mainline and relevant history establish a concrete missing behavior or test; implement the narrowest fix in the suitable existing branch.
- `KEEP_ACTIVE`: work is unfinished, depended on, protected, or otherwise still valuable; do not retire it.
- `SAFE_TO_ARCHIVE_OR_DELETE`: all unique commits and evidence are recovered, no open PR or other consumer depends on it, and the repository's cleanup gates permit retirement. This classification alone is not deletion authorization.

Matching SHAs do not establish that one branch is disposable: record ancestry, patch content, PR references, and consumers. Conversely, different branch names do not establish unique work.

## 3. Branch and PR creation gate

Continue the existing suitable branch and PR whenever it can safely own the delta. Create a branch only if the reconciliation record shows that no active branch/PR can own it without mixing deliverables, violating an isolation/security boundary, or making integration unsafe. Record the reason, current main SHA, candidates compared, and intended integration destination before creating it.

Open a new PR only for a separately reviewable deliverable. Link related or superseded work, state its distinct scope, and identify any stack dependency and single integration destination. A new conversation, agent handoff, stale summary, failed attempt, or old branch is not by itself a reason to start over.

## 4. Recovering unique history

For each relevant branch/PR:

1. Identify commits not in current `main`; compare patches as well as ancestry.
2. Inspect changed paths and tests, then map unique behavior/evidence to its owning mainline file or existing PR.
3. Carry forward only absent, valuable deltas; preserve security checks and historical acceptance context.
4. Record the final owner and exact commit/PR in the existing ledger.
5. Do not close a PR, delete a branch, or discard a worktree merely because it is old, closed, unreviewed, or shares a SHA with another ref.

This policy does not authorize deleting historical, user-owned, or otherwise unverified branches. A run that created a temporary ref may delete only that exact run-owned ref as part of its declared lifecycle, after rechecking ownership, tip SHA, protection, and open-PR references, and must log the result. Historical retirement still requires a preview, complete provenance, and a separate explicit confirmation in addition to the manual workflow's exact confirmation gate.

## 5. Test ownership and evidence reuse

- Extend the existing test owner for a contract. Add a new suite only when existing tests cannot express the behavior and that reason is recorded.
- Reuse a PASS only when the full commit SHA, tested paths/scope, runner/runtime, and acceptance target are unchanged. Otherwise run the smallest affected test delta.
- A test applies only to its tested SHA and environment. A passing subset is not a passing workflow; inspect every job and its conclusion.
- `SKIPPED`, `CANCELLED`, missing logs, an in-progress run, or unavailable external setup is never PASS.
- For a failure, inspect the owning job/log, identify its root cause, fix the implementation or test harness, and rerun the same affected scope. Do not create a parallel repair branch.

## 6. Branch lifecycle and cleanup controls

Every temporary branch creator must make ownership and retirement verifiable: use a run/task-specific name, record its owner, source/base ref and SHA, creation purpose, and consumer; avoid creating a second ref on retries; and attempt cleanup on success, failure, and cancellation. When cleanup runs in a later job, persist a run-scoped manifest containing exact ref names and SHAs. An `always()`/`finally` path must re-read each ref, protect open PR head/base use and protected refs, log exact refs attempted and final state, and fail if safe cleanup cannot be verified.

The existing cleaner must:

- enumerate candidates from complete branch/PR/run data and report its counts and provenance;
- protect every ref used as either the head or base of an open PR, plus protected/default, release/hotfix, and environment branches;
- require branch-specific ownership evidence (for example the exact merged PR head SHA, or an exact test-branch name + run ID/attempt + expected test commit + owner marker + verified parent chain + completed workflow); age alone and a shared HEAD SHA are insufficient. Legacy E2E refs without the new marker/chain remain protected;
- re-read the ref, ownership proof, protection state, and open-PR references immediately before deletion, and delete only the exact ref that was previewed;
- retain a manual preview and separate explicit delete confirmation, least-privilege write permission, per-ref logs, and a final summary; never add a schedule or broaden the dispatch/Relay allowlist as a side effect.

Do not delete a branch simply because an E2E workflow completed. A branch with an open PR, a changed tip, an unexpected commit, an incomplete scan, or unverified ownership is protected from automation.

## 7. Incomplete scans and execution limits

If pagination, permissions, API availability, or repository coverage prevents a complete scan, record the exact missing pages/surfaces and counts. Do not label the scan complete, assert that a deliverable is absent, create a parallel branch/PR, or delete refs based on partial evidence. Continue only safe, non-duplicative discovery and work already owned by the correct existing branch; refresh the missing evidence before integration or cleanup.

An API error for one candidate does not invalidate independently verified findings, but that candidate remains `GAP_NOT_VERIFIED`/`KEEP_ACTIVE` until its evidence is available.

## 8. Cross-agent and cross-conversation handoff

The sender must provide the receiver with the repository, task/parent/correlation IDs when implemented (otherwise say not implemented), current main/base/head full SHAs, branch and PR, disposition and prior-work links, changed paths, tests and exact Actions run/job conclusions, unique value already recovered, remaining gaps, deletion/merge/deployment authorization boundary, and one next action. The receiver verifies these facts against current repository evidence before continuing.

Never reimplement or rerun a completed slice merely because a new conversation or agent starts. Reopen it only when the baseline materially changed, new evidence invalidates the result, an approved distinct requirement exists, or a reproducible defect is demonstrated; record that reason and the prior result.

## 9. End-of-task reconciliation

Before handing off or reporting completion, update the existing PR body and authoritative ledgers with the actual current main SHA, PR head SHA, changed-file list, recovered deliverables and final owners, exact tests and Actions run/job IDs/conclusions, skipped or blocked scopes, cleanup/branch status, remaining work, and authorization needs. Recheck the full diff for accidental duplicates and compare it with current main. State separately what is committed, verified, merged, deleted, and still pending; never describe unmerged work as part of main.

## 10. Repository entry points

- `AGENTS.md` makes this policy mandatory for every engineering agent and records the task-start and task-end gates.
- `.github/copilot-instructions.md` routes repository automation and Copilot agents through `AGENTS.md` and this policy.
- `GPT-START-HERE.md` requires GPT sessions to read this policy before the current project state, PRs, branches, and exact-SHA evidence.
- `PROJECT-MEMORY.md`, `AGENT-CONTINUITY-AND-HANDOFF.md`, and `ACCEPTANCE.md` remain the project memory, handoff, and acceptance ledgers; none is a competing governance policy.

This policy does not authorize merging `main`, production deployment, or destructive branch deletion. Each retains its separate explicit authorization and repository safety gate.
