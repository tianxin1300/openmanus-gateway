# ProviderAccount G0 implementation record

**Status:** partial implementation on an isolated branch; not an acceptance closure.

## Implemented in this slice

- Authenticated GET /api/provider-accounts, POST /api/provider-accounts, and DELETE /api/provider-accounts/:account_id.
- The authenticated Worker Bearer identity is the sole ownership source. Body-supplied user_id, owner_id, tenant_id, account_id, provider_account_id, and credential_ref are rejected.
- Initial credential mode is user-supplied API Key for the explicit provider slug allowlist: OpenAI, Anthropic, Google, OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, and xAI.
- Credentials are encrypted with AES-GCM. AAD binds ciphertext to the authenticated user, server-generated account ID, provider, and key version. Plaintext fallback is forbidden.
- Credential ciphertext and account metadata use separate user-scoped KV keys. KV write/list/read/delete failures do not produce false success.
- New accounts remain unverified; their local grant state is registered. providerCredentialLoad() refuses unverified or revoked accounts. No model route can consume these credentials yet.
- Revocation writes the revoked account/grant state before deleting ciphertext. If ciphertext deletion fails, the account remains revoked and the API reports the cleanup failure.
- Per-user account creation is capped at 50 non-revoked records.

## Required Worker secrets / configuration

This branch intentionally does not configure production secrets or mutate Cloudflare resources.

- PROVIDER_CREDENTIAL_KEYRING: JSON object mapping version strings to high-entropy key material, for example {"k1":"<base64-encoded-32-random-bytes>"}. Each key value must be at least 43 characters.
- PROVIDER_CREDENTIAL_ACTIVE_KEY_VERSION: version key used for new encryptions, for example k1.

Both values must be supplied through the Worker secret/configuration mechanism before account creation can succeed. Missing, malformed, weak, or unavailable key material returns a fail-closed error before writing credentials.

For rotation, add the new key version to the keyring and change the active version. Keep prior versions available while ciphertext still uses them. Removing an old version before re-encryption makes those credentials undecryptable and must not be done. Automated bulk re-encryption/retirement is not implemented in this slice.

## Explicit non-claims

- An API Key entered by a user is not proof that the provider accepted it. This slice performs no provider API validation and does not claim that a connected account is callable.
- registered is a local credential-registration state, not an OAuth grant or provider-issued scope.
- Provider-specific OAuth, consent scopes, refresh, provider-side revocation, subscription/CLI auth, and account-sharing flows are not implemented.
- Model Gateway account selection, usage/billing attribution, bounded fallback, Team Orchestrator handoff, and lifecycle audit-event integration are not implemented.
- No UI account-management surface is included.
- No real Worker secret was added and no Cloudflare resource was changed.

## Targeted test coverage

tests/provider-account-security.test.cjs defines PACC-G0-001 through PACC-G0-016:

- AES-GCM round-trip, AAD ownership/provider binding, ciphertext tamper rejection.
- Missing/malformed/weak keyring rejection and key-version rotation behavior.
- No plaintext credential persistence or API response disclosure.
- Server-owned identity fields, Bearer-only authentication, and actual Worker rejection of Agent service / cron tokens on ProviderAccount routes.
- Cross-user list/delete isolation.
- Metadata persistence failure, orphan-ciphertext cleanup reporting, and revoke/delete failure ordering.
- Storage list failure fail-closed behavior.
- Unverified-account denial for internal credential loading.
- Per-user account cap.

The test suite uses mocked KV and test-only keys. It does not verify production Cloudflare secret wiring, real provider credentials, or remote provider API behavior.

## Remaining G0/G1 closure work

1. Provider-specific official authentication capability matrix and connection verification before any account becomes usable.
2. Explicit AuthGrant lifecycle/scope model, expiry, refresh, and revocation semantics for each supported auth mode.
3. Credential Store abstraction with key rotation/re-encryption operations and durable orphan cleanup.
4. Integration with all model invocation entry points so no environment-key fallback bypasses user account ownership when account routing is requested.
5. Account-level usage/billing attribution and same-owner-only bounded fallback.
6. Append-only account lifecycle audit events with non-secret identifiers.
7. User-facing account management and lifecycle UX.
8. Normal, exception, cross-user, spoofing, bypass, storage-failure, and provider-verification integration tests.

Until these are closed with code and evidence, ProviderAccount G0 and cross-provider AI Team capability remain **not accepted**.