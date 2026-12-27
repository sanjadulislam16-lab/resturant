import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CreditCard,
  Download,
  Lock,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DishImage } from '../components/DishImage';
import { QuantityStepper } from '../components/QuantityStepper';
import type { CustomerProfile } from '../types';
import {
  calculateOrderTotals,
  calculatePromoDiscount,
  calculateSplitAmounts,
  clampDiscountPercent,
  formatItemSelectionsSummary,
  type OrderType,
} from '../utils/orderMath';
import {
  calculateMilestoneDiscountAmount,
  estimatePointsForSpend,
  getUnlockedMilestone,
} from '../utils/loyaltyMath';
import { downloadOrderInvoicePdf } from '../utils/pdfExport';

export function CartPage() {
  const { cart, updateCartQuantity, removeFromCart, navigate, restaurant } = useApp();
  const symbol = restaurant?.currencySymbol || '৳';
  const subtotal = cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#143326] font-display">Your Cart</h1>
        <button
          type="button"
          onClick={() => navigate('menu')}
          className="text-sm font-semibold text-[#9E2A2B] hover:text-[#822021] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Continue Browsing
        </button>
      </div>

      {cart.length === 0 ? (
        <div className="liquid-glass rounded-3xl py-16 text-center px-6">
          <ShoppingBag className="w-10 h-10 text-[#C6CCC0] mx-auto mb-3" />
          <p className="text-base font-bold text-[#143326]">Your cart is empty</p>
          <p className="text-sm text-[#5A6860] mt-1 mb-5">Add dishes from our 10-category menu to begin checkout.</p>
          <button
            type="button"
            onClick={() => navigate('menu')}
            className="liquid-specular-sweep px-5 py-2.5 rounded-xl liquid-glass-crimson text-white text-sm font-semibold hover:brightness-110"
          >
            Open Menu
          </button>
        </div>
      ) : (
        <div className="liquid-glass rounded-3xl divide-y divide-[#143326]/10 overflow-hidden">
          {cart.map((item) => (
            <div key={item.cartKey} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <DishImage
                  src={item.foodItem.imageUrl}
                  alt={item.foodItem.name}
                  className="w-20 h-20 rounded-xl object-cover shrink-0"
                />
                <div>
                  <h2 className="text-base font-bold text-[#143326] font-display">{item.foodItem.name}</h2>
                  <p className="text-xs text-[#5A6860] mt-0.5">
                    {formatItemSelectionsSummary(item, { includeGroupNames: true, prefixSpice: true })}
                  </p>
                  {item.specialInstructions && (
                    <p className="text-xs text-[#9E2A2B] mt-1">Note: {item.specialInstructions}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-5">
                <QuantityStepper
                  quantity={item.quantity}
                  onDecrement={() => updateCartQuantity(item.cartKey, -1)}
                  onIncrement={() => updateCartQuantity(item.cartKey, 1)}
                  itemName={item.foodItem.name}
                  size="md"
                />
                <span className="font-mono font-bold text-[#143326] tabular-nums w-20 text-right">
                  {symbol}{(item.unitPrice * item.quantity).toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => removeFromCart(item.cartKey)}
                  aria-label={`Remove ${item.foodItem.name}`}
                  className="text-[#8E9C94] hover:text-[#9E2A2B] p-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          <div className="p-6 bg-white/55 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#5A6860]">Items Subtotal</p>
              <p className="text-2xl font-mono font-bold text-[#143326] tabular-nums">
                {symbol}{subtotal.toFixed(2)}
              </p>
            </div>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => navigate('checkout')}
              className="liquid-specular-sweep px-6 py-3.5 rounded-xl liquid-glass-crimson hover:brightness-110 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
      )}
    </div>
  );
}

const PAYMENT_OPTIONS = [
  { id: 'card', label: 'Credit / Debit Card', hint: 'Instant server verification' },
  { id: 'cash', label: 'Cash', hint: 'Pay at table, counter, or courier' },
  { id: 'bkash', label: 'bKash', hint: 'Mobile wallet checkout' },
  { id: 'nagad', label: 'Nagad', hint: 'Mobile wallet checkout' },
  { id: 'rocket', label: 'Rocket', hint: 'Mobile wallet checkout' },
  { id: 'bank_transfer', label: 'Bank Transfer', hint: 'Direct bank settlement' },
];

export function CheckoutPage() {
  const {
    cart,
    clearCart,
    restaurant,
    settings,
    tables,
    activeTableLock,
    preferredOrderType,
    promotions,
    rewards,
    user,
    apiFetch,
    navigate,
    setLastConfirmedOrder,
    notify,
    autoApplyMilestoneDiscount,
    playSound,
  } = useApp();

  const symbol = restaurant?.currencySymbol || '৳';
  const [orderType, setOrderType] = useState<OrderType>(activeTableLock ? 'dine_in' : preferredOrderType);
  const [tableNumber, setTableNumber] = useState(activeTableLock?.tableNumber || tables[0]?.tableNumber || 'T01');
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryZone, setDeliveryZone] = useState(settings?.deliveryZones?.[0]?.name || 'Central District');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [staffDiscountPercent, setStaffDiscountPercent] = useState<string>('');
  const [staffDiscountLabel, setStaffDiscountLabel] = useState<string>('');
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [applyMilestone, setApplyMilestone] = useState<boolean>(autoApplyMilestoneDiscount);
  const [redeemPointsCredit, setRedeemPointsCredit] = useState<boolean>(false);
  const [tipPercent, setTipPercent] = useState<number>(10);
  const [splitCount, setSplitCount] = useState<number>(1);
  const [paymentMethod, setPaymentMethod] = useState<string>('card');
  const [cardLast4, setCardLast4] = useState('4242');
  const [walletNumber, setWalletNumber] = useState('01711000000');
  const [submitting, setSubmitting] = useState(false);

  const canApplyStaffBillingDiscount = Boolean(
    user && ['super_admin', 'owner', 'manager', 'kitchen', 'waiter', 'delivery'].includes(user.roleName)
  );
  const manualDiscountPercent = canApplyStaffBillingDiscount
    ? clampDiscountPercent(Number(staffDiscountPercent || 0))
    : 0;

  useEffect(() => {
    setApplyMilestone(autoApplyMilestoneDiscount);
  }, [autoApplyMilestoneDiscount]);

  useEffect(() => {
    if (!user) {
      setCustomerProfile(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ profile: CustomerProfile }>('/api/customer/profile')
      .then((data) => {
        if (!cancelled) setCustomerProfile(data.profile);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, apiFetch]);

  const itemsSubtotal = useMemo(
    () => cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0),
    [cart]
  );

  const promoDiscount = useMemo(() => {
    if (!appliedPromoCode) return 0;
    const rule =
      promotions.find((pr) => pr.code === appliedPromoCode) ??
      rewards.find((r) => r.voucherCode === appliedPromoCode);
    return calculatePromoDiscount(itemsSubtotal, rule);
  }, [appliedPromoCode, promotions, rewards, itemsSubtotal]);

  const customerPoints = customerProfile?.totalPoints ?? 0;
  const unlockedMilestone = useMemo(() => getUnlockedMilestone(customerPoints), [customerPoints]);
  const milestoneResult = useMemo(
    () => calculateMilestoneDiscountAmount(itemsSubtotal, customerPoints),
    [itemsSubtotal, customerPoints]
  );

  const minRedeemPoints = settings?.minRedeemPoints ?? 100;
  const pointValueInCents = settings?.pointValueInCents ?? 1;
  const maxRedeemPercent = settings?.maxRedeemPercent ?? 50;
  const maxCreditDollars = itemsSubtotal * (maxRedeemPercent / 100);
  const maxRedeemablePtsByOrder = Math.floor((maxCreditDollars * 100) / Math.max(1, pointValueInCents));
  const redeemablePoints =
    user && customerPoints >= minRedeemPoints
      ? Math.min(customerPoints, maxRedeemablePtsByOrder)
      : 0;
  const pointsCreditDollars =
    redeemPointsCredit && redeemablePoints >= minRedeemPoints
      ? (redeemablePoints * pointValueInCents) / 100
      : 0;

  const activeMilestoneDiscount =
    user && applyMilestone && milestoneResult.eligible ? milestoneResult.discountAmount : 0;
  const loyaltyDiscount = activeMilestoneDiscount + pointsCreditDollars;

  const zoneFee = settings?.deliveryZones?.find((z) => z.name === deliveryZone)?.fee;
  const tipAmount = Math.round(itemsSubtotal * (tipPercent / 100) * 100) / 100;

  const totals = calculateOrderTotals({
    itemsSubtotal,
    orderType,
    taxRatePercent: settings?.taxRatePercent ?? 8.5,
    serviceChargePercent: settings?.serviceChargePercent ?? 5,
    baseDeliveryFee: settings?.baseDeliveryFee ?? 4.5,
    freeDeliveryThreshold: settings?.freeDeliveryThreshold ?? 45,
    deliveryZoneFee: zoneFee,
    promoDiscount,
    manualDiscountPercent,
    loyaltyDiscount,
    tipAmount,
  });

  const projectedPointsEarned = estimatePointsForSpend(
    totals.taxableAmount,
    settings?.pointsPerDollar ?? 10
  );

  const splits = calculateSplitAmounts(totals.totalAmount, splitCount);

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    const foundPromo = promotions.find((p) => p.code === code) || rewards.find((r) => r.voucherCode === code);
    if (!foundPromo) {
      notify('Promo or voucher code not found', 'error');
      return;
    }
    if (itemsSubtotal < foundPromo.minOrderAmount) {
      notify(`Minimum order of ${symbol}${foundPromo.minOrderAmount.toFixed(2)} required for ${code}`, 'error');
      return;
    }
    setAppliedPromoCode(code);
    notify(`Applied ${code} discount`, 'success');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      notify('Your cart is empty', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        orderType,
        tableNumber: orderType === 'dine_in' ? (activeTableLock?.tableNumber || tableNumber) : undefined,
        customerName,
        customerPhone,
        customerEmail: customerEmail || undefined,
        deliveryAddress: orderType === 'delivery' ? deliveryAddress : undefined,
        deliveryZone: orderType === 'delivery' ? deliveryZone : undefined,
        deliveryNotes: orderType === 'delivery' ? deliveryNotes : undefined,
        paymentMethod,
        paymentPayload: { cardLast4, walletNumber },
        promoCode: appliedPromoCode || undefined,
        applyMilestoneDiscount: Boolean(user && applyMilestone && milestoneResult.eligible),
        redeemPoints: user && redeemPointsCredit && redeemablePoints >= minRedeemPoints ? redeemablePoints : 0,
        manualDiscountPercent: manualDiscountPercent > 0 ? manualDiscountPercent : undefined,
        manualDiscountLabel:
          manualDiscountPercent > 0 && staffDiscountLabel.trim()
            ? staffDiscountLabel.trim()
            : undefined,
        tipAmount,
        splitCount,
        specialInstructions,
        items: cart.map((c) => ({
          foodItemId: c.foodItem.id,
          quantity: c.quantity,
          selectedCustomizations: c.selectedCustomizations.map((sc) => ({
            group: sc.group,
            option: sc.option,
          })),
          selectedAddons: c.selectedAddons.map((sa) => ({ name: sa.name })),
          spiceLevel: c.spiceLevel,
          specialInstructions: c.specialInstructions,
        })),
      };

      const res = await apiFetch<{ order: import('../types').OrderData }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      clearCart();
      setLastConfirmedOrder(res.order);
      playSound('orderConfirmed');
      notify(`Order ${res.order.orderNumber} placed!`, 'success');
      navigate('confirmation', {
        trackToken: res.order.trackingToken,
        orderNumber: res.order.orderNumber,
      });
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to place order', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#143326] font-display">Your cart is empty</h1>
        <p className="text-sm text-[#5A6860]">Select dishes from the menu before checking out.</p>
        <button
          type="button"
          onClick={() => navigate('menu')}
          className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] text-white text-sm font-semibold hover:bg-[#822021]"
        >
          Go to Menu
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#143326] font-display">Checkout & Billing</h1>
          <p className="text-sm text-[#5A6860]">
            {user ? `Signed in as ${user.name}` : 'Guest checkout enabled · Earn loyalty points with your phone number'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('menu')}
          className="text-sm font-semibold text-[#5A6860] hover:text-[#143326] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Edit Items
        </button>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Fulfillment Mode */}
          <section className="bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#143326]">1. Dining & Fulfillment Mode</h2>
            {activeTableLock ? (
              <div className="p-4 rounded-xl bg-[#9E2A2B]/8 border border-[#9E2A2B]/30 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-[#143326] inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-[#9E2A2B]" />
                    Dine-In Locked to {activeTableLock.label}
                  </p>
                  <p className="text-xs text-[#4A5C53] mt-0.5">
                    QR protection prevents ordering for the wrong table.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'dine_in', label: 'Dine-In' },
                    { id: 'takeaway', label: 'Takeaway' },
                    { id: 'delivery', label: 'Delivery' },
                  ] as const
                ).map((mode) => (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    key={mode.id}
                    type="button"
                    onClick={() => setOrderType(mode.id)}
                    className={`py-3 px-4 rounded-xl border text-sm font-semibold transition-colors ${
                      orderType === mode.id
                        ? 'border-[#9E2A2B] bg-[#9E2A2B]/8 text-[#9E2A2B]'
                        : 'border-[#E0E3D9] text-[#3B4E44] hover:bg-[#F8F7F3]'
                    }`}
                  >
                    {mode.label}
                  </motion.button>
                ))}
              </div>
            )}

            {orderType === 'dine_in' && !activeTableLock && (
              <div>
                <label htmlFor="checkout-table" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                  Select Table Number
                </label>
                <select
                  id="checkout-table"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm bg-white"
                >
                  {tables.map((t) => (
                    <option key={t.id} value={t.tableNumber}>
                      {t.label} · {t.zone} ({t.capacity} seats)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* 2. Contact & Delivery Info */}
          <section className="bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#143326]">2. Guest Contact Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="checkout-name"
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nadia Rahman"
                  className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                />
              </div>
              <div>
                <label htmlFor="checkout-phone" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                  Phone Number * (used for tracking verification)
                </label>
                <input
                  id="checkout-phone"
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+1 212 555 0188"
                  className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                Email (for digital receipt)
              </label>
              <input
                id="checkout-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="guest@example.com"
                className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
              />
            </div>

            {orderType === 'delivery' && (
              <div className="pt-2 space-y-4 border-t border-[#EFF1EB]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="checkout-zone" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                      Delivery Zone
                    </label>
                    <select
                      id="checkout-zone"
                      value={deliveryZone}
                      onChange={(e) => setDeliveryZone(e.target.value)}
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm bg-white"
                    >
                      {(settings?.deliveryZones || []).map((z) => (
                        <option key={z.name} value={z.name}>
                          {z.name} ({symbol}{z.fee.toFixed(2)} · ~{z.etaMinutes} min)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                      Street Address & Apt *
                    </label>
                    <input
                      id="checkout-address"
                      required
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="74 Crosby Street, Apt 4B"
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="checkout-del-notes" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                    Courier Delivery Notes
                  </label>
                  <input
                    id="checkout-del-notes"
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Gate code, call on arrival, leave with lobby..."
                    className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="checkout-special" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                Order-Wide Kitchen Notes (Optional)
              </label>
              <input
                id="checkout-special"
                type="text"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="Include extra plates, cutlery, or allergy notes..."
                className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
              />
            </div>
          </section>

          {/* 3. Payment Method & Split Bill */}
          <section className="bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#143326] inline-flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#9E2A2B]" /> 3. Payment Method & Bill Split
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PAYMENT_OPTIONS.map((opt) => (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentMethod(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    paymentMethod === opt.id
                      ? 'border-[#9E2A2B] bg-[#9E2A2B]/8 text-[#143326]'
                      : 'border-[#E0E3D9] hover:bg-[#F8F7F3] text-[#3B4E44]'
                  }`}
                >
                  <span className="text-sm font-semibold block">{opt.label}</span>
                  <span className="text-[11px] text-[#5A6860]">{opt.hint}</span>
                </motion.button>
              ))}
            </div>

            {paymentMethod === 'card' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label htmlFor="card-last4" className="block text-xs font-semibold text-[#3B4E44] mb-1">
                    Card Number (Demo Verification)
                  </label>
                  <input
                    id="card-last4"
                    type="text"
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="4242"
                    className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            {(paymentMethod === 'bkash' || paymentMethod === 'nagad' || paymentMethod === 'rocket') && (
              <div>
                <label htmlFor="wallet-number" className="block text-xs font-semibold text-[#3B4E44] mb-1">
                  {paymentMethod.toUpperCase()} Wallet Number
                </label>
                <input
                  id="wallet-number"
                  type="tel"
                  value={walletNumber}
                  onChange={(e) => setWalletNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2 text-sm font-mono max-w-xs"
                />
              </div>
            )}

            <div className="pt-3 border-t border-[#EFF1EB] flex flex-wrap items-center justify-between gap-4">
              <div>
                <label htmlFor="split-count" className="block text-xs font-semibold text-[#3B4E44] mb-1">
                  Split Bill Between Guests
                </label>
                <select
                  id="split-count"
                  value={splitCount}
                  onChange={(e) => setSplitCount(Number(e.target.value))}
                  className="rounded-xl border border-[#E0E3D9] px-3 py-2 text-xs bg-white font-medium"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? 'Single Bill (1 guest)' : `Split ${n} Ways (${symbol}${splits[0].toFixed(2)}/person)`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#3B4E44] mb-1">Staff Tip</span>
                <div className="flex gap-1.5">
                  {[0, 10, 15, 20].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setTipPercent(pct)}
                      className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold border ${
                        tipPercent === pct
                          ? 'bg-[#143326] text-white border-[#143326]'
                          : 'bg-white text-[#3B4E44] border-[#E0E3D9]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Sticky Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-base font-bold text-[#143326]">Order Summary</h2>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={item.cartKey} className="flex items-start justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium text-[#143326]">
                    {item.quantity}x {item.foodItem.name}
                  </p>
                  <p className="text-xs text-[#5A6860]">
                    {formatItemSelectionsSummary({ ...item, spiceLevel: undefined })}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-[#143326] font-medium">
                  {symbol}{(item.unitPrice * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#EFF1EB]">
            <label htmlFor="promo-code-input" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
              Promo or Loyalty Voucher (Try EMBER15)
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-[#7E8E85] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="promo-code-input"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="EMBER15"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E0E3D9] text-xs font-mono uppercase"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyPromo}
                className="px-4 py-2 rounded-xl bg-[#143326] text-white text-xs font-semibold hover:bg-[#1E4735]"
              >
                Apply
              </button>
            </div>
          </div>

          {canApplyStaffBillingDiscount && (
            <div className="pt-3 border-t border-[#EFF1EB] space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="staff-billing-discount-pct" className="text-xs font-semibold text-[#143326]">
                  Staff Billing Discount (%)
                </label>
                <span className="text-[11px] text-[#5A6860]">Live offer override (0–90%)</span>
              </div>
              <div className="grid grid-cols-12 gap-2">
                <input
                  id="staff-billing-discount-pct"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  value={staffDiscountPercent}
                  onChange={(e) => setStaffDiscountPercent(e.target.value)}
                  placeholder="0%"
                  className="col-span-4 px-3 py-2 rounded-xl border border-[#E0E3D9] text-xs font-mono"
                />
                <input
                  id="staff-billing-discount-label"
                  type="text"
                  value={staffDiscountLabel}
                  onChange={(e) => setStaffDiscountLabel(e.target.value)}
                  placeholder="Mega Sale / Black Friday"
                  className="col-span-8 px-3 py-2 rounded-xl border border-[#E0E3D9] text-xs"
                />
              </div>
            </div>
          )}

          {/* Loyalty Points & Milestone Threshold Discount */}
          <div className="pt-3 border-t border-[#EFF1EB] space-y-2.5">
            {user ? (
              <div className="rounded-xl border border-[#E0E3D9] bg-[#F8F7F3] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#143326] inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#9E2A2B]" />
                    {unlockedMilestone.name} Loyalty · {customerPoints.toLocaleString()} pts
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    +{projectedPointsEarned} pts on this order
                  </span>
                </div>

                {unlockedMilestone.discountPercent > 0 && (
                  <label className="flex items-start gap-2.5 text-xs text-[#143326] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyMilestone && milestoneResult.eligible}
                      disabled={!milestoneResult.eligible}
                      onChange={(e) => setApplyMilestone(e.target.checked)}
                      className="mt-0.5 rounded border-[#CED4C6] text-[#9E2A2B] focus:ring-[#9E2A2B]"
                    />
                    <span>
                      {milestoneResult.eligible ? (
                        <>
                          Apply <strong>{unlockedMilestone.name} {unlockedMilestone.discountPercent}% Milestone Discount</strong>{' '}
                          <span className="font-mono text-emerald-700 font-semibold">
                            (-{symbol}{milestoneResult.discountAmount.toFixed(2)})
                          </span>
                        </>
                      ) : (
                        <span className="text-[#5A6860]">
                          Add {symbol}{(unlockedMilestone.minOrderAmount - itemsSubtotal).toFixed(2)} more to unlock your{' '}
                          {unlockedMilestone.discountPercent}% {unlockedMilestone.name} discount
                        </span>
                      )}
                    </span>
                  </label>
                )}

                {redeemablePoints >= minRedeemPoints && (
                  <label className="flex items-start gap-2.5 text-xs text-[#143326] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={redeemPointsCredit}
                      onChange={(e) => setRedeemPointsCredit(e.target.checked)}
                      className="mt-0.5 rounded border-[#CED4C6] text-[#9E2A2B] focus:ring-[#9E2A2B]"
                    />
                    <span>
                      Redeem <span className="font-mono font-semibold">{redeemablePoints.toLocaleString()} pts</span> for{' '}
                      <span className="font-mono text-emerald-700 font-semibold">
                        -{symbol}{((redeemablePoints * pointValueInCents) / 100).toFixed(2)}
                      </span>{' '}
                      instant credit
                    </span>
                  </label>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E0E3D9] bg-[#F8F7F3] p-3.5 flex items-center justify-between gap-3">
                <div className="text-xs text-[#3B4E44]">
                  <p className="font-semibold text-[#143326]">
                    Sign in to earn +{projectedPointsEarned} loyalty points
                  </p>
                  <p className="text-[#5A6860]">
                    Use Google (Gmail) or Email to unlock 5%–15% threshold discounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="px-3 py-1.5 rounded-lg bg-[#143326] text-white text-xs font-semibold hover:bg-[#9E2A2B] transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#EFF1EB] space-y-2 text-sm">
            <div className="flex justify-between text-[#4A5C53]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{symbol}{totals.subtotal.toFixed(2)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>
                  {[
                    appliedPromoCode ? `Promo (${appliedPromoCode})` : '',
                    manualDiscountPercent > 0
                      ? `${staffDiscountLabel.trim() || 'Billing Offer'} (${manualDiscountPercent}%)`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' + ')}
                </span>
                <span className="font-mono tabular-nums">-{symbol}{totals.discountAmount.toFixed(2)}</span>
              </div>
            )}
            {totals.loyaltyDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Loyalty & Milestone Discount</span>
                <span className="font-mono tabular-nums">-{symbol}{totals.loyaltyDiscount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#4A5C53]">
              <span>Tax ({settings?.taxRatePercent ?? 8.5}%)</span>
              <span className="font-mono tabular-nums">{symbol}{totals.taxAmount.toFixed(2)}</span>
            </div>
            {totals.serviceCharge > 0 && (
              <div className="flex justify-between text-[#4A5C53]">
                <span>Dine-In Service ({settings?.serviceChargePercent ?? 5}%)</span>
                <span className="font-mono tabular-nums">{symbol}{totals.serviceCharge.toFixed(2)}</span>
              </div>
            )}
            {orderType === 'delivery' && (
              <div className="flex justify-between text-[#4A5C53]">
                <span>Delivery Fee ({deliveryZone})</span>
                <span className="font-mono tabular-nums">
                  {totals.deliveryFee === 0 ? 'FREE' : `${symbol}${totals.deliveryFee.toFixed(2)}`}
                </span>
              </div>
            )}
            {totals.tipAmount > 0 && (
              <div className="flex justify-between text-[#4A5C53]">
                <span>Tip ({tipPercent}%)</span>
                <span className="font-mono tabular-nums">{symbol}{totals.tipAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="pt-3 border-t border-[#E0E3D9] flex justify-between items-baseline">
              <span className="text-base font-bold text-[#143326]">Total</span>
              <span className="text-2xl font-mono font-bold text-[#143326] tabular-nums">
                {symbol}{totals.totalAmount.toFixed(2)}
              </span>
            </div>
            {splitCount > 1 && (
              <p className="text-xs text-[#5A6860] text-right font-mono">
                {splitCount} splits: {splits.map((s) => `${symbol}${s.toFixed(2)}`).join(' · ')}
              </p>
            )}
          </div>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm"
          >
            {submitting ? 'Placing Order & Verifying...' : `Confirm Order · ${symbol}${totals.totalAmount.toFixed(2)}`}
          </motion.button>
        </aside>
      </form>
    </div>
  );
}

const CONFETTI_RAYS = [
  { angle: 0, dist: 54, color: '#C6923A' },
  { angle: 45, dist: 62, color: '#9E2A2B' },
  { angle: 90, dist: 50, color: '#143326' },
  { angle: 135, dist: 64, color: '#C6923A' },
  { angle: 180, dist: 54, color: '#10B981' },
  { angle: 225, dist: 60, color: '#9E2A2B' },
  { angle: 270, dist: 50, color: '#C6923A' },
  { angle: 315, dist: 62, color: '#143326' },
];

export function OrderConfirmationPage() {
  const { lastConfirmedOrder, navigate, restaurant } = useApp();
  const symbol = restaurant?.currencySymbol || '৳';

  if (!lastConfirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#143326] font-display">No recent order found</h1>
        <button
          type="button"
          onClick={() => navigate('track')}
          className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] text-white text-sm font-semibold"
        >
          Look Up Existing Order
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="bg-white border border-[#E0E3D9] rounded-2xl p-6 sm:p-10 space-y-6 shadow-sm"
      >
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            {/* Animated Celebration Checkmark Burst */}
            <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
              {CONFETTI_RAYS.map((ray, i) => {
                const rad = (ray.angle * Math.PI) / 180;
                const tx = Math.cos(rad) * ray.dist;
                const ty = Math.sin(rad) * ray.dist;
                return (
                  <motion.span
                    key={i}
                    initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                    animate={{ x: tx, y: ty, scale: 1, opacity: 0 }}
                    transition={{ duration: 0.75, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                    style={{ backgroundColor: ray.color }}
                    className="absolute w-2 h-2 rounded-full pointer-events-none"
                  />
                );
              })}
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                className="w-13 h-13 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center"
              >
                <svg viewBox="0 0 24 24" className="w-7 h-7 fill-none stroke-current stroke-[2.5]">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 12.5l2.8 2.8L16.5 9.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Order Sent to Kitchen
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#143326] font-display">
                Order {lastConfirmedOrder.orderNumber}
              </h1>
            </div>
          </div>

          <div className="text-left sm:text-right font-mono">
            <p className="text-xs text-[#5A6860]">Total Amount</p>
            <p className="text-xl font-bold text-[#143326] tabular-nums">
              {symbol}{lastConfirmedOrder.totalAmount.toFixed(2)}
            </p>
            <p className="text-xs text-[#5A6860] uppercase">
              {lastConfirmedOrder.paymentStatus} · {lastConfirmedOrder.paymentMethod}
            </p>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-[#F8F7F3] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs border border-[#E6E9E0]"
        >
          <div>
            <span className="text-[#5A6860] block">Service Type</span>
            <span className="font-semibold text-[#143326] capitalize">
              {lastConfirmedOrder.orderType.replace('_', ' ')}
              {lastConfirmedOrder.tableNumber ? ` · ${lastConfirmedOrder.tableNumber}` : ''}
            </span>
          </div>
          <div>
            <span className="text-[#5A6860] block">Estimated Time</span>
            <span className="font-semibold text-[#143326] font-mono">
              ~{lastConfirmedOrder.estimatedPrepMinutes} mins
            </span>
          </div>
          <div>
            <span className="text-[#5A6860] block">Loyalty Points Earned</span>
            <motion.span
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.35, type: 'spring' }}
              className="font-semibold text-[#9E2A2B] font-mono inline-block"
            >
              +{lastConfirmedOrder.pointsEarned} pts
            </motion.span>
          </div>
        </motion.div>

        <div className="space-y-2 border-t border-[#EFF1EB] pt-4">
          <h2 className="text-sm font-bold text-[#143326]">Items Ordered</h2>
          {lastConfirmedOrder.items.map((it) => (
            <div key={it.id} className="flex justify-between text-sm text-[#3B4E44]">
              <span>
                {it.quantity}x {it.foodName}
              </span>
              <span className="font-mono tabular-nums">{symbol}{it.totalPrice.toFixed(2)}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E0E3D9]">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() =>
              navigate('track', {
                trackToken: lastConfirmedOrder.trackingToken,
                orderNumber: lastConfirmedOrder.orderNumber,
              })
            }
            className="px-6 py-3 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <span>Track Live Kitchen Progress</span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
          <button
            type="button"
            onClick={() => downloadOrderInvoicePdf(lastConfirmedOrder, restaurant)}
            className="px-5 py-3 rounded-xl border border-[#CED4C6] bg-white hover:bg-[#EFF1EB] text-[#143326] text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Download PDF Invoice
          </button>
        </div>
      </motion.div>
    </div>
  );
}
