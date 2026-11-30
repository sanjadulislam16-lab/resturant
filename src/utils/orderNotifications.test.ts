import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderData } from '../types';
import {
  applyOrderWsEvent,
  buildKdsStageNotification,
  extractOrderFromWsEvent,
  getStageNotificationTone,
  isOrderRelevantToViewer,
  markOrderAlertsRead,
  mergeWatchedOrders,
  upsertUniqueAlert,
} from './orderNotifications';

function makeOrder(overrides: Partial<OrderData> = {}): OrderData {
  return {
    id: 42,
    orderNumber: 'SE-104242',
    trackingToken: 'tok-42',
    tableNumber: 'T04',
    orderType: 'dine_in',
    customerName: 'Nadia Rahman',
    customerPhone: '555-0188',
    customerEmail: 'nadia@example.com',
    status: 'prep_started',
    paymentStatus: 'paid',
    paymentMethod: 'card',
    subtotal: 28,
    discountAmount: 0,
    loyaltyDiscount: 0,
    pointsRedeemed: 0,
    pointsEarned: 280,
    taxAmount: 2.5,
    serviceCharge: 1.4,
    deliveryFee: 0,
    tipAmount: 0,
    totalAmount: 31.9,
    estimatedPrepMinutes: 20,
    splitCount: 1,
    createdAt: '2026-11-24T10:00:00.000Z',
    updatedAt: '2026-11-24T10:05:00.000Z',
    items: [],
    statusHistory: [],
    ...overrides,
  };
}

test('extractOrderFromWsEvent parses order:stage_changed and order:updated cleanly', () => {
  const ord = makeOrder({ status: 'food_ready' });
  const stagePayload = extractOrderFromWsEvent({
    event: 'order:stage_changed',
    payload: {
      order: ord,
      previousStatus: 'being_prepared',
      newStatus: 'food_ready',
      updatedBy: 'Chef Elena',
    },
  });
  assert.ok(stagePayload);
  assert.equal(stagePayload?.order.id, 42);
  assert.equal(stagePayload?.previousStatus, 'being_prepared');
  assert.equal(stagePayload?.newStatus, 'food_ready');
  assert.equal(stagePayload?.updatedBy, 'Chef Elena');

  const updatedPayload = extractOrderFromWsEvent({
    event: 'order:updated',
    payload: ord,
  });
  assert.ok(updatedPayload);
  assert.equal(updatedPayload?.order.orderNumber, 'SE-104242');
  assert.equal(updatedPayload?.newStatus, 'food_ready');

  assert.equal(extractOrderFromWsEvent({ event: 'table:updated', payload: { id: 1 } }), null);
  assert.equal(extractOrderFromWsEvent(null), null);
});

test('getStageNotificationTone maps terminal, ready, and warning stages accurately', () => {
  assert.equal(getStageNotificationTone('food_ready'), 'success');
  assert.equal(getStageNotificationTone('ready_for_handoff'), 'success');
  assert.equal(getStageNotificationTone('completed'), 'success');
  assert.equal(getStageNotificationTone('rejected'), 'error');
  assert.equal(getStageNotificationTone('cancelled'), 'error');
  assert.equal(getStageNotificationTone('prep_started'), 'info');
});

test('buildKdsStageNotification builds tailored copy for customer and ops views', () => {
  const ord = makeOrder({ status: 'food_ready', orderType: 'dine_in', tableNumber: 'T04' });

  const customerAlert = buildKdsStageNotification(
    { order: ord, previousStatus: 'being_prepared', newStatus: 'food_ready', updatedBy: 'Chef Elena' },
    { forOps: false }
  );
  assert.equal(customerAlert.stageLabel, 'Food Ready at Pass');
  assert.equal(customerAlert.tone, 'success');
  assert.match(customerAlert.title, /SE-104242/);
  assert.match(customerAlert.title, /Food Ready at Pass/);
  assert.match(customerAlert.subtitle, /Table T04/);

  const opsAlert = buildKdsStageNotification(
    { order: ord, previousStatus: 'being_prepared', newStatus: 'food_ready', updatedBy: 'Chef Elena' },
    { forOps: true }
  );
  assert.match(opsAlert.title, /^KDS · SE-104242/);
  assert.match(opsAlert.subtitle, /Updated by Chef Elena/);
});

