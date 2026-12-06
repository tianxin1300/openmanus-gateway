# Provider Account 双接入架构基准

- 版本：2026-12-06
- 状态：产品/架构基准；不代表所有接入模式已经实现或验收
- 适用范围：Provider Account、AuthGrant、Credential Store、Model Gateway、AgentOS、AI Team、Workbench 及其审计/验收文档

## 1. 产品定义

聚合体允许用户连接自己有权使用的不同 AI Provider 账户，并由聚合体 AgentOS 统一组织这些官方模型协作完成复杂任务。聚合体是协作与治理环境，不是模型供应商，不替用户创造 Provider 权益，也不把某一种认证方式规定为唯一入口。

**官方账户授权与用户自有 API Key 是并行、可独立使用的两种账户接入方式。** 用户可以只使用其中一种，也可以在同一 Provider 下连接多个账户/凭据；是否可用由 Provider 官方协议、账户权限、凭据状态、模型能力、额度和策略共同决定。

## 2. 两种并行接入方式

| 接入路径 | 用户提供/完成 | 聚合体负责 | 关键边界 |
|---|---|---|---|
| 官方账户授权 | 在 Provider 官方授权流程中登录并同意授权；仅采用该 Provider 文档明确支持的 OAuth 或其他官方授权协议 | 完成授权回调/设备流程、state/PKCE（适用时）、令牌交换、加密存储、刷新/过期、scope 校验、撤销和账户绑定 | 不假设所有 Provider 都支持 OAuth；不得模拟网页登录、抓取 Cookie/session、复用非公开 CLI 凭据或绕过访问控制 |
| 用户自有 API Key | 提供自己持有且有权使用的 Provider 官方 API Key | 安全录入、强制加密、账户归属、验证、轮换、撤销、调用绑定和审计 | Key 的实际权限/额度以 Provider 为准；不能仅凭保存或 models-list 成功就宣称所有模型/操作权限已验证 |

两条路径不是“新 OAuth 替代旧 API Key”，也不是“API Key 是唯一正式方式”。它们是同一账户接入体系的不同认证适配器。一个用户可连接多个品牌、同品牌多个账户；不同账户的授权、凭据、额度和调用记录必须保持隔离。

## 3. 统一对象模型与隔离

- **Provider**：AI 品牌/服务提供方及其官方 API/授权能力目录。
- **ProviderAccount**：一个聚合体用户绑定的某 Provider 账户。归属只能由已认证服务端身份确定，不能由请求体 user_id/tenant_id/account_id 覆盖。
- **AuthAdapter**：Provider 专属认证适配器；负责协议流程和认证状态，不把各家差异伪装成通用 OAuth。
- **AuthGrant**：聚合体可证明的授权记录。必须记录 grant 来源（官方 OAuth/Provider 原生授权/用户 API Key 本地授权）、scope 证据、有效期、状态、撤销时间和能力验证证据。API Key 场景下，不能伪称 Provider 已返回 OAuth grant 或已 introspect key scopes。
- **CredentialRef**：秘密凭据在加密凭据库中的非秘密引用。Token/API Key 不得进入普通数据库、事件、日志、模型上下文或审计正文。
- **Model / Capability**：在当前 ProviderAccount、认证路径、scope/权限、模型状态和额度约束下实际可调用的模型与操作能力。
- **Model Gateway**：统一校验身份、账户归属、凭据有效性、模型能力、预算/额度和策略，再调用 Provider 官方接口。
- **AgentOS**：理解任务、规划、分工、选择可用 ProviderAccount/Model、调度工具、交叉验证、修复和交付；它不替代 Provider 身份认证，也不凭空扩大账户权限。

认证方式、Provider 账户、授权来源、CredentialRef、scope/权限证据、模型能力、额度与调用结果要分开建模。不同 auth_mode 的凭据不能互相冒充或静默降级；失败回退只允许在同一用户授权主体和策略明确允许的账户集合内进行。

## 4. 认证方式与 Provider 能力登记

推荐以显式的 Provider capability/auth registry 描述每个 Provider，而不是全局假设：

- `api_key`：仅当 Provider 官方 API 文档支持该凭据方式时启用。
- `official_account`：作为官方账户授权能力族；每个 Provider 必须进一步声明准确协议，例如 OAuth authorization code + PKCE、device authorization 或该 Provider 官方公开的其他流程。未有官方依据的协议必须标记 unsupported。
- `unsupported`：当前没有已核实、允许实现的官方授权方式；不能通过 Cookie、网页 session、密码模拟或逆向私有协议补齐。
- 本地 CLI / Agent Runtime 是独立执行环境或连接器能力，不自动等同于 Provider OAuth，也不能把 CLI 本地登录状态当作可远程转发的 API 授权。

