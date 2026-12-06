# Global Product Architecture

**Status:** User-confirmed architectural direction, 2026-12-06  
**Product:** OpenManus Gateway ("聚合体")  
**Normative language:** English  
**Secondary language:** Simplified Chinese

This document is the authoritative product-architecture decision record for global commercialization. It defines durable architectural constraints, not implementation or acceptance claims. Existing historical Chinese documentation remains valid as historical evidence; new normative product, API, UI, error, operational, and architecture documentation must be authored in English first, with Simplified Chinese as the secondary locale.

## 1. Product mission

Build a global, local-first, serverless-first, BYOA multi-agent platform. A user connects AI accounts and API credentials that the user already owns or is authorized to use. The user's **Total Agent** runs locally and coordinates multiple model brands, agents, tools, projects, and workflows to complete complex work.

The platform sells the orchestration/workbench product and its subscription entitlements. It does not depend on reselling model tokens, centrally pooling customer API keys, or proxying model usage through an operator-owned model account.

## 2. Non-negotiable architecture decisions

1. **Global from day one.** Design for international users, time zones, locales, regional availability, privacy obligations, and accessible onboarding.
2. **USD-first global commerce.** USD is the default public reference currency for the website, product introduction, and public pricing. Payment-channel availability and settlement currencies are adapter- and region-specific; supporting Alipay or WeChat Pay does not make CNY/RMB the default public price currency. Price points, billing periods, trials, plans, and one-time purchases remain configuration, not architectural constants.
3. **BYOA with parallel connection modes.** Support (a) official provider account authorization where the provider offers a supported OAuth/account flow and (b) user-supplied provider API keys. Neither mode replaces the other. Provider terms and supported scopes must be respected.
4. **Local-first Total Agent.** The primary orchestrator, project context, user-controlled secrets, and default task execution live on the user's device/runtime. Cloud execution is opt-in and separately authorized.
5. **Serverless-first, not serverless-only.** Cloud services may provide identity, billing, entitlement synchronization, device/account coordination, updates, and minimal control-plane functions. Do not make a centralized application database the default home for user prompts, project files, agent memory, or provider credentials.
6. **Data minimization.** Keep user content and provider secrets local by default. Any optional cloud synchronization or telemetry must be explicit, purpose-limited, secure, exportable, and deletable. Never log secrets or full credential material.
7. **English-first product.** English is the default UI, onboarding, API terminology, stable error messages, logs, support-facing diagnostics, and normative documentation language. Simplified Chinese is the second locale. Use localization keys and stable machine-readable error codes; do not make clients parse translated prose.
8. **Mobile-aware, cross-platform.** Preserve a compact, professional mobile-first experience while supporting desktop local runtimes and project workflows.

## 3. Identity and sign-in foundation

The first product identity design must reserve and support:
- Email-based sign-in and account recovery.
- Sign in with Google.
- Sign in with Apple.

Use a provider-neutral identity model. External identity-provider subject IDs are linked to one internal account; email addresses are attributes, not the sole immutable identity key. Account linking, duplicate-account resolution, recovery, session revocation, device enrollment, and subscription restoration must be designed explicitly. Do not assume that a provider email is always present, verified, or stable.

Authentication proves account identity; it does not grant access to a user's local files, provider accounts, API keys, or remote execution. Those require separate, scoped authorization.

## 4. Billing and payment abstraction (provider-neutral core; launch priorities selected)

Create a provider-neutral **Billing & Entitlements** boundary before integrating any payment vendor. The user-confirmed commercial sequence is:
- **Priority 1 — First launch:** Paddle card payments and USD-denominated subscriptions. The first release is subscription billing only; do not ship stored-value Credits, top-ups, or a unified spend balance in this launch.
- **Priority 2 — Reserved crypto channel:** Coinbase Commerce adapter capability for USDT and USDC. Reserve the contract and adapter boundary; live crypto checkout requires a separate provider, network, custody, security, and jurisdiction acceptance gate.
- **Later regional channels:** Alipay and WeChat Pay, subject to provider eligibility and regional compliance.
- Apple App Store and Google Play remain separate store-billing adapters with their own purchase verification and notification lifecycles.

