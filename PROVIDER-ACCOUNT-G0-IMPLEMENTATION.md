# ProviderAccount / Model Gateway / AI Team implementation record

> **当前架构不变量（2026-12-06）**：聚合体支持两种并行 Provider 接入路径——(1) Provider 官方明确支持的账户授权协议；(2) 用户自有、官方 API Key。两者统一纳入用户隔离的 ProviderAccount / CredentialRef / Model Gateway，由 AgentOS 在真实授权、模型能力和额度范围内统一调度。API Key 不会被 OAuth 替代，OAuth 也不能被 API Key-only 实现冒充；网页订阅不等于 API 权益。没有官方依据的授权方式标记 unsupported，禁止模拟登录或复用 Cookie/session。本文若记录单一接入方式或环境级 Key，只描述相应历史/当前代码切片，不代表最终架构或已验收。权威定义：[双接入架构基准](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md)。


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
**Latest code/test SHA:** `b31073df791de3ad0d73292dc52bfe585d575d93` (test-project Run `47569847422`: L1 903/903 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED). Documentation-only commits follow this code/test SHA.  
**Acceptance:** OPEN; do not merge to main or deploy.

- Added explicit provider auth adapter metadata for the nine currently supported providers. This batch enables only official API-key authentication: OpenAI/OpenRouter/Groq/NVIDIA/DeepSeek/Mistral/xAI use Bearer auth; Anthropic uses x-api-key plus anthropic-version; Google uses x-goog-api-key. Each adapter declares its provider model-list verification path and protocol family.
- OAuth/official account connection is not implemented in this code slice. This is not a blanket claim that every Provider lacks OAuth: Google Gemini CLI Google-account OAuth is prohibited for third-party tools/services by Google's published terms; Gemini Developer API uses the existing API-Key path, while Vertex AI ADC is a separate Local-Runtime/Google Cloud project path. OpenAI API WIF and Anthropic WIF are distinct service-account/workload identity paths; Anthropic Claude.ai subscription credential/session reuse is prohibited for third-party apps. See the source-backed capability matrix. No Provider may be marked connected by guessing or accepting an undocumented credential form.
- Added a shared server-side route context resolver. It derives the user only from the authenticated Bearer token, requires an explicit provider_account_id, loads the account under that user namespace, and requires verified/active/unexpired authorization before model dispatch.
- /api/chat and /v1/chat/completions require the authenticated user's explicit verified ProviderAccount. Feishu Agent calls additionally resolve the existing open_id→user_id mapping and a user-owned `feishu_agent` service binding. Cron Issue Agent resolves its owner-scoped `cron_issue_agent` binding before claiming an Issue. The Model Gateway re-loads that binding on every `omcron_` request and enforces account ID, model, fallback list, agent ID and task ID prefix server-side; the script cannot override the binding in its request body. Dify tool service calls and connector routes remain separate, constrained tool/data paths; they cannot silently become Model Gateway callers. The fixed Dify `AGENT_TOOL_KEY` is restricted on `/api/translate` to independent machine-translation engines (`mtTranslate(..., true)`), with no ProviderAccount/Model Gateway fallback; this prevents indirect borrowing of the fixed `AGENT_USER` account.
- /api/code, /api/code/complete, /api/file/ai, user-authenticated /api/translate, and scheduled-task creation/update require the same verified account context. codeLLM() no longer reads OpenRouter/Groq/NVIDIA environment key pools: it requires explicit user/account/model context and delegates to Model Gateway. Aggregate/Riva translation model fallbacks also delegate to Model Gateway; they no longer use shared OpenRouter/Groq/NVIDIA environment keys. Scheduled tasks persist only the account ID/model/fallback IDs and execute under the task owner identity; legacy tasks without a valid binding fail closed. The Workbench code-generation, completion, and auto-repair calls now carry the selected account/model; pending repair state persists only the non-secret account ID/model/fallback IDs, never the credential.
- Fallback remains explicit and bounded to three account IDs; Model Gateway independently verifies each candidate under the same user.
- Settings now expose ProviderAccount management and service binding controls in the profile view: API-key account creation, official verification, account revocation, and owner-scoped Feishu/Cron account+model binding. The secret input is password-masked and cleared after submission; credentials are not stored in browser storage. Only verified, active, unexpired accounts and their verified model allowlists are offered; dynamic status updates use polite live regions. The UI explicitly says OAuth/subscription login is not yet supported.
- New tests: PACC-G0-024/025/028 service binding ownership, model verification, Feishu/Cron context and Cron request-level binding enforcement; PACC-G1-026/027 verified-model allowlist and media-route fail-closed coverage; DIFY-BOUNDARY-014 covers direct Model Gateway/Connector isolation and DIFY-BOUNDARY-015 covers indirect translation-route isolation; PACC-UI-001～008 cover account entry, secret clearing, verification gating, Feishu/Cron/image/audio service bindings, capability-filtered media models and mobile control layout; automation-token and Cron code-mode contract tests.

