# Provider Local Runtime — implementation record

> Status: **foundation implemented; Local Runtime is not yet an end-to-end usable runtime.**
> Branch: `feat/provider-local-runtime-vault-20261206`, stacked on PR #721 branch `feat/provider-g0-gateway-guard-20261206`.
> This document records only code that exists in this branch. It does not claim SIWC login, Vertex ADC login, provider invocation, cloud task bridging, or production readiness.

## Trust boundary

The Cloudflare Worker remains the shared AgentOS / API-Key Model Gateway. This module is a separate user-controlled Node.js local-runtime foundation. SIWC and user ADC credentials must not be sent to the Worker, Worker KV/DO, shared cloud logs, or another user's runtime.

The first slice deliberately implements only a local encrypted credential vault:

- Node.js built-ins only; no new package or lockfile dependency.
- The vault is stored under a caller-selected local directory. The directory is created/restricted to mode `0700`; the vault file and atomic temporary file use `0600` on POSIX.
- A user-supplied passphrase (minimum 12 characters) derives a 256-bit key using scrypt. The key is held in process memory only; it is not written beside the vault.
- Credential records are encrypted as one AES-256-GCM authenticated document with a random salt and nonce. AAD binds the ciphertext to this vault format.
- Writes use a same-directory temporary file, fsync, atomic rename, and directory fsync. Symlinked vault path components/directories/files, unexpected file types, overly broad file permissions, oversized files, malformed envelopes, wrong passphrases and authentication-tag failures are rejected.
- The supported record types are deliberately allowlisted: OpenAI `openai_chatgpt_siwc` and Google `google_vertex_ai_adc`. API keys, browser cookies, CLI session exports and arbitrary credential fields are rejected.
- SIWC identity scopes are distinct from the complete Plan Usage scope set. Plan Usage requires `offline_access` and a refresh token. Vertex ADC records require the Google Cloud `cloud-platform` scope.
- `list()` returns metadata only. Secret-bearing values are returned only by the explicit local `get(id)` method after vault unlock. Expired records fail closed. Deletion persists before returning success.

## Test coverage

`tests/provider-local-runtime-vault.test.cjs` adds:

- PLR-VAULT-001: encrypted-at-rest check and POSIX directory/file permissions.
- PLR-VAULT-002: correct-passphrase reopen and wrong-passphrase denial.
- PLR-VAULT-003: metadata-only listing and account-ID isolation.
- PLR-VAULT-004: unsupported auth modes, API-key substitution, unknown/incomplete SIWC scopes and missing refresh token.
- PLR-VAULT-005: authenticated-encryption tamper detection.
- PLR-VAULT-006: symlink file/directory denial.
- PLR-VAULT-007: expiry, delete and locked-state behavior.
- PLR-VAULT-008: injected atomic-rename failures roll back in-memory create/delete changes.

## Implemented foundation and remaining integration

This branch now contains more than a vault primitive, but it is still **not an end-to-end accepted Local Runtime**.

Implemented code:
1. SIWC OIDC discovery, PKCE, dynamic client registration, loopback callback/state/nonce validation, ID-token verification, serialized refresh rotation, revocation/sign-out, account-scoped model listing and Responses SSE transport are recorded in `PROVIDER-SIWC-LOCAL-AUTH.md`.
2. The Worker exposes owner-authenticated pairing start/cancel/status/revoke routes and a one-time pairing-code completion route. The local CLI persists an Ed25519 signing identity inside the encrypted vault and `pair` submits only its public key plus explicitly selected Plan Usage account metadata; provider tokens remain local.
3. The Worker Durable Object provides an owner/runtime/account/model-bound task queue, short-lived consent and task expiry, signed Ed25519 runtime claim/ack requests, timestamp/nonce replay protection, cancellation, lease expiry, per-task cancellation/expiry events and idempotent acknowledgements.
4. The local CLI `serve` command polls and signs requests, invokes the selected local SIWC account, and acknowledges results. Before sending an acknowledgement it persists an encrypted local pending receipt; a lost acknowledgement response is replayed without invoking the model twice.
5. CI impact mapping now selects the CLI, vault, SIWC, inference and signed task-bridge suites for Local Runtime changes.