Paddle is the selected priority-1 card/subscription provider direction. Its actual individual-account eligibility, supported jurisdictions, subscription capabilities, tax/payout terms, and launch availability must be verified before onboarding or live charging; this product decision is not evidence that an account has been approved.

Do not hard-code any provider into product features. The core domain owns:
- Product/plan and price catalog identifiers (configuration-driven).
- Internal customer/account mapping.
- Checkout intent and provider checkout-session references.
- Verified payment/subscription transaction records.
- A normalized entitlement projection consumed by product features.
- Subscription lifecycle states, grace periods, cancellation, refund/revocation, renewal, expiry, and reconciliation.
- Idempotent webhook/event processing and auditable state transitions.

Each provider adapter translates its own checkout, webhook/notification, refund, subscription, and transaction semantics into the internal billing contract. Verify signatures/authenticity before processing; enforce idempotency, replay protection, ordering/reconciliation, and least-privilege credentials. Never trust a client-side "payment succeeded" callback as proof of purchase.

App Store purchases must use Apple's supported transaction verification and server-notification mechanisms. Google Play purchases must use supported Play Billing verification and Real-time Developer Notifications. Preserve provider-specific merchant, tax, checkout, refund, and subscription responsibilities behind adapters.

**Credits roadmap (not part of first launch):** approximately 2–3 months after the product is listed/launched, the billing system is intended to evolve toward an OpenRouter-style stored-value balance. Users will be able to add USD-denominated funds and receive Credits at the initial illustrative conversion **$10 = 1,000 Credits**. The account balance is intended to be spendable across eligible 聚合体 platform products, including Pro, plugins, and templates. This is a future product target, not a launch feature or a claim that the ledger exists. Before implementation, define immutable ledger entries, account ownership, purchase verification, idempotency, balance projection/reconciliation, refunds/chargebacks, expiry policy, negative-balance handling, and entitlement consumption. No cash-out or peer-to-peer transfer is implied. Credits do not pay BYOA model-provider invoices or replace provider-side usage billing.

**Solo-developer constraint:** do not make company incorporation or a mainland-China filing an architectural prerequisite. Paddle eligibility, identity verification, tax forms, payout availability, supported jurisdictions, and legal duties remain provider- and jurisdiction-dependent; verify them before onboarding or launch, and do not promise universal individual-account eligibility.

**Not decided today:** final subscription price/tiers, billing cadence, free tier, trial, discounts, listing date, crypto networks/custody model, and the detailed Credits ledger/consumer-protection policy. Paddle subscription checkout is the priority-1 first-launch direction; Coinbase Commerce USDT/USDC is priority 2 and reserved for a separately gated activation. Alipay and WeChat Pay are later regional channels.

Model-provider billing is separate from product billing. BYOA model charges remain between the user and their model provider; platform Credits, when introduced, are not a pooled balance for model-provider charges.

## 5. Local-first data and execution boundaries

| Data or capability | Default home | Cloud behavior |
|---|---|---|
| Provider API keys and refresh credentials | User-controlled local secure storage | Never centrally store by default |
| Agent memory and project context | Local encrypted storage | Optional explicit sync only |
| Project files, source trees, checkpoints | Local workspace | Remote copies only with explicit task authorization |
| Total Agent orchestration | Local runtime | Cloud coordination is optional and bounded |
| Identity and account recovery | Minimal identity service | Store only required identity/account metadata |
| Billing transactions and entitlements | Billing control plane | Store minimum legally/operationally required records |
| Product diagnostics | Local by default, privacy-filtered | Opt-in/minimized telemetry |
| Software updates and public catalog metadata | Cloud/CDN | No customer project content required |

Local-first does not mean "no cloud" and serverless does not mean "no persistent state". Identity, fraud prevention, payment reconciliation, entitlement continuity, and security audit may require limited server-side records. Document each retained field, purpose, retention period, access policy, export/delete behavior, and legal basis before implementation.

## 6. Required module boundaries

