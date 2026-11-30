import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, CreditCard, Truck, Utensils } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import type { OrderData, StaffMember, WaiterRequestData } from '../types';
import { applyOrderWsEvent } from '../utils/orderNotifications';

export function StaffDashboard() {
  const { apiFetch, lastWsEvent, wsConnected, tables, refreshBootstrap, notify, markLocalOrderMutation } = useApp();
  const [waiterCalls, setWaiterCalls] = useState<WaiterRequestData[]>([]);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [discountDrafts, setDiscountDrafts] = useState<Record<number, string>>({});

  const loadData = useCallback(
    async (silent = false) => {
      try {
        const [reqRes, ordRes, staffRes] = await Promise.all([
          apiFetch<{ requests: WaiterRequestData[] }>('/api/waiter-requests'),
          apiFetch<{ orders: OrderData[] }>('/api/ops/orders'),
          apiFetch<{ staff: StaffMember[] }>('/api/admin/staff'),
        ]);
        setWaiterCalls((prev) => {
          if (silent && prev.length > 0) {
            const knownIds = new Set(prev.map((r) => r.id));
            const newPending = reqRes.requests.filter((r) => !knownIds.has(r.id) && r.status === 'pending');
            if (newPending.length > 0) {
              notify(`Waiter call from ${newPending[0].tableNumber}: ${newPending[0].requestType}`, 'info');
            }
          }
          return reqRes.requests;
        });
        setOrders(ordRes.orders);
        setStaffList(staffRes.staff);
      } catch (err: unknown) {
        if (!silent) {
          notify(err instanceof Error ? err.message : 'Failed to load staff dashboard', 'error');
        }
      }
    },
    [apiFetch, notify]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (wsConnected) return;
    const poll = setInterval(() => {
      loadData(true);
      refreshBootstrap();
    }, 4500);
    return () => clearInterval(poll);
  }, [wsConnected, loadData, refreshBootstrap]);

  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.event === 'waiter:requested' && lastWsEvent.payload) {
      const r = lastWsEvent.payload as WaiterRequestData;
      setWaiterCalls((prev) => [r, ...prev.filter((x) => x.id !== r.id)]);
      notify(`Waiter call from ${r.tableNumber}: ${r.requestType}`, 'info');
    } else if (lastWsEvent.event === 'waiter:updated' && lastWsEvent.payload) {
      const r = lastWsEvent.payload as WaiterRequestData;
      setWaiterCalls((prev) => prev.map((x) => (x.id === r.id ? r : x)));
    } else {
      setOrders((prev) => {
        const result = applyOrderWsEvent(prev, lastWsEvent);
        return result.changed ? result.orders : prev;
      });
    }
  }, [lastWsEvent, notify]);

  const handleCallStatus = async (id: number, status: 'acknowledged' | 'resolved') => {
    try {
      const res = await apiFetch<{ request: WaiterRequestData }>(`/api/waiter-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setWaiterCalls((prev) => prev.map((r) => (r.id === id ? res.request : r)));
      notify(`Request marked ${status}`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleServeOrComplete = async (orderId: number, status: 'delivered_served' | 'completed') => {
    markLocalOrderMutation(orderId, status);
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      refreshBootstrap();
      notify(`Order ${res.order.orderNumber} updated`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleApplyBillingDiscount = async (orderId: number) => {
    const rawPct = Number(discountDrafts[orderId] ?? 0);
    if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 90) {
      notify('Enter a valid discount percentage between 0 and 90', 'error');
      return;
    }
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${orderId}/discount`, {
        method: 'PATCH',
        body: JSON.stringify({
          discountPercent: rawPct,
          label: rawPct > 0 ? 'Floor Offer' : null,
        }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      notify(
        rawPct > 0
          ? `Applied ${rawPct}% billing discount to ${res.order.orderNumber}`
          : `Cleared billing discount on ${res.order.orderNumber}`,
        'success'
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to apply billing discount', 'error');
    }
  };

  const handleSettleCashOrCard = async (orderId: number, method: string) => {
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${orderId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      refreshBootstrap();
      notify(`Bill settled for ${res.order.orderNumber}`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Payment error', 'error');
    }
  };

  const handleAssignCourier = async (orderId: number, staffId: number, deliveryStatus: string) => {
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/delivery/${orderId}/assign`, {
        method: 'POST',
        body: JSON.stringify({ staffId, deliveryStatus }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      notify('Delivery assignment updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Delivery assignment failed', 'error');
    }
  };

  const activeCalls = waiterCalls.filter((c) => c.status !== 'resolved');
  const activeDineInOrders = orders.filter(
    (o) => o.orderType === 'dine_in' && o.status !== 'completed' && o.status !== 'rejected'
  );
  const activeDeliveries = orders.filter(
    (o) => o.orderType === 'delivery' && o.status !== 'completed' && o.status !== 'rejected'
  );
  const couriers = staffList.filter((s) => s.role === 'delivery' || s.role === 'waiter');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F4F2EC]">Waiter, Floor & Delivery Dispatch</h1>
        <p className="text-xs text-[#9CB3A6] mt-1">
          Live guest table requests, serving queue, bill settlements, and delivery courier dispatch.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Waiter Calls */}
        <section className="lg:col-span-5 liquid-glass-dark rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-sm font-bold text-[#F4F2EC] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D4A34F]" /> Incoming Waiter Calls
            </h2>
            <span className="font-mono text-xs font-bold text-[#D4A34F] tabular-nums">{activeCalls.length} active</span>
          </div>

          {activeCalls.length === 0 ? (
            <p className="text-xs text-[#7C9487] py-8 text-center">No pending table assistance calls.</p>
          ) : (
            <div className="space-y-3">
              {activeCalls.map((call) => (
                <motion.div
                  key={call.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-[#223C31] bg-[#0F2019] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-[#D4A34F]">
                      Table {call.tableNumber} · {call.requestType.toUpperCase()}
                    </span>
                    <span className="text-[11px] font-mono text-[#9CB3A6] tabular-nums">
                      {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {call.note && <p className="text-xs text-[#E8EFEA]">"{call.note}"</p>}
                  <div className="flex gap-2 pt-1">
                    {call.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleCallStatus(call.id, 'acknowledged')}
                        className="px-3 py-1.5 rounded-lg bg-[#182E25] hover:bg-[#223C31] border border-[#2A483C] text-xs font-semibold text-[#F4F2EC] transition-colors"
                      >
                        Acknowledge
                      </button>
                    )}
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => handleCallStatus(call.id, 'resolved')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Resolved
                    </motion.button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* Assigned Tables Snapshot */}
          <div className="pt-3 border-t border-[#223C31]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CB3A6] mb-2">
              Table Activity Overview ({tables.filter((t) => t.status !== 'available').length} active)
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {tables
                .filter((t) => t.status !== 'available')
                .map((t) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-[#0F2019] border border-[#223C31]">
                    <span className="font-mono font-bold text-[#F4F2EC]">{t.tableNumber}</span>
                    <span className="block text-[11px] text-[#D4A34F] capitalize">
                      {t.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* Table Serving & Billing + Delivery Dispatch */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#F4F2EC] inline-flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#D4A34F]" /> Active Dine-In Service & Bills
            </h2>
            {activeDineInOrders.length === 0 ? (
              <p className="text-xs text-[#7C9487] py-6 text-center">No active dine-in tickets.</p>
            ) : (
              <div className="space-y-3">
                {activeDineInOrders.map((ord) => (
                  <motion.div
                    key={ord.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-[#223C31] bg-[#0F2019] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#F4F2EC]">
                        {ord.orderNumber} · Table {ord.tableNumber} ({ord.customerName})
                      </p>
                      <p className="text-xs text-[#9CB3A6] mt-0.5">
                        Status: <span className="text-[#D4A34F] capitalize">{ord.status.replace(/_/g, ' ')}</span> ·{' '}
                        Payment: <span className="uppercase">{ord.paymentStatus}</span> (<span className="font-mono tabular-nums">${ord.totalAmount.toFixed(2)}</span>)
                        {ord.manualDiscountPercent ? (
                          <span className="text-emerald-400 font-semibold"> · {ord.manualDiscountPercent}% Off</span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(ord.status === 'food_ready' || ord.status === 'ready_for_handoff') && (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => handleServeOrComplete(ord.id, 'delivered_served')}
                          className="px-3 py-1.5 rounded-lg bg-[#D4A34F] hover:bg-[#E0B463] text-xs font-bold text-[#0D1B16] transition-colors"
                        >
                          Mark Served
                        </motion.button>
                      )}
                      {ord.paymentStatus !== 'paid' && (
                        <>
                          <div className="inline-flex items-center rounded-lg border border-[#2A483C] bg-[#13251E] overflow-hidden">
                            <input
                              type="number"
                              min="0"
                              max="90"
                              step="1"
                              aria-label={`Discount percent for ${ord.orderNumber}`}
                              value={discountDrafts[ord.id] ?? (ord.manualDiscountPercent ? String(ord.manualDiscountPercent) : '')}
                              onChange={(e) =>
                                setDiscountDrafts((prev) => ({ ...prev, [ord.id]: e.target.value }))
                              }
                              placeholder="% off"
                              className="w-16 bg-transparent px-2 py-1 text-xs font-mono text-[#F4F2EC] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleApplyBillingDiscount(ord.id)}
                              className="px-2 py-1 bg-[#1D392E] hover:bg-[#274B3D] text-[11px] font-semibold text-[#D4A34F] border-l border-[#2A483C]"
                            >
                              Apply %
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSettleCashOrCard(ord.id, 'cash')}
                            className="px-3 py-1.5 rounded-lg bg-[#182E25] hover:bg-[#223C31] border border-[#2A483C] text-xs font-semibold text-[#F4F2EC] inline-flex items-center gap-1 transition-colors"
                          >
                            <CreditCard className="w-3.5 h-3.5" /> Settle Bill
                          </button>
                        </>
                      )}
                      {ord.status === 'delivered_served' && (
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => handleServeOrComplete(ord.id, 'completed')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                        >
                          Complete
                        </motion.button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#F4F2EC] inline-flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#D4A34F]" /> Online Delivery Queue & Courier Assignment
            </h2>
            {activeDeliveries.length === 0 ? (
              <p className="text-xs text-[#7C9487] py-6 text-center">No active delivery orders.</p>
            ) : (
              <div className="space-y-3">
                {activeDeliveries.map((ord) => (
                  <motion.div
                    key={ord.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-[#223C31] bg-[#0F2019] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#F4F2EC]">
                          {ord.orderNumber} · {ord.customerName} ({ord.deliveryZone})
                        </p>
                        <p className="text-xs text-[#9CB3A6]">{ord.deliveryAddress}</p>
                      </div>
                      <span className="text-xs font-mono text-[#D4A34F] capitalize">
                        {ord.deliveryAssignment?.deliveryStatus.replace(/_/g, ' ') || 'unassigned'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Assign courier for ${ord.orderNumber}`}
                        value={ord.deliveryAssignment?.driverStaffId || ''}
                        onChange={(e) =>
                          e.target.value &&
                          handleAssignCourier(ord.id, Number(e.target.value), 'assigned')
                        }
                        className="rounded-lg bg-[#13251E] border border-[#223C31] px-3 py-1.5 text-xs text-[#F4F2EC]"
                      >
                        <option value="">Assign Courier...</option>
                        {couriers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.role})
                          </option>
                        ))}
                      </select>

                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => handleServeOrComplete(ord.id, 'delivered_served')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                      >
                        Confirm Delivered
                      </motion.button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
