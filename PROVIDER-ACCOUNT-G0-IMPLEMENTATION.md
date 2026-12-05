# ProviderAccount / Model Gateway / AI Team implementation record

**Status: first integrated code slice; overall G0/G1 acceptance remains OPEN.**  
**Implementation branch:** `feat/provider-account-g0-20261206`  
**Base:** `3cd5adc96314b7090d05c47539213338ee278361`

## Implemented code in this branch

### G0 — ProviderAccount identity and grant lifecycle

- Authenticated `GET/POST /api/provider-accounts`, `DELETE /api/provider-accounts/:id`, `POST /api/provider-accounts/:id/verify`, and `POST /api/provider-accounts/:id/rotate`.
- Account owner comes only from the authenticated Worker Bearer identity. User/owner/tenant/account/credential references supplied in the create body are rejected.
- Initial auth mode is user-supplied API Key for the explicit provider allowlist: OpenAI, Anthropic, Google, OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, and xAI.
- Optional user-declared local `expires_at` is validated and enforced at credential load. It is not provider-side expiry introspection.
- Verification performs a real provider models-list HTTP probe (mocked in automated tests). Only a successful probe can activate the local grant. Provider key scopes are not introspectable here and are explicitly marked `provider_key_scope_not_introspectable`; verified capabilities are limited to models list and chat completions.
- Credential rotation replaces the encrypted key and resets the account to `unverified/registered`; re-verification is required.
- Revocation persists local revoked state before ciphertext deletion. This does not revoke the API key at the provider; users must revoke the key with the provider separately.
- Cross-user list, load, delete, rotate and model-call access are scoped to the authenticated user.

### G0 — Credential Store

- AES-GCM encryption with mandatory versioned keyring and AAD binding user + account + provider + key version.
- Separate account metadata and encrypted credential keys.
- Missing/malformed/weak keyring, unknown key version, decryption failure and KV errors fail closed. No plaintext fallback.
- Key rotation supports adding a new active version while retaining old versions for decrypt. Automated bulk re-encryption and key retirement are not implemented.
- Rotation attempts rollback to the old ciphertext if metadata persistence fails. A failed rollback is surfaced explicitly.

Required Worker configuration (not applied to production by this branch):

- `PROVIDER_CREDENTIAL_KEYRING`: JSON map of version to high-entropy key material, e.g. `{"k1":"<base64-encoded-32-random-bytes>"}`; each value must be at least 43 characters.
- `PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION`: active version, e.g. `k1`.
- Keep old versions available until all ciphertext using them has been re-encrypted.


## G0 second batch — official Provider auth adapters and Model Gateway route enforcement

**Implementation PR:** #721 (Draft, stacked on #679)  
**Code branch:** feat/provider-g0-gateway-guard-20261206  
**Latest implementation commit before documentation update:** 52d9a782c7cb817a4a2cc59a500b49e0624a2b2d  
**Acceptance:** OPEN; do not merge to main or deploy.

- Added explicit provider auth adapter metadata for the nine currently supported providers. This batch enables only official API-key authentication: OpenAI/OpenRouter/Groq/NVIDIA/DeepSeek/Mistral/xAI use Bearer auth; Anthropic uses x-api-key plus anthropic-version; Google uses x-goog-api-key. Each adapter declares its provider model-list verification path and protocol family.
- OAuth, consumer subscription login, browser cookies, and CLI session token reuse are deliberately unsupported; no provider may be marked connected by guessing or accepting an undocumented credential form.
- Added a shared server-side route context resolver. It derives the user only from the authenticated Bearer token, requires an explicit provider_account_id, loads the account under that user namespace, and requires verified/active/unexpired authorization before model dispatch.
- /api/chat now requires that route context and sends Agent model decisions through Model Gateway. /v1/chat/completions routes standard completions through Model Gateway; tool/Dify/code-mode payloads not yet migrated are rejected rather than sent to shared environment keys.
- /api/code, /api/code/complete, /api/file/ai, /api/translate, and scheduled-task creation/update require the same verified account context. codeLLM() no longer reads OpenRouter/Groq/NVIDIA environment key pools: it requires explicit user/account/model context and delegates to Model Gateway. Aggregate/Riva translation model fallbacks also delegate to Model Gateway; they no longer use shared OpenRouter/Groq/NVIDIA environment keys. Scheduled tasks persist only the account ID/model/fallback IDs and execute under the task owner identity; legacy tasks without a valid binding fail closed. The Workbench code-generation, completion, and auto-repair calls now carry the selected account/model; pending repair state persists only the non-secret account ID/model/fallback IDs, never the credential.
- Fallback remains explicit and bounded to three account IDs; Model Gateway independently verifies each candidate under the same user.
- New tests: PACC-G0-022/023, PACC-G1-012, account-aware codeLLM contract, and updated P2-AUTO-002 repair-context assertion.

