'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BillingError } = require('../billing/contracts.cjs');
const { MockPaymentAdapter } = require('../billing/mock-adapter.cjs');
const { InMemoryBillingStore } = require('../billing/in-memory-store.cjs');
const { createBillingService } = require('../billing/service.cjs');

let fixtureCounter = 0;

function makeHarness() {
  const adapter = new MockPaymentAdapter({ providerId: 'mock-card', channelFamily: 'card', signingSecret: 'test-only-secret-0123456789' });
  const store = new InMemoryBillingStore();
  let tick = 0;
  const service = createBillingService({ adapter, store, clock: () => new Date(Date.UTC(2026, 11, 6, 0, 0, tick++)).toISOString() });
  return { adapter, store, service };
}

async function makePaidOrder(harness, overrides = {}) {
  const order = await harness.service.createOrder({
    orderId: 'order-fixture-' + (++fixtureCounter),
    userId: 'user-1',
    productId: 'product-pro',
    entitlementKey: 'pro',
    idempotencyKey: 'idem-fixture-' + fixtureCounter,
    amountMinor: 1990,
    currency: 'USD',
    channelFamily: 'card',
    ...overrides
  });
  const session = await harness.service.createCheckout(order.orderId, order.userId);
  const event = {
    providerId: 'mock-card',
    eventId: 'evt-' + order.orderId,
    orderId: order.orderId,
    customerId: order.userId,
    paymentId: 'pay-' + order.orderId,
    checkoutSessionId: session.checkoutSessionId,
    type: 'payment.succeeded',
    amountMinor: order.amountMinor,
    currency: order.currency,
    occurredAt: '2026-12-06T00:00:00.000Z',
    providerSequence: 1
  };
  const signed = harness.adapter.signEvent(event);
  const result = await harness.service.processWebhook(signed);
  return { order, session, event, signed, result };
}

function assertBillingError(error, code) {
  assert.ok(error instanceof BillingError);
  assert.equal(error.code, code);
  return true;
}

test('BILLING-SERVICE-001: order creation is idempotent for the same owner and intent', async () => {
  const h = makeHarness();
  const input = { orderId: 'order-idem', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'same-key', amountMinor: 100, currency: 'USD', channelFamily: 'card' };
  const first = await h.service.createOrder(input);
  const second = await h.service.createOrder({ ...input, orderId: 'different-generated-id' });
  assert.equal(first.orderId, second.orderId);
  await assert.rejects(() => h.service.createOrder({ ...input, amountMinor: 200 }), error => assertBillingError(error, 'BILLING_IDEMPOTENCY_CONFLICT'));
});

test('BILLING-SERVICE-002: checkout session is bound to the exact order and provider', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-checkout', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  assert.equal(session.orderId, order.orderId);
  assert.equal(session.providerId, 'mock-card');
  const snapshot = await h.store.snapshot();
  assert.equal(snapshot.orders[0].checkoutSessionId, session.checkoutSessionId);
});

test('BILLING-SERVICE-003: verified success grants a product entitlement, not provider usage credit', async () => {
  const h = makeHarness();
  const { result } = await makePaidOrder(h);
  assert.equal(result.order.status, 'paid');
  assert.equal(result.entitlement.status, 'active');
  assert.equal(result.entitlement.userId, 'user-1');
  assert.equal(result.entitlement.entitlementKey, 'pro');
  assert.equal(Object.hasOwn(result.entitlement, 'providerApiKey'), false);
});

test('BILLING-SERVICE-004: invalid signature and malformed payload never change order or entitlement', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-signature', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  const signed = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'e', orderId: order.orderId, customerId: 'u', paymentId: 'p', checkoutSessionId: session.checkoutSessionId, type: 'payment.succeeded', amountMinor: 100, currency: 'USD', occurredAt: '2026-12-06T00:00:00Z' });
  await assert.rejects(() => h.service.processWebhook({ ...signed, signature: 'sha256=' + '0'.repeat(64) }), error => error.code === 'BILLING_INVALID_SIGNATURE');
  await assert.rejects(() => h.service.processWebhook({ rawBody: '{bad', signature: 'bad' }), error => error.code === 'BILLING_INVALID_SIGNATURE');
  const snapshot = await h.store.snapshot();
  assert.equal(snapshot.orders[0].status, 'pending');
  assert.equal(snapshot.entitlements.length, 0);
});

