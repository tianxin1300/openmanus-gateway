# User-Controlled Local Runtime — implementation status

Updated: 2026-12-06

## Scope of this increment

This branch adds the first executable Local Runtime authorization boundary as a framework-independent Node module:

- `runtime/local-runtime-core.mjs` requires authenticated principal ownership to match the runtime owner.
- Runtime identity must be stable and explicitly marked `user_controlled`.
- Execution target must be `local`; a cloud execution request is denied before credential lookup.
- The grant must be active and bound to the same user, runtime, provider and auth mode.
- Background automation requires an explicit approval identifier; ordinary user-initiated work is accepted.
- Credentials are retrieved only through an injected local credential-store interface.
- The credential is passed directly to an injected provider transport and is not included in the returned result.

## Tests

`tests/local-runtime-core.test.cjs` adds LR-G0-001..007 for:

1. Valid owner-bound local execution.
2. Cross-user runtime ownership denial before credential lookup/transport.
3. Cloud execution-target denial before credential lookup.
4. Revoked, foreign, runtime-mismatched, provider-mismatched and auth-mode-mismatched grants.
5. Explicit approval requirement for background automation.
6. Missing local credential fail-closed behavior.

An isolated Node.js harness mirroring the seven committed test cases passed (7/7). The committed repository test file has not yet been executed as part of the full repository suite. This is not yet a full repository L1 run.

## Explicit non-claims / remaining work

This increment is an authorization core only. It does **not** implement or claim:

- OpenAI SIWC OIDC, dynamic client registration, PKCE callback, ID-token verification, refresh or revocation.
- Google ADC login, credential discovery or Vertex AI transport.
- An OS-backed encrypted credential vault / keychain adapter.
- A local HTTP server, device pairing, runtime enrollment or signed cloud-to-local task bridge.
- Provider-specific eligibility/approval checks or real provider calls.
- Cloudflare Worker integration or real-device acceptance.

No SIWC/ADC token is accepted by the cloud Worker. Existing deny-before-persistence guards remain authoritative. Do not enable a provider auth mode until its local vault, provider adapter, consent, lifecycle, replay protection and end-to-end tests are complete.

## Validation boundary

- Focused isolated Node tests: 6/6 PASS.
- Full repository L1: NOT RUN.
- L2/L3/L4: NOT RUN.
- Build: NOT RUN (repository Build policy is disabled).
- No dependency installation, Cloudflare resource mutation, secret change, main merge or production deployment.
