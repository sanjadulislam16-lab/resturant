import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDiscountedPrice,
  calculateItemUnitPrice,
  calculateItemLineTotal,
  calculateManualDiscountAmount,
  calculateOrderTotals,
  calculatePromoDiscount,
  calculateSplitAmounts,
  clampDiscountPercent,
  formatItemSelectionsSummary,
  formatProductOfferBadge,
  getKdsTimerTone,
  computeLoyaltyTier,
  getStageLabel,
  recalculateOrderBillingDiscount,
} from './orderMath';

test('calculates item unit price with discount, customizations, and addons', () => {
  const unit = calculateItemUnitPrice(16, 10, [6], [2, 1.5]);
  // 16 * 0.9 = 14.4 + 6 + 3.5 = 23.9
  assert.equal(unit, 23.9);
  assert.equal(calculateItemLineTotal(unit, 2), 47.8);
});

test('calculates dine-in order totals with tax and service charge', () => {
  const totals = calculateOrderTotals({
    itemsSubtotal: 40,
    orderType: 'dine_in',
    taxRatePercent: 10,
    serviceChargePercent: 5,
    baseDeliveryFee: 4.5,
    freeDeliveryThreshold: 45,
    promoDiscount: 4,
    loyaltyDiscount: 0,
    tipAmount: 3,
  });
  assert.equal(totals.taxableAmount, 36);
  assert.equal(totals.taxAmount, 3.6);
  assert.equal(totals.serviceCharge, 1.8);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.totalAmount, 44.4);
});

test('waives delivery fee when subtotal meets free delivery threshold', () => {
  const free = calculateOrderTotals({
    itemsSubtotal: 50,
    orderType: 'delivery',
    taxRatePercent: 8.5,
    serviceChargePercent: 5,
    baseDeliveryFee: 4.5,
    freeDeliveryThreshold: 45,
    deliveryZoneFee: 6,
  });
  assert.equal(free.deliveryFee, 0);
  assert.equal(free.serviceCharge, 0);

  const paid = calculateOrderTotals({
    itemsSubtotal: 25,
    orderType: 'delivery',
    taxRatePercent: 8.5,
    serviceChargePercent: 5,
    baseDeliveryFee: 4.5,
    freeDeliveryThreshold: 45,
    deliveryZoneFee: 6,
  });
  assert.equal(paid.deliveryFee, 6);
});

test('splits bill evenly down to exact cents', () => {
  const splits = calculateSplitAmounts(100, 3);
  assert.deepEqual(splits, [33.34, 33.33, 33.33]);
  const sum = splits.reduce((a, b) => a + b, 0);
  assert.equal(Math.round(sum * 100), 10000);
});

test('evaluates KDS timer thresholds accurately', () => {
  const now = new Date('2026-11-18T12:20:00Z').getTime();
  assert.equal(getKdsTimerTone('2026-11-18T12:15:00Z', 20, now), 'normal');
  assert.equal(getKdsTimerTone('2026-11-18T12:04:00Z', 20, now), 'warning');
  assert.equal(getKdsTimerTone('2026-11-18T11:58:00Z', 20, now), 'delayed');
});

test('maps loyalty tiers and order stage labels by orderType', () => {
  assert.equal(computeLoyaltyTier(100), 'Bronze');
  assert.equal(computeLoyaltyTier(800), 'Silver');
  assert.equal(computeLoyaltyTier(2500), 'Gold');
  assert.equal(computeLoyaltyTier(5500), 'Platinum');
  assert.equal(getStageLabel('ready_for_handoff', 'dine_in'), 'Waiter Bringing to Table');
  assert.equal(getStageLabel('ready_for_handoff', 'takeaway'), 'Ready for Pickup');
  assert.equal(getStageLabel('ready_for_handoff', 'delivery'), 'Out for Delivery');
});