test('BILLING-SERVICE-005: signed but mismatched amount or currency is rejected', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-amount', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  for (const change of [{ amountMinor: 99 }, { currency: 'CNY' }]) {
    const signed = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'evt-' + JSON.stringify(change), orderId: order.orderId, customerId: 'u', paymentId: 'pay', checkoutSessionId: session.checkoutSessionId, type: 'payment.succeeded', amountMinor: change.amountMinor || 100, currency: change.currency || 'USD', occurredAt: '2026-12-06T00:00:00Z' });
    await assert.rejects(() => h.service.processWebhook(signed), error => error.code === 'BILLING_AMOUNT_CURRENCY_MISMATCH');
  }
  const snapshot = await h.store.snapshot();
  assert.equal(snapshot.orders[0].status, 'pending');
  assert.equal(snapshot.entitlements.length, 0);
});

test('BILLING-SERVICE-006: customer, provider, order and checkout-session binding are enforced', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-owner', userId: 'user-a', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  const variants = [
    { customerId: 'user-b', code: 'BILLING_CUSTOMER_MISMATCH' },
    { providerId: 'other-provider', code: 'BILLING_PROVIDER_MISMATCH' },
    { checkoutSessionId: 'other-session', code: 'BILLING_SESSION_MISMATCH' },
    { orderId: 'missing-order', code: 'BILLING_ORDER_NOT_FOUND' }
  ];
  for (const variant of variants) {
    const event = { providerId: 'mock-card', eventId: 'evt-' + variant.code, orderId: variant.orderId || order.orderId, customerId: variant.customerId || 'user-a', paymentId: 'pay', checkoutSessionId: variant.checkoutSessionId || session.checkoutSessionId, type: 'payment.succeeded', amountMinor: 100, currency: 'USD', occurredAt: '2026-12-06T00:00:00Z' };
    const signed = h.adapter.signEvent({ ...event, providerId: variant.providerId || event.providerId });
    await assert.rejects(() => h.service.processWebhook(signed), error => error.code === variant.code);
  }
});

test('BILLING-SERVICE-007: duplicate webhook delivery is idempotent and grants only once', async () => {
  const h = makeHarness();
  const { signed, result } = await makePaidOrder(h);
  const duplicate = await h.service.processWebhook(signed);
  assert.equal(result.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.order.status, 'paid');
  assert.equal((await h.store.snapshot()).entitlements.length, 1);
});

test('BILLING-SERVICE-008: provider event ID reuse with different content is rejected', async () => {
  const h = makeHarness();
  const { event } = await makePaidOrder(h);
  const altered = h.adapter.signEvent({ ...event, amountMinor: event.amountMinor + 1 });
  await assert.rejects(() => h.service.processWebhook(altered), error => error.code === 'BILLING_EVENT_ID_CONFLICT');
});

test('BILLING-SERVICE-009: out-of-order refund and repeated terminal events are rejected', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-ordering', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  const refund = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'refund-first', orderId: order.orderId, customerId: 'u', paymentId: 'pay', checkoutSessionId: session.checkoutSessionId, type: 'payment.refunded', amountMinor: 100, currency: 'USD', occurredAt: '2026-12-06T00:00:00Z' });
  await assert.rejects(() => h.service.processWebhook(refund), error => error.code === 'BILLING_INVALID_STATE_TRANSITION');
  const success = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'success-first', orderId: order.orderId, customerId: 'u', paymentId: 'pay', checkoutSessionId: session.checkoutSessionId, type: 'payment.succeeded', amountMinor: 100, currency: 'USD', occurredAt: '2026-12-06T00:00:00Z' });
  await h.service.processWebhook(success);
  const secondSuccess = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'success-second', orderId: order.orderId, customerId: 'u', paymentId: 'pay', checkoutSessionId: session.checkoutSessionId, type: 'payment.succeeded', amountMinor: 100, currency: 'USD', occurredAt: '2026-12-06T00:00:01Z' });
  await assert.rejects(() => h.service.processWebhook(secondSuccess), error => error.code === 'BILLING_INVALID_STATE_TRANSITION');
});

test('BILLING-SERVICE-010: verified refund request does not revoke entitlement until a verified refund event arrives', async () => {
  const h = makeHarness();
  const { order, session, result } = await makePaidOrder(h);
  const request = await h.service.requestRefund({ orderId: order.orderId, userId: order.userId, amountMinor: 1990, refundId: 'refund-1' });
  assert.equal(request.status, 'accepted');
  assert.equal(result.entitlement.status, 'active');
  const refundEvent = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'refund-confirmed', orderId: order.orderId, customerId: order.userId, paymentId: 'pay-' + order.orderId, checkoutSessionId: session.checkoutSessionId, type: 'payment.refunded', amountMinor: order.amountMinor, currency: order.currency, occurredAt: '2026-12-06T00:01:00Z' });
  const refunded = await h.service.processWebhook(refundEvent);
  assert.equal(refunded.order.status, 'refunded');
  assert.equal(refunded.entitlement.status, 'revoked');
});

