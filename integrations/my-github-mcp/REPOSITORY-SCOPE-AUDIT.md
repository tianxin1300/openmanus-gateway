# my-github-mcp Repository Scope Audit

Date: 2026-12-23
Baseline source audited: `integrations/my-github-mcp/worker.js` on `main` at commit `710b3bb5d224e2304dc4daed44261ddb58420664`; Worker blob `487de706318fdd2e953fcd15215cc2ac1fda12f9`.

## Connector inventories

### ChatGPT GitHub Connector (`mcp__GitHub__`)

- 89 exposed tools were inspected by name and argument signature.
- No tool schema contained the literal repository `tianxin1300/openmanus-gateway`.
- Repository-scoped operations accept an explicit repository parameter; account-level and search operations do not require a target repository.
- This connector is not the source of the fixed `delete_branch` behavior.

### Custom Worker Connector (`mcp__my_github_mcp__`)

- 54 exposed tools were inspected.
- 5 tool schemas constrained the `repo` field to `tianxin1300/openmanus-gateway`:
  1. `get_file`
  2. `update_file`
  3. `get_branch_protection`
  4. `search_code`
  5. `delete_branch`
- A sixth repository-specific behavior existed in `get_token_permissions`: its schema had no `repo` argument, while its implementation probed `/repos/` + `REPO`.
- The remaining generic repository tools accepted `repo`, but runtime validation used an owner-wide regex (`^tianxin1300/...`) rather than an explicit repository allowlist.
- Three account/service tools intentionally do not require a repository: `list_repos`, `search_repos`, and `get_rate_limit`. `get_token_permissions` now accepts an explicit optional `repo`.

## Complete 54-tool inventory (baseline on main)

The custom Worker exposes 54 tools. The classification below is based on the Worker tool registry and the Code Mode connector signatures, before this PR's schema/runtime changes.

### Repository-scoped tools that already accepted a generic `repo` argument (43)

- **Repository / branch / Git (17):** `get_repo`, `list_branches`, `get_branch`, `create_branch`, `list_commits`, `get_commit`, `get_ref`, `get_tree`, `create_blob`, `create_tree`, `create_commit`, `update_ref`, `patch_file`, `compare_commits`, `create_file`, `delete_file`, `list_directory`.
- **Pull requests (10):** `list_prs`, `get_pr`, `create_pr`, `update_pr`, `close_pr`, `merge_pr`, `list_pr_files`, `list_pr_reviews`, `create_pr_review`, `add_pr_comment`.
- **Issues (6):** `list_issues`, `get_issue`, `create_issue`, `update_issue`, `close_issue`, `add_issue_comment`.
- **Actions (7):** `list_workflows`, `list_runs`, `get_run`, `list_run_jobs`, `get_job_logs`, `cancel_run`, `rerun_run`.
- **Releases / tags (3):** `list_releases`, `get_release`, `list_tags`.

These 43 tools already accepted `repo`, but baseline runtime validation only checked the `tianxin1300` owner prefix. This PR replaces that owner-wide check with membership in `MCP_ALLOWED_REPOSITORIES`.

### Repository-scoped tools fixed to Gateway before this PR (5)

- `get_file` — `repo` schema enum fixed to Gateway; file API path used `REPO`.
- `update_file` — `repo` schema enum fixed to Gateway; write path and Relay preparation used `REPO`.
- `get_branch_protection` — `repo` schema enum fixed to Gateway; branch-protection helper used `REPO`.
- `search_code` — optional `repo` enum fixed to Gateway.
- `delete_branch` — `repo` enum fixed to Gateway and an explicit runtime rejection prevented all other repositories.

### Repository/account/service tools without a generic repo argument before this PR (6)

- `get_token_permissions` — no `repo` parameter; implementation always probed Gateway. It now accepts an optional allowlisted `repo`.
- **Account-level (3):** `list_repos`, `search_repos`, `get_rate_limit`; these intentionally remain account-scoped.
- **Gateway service-level (2):** `dispatch_workflow`, `get_task_status`; these intentionally remain bound to Gateway's Relay/task service.

### Resulting classification after this PR

- 49 repository-scoped tools accept a `repo` parameter and are checked against the configured allowlist before GitHub API side effects.
- 3 account-level tools remain account-scoped without a repository argument.
- 2 Gateway service-level tools remain Gateway-bound without a repository argument.
- The allowlist in the dedicated MCP Worker's Wrangler config contains `tianxin1300/openmanus-gateway` and `tianxin1300/openmanus-v2`.
- The separate ChatGPT GitHub Connector has 89 tools; its schemas contain no literal Gateway/V2 repository binding and it is not the source of the fixed custom `delete_branch` tool.

