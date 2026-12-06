# Billing & Entitlements — contract-first implementation

**Status:** First provider-neutral contract + deterministic Mock Adapter slice implemented on an isolated branch. Not production-integrated and not accepted as live payment capability.

## Architecture alignment

This implementation follows the product-owner-confirmed direction in PR [#1080](https://github.com/tianxin1300/openmanus-gateway/pull/1080):

- The Billing & Entitlements core depends on internal contracts, not vendor SDKs.
- Four provider-neutral payment channel families are represented: Phase 1 supports Paddle card/USD subscriptions only; Phase 2 reserves Coinbase Payments for one-time USD-denominated USDT/USDC top-ups; Paddle Alipay one-time CNY top-ups are reserved alongside the later Credits phase subject to separate provider approval and customer-location rules; WeChat Pay remains a later regional channel. Crypto and regional channels are one-time only; no automatic recharge or saved payment methods.
- Apple App Store and Google Play remain separate store-billing adapters; Gumroad is optional.
- Product entitlements are distinct from BYOA model-provider usage and credentials.
- No live checkout, merchant onboarding, vendor credentials, real charge, crypto custody, or funds movement is included.

The architecture-to-implementation crosswalk and historical acceptance mapping is maintained in [ARCHITECTURE-VERIFIED-GAP-REGISTER.md](https://github.com/tianxin1300/openmanus-gateway/blob/docs/architecture-verified-gap-register-20261206/ARCHITECTURE-VERIFIED-GAP-REGISTER.md) (PR #667). That register is a separate Draft documentation workstream; this code slice does not claim that its mapping is merged into main.

## Code map

- billing/contracts.cjs
  - Provider-neutral channel metadata and phase/currency constraints.
  - Normalized order and verified-event shapes.
  - Adapter contract validation, event fingerprinting and order state transitions.
- billing/service.cjs
  - Order idempotency scoped to authenticated customer.
  - Checkout-session binding to order, provider and customer.
  - Webhook processing only after adapter verification.
  - Exact customer/order/session/provider/amount/currency matching.
  - Atomic event de-duplication, replay-conflict rejection and entitlement transitions.
  - Refund requests do not revoke entitlements; revocation waits for a verified refund event.
- billing/mock-adapter.cjs
  - Test-only HMAC-signed events and deterministic mock checkout/refund/reconciliation responses.
  - No network calls and no real payment side effects.
- billing/in-memory-store.cjs
  - Test-only transactional store used to verify atomic idempotency under concurrent event delivery.
  - Not a production persistence implementation.
- tests/billing-contracts.test.cjs, tests/billing-service.test.cjs
  - Contract, lifecycle, authorization binding, signature, replay, idempotency and refund regression cases.

## Security and lifecycle rules implemented

- The caller must pass a server-derived userId; checkout and refund operations verify ownership before acting.
- The adapter verifies the raw webhook signature before it can create an internally branded verified event.
- An unverified or forged event cannot grant or revoke an entitlement.
- Order identity, customer, provider, checkout session, exact amount and currency must all match.
- Duplicate event delivery is idempotent; reuse of one provider event ID with different content is rejected.
- Illegal/out-of-order state transitions are rejected.
- Entitlement grant follows verified payment success; entitlement revocation follows a verified refund event.
- Initial refund contract supports full-order refunds only; partial refunds require an explicit entitlement policy before implementation.
- Adapter-specific metadata is not used as a shared-domain assumption.

## Current limitations / next gates

1. The in-memory store is a test fixture. A production persistence adapter must provide atomic transaction/idempotency semantics and durable reconciliation.
2. Subscription renewal, grace period, cancellation-at-period-end, expiry and entitlement restoration require a dedicated lifecycle extension and tests.
3. Paddle first-launch card adapter is not implemented. Phase 1 is Paddle USD card subscriptions only; provider eligibility, merchant approval and end-to-end acceptance remain required before activation. Do not substitute Lemon Squeezy or Stripe without a new product decision.
4. Coinbase Payments crypto top-ups are reserved for Phase 2 and are not implemented. The selected asset direction is USDT/USDC, one-time only. USD-order quote binding, exact supported network allowlists, rate source, expiry, confirmations/finality, under/overpayment, refund and reconciliation remain open.
5. Alipay and WeChat Pay are reserved later-phase adapters only; no live regional collection is enabled.
6. Apple/Google store purchase verification and server notifications are separate adapter work.
7. The service is not wired to Worker routes, user-facing UI, or production entitlements. No account or payment data is persisted to Cloudflare.
8. No live vendor credentials or provider account were used.

## Verification status

- Targeted Node tests are defined in the two billing test files.
- Exact-SHA Actions verification is pending the pull-request workflow.
- No Build, dependency installation, production deployment, secret change, or Cloudflare resource mutation is part of this slice.
- GPA-01, GPA-03 and GPA-04 remain open until the complete billing lifecycle, adapter conformance and required evidence are accepted. This first contract/mock slice is implementation progress, not gate acceptance.