Still OPEN and not implied by those implementations:
1. No Workbench UI yet starts pairing or guides the user through copying the one-time pairing code; pairing-code creation is currently an authenticated Gateway API operation.
2. The bridge is not yet integrated with AgentOS `aiTeamRun` / Model Gateway. Worker-generated local task IDs are not bound to the upstream UEAP `task_id`, `project_id`, `correlation_id` or `agent_run_id`.
3. The enqueue route currently relies on an owner-authenticated explicit `user_approved` request and a short-lived consent ID. It does not yet consume a server-authoritative `approvalRef` bound to an operation fingerprint, exact account/model/request and policy version.
4. Local Durable Object events are not yet written to the unified Audit Event Core/Evidence Ledger; cross-module audit queries, approval linkage and task/result correlation remain OPEN.
5. There is no lease heartbeat/renewal, process supervision, install/update signature, secure unlock recovery, backup/restore UX or multi-process runtime service lock.
6. Google user ADC discovery/refresh and Vertex AI local transport remain separate work; service-account/WIF is a different principal and must not be silently treated as user ADC.
7. No real Worker/DO Preview, real provider account, real model invocation or iPad/iPhone device acceptance has been completed.

All encrypted vault mutations now run under one cross-process vault write lock. The lock reloads the latest encrypted document before mutation, serializes writes across different account IDs, recovers only demonstrably dead same-host owners, and fails closed on unknown/foreign owners. Tests cover cross-instance refresh rotation, same-instance concurrent tasks, concurrent different-account writes, stale same-host lock recovery and foreign-host lock denial.

The vault slice itself performs no provider network request. The stacked SIWC slice adds official OAuth authorization/token exchange, JWKS verification, serialized token refresh, revocation, model listing and Responses SSE transport; it still does not add browser session import, cloud persistence, Worker routes, UI login buttons or production configuration. No real provider credential is used by tests. The vault is a storage primitive only; the next code slice must build a runtime execution boundary on top of it rather than exposing `get()` over an unauthenticated HTTP endpoint.


## Exact-head validation — 2026-12-06

- Validated PR head SHA: `9c089b1fa6939b43254ea562b00a77001c757925`.
- `test-project` Run [47581851433](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47581851433): L1 **923/923 PASS**, 0 failures, 0 skipped; PLR-VAULT-001..015 all passed. L2 **NOT REQUIRED**. Installation-freeze status job SUCCESS.
- L3 **PASS**: GitHub branch/PR lifecycle E2E and Workbench merge transaction E2E passed. Logs confirmed disposable branches and PR #967 were closed/cleaned, merge transaction history and two-parent commit were correct, non-fast-forward CAS conflict preserved the competing commit, and `main` SHA remained unchanged.
- L4 **SKIPPED**: no browser/device matrix or isolated Preview was selected for this module-only change.
- This is vault unit/contract and repository GitHub lifecycle evidence. It does not prove a running Local Runtime, real SIWC/Vertex authentication, real provider requests, Cloudflare Runtime, or device acceptance. PR #953 remains Draft; no main merge or production deployment.


## SIWC follow-on exact-head validation — 2026-12-06

