# Workbench End‑to‑End Acceptance – Live Trial

**Task ID**: `task-ab65bf43-7aeb-401e-aab7-5423164356f5`

## 1. Acceptance Objective
Execute a **real** Workbench end‑to‑end acceptance run using the official Workbench dispatch workflow.  
All artifacts (dispatch payload, Runner logs, Diff, SHA checks, PR metadata) must reference the same `task_id` and be verifiable.

## 2. Evidence Fields

| Stage | Evidence Required | Description |
|-------|-------------------|-------------|
| **Dispatch** | `dispatch_sha` | SHA of the workflow dispatch payload submitted to the controlled Relay. |
| **Runner Execution** | `runner_log`, `execution_sha` | Full terminal log from the Runner and the SHA of the commit that the Runner executed. |
| **Diff Generation** | `diff_sha`, `diff_base_sha`, `diff_head_sha` | SHA of the generated Diff, plus base and head commit SHAs. |
| **PR Creation** | `pr_number`, `pr_head_sha` | Pull Request number created (if any) and the HEAD SHA of the PR. |
| **Approval State** | `approval_status` | Final status should be `awaiting_approval`. No auto‑merge or deployment is performed. |
| **Overall Verification** | `overall_sha_match` | Boolean indicating whether `dispatch_sha`, `execution_sha`, and `diff_head_sha` are identical. |

## 3. Acceptance Flow (High‑Level)

1. **Create Dispatch** – Trigger the official Workbench dispatch workflow with the above `task_id`. Capture `dispatch_sha`.
2. **Runner Execution** – Let the Runner process the workflow. Record the full terminal output and `execution_sha`.
3. **Generate Diff** – After Runner finishes, produce a Diff against the repository HEAD. Record `diff_sha`, `diff_base_sha`, `diff_head_sha`.
4. **Validate SHA Consistency** – Ensure `dispatch_sha`, `execution_sha`, and `diff_head_sha` are exactly the same. Set `overall_sha_match` accordingly.
5. **Create PR (if applicable)** – Open a PR for the changes, record `pr_number` and `pr_head_sha`. **Do not merge**.
6. **Set Approval State** – Move the PR to `awaiting_approval`. No further actions (merge, deploy, cleanup) are performed.

## 4. Reporting
All evidence should be stored in the task’s evidence ledger (e.g., via the existing evidence‑card APIs) using the keys listed above. The ledger entry must reference the single `task_id` without any deviation.

---  

*This document is generated automatically for the live acceptance trial and should be kept immutable after creation.* 
