'use strict';

const {
  BillingError,
  normalizeOrder,
  isVerifiedPaymentEvent,
  assertPaymentAdapter,
  assertOrderTransition,
  paymentEventFingerprint
} = require('./contracts.cjs');

function fail(code, message, status = 400) {
  throw new BillingError(code, message, status);
}

function sameOrderIntent(existing, candidate) {
  return existing.userId === candidate.userId &&
    existing.productId === candidate.productId &&
    existing.entitlementKey === candidate.entitlementKey &&
    existing.amountMinor === candidate.amountMinor &&
    existing.currency === candidate.currency &&
    existing.channelFamily === candidate.channelFamily &&
    existing.purchaseType === candidate.purchaseType;
}

function defaultIdGenerator() {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.randomUUID !== 'function') fail('BILLING_ID_GENERATOR_UNAVAILABLE', 'A cryptographic UUID generator is required', 500);
  return cryptoApi.randomUUID();
}

function createBillingService({ adapter, store, clock = () => new Date().toISOString(), idGenerator = defaultIdGenerator } = {}) {
  assertPaymentAdapter(adapter);
  if (!store || typeof store.transaction !== 'function') fail('BILLING_INVALID_STORE', 'Atomic billing store is required');

  return Object.freeze({
    async createOrder(input) {
      const order = normalizeOrder({ ...input, orderId: input.orderId || 'ord_' + idGenerator() }, clock());
      if (order.channelFamily !== adapter.channelFamily) {
        fail('BILLING_ADAPTER_CHANNEL_MISMATCH', 'Order channel does not match configured adapter');
      }
      return store.transaction(async tx => {
        const existing = tx.findOrderByIdempotency(order.userId, order.idempotencyKey);
        if (existing) {
          if (!sameOrderIntent(existing, order)) fail('BILLING_IDEMPOTENCY_CONFLICT', 'Idempotency key was reused with a different order', 409);
          return existing;
        }
        tx.insertOrder(order);
        tx.setIdempotency(order.userId, order.idempotencyKey, order.orderId);
        return order;
      });
    },

    async createCheckout(orderId, userId) {
      const order = await store.transaction(async tx => tx.getOrder(String(orderId)));
      if (!order) fail('BILLING_ORDER_NOT_FOUND', 'Order does not exist', 404);
      if (!userId || order.userId !== String(userId)) fail('BILLING_CUSTOMER_MISMATCH', 'Authenticated customer does not own this order', 403);
      if (order.status !== 'pending') fail('BILLING_ORDER_NOT_PAYABLE', 'Order is not payable', 409);
      if (order.checkoutSession) return order.checkoutSession;
      const session = await adapter.createCheckoutSession(order, { idempotencyKey: order.idempotencyKey + ':checkout' });
      if (!session || session.providerId !== adapter.providerId ||
          session.channelFamily !== adapter.channelFamily ||
          session.orderId !== order.orderId || !session.checkoutSessionId) {
        fail('BILLING_INVALID_CHECKOUT_SESSION', 'Adapter returned an invalid checkout session', 502);
      }
      return store.transaction(async tx => {
        const current = tx.getOrder(order.orderId);
        if (!current || current.status !== 'pending') fail('BILLING_ORDER_NOT_PAYABLE', 'Order changed before checkout could be recorded', 409);
        if (current.checkoutSession) return current.checkoutSession;
        if (current.checkoutSessionId && current.checkoutSessionId !== session.checkoutSessionId) {
          fail('BILLING_CHECKOUT_SESSION_CONFLICT', 'Order already has a different checkout session', 409);
        }
        const updated = Object.freeze({
          ...current,
          providerId: adapter.providerId,
          checkoutSessionId: session.checkoutSessionId,
          checkoutSession: session,
          updatedAt: clock()
        });
        tx.setOrder(updated);
        return session;
      });
    },

    async processWebhook(input) {
      const event = await adapter.verifyWebhook(input);
      if (!isVerifiedPaymentEvent(event)) fail('BILLING_UNVERIFIED_EVENT', 'Adapter did not return a verified payment event', 401);
      if (event.providerId !== adapter.providerId) fail('BILLING_PROVIDER_MISMATCH', 'Verified event provider does not match adapter', 403);
      const eventKey = event.providerId + ':' + event.eventId;
      const fingerprint = paymentEventFingerprint(event);
      return store.transaction(async tx => {
        const previous = tx.getEvent(eventKey);
        if (previous) {
          if (previous.fingerprint !== fingerprint) fail('BILLING_EVENT_ID_CONFLICT', 'Provider event ID was reused with different content', 409);
          return Object.freeze({ duplicate: true, order: tx.getOrder(previous.orderId), entitlement: tx.getEntitlement(previous.entitlementKey) });
        }

        const order = tx.getOrder(event.orderId);
        if (!order) fail('BILLING_ORDER_NOT_FOUND', 'Payment event references an unknown order', 404);
        if (order.userId !== event.customerId) fail('BILLING_CUSTOMER_MISMATCH', 'Payment customer does not own this order', 403);
        if (order.providerId !== event.providerId) fail('BILLING_PROVIDER_MISMATCH', 'Payment provider does not match order', 403);
        if (order.checkoutSessionId !== event.checkoutSessionId) fail('BILLING_SESSION_MISMATCH', 'Payment session does not match order', 409);
        if (order.amountMinor !== event.amountMinor || order.currency !== event.currency) {
          fail('BILLING_AMOUNT_CURRENCY_MISMATCH', 'Verified payment amount or currency does not match order', 409);
        }

        const nextStatus = assertOrderTransition(order.status, event.type);
        const updatedOrder = Object.freeze({ ...order, status: nextStatus, paymentId: event.paymentId, updatedAt: clock() });
        tx.setOrder(updatedOrder);

        const entitlementKey = order.userId + ':' + order.entitlementKey;
        let entitlement = tx.getEntitlement(entitlementKey);
        if (event.type === 'payment.succeeded') {
          entitlement = Object.freeze({
            userId: order.userId,
            entitlementKey: order.entitlementKey,
            productId: order.productId,
            sourceOrderId: order.orderId,
            status: 'active',
            purchaseType: order.purchaseType,
            grantedAt: clock(),
            revokedAt: null
          });
          tx.setEntitlement(entitlementKey, entitlement);
        } else if (event.type === 'payment.refunded' && entitlement && entitlement.sourceOrderId === order.orderId) {
          entitlement = Object.freeze({ ...entitlement, status: 'revoked', revokedAt: clock() });
          tx.setEntitlement(entitlementKey, entitlement);
        }

        tx.setEvent(eventKey, Object.freeze({
          fingerprint,
          orderId: order.orderId,
          entitlementKey,
          type: event.type,
          processedAt: clock()
        }));
        return Object.freeze({ duplicate: false, order: updatedOrder, entitlement });
      });
    },

    async requestRefund(input) {
      const order = await store.transaction(async tx => tx.getOrder(String(input.orderId || '')));
      if (!order) fail('BILLING_ORDER_NOT_FOUND', 'Order does not exist', 404);
      if (!input.userId || order.userId !== String(input.userId)) fail('BILLING_CUSTOMER_MISMATCH', 'Authenticated customer does not own this order', 403);
      if (order.status !== 'paid') fail('BILLING_ORDER_NOT_REFUNDABLE', 'Only paid orders can be refunded', 409);
      const amountMinor = Number(input.amountMinor == null ? order.amountMinor : input.amountMinor);
      if (!Number.isSafeInteger(amountMinor) || amountMinor !== order.amountMinor) {
        fail('BILLING_INVALID_REFUND_AMOUNT', 'This initial contract supports full-order refunds only');
      }
      const refundId = String(input.refundId || 'ref_' + idGenerator());
      const refundKey = adapter.providerId + ':' + order.userId + ':' + refundId;
      const requestFingerprint = JSON.stringify([order.orderId, amountMinor, order.currency]);
      const existing = await store.transaction(async tx => tx.getRefund(refundKey));
      if (existing) {
        if (existing.requestFingerprint !== requestFingerprint) fail('BILLING_REFUND_ID_CONFLICT', 'Refund ID was reused with different details', 409);
        if (existing.status !== 'requested') return existing;
      } else {
        await store.transaction(async tx => tx.setRefund(refundKey, Object.freeze({
          providerId: adapter.providerId, refundId, orderId: order.orderId,
          amountMinor, currency: order.currency, status: 'requested', requestFingerprint
        })));
      }
      const result = await adapter.refund({ refundId, orderId: order.orderId, amountMinor, currency: order.currency, reason: String(input.reason || '') });
      if (!result || result.providerId !== adapter.providerId || result.refundId !== refundId ||
          result.orderId !== order.orderId || !['accepted', 'pending', 'succeeded'].includes(result.status)) {
        fail('BILLING_INVALID_REFUND_RESULT', 'Adapter returned an invalid refund result', 502);
      }
      const recorded = Object.freeze({ ...result, amountMinor, currency: order.currency, requestFingerprint });
      await store.transaction(async tx => tx.setRefund(refundKey, recorded));
      return recorded;
    },

    async reconcile(reference) {
      return adapter.reconcile({ reference: String(reference || '') });
    }
  });
}

module.exports = { createBillingService };