每个 Provider 的能力登记至少包括：官方文档链接/版本、auth method、可用 API host、scope、模型目录能力、调用协议、刷新/过期/撤销语义、计费与额度边界、服务条款限制、错误分类和测试证据。未经官方文档核实的能力不启用。

## 5. 权益、订阅与计费边界

- 网页订阅（例如 Plus/Pro 或其他消费级套餐）不自动等于 API 访问权限、API Key 或 API 额度。
- 官方 OAuth 仅授予授权响应中真实包含的 scope/权限；不得推断其可调用 Provider 的全部 API。
- API Key 使用对应 API 项目的权限、账单与额度；不能把订阅权益转换成 API 权益。
- CLI 订阅认证、Admin API Token、服务账号密钥和普通 API Key 是不同凭据类型，不得混用。
- 调用前后记录用户/账户、Provider、模型、auth_mode、预算估算、实际用量（如 Provider 提供）、计费归属和失败原因；不能获得的数据明确标记 unavailable，不猜测。

## 6. 安全与生命周期要求

1. 服务端认证身份决定用户和租户归属；任何请求体身份字段均不构成授权证据。
2. 所有 Provider 凭据强制加密保存；缺密钥、密文损坏或未知密钥版本时 fail closed，禁止明文 fallback。
3. OAuth state/PKCE、redirect URI、issuer/audience、token endpoint、scope、nonce（适用时）必须按 Provider 协议验证，防止 CSRF、授权码注入和账户混淆。
4. Token refresh/rotation、API Key rotation、verify、revoke 必须有并发控制、版本/状态校验和审计；撤销后旧凭据不得继续调用。
5. 每次模型调用必须绑定用户、ProviderAccount、CredentialRef、auth_mode、Model、任务和授权/预算决策。
6. 禁止跨用户/租户借用账户；禁止环境级共享 Key 静默回退到用户账户路径；内部任务也必须有明确服务主体及授权范围。
7. 审计只记录非秘密元数据和脱敏摘要，绝不记录完整 API Key、OAuth access/refresh token、密码、Cookie 或 session。

## 7. 当前实现状态（不可扩大解释）

- PR #721 当前切片已实现/正在实现的是显式 Provider allowlist 下的**用户自有 API Key 路径**及其 ProviderAccount 生命周期、验证能力、Model Gateway 入口绑定和 fail-closed 约束。
- PR #721 的 API Key-only 范围描述的是该代码切片的实际实现边界，不是聚合体最终产品架构。该 PR 不代表 OAuth/官方账户授权已实现。
- OAuth/Provider 原生账户授权的逐 Provider 官方支持矩阵、回调/设备授权流程、token refresh/revoke、scope 证据和真实 Provider 联调仍需逐项实现与验收。
- Provider 真实凭据联调、真实账户撤销/刷新、跨 Provider 协作与 L4 iOS/iPad 验收，只有在对应证据产生后才可标记通过。
- 历史 Cron/内部路径使用 Worker 环境级共享 Provider Key 的描述，只是既有实现记录；不得视为用户级 ProviderAccount 双接入已经完成，也不得成为用户账户路径的静默 fallback。相关入口必须按授权主体逐步迁移并独立核销。

## 8. 双接入架构验收门槛

- API Key 与官方账户授权分别有独立的 Provider adapter、输入校验、生命周期和负向测试。
- 每个 Provider 只启用有官方依据的认证协议；不支持的方式明确拒绝。
- 两种接入均通过同一 ProviderAccount owner isolation、Credential Store、Model Gateway policy、预算和审计契约。
- 覆盖正常、过期、撤销、轮换竞态、scope 不足、模型不支持、额度耗尽、跨用户访问、伪造 user_id、错误 Provider endpoint、重放/回调 CSRF 和旧凭据复用。
- 对 API Key 不可 introspect 的 Provider，明确记录“无法由 Provider introspect”，以最小权限和真实调用结果验证能力，不伪造 scope 证据。
- 两种认证方式都必须通过至少一个真实 Provider 流程验收；Mock 测试不能代替真实认证/调用验收。
- AgentOS 必须能在用户明确授权的账户集合内调度不同品牌模型，且保留模型选择理由、授权决策、调用证据、交叉验证和交付记录。

## 9. 相关权威记录

