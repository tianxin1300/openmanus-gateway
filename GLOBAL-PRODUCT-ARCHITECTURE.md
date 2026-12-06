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

## 4. Billing, payments, and OpenRouter-style Credits (authoritative)

The product's final payment experience is a single **USD-denominated Credits balance** funded through multiple payment rails. Users choose **Add Credits**, select an available payment method, complete provider checkout, and receive Credits only after the server verifies the payment event. One balance is used for eligible 聚合体 products; payment providers remain replaceable adapters.

### Provider and rollout sequence (user-confirmed 2026-12-07)

1. **First launch — Paddle: credit/debit cards + Alipay.** Paddle is the payment provider for both. Cards are the global-first method; Alipay is an additional China-local method subject to Paddle approval, supported customer location, currency and product restrictions. The first launch includes the Credits account/ledger and manual top-ups; it is not a subscription-only release.
2. **Crypto phase target — approximately 2–3 weeks after first launch, conditional on provider readiness.** The desired method is USDT/USDC top-up through a provider-neutral Crypto Payment Adapter. The originally requested Coinbase Commerce service has been sunset; it must not be used for a new integration. See the provider availability gate below. The 2–3 week target is not a committed launch date until a currently available provider is selected and approved.
3. **Later — automatic recharge and saved-payment-method management.** Add only after the Credits ledger, provider event processing, reconciliation, refunds/chargebacks, and balance safeguards are live and accepted. Automatic recharge is not a first-launch feature. It must be opt-in, have user-defined thresholds/limits, clear receipts and notifications, cancellation, retry bounds, and fraud/abuse controls. Use only payment methods that Paddle actually permits to be saved and charged off-session; Alipay does not support saved payment methods and must not be presented as eligible for automatic recharge.
4. **Later regional channel — WeChat Pay.** Keep an adapter slot for a future regional phase; it is not in the first-launch method set.
5. Apple App Store and Google Play remain separate store-billing adapters with platform-specific purchase verification and notification lifecycles; they do not redefine the direct Paddle/Coinbase rollout.

### Add Credits and balance semantics

- The initial illustrative USD conversion is **$10 = 1,000 Credits**. Final packs, minimums, rounding, FX source and display rules remain configurable and require commercial/legal acceptance.
- Credits are an internal platform stored-value ledger. Eligible spending includes **Pro, plugins, and templates**. One account balance is shared across these eligible platform products; the UI should show available balance, transaction history, top-up state, and clear purchase confirmation.
- Paddle checkout may settle a card top-up in USD. Paddle's Alipay method is currently documented for China-addressed customers and CNY transactions and requires separate Paddle approval. For Alipay, record the actual CNY amount, currency, provider transaction, and authoritative FX quote/source/time used to convert the net eligible amount into USD-denominated Credits. Never silently treat CNY as USD or promise a $10 Alipay charge.
- Credits are granted only from verified, account-bound, idempotently processed provider events. Client redirects or success screens never grant balance.
- Credits do **not** pay BYOA model-provider invoices, pool model usage, or replace provider-side billing. The user's model usage remains between the user and their chosen AI provider.
- No cash-out, peer-to-peer transfer, or external-money remittance is implied.

### Ledger, provider adapters, and safety requirements

The billing core owns customer/account binding, product and price catalog, checkout intents, immutable ledger entries, balance projection, verified transaction records, Credits grants/debits/reversals, entitlement consumption, refunds/chargebacks, reconciliation, and auditable state transitions. The ledger—not a mutable balance field—is the accounting source of truth.

Paddle and the eventual crypto provider adapter translate provider checkout, webhook authenticity, transaction state, refund/reversal and reconciliation into the internal contract. Verify signatures/authenticity before processing; enforce idempotency, replay protection, ordering, amount/currency/account binding, and least-privilege credentials. Define underpayment, overpayment, expiry, partial payment, refund, chargeback, negative-balance and entitlement-revocation behavior before launch. Never request or store crypto seed phrases/private keys.

The UI reference is OpenRouter's Credits experience: **Add Credits**, a **Use cryptocurrency** switch/method selector, and later **Add payment method / automatic recharge** controls. This is a product interaction reference, not a claim that OpenRouter's implementation or provider contracts are copied.

### Provider eligibility and launch gates