test('BILLING-SERVICE-011: refund cannot exceed paid amount and cannot be requested for unpaid order', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-refund-unpaid', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  await assert.rejects(() => h.service.requestRefund({ orderId: order.orderId, userId: order.userId }), error => error.code === 'BILLING_ORDER_NOT_REFUNDABLE');
  const { order: paid } = await makePaidOrder(h);
  await assert.rejects(() => h.service.requestRefund({ orderId: paid.orderId, userId: paid.userId, amountMinor: paid.amountMinor + 1 }), error => error.code === 'BILLING_INVALID_REFUND_AMOUNT');
});

test('BILLING-SERVICE-012: concurrent duplicate webhook deliveries commit one entitlement', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-concurrent', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const session = await h.service.createCheckout(order.orderId, order.userId);
  const signed = h.adapter.signEvent({ providerId: 'mock-card', eventId: 'evt-concurrent', orderId: order.orderId, customerId: order.userId, paymentId: 'pay-concurrent', checkoutSessionId: session.checkoutSessionId, type: 'payment.succeeded', amountMinor: order.amountMinor, currency: order.currency, occurredAt: '2026-12-06T00:00:00Z' });
  const results = await Promise.all(Array.from({ length: 8 }, () => h.service.processWebhook(signed)));
  assert.equal(results.filter(x => !x.duplicate).length, 1);
  assert.equal(results.filter(x => x.duplicate).length, 7);
  assert.equal((await h.store.snapshot()).entitlements.length, 1);
});

test('BILLING-SERVICE-013: channel adapter cannot be used for a different payment family', async () => {
  const h = makeHarness();
  await assert.rejects(() => h.service.createOrder({ orderId: 'wrong-channel', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'CNY', channelFamily: 'alipay' }), error => error.code === 'BILLING_ADAPTER_CHANNEL_MISMATCH');
});

test('BILLING-SERVICE-014: checkout cannot be created after the order reaches a terminal state', async () => {
  const h = makeHarness();
  const { order } = await makePaidOrder(h);
  await assert.rejects(() => h.service.createCheckout(order.orderId, order.userId), error => error.code === 'BILLING_ORDER_NOT_PAYABLE');
});

test('BILLING-SERVICE-015: another customer cannot create checkout or refund an order', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-cross-user', userId: 'owner-a', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  await assert.rejects(() => h.service.createCheckout(order.orderId, 'owner-b'), error => error.code === 'BILLING_CUSTOMER_MISMATCH');
  await assert.rejects(() => h.service.requestRefund({ orderId: order.orderId, userId: 'owner-b' }), error => error.code === 'BILLING_CUSTOMER_MISMATCH');
});

test('BILLING-SERVICE-016: repeated checkout requests reuse one persisted provider session', async () => {
  const h = makeHarness();
  const order = await h.service.createOrder({ orderId: 'order-checkout-idem', userId: 'u', productId: 'p', entitlementKey: 'pro', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' });
  const first = await h.service.createCheckout(order.orderId, order.userId);
  const second = await h.service.createCheckout(order.orderId, order.userId);
  assert.equal(first.checkoutSessionId, second.checkoutSessionId);
  const snapshot = await h.store.snapshot();
  assert.equal(snapshot.orders[0].checkoutSessionId, first.checkoutSessionId);
});

test('BILLING-SERVICE-017: refund idempotency prevents duplicate provider refunds and rejects key reuse', async () => {
  const h = makeHarness();
  const { order } = await makePaidOrder(h);
  const first = await h.service.requestRefund({ orderId: order.orderId, userId: order.userId, amountMinor: order.amountMinor, refundId: 'refund-idem' });
  const second = await h.service.requestRefund({ orderId: order.orderId, userId: order.userId, amountMinor: order.amountMinor, refundId: 'refund-idem' });
  assert.equal(first.refundId, second.refundId);
  const other = await makePaidOrder(h);
  await assert.rejects(() => h.service.requestRefund({ orderId: other.order.orderId, userId: other.order.userId, amountMinor: other.order.amountMinor, refundId: 'refund-idem' }), error => error.code === 'BILLING_REFUND_ID_CONFLICT');
});
