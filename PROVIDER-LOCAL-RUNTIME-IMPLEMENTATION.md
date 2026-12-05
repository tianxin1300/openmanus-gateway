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

## Explicitly not implemented

This foundation is not yet an executable Provider Local Runtime. The following remain separate implementation and acceptance items:

1. SIWC OIDC discovery, PKCE, dynamic client registration, loopback callback/state/nonce validation, ID-token verification, serialized refresh rotation and revocation/sign-out are implemented separately in `PROVIDER-SIWC-LOCAL-AUTH.md`.
2. Google ADC discovery and refresh using supported Google credential flows; service-account/WIF is a separate principal and must not be silently treated as user ADC.
3. OpenAI eligible Responses API Plan Usage transport, model listing and SSE completion/error handling are implemented separately in `PROVIDER-SIWC-LOCAL-AUTH.md`; Vertex AI local transport, timeout/cancellation and usage reporting remain OPEN.
4. A loopback-only or private-network runtime control plane with authenticated pairing, origin/CSRF protection, replay-resistant request IDs and strict task/account binding.
5. The outbound user-controlled Runtime ↔ cloud AgentOS task bridge, including owner binding, consent, expiry, bounded polling, cancellation, idempotency, checkpoint/recovery and audit correlation.
6. Runtime installation/update/signature, process supervision, secure unlock UX, backup/recovery and real-device acceptance.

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

`provider-local-runtime/cli.cjs` provides a secure interactive entry point: `init`, `accounts`, `login`, `models`, `responses` and `logout`. The passphrase is read from a TTY without echo; argv/environment passphrases are rejected. The authorization URL must be opened on the same machine as the loopback callback. CLI test contract PLR-CLI-001..007 passed in Run #47584690427 (L1 57/57; L2 NOT REQUIRED; L3 not required for this local-only change).
