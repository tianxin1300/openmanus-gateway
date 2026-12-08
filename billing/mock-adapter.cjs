'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
const {
  BillingError,
  createVerifiedPaymentEvent,
  normalizeOrder
} = require('./contracts.cjs');

function billingFail(code, message, status = 400) {
  throw new BillingError(code, message, status);
}

class MockPaymentAdapter {
  constructor(options = {}) {
    this.providerId = String(options.providerId || 'mock-payment').trim();
    this.channelFamily = String(options.channelFamily || 'card').trim();
    this._secret = String(options.signingSecret || 'local-mock-signing-secret-only');
    if (!this.providerId || !this.channelFamily || this._secret.length < 16) {
      billingFail('BILLING_INVALID_MOCK_CONFIG', 'Mock adapter configuration is invalid');
    }
    this._sessions = new Map();
    this._refunds = new Map();
  }

  async createCheckoutSession(orderInput, options = {}) {
    const order = normalizeOrder(orderInput);
    if (order.channelFamily !== this.channelFamily) {
      billingFail('BILLING_ADAPTER_CHANNEL_MISMATCH', 'Order channel does not match adapter');
    }
    const sessionId = 'mock_session_' + order.orderId;
    const session = Object.freeze({
      providerId: this.providerId,
      channelFamily: this.channelFamily,
      checkoutSessionId: sessionId,
      orderId: order.orderId,
      status: 'open',
      checkoutUrl: 'https://mock.invalid/checkout/' + encodeURIComponent(sessionId),
      idempotencyKey: String(options.idempotencyKey || ''),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString()
    });
    this._sessions.set(sessionId, session);
    return session;
  }

  signEvent(event) {
    const rawBody = JSON.stringify(event);
    const signature = 'sha256=' + createHmac('sha256', this._secret).update(rawBody, 'utf8').digest('hex');
    return Object.freeze({ rawBody, signature });
  }

  async verifyWebhook(input = {}) {
    const rawBody = Buffer.isBuffer(input.rawBody) ? input.rawBody.toString('utf8') : String(input.rawBody || '');
    const signature = String(input.signature || '');
    const expected = 'sha256=' + createHmac('sha256', this._secret).update(rawBody, 'utf8').digest('hex');
    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
      billingFail('BILLING_INVALID_SIGNATURE', 'Payment event signature verification failed', 401);
    }
    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      billingFail('BILLING_INVALID_EVENT_JSON', 'Payment event body is not valid JSON');
    }
    if (payload.providerId !== this.providerId) {
      billingFail('BILLING_PROVIDER_MISMATCH', 'Payment event provider does not match adapter', 403);
    }
    return createVerifiedPaymentEvent(payload);
  }

  async refund(input = {}) {
    const refundId = String(input.refundId || '').trim();
    const orderId = String(input.orderId || '').trim();
    const amountMinor = Number(input.amountMinor);
    if (!refundId || !orderId || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      billingFail('BILLING_INVALID_REFUND', 'Refund request is invalid');
    }
    if (this._refunds.has(refundId)) {
      const existing = this._refunds.get(refundId);
      if (existing.orderId !== orderId || existing.amountMinor !== amountMinor) {
        billingFail('BILLING_REFUND_ID_CONFLICT', 'Refund ID was reused with different details', 409);
      }
      return existing;
    }
    const result = Object.freeze({
      providerId: this.providerId,
      refundId,
      orderId,
      amountMinor,
      status: 'accepted'
    });
    this._refunds.set(refundId, result);
    return result;
  }

  async reconcile(input = {}) {
    return Object.freeze({
      providerId: this.providerId,
      reference: String(input.reference || ''),
      status: 'mock_unavailable',
      transactions: []
    });
  }
}

module.exports = { MockPaymentAdapter };
