# OpenAI Sign in with ChatGPT — Local Runtime authentication

> Status: **OAuth authorization-code/PKCE and ID-token validation implemented in this branch; refresh/revocation and Responses API invocation remain open.**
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

This is not yet a complete usable SIWC Model Runtime:

1. Serialized refresh-token rotation and terminal refresh-error recovery.
2. Remote revocation and local sign-out while preserving client/account mapping.
3. The eligible Responses API transport, SSE completion/error handling, supported-field allowlist, `store:false` and `stream:true`.
4. Model discovery and account-eligibility/error mapping; no silent API-key or other-provider fallback.
5. Local runtime process/CLI lifecycle, unlock UX, account selection and cancellation.
6. The user-controlled outbound AgentOS task bridge, including owner/account/task binding, consent, expiry, replay protection, cancellation and audit correlation.
7. Google user ADC discovery/refresh and Vertex AI local transport as a separate provider adapter.
8. Installation/supervision, update/recovery and real-device acceptance.

OpenAI documentation:
- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/siwc/token-sharing-open-source/sign-in
- https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions
- https://developers.openai.com/siwc/token-sharing-open-source/token-reference
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations

Do not interpret this implementation as approval for a paid or remotely hosted SaaS integration. The token and inference path remains user-controlled and local until applicable approval/terms are separately established.