test('isOrderRelevantToViewer enforces customer scoping and allows all orders for ops', () => {
  const ord = makeOrder();
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'menu', userEmail: 'other@example.com' }),
    false
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'menu', userEmail: 'NADIA@example.com' }),
    true
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'menu', lastConfirmedOrderId: 42 }),
    true
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'menu', trackingQuery: { orderNumber: 'se-104242' } }),
    true
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'menu', watchedOrders: [{ id: 42, orderNumber: 'SE-104242' }] }),
    true
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'staff', userRoleName: 'waiter' }),
    true
  );
  assert.equal(
    isOrderRelevantToViewer({ order: ord, route: 'kitchen', userRoleName: 'kitchen' }),
    true
  );
});

test('upsertUniqueAlert and markOrderAlertsRead handle deduplication and read badges', () => {
  const ord = makeOrder({ status: 'prep_started' });
  const alert1 = buildKdsStageNotification({ order: ord, newStatus: 'prep_started' }, { forOps: false });

  const first = upsertUniqueAlert([], alert1);
  assert.equal(first.inserted, true);
  assert.equal(first.alerts.length, 1);

  // Duplicate event must be idempotent
  const duplicate = upsertUniqueAlert(first.alerts, alert1);
  assert.equal(duplicate.inserted, false);
  assert.equal(duplicate.alerts.length, 1);

  // Different order stage should insert
  const ord2 = makeOrder({ id: 99, orderNumber: 'SE-104299', status: 'food_ready' });
  const alert2 = buildKdsStageNotification({ order: ord2, newStatus: 'food_ready' }, { forOps: false });
  const second = upsertUniqueAlert(duplicate.alerts, alert2);
  assert.equal(second.inserted, true);
  assert.equal(second.alerts.length, 2);

  // Mark only order 42 read
  const partiallyRead = markOrderAlertsRead(second.alerts, { orderId: 42 });
  assert.equal(partiallyRead.filter((a) => !a.read).length, 1);
  assert.equal(partiallyRead.find((a) => a.orderId === 42)?.read, true);

  // Mark all read
  const allRead = markOrderAlertsRead(partiallyRead);
  assert.equal(allRead.filter((a) => !a.read).length, 0);
});

test('mergeWatchedOrders merges without duplicates and caps length', () => {
  const merged = mergeWatchedOrders(
    [{ id: 1, orderNumber: 'SE-1', trackingToken: 't1' }],
    [makeOrder({ id: 1, orderNumber: 'SE-1' }), makeOrder({ id: 2, orderNumber: 'SE-2' })],
    10
  );
  assert.equal(merged.length, 2);
});

test('applyOrderWsEvent handles order creation, updates, and customer scoped mode', () => {
  const initial = [makeOrder({ id: 10, orderNumber: 'SE-1010', status: 'order_placed' })];

  const created = makeOrder({ id: 11, orderNumber: 'SE-1011', status: 'order_placed' });
  const afterCreate = applyOrderWsEvent(initial, { event: 'order:created', payload: created });
  assert.equal(afterCreate.changed, true);
  assert.equal(afterCreate.createdOrder?.id, 11);
  assert.deepEqual(
    afterCreate.orders.map((o) => o.id),
    [11, 10]
  );

  // Customer view ignores unknown newly created orders
  const scopedCreate = applyOrderWsEvent(
    initial,
    { event: 'order:created', payload: created },
    { allowCreatedInsert: false }
  );
  assert.equal(scopedCreate.changed, false);
  assert.equal(scopedCreate.orders.length, 1);

  const updated = makeOrder({ id: 10, orderNumber: 'SE-1010', status: 'food_ready' });
  const afterStage = applyOrderWsEvent(afterCreate.orders, {
    event: 'order:stage_changed',
    payload: { order: updated, previousStatus: 'order_placed', newStatus: 'food_ready' },
  });
  assert.equal(afterStage.changed, true);
  assert.equal(afterStage.orders.find((o) => o.id === 10)?.status, 'food_ready');
});