- **Identity Adapter:** Email, Google, and Apple authentication; account linking and recovery.
- **Local Agent Runtime / AgentOS:** local Total Agent, cognition, memory, planning, tool policy, and execution.
- **Provider Account Vault:** local secret storage and provider account lifecycle; never expose raw secrets to the UI or logs.
- **Model & Runtime Gateway:** provider-neutral model capability/routing interface with OAuth and API-key adapters.
- **Billing & Entitlements:** provider-neutral plans, checkout intents, verified transactions, subscription state, and entitlements.
- **Payment Provider Adapters:** Lemon Squeezy is the priority-1 first-launch card/USD direction; crypto (USDT/BTC) is priority 2 with an adapter contract reserved from launch and live activation gated separately; Paddle and Stripe are optional alternative card adapters; Alipay and WeChat Pay are later regional adapters; Apple App Store and Google Play are separate store adapters; Gumroad is optional.
- **Cloud Control Plane:** minimal identity, entitlement sync, update distribution, optional coordination, and abuse/security controls.
- **Workbench / Project Workspace:** local project isolation, task manifests, checkpoints, verification, audit, and delivery.
- **Localization:** English default (en), Simplified Chinese secondary (zh-CN), stable error codes, translated display strings.

No module may bypass the relevant boundary by directly coupling product logic to a payment SDK, identity provider, model provider, or cloud database.

## 7. Architecture acceptance gates

These are new global architecture gates. They do not replace, renumber, or reduce existing Workbench 14-item, AgentOS, UEAP, security, or historical acceptance denominators.

- **GPA-01 — Product boundary:** product subscription billing is independent from BYOA model-provider billing.
- **GPA-02 — Identity readiness:** Email, Google, and Apple sign-in fit one provider-neutral account and account-linking model.
- **GPA-03 — Provider-neutral billing:** the shared contracts cover all four direct-payment families. Priority 1 is Lemon Squeezy for first-launch card/USD. Priority 2 is crypto (USDT/BTC), whose adapter capability must be reserved from the first launch; live checkout activation has a separate acceptance gate. Paddle and Stripe remain optional alternative card adapters; Alipay/CNY and WeChat Pay/CNY remain a later regional phase; store adapters remain separate.
- **GPA-04 — Payment integrity:** verified provider events, signatures, idempotency, replay resistance, reconciliation, refunds/revocations, and lifecycle transitions are covered.
- **GPA-05 — Local-first secrets:** provider keys and refresh credentials remain in user-controlled local secure storage by default; tests prove no accidental server/log persistence.
- **GPA-06 — Local-first data:** project content, agent memory, and task state remain local by default; cloud sync requires explicit user choice and scoped consent.
- **GPA-07 — Local Total Agent:** core orchestration and tool execution can run without a mandatory always-on application server.
- **GPA-08 — English-first localization:** default UI, errors, API vocabulary, logs, and new normative docs are English; Simplified Chinese is a secondary locale; error codes remain stable.
- **GPA-09 — Cloud minimization:** every server-side data field has a documented purpose, retention, access, and deletion/export policy.
- **GPA-10 — Cross-platform onboarding:** identity, entitlement restoration, and local-device enrollment work across supported mobile and desktop clients.

Each gate requires implementation evidence, targeted tests (including negative, abuse, replay, and privacy paths), and an explicit status. A design document alone is PLANNED, not IMPLEMENTED or ACCEPTED.

## 8. Delivery sequence

1. Establish provider-neutral identity, local account/device identity, and account-linking contracts.
2. Establish Billing & Entitlements contracts, normalized order/transaction/entitlement states, and mock adapters.
3. Verify Lemon Squeezy individual-account and jurisdiction eligibility, product-policy fit, tax/payout requirements, and merchant responsibilities; then implement its priority-1 adapter behind the shared contract. Selection of the launch direction does not authorize merchant onboarding or live charges.
4. Reserve the crypto (USDT/BTC) adapter contract in the initial architecture. Implement or activate live checkout only after explicit processor, network, custody, security, accounting, and jurisdiction acceptance.
5. Establish the local secret vault and local Total Agent runtime; provider credentials remain in user-controlled local secure storage by default.
6. Establish English-first localization and stable machine-readable error-code conventions.
7. Verify local-first privacy, account recovery, entitlement restoration, and cross-device behavior. Decide prices, plans, billing cadence, and launch jurisdictions separately; do not defer or reopen the already-selected Lemon Squeezy priority-1 direction.