- [产品愿景](./PRODUCT-VISION.md)
- [核心能力架构](./CORE-CAPABILITY-ARCHITECTURE.md)
- [G0 实现与状态](./PROVIDER-ACCOUNT-G0-IMPLEMENTATION.md)
- [架构缺口台账](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md)
- [项目记忆](./PROJECT-MEMORY.md)
- [验收账本](./ACCEPTANCE.md)
- [开发链路交接](./DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md)

## 10. Lifecycle mutation serialization evidence (2026-12-06)

The API-Key ProviderAccount implementation now routes `verify`, `rotate`, `revoke`, and the post-success `record_chat_success` capability write through a per-owner/per-account `ProviderAccountMutationDO`. The Worker derives the DO identity from the authenticated user and account ID; a missing binding fails closed. Chat provider I/O remains outside the queue so normal model requests are not unnecessarily serialized, but capability promotion is rechecked and serialized after the provider response. If revoke or rotation wins the queue first, the late chat completion cannot restore an active grant or write `chat:completions`.

Regression evidence on code SHA `b31073df791de3ad0d73292dc52bfe585d575d93`:
- PACC-G0-042 through PACC-G0-049 pass, including same-account FIFO ordering, different-account independence, revoke-after-verify, chat-success-versus-revoke, capability audit rollback, and a static guard against direct chat metadata writes.
- GitHub Actions Run [47569847422](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47569847422): L1 903/903 PASS; L2 NOT REQUIRED; L3 PASS; L4 SKIPPED.

**Evidence limits:** DO namespace behavior in L1 is exercised with a mocked in-memory namespace, not a deployed Cloudflare Durable Object or production KV. L3 validates GitHub lifecycle and Workbench merge APIs, not real Provider credentials or Cloudflare DO runtime. This does not establish a cross-KV atomic transaction; rollback failures remain explicit error states. No production deployment or real Cloudflare resource mutation was performed. G0 remains OPEN for real Provider credential flows, official-account/OAuth adapters, runtime integration and L4 device acceptance.

## 4.1 Provider-specific auth support matrix

Do not assume OAuth is available for every Provider or that every documented identity flow is an end-user OAuth login. The current source-checked matrix is maintained in [PROVIDER-AUTH-CAPABILITY-MATRIX.md](./PROVIDER-AUTH-CAPABILITY-MATRIX.md). The current Worker exposes the non-secret capability registry through `GET /api/provider-accounts`; only `api_key` is implemented in this code slice. Google Gemini CLI Google-account OAuth is explicitly prohibited for third-party tools/services by Google's published terms; it must not be reused by 聚合体. Gemini Developer API uses the existing API-Key path. Vertex AI ADC is a separate Google Cloud API surface and user ADC must remain in a user-controlled Local Runtime. OpenAI API WIF and Anthropic WIF are service-account/workload identity paths, not generic consumer subscription login. Anthropic Claude.ai credential/session reuse is prohibited for third-party apps.

The matrix is a discovery contract, not implementation acceptance. Every new auth mode must have its own protocol adapter, token lifecycle, scope/permission evidence, negative tests and real Provider acceptance before it can be enabled.


## 8. OpenAI ChatGPT SIWC is a separate local-runtime authorization plane

OpenAI's official Sign in with ChatGPT (SIWC) is part of the supported-account connection landscape, but it is not the same as OpenAI API Platform OAuth or API Key authentication.

1. Identity-only consent requests OIDC identity scopes `openid profile email`; it establishes a verified ChatGPT identity for account linking and does not grant API or conversation access.
2. ChatGPT Plan Usage is a separate optional grant for eligible Responses API requests. It must not be inferred from identity consent, Plus/Pro subscription status, or an API Key account.
3. Persistent SIWC access/refresh tokens must be stored locally under the user's control. They must not be persisted in the shared Worker KV/DO Provider Credential Store.
4. Plan Usage calls must originate from the user's local runtime or a remote runtime controlled only by that user. Shared cloud gateway execution, cross-user triggering, pooled quota, resale, transfer, and account rotation to bypass limits are prohibited.
5. The open-source/local runtime path does not automatically authorize paid or remotely hosted SaaS. Obtain OpenAI's applicable approval/eligibility before offering that mode.
6. Therefore SIWC is a parallel auth adapter/runtime path, not a credential type to force into the current remote API-key ProviderAccount storage schema. The cloud AgentOS may coordinate tasks, but a user-controlled runtime must own the SIWC token and the eligible inference request.