**Important remaining gaps (not accepted):** Feishu agent and Feishu tool orchestration are now fail-closed (no ProviderAccount identity binding exists yet); Dify/connector service flows, other tryAllFree() callers, transcription/image-generation services, other automation service-principal routing, and Cron Issue Agent still need a separate entrypoint inventory and explicit policy. This PR does not claim every internal service model call has been migrated. The legacy /debug model probes are disabled; /api/debug/llmprobe is account-aware. The legacy Groq tool router returns no result instead of using GROQ_KEYS. The generic tryAllFree() dispatcher now has a server-derived ProviderAccount-only fast path and returns null without explicit user/account/model context; its old environment-key rotation body is unreachable. /v1 tool/Dify/code-mode is intentionally rejected until its account-aware execution path is implemented. OAuth and provider-side scope/entitlement introspection remain unsupported. No real provider credentials were called by tests.

**Last completed exact-SHA validation before the translation/file-AI routing extension:** code/test SHA `edd70235342a93af41df7160f999040afab5a526`, test-project Run `47556150516`. A later implementation commits `11108a822ccfebe38e6dc73cebca35703abfcbc8` and `f5ffc5379974f641e6c9086f99d47c05fc9f6617` route file AI, translation model fallbacks, and scheduled-task execution through ProviderAccount; scheduled-task ownership is Bearer-derived. Targeted route assertions PACC-G1-016/017 cover Feishu, tool routing, debug probes, and the generic legacy dispatcher. The current head requires a fresh exact-SHA run.
- L1: **862/862 pass**, 0 fail, 0 skipped; Secret Canary passed.
- L2: **not required** by the impact plan for this exact diff; no L2 tests were silently counted as passed.
- L3: **PASS** — GitHub lifecycle E2E and Workbench merge transaction E2E passed. Disposable branches/PRs were created and cleaned; the main SHA remained unchanged. The merge E2E verified two-parent merge, persisted history, and non-fast-forward CAS rejection without overwriting the competing commit.
- L4: **SKIPPED** — no browser/device matrix or isolated Pages Preview was run.
- No real Provider credentials were called. Provider API verification remains mock-tested; real vendor credential smoke tests and OAuth/scope introspection are not claimed.

### G1 — Account-aware Model Gateway

- `POST /api/provider-accounts/:id/chat/completions` performs provider-specific chat calls for OpenAI-compatible APIs, Anthropic Messages, and Google GenerateContent.
- `/api/chat` and `/v1/chat/completions` accept explicit `provider_account_id` selection. When selected, the authenticated user and verified account are mandatory; failures do not fall back to Worker environment-level shared keys.
- The web Agent path keeps its structured tool loop while using the selected account for each model decision.
- OpenAI-compatible requests that combine an explicit ProviderAccount with Dify or external tool-call payloads are rejected rather than silently routed through the legacy shared-key path.
- Fallback is opt-in, accepts at most three candidate account IDs, and each candidate is independently loaded under the same authenticated user. Cross-user fallback is impossible through these APIs.
- Output-token caps and per-call `max_cost_usd` preflight are supported when an operator-supplied `PROVIDER_MODEL_PRICING_JSON` has the model's `input_per_million` and `output_per_million`. Missing pricing fails closed when a monetary cap is requested. Actual provider usage and calculated cost are recorded when available.