- Follow-on PR #978 validated code/test tree SHA: `7220444160500fe28d5572e2eb9626f5d0ebe1af`.
- Actions Run [47583834248](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47583834248): overall SUCCESS; focused L1 **49/49 PASS**, 0 failures; L2 NOT REQUIRED; L3/L4 SKIPPED by impact selection; installation freeze SUCCESS.
- The follow-on adds SIWC authorization/PKCE, OIDC/JWKS verification, serialized refresh, revocation/sign-out, account-scoped model listing and Responses SSE transport on top of this encrypted vault. Coverage includes SIWC-LOCAL-001..009, SIWC-INFER-001..015 and PLR-VAULT-009..016. All provider endpoints are mocked; no real user credential is used.
- The vault write path now uses a process-wide lock file plus async-context-aware nested locking, reloads the encrypted document under lock, rejects writes outside the lock, fails closed if an initialized vault file disappears, serializes same-instance and cross-instance writes, and recovers only demonstrably dead same-host lock owners.
- This is not acceptance of an executable Local Runtime. CLI/process lifecycle, authenticated pairing/control plane, outbound AgentOS task bridge, server-authoritative task/account/project/grant binding, Google ADC/Vertex transport, installation/supervision and real-device/real-account acceptance remain OPEN.


## SIWC acceptance status

SIWC authorization, refresh/revocation, model listing and Responses SSE transport are implemented in `PROVIDER-SIWC-LOCAL-AUTH.md`. Source/test SHA `c5094d15edb8deafdf9d3fdf7d8306dad7484bed` passed L1 955/955 in Run #47583747826. L3 failed before any E2E mutation because the GitHub Actions installation token was exhausted (HTTP 403, remaining 0); this is an external verification block, not L3 PASS. Local Runtime remains not end-to-end usable until L3 is rerun and CLI/lifecycle, AgentOS task bridge, Vertex ADC, installation and device/real-account acceptance close.


## Exact SIWC validation

Source/test SHA `b53911d2f43328706e185fe9835b83fcf2e267a1`, Run #47584334193: L1 70/70 selected tests PASS across six files; L2 NOT REQUIRED; L3 PASS for GitHub lifecycle and Workbench merge transaction; L4 SKIPPED; installation freeze SUCCESS. L3 confirmed main unchanged and cleaned all disposable E2E refs. Local Runtime remains not end-to-end usable until CLI/process lifecycle, AgentOS task bridge, Vertex ADC, installation and device/real-account acceptance close.


## Local CLI

`provider-local-runtime/cli.cjs` provides `init`, `accounts`, `login`, `models`, `responses`, `logout`, `pair` and `serve`.

- The vault passphrase is read from a TTY without echo; argv/environment passphrases are rejected.
- `login` opens the official authorization URL and receives the callback on the same machine.
- `pair --gateway HTTPS_ORIGIN --account ID [--account ID...]` requires explicit account selection and a one-time pairing code. It sends public-key/account metadata only; no token or credential value is uploaded.
- `serve` loads the encrypted Ed25519 runtime identity, polls signed task claims, invokes the selected local SIWC account, and posts signed acknowledgements. A pending result is persisted encrypted before acknowledgement so a lost response does not trigger a second model invocation.
- PLR-CLI-001..009 and the task bridge/vault suites are included in the Local Runtime impact test plan.


## Latest exact-head validation — 2026-12-06

- PR #978 HEAD: `6c5ef57d967d41edebaa3ee3f214a1345865f746`.
- Actions Run [47588693227](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47588693227): L1 **254/254 PASS**, L2 **723/723 PASS**, L3 **PASS**, installation-freeze status **SUCCESS**.
- L3 logs confirm disposable branches/PR were cleaned, the Workbench merge transaction and non-fast-forward CAS checks passed, and `main` SHA remained unchanged.
- L4 **FAIL / ENVIRONMENT_BLOCKED**: the prepared Wrangler/Playwright `node_modules` cache is unavailable. The job deliberately refused installation (exit 78); the secret canary scan itself passed and found no canary in 8 inspected output files. No package/browser install was attempted.
- L1 includes PLR-VAULT-017..018, PLR-CLI-008..009, LRTB-004 and LRTB-008; the test planner also selects CLI and bridge suites explicitly.
- This proves mocked local pairing/task execution contracts and repository GitHub lifecycle, not real Cloudflare Worker/DO preview, real account login, real provider calls, AgentOS UEAP integration or device acceptance. PR #978 remains Draft/open; no main merge or production deployment.
