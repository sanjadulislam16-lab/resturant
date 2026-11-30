export type OrderType = 'dine_in' | 'takeaway' | 'delivery';

export type OrderStageKey =
  | 'order_placed'
  | 'order_confirmed'
  | 'accepted_by_kitchen'
  | 'prep_started'
  | 'being_prepared'
  | 'food_ready'
  | 'ready_for_handoff'
  | 'delivered_served'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface OrderStageDef {
  key: OrderStageKey;
  label: string;
  dineInLabel: string;
  takeawayLabel: string;
  deliveryLabel: string;
  estimatedProgress: number;
}

export const ORDER_STAGES: OrderStageDef[] = [
  {
    key: 'order_placed',
    label: 'Order Placed',
    dineInLabel: 'Order Placed at Table',
    takeawayLabel: 'Order Placed',
    deliveryLabel: 'Order Placed',
    estimatedProgress: 11,
  },
  {
    key: 'order_confirmed',
    label: 'Order Confirmed',
    dineInLabel: 'Order Confirmed',
    takeawayLabel: 'Order Confirmed',
    deliveryLabel: 'Order Confirmed',
    estimatedProgress: 22,
  },
  {
    key: 'accepted_by_kitchen',
    label: 'Accepted by Kitchen',
    dineInLabel: 'Accepted by Kitchen',
    takeawayLabel: 'Accepted by Kitchen',
    deliveryLabel: 'Accepted by Kitchen',
    estimatedProgress: 33,
  },
  {
    key: 'prep_started',
    label: 'Preparation Started',
    dineInLabel: 'Cooking Started',
    takeawayLabel: 'Cooking Started',
    deliveryLabel: 'Cooking Started',
    estimatedProgress: 44,
  },
  {
    key: 'being_prepared',
    label: 'Food Being Prepared',
    dineInLabel: 'Being Prepared on Fire',
    takeawayLabel: 'Being Prepared',
    deliveryLabel: 'Being Prepared',
    estimatedProgress: 56,
  },
  {
    key: 'food_ready',
    label: 'Food Ready',
    dineInLabel: 'Food Ready at Pass',
    takeawayLabel: 'Food Ready',
    deliveryLabel: 'Food Ready for Dispatch',
    estimatedProgress: 68,
  },
  {
    key: 'ready_for_handoff',
    label: 'Ready for Pickup / Out for Delivery',
    dineInLabel: 'Waiter Bringing to Table',
    takeawayLabel: 'Ready for Pickup',
    deliveryLabel: 'Out for Delivery',
    estimatedProgress: 82,
  },
  {
    key: 'delivered_served',
    label: 'Delivered / Served',
    dineInLabel: 'Served at Table',
    takeawayLabel: 'Picked Up',
    deliveryLabel: 'Delivered',
    estimatedProgress: 94,
  },
  {
    key: 'completed',
    label: 'Completed',
    dineInLabel: 'Completed',
    takeawayLabel: 'Completed',
    deliveryLabel: 'Completed',
    estimatedProgress: 100,
  },
];

export function getStageLabel(stage: OrderStageKey, orderType: OrderType): string {
  if (stage === 'rejected') return 'Order Rejected';
  if (stage === 'cancelled') return 'Order Cancelled';
  const def = ORDER_STAGES.find((s) => s.key === stage);
  if (!def) return stage;
  if (orderType === 'dine_in') return def.dineInLabel;
  if (orderType === 'takeaway') return def.takeawayLabel;
  return def.deliveryLabel;
}

export function getStageIndex(stage: OrderStageKey): number {
  return ORDER_STAGES.findIndex((s) => s.key === stage);
}

