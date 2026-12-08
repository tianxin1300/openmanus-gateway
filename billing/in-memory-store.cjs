'use strict';

// Test-only store. Production persistence must provide the same atomic transaction contract.
class InMemoryBillingStore {
  constructor() {
    this._state = {
      orders: new Map(),
      idempotency: new Map(),
      events: new Map(),
      entitlements: new Map(),
      refunds: new Map()
    };
    this._tail = Promise.resolve();
  }

  async transaction(callback) {
    let release;
    const previous = this._tail;
    this._tail = new Promise(resolve => { release = resolve; });
    await previous;
    const draft = {
      orders: new Map(this._state.orders),
      idempotency: new Map(this._state.idempotency),
      events: new Map(this._state.events),
      entitlements: new Map(this._state.entitlements),
      refunds: new Map(this._state.refunds)
    };
    const tx = {
      getOrder: id => draft.orders.get(id) || null,
      insertOrder: order => {
        if (draft.orders.has(order.orderId)) throw new Error('duplicate order id');
        draft.orders.set(order.orderId, order);
      },
      setOrder: order => draft.orders.set(order.orderId, order),
      findOrderByIdempotency: (userId, key) => {
        const id = draft.idempotency.get(userId + ':' + key);
        return id ? draft.orders.get(id) || null : null;
      },
      setIdempotency: (userId, key, orderId) => draft.idempotency.set(userId + ':' + key, orderId),
      getEvent: key => draft.events.get(key) || null,
      setEvent: (key, value) => draft.events.set(key, value),
      getEntitlement: key => draft.entitlements.get(key) || null,
      setEntitlement: (key, value) => draft.entitlements.set(key, value),
      getRefund: key => draft.refunds.get(key) || null,
      setRefund: (key, value) => draft.refunds.set(key, value)
    };
    try {
      const result = await callback(tx);
      this._state = draft;
      return result;
    } finally {
      release();
    }
  }

  async snapshot() {
    return this.transaction(async tx => ({
      orders: [...this._state.orders.values()],
      entitlements: [...this._state.entitlements.values()],
      processedEvents: [...this._state.events.keys()],
      refunds: [...this._state.refunds.values()]
    }));
  }
}

module.exports = { InMemoryBillingStore };
