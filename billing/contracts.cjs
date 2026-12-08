'use strict';

const VERIFIED_EVENT = Symbol('verified-payment-event');

const PAYMENT_CHANNELS = Object.freeze({
  card: Object.freeze({ phase: 'initial', orderCurrency: 'USD', assets: [] }),
  crypto: Object.freeze({ phase: 'later', orderCurrency: 'USD', assets: ['USDT', 'USDC'] }),
  alipay: Object.freeze({ phase: 'later', orderCurrency: 'CNY', assets: [] }),
  wechat_pay: Object.freeze({ phase: 'later', orderCurrency: 'CNY', assets: [] })
});

const PAYMENT_EVENT_TYPES = Object.freeze([
  'payment.succeeded',
  'payment.failed',
  'payment.cancelled',
  'payment.refunded'
]);

const ORDER_STATUSES = Object.freeze(['pending', 'paid', 'failed', 'cancelled', 'refunded']);

class BillingError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'BillingError';
    this.code = code;
    this.status = status;
  }
}

function fail(code, message, status) {
  throw new BillingError(code, message, status);
}

function requiredString(value, code, field, max = 180) {
  const result = String(value == null ? '' : value).trim();
  if (!result || result.length > max) fail(code, field + ' is required and must be at most ' + max + ' characters');
  return result;
}

function normalizeOrder(input, now = new Date().toISOString()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('BILLING_INVALID_ORDER', 'Order must be an object');
  const channelFamily = requiredString(input.channelFamily, 'BILLING_INVALID_CHANNEL', 'channelFamily', 32);
  const channel = PAYMENT_CHANNELS[channelFamily];
  if (!channel) fail('BILLING_UNSUPPORTED_CHANNEL', 'Unsupported payment channel');
  const currency = requiredString(input.currency, 'BILLING_INVALID_CURRENCY', 'currency', 3).toUpperCase();
  if (currency !== channel.orderCurrency) {
    fail('BILLING_CHANNEL_CURRENCY_MISMATCH', 'Order currency is incompatible with the selected payment channel');
  }
  const amountMinor = input.amountMinor;
  if (typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) fail('BILLING_INVALID_AMOUNT', 'amountMinor must be a positive safe integer');
  const purchaseType = input.purchaseType || 'one_time';
  if (!['one_time', 'subscription'].includes(purchaseType)) fail('BILLING_INVALID_PURCHASE_TYPE', 'Unsupported purchase type');
  if (purchaseType === 'subscription' && channelFamily !== 'card') {
    fail('BILLING_RECURRING_NOT_SUPPORTED_FOR_CHANNEL', 'This payment channel supports one-time purchases only');
  }
  return Object.freeze({
    orderId: requiredString(input.orderId, 'BILLING_INVALID_ORDER_ID', 'orderId', 120),
    userId: requiredString(input.userId, 'BILLING_INVALID_CUSTOMER', 'userId', 160),
    productId: requiredString(input.productId, 'BILLING_INVALID_PRODUCT', 'productId', 120),
    entitlementKey: requiredString(input.entitlementKey, 'BILLING_INVALID_ENTITLEMENT', 'entitlementKey', 160),
    idempotencyKey: requiredString(input.idempotencyKey, 'BILLING_INVALID_IDEMPOTENCY_KEY', 'idempotencyKey', 180),
    amountMinor,
    currency,
    channelFamily,
    purchaseType,
    status: 'pending',
    providerId: null,
    checkoutSessionId: null,
    checkoutSession: null,
    createdAt: String(input.createdAt || now),
    updatedAt: String(input.createdAt || now)
  });
}

function createVerifiedPaymentEvent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('BILLING_INVALID_EVENT', 'Payment event must be an object');
  const type = requiredString(input.type, 'BILLING_INVALID_EVENT_TYPE', 'type', 64);
  if (!PAYMENT_EVENT_TYPES.includes(type)) fail('BILLING_UNSUPPORTED_EVENT', 'Unsupported payment event type');
  const amountMinor = input.amountMinor;
  if (typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) fail('BILLING_INVALID_EVENT_AMOUNT', 'Event amount must be a positive safe integer');
  const event = {
    providerId: requiredString(input.providerId, 'BILLING_INVALID_PROVIDER', 'providerId', 80),
    eventId: requiredString(input.eventId, 'BILLING_INVALID_EVENT_ID', 'eventId', 180),
    orderId: requiredString(input.orderId, 'BILLING_INVALID_ORDER_ID', 'orderId', 120),
    customerId: requiredString(input.customerId, 'BILLING_INVALID_CUSTOMER', 'customerId', 160),
    paymentId: requiredString(input.paymentId, 'BILLING_INVALID_PAYMENT_ID', 'paymentId', 180),
    checkoutSessionId: requiredString(input.checkoutSessionId, 'BILLING_INVALID_SESSION', 'checkoutSessionId', 180),
    type,
    amountMinor,
    currency: requiredString(input.currency, 'BILLING_INVALID_CURRENCY', 'currency', 3).toUpperCase(),
    occurredAt: requiredString(input.occurredAt, 'BILLING_INVALID_EVENT_TIME', 'occurredAt', 64),
    providerSequence: Number.isSafeInteger(Number(input.providerSequence)) ? Number(input.providerSequence) : null
  };
  Object.defineProperty(event, VERIFIED_EVENT, { value: true, enumerable: false });
  return Object.freeze(event);
}

function isVerifiedPaymentEvent(value) {
  return !!(value && value[VERIFIED_EVENT] === true);
}

function assertPaymentAdapter(adapter) {
  const required = ['createCheckoutSession', 'verifyWebhook', 'refund', 'reconcile'];
  if (!adapter || typeof adapter !== 'object') fail('BILLING_INVALID_ADAPTER', 'Payment adapter is required');
  for (const method of required) {
    if (typeof adapter[method] !== 'function') fail('BILLING_INVALID_ADAPTER', 'Payment adapter missing ' + method);
  }
  requiredString(adapter.providerId, 'BILLING_INVALID_ADAPTER', 'providerId', 80);
  requiredString(adapter.channelFamily, 'BILLING_INVALID_ADAPTER', 'channelFamily', 32);
  if (!PAYMENT_CHANNELS[adapter.channelFamily]) fail('BILLING_INVALID_ADAPTER', 'Payment adapter channel is not supported');
  return adapter;
}

function assertOrderTransition(currentStatus, eventType) {
  const allowed = {
    pending: {
      'payment.succeeded': 'paid',
      'payment.failed': 'failed',
      'payment.cancelled': 'cancelled'
    },
    paid: {
      'payment.refunded': 'refunded'
    }
  };
  const next = allowed[currentStatus] && allowed[currentStatus][eventType];
  if (!next) fail('BILLING_INVALID_STATE_TRANSITION', 'Payment event is not valid for the current order state', 409);
  return next;
}

function paymentEventFingerprint(event) {
  return JSON.stringify([
    event.providerId, event.eventId, event.orderId, event.customerId,
    event.paymentId, event.checkoutSessionId, event.type,
    event.amountMinor, event.currency, event.occurredAt, event.providerSequence
  ]);
}

module.exports = {
  BillingError,
  PAYMENT_CHANNELS,
  PAYMENT_EVENT_TYPES,
  ORDER_STATUSES,
  normalizeOrder,
  createVerifiedPaymentEvent,
  isVerifiedPaymentEvent,
  assertPaymentAdapter,
  assertOrderTransition,
  paymentEventFingerprint
};
