# Provider Auth Capability Matrix

- Version: 2026-12-06
- Status: official-source research snapshot; capability discovery is implemented, but only API Key is currently implemented in ProviderAccount.
- Authority: each Provider's current official documentation and terms. Re-check before enabling a new auth mode.

## Status vocabulary

- `implemented`: supported by the current 聚合体 code and tests.
- `official_documented_not_implemented`: Provider officially documents the flow, but this repository has not implemented/accepted it.
- `not_available_for_general_api`: the documented product does not provide a general end-user OAuth credential for the Provider API.
- `prohibited_for_third_party_apps`: Provider policy disallows the proposed credential/session reuse pattern.
- `not_verified_disabled`: official support has not been verified for this integration; do not enable by assumption.

## Provider matrix

| Provider / API surface | User-owned API Key | Official user-account OAuth | Other official identity flows | Current 聚合体 status |
|---|---|---|---|---|
| OpenAI API Platform | Implemented | No general ChatGPT consumer OAuth for ordinary API requests | API Workload Identity Federation maps a trusted external identity to an OpenAI project service account; separate Codex WIF maps to a managed ChatGPT workspace principal and is a distinct beta product path | API Key implemented; both WIF paths not implemented; do not treat ChatGPT sign-in as API OAuth |
| Anthropic Claude API | Implemented | Claude.ai subscription login/session reuse is prohibited for third-party applications | Claude API WIF maps to an Anthropic organization service account; App Attest is for native iOS/macOS apps; CLI sign-in is a local CLI path | Developer API Key implemented; WIF/App Attest not implemented; do not collect/intermediate Claude.ai credentials or session tokens |
| Google Gemini Developer API | Implemented | OAuth 2.0 authorization-code user flow is officially documented; the Gemini OAuth quickstart labels its simplified setup as testing-oriented and directs production apps to the standard Google OAuth/security guidance | Google Cloud ADC / Workforce or Workload Identity Federation and Vertex AI are separate Google Cloud identity/API surfaces | API Key implemented; Gemini OAuth and Vertex ADC not implemented |
| OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, xAI | Implemented | Not verified for this integration | Provider-specific alternatives must be verified from each Provider's official documentation | API Key only; other modes disabled |

### Important distinctions

1. **OpenAI API WIF is not consumer ChatGPT OAuth.** OpenAI's API WIF issues a short-lived access token backed by a project service account. Codex WIF is separately administered for a managed ChatGPT workspace and is not the normal OpenAI API auth path.
2. **Anthropic Claude.ai sign-in is not a third-party API credential.** Anthropic's published legal/compliance guidance says third-party developers must use API key or supported cloud-provider authentication and must not offer Claude.ai login or collect/store/intermediate Claude.ai credentials/session tokens.
3. **Google Gemini OAuth is project/API authorization, not a Google AI Studio subscription entitlement.** The documented flow requires a Google Cloud project, Generative Language API enablement, OAuth consent/client configuration, and project-level permissions/quota/billing. The quickstart's simplified testing scopes are not a blanket production scope policy; implement only scopes validated for the exact API methods. Offline access requires the authorization-code flow and securely stored refresh token.
4. **Vertex AI is a separate API surface.** ADC can resolve user, service-account, or federated workload credentials, but Vertex project IAM, billing, endpoint and model enablement are not interchangeable with Gemini Developer API credentials.
5. **Dify credentials are not per-end-user ProviderAccounts by default.** Dify documentation says model-provider credentials are shared across the workspace and managed by workspace owners/admins. A Dify App API key authenticates a caller to a Dify app; it does not prove that the final Dify user owns the Provider model credential.

## Current code contract

- `GET /api/provider-accounts` exposes the non-secret `auth_capabilities` registry for the supported Providers.
- The current ProviderAccount create path defaults to `api_key`. If a client explicitly submits any other `auth_mode`, the server returns `AUTH_MODE_NOT_IMPLEMENTED`; it never silently creates an API-Key account while the caller believes OAuth was used.
- PACC-G0-050/051 cover capability discovery and unsupported auth-mode rejection.
- The registry is descriptive capability discovery, not proof that a not-yet-implemented flow has passed authentication or real Provider acceptance.

## Official sources

- OpenAI [API keys and service accounts](https://developers.openai.com/api/docs/guides/api-keys), [API workload identity federation](https://developers.openai.com/api/docs/guides/workload-identity-federation), [Codex workload identity federation](https://help.openai.com/en/articles/20001726-codex-workload-identity-federation).
- Anthropic [Claude API authentication](https://platform.claude.com/docs/en/manage-claude/authentication), [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).
- Google [Gemini API OAuth quickstart](https://aistudio.google.com/docs/oauth), [OAuth 2.0 web-server flow](https://developers.google.com/identity/protocols/oauth2/web-server), [Application Default Credentials](https://docs.cloud.google.com/docs/authentication/application-default-credentials).
- Dify [Model Providers](https://github.com/langgenius/dify-docs/blob/main/en/cloud/use-dify/workspace/model-providers.mdx).