export function getEstimatedRemainingMinutes(
  stage: OrderStageKey,
  totalEstimatedMinutes: number,
  createdAtIso?: string
): number {
  if (stage === 'completed' || stage === 'delivered_served' || stage === 'rejected' || stage === 'cancelled') {
    return 0;
  }
  const idx = getStageIndex(stage);
  if (idx < 0) return totalEstimatedMinutes;
  const fractionRemaining = Math.max(0, 1 - idx / (ORDER_STAGES.length - 1));
  const stageEstimate = Math.round(totalEstimatedMinutes * fractionRemaining);
  if (!createdAtIso) return Math.max(2, stageEstimate);
  const elapsedMin = Math.max(0, (Date.now() - new Date(createdAtIso).getTime()) / 60000);
  const timeBased = Math.max(1, Math.round(totalEstimatedMinutes - elapsedMin));
  return Math.min(stageEstimate, timeBased);
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateItemUnitPrice(
  basePrice: number,
  discountPercent: number,
  customizationDeltas: number[],
  addonPrices: number[]
): number {
  const discountedBase = basePrice * (1 - Math.max(0, Math.min(90, discountPercent)) / 100);
  const customSum = customizationDeltas.reduce((acc, v) => acc + v, 0);
  const addonSum = addonPrices.reduce((acc, v) => acc + v, 0);
  return roundCurrency(Math.max(0, discountedBase + customSum + addonSum));
}

export function calculateItemLineTotal(unitPrice: number, quantity: number): number {
  return roundCurrency(unitPrice * Math.max(1, Math.floor(quantity)));
}

export interface OrderTotalsInput {
  itemsSubtotal: number;
  orderType: OrderType;
  taxRatePercent: number;
  serviceChargePercent: number;
  baseDeliveryFee: number;
  freeDeliveryThreshold: number;
  deliveryZoneFee?: number;
  fixedDeliveryFee?: number;
  promoDiscount?: number;
  manualDiscountPercent?: number;
  loyaltyDiscount?: number;
  tipAmount?: number;
}

export interface OrderTotalsResult {
  subtotal: number;
  discountAmount: number;
  manualDiscountAmount: number;
  loyaltyDiscount: number;
  taxableAmount: number;
  taxAmount: number;
  serviceCharge: number;
  deliveryFee: number;
  tipAmount: number;
  totalAmount: number;
}

export function clampDiscountPercent(discountPercent: number): number {
  const numeric = Number.isFinite(discountPercent) ? discountPercent : 0;
  return Math.max(0, Math.min(90, Math.round(numeric)));
}

export function calculateManualDiscountAmount(
  itemsSubtotal: number,
  manualDiscountPercent: number
): number {
  const subtotal = Math.max(0, Number.isFinite(itemsSubtotal) ? itemsSubtotal : 0);
  const pct = clampDiscountPercent(manualDiscountPercent);
  if (pct <= 0 || subtotal <= 0) return 0;
  return roundCurrency((subtotal * pct) / 100);
}

export function calculateOrderTotals(input: OrderTotalsInput): OrderTotalsResult {
  const subtotal = roundCurrency(Math.max(0, input.itemsSubtotal));
  const manualDiscountAmount = calculateManualDiscountAmount(subtotal, input.manualDiscountPercent ?? 0);
  const promoOnly = Math.max(0, input.promoDiscount ?? 0);
  const discountAmount = roundCurrency(Math.min(subtotal, promoOnly + manualDiscountAmount));
  const remainingAfterPromo = roundCurrency(Math.max(0, subtotal - discountAmount));
  const loyaltyDiscount = roundCurrency(Math.min(remainingAfterPromo, Math.max(0, input.loyaltyDiscount ?? 0)));
  const taxableAmount = roundCurrency(Math.max(0, remainingAfterPromo - loyaltyDiscount));

  const taxAmount = roundCurrency(taxableAmount * (Math.max(0, input.taxRatePercent) / 100));
  const serviceCharge =
    input.orderType === 'dine_in'
      ? roundCurrency(taxableAmount * (Math.max(0, input.serviceChargePercent) / 100))
      : 0;

  let deliveryFee = 0;
  if (input.orderType === 'delivery') {
    if (input.fixedDeliveryFee !== undefined) {
      deliveryFee = roundCurrency(Math.max(0, input.fixedDeliveryFee));
    } else {
      const fee = input.deliveryZoneFee !== undefined ? input.deliveryZoneFee : input.baseDeliveryFee;
      deliveryFee = subtotal >= input.freeDeliveryThreshold && input.freeDeliveryThreshold > 0 ? 0 : roundCurrency(Math.max(0, fee));
    }
  }

  const tipAmount = roundCurrency(Math.max(0, input.tipAmount ?? 0));
  const totalAmount = roundCurrency(taxableAmount + taxAmount + serviceCharge + deliveryFee + tipAmount);

  return {
    subtotal,
    discountAmount,
    manualDiscountAmount,
    loyaltyDiscount,
    taxableAmount,
    taxAmount,
    serviceCharge,
    deliveryFee,
    tipAmount,
    totalAmount,
  };
}

export function recalculateOrderBillingDiscount(params: {
  subtotal: number;
  currentDiscountAmount: number;
  currentManualDiscountPercent: number;
  loyaltyDiscount: number;
  orderType: OrderType;
  deliveryFee: number;
  tipAmount: number;
  taxRatePercent: number;
  serviceChargePercent: number;
  nextManualDiscountPercent: number;
}): OrderTotalsResult & { nextManualDiscountPercent: number } {
  const safePercent = clampDiscountPercent(params.nextManualDiscountPercent);
  const previousManual = calculateManualDiscountAmount(
    params.subtotal,
    params.currentManualDiscountPercent
  );
  const preservedPromoDiscount = Math.max(
    0,
    roundCurrency(params.currentDiscountAmount - previousManual)
  );
  const totals = calculateOrderTotals({
    itemsSubtotal: params.subtotal,
    orderType: params.orderType,
    taxRatePercent: params.taxRatePercent,
    serviceChargePercent: params.serviceChargePercent,
    baseDeliveryFee: 0,
    freeDeliveryThreshold: 0,
    fixedDeliveryFee: params.deliveryFee,
    promoDiscount: preservedPromoDiscount,
    manualDiscountPercent: safePercent,
    loyaltyDiscount: params.loyaltyDiscount,
    tipAmount: params.tipAmount,
  });
  return {
    ...totals,
    nextManualDiscountPercent: safePercent,
  };
}

export function formatProductOfferBadge(
  discountPercent: number,
  offerLabel?: string | null
): string | null {
  const pct = clampDiscountPercent(discountPercent);
  const cleanLabel = offerLabel?.trim() || '';
  if (pct > 0 && cleanLabel) {
    return `${cleanLabel} · ${pct}% Off`;
  }
  if (pct > 0) {
    return `${pct}% Off`;
  }
  if (cleanLabel) {
    return cleanLabel;
  }
  return null;
}

export function calculateSplitAmounts(totalAmount: number, splitCount: number): number[] {
  const count = Math.max(1, Math.min(12, Math.floor(splitCount)));
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  const parts: number[] = [];
  for (let i = 0; i < count; i++) {
    const cents = baseCents + (i < remainder ? 1 : 0);
    parts.push(cents / 100);
  }
  return parts;
}

export function getKdsTimerTone(createdAtIso: string, estimatedPrepMinutes: number, nowMs = Date.now()): 'normal' | 'warning' | 'delayed' {
  const elapsedMin = (nowMs - new Date(createdAtIso).getTime()) / 60000;
  if (elapsedMin >= estimatedPrepMinutes) return 'delayed';
  if (elapsedMin >= estimatedPrepMinutes * 0.7) return 'warning';
  return 'normal';
}

export function computeLoyaltyTier(totalPoints: number): 'Bronze' | 'Silver' | 'Gold' | 'Platinum' {
  if (totalPoints >= 5000) return 'Platinum';
  if (totalPoints >= 2000) return 'Gold';
  if (totalPoints >= 750) return 'Silver';
  return 'Bronze';
}

export function calculateDiscountedPrice(price: number, discountPercent: number): number {
  const safePrice = Math.max(0, Number.isFinite(price) ? price : 0);
  const clampedDiscount = Math.max(0, Math.min(90, Number.isFinite(discountPercent) ? discountPercent : 0));
  return roundCurrency(safePrice * (1 - clampedDiscount / 100));
}

export interface DiscountRuleLike {
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
}

export function calculatePromoDiscount(
  itemsSubtotal: number,
  rule: DiscountRuleLike | null | undefined
): number {
  if (!rule) return 0;
  const subtotal = Math.max(0, Number.isFinite(itemsSubtotal) ? itemsSubtotal : 0);
  const minAmount = Math.max(0, Number(rule.minOrderAmount) || 0);
  if (subtotal < minAmount) return 0;
  const value = Math.max(0, Number(rule.discountValue) || 0);
  const raw = rule.discountType === 'percent' ? (subtotal * value) / 100 : value;
  return roundCurrency(Math.min(subtotal, raw));
}

export interface SelectableItemLike {
  selectedCustomizations?: Array<{ group?: string; option: string }>;
  selectedAddons?: Array<{ name: string }>;
  spiceLevel?: string | null;
}

export function formatItemSelectionsSummary(
  item: SelectableItemLike,
  options?: {
    includeGroupNames?: boolean;
    prefixSpice?: boolean;
    addonPrefix?: string;
  }
): string {
  const includeGroupNames = options?.includeGroupNames ?? false;
  const prefixSpice = options?.prefixSpice ?? false;
  const addonPrefix = options?.addonPrefix ?? '+ ';

  const customs = (item.selectedCustomizations ?? []).map((c) =>
    includeGroupNames && c.group ? `${c.group}: ${c.option}` : c.option
  );
  const spice = item.spiceLevel ? (prefixSpice ? `Spice: ${item.spiceLevel}` : item.spiceLevel) : '';
  const addons = (item.selectedAddons ?? []).map((a) => `${addonPrefix}${a.name}`);

  return [...customs, spice, ...addons].filter(Boolean).join(' · ');
}
