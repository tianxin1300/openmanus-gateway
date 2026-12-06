# Agent Continuity & Project Handoff

**Snapshot:** 2026-12-06  
**Repository:** tianxin1300/openmanus-gateway  
**Main SHA checked:** 3cd5adc96314b7090d05c47539213338ee278361

## Product mission

Build a global, USD-first, English-first, BYOA multi-agent platform whose local-first Total Agent coordinates user-owned AI provider accounts, tools, projects, and workflows. The authoritative decision record is [GLOBAL-PRODUCT-ARCHITECTURE.md](./GLOBAL-PRODUCT-ARCHITECTURE.md).

## Non-negotiable direction

- BYOA supports both official provider account authorization and user-supplied API keys.
- The Total Agent, project context, memories, and provider secrets are local-first; cloud services are a minimal, serverless-first control plane, not the default user-data host.
- Email, Google, and Apple sign-in are first-version requirements.
- Define four provider-neutral channel adapters. Priority 1 first launch: Lemon Squeezy card/USD with USD-denominated orders. Priority 2: reserve crypto (USDT/BTC) capability and adapter slot from the first launch architecture; live checkout has a separate acceptance gate. Paddle and Stripe remain optional alternative card adapters. Later phase: Alipay and WeChat Pay for CNY/RMB collection. Coinbase Commerce and NOWPayments remain candidate crypto adapters. Apple App Store and Google Play are separate store adapters; Gumroad is optional.
- USD is the global public reference currency. Lemon Squeezy is the priority-1 first-launch card/USD direction; crypto (USDT/BTC) is priority 2 with an adapter slot reserved from initial architecture and live activation separately gated. Exact prices, billing periods, lifetime plans, and launch jurisdiction remain undecided.
- English is the default UI, error, API, log, and normative-document language; Simplified Chinese is secondary.
- Product subscription entitlements are separate from BYOA model-provider usage charges.

## Current execution boundaries

- PR #407 (docs/dependency-isolation-policy-20261204) is an existing documentation workstream, but it is 24 commits behind current main and diverged (126 ahead / 24 behind at the 2026-12-06 check). Do not append new work to that stale branch without first reconciling its history and conflicts.
- The current product-architecture documentation work is isolated on docs/global-product-architecture-20261206, based on main SHA 3cd5adc96314b7090d05c47539213338ee278361.
- The Workbench automatic-repair Manifest reverse-authorization test work was explicitly paused on 2026-12-06. It is not accepted or complete.
- No production deployment, production configuration, Secrets, or live payment integration is authorized by this architecture decision.
- Do not trigger installation-dependent CI while the repository-wide installation freeze remains in force. Documentation checks and independent local/static work may continue.

## Required acceptance discipline

The new GPA-01–GPA-10 gates are separate from existing Workbench, AgentOS, UEAP, and security acceptance namespaces. They begin as PLANNED / NOT YET ACCEPTED. A document update is not implementation; local/mock tests are not live vendor acceptance; live payment acceptance must never charge real users without explicit authorization.

Before the next implementation slice: refresh main and open PR state, inspect the relevant code and existing tests, select one genuine gap, implement on an isolated branch, add positive/negative/security tests, inspect failures, record exact SHA and evidence, and update this handoff. Do not merge main or deploy production without explicit authorization.


## 2026-12-06 — Latest commercial direction update

- USD is the global public pricing default. Priority 1 first launch: Lemon Squeezy for USD-denominated orders. Priority 2: crypto (USDT/BTC) capability and adapter slot reserved from the first launch architecture, with live checkout separately gated. Paddle and Stripe remain optional alternative card adapters. Later phase: Alipay and WeChat Pay accept CNY/RMB through regional configuration; USD remains the global default.
- Distribution targets Apple App Store and Google Play. Four provider-neutral direct-payment channel families are reserved. Priority 1 first launch enables Lemon Squeezy card/USD with USD-denominated orders. Priority 2 reserves crypto (USDT/BTC) capability and adapter slot from the first launch architecture; live checkout has a separate acceptance gate. Paddle and Stripe remain optional alternative card adapters. Later phase enables Alipay and WeChat Pay for CNY/RMB collection. Coinbase Commerce and NOWPayments are candidate crypto adapters; Gumroad remains optional.
- Do not make company incorporation or mainland-China filing an architectural prerequisite. Provider account eligibility, KYC, tax documentation, payout availability, and legal duties remain dependent on jurisdiction and provider rules; do not promise universal individual-account eligibility.
- Exact price points, packaging, cadence, and launch jurisdiction remain undecided. Lemon Squeezy is the priority-1 first-launch card/USD direction; no live payment integration, merchant onboarding or real charge is authorized by this clarification.