Paddle's individual-account eligibility, supported jurisdictions, KYC, tax documentation, payout availability, Alipay approval, product-policy fit and legal duties must be verified before onboarding and live charging. Paddle's Alipay support is restricted by customer location/currency and method-specific rules; its payment-method documentation says Alipay cannot be saved for future use. The product decision does not mean the user's merchant account or Alipay access is approved.

**Crypto provider availability — decision gate (verified 2026-12-07):** The user-requested Coinbase Commerce product is sunset, not a valid new integration target. Coinbase's official transition notice states that the Commerce portal became inaccessible on **2026-03-31** and new charges can no longer be created through Commerce. Coinbase Business is the successor; Coinbase currently states that merchants in the United States and Singapore can apply, while other regions are not yet supported. Its current Checkouts product advertises USDC and USDT, with USDC accepted on Ethereum, Base, Polygon, Optimism, Avalanche and Arbitrum, and USDT on Ethereum; settlement is in USDC. Coinbase Business is custodial and is not equivalent to the old self-custodial Commerce service. Individual-developer eligibility and the user's actual account jurisdiction must be verified. Sources: Coinbase Help, “Transitioning from Coinbase Commerce to Coinbase Business”; Coinbase Business Checkouts documentation. **Do not schedule or claim a Coinbase crypto launch until a currently available provider is selected and approved.** Keep the provider-neutral crypto adapter and the desired USDT/USDC experience; Coinbase Business is a candidate successor only, not an approved replacement.

No live merchant onboarding, payment credentials, checkout, real charge or funds movement is authorized by this architecture update.

**Solo-developer constraint:** do not make company incorporation or a mainland-China filing an architectural prerequisite. Provider eligibility and jurisdiction-specific legal/tax duties remain dependent on actual provider terms and the user's location.

Model-provider billing remains separate from platform Credits. Credits are for 聚合体 products only.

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
- **Payment Provider Adapters:** follow the staged rollout in §4 and its authoritative payment contract below; this module list does not define a separate vendor sequence.
- **Cloud Control Plane:** minimal identity, entitlement sync, update distribution, optional coordination, and abuse/security controls.
- **Workbench / Project Workspace:** local project isolation, task manifests, checkpoints, verification, audit, and delivery.
- **Localization:** English default (en), Simplified Chinese secondary (zh-CN), stable error codes, translated display strings.

No module may bypass the relevant boundary by directly coupling product logic to a payment SDK, identity provider, model provider, or cloud database.

## 7. Architecture acceptance gates

These are new global architecture gates. They do not replace, renumber, or reduce existing Workbench 14-item, AgentOS, UEAP, security, or historical acceptance denominators.

- **GPA-01 — Product boundary:** product subscription billing is independent from BYOA model-provider billing.
- **GPA-02 — Identity readiness:** Email, Google, and Apple sign-in fit one provider-neutral account and account-linking model.
- **GPA-03 — Provider-neutral billing:** use the Paddle card + Alipay Credits top-up first launch, a provider-neutral USDT/USDC crypto phase targeted approximately 2–3 weeks later only after a currently available provider is selected, and automatic recharge only after the Credits system is live, as defined in §4.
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
3. Verify Paddle individual-account and jurisdiction eligibility, card top-up support, Alipay approval/location/CNY restrictions, tax/payout requirements, and merchant responsibilities; then implement its first-launch top-up adapter behind the shared contract. Selection does not authorize merchant onboarding or live charges.
4. Implement the provider-neutral USDT/USDC top-up adapter as the planned second rollout approximately 2–3 weeks after first launch. Coinbase Commerce is sunset; select and approve a currently available provider before live checkout.
5. Establish the local secret vault and local Total Agent runtime; provider credentials remain in user-controlled local secure storage by default.
6. Establish English-first localization and stable machine-readable error-code conventions.
7. Verify local-first privacy, account recovery, entitlement restoration, and cross-device behavior. The Credits account and manual top-up ledger are part of the first launch; automatic recharge is deferred until the ledger and provider lifecycle are live and accepted.

## 9. Decision record

Confirmed by the product owner:
- Global market and USD-first commercialization.
- BYOA supports both official provider-account authorization and user API keys.
- Local-first Total Agent; serverless-first with a minimal cloud control plane.
- English-first product and documentation; Simplified Chinese second.
- Payment provider, channel priority, and Credits staging are owned exclusively by §4. No other document or historical decision record may override them.
- Do not require company incorporation or mainland-China filing as an architectural prerequisite; provider eligibility and local legal/tax duties remain jurisdiction-dependent.

## 10. Universal Agent Engine and scenario-based Agent products (user-confirmed 2026-12-06)

