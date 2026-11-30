import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderData } from '../types';
import {
  buildAllOrderDayStats,
  buildCalendarMonthGrid,
  computeAnalyticsReport,
  getCurrentCalendarContext,
  getPresetDateRange,
  normalizeDateRange,
} from './analyticsReport';

function makeOrder(overrides: Partial<OrderData> & { id: number; createdAt: string }): OrderData {
  return {
    orderNumber: `SE-${100000 + overrides.id}`,
    trackingToken: `trk-${overrides.id}`,
    orderType: 'dine_in',
    customerName: 'Guest User',
    customerPhone: '+12125550100',
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'card',
    subtotal: 40,
    discountAmount: 0,
    loyaltyDiscount: 0,
    pointsRedeemed: 0,
    pointsEarned: 400,
    taxAmount: 3.4,
    serviceCharge: 2,
    deliveryFee: 0,
    tipAmount: 4,
    totalAmount: 49.4,
    estimatedPrepMinutes: 15,
    splitCount: 2,
    updatedAt: overrides.createdAt,
    items: [
      {
        id: overrides.id * 10,
        foodName: 'Paneer Butter Masala',
        quantity: 2,
        unitPrice: 20,
        totalPrice: 40,
        selectedCustomizations: [],
        selectedAddons: [],
      },
    ],
    statusHistory: [],
    ...overrides,
  };
}

test('getPresetDateRange resolves 1d, 2d, 3d, 7d, 30d, this_month, and last_month', () => {
  const ref = new Date(2026, 10, 28, 14, 30, 0); // Nov 28, 2026
  assert.deepEqual(getPresetDateRange('1d', ref), {
    from: '2026-11-28',
    to: '2026-11-28',
    label: 'Last 1 Day (Today)',
  });
  assert.deepEqual(getPresetDateRange('2d', ref), {
    from: '2026-11-27',
    to: '2026-11-28',
    label: 'Last 2 Days',
  });
  assert.deepEqual(getPresetDateRange('3d', ref), {
    from: '2026-11-26',
    to: '2026-11-28',
    label: 'Last 3 Days',
  });
  assert.deepEqual(getPresetDateRange('7d', ref), {
    from: '2026-11-22',
    to: '2026-11-28',
    label: 'Last Week (7 Days)',
  });
  assert.deepEqual(getPresetDateRange('30d', ref), {
    from: '2026-10-30',
    to: '2026-11-28',
    label: 'Last 30 Days',
  });
  assert.deepEqual(getPresetDateRange('this_month', ref), {
    from: '2026-11-01',
    to: '2026-11-28',
    label: 'This Month',
  });
  assert.deepEqual(getPresetDateRange('last_month', ref), {
    from: '2026-10-01',
    to: '2026-10-31',
    label: 'Last Month',
  });
});

test('getCurrentCalendarContext reports current year, month, day, and formatted date', () => {
  const ref = new Date(2026, 10, 28, 9, 15, 0);
  const ctx = getCurrentCalendarContext(ref);
  assert.equal(ctx.year, 2026);
  assert.equal(ctx.monthName, 'November');
  assert.equal(ctx.dayName, 'Saturday');
  assert.equal(ctx.dateKey, '2026-11-28');
});

test('normalizeDateRange swaps reversed bounds cleanly', () => {
  assert.deepEqual(normalizeDateRange('2026-11-28', '2026-11-15'), {
    from: '2026-11-15',
    to: '2026-11-28',
  });
});

test('computeAnalyticsReport aggregates sales, crowd, items, financial ledger, and excludes cancelled orders', () => {
  const sampleOrders: OrderData[] = [
    makeOrder({
      id: 1,
      createdAt: new Date(2026, 10, 28, 19, 15).toISOString(),
      customerName: 'Amina Chowdhury',
      customerPhone: '+12125551111',
      splitCount: 4,
      totalAmount: 82.5,
      subtotal: 70,
      taxAmount: 5.95,
      serviceCharge: 3.5,
      tipAmount: 3.05,
      paymentStatus: 'paid',
      paymentMethod: 'card',
      items: [
        {
          id: 1,
          foodName: 'Royal Clay-Pot Saffron Biryani',
          quantity: 3,
          unitPrice: 20,
          totalPrice: 60,
          selectedCustomizations: [],
          selectedAddons: [],
        },
        {
          id: 2,
          foodName: 'Saffron Alphonso Mango Lassi',
          quantity: 2,
          unitPrice: 5,
          totalPrice: 10,
          selectedCustomizations: [],
          selectedAddons: [],
        },
      ],
    }),
    makeOrder({
      id: 2,
      createdAt: new Date(2026, 10, 27, 13, 30).toISOString(),
      orderType: 'delivery',
      customerName: 'Tariq Karim',
      customerPhone: '+12125552222',
      splitCount: 1,
      totalAmount: 35,
      subtotal: 28,
      taxAmount: 2.5,
      serviceCharge: 0,
      deliveryFee: 4.5,
      tipAmount: 0,
      paymentStatus: 'pending',
      paymentMethod: 'cash',
    }),
    makeOrder({
      id: 3,
      createdAt: new Date(2026, 10, 27, 20, 0).toISOString(),
      status: 'cancelled',
      customerName: 'Cancelled Guest',
      totalAmount: 99,
    }),
    makeOrder({
      id: 4,
      createdAt: new Date(2026, 9, 18, 18, 0).toISOString(),
      customerName: 'October Guest',
      totalAmount: 55,
      splitCount: 2,
    }),
  ];

  const report = computeAnalyticsReport(sampleOrders, '2026-11-27', '2026-11-28');
  assert.equal(report.dayCount, 2);
  assert.equal(report.totalOrders, 2);
  assert.equal(report.cancelledOrders, 1);
  assert.equal(report.totalSales, 117.5);
  assert.equal(report.paidSales, 82.5);
  assert.equal(report.pendingSales, 35);
  assert.equal(report.totalItemsSold, 7); // 3+2 + 2
  assert.equal(report.estimatedCrowdCount, 5); // 4 + 1
  assert.equal(report.uniqueCustomersCount, 2);
  assert.equal(report.taxTotal, 8.45);
  assert.equal(report.deliveryFeeTotal, 4.5);
  assert.equal(report.peakHour?.hour, 19);

  // Search filter by exact date or customer name
  const singleDaySearch = computeAnalyticsReport(sampleOrders, '2026-10-01', '2026-11-30', '2026-10-18');
  assert.equal(singleDaySearch.totalOrders, 1);
  assert.equal(singleDaySearch.totalSales, 55);
});

test('buildCalendarMonthGrid marks range, today, and active order days', () => {
  const sampleOrders: OrderData[] = [
    makeOrder({
      id: 10,
      createdAt: new Date(2026, 10, 28, 12, 0).toISOString(),
      totalAmount: 45,
      splitCount: 3,
    }),
  ];
  const stats = buildAllOrderDayStats(sampleOrders);
  const grid = buildCalendarMonthGrid(
    2026,
    10,
    '2026-11-26',
    '2026-11-28',
    stats,
    new Date(2026, 10, 28, 12, 0)
  );
  assert.equal(grid.length, 42);
  const nov28 = grid.find((c) => c.dateKey === '2026-11-28');
  assert.ok(nov28);
  assert.equal(nov28.isToday, true);
  assert.equal(nov28.isSelectedEnd, true);
  assert.equal(nov28.isInRange, true);
  assert.equal(nov28.orders, 1);
  assert.equal(nov28.guests, 3);
  assert.equal(nov28.revenue, 45);
});
