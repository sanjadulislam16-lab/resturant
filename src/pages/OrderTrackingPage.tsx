import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Download,
  Printer,
  Search,
  Star,
  Truck,
  Utensils,
  Bell,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { OrderData } from '../types';
import {
  ORDER_STAGES,
  formatItemSelectionsSummary,
  getEstimatedRemainingMinutes,
  getStageIndex,
  getStageLabel,
} from '../utils/orderMath';
import { downloadOrderInvoicePdf } from '../utils/pdfExport';
import { parseJsonSafe } from '../utils/apiUrl';
import { extractOrderFromWsEvent } from '../utils/orderNotifications';

export function OrderTrackingPage() {
  const {
    trackingQuery,
    setTrackingQuery,
    lastWsEvent,
    wsConnected,
    restaurant,
    setCallWaiterOpen,
    notify,
    watchOrders,
    markOrderAlertsAsRead,
    playSound,
    lastConfirmedOrder,
    watchedOrders,
  } = useApp();

  const symbol = restaurant?.currencySymbol || '৳';
  const [order, setOrder] = useState<OrderData | null>(lastConfirmedOrder);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveMilestoneAlert, setLiveMilestoneAlert] = useState<string | null>(null);
  const [showManualLookup, setShowManualLookup] = useState(false);

  const [lookupOrderNum, setLookupOrderNum] = useState(
    trackingQuery.orderNumber || lastConfirmedOrder?.orderNumber || ''
  );
  const [lookupPhone, setLookupPhone] = useState('');

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [paying, setPaying] = useState(false);

  const fetchTrackedOrder = useCallback(async (params: { token?: string; orderNumber?: string; phone?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (params.token) {
        qs.set('token', params.token);
      } else if (params.orderNumber && params.phone) {
        qs.set('orderNumber', params.orderNumber);
        qs.set('phone', params.phone);
      } else {
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/orders/track?${qs.toString()}`);
      const data = await parseJsonSafe<{ order: OrderData; error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not locate order');
      setOrder(data.order);
      if (data.order) {
        watchOrders([data.order]);
        markOrderAlertsAsRead({ orderId: data.order.id });
      }
      if (params.token && data.order?.orderNumber) {
        setLookupOrderNum(data.order.orderNumber);
        setLookupPhone('');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to track order');
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [watchOrders, markOrderAlertsAsRead]);

  useEffect(() => {
    const autoToken =
      trackingQuery.token || lastConfirmedOrder?.trackingToken || watchedOrders[0]?.trackingToken;
    if (!autoToken) return;
    if (order?.trackingToken === autoToken) return;
    fetchTrackedOrder({ token: autoToken });
  }, [trackingQuery.token, lastConfirmedOrder?.trackingToken, watchedOrders, order?.trackingToken, fetchTrackedOrder]);

  // Real-Time WebSocket Sync with live milestone notification banner & animation
  useEffect(() => {
    if (!lastWsEvent || !order) return;
    const extracted = extractOrderFromWsEvent(lastWsEvent);
    if (!extracted) return;
    const updated = extracted.order;
    if (updated.id === order.id || updated.orderNumber === order.orderNumber) {
      const hasChanges =
        updated.status !== order.status ||
        updated.statusHistory.length !== order.statusHistory.length ||
        updated.paymentStatus !== order.paymentStatus;
      if (!hasChanges) return;

      const stageMoved = updated.status !== order.status;
      setOrder(updated);
      markOrderAlertsAsRead({ orderId: updated.id });
      if (stageMoved) {
        const label = getStageLabel(updated.status, updated.orderType);
        setLiveMilestoneAlert(`Live Update: ${label}`);
        playSound('orderAlert');
      }
    }
  }, [lastWsEvent, order, markOrderAlertsAsRead, playSound]);

  // Background polling fallback for serverless environments without WebSocket (e.g. Netlify Functions)
  useEffect(() => {
    if (wsConnected || !order) return;
    if (order.status === 'completed' || order.status === 'rejected' || order.status === 'cancelled') return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/track?token=${encodeURIComponent(order.trackingToken)}`);
        if (!res.ok) return;
        const data = await parseJsonSafe<{ order?: OrderData }>(res);
        const updated = data.order;
        if (!updated) return;

        if (
          updated.status !== order.status ||
          updated.statusHistory.length > order.statusHistory.length ||
          updated.paymentStatus !== order.paymentStatus
        ) {
          setOrder(updated);
          if (updated.status !== order.status) {
            const label = getStageLabel(updated.status, updated.orderType);
            setLiveMilestoneAlert(`Live Update: ${label}`);
            playSound('orderAlert');
            notify(`Live update: ${label}`, 'info');
          }
        }
      } catch {
        // silent background poll retry
      }
    }, 3500);

    return () => clearInterval(timer);
  }, [wsConnected, order, notify, playSound]);

  useEffect(() => {
    if (!liveMilestoneAlert) return;
    const t = setTimeout(() => setLiveMilestoneAlert(null), 7000);
    return () => clearTimeout(t);
  }, [liveMilestoneAlert]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackingQuery({ orderNumber: lookupOrderNum });
    fetchTrackedOrder({ orderNumber: lookupOrderNum, phone: lookupPhone });
  };

  const handleSettleBill = async (method: string) => {
    if (!order) return;
    setPaying(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment failed');
      setOrder(data.order);
      notify('Payment verified and invoice updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Payment error', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !reviewComment.trim()) return;
    try {
      const firstItemId = order.items[0]?.foodItemId || undefined;
      const res = await fetch(`/api/orders/${order.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foodItemId: firstItemId,
          customerName: order.customerName,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit review');
      setReviewSubmitted(true);
      notify('Thank you for rating your experience!', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not post review', 'error');
    }
  };

  const currentIdx = order ? getStageIndex(order.status) : -1;
  const completedStagesCount = order
    ? order.status === 'completed'
      ? ORDER_STAGES.length
      : Math.max(1, currentIdx + 1)
    : 0;
  const progressPercent = order
    ? Math.min(100, Math.round((completedStagesCount / ORDER_STAGES.length) * 100))
    : 0;

  const remainingMins = order
    ? getEstimatedRemainingMinutes(order.status, order.estimatedPrepMinutes, order.createdAt)
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Top Tracking Header — auto-shows active order, no search required */}
      <div className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B] mb-0.5">
              Live Order Tracking
            </p>
            <h1 className="text-2xl font-bold text-[#143326] font-display">
              {order ? `Tracking ${order.orderNumber}` : 'Track Your Order in Real Time'}
            </h1>
            <p className="text-xs text-[#5A6860] mt-0.5">
              {order
                ? 'Updates automatically step-by-step with sound & top notifications — no search needed.'
                : 'Place an order or select a recent order to watch every kitchen step live.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {order && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#10221B] text-[#F6DFB2] text-xs font-mono font-bold tabular-nums">
                Step {completedStagesCount}/{ORDER_STAGES.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowManualLookup((v) => !v)}
              aria-expanded={showManualLookup || !order}
              className="px-3.5 py-2 rounded-xl border border-[#D8DACE] bg-white/70 hover:bg-white text-[#143326] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{showManualLookup ? 'Hide Search' : 'Track Another Order'}</span>
            </button>
          </div>
        </div>

        {/* One-click saved order switcher */}
        {watchedOrders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6E9E0]">
            <span className="text-[11px] font-semibold text-[#5A6860]">Your Recent Orders:</span>
            {watchedOrders.map((ref) => {
              const active = order?.orderNumber === ref.orderNumber;
              return (
                <button
                  key={ref.orderNumber}
                  type="button"
                  onClick={() => {
                    setTrackingQuery({ token: ref.trackingToken, orderNumber: ref.orderNumber });
                    fetchTrackedOrder({ token: ref.trackingToken });
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                    active
                      ? 'bg-[#143326] border-[#143326] text-[#F6DFB2]'
                      : 'bg-white/75 border-[#D8DACE] text-[#3B4E44] hover:border-[#143326]'
                  }`}
                >
                  {ref.orderNumber}
                </button>
              );
            })}
          </div>
        )}

        {/* Manual lookup form only when requested or no saved orders exist */}
        {(showManualLookup || !order) && (
          <form onSubmit={handleLookupSubmit} className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-[#E6E9E0]">
            <div>
              <label htmlFor="track-order-id" className="block text-[11px] font-semibold text-[#3B4E44] mb-1">
                Order ID
              </label>
              <input
                id="track-order-id"
                type="text"
                required
                value={lookupOrderNum}
                onChange={(e) => setLookupOrderNum(e.target.value)}
                placeholder="SE-104201"
                className="w-36 rounded-xl border border-[#E0E3D9] bg-white px-3 py-2 text-xs font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="track-phone" className="block text-[11px] font-semibold text-[#3B4E44] mb-1">
                Phone (Last 4+)
              </label>
              <input
                id="track-phone"
                type="text"
                required
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="0188"
                className="w-28 rounded-xl border border-[#E0E3D9] bg-white px-3 py-2 text-xs font-mono"
              />
            </div>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#143326] hover:bg-[#9E2A2B] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? 'Checking...' : 'Track'}</span>
            </motion.button>
          </form>
        )}
        {error && <p className="text-xs font-medium text-[#9E2A2B] mt-1">{error}</p>}
      </div>

      {/* Animated Live Milestone Notification */}
      <AnimatePresence>
        {liveMilestoneAlert && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, scale: 0.96, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="rounded-2xl liquid-glass-dark text-[#F8F7F3] px-5 py-4 flex items-center justify-between gap-4"
            role="status"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4A34F]/20 text-[#D4A34F] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-[#D4A34F] font-semibold">
                  Real-Time Kitchen Notification
                </p>
                <p className="text-sm font-semibold">{liveMilestoneAlert}</p>
              </div>
            </div>
            <span className="text-xs font-mono text-[#D4A34F] font-bold">{progressPercent}%</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tracked Order Display */}
      {order ? (
        <div className="space-y-6">
          <div className="liquid-glass rounded-3xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFF1EB]">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6860] mb-1">
                  <span className="font-mono font-bold text-[#143326]">{order.orderNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{order.orderType.replace('_', ' ')}</span>
                  {order.tableNumber && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#9E2A2B]">Table {order.tableNumber}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{new Date(order.createdAt).toLocaleString()}</span>
                </div>
                <motion.h2
                  key={order.status}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="text-xl sm:text-2xl font-bold text-[#143326] font-display"
                >
                  {getStageLabel(order.status, order.orderType)}
                </motion.h2>
                {order.status === 'rejected' && order.rejectionReason && (
                  <p className="text-sm text-[#9E2A2B] font-medium mt-1">Reason: {order.rejectionReason}</p>
                )}
              </div>

              <div className="flex items-center gap-5">
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#5A6860]">Completion</p>
                  <p className="text-xl font-mono font-bold text-[#143326] tabular-nums">
                    {progressPercent}%
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#5A6860]">Est. Remaining</p>
                  <p className="text-xl font-mono font-bold text-[#9E2A2B] tabular-nums inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    {remainingMins === 0 ? 'Done' : `${remainingMins} min`}
                  </p>
                </div>
              </div>
            </div>

            {/* Animated Live Linear Progress Track */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#4A5C53]">
                <span>Stage {completedStagesCount} of {ORDER_STAGES.length}</span>
                <span className="font-mono text-[#143326]">{progressPercent}% Completed</span>
              </div>
              <div className="h-3 w-full rounded-full bg-[#EFF1EB] overflow-hidden relative">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  className="h-full rounded-full bg-gradient-to-r from-[#143326] via-[#9E2A2B] to-[#C6923A] relative overflow-hidden"
                >
                  <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer" />
                </motion.div>
              </div>
            </div>

            {/* Channel-Specific Live Notice */}
            {order.orderType === 'dine_in' && (
              <div className="bg-[#F8F7F3] border border-[#E6E9E0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <Utensils className="w-4 h-4 text-[#9E2A2B]" />
                  <span>
                    Dine-In Service at <strong className="font-semibold">Table {order.tableNumber}</strong>
                    {order.status === 'food_ready' && ' — Your dishes are hot at the pass and being brought over!'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCallWaiterOpen(true)}
                  className="px-3.5 py-2 rounded-lg border border-[#D4D9CE] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EFF1EB]"
                >
                  <Bell className="w-3.5 h-3.5 text-[#9E2A2B]" /> Call Waiter
                </button>
              </div>
            )}

            {order.orderType === 'delivery' && order.deliveryAssignment && (
              <div className="bg-[#F8F7F3] border border-[#E6E9E0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-[#9E2A2B]" />
                  <span>
                    Delivery Status:{' '}
                    <strong className="capitalize">{order.deliveryAssignment.deliveryStatus.replace(/_/g, ' ')}</strong>
                    {order.deliveryAssignment.driverName &&
                      ` · Courier: ${order.deliveryAssignment.driverName} (${order.deliveryAssignment.driverPhone || ''})`}
                  </span>
                </div>
                <span className="text-xs text-[#5A6860] font-mono">
                  {order.deliveryAddress}
                </span>
              </div>
            )}

            {/* 9-Stage Live Progress Stepper */}
            <div className="pt-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5A6860] mb-4">
                9-Stage Live Kitchen & Fulfillment Timeline
              </h3>
              <div className="space-y-3">
                {ORDER_STAGES.map((stage, idx) => {
                  const isCompleted = currentIdx > idx || order.status === 'completed';
                  const isActive = currentIdx === idx && order.status !== 'completed';
                  const historyEntry = order.statusHistory.find((h) => h.status === stage.key);
                  const stageTitle = getStageLabel(stage.key, order.orderType);

                  return (
                    <motion.div
                      key={stage.key}
                      layout
                      animate={
                        isActive
                          ? { scale: 1.01, borderColor: '#9E2A2B' }
                          : { scale: 1 }
                      }
                      transition={{ duration: 0.25 }}
                      className={`flex items-start gap-3.5 p-3.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'border-[#9E2A2B] bg-[#9E2A2B]/6 shadow-xs'
                          : isCompleted
                            ? 'border-[#E0E3D9] bg-white'
                            : 'border-[#EFF1EB] bg-[#F8F7F3]/60 opacity-60'
                      }`}
                    >
                      <div className="relative shrink-0 mt-0.5">
                        {isActive && (
                          <motion.span
                            animate={{ scale: [1, 1.45, 1], opacity: [0.5, 0, 0.5] }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                            className="absolute inset-0 rounded-full bg-[#9E2A2B]"
                          />
                        )}
                        <div
                          className={`relative w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                            isCompleted
                              ? 'bg-[#143326] text-white'
                              : isActive
                                ? 'bg-[#9E2A2B] text-white'
                                : 'bg-[#E6E9E0] text-[#5A6860]'
                          }`}
                        >
                          {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#143326]">{stageTitle}</p>
                          {historyEntry && (
                            <span className="text-xs font-mono text-[#5A6860] tabular-nums">
                              {new Date(historyEntry.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                        {historyEntry?.note && (
                          <p className="text-xs text-[#4A5C53] mt-0.5">{historyEntry.note}</p>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Order Items, Payment Settlement & Invoice */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#143326] font-display">Items & Billing Summary</h3>
              <div className="space-y-2.5 divide-y divide-[#EFF1EB] text-sm">
                {order.items.map((item) => (
                  <div key={item.id} className="pt-2.5 first:pt-0 flex justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#143326]">
                        {item.quantity}x {item.foodName}
                      </p>
                      <p className="text-xs text-[#5A6860]">
                        {formatItemSelectionsSummary({ ...item, spiceLevel: undefined })}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-medium">
                      {symbol}{item.totalPrice.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#E0E3D9] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#4A5C53]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{symbol}{order.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#4A5C53]">
                  <span>Tax & Service</span>
                  <span className="font-mono tabular-nums">
                    {symbol}{(order.taxAmount + order.serviceCharge).toFixed(2)}
                  </span>
                </div>
                {order.deliveryFee > 0 && (
                  <div className="flex justify-between text-[#4A5C53]">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">{symbol}{order.deliveryFee.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-[#143326] pt-2 border-t border-[#EFF1EB]">
                  <span>Total ({order.paymentStatus.toUpperCase()})</span>
                  <span className="font-mono tabular-nums">{symbol}{order.totalAmount.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => downloadOrderInvoicePdf(order, restaurant)}
                  className="px-4 py-2 rounded-xl border border-[#CED4C6] bg-white hover:bg-[#EFF1EB] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> PDF Invoice
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl border border-[#CED4C6] bg-white hover:bg-[#EFF1EB] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Receipt
                </button>
                {order.paymentStatus !== 'paid' && (
                  <button
                    type="button"
                    disabled={paying}
                    onClick={() => handleSettleBill('card')}
                    className="px-4 py-2 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CreditCard className="w-3.5 h-3.5" /> {paying ? 'Verifying...' : 'Pay Now'}
                  </button>
                )}
              </div>
            </div>

            {/* Post-Order Review */}
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#143326] font-display">Rate Your Experience</h3>
              {reviewSubmitted ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
                  <p className="text-sm font-semibold text-[#143326]">Review Published</p>
                  <p className="text-xs text-[#5A6860]">Thank you for sharing feedback with our kitchen.</p>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-4">
                  <div>
                    <span className="block text-xs font-semibold text-[#3B4E44] mb-1.5">Star Rating</span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          aria-label={`Rate ${star} stars`}
                          className="p-1.5 rounded-lg hover:bg-[#EFF1EB]"
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= reviewRating ? 'fill-[#C6923A] text-[#C6923A]' : 'text-[#D4D9CE]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="order-review-comment" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                      Comments
                    </label>
                    <textarea
                      id="order-review-comment"
                      rows={3}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="How were the dishes, spice balance, and service?"
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#143326] hover:bg-[#9E2A2B] text-white text-xs font-semibold transition-colors"
                  >
                    Submit Review
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-[#5A6860]">
          Enter an Order ID and phone verification above to inspect live 9-stage progress.
        </div>
      )}
    </div>
  );
}