**Terminology and product boundary (confirmed 2026-12-07):** Universal Agent Engine / Total Agent is one product, not two products or a platform-plus-independent-root-agent stack. It has exactly one root orchestration Agent, also called the Total Agent, which is the policy-enforcing master gate. It coordinates all Scenario Agents and routes their authorized model, tool, workflow and knowledge capabilities. AgentOS remains the cognitive kernel of each individual Agent; Scenario Agents are bounded workloads coordinated by the Total Agent.

### P0–P7 relationship (reference, not a second roadmap)

The only build-priority sequence is [AI-TEAM-ROADMAP.md](./AI-TEAM-ROADMAP.md). This product document does not redefine or duplicate phase descriptions:
- P0–P6 establish the reusable execution and governance foundation of this one Total Agent product.
- Scenario Agents are bounded P1 workloads coordinated by the Total Agent.
- P7 is the final developer ecosystem for third-party Agent authoring, validation, trust, publishing and distribution; broad public marketplace/commercial surfaces follow accepted P0–P6 controls.
- The eight internal capability-module definitions belong only to [CORE-CAPABILITY-ARCHITECTURE.md](./CORE-CAPABILITY-ARCHITECTURE.md).
- Architecture-to-code mapping belongs only to [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](./ARCHITECTURE-VERIFIED-GAP-REGISTER.md); acceptance evidence belongs to [ACCEPTANCE.md](./ACCEPTANCE.md).

This is the already-approved P0–P7 vision, not a new product line, P8, or a new acceptance denominator.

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

## Canonical terminology — non-interchangeable terms

- **Total Agent / Universal Agent Engine:** two names for the same single product. It has exactly one root Agent—the Total Agent—which is the policy-enforcing master gate that coordinates all Scenario Agents. There is no separate Universal Agent Engine product plus a second Total Agent product.
- **AgentOS:** the cognitive kernel of one individual Agent. It is an internal technical capability, not a separate product and not the multi-Agent orchestrator.
- **Eight capability modules:** internal technical responsibility boundaries of the platform. They are not eight products, product tiers, or a replacement for the three product layers.
- **P0–P7:** the one global engineering build-priority sequence. These are priorities/phases, not products, capability modules, or acceptance namespaces.

Never use “AI Team”, “AgentOS”, “eight modules”, or “P0–P7” interchangeably. The three product layers are the Universal Agent Engine / Total Agent, Scenario Agents, and the P7 Agent Developer Ecosystem.

## Architecture vocabulary and document authority

The architecture uses four orthogonal views. They must not be presented as competing module lists:

- **Three product layers** describe what the platform delivers: (1) Universal Agent Engine / Total Agent, (2) first-party and third-party Scenario Agents, and (3) the P7 Agent Developer Ecosystem / Agent Store.
- **Eight capability modules** describe the engine's internal responsibilities; their canonical definitions and interfaces live in CORE-CAPABILITY-ARCHITECTURE.md.
- **P0–P7** describe the single global build-priority sequence; the current roadmap lives in AI-TEAM-ROADMAP.md. P0–P6 form the reusable execution/governance foundation; P7 opens the developer ecosystem. Scenario Agents are P1 workloads, not another priority track.
- **Acceptance and audit ledgers** describe proof obligations, not product layers or roadmap phases. ARCHITECTURE-VERIFIED-GAP-REGISTER.md is the sole architecture-to-code crosswalk; ACCEPTANCE.md and the specialized AgentOS/Workbench ledgers retain their independent denominators.

Authority order: user-confirmed product decisions in this document → capability/module definitions in CORE-CAPABILITY-ARCHITECTURE.md → P0–P7 sequencing in AI-TEAM-ROADMAP.md → implementation mapping in ARCHITECTURE-VERIFIED-GAP-REGISTER.md → evidence/status in ACCEPTANCE.md. PROJECT-MEMORY.md and AGENT-CONTINUITY-AND-HANDOFF.md summarize and link to these sources; they do not redefine them. Historical dated snapshots remain evidence only where explicitly superseded.

The local-first rule applies to the **default control and execution location**, not to a prohibition on all cloud services: the user's local Total Agent owns planning/orchestration and default task execution; provider calls should use local credentials and direct supported provider paths where possible. Cloud services are optional, minimal, purpose-bound control-plane or provider-required callback components. Any remote execution or cloud copy of user content requires explicit authorization and must not silently move the default trust boundary.