**Known limits:** cost enforcement is per call, not a transactional daily/monthly quota. Pricing is operator-configured and must be kept current; absent pricing is recorded as unknown. KV does not provide atomic quota reservations, so this slice does not claim race-safe aggregate spend caps. The core /api/chat, /v1/chat/completions, /api/code, /api/code/complete, /api/file/ai, /api/translate, and scheduled-task model entrypoints now fail closed without an authenticated, verified ProviderAccount. codeLLM() no longer routes through environment-level provider keys. Remaining Feishu/Dify/connector/translation/automation service entrypoints are still under inventory and are not yet accepted as migrated.

### G1 — Cross-provider AI Team

- `POST /api/ai-team/run` accepts task + acceptance criteria and three role account/model selections.
- Planner, Executor and Reviewer must use three distinct, verified ProviderAccounts from three distinct providers owned by the same authenticated user.
- Calls are sequential and bounded (maximum 1,200 output tokens and 8-second provider timeout per role). Handoffs contain only the task, acceptance criteria and clipped prior-role output; no arbitrary account history or secrets are forwarded.
- Any failed role stops the team; no environment-key or cross-user fallback is allowed. Each role invocation is routed through Model Gateway and audited.
- This slice does not execute external tools or claim code/repository side effects.

**Known limits:** the team run is synchronous; durable queueing, cancellation, pause/resume/checkpoints, retries, human approval, parallel scheduling and task recovery are not implemented. It is a real three-provider model handoff, not yet the complete production Orchestrator.

### G1 — Unified account and task audit

- `GET /api/provider-audit` returns the authenticated user's audit events only.
- Events include account verification/rotation, model-call intent/dispatch/completion/failure, explicit fallback, and AI Team task start/stop/completion.
- Events link actor user, account, provider, task, agent, model, usage, configured cost and correlation references where available.
- Secrets and raw provider credentials are never included in audit payloads; handoff content is returned to the caller but not copied into audit events.

**Known limits:** KV event records are append-only by application convention, not a cryptographically chained or tamper-proof ledger. Audit pagination/retention/export and cross-service correlation with the existing Audit Core/UEAP event schema remain to be integrated.

## Targeted test coverage

- PACC-G0-001..018: AES-GCM/AAD, keyring failures/rotation, plaintext non-disclosure, server-owned identity, Bearer-only auth, cross-user isolation, persistence failures, revocation ordering, unverified/expired account denial, weak key rejection, orphan cleanup reporting, account cap, repository build, actual Worker auth rejection of service/cron tokens, grant expiry and credential rotation.
- PACC-G1-001..009: provider verification success/failure, account-aware model invocation and audit/cost, cross-user invocation denial, three-provider Planner/Executor/Reviewer handoffs, same-provider and cross-user Team denial, pricing fail-closed and per-call cap, bounded same-user fallback, and explicit account-route bypass guard.
- Tests use mocked KV and mocked provider HTTP responses. They do not prove live provider credentials, production secret wiring, real provider pricing, OAuth consent, or Cloudflare consistency/quotas.

## Explicitly unclosed acceptance items

1. Official provider-by-provider OAuth/API-key/CLI/Runtime capability and terms matrix, including provider-side scope and revocation semantics.
2. OAuth consent, refresh token rotation, expiry introspection, provider-side revoke, and supported subscription/CLI authentication where officially permitted.
3. All internal model invocation paths migrated to account-aware routing; no legacy environment-key bypass where account routing is required.
4. Atomic account quota reservations, durable monetary budgets, provider pricing source maintenance and account-level billing reconciliation.
5. Durable AI Team task state, queue, cancellation, pause/resume, retries, approvals, recovery and parallelism.
6. Cryptographically verifiable audit chain and integration with existing Audit Core/UEAP schema, retention and export authorization.
7. User-facing account/authorization/Team/audit UI and mobile-first lifecycle UX.
8. Real provider smoke tests and deployment/secret validation at a separately authorized stage.

Until these are implemented and independently evidenced, **ProviderAccount G0, Model Gateway G1, AI Team G1 and unified audit are not fully accepted**. Workbench hard-constraint item 3 remains independent and OPEN.