## Cryptocurrency payment channel reservation (2026-12-06)

Reserve a provider-neutral Crypto Payment Adapter as priority 2 from the first-launch architecture within Billing & Entitlements. The adapter slot and contract must exist from launch; live checkout activation remains separately gated. It must not bypass the shared order and entitlement lifecycle. Before any production integration, define and test supported asset/network allowlists, quote currency and expiry, exchange-rate source and volatility handling, payment-address/invoice binding, confirmation/finality policy, underpayment/overpayment/expiry handling, idempotent event processing, replay protection, refund/charge-dispute policy where applicable, reconciliation, sanctions/AML and jurisdictional compliance responsibilities, and provider custody/security boundaries. Never request or store users' seed phrases or private keys. Prefer a regulated payment processor or a narrowly scoped non-custodial integration only after an explicit vendor/jurisdiction decision. Cryptocurrency receipts must remain separate from BYOA provider credentials and model-usage charges.

This is an architectural reservation only: USDT and BTC are the requested crypto asset families, but exact supported networks, selected processor, wallet/custody model, accounting treatment, and live integration are not selected or accepted. No real funds movement is authorized.


## Payment abstraction correction — 2026-12-06

The Billing & Entitlements core must expose provider-neutral contracts and must not hard-code a vendor. Priority 1 first-launch card/USD direction: Lemon Squeezy. Priority 2: reserve crypto (USDT/BTC) capability and adapter slot from initial architecture; Coinbase Commerce and NOWPayments are candidates only and live activation requires a separate gate. Paddle (Merchant of Record) and Stripe (direct processing) are optional alternative card adapters, not selected fallbacks. Alipay and WeChat Pay are later CNY/RMB regional adapters. Apple App Store and Google Play are separate store-billing adapters; Gumroad is optional. USD remains the global public reference currency. No live payment integration, merchant onboarding, credentials, or real funds movement is authorized.


---

## GPT handoff — architecture mapping and implementation backlog (2026-12-06)

**Handoff status:** Architecture decisions are synchronized; the complete implementation-to-architecture mapping is NOT DONE. This section is the current execution queue. It must be refreshed against live repository state before each new work session.

### 1. Verified repository / PR snapshot

