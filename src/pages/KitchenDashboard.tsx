import { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, ChefHat, Clock, Flame, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import type { OrderData } from '../types';
import { formatItemSelectionsSummary, getKdsTimerTone, type OrderStageKey } from '../utils/orderMath';
import { applyOrderWsEvent } from '../utils/orderNotifications';

const KDS_COLUMNS: Array<{
  id: string;
  title: string;
  statuses: OrderStageKey[];
}> = [
  { id: 'new', title: 'New Orders', statuses: ['order_placed', 'order_confirmed'] },
  { id: 'accepted', title: 'Accepted', statuses: ['accepted_by_kitchen'] },
  { id: 'preparing', title: 'Preparing', statuses: ['prep_started', 'being_prepared'] },
  { id: 'ready', title: 'Ready at Pass', statuses: ['food_ready'] },
  { id: 'completed', title: 'Handed Off / Done', statuses: ['ready_for_handoff', 'delivered_served', 'completed'] },
];

export function KitchenDashboard() {
  const { apiFetch, lastWsEvent, wsConnected, notify, markLocalOrderMutation } = useApp();
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rejectingOrderId, setRejectingOrderId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('Item temporarily out of stock');

  const fetchOrders = useCallback(
    async (silent = false) => {
      try {
        const data = await apiFetch<{ orders: OrderData[] }>('/api/ops/orders');
        setOrders((prev) => {
          if (silent && prev.length > 0) {
            const knownIds = new Set(prev.map((o) => o.id));
            const newOrders = data.orders.filter((o) => !knownIds.has(o.id));
            if (newOrders.length > 0) {
              notify(`New KDS ticket: ${newOrders[0].orderNumber}`, 'info');
            }
          }
          return data.orders;
        });
      } catch (err: unknown) {
        if (!silent) {
          notify(err instanceof Error ? err.message : 'Failed to load kitchen queue', 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiFetch, notify]
  );

  useEffect(() => {
    fetchOrders(false);
  }, [fetchOrders]);

  // Background polling fallback for serverless environments without WebSocket (e.g. Netlify Functions)
  useEffect(() => {
    if (wsConnected) return;
    const poll = setInterval(() => {
      fetchOrders(true);
    }, 4000);
    return () => clearInterval(poll);
  }, [wsConnected, fetchOrders]);

  // Live 15-second timer refresh for Green/Yellow/Red KDS indicators
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Real-time WebSocket updates
  useEffect(() => {
    if (!lastWsEvent) return;
    setOrders((prev) => {
      const result = applyOrderWsEvent(prev, lastWsEvent);
      if (result.createdOrder) {
        notify(`New KDS ticket: ${result.createdOrder.orderNumber}`, 'info');
      }
      return result.changed ? result.orders : prev;
    });
  }, [lastWsEvent, notify]);

  const advanceStatus = async (orderId: number, status: OrderStageKey, note?: string, rejectionReason?: string) => {
    markLocalOrderMutation(orderId, status);
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note, rejectionReason }),
      });
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      notify(`${res.order.orderNumber} updated to ${status.replace(/_/g, ' ')}`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not update order', 'error');
    }
  };

  const handleRejectConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingOrderId) return;
    await advanceStatus(rejectingOrderId, 'rejected', `Rejected: ${rejectReason}`, rejectReason);
    setRejectingOrderId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EC] inline-flex items-center gap-2.5">
            <ChefHat className="w-6 h-6 text-[#D4A34F]" /> Kitchen Display System (KDS)
          </h1>
          <p className="text-xs text-[#9CB3A6] mt-1">
            Real-time ticket queue synchronized with floor tables and customer tracking links.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-[#C5D5CD]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Normal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Taking Longer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Delayed
          </span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {KDS_COLUMNS.map((c) => (
            <div key={c.id} className="h-64 rounded-2xl bg-[#13251E] border border-[#223C31] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {KDS_COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => col.statuses.includes(o.status)).slice(0, 12);
            return (
              <section
                key={col.id}
                className="liquid-glass-dark rounded-3xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between px-1 pb-2 border-b border-white/10">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#E8EFEA]">{col.title}</h2>
                  <span className="font-mono text-xs font-bold text-[#D4A34F] tabular-nums">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <p className="text-xs text-[#7C9487] py-8 text-center">No tickets in {col.title}</p>
                ) : (
                  <div className="space-y-3">
                    <AnimatePresence mode="popLayout">
                      {colOrders.map((ord) => {
                        const elapsedMin = Math.max(
                          1,
                          Math.round((nowMs - new Date(ord.createdAt).getTime()) / 60000)
                        );
                        const tone = getKdsTimerTone(ord.createdAt, ord.estimatedPrepMinutes, nowMs);
                        const toneClasses =
                          col.id === 'completed'
                            ? 'border-[#223C31] bg-[#0F2019]'
                            : tone === 'delayed'
                              ? 'border-rose-500/60 bg-rose-950/25'
                              : tone === 'warning'
                                ? 'border-amber-500/60 bg-amber-950/20'
                                : 'border-emerald-500/40 bg-[#0F2019]';

                        return (
                          <motion.article
                            layout
                            initial={{ opacity: 0, scale: 0.96, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                            key={ord.id}
                            className={`rounded-xl border p-3.5 space-y-3 ${toneClasses}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="font-mono text-sm font-bold text-[#F4F2EC] block">
                                  {ord.orderNumber}
                                </span>
                                <span className="text-[11px] font-semibold text-[#D4A34F]">
                                  {ord.orderType === 'dine_in'
                                    ? `Table ${ord.tableNumber || '?'}`
                                    : ord.orderType.toUpperCase()}
                                </span>
                              </div>
                              <div className="text-right font-mono tabular-nums">
                                {col.id === 'completed' ? (
                                  <>
                                    <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" /> Done
                                    </span>
                                    <span className="block text-[10px] text-[#9CB3A6] capitalize">
                                      {ord.status.replace(/_/g, ' ')}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span
                                      className={`text-xs font-bold inline-flex items-center gap-1 ${
                                        tone === 'delayed'
                                          ? 'text-rose-400'
                                          : tone === 'warning'
                                            ? 'text-amber-400'
                                            : 'text-emerald-400'
                                      }`}
                                    >
                                      <Clock className="w-3 h-3" /> {elapsedMin}m
                                    </span>
                                    <span className="block text-[10px] text-[#7C9487]">
                                      Target {ord.estimatedPrepMinutes}m
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="space-y-1.5 border-y border-[#223C31] py-2.5 text-xs">
                              {ord.items.map((it) => (
                                <div key={it.id}>
                                  <p className="font-semibold text-[#F4F2EC]">
                                    {it.quantity}x {it.foodName}
                                  </p>
                                  {(it.selectedCustomizations.length > 0 || it.selectedAddons.length > 0 || it.spiceLevel) && (
                                    <p className="text-[11px] text-[#9CB3A6]">
                                      {formatItemSelectionsSummary(it, { addonPrefix: '+' })}
                                    </p>
                                  )}
                                  {it.specialInstructions && (
                                    <p className="text-[11px] text-amber-300">Note: {it.specialInstructions}</p>
                                  )}
                                </div>
                              ))}
                              {ord.specialInstructions && (
                                <p className="text-[11px] text-[#F6DFB2] pt-1">
                                  Ticket Note: {ord.specialInstructions}
                                </p>
                              )}
                            </div>

                            {/* KDS Actions */}
                            <div className="flex flex-wrap gap-1.5">
                              {col.id === 'new' && (
                                <>
                                  <motion.button
                                    whileTap={{ scale: 0.96 }}
                                    type="button"
                                    onClick={() => advanceStatus(ord.id, 'accepted_by_kitchen', 'Accepted on kitchen pass')}
                                    className="flex-1 py-2 px-2.5 rounded-lg bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" /> Accept
                                  </motion.button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectingOrderId(ord.id)}
                                    aria-label={`Reject ${ord.orderNumber}`}
                                    className="py-2 px-2.5 rounded-lg border border-[#2A483C] hover:bg-rose-950/60 hover:border-rose-600 text-[#C5D5CD] text-xs font-semibold transition-colors"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {col.id === 'accepted' && (
                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  type="button"
                                  onClick={() => advanceStatus(ord.id, 'prep_started', 'Cooking started on fire station')}
                                  className="w-full py-2 px-3 rounded-lg bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
                                >
                                  <Flame className="w-3.5 h-3.5" /> Start Cooking
                                </motion.button>
                              )}
                              {col.id === 'preparing' && (
                                <>
                                  {ord.status === 'prep_started' && (
                                    <motion.button
                                      whileTap={{ scale: 0.96 }}
                                      type="button"
                                      onClick={() => advanceStatus(ord.id, 'being_prepared', 'Plating and finishing')}
                                      className="w-full py-1.5 px-3 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-semibold"
                                    >
                                      Mark Being Prepared
                                    </motion.button>
                                  )}
                                  <motion.button
                                    whileTap={{ scale: 0.96 }}
                                    type="button"
                                    onClick={() => advanceStatus(ord.id, 'food_ready', 'Order plated & ready at pass')}
                                    className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                                  >
                                    Mark Food Ready
                                  </motion.button>
                                </>
                              )}
                              {col.id === 'ready' && (
                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  type="button"
                                  onClick={() =>
                                    advanceStatus(
                                      ord.id,
                                      'ready_for_handoff',
                                      ord.orderType === 'delivery'
                                        ? 'Dispatched to delivery courier'
                                        : ord.orderType === 'takeaway'
                                          ? 'Ready at pickup counter'
                                          : 'Picked up by table server'
                                    )
                                  }
                                  className="w-full py-2 px-3 rounded-lg bg-[#F4F2EC] hover:bg-white text-[#0D1B16] text-xs font-bold transition-colors"
                                >
                                  {ord.orderType === 'delivery'
                                    ? 'Out for Delivery'
                                    : ord.orderType === 'takeaway'
                                      ? 'Ready for Pickup'
                                      : 'Send to Table'}
                                </motion.button>
                              )}
                              {col.id === 'completed' && ord.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => advanceStatus(ord.id, 'completed', 'Order fulfilled & closed')}
                                  className="w-full py-2 px-3 rounded-lg border border-[#2A483C] hover:bg-[#182E25] text-[#E8EFEA] text-xs font-semibold transition-colors"
                                >
                                  Mark Completed
                                </button>
                              )}
                            </div>
                          </motion.article>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Reject Order Modal */}
      <AnimatePresence>
        {rejectingOrderId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#06100C]/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onSubmit={handleRejectConfirm}
              className="bg-[#13251E] border border-[#223C31] rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl"
            >
              <h2 className="font-display text-lg font-bold text-[#F4F2EC]">Reject Kitchen Ticket</h2>
              <div>
                <label htmlFor="reject-reason" className="block text-xs text-[#9CB3A6] mb-1.5">
                  Reason shown to customer & admin
                </label>
                <input
                  id="reject-reason"
                  type="text"
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingOrderId(null)}
                  className="px-4 py-2 rounded-xl border border-[#2A483C] text-xs font-semibold text-[#C5D5CD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  Confirm Rejection
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
