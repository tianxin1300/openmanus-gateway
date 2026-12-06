# OpenAI Sign in with ChatGPT — Local Runtime authentication

> Status: **Local SIWC authorization, verified token exchange, serialized refresh rotation, session revocation/sign-out, model listing and Responses SSE invocation implemented; exact-head mocked validation passed. Full Local Runtime acceptance remains OPEN.**
> Branch: `feat/provider-siwc-local-auth-20261206`, stacked on PR #953.
> This implementation runs only in a user-controlled local Node.js runtime. It does not expose a cloud OAuth callback or send credentials to the Worker.

## Official flow implemented

The implementation follows OpenAI's open-source client registration and sign-in flow:

1. The local vault creates and persists one host ID in `urn:uuid:<UUIDv4>` form; the same ID is reused for this host.
2. Start a temporary HTTP callback listener bound only to `127.0.0.1`, with path `/auth/callback` and an ephemeral port.
3. Generate fresh cryptographically random `state`, OIDC `nonce`, PKCE verifier and S256 challenge for every attempt.
4. For first registration, send `client_id=dynamic_agent_client`, the stable `agent_name_hint`, and `ext_agent_host_id`. The callback must return an issued `oaiapp_...` client ID; the placeholder is never persisted or used for token exchange.
5. For a returning account, reuse its issued client ID and send its retained ID token as `id_token_hint`; do not send `agent_name_hint` again.
6. Require the exact loopback callback URI in authorization and token exchange. Do not substitute `localhost`.
7. Validate loopback source, Host, path, one-time state and OAuth errors before accepting the authorization code. A mismatched client ID cannot replace the selected registration.
8. Exchange the code using the issued client ID, original redirect URI, PKCE verifier and `resource=https://api.openai.com/v1`. No client secret is sent.
9. Load the pinned OpenAI OIDC discovery document and JWKS, verify the ID-token signature (RS256/ES256), issuer, audience/authorized party, subject, expiry, issued-at/not-before and nonce.
10. Validate the token response and granted scopes before writing credentials to the local encrypted vault.

## Identity and Plan Usage are separate

- Identity-only authorization requests `openid profile email`.
- ChatGPT Plan Usage is a separate explicit opt-in and requests `offline_access resource.invoke chatgpt.tokens.use.direct` in addition to identity scopes.
- Plan Usage is marked enabled only when the complete grant and a refresh token are present. An ID token alone is never treated as model-call permission.
- The vault retains the issued client ID, verified subject, host ID, ID token, access/refresh tokens, granted scopes and expiry encrypted locally. The ID token is retained because OpenAI's open-source account flow uses it as an optional returning-sign-in hint.
- Refresh uses the issued client ID, rotating refresh token and resource; concurrent refreshes for one vault/account share a single exchange, and a cross-process vault write lock reloads the latest encrypted document before mutation so rotating tokens and different account updates cannot overwrite one another. AsyncLocalStorage distinguishes nested writes from concurrent tasks on the same vault object; both same-instance and independent-instance writes are serialized. New ID tokens are verified and the latest access/refresh/ID token set is committed together.
- Sign-out uses the revocation endpoint from the pinned OIDC discovery document, retries network/5xx failures with bounded backoff, then clears local tokens while retaining the account/client/host mapping. The result explicitly distinguishes confirmed remote revocation from local-only sign-out.
- Model discovery uses the account-scoped `/v1/models` endpoint and exposes only models with `visibility=list`. Responses inference uses only `/v1/responses`, enforces `store:false` and `stream:true`, rejects unsupported fields/system-role input/unsupported tool types, consumes SSE through `response.completed`, returns response ID and token-usage metadata, and cancels the upstream reader if the consumer aborts; failed or incomplete streams are never reported as success.
- The vault's public account listing omits all tokens. No OAuth token, code, PKCE verifier, callback URL or ID-token hint is logged or sent to Worker/KV/DO.

## Test coverage

`tests/provider-local-runtime-siwc.test.cjs` covers:

- SIWC-LOCAL-001: first-time dynamic client registration, stable host ID, loopback callback, PKCE and optional Plan Usage scopes.
- SIWC-LOCAL-002: callback state validation, one-time use and issued client ID requirement.
- SIWC-LOCAL-003: returning account client ID and ID-token hint reuse.
- SIWC-LOCAL-004: returned client ID cannot replace a selected account registration.
- SIWC-LOCAL-005: authorization denial is terminal.
- SIWC-LOCAL-006: code exchange binds the exact callback URI and PKCE verifier; verified credentials are stored only in the local vault.
- SIWC-LOCAL-007: invalid ID-token nonce never persists credentials.
- SIWC-LOCAL-008: Plan Usage without a refresh token is rejected before account creation.
- SIWC-LOCAL-009: discovery endpoint substitution, unsupported algorithms and signature tampering fail closed.
- PLR-VAULT-009: issued client, host and subject identity cannot be replaced during token updates.
- PLR-VAULT-010: verified reauthorization can update granted scopes without changing account identity.

All provider and identity endpoints are mocked in tests; no real user account or token is used.

## Remaining implementation and acceptance

The official SIWC local authorization and OpenAI Plan Usage transport are implemented with Mock coverage. The Local Runtime now also has an encrypted Ed25519 identity, explicit-account pairing CLI, signed task polling/acknowledgement and durable pending-ack recovery. It is still not an end-to-end accepted SIWC Model Runtime.

1. Workbench pairing UI and guided secure browser handoff are not implemented; the current `pair` command consumes a one-time code created through an authenticated Gateway API.
2. AgentOS `aiTeamRun` / Model Gateway does not yet dispatch through the Local Runtime bridge. Worker-generated task IDs are not bound to UEAP task/project/correlation/agent-run IDs.
3. The bridge's owner-authenticated `user_approved` enqueue flag and short-lived consent ID are not yet a server-authoritative `approvalRef` bound to an exact operation fingerprint and policy version.
4. Local Runtime Durable Object events are not yet integrated with the unified Audit Event Core/Evidence Ledger; approval, task, model and delivery evidence cannot yet be reconstructed from one cross-module timeline.
5. Lease heartbeat/renewal, runtime process supervision, install/update signature, unlock recovery, backup/restore and multi-process service locking remain OPEN.
6. Google user ADC discovery/refresh and Vertex AI local transport remain separate provider work; service-account/WIF is not user ADC.
7. Real Worker/DO Preview, real SIWC account login, live model invocation and real-device acceptance remain OPEN.

OpenAI documentation:
- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/siwc/token-sharing-open-source/sign-in
- https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions
- https://developers.openai.com/siwc/token-sharing-open-source/token-reference
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations

Do not interpret this implementation as approval for a paid or remotely hosted SaaS integration. The token and inference path remains user-controlled and local until applicable approval/terms are separately established.


## Inference, lifecycle and exact-head regression coverage

`tests/provider-local-runtime-siwc-inference.test.cjs` covers SIWC-INFER-001..016: verified refresh-token rotation; concurrent refresh de-duplication; invalid-grant without alternate-provider fallback; identity-only denial; account-scoped visible-model discovery; Responses request allowlist with `store:false`/`stream:true`; successful SSE completion; unsupported-field rejection before network; failed/incomplete stream handling; provider HTTP/request-ID preservation; confirmed revocation; bounded 5xx retry; local sign-out when remote revocation is unavailable; and cross-process refresh/reload of rotated tokens.

`tests/provider-local-runtime-vault.test.cjs` covers PLR-VAULT-009..016: immutable SIWC identity, verified scope reauthorization, token clearing with retained account mapping, cross-instance same-account lock, different-account no-lost-update, stale same-host lock recovery and foreign-host lock denial, same-instance async mutation serialization, and write-lock/missing-file fail-closed behavior.

### Exact-head validation — 2026-12-06

- PR #978 validated code/test tree SHA: `7220444160500fe28d5572e2eb9626f5d0ebe1af`.
- [Actions Run 47583834248](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47583834248): overall SUCCESS; L1 **49/49 PASS**, 0 failures; L2 NOT REQUIRED; L3/L4 SKIPPED by impact selection; installation-freeze SUCCESS.
- Tests use generated signing keys and mocked provider/identity endpoints. No real account, real user token, live model request, Worker/KV/DO credential persistence, or production deployment was used.
- The Local Runtime remains incomplete until CLI/process lifecycle, authenticated local control plane/pairing, outbound AgentOS task bridge, server-authoritative owner/task/project/grant binding, Vertex ADC transport, installation/supervision and real-device/real-account acceptance are implemented and verified.


