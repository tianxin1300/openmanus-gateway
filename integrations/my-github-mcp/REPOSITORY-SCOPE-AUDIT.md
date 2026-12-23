# my-github-mcp Repository Scope Audit

Date: 2026-12-23
Audited source: `integrations/my-github-mcp/worker.js` on `main` at commit `710b3bb5d224e2304dc4daed44261ddb58420664`; Worker blob `487de706318fdd2e953fcd15215cc2ac1fda12f9`.

## Connector inventories

### ChatGPT GitHub Connector (`mcp__GitHub__`)

- 89 exposed tools were inspected by name and argument signature.
- No tool schema contained the literal repository `tianxin1300/openmanus-gateway`.
- Repository-scoped operations accept an explicit repository parameter; account-level and search operations do not require a target repository.
- This connector is not the source of the fixed `delete_branch` behavior reported here.

### Custom Worker Connector (`mcp__my_github_mcp__`)

- 54 exposed tools were inspected.
- 5 tool schemas constrain the `repo` field to `tianxin1300/openmanus-gateway`:
  1. `get_file`
  2. `update_file`
  3. `get_branch_protection`
  4. `search_code`
  5. `delete_branch`
- A sixth repository-specific behavior exists in `get_token_permissions`: its schema has no `repo` argument, while its implementation probes `/repos/` + `REPO`.
- The other generic repository tools accept `repo`, but current runtime validation uses an owner-wide regex (`^tianxin1300/...`) rather than an explicit repository allowlist. The requested fix must narrow this to a configurable allowlist that includes at least:
  - `tianxin1300/openmanus-gateway`
  - `tianxin1300/openmanus-v2`

## Source-level fixed repository references

| Source location | Existing behavior | Required treatment |
| --- | --- | --- |
| `worker.js:1` | `REPO` defaults to Gateway | Retain only as the Gateway-specific internal workflow default; do not use it as the global repository authorization rule. |
| `worker.js:165-211` | Direct Bearer context and tool preparation default/force Gateway for fixed tools; `delete_branch` explicitly rejects any other repo | Use the configured allowlist for public repository tools; keep Gateway-only workflow adapters separately scoped. |
| `worker.js:229,237,240` | Signed context pins `get_file`, `update_file`, internal Workbench and L4 dispatch to Gateway | Preserve the Gateway-only constraints for the internal Workbench write Relay and L4 dispatch; public generic file reads and generic operations must not inherit those constraints. |
| `worker.js:346-367` | Workbench Relay workflow and inputs are fixed to Gateway | Keep fixed: these workflows, Service Bindings, task store and L4 adapter belong to Gateway, not arbitrary repositories. |
| `worker.js:624-645` | Branch-protection helper reads and reports Gateway only | Parameterize repository for the exposed `get_branch_protection` tool. |
| `worker.js:682-684` | Generic operations accept any owner-matching repo, but `delete_branch` is Gateway-only | Replace owner-wide regex with allowlist membership; remove the delete-only Gateway restriction. |
| `worker.js:755` | `get_token_permissions` always probes Gateway | Add an explicit repository argument and probe the selected allowlisted repository. |
| `worker.js:759` | `search_code` defaults to Gateway and has a Gateway-only schema enum | Make `repo` an allowlisted parameter. |
| `worker.js:764` | `delete_branch` has the safe pre-delete SHA, protected/default-branch checks and post-delete 404 verification, but repository restriction is fixed | Preserve all safety checks and verification; permit only allowlisted repositories. |
| `worker.js:800-888` | Branch-protection, file-read and file-write paths use fixed `REPO` | Parameterize public tool paths; preserve Gateway Relay constraints for Gateway Workbench writes and provide a separately guarded generic repository write path where needed. |
| `worker.js:917-927` | Five exposed schemas publish Gateway-only enum values | Replace fixed enums with repository string validation backed by the allowlist. |

## Tool classes that remain Gateway-bound

- `dispatch_workflow` and `get_task_status` are not general GitHub repository CRUD operations. They call Gateway-specific Relay, task-status and Service Binding paths and must remain bound to Gateway's execution service.
- The internal signed Workbench write workflow and the fixed main L4 validation adapter remain Gateway-only. Generalizing these internal service contracts to V2 would be an unsafe scope expansion.
- This exception does not apply to the public GitHub repository tools listed above, including `delete_branch`.

## Required implementation and regression coverage

1. Introduce one explicit, configurable repository allowlist; seed it with Gateway and V2. Reject all non-allowlisted repositories before any GitHub API side effect.
2. Generalize all six fixed repository-specific public tool behaviors: `get_file`, `update_file`, `get_branch_protection`, `search_code`, `delete_branch`, and `get_token_permissions`.
3. Remove the special Gateway-only check from both direct-context preparation and generic tool execution for `delete_branch`.
4. Keep branch deletion's pre-delete Head SHA, protected/default-branch checks, fail-closed protection lookup and post-delete 404 verification unchanged.
5. Add contract tests for both allowlisted repositories across all affected tools, and negative tests proving a same-owner repository outside the allowlist is rejected before API calls.
6. Run the full repository test/CI suite on the PR Head. Do not merge or deploy; stop with the PR awaiting approval.