## Source-level fixed repository references

| Baseline source location | Existing behavior | Required treatment |
| --- | --- | --- |
| `worker.js:1` | `REPO` defaults to Gateway | Retain only as the Gateway-specific internal workflow default; do not use it as the global repository authorization rule. |
| `worker.js:165-211` | Direct Bearer context and tool preparation default/force Gateway for fixed tools; `delete_branch` explicitly rejects any other repo | Use the configured allowlist for public repository tools; keep Gateway-only workflow adapters separately scoped. |
| `worker.js:229,237,240` | Signed context pins file operations, internal Workbench and L4 dispatch to Gateway | Preserve Gateway-only constraints for the internal Workbench write Relay and L4 dispatch; public generic repository operations must not inherit those constraints. |
| `worker.js:346-367` | Workbench Relay workflow and inputs are fixed to Gateway | Keep fixed: these workflows, Service Bindings, task store and L4 adapter belong to Gateway, not arbitrary repositories. |
| `worker.js:624-645` | Branch-protection helper reads and reports Gateway only | Parameterize repository for the exposed `get_branch_protection` tool. |
| `worker.js:682-684` | Generic operations accept any owner-matching repo, but `delete_branch` is Gateway-only | Replace owner-wide regex with allowlist membership; remove the delete-only Gateway restriction. |
| `worker.js:755` | `get_token_permissions` always probes Gateway | Add an explicit repository argument and probe the selected allowlisted repository. |
| `worker.js:759` | `search_code` defaults to Gateway and has a Gateway-only schema enum | Make `repo` an allowlisted parameter. |
| `worker.js:764` | `delete_branch` has safe pre-delete SHA, protected/default-branch checks and post-delete 404 verification, but a fixed repository restriction | Preserve all safety checks and verification; permit only allowlisted repositories. |
| `worker.js:800-888` | Branch-protection, file-read and file-write paths use fixed `REPO` | Parameterize public tool paths; preserve Gateway Relay constraints for Gateway Workbench writes and use guarded Git Data writes for other allowlisted repositories. |
| `worker.js:917-927` | Five exposed schemas publish Gateway-only enum values | Replace fixed enums with repository string validation backed by the allowlist. |

## Tool classes that remain Gateway-bound

- `dispatch_workflow` and `get_task_status` are not general GitHub repository CRUD operations. They call Gateway-specific Relay, task-status and Service Binding paths and remain bound to Gateway's execution service.
- The internal signed Workbench write workflow and fixed main L4 validation adapter remain Gateway-only. Generalizing these internal service contracts to V2 would be an unsafe scope expansion.
- This exception does not apply to public GitHub repository tools, including `delete_branch`.

## Implementation status — PR #2470

The above public-tool repository binding defects are addressed in [PR #2470](https://github.com/tianxin1300/openmanus-gateway/pull/2470):

1. One configurable `MCP_ALLOWED_REPOSITORIES` allowlist is enforced before GitHub API side effects and includes `tianxin1300/openmanus-gateway` and `tianxin1300/openmanus-v2`.
2. `get_file`, `update_file`, `get_branch_protection`, `search_code`, `delete_branch`, and `get_token_permissions` accept repository selection through the shared tool implementation.
3. V2 file updates use guarded Git Blob/Tree/Commit operations, reject default/protected branches, compare expected branch/blob SHAs, re-read the branch before ref update, and use a non-force ref update.
4. Gateway-only Relay, task-status, Workbench and L4 service paths remain Gateway-bound.
5. Regression tests cover schema, allowlisted V2 routing, V2 branch deletion, guarded V2 file updates, and deny-before-network for repositories outside the allowlist.

Validation at PR #2470 Head `08f9354b38575d255a5e1beca572336e6c551296`:
- [Actions Run #51275857002](https://github.com/tianxin1300/openmanus-gateway/actions/runs/51275857002): overall success.
- L1: 75 passed / 0 failed across the four selected files.
- L3 GitHub PR lifecycle and approval-authorization E2E: success.
- L2 module integration: NOT_REQUIRED for the changed scope.
- L4 browser/device matrix and task-bound Runner log stream/delivery: SKIPPED, not PASS.

The PR remains OPEN pending user approval. No merge, production deployment, Secret change, or probe-branch deletion has occurred.
