# Provider Auth Capability Matrix

- Version: 2026-12-06
- Status: expanded official-source brand coverage snapshot (2026-12-06); capability discovery is implemented, but only the ten explicitly listed API-key adapters are implemented in this code slice. This matrix is not a real-credential acceptance report.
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
| Google Gemini Developer API | Implemented | No official third-party user OAuth grant for Gemini Developer API was verified. Google-account sign-in in Gemini CLI authenticates to Gemini Code Assist only; Google's Gemini CLI terms prohibit third-party tools/services from directly accessing that backend via CLI OAuth | Vertex AI supports ADC/user credentials and service accounts; Express Mode API keys exist but are Preview/testing-only (Google recommends ADC for production), and standard-project API keys must be service-account-bound to provide IAM principal identity. It is a separate Vertex API/project/region/billing surface; user ADC must remain in a user-controlled Local Runtime | Gemini Developer API Key implemented; Gemini CLI Google-account OAuth prohibited for third-party tools; Vertex AI ADC not implemented |
| Cerebras Inference Platform | Implemented | No consumer subscription OAuth verified; API Key is the documented authentication method | Official terms permit API integration inside customer applications for end users with a valid API key; API keys remain non-transferable and must not be shared publicly; official docs recommend secure server-side key management; model-specific third-party licenses still apply | API Key adapter implemented in PR #721; inference platform, not a distinct model-owning brand |
| Z.ai / GLM Developer API | Official Standard API Key documented | Z.ai consumer chat login and GLM Coding Plan are separate surfaces; Standard API Key is the general Developer API credential; no consumer OAuth grant for model API verified | Additional API Terms permit customer-app/downstream-system integration for End Users, with end-user agreements, user management, security, monitoring/warnings/emergency response, model disclosure and content safeguards. The same terms prohibit use for decision-making activities and prohibit access/use through unauthorized third-party software, plugins, add-ons or systems except specifically authorized functionalities. They also prohibit training/optimizing competing models. These clauses may conflict with AgentOS planning, tool selection, orchestration/review and a third-party hosted Gateway; obtain written authorization before any use. API keys must remain secret. | Official API documented; disabled in Gateway pending written clarification of agentic decision-making scope; model discovery also lacks an official GET /models endpoint |
| Meta AI consumer account | Not a Meta Model API key | Existing Meta Account signs into meta.ai and Meta apps; no public third-party OAuth grant verified for external Meta AI chat/usage | Facebook Login is a separate identity product and does not grant Meta AI model entitlement/history | Consumer-account model access not implemented; no cookie/session reuse |
| Meta Model API (Muse Spark and designated models) | Official developer API key exists | Meta/Managed Account is used for Model API account setup, not consumer Meta AI subscription OAuth | Model API requires billing and API key; Terms restrict key sharing and aggregator/API gateway/proxy access absent express written Meta authorization | Disabled in 聚合体 Gateway pending written authorization; PACC-G0-054/055 guard/test added |
| OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, xAI | Implemented | Not verified for this integration | Provider-specific alternatives must be verified from each Provider's official documentation | API Key only; other modes disabled |

### Important distinctions

1. **OpenAI API WIF is not consumer ChatGPT OAuth.** OpenAI's API WIF issues a short-lived access token backed by a project service account. Codex WIF is separately administered for a managed ChatGPT workspace and is not the normal OpenAI API auth path.
2. **Anthropic Claude.ai sign-in is not a third-party API credential.** Anthropic's published legal/compliance guidance says third-party developers must use API key or supported cloud-provider authentication and must not offer Claude.ai login or collect/store/intermediate Claude.ai credentials/session tokens.
3. **Google Gemini CLI Google-account OAuth is not an external Provider API grant.** It signs the user into Gemini Code Assist (including eligible Google AI Pro/Ultra plans) for the official Gemini CLI. Google's published Gemini CLI terms explicitly prohibit third-party software/tools/services from directly accessing the Gemini Code Assist backend using that OAuth. Do not copy, refresh, proxy or reuse those tokens in 聚合体. The Gemini Developer API uses API keys; Vertex AI is a separate Google Cloud API surface that supports ADC/user credentials or service accounts and requires the user's Cloud project, IAM permissions, region and billing. User ADC credentials belong in a user-controlled Local Runtime.
4. **Vertex AI is a separate API surface.** ADC can resolve user, service-account, or federated workload credentials, but Vertex project IAM, billing, endpoint and model enablement are not interchangeable with Gemini Developer API credentials.
5. **Dify credentials are not per-end-user ProviderAccounts by default.** Dify documentation says model-provider credentials are shared across the workspace and managed by workspace owners/admins. A Dify App API key authenticates a caller to a Dify app; it does not prove that the final Dify user owns the Provider model credential.

## Current code contract

- `GET /api/provider-accounts` exposes the non-secret `auth_capabilities` registry for the supported Providers.
- The current ProviderAccount create path defaults to `api_key` for supported providers. OpenAI SIWC, Google Gemini CLI OAuth, Google Vertex AI user ADC and Meta Model API have explicit pre-persistence guards: SIWC and user ADC require user-controlled Local Runtime; Gemini CLI OAuth is prohibited for third-party tools/services; Meta Model API remains denied until written aggregator authorization exists. Other unimplemented `auth_mode` values return `AUTH_MODE_NOT_IMPLEMENTED`.
- PACC-G0-050/051 cover baseline capability discovery and unsupported auth-mode rejection; PACC-G0-052/053 cover OpenAI SIWC separation and remote-storage denial; PACC-G0-054/055 cover Meta capability separation and written-authorization denial; PACC-G0-056/057 cover Google Gemini CLI OAuth prohibition and Vertex AI ADC Local-Runtime boundary.
- The registry is descriptive capability discovery, not proof that a not-yet-implemented flow has passed authentication or real Provider acceptance.