## 9. Decision record

Confirmed by the product owner on 2026-12-06:
- Global market and USD-first commercialization.
- BYOA, supporting both official account authorization and user API keys.
- Local-first Total Agent.
- Serverless-first architecture with a minimal cloud control plane.
- English-first product and documentation; Simplified Chinese second.
- Define four provider-neutral direct-payment channel families now. Priority 1: Lemon Squeezy card/USD for first launch. Priority 2: reserve crypto (USDT/BTC) capability and adapter slot from the first launch architecture; activate live checkout only after its separate security/provider/jurisdiction gate. Paddle (alternative Merchant of Record) and Stripe (direct card processing) remain optional future adapters, not selected fallbacks. Later regional phases activate Alipay and WeChat Pay for CNY/RMB. Coinbase Commerce and NOWPayments remain candidate crypto processors, not selected integrations. Gumroad remains optional. Apple App Store and Google Play remain separate store adapters.
- First-launch public pricing and Lemon Squeezy orders use USD. Crypto (USDT/BTC) capability is reserved from the first launch architecture as priority 2; when activated, crypto checkout must bind a time-bounded asset/network quote to the USD-denominated order. Later Alipay/WeChat activation may offer CNY/RMB collection through explicit regional currency configuration; USD remains the global default public price currency.
- Do not require company incorporation or mainland-China filing as an architectural prerequisite; provider eligibility and local legal/tax duties remain jurisdiction-dependent.
- Defer exact prices, billing periods, lifetime packaging, and launch jurisdictions. Lemon Squeezy is already selected as the priority-1 first-launch card/USD direction; vendor eligibility and live activation still require verification and separate authorization.



## Provider-neutral payment contract and staged rollout (authoritative)

This section owns the payment architecture and sequence. Other documents must link here rather than restating vendor priority or Credits rules.

- **Priority 1 / first launch:** Paddle card checkout for USD subscriptions only. No stored-value Credits, top-ups, wallet balance, or cross-product spend balance in the initial release.
- **Priority 2 / reserved:** Coinbase Commerce adapter for USDT and USDC. The interface may be reserved in the architecture; live checkout remains separately gated by exact supported networks, provider account approval, custody/security review, jurisdiction checks, and end-to-end acceptance.
- **Later regional channels:** Alipay and WeChat Pay.
- **After listing, approximately 2–3 months later:** target an OpenRouter-style USD-funded Credits account balance. Initial illustrative conversion is $10 = 1,000 Credits. Credits are intended for eligible platform purchases such as Pro, plugins, and templates. This phase requires a separately accepted ledger, reconciliation, refund/chargeback, idempotency, entitlement-consumption, and consumer-policy design. It is not in first-launch scope.
- Apple App Store and Google Play remain distinct store billing channels with platform-mandated purchase verification. They do not redefine the direct Paddle launch sequence.

The core owns provider-neutral orders, account binding, verified payment events, subscription state, entitlement grants/revocations, idempotency, refunds, reconciliation, and audit history. Provider adapters own checkout creation, webhook signature verification, provider status translation, and provider-specific API calls. Unverified client redirects never grant entitlements.

Credits, once launched, are an internal platform stored-value ledger. They are not BYOA provider credits, do not pay model-provider invoices, and do not pool or resell model usage. No cash-out or user-to-user transfer is implied. The balance must be backed by immutable, auditable ledger entries; a displayed balance is a projection, not the accounting source of truth.

Paddle's individual-account eligibility, supported jurisdictions, KYC, tax documentation, subscription capabilities, payout availability, and legal duties must be verified before onboarding and live charging. The user is a solo developer; company incorporation or mainland-China filing must not be hard-coded as an architectural prerequisite, but no universal provider eligibility is promised.

No vendor credentials, merchant onboarding, live checkout, real charge, crypto custody, or funds movement is authorized by this architecture update.

## 10. Universal Agent Engine and scenario-based Agent products (user-confirmed 2026-12-06)