## Validation record

- Exact source/test SHA `b53911d2f43328706e185fe9835b83fcf2e267a1`, Actions Run #47584334193: L1 **70/70 selected tests PASS** across six files; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED; installation freeze SUCCESS.
- L3 job `145875849981`: GitHub branch/PR lifecycle PASS (disposable PR #988 created, verified open/unmerged, closed; test branches/commit deleted); Workbench merge transaction PASS (temporary Worker merge commit `0233b584718a8c00b8263a6072a2fb1298ecb7cc`, two-parent history and merged file verified; non-fast-forward CAS rejected while preserving competing commit `82577f126a86d9e921e302dff4095b349e8254d2`). Both E2E paths confirmed `main` SHA unchanged.
- The workflow first recovered the stale disposable refs left by rate-limited run #47582633378 and #45990589494. Post-run branch inventory contains only the intentional `e2e/workbench-installation-freeze-20261204`; no temporary E2E refs remain.
- The CI planner follow-up commit `7220444160500fe28d5572e2eb9626f5d0ebe1af` passed focused Run #47583834248.
- PR #978 remains Draft and stacked on PR #953. No main merge or production deployment.


- Source/test SHA `c5094d15edb8deafdf9d3fdf7d8306dad7484bed`, Actions Run #47583747826: **L1 955/955 PASS**, 0 failures/0 skipped; L2 NOT REQUIRED; installation freeze SUCCESS.
- L3 did **not** pass. GitHub Actions installation token returned HTTP 403 (`x-ratelimit-limit: 5000`, `used: 5000`, `remaining: 0`, reset `2026-12-05T23:47:11Z`) on the initial read-only `GET refs/heads/main`, before any branch/PR E2E mutation. Workbench merge transaction was skipped; L4 SKIPPED.
- Subsequent CI planner contract commit `7220444160500fe28d5572e2eb9626f5d0ebe1af` passed its focused L1 run #47583834248; that change did not require L3 and is not an L3 substitute.
- PR #978 remains Draft and stacked on PR #953. No main merge or production deployment. Exact L3 rerun and stale disposable-ref cleanup remain pending rate-limit recovery.

- The secure local CLI is implemented at `provider-local-runtime/cli.cjs`: `init`, `accounts`, `login [--account ID] [--plan-usage]`, `models --account ID`, `responses --account ID --model SLUG` (prompt from stdin), and `logout --account ID`. It reads the vault passphrase from an interactive TTY without echo, refuses passphrases in argv/environment, prints no tokens, and requires opening the loopback authorization URL on the same machine.

- CLI validation: source/test SHA `3433460cd22e66c8163557181a9489e9327eacf7`, Run #47584690427: L1 57/57 PASS across five files; L2 NOT REQUIRED; L3 SKIPPED by impact analysis for CLI-only changes; L4 SKIPPED; installation freeze SUCCESS. Core SIWC L3 remains PASS on SHA `b53911d2f43328706e185fe9835b83fcf2e267a1` in Run #47584334193.


## Local Runtime bridge follow-on — exact-head evidence (2026-12-06)

- PR #978 HEAD `6c5ef57d967d41edebaa3ee3f214a1345865f746`, Actions Run [47588693227](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47588693227).
- L1 **254/254 PASS**; L2 **723/723 PASS**; L3 **PASS**; installation-freeze status **SUCCESS**.
- New coverage includes explicit account selection for pairing, metadata-only pairing payloads, Ed25519 signed claim/ack, idempotent acknowledgement, durable encrypted pending-ack recovery, lease/consent expiry event records and revocation cancellation events.
- L4 **ENVIRONMENT_BLOCKED** because the prepared Wrangler/Playwright cache is missing. The workflow refused to install dependencies; the independent secret-canary scan passed.
- Mocked tests do not establish real SIWC account acceptance or production/Preview deployment. PR #978 remains Draft; no main merge or production deployment.