- Repository: `tianxin1300/openmanus-gateway`.
- Current documentation workstream: PR [#1080](https://github.com/tianxin1300/openmanus-gateway/pull/1080), branch `docs/global-product-architecture-20261206`.
- PR #1080 was rechecked at handoff time: **OPEN + DRAFT + UNMERGED**.
- Exact branch HEAD at the recheck: `77ab5b3d40b1634a779cf6aee8eff4840d533e39`.
- PR base was reported as `main` at `3cd5adc96314b7090d05c47539213338ee278361`. Recheck current main before further changes; this is a snapshot, not a guarantee that main has not moved.
- Root `AGENTS.md` was not found at this branch/ref (GitHub contents API returned 404). Do not invent its contents; check whether repository instructions exist at another path or on the refreshed base branch.
- Core decision documents already synchronized on this branch: `GLOBAL-PRODUCT-ARCHITECTURE.md`, `PRODUCT-VISION.md`, `CORE-CAPABILITY-ARCHITECTURE.md`, `AGENTOS-COGNITIVE-ARCHITECTURE.md`, `PROJECT-MEMORY.md`, `ACCEPTANCE.md`, and this handoff file.
- Exact-HEAD Actions evidence was found for run `47667271307` on this SHA: L1 unit tests **PASS**; L3 GitHub lifecycle and Workbench merge API E2E **PASS**; L2 affected-module tests **SKIPPED / not required for this docs-only change**; L4 browser/device/isolated-preview matrix **SKIPPED**. This is not full product acceptance, not payment implementation evidence, and not an architecture-mapping result.
- No merge, production deployment, live payment integration, merchant onboarding, real charge, or funds movement is authorized by this handoff.

### 2. First priority — complete the architecture-to-implementation mapping

Do not start by adding another broad architecture narrative. Produce one evidence-backed capability matrix by inspecting current `main`, all relevant open/frozen/closed PR material, implementation files, tests, and existing acceptance records.

For each capability, record:
- Target architecture requirement and stable gate / capability ID.
- Current implementation location (real file paths, exported functions/classes/routes and relevant line ranges).
- Existing tests and their actual scope.
- Historical acceptance evidence (PR, full commit SHA, workflow run/job, runtime evidence where applicable).
- Status using distinct values: `IMPLEMENTED`, `PARTIAL`, `MISSING`, `RISK`, `PLANNED`, or `ACCEPTED`. Do not infer `ACCEPTED` from code presence or a single passing test.
- Concrete gap, dependency, remediation slice, negative/security test, and acceptance criteria.

Map at least these architecture domains and their cross-cutting dependencies:

1. AI Team Orchestrator — multi-agent task decomposition, delegation, handoff, coordination, independent review, stop/cancel/recovery.
2. AgentOS / Unified Cognitive Kernel — context assembly, memory, planning, reasoning, model selection, bounded tool use.
3. Model & Runtime Gateway / BYOA — official provider-account authorization AND user-supplied API-key modes; provider account ownership, lifecycle, scopes, revocation, capability grants, routing, usage boundary.
4. Workbench / Project Workspace — project admission, `CODE_REPOS` whitelist, task Manifest, repo/ref/path/network scope, task binding, checkpoints, verification, delivery evidence, authorization re-checks and bypass resistance.
5. Tool Hub — tool registry/capabilities, server-side authorization, resource scopes, approval binding, default-deny, audit and secret redaction.
6. Workflow Engine — task lifecycle, durable state, idempotency, concurrency, retries, cancellation, recovery, scheduling and event lineage.
7. Trust & Governance — stable Actor, authorization context, policy decisions, approvals, audit events, correlation IDs, replay resistance and evidence queries.
8. Knowledge & Observability — local-first memory/project context, provenance, retention, diagnostics, telemetry minimization and traceability.
9. Identity and account recovery — Email, Google, Apple, provider-neutral identity, account linking, session/device lifecycle.
10. Billing & Entitlements — product subscription separation from BYOA model-provider usage, provider-neutral orders/events/refunds/entitlements and payment adapters.
11. Localization and global readiness — English-first UI/errors/API/logs/docs, stable error codes/localization keys, time zones, regional availability and privacy obligations.
12. Local-first runtime and data custody — local Total Agent, local provider-secret vault, local project/memory defaults, minimal cloud control plane, explicit cloud sync/remote execution consent.
13. Cross-platform onboarding and distribution — mobile/desktop identity, entitlement restoration, Apple App Store and Google Play store adapters.

The matrix must map existing Workbench 14-item, Workbench hard-constraint, AgentOS UCK, UEAP, security and historical acceptance denominators without renumbering, shrinking, or silently replacing them. Reconcile already-accepted work into a frozen completed inventory so it is not rebuilt. Include relevant PRs regardless of Draft/closed/frozen state; compare current base/head and patches before classifying a feature as absent or duplicated.

### 3. Known unresolved work — do not mark complete

- **Workbench Manifest reverse-authorization / third-item audit:** remains unresolved and was explicitly paused. Prior discussion found test fixtures that do not consistently model real task Manifest constraints and tests that can simulate success without proving the real Worker authorization chain. Resume only after the architecture mapping identifies the exact current code path and acceptance scope. Tests must prove server-side authorization, project/repo/ref/path/network scope, task-to-Manifest binding, default-deny, revalidation at the final side-effect boundary, and resistance to direct-route/provider-gateway/legacy-entry bypasses. Mocked helper success alone is insufficient.
- **Unified Audit Core / UEAP cross-entry continuity:** documentation describes the target, but code coverage across all entry points, stable actor/authorization context, task/correlation/agent-run IDs, event continuity, queryability and failure/denial/cancel evidence still require code-level mapping and proof. Do not infer system-wide completion from Workbench or one provider adapter.
- **Global Product Architecture gates GPA-01–GPA-10:** all remain `PLANNED / NOT YET ACCEPTED` until each has implementation references, positive and negative/security tests, exact-SHA evidence, and explicit gate-level review. They do not replace existing acceptance denominators.
- Do not reopen already frozen work or rerun old failed workflows without first identifying a current, changed target SHA and a specific reason.

### 4. Payment implementation sequence — mandatory order

**Current state:** Architecture and phase decisions only. No payment runtime implementation is claimed.

1. **First: provider-neutral payment contract + Mock Adapter.**
   - Inspect existing billing/order/subscription/entitlement code before adding abstractions.
   - Define internal contracts for order/payment intent, checkout session, verified payment event, refund/revocation, subscription change, reconciliation, idempotency and entitlement grant/revoke.
   - Keep the billing core vendor-neutral; provider-specific metadata must be namespaced and must not leak into shared domain assumptions.
   - Implement deterministic Mock Adapter(s) and contract tests first. Cover valid success, rejection, malformed/forged event, invalid signature/authenticity result, replay, duplicate delivery/idempotency, out-of-order events, account/order mismatch, amount/currency mismatch, expiry, under/overpayment, refund/revocation, subscription renewal/cancellation/expiry and default-deny entitlement behavior.
   - No real vendor SDK, credentials, checkout or charge is needed for this phase.

2. **Second: reserve crypto from the first launch; Stripe remains an optional future card adapter.**
   - Crypto (USDT/BTC) is priority 2 and its provider-neutral capability/adapter slot must exist from the first launch architecture; actual live checkout is gated separately.
   - Stripe remains an optional future direct card/USD adapter, not a launch dependency.
   - Crypto reserved asset families: USDT and BTC; exact networks and processor remain undecided. The capability is reserved from first launch; actual live checkout activation is separately gated. Select a processor only after provider, jurisdiction, custody and security review; Coinbase Commerce and NOWPayments are candidates, not a decision to integrate both.
   - Orders/public reference pricing remain USD-denominated. Crypto quote records must bind the USD order to exact asset/network amount, quote currency/rate/source/expiry and payment invoice/address; never treat USDT networks as interchangeable.
   - Before production, cover allowlists, finality/confirmations, under/overpayment, expiry, replay/idempotency, reconciliation, refunds/disputes where applicable, sanctions/AML and custody boundaries. Never request/store seed phrases or private keys.
   - Vendor-specific live acceptance is a separate later gate and requires explicit authorization.

3. **Third: later regional adapters — Alipay and WeChat Pay.**
   - Activate only in a later phase for CNY/RMB collection, after regional eligibility/compliance and provider review.
   - USD remains the global public pricing default; regional presentment/settlement currency is explicit configuration and recorded per transaction.
   - Do not implement these ahead of the provider-neutral contract and initial adapters.

4. Apple App Store and Google Play are separate store-billing adapters with their own purchase verification and server-notification lifecycles. Gumroad is optional. Lemon Squeezy is the priority-1 first-launch card provider. Crypto is priority 2 and reserved in the first-launch architecture; Paddle and Stripe are optional alternative card adapters, not selected fallbacks. These are not reasons to bypass the shared billing contract.

### 5. Execution order after this handoff

1. Refresh live PR #1080 state, exact head SHA, current main SHA, open PR list, relevant branches and latest Actions runs. Confirm this branch is still based on the expected main and identify conflicts/drift.
2. Read current project instructions and authoritative docs, including `PROJECT-MEMORY.md`, `ACCEPTANCE.md`, `GLOBAL-PRODUCT-ARCHITECTURE.md`, `CORE-CAPABILITY-ARCHITECTURE.md`, `AGENTOS-COGNITIVE-ARCHITECTURE.md`, `AGENTOS-AUDIT-GOVERNANCE.md`, `DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF.md`, and relevant module-specific documents.
3. Build the evidence-backed architecture capability matrix and completed/partial/missing/risk inventory. This is the next required deliverable; do not skip directly to payment adapters.
4. Reconcile matrix entries against existing acceptance history and all relevant PR patches; freeze already accepted capabilities with exact evidence.
5. Select one highest-priority, independently implementable real code gap. Implement on an isolated branch; do not change unrelated UI or add unnecessary frameworks/dependencies.
6. Add targeted positive, negative, authorization, scope, replay, bypass and recovery tests appropriate to that slice. Run available L1/L2 and permitted L3/L4 independently; inspect full failure logs before any retry.
7. Record exact full SHA, test scope, workflow run/job, skipped/blocked layers and residual risks. Update this handoff and the authoritative acceptance record from evidence.
8. Continue to the payment contract + Mock Adapter only after confirming the existing billing implementation and documenting the actual gap. Then follow the payment sequence above.

### 6. Hard boundaries

- PR #1080 remains Draft and unmerged unless the product owner explicitly authorizes merge.
- No production deployment, production configuration change, secret change, real Cloudflare resource mutation, merchant onboarding, live payment, real charge, crypto custody or funds movement without separate explicit authorization.
- Preserve the existing installation/dependency freeze and Build-disabled policy; do not run installation or Build steps in violation of repository policy.
- Missing remote credentials or live vendor access may limit only the corresponding external acceptance layer. Continue local contracts, Mock Adapter, static checks and deterministic tests.
- Distinguish architecture decision, code implementation, commit, test pass, acceptance, merge, deployment and production health. A document update or a passing subset is never whole-project acceptance.


---

## 2026-12-06 execution update — architecture crosswalk found and billing contract started

### Architecture mapping: reuse the existing register, do not create a duplicate

- A pre-existing architecture mapping workstream was discovered: PR #667, branch `docs/architecture-verified-gap-register-20261206`, file `ARCHITECTURE-VERIFIED-GAP-REGISTER.md`.
- That register already maps the original P0–P7, AG-01–AG-10, historical acceptance and ProviderAccount / Agent Team boundaries. A new GPA-01–GPA-10 crosswalk was appended there; do not create a second architecture matrix.
- PR #667 current head after the crosswalk append: `c109b269d2a0e152f1bd3b312b4e02000866bc85`. It remains OPEN / DRAFT / UNMERGED. Its earlier exact-head run `47589080533` belongs to the prior head `43275b6...`, not the new crosswalk head; new exact-SHA evidence is not yet available.
- The GPA crosswalk records main as password login/register only, no verified Google/Apple account linking or recovery, no product billing subsystem, no local Total Agent integration, and no established English-first localization framework. It distinguishes main evidence from implementation present only on open PR branches.
- PR #667 and PR #1080 both target main and overlap on normative architecture documents. Reconcile their document overlap into one canonical integration path before merging either; do not treat either Draft branch as main.

### Payment implementation: first contract + Mock Adapter slice

- PR #1095: https://github.com/tianxin1300/openmanus-gateway/pull/1095
- Branch: `feat/billing-contracts-mock-20261206`
- Current head at this update: `b9e64c584d4b83b52cadffc762f82bd987b7abf0`.
- Added provider-neutral contracts, billing service, test-only HMAC Mock Adapter, test-only transactional in-memory store, and 24 targeted contract/service tests (7 contract tests + 17 service tests).
- Coverage includes channel phase/currency rules, order idempotency, customer-bound checkout/refund, adapter signature verification, exact provider/order/session/amount/currency binding, replay conflict, atomic duplicate webhook delivery, legal state transitions, entitlement grant/revocation and refund idempotency.
- First exact-head run `47669500192` failed on a missing parenthesis in amount validation; fixed on the next SHA. Run `47669663064` then exposed one test-predicate bug (the rejection helper did not return true); all 853 L1 tests passed on subsequent old head `fd9f2b6...` in run `47669741271`.
- The current head `b9e64c5...` includes additional checkout/refund idempotency changes; exact-head run `47669925467` is in progress. Do not reuse the older L1 PASS as current-head evidence.
- L2 was skipped by the impact plan; L4 was skipped. L3 is independently scheduled by the workflow and must be checked on the current exact SHA.
- This is not a live payment implementation and does not complete GPA-01/03/04. No Worker routes, production persistence, vendor SDKs, merchant credentials, real charges or funds movement are included.

### Active branch topology warning

- PR #721 is based on an older ProviderAccount parent than the current #679 head. The comparison showed branch divergence, not a clean fast-forward.
- PR #953 / #951 / #952 are based on an older #721 base; PR #978 is stacked on #953. These branches must be reconciled and their unique code deduplicated before integration. Do not infer composability from separate PR test runs.
- The Workbench Manifest reverse-authorization / third-item audit remains explicitly paused and unaccepted. This general progress instruction does not silently lift that pause.

### Next execution steps

1. Inspect PR #1095 run `47669925467` to completion; if L1 fails, read the failing test/log and fix the root cause before another run. Confirm L3 separately.
2. Update PR #1095 body and this handoff with the current exact SHA and actual test layers; keep Draft.
3. Reconcile #667 / #1080 documentation overlap and branch dependencies before any merge decision.
4. Continue payment contract closure with subscription lifecycle, durable transaction-store contract and reconciliation tests; implement the Lemon Squeezy adapter first, then the crypto adapter after its separate gate.
5. Keep Lemon Squeezy as priority-1 first-launch provider. Crypto is priority 2 and its capability is reserved from first launch; Paddle and Stripe are optional alternative card adapters. Alipay + WeChat Pay remain later-phase CNY adapters. No live vendor onboarding or real payment is authorized.


---

## 2026-12-06 latest evidence correction — supersedes earlier handoff snapshots

This section supersedes earlier head/run values in this file where they conflict.

- **Architecture register PR #667:** current head `64190fbe9f3a607946a421fafa434c01ddbcf2ba`; GPA-01–GPA-10 crosswalk is appended to the existing P0–P7 / AG-01–AG-10 register. It remains Draft/unmerged. The earlier #667 exact-head runs do not apply to this newest mapping SHA; no exact-SHA Actions run was found for this mapping commit.
- **Global architecture PR #1080:** before this handoff append, head was `0de249fbd5c89f0327dc4d71eb9e71db6ffa96ed`; this new handoff append creates another docs-only head. It remains Draft/unmerged; do not infer CI pass from earlier docs commits.
- **Billing contract PR #1095:** current head `2ab2b66e9762e52ae75ff8fe9390efa85382055c`; exact-head Run `47670243159` completed SUCCESS.
  - L1 PASS: 24 targeted tests.
  - L2 PASS: 32 targeted integration/regression tests, including all 17 billing-service tests.
  - L3 PASS: GitHub branch/PR lifecycle and Workbench merge/CAS API E2E; disposable refs were cleaned and main SHA remained unchanged.
  - L4 SKIPPED by impact plan; no browser/device/preview acceptance was required for this server-side contract slice.
  - The earlier first-run syntax failure and later assertion-helper failure were fixed on subsequent SHAs. The L2 planner gap was then fixed and verified on this exact head.
- PR #1095 remains Draft/unmerged. This is exact-SHA mock/contract verification only. The in-memory store is not production persistence; no live payment vendor, Stripe SDK, crypto processor, merchant credential, Worker route, checkout, charge or funds movement exists.
- **Payment next gate:** before Stripe/crypto adapters, complete subscription lifecycle semantics, durable store contract, reconciliation and provider-event ordering policy. Implement the Lemon Squeezy adapter first. Then implement the crypto adapter after the shared contract and crypto-specific provider, asset/network, custody, security, and jurisdiction gates are accepted. Alipay and WeChat Pay remain later CNY phase.
- The Workbench Manifest reverse-authorization / third-item audit remains paused and unaccepted. Do not silently resume it or count this billing work toward Workbench acceptance.
- Active ProviderAccount/Local Runtime PR branches remain non-linear/behind their current parent heads as recorded in the architecture register. Reconcile their dependency chain before integration; do not stack new work on stale parents.


## P0–P7 final vision clarification — scenario Agents and third-party publishing (2026-12-06)

The user's confirmation clarifies that the universal Agent orchestration engine, pluggable commercial scenario Agents, and third-party developer Agent publishing are **the existing P0–P7 final vision**, not a new product direction or additional roadmap.

Preserve the original priority boundaries:
- P0: complete existing AgentOS/Gateway/Runtime/Workbench and foundational commitments.
- P1: AI Team Orchestrator — Total Agent plans, delegates, coordinates, reviews, recovers and delivers specialist Agent work. Scenario-specific Agent teams are workloads on this same orchestrator.
- P2: Model & Runtime Gateway.
- P3: Tool Hub.
- P4: Workflow Engine.
- P5: Trust & Governance.
- P6: Knowledge & Observability.
- P7: open infrastructure and ecosystem — Agent Manifest/Capability, lifecycle/interoperability, Registry/discovery, trust/signing, compatibility, third-party developer authoring/validation/publishing/distribution, and longer-term Agent Network.

Agent Builder and an Agent catalogue/marketplace are P7 ecosystem surfaces, sequenced after P0–P6 foundations and real interoperability needs; do not create P8 or elevate marketplace ahead of the core execution/governance loop. First-party scenario packages can exercise P0–P6; third-party packages are admitted through P7 contracts and P5 trust controls. Neither can override identity, tenant isolation, user consent, tool/resource scope, audit, safety or final side-effect validation.

The GLOBAL-PRODUCT-ARCHITECTURE.md section 'Universal Agent Engine and scenario-based Agent products' now includes this explicit P0–P7 crosswalk. The existing ARCHITECTURE-VERIFIED-GAP-REGISTER.md remains the single architecture-to-code crosswalk; do not create a duplicate matrix or alter any P0–P7, AG-01–AG-10, AgentOS UCK, UEAP, Workbench or Audit Core acceptance denominator.

Status remains PRODUCT DIRECTION CONFIRMED / IMPLEMENTATION MAPPING AND ACCEPTANCE REQUIRED. This documentation update does not claim that the universal runtime, scenario package contract, Agent Builder, marketplace, or third-party publishing is implemented or accepted.


---

## 2026-12-06 — Handoff: three-layer P0–P7 Agent platform mapping

The user's final vision is a platform, not only a multi-model chat product:
- **Universal Agent Engine / Total Agent (one product):** the Total Agent is the engine's single root orchestration Agent and master gate; P0–P6 provide its foundations and authorized model/runtime, tool, workflow, governance and knowledge/observability capabilities.
- **Scenario Agents:** first-party and third-party domain packages executed as bounded P1 workloads on the same engine.
- **P7 Agent Developer Ecosystem:** Manifest/Capability standards, interoperability, developer SDK/authoring, validation, provenance/signing, Registry/discovery, publishing, distribution and later marketplace/commercial surfaces.

This clarifies the already-approved P0–P7 destination; do not add P8. Earlier 2026-12-03 statements in PRODUCT-VISION, AI-TEAM-ROADMAP, AgentOS Cognitive Architecture and PROJECT-MEMORY that deferred or excluded Marketplace are historical and superseded by the 2026-12-06 decision. P0–P6 execution/governance closure remains the engineering priority; P7 remains the final ecosystem destination.

Safety invariant: packages request capabilities but cannot grant themselves access. At runtime, resolve publisher/package identity, signature/version, user-owned ProviderAccount/AuthGrant or API-key grant, task/project scope, policy and human approval. Enforce least privilege, default deny, tenant isolation, audit, revocation, rollback and takedown. Paid certification or placement is not security approval.

Commercial pricing, commission, developer verification fees, user counts and revenue forecasts remain hypotheses. Lemon Squeezy is priority-1 first-launch platform card/USD; do not assume marketplace seller onboarding or split payouts. Creator payouts need separate vendor, legal, tax, dispute and accounting acceptance. BYOA model charges remain distinct from platform subscription/package entitlements.

Authoritative crosswalk: ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12 on PR #667 branch. No code implementation or acceptance is implied by these documentation updates.
## 2026-12-07 — GitHub-to-Agent Store architecture mapping handoff

The GitHub developer supply chain is now mapped into the existing P7 ecosystem in the architecture workstream:
- PR #667 owns the detailed P7 source/build/sign/Registry/install/run/revoke lifecycle and adversarial acceptance crosswalk in ARCHITECTURE-VERIFIED-GAP-REGISTER.md §12.8–§12.12.
- PR #667 AI-TEAM-ROADMAP adds the short P7 cross-reference.
- PR #1080 PRODUCT-VISION and CORE-CAPABILITY-ARCHITECTURE explain the GitHub / Universal Agent Engine / Agent Store responsibility boundary.
- GitHub Marketplace (GitHub Apps/Actions) is explicitly distinct from 聚合体 Agent Store (portable Scenario Agent packages).
- GitHub is the first source integration, not an exclusive publishing path; local SDK/CLI and other authorized Git providers remain in the P7 design.
- Source repositories and build scripts are untrusted. Import must pin immutable source, never execute in the user's runtime, isolate build jobs from secrets, sign immutable artifacts, and re-check user/task authorization at install and run.

**Status:** architecture mapping updated on the PR branches only. This does not complete the entire implementation-to-architecture matrix and does not claim GitHub import, isolated builder, artifact signing, Registry, Agent Store or creator payouts are implemented. No merge, production deployment, GitHub App registration, new OAuth scope, Marketplace listing or payment activation is included. PR #667 and #1080 remain Draft pending separate review and explicit merge authorization.

## Current architecture source map (2026-12-07)

Use the following authority boundaries; do not copy the full architecture into this handoff:
- Product decisions: GLOBAL-PRODUCT-ARCHITECTURE.md.
- Eight capability modules: CORE-CAPABILITY-ARCHITECTURE.md.
- Single P0–P7 roadmap: AI-TEAM-ROADMAP.md.
- Architecture-to-code crosswalk: ARCHITECTURE-VERIFIED-GAP-REGISTER.md.
- Acceptance evidence: ACCEPTANCE.md and specialized ledgers.

Three product layers, eight capability modules, P0–P7 priorities, and audit/acceptance namespaces are different views. Scenario Agents are P1 workloads; third-party publishing/distribution is P7. AgentOS is the single-Agent cognitive kernel; Total Agent is the team-level orchestrator. GitHub is an initial P7 source integration, not the runtime or exclusive publisher source; GitHub Marketplace is not the Agent Store.

## 2026-12-07 — Architecture documentation cleanup: PR ownership and verification discipline

The architecture documentation work is split across two existing Draft PRs with disjoint changed-file sets:

- **PR #1080 — product/module architecture:** [current PR](https://github.com/tianxin1300/openmanus-gateway/pull/1080). Owns GLOBAL-PRODUCT-ARCHITECTURE, PRODUCT-VISION, CORE-CAPABILITY-ARCHITECTURE, AGENTOS-COGNITIVE-ARCHITECTURE, PROJECT-MEMORY and this continuity handoff.
- **PR #667 — roadmap/crosswalk/evidence:** [current PR](https://github.com/tianxin1300/openmanus-gateway/pull/667). Owns AI-TEAM-ROADMAP, ARCHITECTURE-VERIFIED-GAP-REGISTER, ACCEPTANCE additions, AGENTOS-AUDIT-GOVERNANCE and DEVELOPMENT-CHAIN-STATUS-AND-HANDOFF. It also contains one targeted test-project merge-CAS fixture adjustment (accepted_paths/confirm_delete); no Worker runtime source changed.

**Last exact-head evidence snapshot before this handoff edit:**
- PR #667 head `d041fcaef227350e5b1e91c1d99c1237b67cdc0a`, Run [47679098721](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47679098721): L1 PASS; L2 NOT_REQUIRED; L3 PASS; L4 SKIPPED.
- PR #1080 head `2358c7f74b13fcbc88c6062212483f55debbb91c`, Run [47679474888](https://github.com/tianxin1300/openmanus-gateway/actions/runs/47679474888): L1 PASS; L2 NOT_REQUIRED; L3 PASS; L4 SKIPPED.
- Both exact-head workflow runs completed successfully. L4 was skipped; these are documentation verification runs, not product acceptance.

Always refresh each PR's live head SHA and latest exact-SHA Actions run before relying on this snapshot. PR descriptions are the current evidence pointer and must be updated after any subsequent branch commit. Both PRs remain Open + Draft and unmerged. Main remains `3cd5adc96314b7090d05c47539213338ee278361`; no production deployment, vendor onboarding, payment activation, GitHub App registration or Marketplace listing occurred.

The controlled Relay correctly detected that PR #1080's exact SHA already had an active automatic PR run and skipped the duplicate dispatch.