**Terminology and product boundary (confirmed 2026-12-07):** Universal Agent Engine and Total Agent are not two separate products or a platform-plus-independent-root-agent stack. Universal Agent Engine is the product/engine name; the user's Total Agent is the engine's single root orchestration Agent and policy-enforcing master gate. It coordinates all Scenario Agents and routes their authorized model, tool, workflow and knowledge capabilities. AgentOS remains the cognitive kernel of each individual Agent; Scenario Agents are bounded workloads coordinated by the Total Agent.

### P0–P7 alignment clarification (2026-12-06)

This is **not a new product direction or an additional roadmap track**. It restates the already-approved P0–P7 final vision in product language. The authoritative priority model remains the single P0–P7 roadmap; this section must be read as a cross-cutting description of that roadmap, not as a replacement or expansion of it.

| Existing priority | Role in the universal Agent engine and scenario-Agent vision |
|---|---|
| P0 — existing platform foundations and commitments | Complete and secure the AgentOS, Gateway/Router, Runtime, Workbench, task/context, identity and delivery foundations. |
| P1 — AI Team Orchestrator | The Total Agent coordinates specialist Agents, roles, plans, handoffs, review, recovery and delivery. Scenario-specific Agent teams are real user-facing workloads of this orchestrator, not separate orchestration engines. |
| P2 — Model & Runtime Gateway | Connect user-authorized provider accounts, API-key integrations and permitted local/remote runtimes through provider-neutral capability and invocation contracts. |
| P3 — Tool Hub | Discover and govern tools/connectors with typed capabilities, least privilege, lifecycle and execution-boundary enforcement. |
| P4 — Workflow Engine | Supply durable scheduling, task graphs, dependencies, checkpoints, cancellation, retries, recovery and bounded execution. |
| P5 — Trust & Governance | Enforce identity, tenant/resource/task scope, approvals, policy decisions, secret isolation, audit and high-risk domain controls. |
| P6 — Knowledge & Observability | Supply scoped memory/context, provenance, evidence, telemetry, evaluation, cost/quality analysis and audit queries. |
| P7 — Open infrastructure and ecosystem | Standardize Agent Manifest/Capability, lifecycle and interoperability (including appropriate MCP/A2A/ACP boundaries), Registry/discovery, trust/signing, compatibility, third-party developer publishing/distribution, and the longer-term Agent Network. |

The Universal Agent Engine / Total Agent is therefore the integrated product outcome of P0–P6: P1 supplies the Total Agent's root orchestration capability, while P2–P6 supply its model/runtime, tools, workflows, governance and knowledge/observability foundations. P7 opens the developer ecosystem around this same engine; it does not introduce a second orchestration product. Third-party Agent authoring, validation, signing, publishing, discovery and distribution are already part of the P7 final vision; they are not a new P8, a new product line, or a reason to prioritize a marketplace before the P0–P6 execution and governance foundations are accepted. Agent Builder and an Agent catalogue/marketplace are P7 ecosystem surfaces, sequenced after the core platform and real interoperability needs.

Commercial scenario Agents are packaged applications/workflows that exercise the same P0–P6 engine under P5 governance. First-party scenario packages can be developed as product capabilities; third-party packages enter through P7 contracts and trust controls. Neither may bypass platform policy, user consent, tenant isolation, tool authorization, audit, or final side-effect validation.

The existing `ARCHITECTURE-VERIFIED-GAP-REGISTER.md` remains the single architecture-to-code crosswalk. Keep all existing P0–P7, AG-01–AG-10, AgentOS UCK, UEAP, Workbench and Audit Core acceptance denominators unchanged. Do not create a duplicate roadmap, acceptance ledger, or architecture matrix.


### Product definition

OpenManus Gateway is not a single-purpose business Agent. It is a **globally reusable Agent orchestration engine** that powers multiple commercial, domain-specific, and user-defined Agents. The shared AgentOS / Universal Agent Engine is the product's core platform capability; scenario Agents are composable products or packages running on that engine.