**Remaining gaps (not accepted):** Dify's `DIFY_APP_KEY` remains an external Dify-app integration; its LLM execution happens inside Dify and is not a user-owned ProviderAccount call through this Worker. `AGENT_TOOL_KEY` remains a fixed `AGENT_USER` tool-only principal and is denied on `/v1/chat/completions` and `/api/agent/chat`; dynamic Dify end-user→ProviderAccount delegation is not implemented. `/api/connectors/*` remains user-Bearer-scoped data/tool functionality; no separate Connector model service principal exists in this code path, and the Dify tool key/Cron token cannot impersonate a connector user. Image generation now uses the user's owner-scoped OpenAI GPT Image binding and official Images API; transcription uses the user's OpenAI/Groq audio-transcription binding and official multipart endpoint. Unsupported provider/model capability pairs fail closed. Audio MIME types are allowlisted and unsupported formats are rejected before Provider HTTP dispatch. Mobile account/service-binding UI is implemented but real iPhone/iPad visual verification remains unrun because L4 is skipped; Edge TTS remains a separate non-ProviderAccount utility and the shared HF TTS fallback was removed. These paths are not counted as migrated model support. Google Gemini CLI OAuth is prohibited for third-party tools/services and is rejected before persistence; Vertex AI ADC is not implemented and user ADC is Local-Runtime-only; OpenAI/Anthropic WIF are not implemented in this Worker; provider-side scope/entitlement introspection and subscription-rights conversion remain unsupported. No real provider credentials were called by tests.

**Latest exact-SHA validation:** code/test SHA `4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`, test-project Run `47565009388`.
- L1: **891/891 PASS**, 0 fail, 0 skipped; Secret Canary passed.
- L2: **NOT REQUIRED** by the impact plan; it is not counted as passed.
- L3: **PASS** — GitHub lifecycle E2E and Workbench merge transaction E2E passed. Disposable branches/PRs were created and cleaned; main SHA remained unchanged. The merge transaction verified two-parent merge/history persistence and rejected a competing non-fast-forward CAS update without overwriting it.
- L4: **SKIPPED** — no browser/device matrix or isolated Pages Preview was run; the new settings UI has only Node contract coverage, not real-device acceptance.
- No real Provider credentials were called. Provider connection verification uses mocked HTTP responses; real credential smoke tests and OAuth/scope/entitlement introspection remain unverified.
- PR #721 remains Draft, stacked on PR #679; no merge to main, no production deployment, and no Cloudflare resource mutation. L4 browser/device/isolated Preview remains SKIPPED; this validation does not close G0 overall.

### G1 — Account-aware Model Gateway

- `POST /api/provider-accounts/:id/chat/completions` performs provider-specific chat calls for OpenAI-compatible APIs, Anthropic Messages, and Google GenerateContent.
- `/api/chat` and `/v1/chat/completions` accept explicit `provider_account_id` selection. When selected, the authenticated user and verified account are mandatory; failures do not fall back to Worker environment-level shared keys.
- The web Agent path keeps its structured tool loop while using the selected account for each model decision.
- OpenAI-compatible requests that combine an explicit ProviderAccount with Dify or external tool-call payloads are rejected rather than silently routed through the legacy shared-key path.
- Fallback is opt-in, accepts at most three candidate account IDs, and each candidate is independently loaded under the same authenticated user. Cross-user fallback is impossible through these APIs.
- Output-token caps and per-call `max_cost_usd` preflight are supported when an operator-supplied `PROVIDER_MODEL_PRICING_JSON` has the model's `input_per_million` and `output_per_million`. Missing pricing fails closed when a monetary cap is requested. Actual provider usage and calculated cost are recorded when available.

**Known limits:** cost enforcement is per call, not a transactional daily/monthly quota. Pricing is operator-configured and must be kept current; absent pricing is recorded as unknown. KV does not provide atomic quota reservations, so this slice does not claim race-safe aggregate spend caps. Core chat/code/file/translation/scheduled-task routes require verified ProviderAccounts. Feishu and Cron now consume explicit service bindings; Dify's external LLM runtime remains outside Model Gateway, while its tool key is tool-only. Connector routes remain user-token-scoped data tools. Image generation is implemented for OpenAI GPT Image and transcription for OpenAI/Groq models only, with user-owned service bindings; other Provider media adapters remain unavailable. Edge TTS is an independent utility, not a Provider model route.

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

- PACC-G0-001..028 and PACC-G0-030..036: AES-GCM/AAD, keyring failures/rotation, plaintext non-disclosure, server-owned identity, Bearer-only auth, cross-user isolation, persistence failures, revocation ordering, unverified/expired account denial, weak key rejection, orphan cleanup reporting, account cap, service-binding ownership/model verification/revocation, Feishu/Cron binding context, automation-token scope and Cron request-level binding override denial; also expiry-before-network, revoked-grant terminal-state guards, image/transcription adapters and capability-aware service-binding validation.
- PACC-G1-001..027: provider verification success/failure, verified-model allowlist, account-aware model invocation and audit/cost, cross-user invocation denial, three-provider Planner/Executor/Reviewer handoffs, bounded same-user fallback, image/transcription environment-key bypass denial and shared HF TTS fallback removal.
- DIFY-BOUNDARY-014/015: Dify/n8n tool service cannot enter Model Gateway directly or through `/api/translate`; Connector routes remain authenticated-user scoped.
- PACC-UI-001..008: mobile settings UI for account creation, official verification, Feishu/Cron/image/audio service binding, secret clearing, optional local expiry, credential rotation/re-verification, capability-filtered media models and persistent outcome messages.
- Tests use mocked KV and mocked provider HTTP responses. They do not prove live provider credentials, production secret wiring, real provider pricing, OAuth consent, or Cloudflare consistency/quotas.

## Explicitly unclosed acceptance items

