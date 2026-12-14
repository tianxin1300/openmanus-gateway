# P0 Cloudflare Preview Read-only Diagnostic — 2026-12-14

**Status:** Read-only investigation completed. Remediation is pending explicit authorization.

## 1. Authorization and safety boundary

The authorized scope was limited to adding and running a Cloudflare GET-only diagnostic. The diagnostic performed Cloudflare API `GET` requests only.

It did not:
- pause, delete, redeploy, or reconfigure any Worker;
- change any KV namespace binding;
- read or write KV values;
- change Cloudflare secrets, routes, DNS, or build settings;
- invoke the Workers Observability log-query API (that API requires `POST`).

Historical `POST`, `PUT`, and `PATCH` actions mentioned below are audit records of earlier deployment/configuration operations, not actions performed by this diagnostic.

## 2. Repository and exact-SHA evidence

- Repository: `tianxin1300/openmanus-gateway`
- Main baseline: `8aec5d73bd9877ed1061175d36e06d8dc2a6e87f`
- Work branch: `ops/cloudflare-preview-readonly-20261214`
- The branch is intentionally not opened as a PR yet. Cloudflare Workers Builds may run automatically for PR branches; opening a PR before the preview deployment path is safe could cause another external Preview deployment.
- No change was made to PR #1436 or its documentation work.

## 3. Live Worker state

Target: `openmanus-gateway-pr60-preview`
Documented service URL: `https://openmanus-gateway-pr60-preview.tianxinyuan881.workers.dev`

Cloudflare API returned HTTP 200 for current script settings, deployment list, and active version:

| Evidence | Observed value |
|---|---|
| Current Settings KV binding | `KV → PRODUCTION_KV` |
| Latest deployment | Present |
| Deployment created | `2026-12-14T11:25:14.740921Z` |
| Deployment source | `wrangler` |
| Active version | `135` |
| Active version created | `2026-12-14T11:25:14.408354Z` |
| Active version traffic weight | `100%` |
| Active version KV binding | `KV → PRODUCTION_KV` |

The 100% value is the traffic weight for this Worker service's active version. It is not a claim that 100% of the Gateway's overall production traffic is sent to this Worker.

Current Settings and the active version independently confirm the production KV binding. The service has an active deployment; this diagnostic did not send a runtime health request because invoking the Worker could itself execute code with access to the production KV.

## 4. Cloudflare Audit Logs v2

Search window: `2026-11-27T00:00:00Z` through `2026-12-15T00:00:00Z`.

The final target-specific query used the Preview Worker resource ID and returned:
- 1,252 matching audit records;
- 2 pages;
- no pagination truncation.

### 4.1 Production KV in uploaded Worker versions

The Worker-scoped audit records contain the production KV namespace ID in **33 successful `Upload Version` events**:

| UTC date | Successful version uploads containing production KV binding |
|---|---:|
| 2026-12-08 | 13 |
| 2026-12-09 | 12 |
| 2026-12-11 | 3 |
| 2026-12-14 | 5 |
| **Total** | **33** |

Each event is recorded as a successful Cloudflare control-plane version upload (`POST`, HTTP 200, actor context `api_token`). These events establish that uploaded Worker versions carried the production KV binding. They do **not** establish that the Worker read or wrote KV data.

### 4.2 Worker secret configuration events

The same Worker-scoped audit range contains 52 successful `Add a secret to a Worker script` events:
- 2026-11-27: 49 (46 HTTP 200, 3 HTTP 201);
- 2026-11-30: 3 (HTTP 200).

The audit summary did not emit secret names or values. These records establish secret-configuration writes, not secret disclosure or exfiltration.

### 4.3 Namespace resource-ID queries

Separate Audit Logs v2 queries using the production KV namespace ID and the isolated Preview KV namespace ID each returned zero matching resource-ID records.

This result is not proof of no KV data access. The production namespace ID appears in the Worker version-upload request payload, while Cloudflare Audit Logs are not a complete KV data-plane access ledger.

### 4.4 Request logs and Observability

The Worker script-settings response included an `observability` field, but its value was null/unconfigured. Request-log enabled/persist/sample-rate values therefore remain unknown.

The Workers Observability log-query API was not called because it requires `POST`, outside the approved GET-only scope. No request-level KV access log search was performed.

## 5. Cron Issue Agent dependency

The repository explicitly couples Cron Issue Agent to the PR #60 Preview Worker:

- `.github/workflows/cron-issue-agent.yml` reads `OPENMANUS_API_URL` and `OPENMANUS_USER_TOKEN` from GitHub Secrets.
- The workflow validates that `OPENMANUS_API_URL` uses the `openmanus-gateway-pr60-preview.*.workers.dev` host pattern.
- `.github/CRON-ISSUE-AGENT.md` documents the current endpoint as `https://openmanus-gateway-pr60-preview.tianxinyuan881.workers.dev`.

The actual GitHub Secret value cannot be read back through the repository API. The repository contract nevertheless makes the old Preview Worker a required dependency. Do not pause it until an isolated replacement has passed API/auth checks and the Cron endpoint has been migrated with explicit authorization.

## 6. Verification evidence

- Read-only diagnostic workflow: [Run 49290620725](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49290620725) — PASS.
- Exact-SHA Node test suite: [Run 49290369132](https://github.com/tianxin1300/openmanus-gateway/actions/runs/49290369132) — L1 1,098/1,098 PASS, 0 failed, 0 skipped.
- L2: NOT REQUIRED for this change.
- L3 and L4: SKIPPED. This is not L4 acceptance evidence.
- Relay dispatch was accepted through PR #77; no alternate connector or credential path was introduced.

Intermediate attempts exposed and corrected a workflow expression-escaping defect and two test assertion mismatches. The final exact-SHA test and diagnostic runs above passed. The first diagnostic attempt failed input validation before issuing an effective Cloudflare request.

## 7. Conclusion and remaining authorization gates

**Confirmed:** the Preview Worker is deployed with an active version and currently has a production KV binding in both live Settings and the active version. The Worker-scoped audit log contains 33 successful version uploads with that production binding.

**Not confirmed:** whether the Worker actually read or wrote production KV data, whether any data was exposed, or whether request-level logs contain such evidence. The available Audit Logs v2 results and null Observability configuration cannot answer those questions.

Next work, in order:
1. Prepare an isolated replacement Worker with the dedicated Preview KV namespace.
2. Validate its API/auth behavior and Cron Issue Agent compatibility.
3. With explicit authorization, migrate the GitHub `OPENMANUS_API_URL` Secret and verify Cron runs against the replacement.
4. Only after migration is proven, request authorization to pause or otherwise neutralize the old Preview Worker.
5. Add an automated deployment gate that rejects production KV bindings in Preview.
6. Run the applicable L4 isolated-preview/browser/device matrix after isolation is established.

No Cloudflare resource mutation, Worker pause, KV rebind, PR creation, or main merge was performed in this phase.
