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
| OpenAI ChatGPT account (SIWC) | Not an API Key path | Official Sign in with ChatGPT OIDC/PKCE identity scopes (`openid profile email`) | Optional ChatGPT Plan Usage requires separate Responses API scopes and eligibility | Identity and plan usage are distinct, documented but not implemented; plan usage is restricted to user-controlled local/self-hosted runtime and user-controlled local token storage; never store SIWC tokens in Worker KV/DO |
| Anthropic Claude API | Implemented | Claude.ai subscription login/session reuse is prohibited for third-party applications | Claude API WIF maps to an Anthropic organization service account; App Attest is for native iOS/macOS apps; CLI sign-in is a local CLI path | Developer API Key implemented; WIF/App Attest not implemented; do not collect/intermediate Claude.ai credentials or session tokens |
| Google Gemini Developer API | Implemented | OAuth 2.0 authorization-code user flow is officially documented; the Gemini OAuth quickstart labels its simplified setup as testing-oriented and directs production apps to the standard Google OAuth/security guidance | Google Cloud ADC / Workforce or Workload Identity Federation and Vertex AI are separate Google Cloud identity/API surfaces | API Key implemented; Gemini OAuth and Vertex ADC not implemented |
| Meta AI consumer account | Not a Meta Model API key | Existing Meta Account signs into meta.ai and Meta apps; no public third-party OAuth grant verified for external Meta AI chat/usage | Facebook Login is a separate identity product and does not grant Meta AI model entitlement/history | Consumer-account model access not implemented; no cookie/session reuse |\n| Meta Model API (Muse Spark and designated models) | Official developer API key exists | Meta/Managed Account is used for Model API account setup, not consumer Meta AI subscription OAuth | Model API requires billing and API key; Terms restrict key sharing and aggregator/API gateway/proxy access absent express written Meta authorization | Disabled in 聚合体 Gateway pending written authorization; PACC-G0-054/055 guard/test added |\n| OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, xAI | Implemented | Not verified for this integration | Provider-specific alternatives must be verified from each Provider's official documentation | API Key only; other modes disabled |

### Important distinctions

1. **OpenAI API WIF is not consumer ChatGPT OAuth.** OpenAI's API WIF issues a short-lived access token backed by a project service account. Codex WIF is separately administered for a managed ChatGPT workspace and is not the normal OpenAI API auth path.
2. **Anthropic Claude.ai sign-in is not a third-party API credential.** Anthropic's published legal/compliance guidance says third-party developers must use API key or supported cloud-provider authentication and must not offer Claude.ai login or collect/store/intermediate Claude.ai credentials/session tokens.
3. **Google Gemini OAuth is project/API authorization, not a Google AI Studio subscription entitlement.** The documented flow requires a Google Cloud project, Generative Language API enablement, OAuth consent/client configuration, and project-level permissions/quota/billing. The quickstart's simplified testing scopes are not a blanket production scope policy; implement only scopes validated for the exact API methods. Offline access requires the authorization-code flow and securely stored refresh token.
4. **Vertex AI is a separate API surface.** ADC can resolve user, service-account, or federated workload credentials, but Vertex project IAM, billing, endpoint and model enablement are not interchangeable with Gemini Developer API credentials.
5. **Dify credentials are not per-end-user ProviderAccounts by default.** Dify documentation says model-provider credentials are shared across the workspace and managed by workspace owners/admins. A Dify App API key authenticates a caller to a Dify app; it does not prove that the final Dify user owns the Provider model credential.

## Current code contract

- `GET /api/provider-accounts` exposes the non-secret `auth_capabilities` registry for the supported Providers.
- The current ProviderAccount create path defaults to `api_key` for supported providers. OpenAI SIWC and Meta Model API have explicit pre-persistence guards: SIWC requires a user-controlled local runtime; Meta Model API remains denied until written aggregator authorization exists. Other unimplemented `auth_mode` values return `AUTH_MODE_NOT_IMPLEMENTED`.
- PACC-G0-050/051 cover baseline capability discovery and unsupported auth-mode rejection; PACC-G0-052/053 cover OpenAI SIWC separation and remote-storage denial; PACC-G0-054/055 cover Meta capability separation and written-authorization denial.
- The registry is descriptive capability discovery, not proof that a not-yet-implemented flow has passed authentication or real Provider acceptance.

## Official sources

- OpenAI [API keys and service accounts](https://developers.openai.com/api/docs/guides/api-keys), [API workload identity federation](https://developers.openai.com/api/docs/guides/workload-identity-federation), [Codex workload identity federation](https://help.openai.com/en/articles/20001726-codex-workload-identity-federation).
- Anthropic [Claude API authentication](https://platform.claude.com/docs/en/manage-claude/authentication), [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).
- Google [Gemini API OAuth quickstart](https://aistudio.google.com/docs/oauth), [OAuth 2.0 web-server flow](https://developers.google.com/identity/protocols/oauth2/web-server), [Application Default Credentials](https://docs.cloud.google.com/docs/authentication/application-default-credentials).
- Dify [Model Providers](https://github.com/langgenius/dify-docs/blob/main/en/cloud/use-dify/workspace/model-providers.mdx).


## OpenAI SIWC — explicit implementation boundary (2026-12-06)

OpenAI ChatGPT consumer sign-in is a real official account connection path and must not be omitted merely because it is not a general OpenAI API Platform OAuth credential.

- **Identity-only:** OIDC + Authorization Code with PKCE; request only `openid profile email`. Verify issuer, audience/client ID, signature, nonce, expiry and state as required by the official flow. These scopes establish identity/account linking only; they do not grant API access or ChatGPT conversation access.
- **ChatGPT Plan Usage:** a separate, optional consent/scope set for eligible Responses API requests. It is not an API key, does not grant conversation history, and does not create general-purpose OpenAI API access. Open-source partner eligibility and selected private-client eligibility apply; usage limits remain those of the user's plan.
- **Runtime/storage:** persistent SIWC access/refresh tokens must remain local and under the user's control. For Plan Usage, requests must originate from that user's local runtime or a remote runtime controlled only by that user. The shared Cloudflare Worker/managed KV/DO ProviderAccount credential path is not an eligible token store or execution proxy.
- **No pooling:** never pool, transfer, resell, gift, share or rotate accounts to bypass limits; one user's subscription must never serve another user's work. Requests must arise from that user's activity or explicitly authorized automation, with express consent for background use.
- **Hosted product gate:** the open-source/local runtime guide does not automatically authorize a paid or remotely hosted SaaS integration. Obtain the applicable OpenAI approval/eligibility before offering Plan Usage in such a deployment.
- **Current 聚合体 status:** official capability documented; identity-only flow not implemented; Plan Usage local-runtime flow not implemented; remote Worker rejection guard is being added in this G0 slice. This is not an acceptance claim.

Official sources:
- [Sign in with ChatGPT Quickstart](https://developers.openai.com/siwc/quickstart)
- [ChatGPT plan usage in open-source apps](https://developers.openai.com/siwc/token-sharing-open-source)
- [Sign in with ChatGPT Terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) (effective 2026-11-04)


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