1. Official provider-by-provider OAuth/API-key/CLI/Runtime capability and terms matrix, including provider-side scope and revocation semantics.
2. OAuth consent, refresh token rotation, expiry introspection, provider-side revoke, and supported subscription/CLI authentication where officially permitted.
3. Dify user-owned app-account integration and dynamic final-user→service-principal→ProviderAccount delegation; Dify's current external LLM runtime is not governed by this Model Gateway.
4. ProviderAccount image generation is currently implemented for OpenAI GPT Image and transcription for OpenAI/Groq models only; other Provider media adapters, live credential smoke, media usage/cost accounting and durable budget reservation remain open.
5. Atomic account quota reservations, durable monetary budgets, provider pricing source maintenance and account-level billing reconciliation.
6. Durable AI Team task state, queue, cancellation, pause/resume, retries, approvals, recovery and parallelism.
7. Cryptographically verifiable audit chain and integration with existing Audit Core/UEAP schema, retention and export authorization.
8. Account and Feishu/Cron service-binding UI is partially implemented for API-key accounts; remaining UI gaps include OAuth/authorization lifecycle, AI Team task governance, audit views and real iPhone/iPad visual acceptance.
9. Real provider smoke tests and deployment/secret validation at a separately authorized stage.

Until these are implemented and independently evidenced, **ProviderAccount G0, Model Gateway G1, AI Team G1 and unified audit are not fully accepted**. Workbench hard-constraint item 3 remains independent and OPEN.


## G0 second-batch lifecycle delta — exact validation

- Tested code/test SHA: `0728d6e13e2e70d5b582d6d9bfb3e23dd92ecd6a`; test-project Run `47563705050`.
- L1 **885/885 PASS**, 0 fail / 0 skipped; Secret Canary PASS. L2 NOT REQUIRED. L3 GitHub lifecycle and Workbench merge transaction PASS; temporary refs cleaned and main SHA unchanged. L4 SKIPPED.
- Account settings now expose optional local expiry and credential rotation. Rotation clears the old verified model allowlist and re-verifies the new key; failed verification leaves the account unusable.
- Expired grants are rejected before Provider verification network calls. Revoked grants cannot be reactivated through verify/rotate even if metadata status is inconsistent.
- PACC-G0-030..032 and PACC-UI-006..007 cover these additions. Mocked Provider responses only; no real user credentials were used.
- G0 remains OPEN. OAuth, provider-side scope/entitlement/revocation introspection, Dify end-user delegation, image/audio adapters, real Provider/Feishu/Cron smoke, and real-device UI acceptance remain outstanding.


## G0 multimodal adapter delta — exact validation

- Tested code/test SHA: `4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`; test-project Run `47565009388`.
- L1 **891/891 PASS**, 0 fail / 0 skipped; Secret Canary PASS. L2 NOT REQUIRED. L3 GitHub lifecycle and Workbench merge transaction PASS; temporary refs cleaned and main SHA unchanged. L4 SKIPPED.
- Image generation uses the user's owner-scoped `image_generation` binding and OpenAI GPT Image; transcription uses `audio_transcription` and OpenAI/Groq official transcription endpoints. Unsupported provider/model capability combinations are rejected by both binding write and binding read.
- PACC-G0-033..037 and PACC-UI-008 cover mocked image/transcription calls, model capability allowlists, service binding writes, audio MIME/size rejection before provider dispatch and mobile settings wiring. No real user Provider credentials were called.
- G0 remains OPEN. OAuth, provider-side scope/entitlement/revocation introspection, Dify end-user delegation, non-OpenAI/Groq media adapters, live Provider/Feishu/Cron smoke, media budget accounting and real-device UI acceptance remain outstanding.


## Audio input validation delta

- Tested code/test SHA: `4a1f6c24ad1af835682f78cbc0e4c38d5d698b52`; test-project Run `47565009388`.
- Audio transcription now accepts only explicit audio MIME allowlist supported by the selected OpenAI/Groq adapter and rejects unsupported MIME with HTTP 415 before any Provider HTTP request. The 20 MiB cap remains enforced.
- PACC-G0-037 passes; full L1 **891/891 PASS**, L3 PASS, L4 SKIPPED. No live Provider credentials were used.


## 2026-12-06 — AuthGrant operation capability proof correction

- Root cause: provider connection verification called only the provider model-list endpoint, but the verified AuthGrant previously declared both `models:list` and `chat:completions`. A successful model-list response is not evidence that the credential can invoke a model.
- Fix on PR #721: initial verification now grants only `models:list`. After a real provider chat-completion request succeeds, the server adds `chat:completions` to both `verified_capabilities` and `auth_grant.allowed_operations`. A provider rejection (including HTTP 403) does not promote the capability.
- Regression tests: PACC-G0-038 (successful model call promotes capability) and PACC-G0-039 (rejected model call does not promote capability).
- Exact code/test SHA: `d4193c27615cfbb2f09e4e9c64f5a981e561bb62`; test-project Run `47565956211`: L1 893/893 PASS, 0 failed, 0 skipped; L2 NOT REQUIRED; L3 GitHub lifecycle + Workbench merge transaction PASS; L4 SKIPPED. Main SHA unchanged and disposable E2E refs cleaned.
- This verifies observed chat-completion capability only after a successful call; it does not introspect provider key scopes, subscription entitlements, or rights for other APIs. OAuth and provider-side scope introspection remain OPEN. No real provider credentials were used.
- PR #721 remains Draft; no main merge, production deployment, or Cloudflare resource mutation.


## 2026-12-06 — Provider verification lifecycle recheck