## Official sources

- OpenAI [API keys and service accounts](https://developers.openai.com/api/docs/guides/api-keys), [API workload identity federation](https://developers.openai.com/api/docs/guides/workload-identity-federation), [Codex workload identity federation](https://help.openai.com/en/articles/20001726-codex-workload-identity-federation).
- Anthropic [Claude API authentication](https://platform.claude.com/docs/en/manage-claude/authentication), [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation), [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).
- Google [Gemini Developer API quickstart](https://ai.google.dev/gemini-api/docs/get-started), [Gemini CLI authentication](https://github.com/google-gemini/gemini-cli/blob/main/docs/get-started/authentication.mdx), [Gemini CLI Terms of Service](https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/tos-privacy.md), [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials), [gcloud ADC login](https://cloud.google.com/sdk/gcloud/reference/auth/application-default/login).
- Dify [Model Providers](https://github.com/langgenius/dify-docs/blob/main/en/cloud/use-dify/workspace/model-providers.mdx).


## OpenAI SIWC — explicit implementation boundary (2026-12-06)

OpenAI ChatGPT consumer sign-in is a real official account connection path and must not be omitted merely because it is not a general OpenAI API Platform OAuth credential.

- **Identity-only:** OIDC + Authorization Code with PKCE; request only `openid profile email`. Verify issuer, audience/client ID, signature, nonce, expiry and state as required by the official flow. These scopes establish identity/account linking only; they do not grant API access or ChatGPT conversation access.
- **ChatGPT Plan Usage:** a separate, optional consent/scope set for eligible Responses API requests. It is not an API key, does not grant conversation history, and does not create general-purpose OpenAI API access. Open-source partner eligibility and selected private-client eligibility apply; usage limits remain those of the user's plan.
- **Runtime/storage:** persistent SIWC access/refresh tokens must remain local and under the user's control. For Plan Usage, requests must originate from that user's local runtime or a remote runtime controlled only by that user. The shared Cloudflare Worker/managed KV/DO ProviderAccount credential path is not an eligible token store or execution proxy.
- **No pooling:** never pool, transfer, resell, gift, share or rotate accounts to bypass limits; one user's subscription must never serve another user's work. Requests must arise from that user's activity or explicitly authorized automation, with express consent for background use.
- **Hosted product gate:** the open-source/local runtime guide does not automatically authorize a paid or remotely hosted SaaS integration. Obtain the applicable OpenAI approval/eligibility before offering Plan Usage in such a deployment.
- **Current 聚合体 status:** official capability documented; identity-only flow not implemented; Plan Usage local-runtime flow not implemented; remote Worker pre-persistence rejection guard and PACC-G0-052/053 tests are present in this G0 slice. This is not an acceptance claim.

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


## Expanded brand coverage and integration decision ledger (2026-12-06)

This section expands the discovery scope beyond the ten ProviderAccount adapters. It separates (a) model/API providers, (b) inference infrastructure, (c) aggregators, and (d) consumer AI applications. A platform is not counted as a distinct model brand merely because it routes another company's models.

### Decision labels

- **Implemented API-key adapter (code-level):** adapter and ProviderAccount/Gateway code exist in this branch; this does not prove a real user's key has been accepted or production traffic has passed.
- **Official API documented / not implemented:** provider documents an API credential and model invocation path, but 聚合体 has not implemented and accepted that adapter.
- **Official account OAuth documented / not implemented:** official user OAuth for the stated API surface is documented; it is not consumer subscription entitlement and is not yet implemented here.
- **Local identity/runtime path only:** the provider documents a local CLI/native sign-in or a user-controlled runtime path; do not export its session credential into the shared cloud gateway.
- **Terms/authorization gate:** do not enable until the provider's applicable terms or written approval permit the intended gateway/aggregator deployment.
- **Research pending:** official evidence is not yet sufficient; do not enable or count as a committed integration.

### Brand and platform coverage

| Brand / platform | Official API Key path | Official account / subscription path | Aggregation / runtime decision | 聚合体 code status |
|---|---|---|---|---|
| OpenAI API Platform | Yes; project API keys and service-account keys | API WIF is a separate workload identity path, not consumer ChatGPT OAuth | API Key path can use the user-owned ProviderAccount. WIF needs a distinct adapter and service identity model. | API Key adapter implemented; WIF not implemented |
| OpenAI ChatGPT / SIWC | Not applicable to ChatGPT subscription entitlement | SIWC OIDC/PKCE identity; optional Plan Usage grant is separate | Identity-only may link identity; Plan Usage must use eligible user-controlled runtime and local token storage. No shared Worker KV/DO token storage or pooled quota. Hosted product eligibility/approval must be established separately. | Identity and local Plan Usage not implemented; remote Worker guard implemented |
| Anthropic Claude API | Yes; Developer API key | WIF is organization service-account identity; App Attest is native-app-specific; Claude CLI sign-in is local CLI authentication | Claude.ai consumer subscription/session reuse by third-party apps is not an allowed substitute for Developer API access. Keep local CLI credentials local. | Developer API-key adapter implemented; WIF/App Attest not implemented |
| Google Gemini Developer API | Yes; AI Studio project API key | No verified third-party OAuth for Developer API. Google Account login in Gemini CLI is for Gemini Code Assist and is explicitly not reusable by third-party software/tools/services | Vertex AI supports ADC/user credentials, service accounts and Google Cloud API keys as separate auth choices; Cloud project/IAM/billing apply. Keep user ADC on Local Runtime. | Developer API Key adapter implemented; Gemini CLI OAuth prohibited for third parties; Vertex ADC not implemented |
| Google Vertex AI | Uses Google Cloud IAM / ADC credentials rather than Gemini AI Studio API key | User ADC, service accounts, Workforce/Workload Identity Federation are separate Google Cloud identity flows | Separate Vertex project, IAM, region, billing and model enablement. Do not treat it as Gemini Developer API OAuth. | Not implemented in this ProviderAccount slice |
| DeepSeek | Yes; Bearer API key; OpenAI/Anthropic-compatible API formats documented | No consumer subscription OAuth verified for API invocation | API key path is straightforward; model capabilities and reasoning/media extensions still require per-model adapter tests. | API-key adapter implemented |
| Mistral AI | Yes; Studio API key | No end-user subscription OAuth for API use verified in this review | Developer API key and billing entitlement; do not infer Mistral consumer product entitlement. | API-key adapter implemented |
| xAI / Grok API | Yes; Bearer API key for Responses API | No consumer Grok subscription OAuth for external API use verified in this review | API key path is documented; Responses/tool semantics need native adapter conformance, not just OpenAI compatibility assumptions. | API-key adapter implemented |
| GroqCloud | Yes; project API key | No consumer subscription OAuth for model inference verified | Inference-provider platform, not the owner of every hosted model. Preserve model-owner metadata and provider-specific rate limits. | API-key adapter implemented |
| NVIDIA NIM / inference | Yes; hosted inference credentials and NGC credentials are distinct | NGC account authentication is not equivalent to a universal model entitlement | Separate hosted NIM inference from self-hosted NIM artifact downloads. Validate exact endpoint, key type, model access and license. | API-key adapter implemented for current configured NIM surface; per-model entitlement still required |
| OpenRouter | Yes; OpenRouter API key | Not a first-party model-brand subscription path | Treat as a model aggregator/router, not as an independent model family. Its upstream model/provider terms and user billing remain relevant. | API-key adapter implemented; count separately as aggregator, not model brand |
| Alibaba Cloud Model Studio / Qwen | Yes; DashScope API key; region/workspace-specific endpoints and key domains | No general consumer Qwen subscription OAuth for DashScope API invocation verified | Region/Workspace key binding applies. Terms permit building applications and providing services, but prohibit resale of the service/platform models without written permission; distinguish a user's own-key personal integration from a commercial shared gateway/resale. Coding Plan / Token Plan keys are distinct from pay-as-you-go keys. | Official API documented; adapter not implemented; hosted resale/aggregation scope requires written confirmation |
| Cohere | Yes; Cohere Platform API key | No consumer subscription OAuth for model API verified | Published Cohere Terms of Use (last updated 2022-09-07) apply to the Cohere Solution including API and prohibit making it available for timesharing/service-bureau use or commercial exploitation without prior written permission. A separate/current Subscription Agreement may govern or override; obtain the applicable enterprise/API contract and written confirmation before a shared multi-tenant hosted Gateway. Model Vault, private deployments and cloud marketplaces are distinct surfaces. | API documented; adapter not implemented; shared hosted Gateway is terms-gated pending current contract/written permission |
| MiniMax | Yes; Open Platform API key | Token Plan / Coding Plan subscription keys exist and can be used with designated third-party developer tools per product documentation | Standard pay-as-you-go API key and Token Plan subscription key are distinct. Published Open Platform terms restrict sublicensing/distributing services and access keys absent express permission; Paid Services terms limit use of entitlements to the purchasing account and prohibit lending/renting/transferring without written consent. Do not infer that DIY support for named tools authorizes a shared multi-tenant hosted Gateway; obtain written confirmation for that deployment model. | Official API and plan-key surfaces documented; adapter not implemented; hosted shared Gateway/plan-key use gated |
| Meta AI consumer | Not a Meta Model API key | Meta Account signs into consumer Meta AI; no public third-party model OAuth grant verified | No password collection, cookie/session scraping or consumer entitlement proxy. | Not implemented; unsupported absent official grant |
| Meta Model API | Official developer API key exists | Meta/Managed Account is used for developer product setup, not consumer Meta AI subscription OAuth | Meta Terms restrict aggregator/API gateway/proxy offerings absent express written authorization. Keep disabled until written authorization explicitly covers this product architecture. | Explicitly denied by server before credential persistence; PACC-G0-054/055 |
| Perplexity Sonar / Agent API | Official API Terms and API surfaces documented | Perplexity Pro/consumer subscription is separate from API contract | API Terms permit API use only to submit input/receive and display output within Customer Applications; licence is non-sublicensable/non-transferable. Authorized User accounts may not be made accessible to third parties; API keys are Perplexity Confidential Information. End users of Customer Applications are included where applicable, but a hosted BYOK gateway storing end-user keys needs written clarification. | Not implemented; hosted multi-tenant BYOK remains terms-gated pending written clarification |
| Together AI Inference API | Official API and ToS documented | Consumer product entitlements are separate from API access | ToS (updated 2026-05-19) prohibits using the Service to develop a product/service competitive with Together, and prohibits transferring, distributing, reselling, leasing, licensing or offering the Service standalone; API keys are personal/non-transferable. A hosted multi-provider AgentOS/Gateway and server-side BYOK custody may fall within these restrictions. | Not implemented; keep hosted Gateway disabled pending express written permission |
| Fireworks AI Inference API | Official API and ToS documented | Consumer account/subscription access must not be treated as API entitlement | Published ToS limits access to personal use or internal business purposes, API keys are personal/non-transferable, and transfer/sublicensing/resale of the Service is restricted. Hosted multi-tenant BYOK/Gateway use requires applicable enterprise terms or written permission. | Not implemented; hosted Gateway disabled pending contract/permission review |
| Cerebras Inference | Yes; official Cerebras Cloud API key | No consumer subscription OAuth verified | Official Terms grant the right to integrate APIs in customer applications and allow end users to access the integration with a valid API key; API keys are non-transferable and cannot be bought/sold/transferred; the API docs recommend secure server-side key management. Keep each user's key owner-scoped and encrypted; third-party model licenses still apply. | API-Key adapter implemented in PR #721; no live account acceptance yet |
| Z.ai / GLM Developer API | Yes; Standard API Key; `https://api.z.ai/api/paas/v4` | Consumer Z.ai chat login and GLM Coding Plan are separate; standard API key uses resource package/prepaid balance | Additional API Terms permit customer-app/downstream-system integration for End Users, subject to end-user agreements, account management, monitoring, content safeguards, model disclosures, and API-key secrecy. They also broadly prohibit using Z.ai for decision-making activities, beyond the separately enumerated high-risk decision uses; this may conflict with AgentOS planning, routing and review roles. Do not use GLM outputs to train or improve competing models. Coding Plan keys/endpoints are distinct. | Disabled in Gateway pending written clarification of agentic decision-making scope; official OpenAPI has no GET /models operation |
| Moonshot AI / Kimi OpenPlatform | Yes; official MOONSHOT_API_KEY and OpenAI-compatible API | Kimi OpenPlatform API account is distinct from consumer Kimi web/app subscription and Kimi Code managed service; no consumer subscription OAuth grant verified | Public Terms grant API integration within customer applications and access to end users, but prohibit sharing account credentials and buying/selling/transferring API keys; clause 3.2(5) restricts applications with potential competitive possibilities to Moonshot services without authorization. As 聚合体 is a multi-provider AgentOS/Gateway, the scope is ambiguous; obtain written confirmation before hosted Gateway enablement. Official international endpoint is https://api.moonshot.ai/v1. | API documented; adapter not implemented; hosted Gateway terms gate pending written clarification |

### What the current numbers actually mean

- **Ten API-key adapter entries** are present in the PR #721 implementation slice: OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, NVIDIA, DeepSeek, Mistral, xAI and Cerebras. This is a code inventory, not ten real-account acceptance results.
- OpenRouter is an aggregator; Groq, NVIDIA and Cerebras are inference infrastructure/platforms. Do not report the ten entries as ten distinct first-party model-owning brands.
- Alibaba Cloud Model Studio/Qwen, Cohere and MiniMax are the next evidence-backed API candidates in this review. Their API-key paths are documented, but no 聚合体 adapter or real-account acceptance is claimed.
- Perplexity, Together AI and Fireworks AI now have official API terms evidence but remain disabled for hosted multi-tenant BYOK: Perplexity's Customer Application grant is non-sublicensable/non-transferable and restricts Authorized User accounts/key access to third parties; Together prohibits competitive products and service resale/transfer; Fireworks limits use to personal/internal business and restricts API-key transfer/service resale. Moonshot/Kimi explicitly permits integration into Customer Applications and End Users, but its terms prohibit competitive applications and API-key transfer; hosted BYOK custody requires written clarification. Z.ai/GLM's broad decision-making prohibition may conflict with AgentOS roles; keep it disabled pending written clarification.
- Official consumer login, official API authentication, subscription-plan keys and workload/service identities are separate authorization planes. Never infer one from another.
- A brand becomes **end-to-end accepted** only after: provider-specific authentication; verified account ownership; model discovery; real model request; capability conformance; quota/error handling; refresh/revoke where applicable; cross-user isolation; audit evidence; and permitted deployment/terms review. Mock tests and a green L1/L3 alone do not satisfy this gate.

### Official evidence reviewed in this expansion

- OpenAI API keys/service accounts: https://developers.openai.com/api/docs/guides/api-keys
- OpenAI API quickstart: https://developers.openai.com/api/docs/quickstart
- Anthropic API authentication: https://platform.claude.com/docs/en/manage-claude/authentication
- Anthropic Developer API key: https://platform.claude.com/docs/en/get-api-key
- Google Gemini API quickstart: https://ai.google.dev/gemini-api/docs/get-started
- DeepSeek API authentication and first request: https://api-docs.deepseek.com/api/deepseek-api/ and https://api-docs.deepseek.com/
- Mistral API key quickstart: https://docs.mistral.ai/getting-started/quickstarts/studio/activate-and-generate-api-key
- xAI Responses API: https://docs.x.ai/developers/rest-api-reference/inference/responses
- Groq quickstart and API reference: https://console.groq.com/docs/quickstart and https://console.groq.com/docs/api-reference
- NVIDIA NIM API reference and configuration: https://docs.nvidia.com/nim/large-language-models/latest/api-reference.html and https://docs.nvidia.com/nim/large-language-models/get-started/configuration
- Cerebras Inference API key, chat completion, model listing and compatibility: https://inference-docs.cerebras.ai/quickstart, https://inference-docs.cerebras.ai/api-reference/authentication, https://inference-docs.cerebras.ai/api-reference/models/list-models, https://inference-docs.cerebras.ai/api-reference/chat-completions, https://inference-docs.cerebras.ai/resources/openai. Terms of Service (effective 2024-08-27): https://www.cerebras.ai/terms-of-service (allows API integration within customer applications for end users with a valid API key; keys are non-transferable; third-party model terms apply).
- Z.ai / GLM Developer API: official Quick Start (Standard API Key and OpenAI-compatible endpoint) https://docs.z.ai/guides/overview/quick-start; Chat Completion reference https://docs.z.ai/api-reference/llm/chat-completion; official OpenAPI https://docs.z.ai/openapi.json; Terms of Use and Additional API Services Terms (last updated 2026-04-14) https://chat.z.ai/legal-agreement/terms-of-service; separate API-key management notice listed in https://docs.z.ai/llms.txt.
- Alibaba Cloud Model Studio API key, regional endpoints and temporary keys: https://help.aliyun.com/en/model-studio/get-api-key, https://help.aliyun.com/en/model-studio/base-url, https://help.aliyun.com/en/model-studio/application-obtain-temporary-authentication-token. Service-specific terms: https://help.aliyun.com/en/model-studio/bailian-service-notes; Model Studio Service Agreement (effective 2026-07-19): https://terms.alicdn.com/legal-agreement/terms/common_platform_service/20230728213935489/20230728213935489.html (notably application/service-provider obligations and the written-permission restriction on resale).
- Cohere API authentication and platform options: https://docs.cohere.com/reference/about and https://docs.cohere.com/v1/docs/get-started-installation. Published Terms of Use (last updated 2022-09-07): https://cohere.com/terms-of-use (prohibits timesharing/service-bureau availability absent prior written permission; verify the current governing Subscription Agreement before deployment).
- MiniMax API and Token Plan separation: https://platform.minimax.io/protocol/paid-agreement, https://platform.minimax.io/protocol/terms-of-service, and https://platform.minimax.io/subscribe/token-plan?tab=api-enterprise (published terms restrict sublicensing/distribution of services and keys; paid entitlements are account-bound absent written consent).
- Moonshot AI / Kimi OpenPlatform: official Quickstart and API Key handling https://platform.kimi.ai/docs/get-your-api-key, OpenAPI specification https://platform.kimi.ai/docs/openapi.json, and Terms of Service https://moonshot-ai.gitbook.io/moonshot-ai/terms-and-agreement/terms-of-service-for-kimi-openplatform. The public Terms page does not clearly expose a current revision date in this review; obtain the current governing agreement/order form before hosted multi-tenant enablement.
- Meta Model API terms and AUP: https://dev.meta.ai/legal/terms-of-service and https://dev.meta.ai/legal/acceptable-use-policy

### Next implementation sequence

1. Preserve the ten API-key adapters; do not widen the runtime allowlist just because a brand appears in this discovery matrix.
2. Obtain/verify current governing contracts and written permission/confirmation for the intended hosted multi-tenant Gateway model for Alibaba Cloud Model Studio/Qwen, Cohere and MiniMax. For Cohere, confirm whether a current API/enterprise Subscription Agreement supersedes the located 2022 public Terms of Use; for Alibaba and MiniMax, confirm whether the planned account-owned integration is permitted and whether it is considered resale/sublicensing.
3. Only after the terms gate is resolved, select one candidate for a separate implementation slice; add an explicit provider adapter, model-list verification, request/response conformance and negative tests before enabling it.
4. Do not implement Google Gemini CLI OAuth in 聚合体: Google's terms prohibit third-party reuse. If expanding Google beyond the existing Gemini Developer API Key adapter, evaluate a separate Vertex AI adapter using user-owned Google Cloud API keys or a user-controlled Local Runtime with ADC; do not imply this grants Google AI Pro/Ultra consumer subscription quota.
5. Keep OpenAI SIWC on a user-controlled Local Runtime track; keep Meta Model API denied pending written authorization.


### Additional terms review — hosted multi-tenant Gateway gate (2026-12-06)

A documented API key does not itself establish permission for a shared hosted aggregator. The following terms findings narrow the candidate status:

- **Alibaba Cloud Model Studio/Qwen:** the Model Studio Service Agreement (effective 2026-07-19) expressly contemplates users developing applications and providing services, but also prohibits reselling the service/platform models without written permission. The service-specific terms discuss external third-party tools and make clear those tools are not Alibaba agents/partners by default. Therefore a user-controlled app integration may be feasible, but a commercial shared Gateway must be assessed against the resale restriction and obtain written confirmation if its business model constitutes resale. Also honor regional endpoint/key separation, workspace permissions and third-party model licenses.
- **Cohere:** the currently located public Terms of Use are dated 2022-09-07 and apply to the Cohere Solution including the API. They prohibit making the solution available for timesharing/service-bureau use or commercial exploitation without prior written permission. Because a newer enterprise/API Subscription Agreement may override the general Terms, the exact applicable contract must be obtained. Until written confirmation or an applicable agreement explicitly permits the intended multi-tenant hosted Gateway, do not enable Cohere in that deployment mode.
- **MiniMax:** public Open Platform Terms and Paid Services Agreement restrict sublicensing/distribution of service/access keys and prohibit lending, renting or transferring paid account entitlements without written consent. The Token Plan page lists supported third-party developer tools, but that does not automatically authorize a third-party hosted multi-tenant Gateway. Keep pay-as-you-go API key and subscription-plan key separate; obtain written confirmation for shared hosted use.
- **Decision:** all three remain API-documented candidates, not enabled integrations. The next step is not to write provider code yet; it is to confirm the intended product deployment model with the relevant provider contract/support channel and obtain written permission where the terms require it. A user-controlled local runtime using the user's own credentials may be a separate, narrower deployment path, but must be evaluated against the same applicable terms and must not be treated as automatically approved.



### Google Gemini authorization correction — supersedes earlier OAuth classification (2026-12-06)

An earlier matrix entry incorrectly classified Google Gemini as having a documented third-party OAuth authorization-code flow for the Gemini Developer API. The cited "Gemini OAuth" authorization page belonged to Gemini (the cryptocurrency exchange), not Google Gemini AI. That evidence is invalid for this Provider.

Verified Google-specific boundary:
- Gemini Developer API: the official quickstart instructs developers to obtain an AI Studio API key. This is the existing supported Google API-Key adapter path.
- Gemini CLI Google-account login: signs users into Gemini Code Assist, including eligible Google AI Pro/Ultra users. Google's own Gemini CLI terms state that directly accessing the services powering Gemini CLI (including Gemini Code Assist) using third-party software/tools/services, with the explicit example of using OpenClaw with Gemini CLI OAuth, violates applicable terms and may lead to account suspension/termination. 聚合体 must not collect, reuse, refresh, proxy or intermediately invoke those tokens.
- Vertex AI GenAI API: a separate Google Cloud service. Official Gemini CLI documentation supports ADC via `gcloud auth application-default login`, service-account credentials, and a Google Cloud API key. ADC user credentials are appropriate for a user-controlled Local Runtime; service accounts/workload identity are a distinct Cloud principal. Vertex AI usage is tied to the user's Google Cloud project/IAM/region/billing and is not Google AI Pro/Ultra consumer subscription quota.

Code disposition:
- `google.gemini_developer_api_oauth` is `not_available_for_general_api`.
- `google.gemini_cli_google_account_login` is `prohibited_for_third_party_apps`.
- `google.vertex_ai_adc` remains `official_documented_not_implemented` and Local-Runtime-only for user ADC.
- Worker rejects `auth_mode=google_gemini_cli_oauth` before ProviderAccount metadata/credential persistence.
- Worker rejects `auth_mode=google_vertex_ai_adc` until the user-controlled Local Runtime transport exists.
- Existing Gemini Developer API Key support is unchanged.

Official sources:
- Gemini CLI Google-account login and Vertex AI authentication options: https://github.com/google-gemini/gemini-cli/blob/main/docs/get-started/authentication.mdx
- Gemini CLI Terms of Service and explicit third-party OAuth prohibition: https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/tos-privacy.md
- Gemini Developer API quickstart and API-key requirement: https://ai.google.dev/gemini-api/docs/get-started
- Google Cloud ADC user credential flow: https://cloud.google.com/docs/authentication/application-default-credentials and https://cloud.google.com/sdk/gcloud/reference/auth/application-default/login


### Cerebras Inference BYOK integration — implementation slice (2026-12-06)

Cerebras is an inference platform, not a distinct model-owning brand. Its official API provides a separate user-owned API Key surface:
- Official docs use `Authorization: Bearer CEREBRAS_API_KEY`, `https://api.cerebras.ai/v1/models` for model discovery and `/v1/chat/completions` for inference.
- Official API docs explicitly recommend keeping keys server-side using secure key management, and not placing them in client-side code.
- Cerebras Terms (effective 2024-08-27) grant a limited license to use APIs to develop/support applications and distribute or allow access to the API integration within those applications to end users, provided a valid API key is used. The same terms prohibit buying/selling/transferring API keys and make the license non-transferable/non-sublicensable. Third-party model terms continue to apply.
- 聚合体 stores each user's Cerebras key encrypted and owner-scoped, uses it only for that user's account calls, and does not expose or transfer the key to other users. This maps to the documented server-side application-integration model; it does not authorize key sharing, pooled credentials, resale of keys, or bypass of per-account limits.
- PR #721 adds `cerebras` to the explicit API-Key allowlist, `/models` verification adapter and OpenAI-compatible chat-completions endpoint. The mobile account selector exposes Cerebras Inference.
- PACC-G0-058 covers model discovery, bearer auth, encrypted owner-scoped storage, official chat endpoint and audit. PACC-G0-059 covers cross-user isolation.
- **Status:** code added; real Cerebras account/credential and real model call have not been performed. Actions verification is tracked in the exact-SHA acceptance record. Model-specific licenses must be checked before using any hosted third-party model beyond the provider's general API permission.


### Cerebras Gateway protocol and feature boundary — exact-SHA evidence

- The Cerebras Chat Completions API documents `max_completion_tokens`; PR #721 sends this parameter specifically for Cerebras rather than the generic `max_tokens`. Official reference: https://inference-docs.cerebras.ai/api-reference/chat-completions.
- The current ProviderAccount Gateway surface implements text chat and model discovery only. Although the provider API itself supports function tools, streaming and image inputs on selected models, this adapter does not yet expose function calling, streaming or multimodal payloads. Do not mark those capabilities as supported.
- Code/test SHA `d8113260b183fe43573f3938761bff5620e5b7d0`; Actions Run [47577424628](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47577424628): L1 915/915 PASS (including PACC-G0-050/056/057/058/059 and PACC-UI-010), L2 NOT REQUIRED, L3 PASS, L4 SKIPPED, installation freeze SUCCESS. L3 verified disposable GitHub refs were cleaned and main SHA remained unchanged.
- This is code/mock acceptance only. No real Cerebras account, key or live model request was used. Overall ProviderAccount G0 remains OPEN.


### Moonshot AI / Kimi OpenPlatform — official API documented, hosted Gateway terms gate (2026-12-06)

Verified from the official Kimi API Platform:
- API Key creation is the documented authentication method; the quickstart uses `MOONSHOT_API_KEY`, Bearer authentication, and `https://api.moonshot.ai/v1`.
- The official OpenAPI specification documents `GET /v1/models`, Chat Completions, `max_completion_tokens` (with `max_tokens` deprecated), tool schemas, streaming and multimodal message parts.
- The Kimi OpenPlatform Terms grant a license to integrate APIs into Customer Applications and offer those applications to End Users. The same Terms prohibit sharing account credentials, and prohibit buying/selling/transferring API keys.
- The same Terms section 3.2(5) restricts developing/serving applications, products or services with potential competitive possibilities to Moonshot services without authorization. This broad clause creates an unresolved question for 聚合体's multi-provider AgentOS/Model Gateway architecture.
- **Decision:** keep Moonshot unimplemented/disabled for the shared hosted Gateway until Moonshot confirms in writing that this exact user-owned BYOK + multi-provider AgentOS application model is permitted. Do not treat the API-integration grant as overriding the competitive-products restriction. Verify the current governing Terms/Order Form and region-specific endpoint/key rules before coding.
- The consumer Kimi web/app subscription and Kimi Code managed service are distinct from the OpenPlatform API Key. Do not reuse consumer cookies, app sessions or coding-plan OAuth as a general API credential.


### Z.ai / GLM Developer API — documented app integration; adapter design gate (2026-12-06)

Official-source findings:
- The Standard API Key is the documented general Developer API credential. Quick Start uses `https://api.z.ai/api/paas/v4/chat/completions`, Bearer authentication, and OpenAI-compatible request shape.
- The Terms of Use (last updated 2026-04-14) and Additional Terms for API Services expressly grant developers the right to integrate the API into their applications or develop downstream systems/functions for End Users. The developer must establish agreements with End Users and provide user management, data security, monitoring, warnings and emergency disposal, accurate model disclosures, and content review/safety mechanisms.
- API keys must be kept secure, not shared or publicly disclosed, and not exposed in browser/client-side code. The Additional Terms restrict using GLM models/outputs to develop, train, label, fine-tune, optimize or iterate external models, except authorized specific business scenarios; use to develop/optimize models that compete with Z.ai is prohibited. In addition, the Additional Terms prohibit 'any employment of Z.ai for decision-making activities', while separately prohibiting high-risk regulated decision uses. The broader clause may cover AgentOS planning, routing, tool choice, executor/reviewer verdicts and other autonomous agent decisions; do not assume the downstream-app integration grant overrides this use restriction.
- The GLM Coding Plan is a separate subscription entitlement and uses separate keys/endpoints from the Standard API Key. Coding Plan endpoints are for coding scenarios and are not interchangeable with the general balance/resource-package API. Do not route consumer Z.ai chat login or Coding Plan entitlements into the general API Key adapter.
- Engineering gap: the official OpenAPI currently documents chat completion and other service endpoints but does not publish a `GET /models` operation. The existing ProviderAccount verification flow expects model-list discovery. Do not assume an undocumented `/models` endpoint or silently charge the user during verification. A provider-specific, clearly disclosed test-call/manual model selection strategy must be designed before implementation.
- **Decision:** Z.ai/GLM is a documented downstream-integration candidate, not an enabled Provider. Keep it disabled until (1) Z.ai gives written clarification that the intended AgentOS use—including planning, orchestration, tool selection and review—does not violate its decision-making restriction or expressly authorizes it; (2) the model verification/discovery contract is resolved without surprise billing; and (3) End User agreements, model disclosures, monitoring and emergency response obligations are covered.


### Z.ai AgentOS decision-making terms gate — implementation held (2026-12-06)

A second, more restrictive clause was identified in the official Additional Terms for API Services: alongside the separately listed high-risk decision restrictions, the terms prohibit **any employment of Z.ai for decision-making activities**. The terms do not define this phrase narrowly. For 聚合体, that ambiguity is material because AgentOS may ask a Provider model to plan tasks, choose tools, direct executors, review outputs, or recommend actions. The downstream-application integration grant does not clearly override this use restriction.

**Disposition:** do not enable Z.ai as a ProviderAccount or AI Team participant yet. Obtain written authorization from Z.ai that specifically covers use through the third-party-operated 聚合体 Gateway and model-generated planning, agent orchestration, tool selection and review in a multi-agent application. Until then, keep Z.ai out of the Provider allowlist and model routing. Do not infer permission from its API integration clause alone.

The official OpenAPI also does not declare a `GET /models` operation. A chat-probe verification would consume real usage and may incur charges; any future implementation must disclose that clearly and require explicit user confirmation. Coding Plan credentials/endpoints remain separate and are not eligible for the Standard API adapter.

Sources: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional Terms for API Services, §1(f)(iv)); https://docs.z.ai/openapi.json (official API schema); https://docs.z.ai/llms.txt (official API docs index).


### Additional direct-provider terms review — Perplexity, Together AI, Fireworks AI and Moonshot/Kimi (2026-12-06)

**Perplexity Sonar / Agent API**
- API Terms (last updated 2026-01-23) grant a non-exclusive, non-sublicensable and non-transferable right to use API Services/keys solely to submit input, receive output and display it within the Customer's own Customer Applications. The agreement defines Customer Applications as software integrated with the API. It also says Authorized User accounts must not be made accessible to third parties and API keys are Perplexity Confidential Information; end users of Customer Applications are included in Customer where applicable.
- This is a genuine application-integration grant, but does not clearly settle a hosted multi-tenant BYOK architecture where each end user's key is stored and used by a third-party operated Gateway. Keep disabled until Perplexity confirms in writing that the planned account custody, proxying, end-user tenancy and AgentOS workflow are permitted.
- Sources: https://www.perplexity.ai/en-GB/hub/legal/perplexity-api-terms-of-service ; API overview/docs https://docs.perplexity.ai/

**Together AI**
- ToS updated 2026-05-19 prohibit using the Service to develop a product/service competitive with Together, and prohibit transfer, distribution, resale, lease, license or standalone offering of the Service. API keys are personal/non-transferable. Together Support says users may share keys with trusted services, but that support article does not override the ToS restrictions on service use/transfer.
- A multi-provider AI AgentOS/Gateway could be viewed as a competing product or service redistribution. Do not enable hosted Gateway use without express written permission or an applicable enterprise agreement.
- Sources: https://www.together.ai/terms-of-service ; https://support.together.ai/articles/1543960690-can-i-share-publish-my-api-key

**Fireworks AI**
- Published Terms limit use to personal or internal business purposes, state API keys are personal/non-transferable, and restrict transfer/sublicensing/resale/distribution of the Service. That does not clearly authorize a third-party multi-tenant SaaS gateway using user-supplied keys.
- Keep disabled until current enterprise terms or written permission explicitly cover hosted BYOK and downstream end users.
- Sources: https://fireworks.ai/terms-of-service ; https://gofireworks.org/legal/terms

**Moonshot AI / Kimi OpenPlatform**
- Official OpenPlatform Terms grant a non-exclusive licence to integrate APIs into Customer Applications and offer those apps to End Users. However, the same Terms prohibit applications/products/services with potential competitive possibilities with Moonshot services without authorization; prohibit copying, transferring, renting, lending, selling or sublicensing/relicensing the Services; and prohibit buying, selling or transferring API keys to/from/with a third party.
- Kimi OpenPlatform API, Kimi Code and Kimi Membership are separate products with non-interchangeable keys/balances. Official Kimi API troubleshooting confirms region-specific accounts/keys and `GET /v1/models` for the authenticated API key.
- The Customer Application grant is positive evidence for ordinary application integration, but a hosted multi-tenant BYOK aggregator may be interpreted as a competing AI platform and involves third-party key custody. Obtain written clarification covering hosted Gateway custody, end users, AgentOS orchestration and the competitive-products clause before implementation.
- Sources: https://moonshot-ai.gitbook.io/moonshot-ai/terms-and-agreement/terms-of-service-for-kimi-openplatform ; https://www.kimi.ai/help/kimi-api/api-troubleshooting ; model-list docs: https://platform.kimi.ai/docs/api/list-models

**Decision:** these four providers are now researched, not enabled. Do not add adapter/allowlist entries until the hosted BYOK/AgentOS use case is contractually confirmed. API compatibility or a documented API key does not establish permission to transfer credentials or resell/redistribute model access.


### Z.ai additional third-party-system restriction — implementation gate (2026-12-06)

A full read of the official Terms (last updated 2026-04-14) clarifies an additional restriction beyond the broad decision-making clause. Additional API Terms §1(f)(x) prohibit access to or use of Z.ai software/services through unauthorized third-party software, plugins, add-ons or systems, while §1(a) allows integration into the developer's own applications/downstream systems. The terms do not clearly state whether a third-party-operated hosted AgentOS/Gateway is an authorized integration or an unauthorized third-party system. The same section §1(f)(iv) prohibits any use for decision-making activities.

**Disposition remains fail-closed:** obtain explicit written Z.ai authorization covering (a) the hosted third-party Gateway, (b) each end user's own API key/account, and (c) AgentOS planning, tool selection, orchestration and review. Until then, no Z.ai provider code, UI or model route is enabled.

Source: https://chat.z.ai/legal-agreement/terms-of-service (Terms last updated 2026-04-14; Additional Terms for API Services §1(a), §1(f)(iv), §1(f)(x), §1(f)(xii)).


### Google Vertex AI API-key nuance — 2026-12-06

Do not treat every Google API-key example as a production-ready hosted Gateway credential:
- **Vertex AI Express Mode API key:** Google marks Express Mode as Preview and subject to Pre-GA terms. Its simplified key is for rapid onboarding/prototyping; new accounts receive a time-limited free tier, and paid usage is billed through the linked Cloud billing account. Express endpoints are projectless and do not provide customer-accessible Data Access audit logs. Do not make this the production path for 聚合体.
- **Standard Google Cloud API key:** a standard key does not identify a principal. Google Cloud docs say a key bound to a service account (an authorization key) is needed where Vertex AI requires IAM principal identity; these keys are Preview and Google's production recommendation is ADC. A service-account-bound key is a cloud workload principal, not the user's consumer Google AI subscription.
- **Production disposition:** keep user ADC in user-controlled Local Runtime; treat service account/WIF as a distinct cloud identity that requires explicit user/org administration and audit attribution. Do not silently convert Google AI Pro/Ultra consumer subscription access into Vertex AI billing.

Official sources: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview (Preview/Pre-GA, endpoint/key behavior); https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/api-keys (API key for testing, ADC for production); https://docs.cloud.google.com/docs/authentication/api-keys (standard vs authorization keys); https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/tos-privacy.md (supported auth surfaces).


## Local Runtime implementation progress — 2026-12-06

PR #951 adds `LocalProviderTokenVault`, a local AES-256-GCM encrypted token-storage primitive with a mandatory trusted-principal resolver and versioned secure-key-provider interface. It can store OAuth access, refresh and OIDC ID tokens locally and rejects browser cookies/arbitrary session state. The Worker still rejects SIWC and Vertex user ADC before remote credential persistence.

**Do not change the Provider capability statuses above to implemented.** The vault is not a running Local Runtime and does not implement any Provider authentication flow. OS keychain integration, local session authentication, stable host identity, SIWC OIDC/PKCE and ID-token validation, refresh/revocation, Responses API transport, Vertex ADC transport, authenticated AgentOS task bridge, replay protection, cancellation and real Provider acceptance remain open. See `runtime/local/README.md` and PR #951.