The Total Agent is the orchestration and governance authority for a task. It interprets the user's goal, builds a bounded plan, selects and coordinates specialist Agents, routes work to authorized model providers and tools, validates outputs, handles failures and handoffs, and produces traceable deliverables. "Total Agent as the master gate" means that agent selection, context access, tool execution, side effects, and delivery remain subject to explicit identity, authorization, scope, policy, and approval checks. It does not mean an unrestricted super-agent.

### Shared engine versus scenario Agent

Keep the following concerns in the reusable engine rather than duplicating them in each business Agent:

- Unified cognitive kernel: context assembly, planning, memory interfaces, reasoning budgets, and task decomposition.
- Agent runtime and lifecycle: identity, capabilities, bounded execution, delegation, handoff, cancellation, timeout, retry, recovery, and independent review.
- Model/runtime gateway: provider-neutral capability discovery and routing across user-authorized official account connections and user-supplied API-key connections, subject to provider terms and regional availability.
- Tool Hub: tool registry, typed contracts, server-side authorization, resource scopes, approval binding, secret isolation, and default-deny behavior.
- Workflow and task engine: durable task state, dependencies, checkpoints, idempotency, concurrency controls, and verifiable completion.
- Trust and governance: actor and authorization context, policy decisions, audit lineage, provenance, redaction, and evidence queries.
- Localization and regional policy: language, time zone, data residency/transfer constraints, provider availability, and jurisdiction-specific capability controls.
- Billing and entitlements: product subscription and Agent/package entitlements remain separate from BYOA model-provider usage charges.

A **Scenario Agent** is a logical, bounded domain workload running on the shared engine. It defines a role or coordinated set of specialist roles, target users, domain boundaries, supported tasks, knowledge policy and completion criteria.

An **Agent Package** is the immutable, versioned distribution artifact used to validate, sign, publish, install, update and revoke one or more Scenario Agents. It contains or references:
1. role definitions, target users, domain boundaries, and task catalogue;
2. domain knowledge and retrieval/source policy;
3. task templates, workflow graphs, and completion criteria;
4. specialist Agent roles and delegation/handoff rules;
5. required model capabilities and allowed provider classes (not hard-coded vendor credentials);
6. tool capability declarations and least-privilege resource scopes;
7. risk classification, human approval points, and prohibited actions;
8. localization, region availability, privacy/retention, and compliance policy references;
9. package version, compatibility requirements, evaluation suite, source provenance and release metadata.

The **Agent Store distributes Agent Packages; it does not sell a user's live Agent identity or grant runtime authority.** Installing a package creates or updates a pinned Scenario Agent workload, subject to explicit user consent and fresh P0/P5 authorization. Package capabilities are requests, never grants. Scenario Agents and packages cannot override platform identity, authorization, tenant isolation, secret handling, audit, safety, or final side-effect validation. Missing or invalid package policy must fail closed.

### Commercial and ecosystem model

The platform may provide first-party scenario Agents and, in a later phase, a third-party Agent catalogue/marketplace and Agent Builder. Examples include software engineering, enterprise operations, cross-border commerce, personal productivity, finance operations, and healthcare information workflows. These are product directions, not claims that those Agents already exist or are clinically/financially certified.

The same scenario package may run for users in different countries only where its providers, tools, data flows, and activities are legally and contractually available. The engine is globally reusable; provider access, localization, data transfer, regulated activities, and payment methods remain region-aware and policy-gated. Do not promise universal service availability.

The commercial boundary remains BYOA: users connect their own authorized provider accounts or API keys. The platform may charge for orchestration, runtime, workbench, and scenario-Agent entitlements; it must not pool, resell, or silently absorb users' model-provider usage charges.

### Domain applications and high-risk scenarios

A vertical application (for example, a healthcare companion) may reuse the engine's architecture and compatible runtime components without becoming a Workbench project or sharing its identity, deployment, data store, secrets, or authorization boundary by default. Cross-product integration requires an explicit, separately reviewed interface and user consent.

High-impact domains must supply domain-specific controls in addition to the common engine controls. In healthcare, Agents may organize records, explain source-backed information, prepare visit summaries, and identify missing or conflicting data; they must not turn model consensus into a diagnosis, prescription, or treatment decision. Clinical decisions remain with qualified clinicians, with appropriate human confirmation and escalation.