- Root cause: provider model-list verification performs an outbound request after reading the account record and credential. A revoke or credential rotation during that request could otherwise be overwritten by the stale verification response.
- Fix on PR #721: after the provider probe returns, reload owner-scoped account metadata and the encrypted credential. Reject promotion if the grant is revoked, the account metadata version changed, the ciphertext changed, or the grant expired. Return `ACCOUNT_REVOKED_DURING_VERIFICATION`, `ACCOUNT_CHANGED_DURING_VERIFICATION`, or the expiry error without activating the stale credential.
- Regression tests: PACC-G0-040 simulates revocation during the probe; PACC-G0-041 simulates credential rotation during the probe and confirms the new credential remains unverified.
- Exact code/test SHA: `a19da22b008bcf89ef2435d0f2505c61c935d703`; test-project Run `47566344682`: L1 895/895 PASS, 0 failed, 0 skipped; L2 NOT REQUIRED; L3 GitHub lifecycle + Workbench merge transaction PASS; L4 SKIPPED. Main SHA unchanged; disposable branches, PRs and merge refs cleaned.
- Historical concurrency boundary at code SHA `a19da22b008bcf89ef2435d0f2505c61c935d703` (superseded by the per-account Durable Object work in PR #721 on 2026-12-06): that earlier slice had only a post-probe stale-state recheck, not a serialized mutation primitive. The later slice serializes verify/rotate/revoke and post-chat capability promotion, with PACC-G0-042–049 and exact-SHA evidence. Remaining limits are no atomic transaction across separate KV/audit writes and no deployed Cloudflare DO runtime acceptance; overall G0 remains OPEN.
- PR #721 remains Draft; no main merge, production deployment, or Cloudflare resource mutation. No real Provider credentials were used.

## Dual-ingress architecture alignment (2026-12-06)

The final ProviderAccount architecture has two parallel ingress modes: (1) Provider-official account authorization, using only each Provider's documented OAuth/native authorization protocol; and (2) a user-owned official API Key. Both belong to the same owner-scoped ProviderAccount / CredentialRef / Model Gateway contract and are orchestrated by AgentOS. Neither replaces the other.

**Implementation status must remain precise:**
- This G0 code slice implements the user-owned `api_key` path for its explicit Provider allowlist. It does not implement OAuth or any generic official-account login flow.
- Provider-native/OAuth authorization requires a per-Provider support matrix and adapter implementation, including state/PKCE or device-flow validation where applicable, token refresh/expiry/revocation, scope evidence, account binding, and negative tests.
- A Provider without a documented official account authorization method is `unsupported`; do not simulate browser login or reuse Cookie/session/CLI secrets.
- API Key permissions and quota belong to the Provider API project; consumer subscriptions, CLI entitlements, Admin API tokens, and API Key access are distinct and must not be conflated.
- Existing environment-level keys in internal/Cron paths are legacy service execution paths, not user ProviderAccount connections and not a permitted silent fallback for user-scoped calls.

The canonical object model, security boundaries, and acceptance criteria are defined in [PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md](./PROVIDER-ACCOUNT-DUAL-INGRESS-ARCHITECTURE.md). G0 remains OPEN until both supported ingress modes have their required implementation and evidence; API Key-only tests do not close the official-account authorization gap.

## Lifecycle serialization hardening — 2026-12-06

### Root cause closed in this slice

The first per-account Durable Object pass serialized `verify`, `rotate`, and `revoke`, but `providerAccountChat` still wrote `verified_capabilities` and `auth_grant.allowed_operations` directly to KV after a successful Provider response. A chat request already in flight could therefore write capability metadata after a queued revoke/rotation and race the lifecycle state.

### Implementation

- Added `providerAccountRecordChatSuccess` as a fourth serialized mutation operation.
- Successful chat calls now dispatch the capability promotion through `PROVIDER_ACCOUNT_MUTATIONS`; the DO re-reads owner-scoped state and requires an active verified grant before writing.
- If revoke/rotation wins the per-account queue, the late chat write is rejected with `ACCOUNT_NOT_ACTIVE_AFTER_CALL` and cannot resurrect the account or add `chat:completions`.
- Capability promotion now writes an audit intent before metadata, appends the verified event after metadata, and rolls metadata back if the final audit append fails. Rollback failure is surfaced as `CAPABILITY_AUDIT_ROLLBACK_FAILED`.
- The missing coordinator binding remains fail-closed. No fallback to direct KV mutation was added.
- Test fixtures now explicitly model the DO binding. The CodeRunnerDO test extractor ends before the later exported ProviderAccount DO class.

### Evidence

- PACC-G0-042–049: PASS.
- Code SHA: `b31073df791de3ad0d73292dc52bfe585d575d93`.
- Actions Run [47569847422](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47569847422): L1 903/903 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED.
- Prior failures were triaged and fixed: stale revoke endpoint fixtures lacked the new DO binding; CodeRunnerDO VM extraction included the subsequent exported class; successful chat/fallback fixtures lacked the coordinator; the DO validator initially rejected the new `record_chat_success` operation. No failed run was treated as acceptance evidence.

### Remaining limits

This is automated Mock evidence, not a deployed Cloudflare DO/KV runtime test or a real Provider credential test. DO migration/runtime behavior, true provider account refresh/revoke, OAuth/official account authorization, and L4 iOS/iPad acceptance remain OPEN. The overall G0 item remains OPEN.

## Provider-specific auth capability discovery — 2026-12-06

The API now returns a non-secret `auth_capabilities` registry from `GET /api/provider-accounts`. The create endpoint explicitly rejects any submitted `auth_mode` other than `api_key` with `AUTH_MODE_NOT_IMPLEMENTED`; this prevents an OAuth request from being silently stored as an API-Key account.

The registry distinguishes:
- OpenAI API-key support from API WIF (project service-account identity) and Codex WIF (managed ChatGPT workspace beta); neither WIF path is implemented here.
- Anthropic Developer API Key from organization service-account WIF and native-app App Attest. Third-party Claude.ai subscription credential/session reuse is marked prohibited.
- Google Gemini API Key from its documented OAuth authorization-code flow and the separate Vertex AI ADC/IAM surface. Gemini OAuth is documented but not implemented in this PR.
- Other currently enabled API-Key Providers whose additional official auth modes have not been verified and remain disabled.

The source-backed details and links are in [PROVIDER-AUTH-CAPABILITY-MATRIX.md](./PROVIDER-AUTH-CAPABILITY-MATRIX.md). PACC-G0-050/051 verify capability discovery and explicit rejection of unsupported auth modes. This is not OAuth implementation acceptance.


## G0 third-batch correction — OpenAI ChatGPT SIWC boundary (2026-12-06)

- **Code change:** Provider capability discovery now distinguishes OpenAI API Platform OAuth (not a general ChatGPT consumer API credential) from official Sign in with ChatGPT (SIWC).
- **Separate grants:** identity-only OIDC scopes (`openid profile email`) and optional ChatGPT Plan Usage Responses API scopes are described independently. Identity consent is not treated as model-call authorization.
- **Runtime constraint:** Plan Usage is documented for eligible open-source/local apps and selected approved clients. Persistent SIWC tokens must remain local and user-controlled; Plan Usage requests must originate from a user-controlled local runtime or a remote runtime controlled only by that user. Cloudflare Worker KV/DO storage and shared cloud proxy execution are prohibited for these tokens/requests.
- **Server-side guard:** `auth_mode=openai_chatgpt_siwc` is rejected before any ProviderAccount metadata or credential write with `AUTH_MODE_REQUIRES_USER_CONTROLLED_RUNTIME`. The API Key path remains unchanged.
- **Regression tests added:** PACC-G0-052 (identity vs Plan Usage capability distinction and exact constraints); PACC-G0-053 (SIWC credentials cannot enter remote ProviderAccount KV/DO storage).
- **Not implemented / not accepted:** OIDC callback/PKCE, dynamic client registration, token verification/refresh/revocation, stable `ext_agent_host_id`, protected local token store, local Responses API transport, user-controlled runtime↔cloud AgentOS task bridge, eligibility/approval verification, and end-to-end account linking. This increment is a safety boundary correction, not SIWC integration completion.
- **No main merge or production deployment.**


- **UI disclosure correction:** settings now explicitly names official OpenAI ChatGPT SIWC as a parallel path, separates identity from optional Plan Usage, and states the user-controlled local/self-hosted runtime token boundary. PACC-UI-009 covers this disclosure without presenting an unavailable login button or changing layout.


## Meta AI and Meta Model API — separate account and API boundary (2026-12-06)

Meta AI must be included in the brand coverage, but **Meta AI consumer sign-in is not the same thing as Meta Model API access**.

- **Consumer Meta AI:** the official Meta AI product is accessed with an existing Meta Account across meta.ai and Meta apps. Meta's public product documentation does not establish a third-party OAuth grant that lets an external agent use the consumer's Meta AI entitlement, history, or app session. Facebook Login is not proof of such permission. Do not collect Meta passwords, scrape cookies, reuse browser sessions, or claim consumer-account model access.
- **Meta Model API:** Meta has an official developer API for designated Meta models (including Muse Spark). Its signup/login may use a Meta Account or Managed Account, then requires billing setup and a Meta Model API key. This is a separate developer product, not the consumer Meta AI subscription/login path.
- **Aggregator restriction:** Meta Model API Terms prohibit sharing/selling/transferring API keys without prior written permission and prohibit reselling or providing the Services/keys through a model aggregator, API gateway, proxy or similar offering unless Meta expressly authorizes it in writing. Therefore 聚合体 must keep Meta Model API disabled in its shared ProviderAccount/Model Gateway until written Meta authorization explicitly covers the aggregator/gateway model.
- **Agent safety:** Meta's AUP also restricts agentic/automated systems that evade human oversight or coordinate systems to evade safeguards. Any future approved integration must retain explicit user authorization, accountability and human oversight.
- **Current status:** Meta AI consumer account access through 聚合体 is not implemented and no public third-party model OAuth was verified; Meta Model API is officially documented but gated on written aggregator authorization. No Meta credentials are accepted by the current Gateway.

Official sources:
- [Meta AI official product and access FAQ](https://ai.meta.com/meta-ai/assistant/)
- [Meta Model API developer help center](https://dev.meta.ai/help)
- [Meta Model API signup and account requirements](https://dev.meta.ai/help/accounts-and-login/sign-up)
- [Meta Model API Terms of Service](https://dev.meta.ai/legal/terms-of-service)
- [Meta Model API Acceptable Use Policy](https://dev.meta.ai/legal/acceptable-use-policy)

- **Code guard:** `provider=meta, auth_mode=meta_model_api` returns `PROVIDER_TERMS_REQUIRE_WRITTEN_AUTHORIZATION` (403) before any ProviderAccount or credential write. Existing API-key paths for other providers remain unchanged.
- **Tests:** PACC-G0-054/055 cover capability separation and fail-closed persistence rejection.


### Verification evidence — OpenAI SIWC and Meta guard slice (2026-12-06)

- Tested source commit: `a5efbc42b8c26ee308c2c317fd5455401ec0fa25`.
- GitHub Actions run: [47573129948](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47573129948) — overall SUCCESS.
- L1: **910/910 PASS**, 0 failures. This includes PACC-G0-052/053 (OpenAI SIWC distinction and no remote credential persistence) and PACC-G0-054/055 (Meta product distinction and written-authorization deny-before-write).
- L2: NOT REQUIRED by the impact planner.
- L3: PASS (GitHub lifecycle and Workbench merge-transaction API E2E).
- L4: SKIPPED by change-impact selection; no browser/device/preview acceptance is claimed.
- Installation-freeze status job: SUCCESS; no dependency installation was attempted.
- Current branch head is `52448ad92ad7dc29479026ee250b5d511cacf5b4`; commits after the tested SHA only corrected/extended provider-matrix documentation, not worker.js or tests. Therefore code/test evidence applies to the tested source SHA; latest docs head itself has not received a separate Actions run.
- PR #721 remains Draft and based on `feat/provider-account-g0-20261206`; no merge to main or production deployment occurred.
- SIWC OIDC/local runtime and Meta API integration are still NOT IMPLEMENTED. These tests prove only capability boundaries and fail-closed guards, not real provider authentication or account acceptance.


### Superseding exact-SHA verification snapshot — 2026-12-06

This snapshot supersedes older branch-head references above; historical runs remain historical evidence.

- **PR #721 code/test SHA:** `cf0c76a2dde98069319751353e4a4aa6057475e6`.
- **GitHub Actions Run:** [47573265028](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47573265028), event `pull_request`, head SHA exactly matches the code/test SHA above; overall conclusion SUCCESS.
- **L1/L2 job:** job `145840734552` SUCCESS. L1 reported 910 tests, 910 passed, 0 failed. L2 was SKIPPED and explicitly recorded NOT REQUIRED by the impact plan.
- **L3 job:** job `145840807006` SUCCESS. Both GitHub branch/PR lifecycle E2E and Workbench merge transaction GitHub API E2E completed successfully.
- **L4 job:** job `145840809030` SKIPPED by impact selection; no browser/device/isolated Preview acceptance is claimed.
- **Installation-freeze job:** job `145840734188` SUCCESS; no dependency installation attempted.
- All commits after this run are documentation-only. The compare from the tested code SHA to the current PR head contains changes only in `PROVIDER-AUTH-CAPABILITY-MATRIX.md` and `PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md`; no Worker code or tests changed. The documentation-only head itself has not received a separate Actions run. The documentation-only head itself has not received a separate Actions run.
- **Acceptance remains OPEN.** This evidence does not establish real Provider credentials, real OAuth, Local Runtime, cross-brand Agent Team execution, Cloudflare DO runtime, L4 devices, merge to main, or production health. PR #721 remains Draft; no main merge or production deployment occurred.


### Google Gemini authorization boundary — exact-SHA verification (2026-12-06)

- **Code/test SHA:** `01ad177d764376d009bce61f8fe8329e9519a59a`.
- **Actions Run:** [47576252627](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47576252627) — overall SUCCESS; run head SHA exactly matches the code/test SHA.
- **L1:** 912 tests passed, 0 failed. Full L1 file set executed (no exact-SHA evidence reuse); log explicitly records PACC-G0-050, PACC-G0-056 and PACC-G0-057 as PASS. The two new Google boundary tests passed.
- **L2:** NOT REQUIRED by the impact plan; do not count as passed.
- **L3:** PASS. GitHub branch/PR lifecycle E2E and Workbench merge transaction GitHub API E2E passed; disposable refs were cleaned and main SHA remained unchanged.
- **L4:** SKIPPED by impact selection; no browser/device/real Cloudflare Preview acceptance is claimed.
- **Installation freeze:** SUCCESS; no dependencies or browsers were installed.
- Subsequent PR #721 commits changed only `ACCEPTANCE.md`, `PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md` and `PROVIDER-AUTH-CAPABILITY-MATRIX.md` (3 docs-only commits). Current `worker.js` blob `b421a04748cdc3926d4c77278376abb0de1a0f50` and test blob `300a71a816d20a51ed240b15406cc62863077f4f` remain unchanged from the tested code/test SHA. Current PR head is docs-only and has not received a separate Actions run.
- **Acceptance boundary:** Google Gemini CLI OAuth is denied before persistence; Vertex AI user ADC is denied from the cloud credential store until Local Runtime transport exists. Existing Gemini Developer API Key behavior is unchanged. No live Google account/OAuth/Vertex credential was used. Overall ProviderAccount G0 remains OPEN; PR #721 remains Draft; no main merge or production deployment.


### Cerebras Inference BYOK adapter — exact-SHA verification (2026-12-06)

- **Code/test SHA:** `d8113260b183fe43573f3938761bff5620e5b7d0`.
- **Actions Run:** [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628) — overall SUCCESS; run head SHA matches the code/test SHA.
- **L1:** 915/915 tests passed, 0 failed. PACC-G0-050 verifies Cerebras capability discovery; PACC-G0-058 verifies encrypted owner-scoped credential storage, `GET /v1/models`, Bearer authentication, `POST /v1/chat/completions`, `max_completion_tokens` and audit; PACC-G0-059 verifies cross-user denial; PACC-UI-010 verifies mobile account selection.
- **L2:** NOT REQUIRED by impact plan.
- **L3:** PASS. GitHub lifecycle and Workbench merge transaction E2E passed; disposable refs were deleted and main SHA remained unchanged.
- **L4:** SKIPPED; no browser/device/Preview acceptance is claimed.
- **Installation freeze:** SUCCESS; no dependencies or browsers installed.
- **Feature boundary:** text chat and model discovery are implemented. Function calling, streaming and multimodal payloads are not exposed by the current Gateway adapter. No real Cerebras account/key/model request was used; third-party model terms and actual account eligibility remain user/provider acceptance items.
- **Overall G0 remains OPEN.** PR #721 remains Draft; no main merge or production deployment.


### Z.ai / GLM Developer API candidate — 2026-12-06

Z.ai Standard API Key is a documented general API credential; official Quick Start uses Bearer auth and `https://api.z.ai/api/paas/v4/chat/completions`. The current Terms of Use and Additional API Services Terms explicitly permit integration into customer applications/downstream systems for End Users, while requiring end-user agreements, user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official OpenAPI currently does not document a `GET /models` operation, but ProviderAccount verification currently expects model-list discovery. Do not assume an undocumented endpoint or silently bill a user during verification. Z.ai remains disabled and unimplemented: the Additional API Terms prohibit any employment for decision-making activities, which may conflict with AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written clarification/authorization covering those uses before considering it for AI Team. Separately, model verification must not assume an undocumented GET /models endpoint or silently incur charges. Full source and status are in `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


### Z.ai / GLM terms decision — 2026-12-06

Z.ai Standard API terms allow downstream application integration for End Users but prohibit any employment for decision-making activities. Because this may cover AgentOS planner/executor/reviewer and tool-routing decisions, the provider remains disabled and unimplemented pending written clarification/authorization. No Z.ai adapter, model route, or UI is enabled. Official OpenAPI has no GET /models; a future chat-probe verification could incur charges and must be explicitly disclosed and consented to.

### Superseding exact-SHA verification snapshot — 2026-12-06

This snapshot supersedes the earlier `2766aa5...` verification snapshot for the current ProviderAccount code.

- **Code/test SHA:** `527f3682712a6aec4831d00e4cc9eccc334b87e1`.
- **Actions Run:** [47579368661](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579368661) — overall SUCCESS; run head SHA exactly matches the code/test SHA.
- **L1:** 915 tests passed, 0 failed. PACC-G0-050/051/052/053/054/055/056/057/058/059 and PACC-UI-010 passed.
- **L2:** NOT REQUIRED by impact selection.
- **L3:** PASS. GitHub lifecycle and Workbench merge transaction GitHub API E2E passed; disposable refs were cleaned, concurrent-base CAS protection passed, and main SHA remained unchanged.
- **L4:** SKIPPED by impact selection; no browser/device/real Cloudflare preview acceptance is claimed.
- **Installation freeze:** SUCCESS; no dependencies/browsers installed.
- Subsequent commits are documentation-only. The compare from this code/test SHA to the current PR head shows changes only in the Provider authorization matrix and acceptance/handoff/memory records; `worker.js`, frontend and tests are unchanged. The docs-only head itself has not received a separate Actions run.
- **Acceptance boundary:** Google Gemini CLI OAuth remains prohibited; Gemini Developer API Key remains supported; Vertex AI user ADC remains Local-Runtime-only. Cerebras has API-Key adapter code and Mock verification only; no live account request. OpenAI SIWC Local Runtime, Meta written authorization, Z.ai agentic-terms clarification, Perplexity/Together/Fireworks/Moonshot hosted-BYOK terms clarification, real Provider credentials and full G0 acceptance remain open. PR #721 remains Draft; no main merge or production deployment.


### Subsequent documentation-head validation — 2026-12-06

The later PR #721 documentation head `e1515a4e714ba898260076ecbe909677a297a5ce` was also checked by [Actions Run 47579591146](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47579591146), overall SUCCESS: L1 915/915 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED; installation freeze SUCCESS. This supersedes the earlier statement that the docs-only head had not received a separate run. The changes from tested code/test SHA `527f368...` to this documentation head did not alter `worker.js`, frontend or tests.


## 2026-12-06 — G0 UEAP correlation first integration slice

**Status: IMPLEMENTED_NOT_INTEGRATED. Overall G0 remains OPEN.**

- Code/test SHA: `b24b99b8730b2aa8b0b316be31e650ae2b20d381`.
- Exact-head test-project Run [47597914058](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47597914058): **SUCCESS**; L1 **917/917 PASS**; L2 **NOT REQUIRED** by the impact plan; L3 **SKIPPED**; L4 **SKIPPED**.
- `providerAccountChat()` now creates/validates a correlation ID and agent-run ID, and binds them to model intent, dispatch, completion, failure, budget/fallback, and post-call capability audit events.
- `aiTeamRun()` creates one task-level `correlation_id` and distinct Planner/Executor/Reviewer `agent_run_id` values. Both handoff events bind sender and receiver run IDs; model-call and capability events inherit the same correlation.
- Correlated events use Audit Event Schema v2; legacy lifecycle events without execution correlation remain schema v1. Invalid supplied identifiers are rejected before Provider dispatch.
- Audit payloads retain only bounded metadata and identifiers; prompts and credentials are not copied into events.

**Failure triage:** Runs 47597748061 and 47597836976 failed only in the new handoff-order assertion. The audit query is newest-first and equal timestamps make order assumptions unstable. The test was corrected to assert the two handoff edges as an unordered set; no authorization or runtime behavior was weakened. The final exact-SHA run above passed all 917 selected Node tests.

**Not yet integrated / not accepted:** this slice covers the ProviderAccount Model Gateway and the existing three-provider AI Team helper only. It does not yet propagate one correlation through every Web Chat, Feishu, Code Assist/auto-repair, translation, Dify, scheduled-task, and connector entrypoint; it does not yet bind project/repo/ref/path scope through a server-derived UEAP Task Envelope or unified Policy Decision; it does not make the existing per-user Provider audit rows a complete tamper-evident Evidence Ledger. PR #721 remains Draft and stacked on PR #679; no main merge or production deployment occurred.


## 2026-12-06 — UEAP correlation propagation across existing model entrypoints

- Code/test SHA: `b3bd41b8dd23923cb7a42eb07479dfc1795c9869`.
- Exact-head test-project Run [47598425188](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47598425188): **SUCCESS**; L1 **918/918 PASS**; L2 **NOT REQUIRED**; L3 **SKIPPED**; L4 **SKIPPED**.
- Server-generated `correlation_id` and per-agent `agent_run_id` now propagate through the current Web Chat `runWorkChat` → `providerAccountPrompt` path, repeated Code Agent `codeLLM` calls, Feishu `fsLLMMsgs` loops, and translation/Riva/fallback/summary Provider calls.
- Provider context objects retain their IDs across repeated model calls in the same execution. Separate translation sub-agents receive distinct run IDs while sharing the parent correlation.
- PACC-G0-062 adds regression contracts for these propagation paths. The first run, 47598339534, exposed a test-harness mismatch: the isolated `runWorkChat` VM omitted the Worker runtime `crypto` global. The harness now injects Node `webcrypto`, matching the Worker runtime contract; the final run passed 918/918. This was a test-harness fix, not a relaxation of product behavior.

**Still not G0-complete:** this propagation does not yet create a server-derived project/repo/ref/path resource scope or unified Policy Decision, does not bridge every Dify/connector/scheduled/automation route, and does not provide a complete tamper-evident Evidence Ledger. Overall G0 remains OPEN; this is IMPLEMENTED_NOT_INTEGRATED.


## 2026-12-06 — server-authoritative execution identity on public model routes

- Code/test SHA: `01bcb42c2565827478b461e0cf59943733d41506`.
- Exact-head test-project Run [47599150226](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47599150226): **SUCCESS**; L1 **920/920 PASS**; L2 **NOT REQUIRED**; L3 **SKIPPED**; L4 **SKIPPED**.
- The direct `/api/provider-accounts/:id/chat/completions` route now constructs a strict allowlisted model input. The server generates canonical task, agent, correlation, and agent-run IDs; caller-supplied identity/resource/policy/approval claims are not forwarded. A caller task label is returned only as `client_task_ref`.
- `/api/chat`, `/api/file/ai`, `/api/translate`, and the account-aware `/v1/chat/completions` route now use server-generated execution IDs and fixed server-side Agent labels. Translation model/fallback/summary calls share the server task and correlation while using distinct Agent-run IDs.
- `aggTranslate`, `tryAllFree`, `rivaTranslate`, `fsLLMMsgs`, `codeLLM`, and Web Chat Provider prompts propagate the execution context rather than independently trusting client labels.
- PACC-G0-063 dynamically verifies the direct ProviderAccount route ignores spoofed task/agent/correlation/run IDs and drops forged project/resource/policy/approval claims. PACC-G0-064 protects the other public route contracts.
- Failed-run triage: Run 47599069690 failed because the new static contract test used the wrong route path (`/api/file-ai`); the actual route is `/api/file/ai`. The test anchor was corrected; final run above passed. No product assertion was weakened.

**Remaining G0 gaps:** Workbench task/repository/ref/path ownership still needs a single server-derived UEAP resource scope and Policy Decision; Local Runtime approval references still need the common approval contract; Dify, connector, scheduled and other service-principal paths still need end-to-end actor/resource binding; the Evidence Ledger is not yet a unified tamper-evident event chain. Overall G0 remains OPEN.


## 2026-12-06 — server-owned task/Agent identity across public Provider routes

- Code/test SHA: `01bcb42c2565827478b461e0cf59943733d41506`.
- Exact-head Run [47599150226](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47599150226): **SUCCESS**, L1 **920/920 PASS**, L2 **NOT REQUIRED**, L3/L4 **SKIPPED**.
- Direct ProviderAccount chat no longer forwards caller-supplied task/agent/correlation/run IDs or project/resource/policy/approval claims. It creates a server-owned task, fixed `provider-account-api` actor label, correlation and Agent-run IDs; the old client task label is returned only as `client_task_ref`.
- Web Chat, File AI, Translate and OpenAI-compatible Provider routes also use server-generated execution IDs. Translation subcalls share one task/correlation and receive distinct Agent-run IDs. The response exposes trace IDs where the API contract supports it.
- PACC-G0-063 verifies the direct route dynamically with forged task/agent/correlation/run IDs and forged project/resource/policy/approval claims. PACC-G0-064 protects server-derived IDs and Agent labels across the other public route implementations.
- Failed-run triage: Run 47599069690 failed because the new test used `/api/file-ai`, but the actual route is `/api/file/ai`; corrected the test anchor. Final exact-head Run 47599150226 passed all 920 tests.

**Still open:** Workbench's task/repo/ref/path manifest is enforced by its existing code workflow, but is not yet attached to Provider model audit as a verified resource scope; the shared UEAP Policy Decision and approval linkage are not implemented end-to-end; remaining service-principal, connector, Dify and scheduled execution paths still need complete actor/resource mapping; Evidence Ledger remains incomplete. G0 is not accepted or closed.
