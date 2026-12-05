# Local Runtime — Provider Token Vault

## Scope

`LocalProviderTokenVault` is the first local-only credential-storage primitive for Provider-specific OAuth grants. It is not a network service, Worker binding, cloud credential store, OAuth client, or complete Local Runtime.

The module is deliberately not imported by `worker.js`. OpenAI SIWC and Google Vertex AI user ADC remain rejected by the cloud ProviderAccount create path; this vault does not change those guards.

## Security contract

- AES-256-GCM encrypts each record. Authenticated additional data binds the ciphertext to the resolved owner, Provider, grant ID, format version, and key version.
- The owner is derived through a mandatory `resolveOwner(principal)` adapter. Public methods reject a caller-supplied `ownerId`; the adapter must accept only a principal produced by the Local Runtime's authenticated local session layer. Never pass an untrusted request body directly as a trusted principal.
- A mandatory `keyProvider({ keyVersion? })` adapter supplies exactly 32 bytes and a version label. Production wiring must use an OS-backed secure store (for example, the platform keychain/credential vault) and retain old key versions while records need decrypting. No environment-variable, plaintext, cloud KV/DO, or generated default-key fallback is provided.
- The vault creates a private directory and 0600 files on POSIX systems, uses random IVs, bounded records, atomic temp-file replacement, and an exclusive per-grant mutation lock. A stale lock after process termination fails closed and requires explicit local recovery; it is not silently stolen.
- Only OAuth token fields are accepted: access, refresh, OIDC ID token, token type, scope(s), and issuance/expiry timestamps. Passwords, browser cookies, arbitrary session state, and CLI credentials are rejected.
- Lookup and delete are scoped by the trusted resolved owner + Provider + grant. Missing records return `null`/ `false`; cryptographic or permission failures are explicit errors.

## Integration shape

The caller must first authenticate a local user and construct an opaque trusted principal. The vault then resolves that principal to the stable owner identifier. The key provider must be backed by the operating system's secure credential store.

```js
const vault = new LocalProviderTokenVault({
  directory: localApplicationDataDirectory,
  resolveOwner: (trustedPrincipal) => localSessionService.requireOwner(trustedPrincipal),
  keyProvider: (request) => osCredentialStore.getVersionedVaultKey(request),
});

// principal must come from the verified local session middleware, not request JSON.
await vault.put({
  principal: verifiedLocalPrincipal,
  provider: "openai",
  grantId: "chatgpt-siwc",
  tokens: {
    access_token: response.access_token,
    refresh_token: response.refresh_token,
    id_token: response.id_token,
    token_type: response.token_type,
    scope: response.scope,
    expires_at: expiryEpochSeconds,
  },
});
```

The example shows the adapter contract only. `localSessionService` and `osCredentialStore` are not implemented by this batch and must not be replaced with caller-controlled values or a cloud secret store.

## Explicitly not implemented

- Local Runtime process/service lifecycle, installer, OS keychain adapters, stable host identity or device-key registration.
- SIWC OIDC discovery, dynamic client registration, authorization-code + PKCE, state/nonce validation, ID-token issuer/audience/signature validation, callback listener and account linking.
- Token refresh/revocation scheduling, refresh-token rotation concurrency, SIWC Plan Usage eligibility/approval checks, and Responses API transport.
- Google ADC discovery/refresh and Vertex AI local transport.
- Authenticated cloud AgentOS task bridge, host challenge/attestation, task-bound capabilities, replay protection, cancellation/deadline propagation and audit correlation.
- Real Provider authentication, model calls, Cloudflare runtime acceptance, and iOS/iPad end-to-end acceptance.

Do not mark SIWC, Vertex ADC, or overall ProviderAccount G0 as implemented based on this vault. The vault is a storage primitive only.
