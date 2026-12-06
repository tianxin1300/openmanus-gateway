'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BillingError,
  PAYMENT_CHANNELS,
  normalizeOrder,
  createVerifiedPaymentEvent,
  isVerifiedPaymentEvent,
  assertPaymentAdapter,
  assertOrderTransition
} = require('../billing/contracts.cjs');
const { MockPaymentAdapter } = require('../billing/mock-adapter.cjs');

function errorCode(fn, code) {
  assert.throws(fn, error => error instanceof BillingError && error.code === code);
}

test('BILLING-CONTRACT-001: four direct-payment channel families have explicit phase and currency boundaries', () => {
  assert.deepEqual(Object.keys(PAYMENT_CHANNELS), ['card', 'crypto', 'alipay', 'wechat_pay']);
  assert.equal(PAYMENT_CHANNELS.card.phase, 'initial');
  assert.equal(PAYMENT_CHANNELS.crypto.phase, 'later');
  assert.equal(PAYMENT_CHANNELS.alipay.phase, 'later');
  assert.equal(PAYMENT_CHANNELS.wechat_pay.phase, 'later');
  assert.equal(PAYMENT_CHANNELS.card.orderCurrency, 'USD');
  assert.equal(PAYMENT_CHANNELS.crypto.orderCurrency, 'USD');
  assert.equal(PAYMENT_CHANNELS.alipay.orderCurrency, 'CNY');
  assert.equal(PAYMENT_CHANNELS.wechat_pay.orderCurrency, 'CNY');
  assert.deepEqual(PAYMENT_CHANNELS.crypto.assets, ['USDT', 'USDC']);
});

test('BILLING-CONTRACT-002: normalize valid USD card order and exclude provider-specific fields', () => {
  const order = normalizeOrder({
    orderId: 'order-1', userId: 'user-1', productId: 'pro-monthly',
    entitlementKey: 'pro', idempotencyKey: 'checkout-1',
    amountMinor: 990, currency: 'usd', channelFamily: 'card'
  });
  assert.equal(order.currency, 'USD');
  assert.equal(order.status, 'pending');
  assert.equal(order.providerId, null);
  assert.equal(Object.hasOwn(order, 'apiKey'), false);
  assert.equal(Object.isFrozen(order), true);
});

test('BILLING-CONTRACT-003: reject invalid amount, currency, channel and purchase type', () => {
  const base = { orderId: 'o', userId: 'u', productId: 'p', entitlementKey: 'e', idempotencyKey: 'i', amountMinor: 100, currency: 'USD', channelFamily: 'card' };
  errorCode(() => normalizeOrder({ ...base, amountMinor: 0 }), 'BILLING_INVALID_AMOUNT');
  errorCode(() => normalizeOrder({ ...base, amountMinor: 1.5 }), 'BILLING_INVALID_AMOUNT');
  errorCode(() => normalizeOrder({ ...base, currency: 'EUR' }), 'BILLING_CHANNEL_CURRENCY_MISMATCH');
  errorCode(() => normalizeOrder({ ...base, channelFamily: 'unknown' }), 'BILLING_UNSUPPORTED_CHANNEL');
  errorCode(() => normalizeOrder({ ...base, purchaseType: 'freeform' }), 'BILLING_INVALID_PURCHASE_TYPE');
  errorCode(() => normalizeOrder({ ...base, channelFamily: 'crypto', purchaseType: 'subscription' }), 'BILLING_RECURRING_NOT_SUPPORTED_FOR_CHANNEL');
  errorCode(() => normalizeOrder({ ...base, channelFamily: 'alipay', currency: 'CNY', purchaseType: 'subscription' }), 'BILLING_RECURRING_NOT_SUPPORTED_FOR_CHANNEL');
  errorCode(() => normalizeOrder({ ...base, channelFamily: 'wechat_pay', currency: 'CNY', purchaseType: 'subscription' }), 'BILLING_RECURRING_NOT_SUPPORTED_FOR_CHANNEL');
});

test('BILLING-CONTRACT-004: regional channel contracts reserve CNY without activating live adapters', () => {
  const order = normalizeOrder({
    orderId: 'cn-1', userId: 'u', productId: 'p', entitlementKey: 'e',
    idempotencyKey: 'i', amountMinor: 1000, currency: 'CNY', channelFamily: 'alipay'
  });
  assert.equal(order.currency, 'CNY');
  assert.equal(PAYMENT_CHANNELS.alipay.phase, 'later');
  errorCode(() => normalizeOrder({
    orderId: 'cn-2', userId: 'u', productId: 'p', entitlementKey: 'e',
    idempotencyKey: 'i2', amountMinor: 1000, currency: 'USD', channelFamily: 'wechat_pay'
  }), 'BILLING_CHANNEL_CURRENCY_MISMATCH');
});

test('BILLING-CONTRACT-005: only verified events carry the internal verification brand', () => {
  const raw = { providerId: 'mock', eventId: 'evt', orderId: 'o', customerId: 'u', paymentId: 'pay', checkoutSessionId: 's', type: 'payment.succeeded', amountMinor: 100, currency: 'USD', occurredAt: new Date().toISOString() };
  assert.equal(isVerifiedPaymentEvent(raw), false);
  assert.equal(isVerifiedPaymentEvent(createVerifiedPaymentEvent(raw)), true);
  errorCode(() => createVerifiedPaymentEvent({ ...raw, type: 'client.payment_succeeded' }), 'BILLING_UNSUPPORTED_EVENT');
});

test('BILLING-CONTRACT-006: adapter must implement the full provider-neutral contract', () => {
  const adapter = new MockPaymentAdapter();
  assert.equal(assertPaymentAdapter(adapter), adapter);
  errorCode(() => assertPaymentAdapter({ providerId: 'broken', channelFamily: 'card' }), 'BILLING_INVALID_ADAPTER');
});

test('BILLING-CONTRACT-007: state machine rejects out-of-order and illegal payment transitions', () => {
  assert.equal(assertOrderTransition('pending', 'payment.succeeded'), 'paid');
  assert.equal(assertOrderTransition('paid', 'payment.refunded'), 'refunded');
  errorCode(() => assertOrderTransition('pending', 'payment.refunded'), 'BILLING_INVALID_STATE_TRANSITION');
  errorCode(() => assertOrderTransition('refunded', 'payment.succeeded'), 'BILLING_INVALID_STATE_TRANSITION');
});