Official references: [SIWC Quickstart](https://developers.openai.com/siwc/quickstart), [Open-source Plan Usage guide](https://developers.openai.com/siwc/token-sharing-open-source), [SIWC Terms](https://openai.com/policies/sign-in-with-chatgpt-terms/).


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


### Cerebras Inference ProviderAccount surface (2026-12-06)

Cerebras is an additional user-owned API-Key ingress and inference platform, not a separate model-owning brand. It uses Bearer authentication, `/v1/models` verification and `/v1/chat/completions` dispatch. The Gateway maps output limits to Cerebras' `max_completion_tokens` field. Keys remain encrypted and owner-scoped; no key pooling or cross-user use. Current Gateway support is text chat/model discovery only; function calling, streaming and multimodal payloads are not exposed. The code/mock verification is recorded in `ACCEPTANCE.md`; no live Cerebras account acceptance is claimed.


### Z.ai / GLM Developer API candidate — 2026-12-06

Z.ai Standard API Key is a documented general API credential; official Quick Start uses Bearer auth and `https://api.z.ai/api/paas/v4/chat/completions`. The current Terms of Use and Additional API Services Terms explicitly permit integration into customer applications/downstream systems for End Users, while requiring end-user agreements, user management, monitoring/warnings/emergency response, accurate model disclosures and content safeguards. API keys must remain secret and server-side. GLM Coding Plan keys/endpoints are separate from Standard API Keys and restricted to coding scenarios.

The official OpenAPI currently does not document a `GET /models` operation, but ProviderAccount verification currently expects model-list discovery. Do not assume an undocumented endpoint or silently bill a user during verification. Z.ai remains disabled and unimplemented: the Additional API Terms prohibit any employment for decision-making activities, which may conflict with AgentOS planning, orchestration, tool selection and reviewer verdicts. Obtain written clarification/authorization covering those uses before considering it for AI Team. Separately, model verification must not assume an undocumented GET /models endpoint or silently incur charges. Full source and status are in `PROVIDER-AUTH-CAPABILITY-MATRIX.md`.


## 2026-12-06 — Provider Local Runtime implementation status

The local authorization plane is being implemented independently of the shared cloud ProviderAccount credential store. The first implementation slice is only an encrypted local vault, documented in [PROVIDER-LOCAL-RUNTIME-IMPLEMENTATION.md](./PROVIDER-LOCAL-RUNTIME-IMPLEMENTATION.md). It is not yet a running Local Runtime and does not complete SIWC or Vertex AI ADC. Do not expose vault secret retrieval through an unauthenticated local HTTP route or forward these credentials to Worker KV/DO. The remaining transport, task-bridge, token lifecycle and acceptance boundaries are listed in that implementation record.


## 2026-12-06 — SIWC local OAuth implementation status

A separate user-controlled SIWC local authorization and inference path now implements dynamic registration + OAuth PKCE, loopback callback, OIDC/JWKS verification, local encrypted-vault persistence, serialized refresh rotation, revocation/sign-out, account-scoped model listing and Responses SSE transport. See `PROVIDER-SIWC-LOCAL-AUTH.md`. This is not a cloud OAuth endpoint and does not authorize Worker/KV/DO token storage.

Exact mocked validation: PR #978 code/test tree SHA `7220444160500fe28d5572e2eb9626f5d0ebe1af`, Actions Run [47583834248](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47583834248), L1 49/49 PASS; L2 NOT REQUIRED; L3/L4 SKIPPED by impact selection; installation freeze SUCCESS. This does not complete the executable Local Runtime. CLI/process lifecycle, authenticated pairing/control plane, outbound AgentOS task bridge, server-authoritative owner/task/project/grant binding, Google user ADC/Vertex transport, installation/supervision and real-device/real-account acceptance remain OPEN.


## 2026-12-06 — Local Runtime execution path status

The dual-ingress architecture now has a partial implementation for the user-controlled SIWC path: encrypted local Ed25519 runtime identity, explicit-account pairing CLI, Worker Durable Object task queue, signed claim/ack, local SIWC execution and encrypted pending-ack recovery. This remains separate from the cloud API-Key ProviderAccount Gateway; SIWC access/refresh tokens are not uploaded to Worker KV/DO.

The bridge is not yet a complete AgentOS ingress. AgentOS/Model Gateway does not dispatch through it; UEAP task/project/correlation/agent-run binding, server-authoritative approvalRef/fingerprint, unified Audit Core/Evidence Ledger integration, lease renewal, process supervision, Google user ADC/Vertex transport and real Preview/account/device acceptance remain OPEN. Exact code/test evidence and test scope are recorded in `ACCEPTANCE.md` under the PR #978 follow-on.