test('calculates discounted prices and promo discounts with minimum order thresholds', () => {
  assert.equal(calculateDiscountedPrice(20, 15), 17);
  assert.equal(calculateDiscountedPrice(10, 0), 10);

  assert.equal(
    calculatePromoDiscount(40, { discountType: 'percent', discountValue: 15, minOrderAmount: 25 }),
    6
  );
  assert.equal(
    calculatePromoDiscount(20, { discountType: 'percent', discountValue: 15, minOrderAmount: 25 }),
    0
  );
  assert.equal(
    calculatePromoDiscount(12, { discountType: 'fixed', discountValue: 20, minOrderAmount: 10 }),
    12
  );
});

test('formats item customizations, spice level, and add-ons consistently', () => {
  const summary = formatItemSelectionsSummary(
    {
      selectedCustomizations: [{ group: 'Portion', option: 'Full' }],
      selectedAddons: [{ name: 'Extra Saffron' }],
      spiceLevel: 'Hot',
    },
    { includeGroupNames: true, prefixSpice: true }
  );
  assert.equal(summary, 'Portion: Full · Spice: Hot · + Extra Saffron');

  const compact = formatItemSelectionsSummary({
    selectedCustomizations: [{ group: 'Portion', option: 'Full' }],
    selectedAddons: [{ name: 'Extra Saffron' }],
    spiceLevel: 'Hot',
  });
  assert.equal(compact, 'Full · Hot · + Extra Saffron');
});

test('clamps manual discount percent and applies billing-time % discount alongside promo', () => {
  assert.equal(clampDiscountPercent(-10), 0);
  assert.equal(clampDiscountPercent(99), 90);
  assert.equal(calculateManualDiscountAmount(80, 25), 20);

  const totals = calculateOrderTotals({
    itemsSubtotal: 100,
    orderType: 'dine_in',
    taxRatePercent: 10,
    serviceChargePercent: 5,
    baseDeliveryFee: 4.5,
    freeDeliveryThreshold: 45,
    promoDiscount: 10,
    manualDiscountPercent: 20,
    loyaltyDiscount: 0,
    tipAmount: 5,
  });
  assert.equal(totals.manualDiscountAmount, 20);
  assert.equal(totals.discountAmount, 30);
  assert.equal(totals.taxableAmount, 70);
  assert.equal(totals.taxAmount, 7);
  assert.equal(totals.serviceCharge, 3.5);
  assert.equal(totals.totalAmount, 85.5);
});

test('recalculates order billing discount while preserving existing promo and delivery fee', () => {
  const recalc = recalculateOrderBillingDiscount({
    subtotal: 60,
    currentDiscountAmount: 12, // $6 promo + $6 previous manual (10%)
    currentManualDiscountPercent: 10,
    loyaltyDiscount: 3,
    orderType: 'delivery',
    deliveryFee: 4.5,
    tipAmount: 5,
    taxRatePercent: 10,
    serviceChargePercent: 5,
    nextManualDiscountPercent: 25,
  });
  // preserved promo = 6; new manual = 25% of 60 = 15; total discount = 21
  // taxable = 60 - 21 - 3 = 36; tax = 3.6; total = 36 + 3.6 + 4.5 + 5 = 49.1
  assert.equal(recalc.nextManualDiscountPercent, 25);
  assert.equal(recalc.manualDiscountAmount, 15);
  assert.equal(recalc.discountAmount, 21);
  assert.equal(recalc.taxableAmount, 36);
  assert.equal(recalc.deliveryFee, 4.5);
  assert.equal(recalc.totalAmount, 49.1);
});

test('formats product offer badges cleanly for Mega Sale and Black Friday campaigns', () => {
  assert.equal(formatProductOfferBadge(25, 'Black Friday Sale'), 'Black Friday Sale · 25% Off');
  assert.equal(formatProductOfferBadge(15, ''), '15% Off');
  assert.equal(formatProductOfferBadge(0, 'Mega Sale'), 'Mega Sale');
  assert.equal(formatProductOfferBadge(0, null), null);
});
