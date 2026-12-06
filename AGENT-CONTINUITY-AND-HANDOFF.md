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
- Reserve provider-neutral Billing & Entitlements adapters for Stripe, Lemon Squeezy, and Apple App Store.
- USD-first pricing is configurable. Exact prices, billing periods, lifetime plans, and payment-vendor selection are deliberately undecided.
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

- USD is the default public price currency across website, product introduction, pricing, and checkout presentation; CNY/RMB is not the default. WeChat Pay is explicitly out of scope.
- Distribution targets Apple App Store and Google Play. Direct web payment adapters are reserved for Stripe, Lemon Squeezy, and Gumroad.
- Do not make company incorporation or mainland-China filing an architectural prerequisite. Provider account eligibility, KYC, tax documentation, payout availability, and legal duties remain dependent on jurisdiction and provider rules; do not promise universal individual-account eligibility.
- Exact price points, packaging, cadence, and first direct-payment vendor remain undecided. No live payment integration or real charge is authorized by this clarification.