### Implementation status and acceptance

**Status: PRODUCT DIRECTION CONFIRMED / IMPLEMENTATION NOT YET MAPPED OR ACCEPTED.** This section is an architectural decision, not evidence that a universal runtime, package manifest, Agent marketplace, or scenario Agent has been implemented.

The existing architecture-verified gap register (PR #667) remains the single crosswalk for mapping this direction to current code and existing P0–P7, AG-01–AG-10, AgentOS UCK, UEAP, Workbench, and security acceptance ledgers. Do not create a duplicate matrix or reduce any existing acceptance denominator. Add implementation references, positive and negative tests, policy-bypass tests, exact-SHA evidence, and gate-level status to that existing register after inspecting current main and relevant PR branches.


## 11. GitHub developer supply chain is part of the existing P7 vision

GitHub is the initial upstream source/collaboration integration for P7, not the Agent runtime and not the exclusive publisher path. The platform boundary is: GitHub manages source repositories, Issues/PRs, CI evidence and releases; 聚合体 owns source validation, isolated build, dependency/permission review, immutable artifact provenance/signing, Registry/Agent Store publication, consent-bound installation, governed execution, updates, revocation and takedown.

GitHub Marketplace (GitHub Apps/Actions) is separate from 聚合体 Agent Store (portable Scenario Agent packages). A future GitHub App listing is optional and subject to GitHub's rules; it is neither an Agent Store listing nor an Agent security certification. Do not imply an official partnership.

Repository contents and build scripts are untrusted. Never execute imported code in a user's runtime or expose ambient/provider secrets to build jobs. A Manifest requests capabilities; it never grants them. P0/P5 re-check identity, user-owned provider grants/API-key grants, task/project/resource scope and approval at install/run. P6 preserves source-to-artifact-to-run provenance. P7 must retain local SDK/CLI and other authorized Git-provider paths.

Detailed lifecycle and acceptance criteria are maintained only in ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12.8–§12.12 on PR #667. This is architecture mapping only; no importer, isolated builder, signer, Registry, Agent Store, GitHub App, Marketplace listing or creator payout is claimed implemented or accepted. No P8 or new acceptance denominator.

## Architecture vocabulary and document authority

The architecture uses four orthogonal views. They must not be presented as competing module lists:

- **Three product layers** describe what the platform delivers: (1) Universal Agent Engine / Total Agent, (2) first-party and third-party Scenario Agents, and (3) the P7 Agent Developer Ecosystem / Agent Store.
- **Eight capability modules** describe the engine's internal responsibilities; their canonical definitions and interfaces live in CORE-CAPABILITY-ARCHITECTURE.md.
- **P0–P7** describe the single global build-priority sequence; the current roadmap lives in AI-TEAM-ROADMAP.md. P0–P6 form the reusable execution/governance foundation; P7 opens the developer ecosystem. Scenario Agents are P1 workloads, not another priority track.
- **Acceptance and audit ledgers** describe proof obligations, not product layers or roadmap phases. ARCHITECTURE-VERIFIED-GAP-REGISTER.md is the sole architecture-to-code crosswalk; ACCEPTANCE.md and the specialized AgentOS/Workbench ledgers retain their independent denominators.

Authority order: user-confirmed product decisions in this document → capability/module definitions in CORE-CAPABILITY-ARCHITECTURE.md → P0–P7 sequencing in AI-TEAM-ROADMAP.md → implementation mapping in ARCHITECTURE-VERIFIED-GAP-REGISTER.md → evidence/status in ACCEPTANCE.md. PROJECT-MEMORY.md and AGENT-CONTINUITY-AND-HANDOFF.md summarize and link to these sources; they do not redefine them. Historical dated snapshots remain evidence only where explicitly superseded.

The local-first rule applies to the **default control and execution location**, not to a prohibition on all cloud services: the user's local Total Agent owns planning/orchestration and default task execution; provider calls should use local credentials and direct supported provider paths where possible. Cloud services are optional, minimal, purpose-bound control-plane or provider-required callback components. Any remote execution or cloud copy of user content requires explicit authorization and must not silently move the default trust boundary.
