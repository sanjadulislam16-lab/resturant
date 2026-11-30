import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, QrCode, Trash2, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import type { OrderData, RestaurantTable } from '../types';
import { QrModal } from '../components/QrModal';

const TABLE_STATUS_OPTIONS = [
  { key: 'available', label: 'Available', style: 'border-emerald-500/40 bg-emerald-950/25 text-emerald-300' },
  { key: 'occupied', label: 'Occupied', style: 'border-sky-500/40 bg-sky-950/25 text-sky-300' },
  { key: 'ordering', label: 'Ordering', style: 'border-amber-500/40 bg-amber-950/25 text-amber-300' },
  { key: 'preparing', label: 'Preparing', style: 'border-[#D4A34F]/55 bg-[#D4A34F]/15 text-[#F6DFB2]' },
  { key: 'food_served', label: 'Food Served', style: 'border-indigo-500/40 bg-indigo-950/25 text-indigo-300' },
  { key: 'bill_requested', label: 'Bill Requested', style: 'border-rose-500/50 bg-rose-950/25 text-rose-300' },
  { key: 'payment_pending', label: 'Payment Pending', style: 'border-yellow-500/50 bg-yellow-950/25 text-yellow-300' },
  { key: 'completed', label: 'Completed', style: 'border-[#345949] bg-[#182E25] text-[#C5D5CD]' },
];

export function FloorManagementPage() {
  const { tables, apiFetch, refreshBootstrap, setManualTable, navigate, wsConnected, notify } = useApp();
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);
  const [qrTable, setQrTable] = useState<RestaurantTable | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newNum, setNewNum] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newCap, setNewCap] = useState(4);
  const [newZone, setNewZone] = useState('Main Dining');

  const [transferToId, setTransferToId] = useState<number | ''>('');
  const [guestInput, setGuestInput] = useState('');

  const loadOpsOrders = useCallback(async () => {
    try {
      const res = await apiFetch<{ orders: OrderData[] }>('/api/ops/orders');
      setOrders(res.orders);
    } catch {
      // ignore if viewer lacks ops access
    }
  }, [apiFetch]);

  useEffect(() => {
    loadOpsOrders();
  }, [loadOpsOrders]);

  useEffect(() => {
    if (wsConnected) return;
    const poll = setInterval(() => {
      refreshBootstrap();
      loadOpsOrders();
    }, 5000);
    return () => clearInterval(poll);
  }, [wsConnected, refreshBootstrap, loadOpsOrders]);

  const zones = Array.from(new Set(tables.map((t) => t.zone)));

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/tables', {
        method: 'POST',
        body: JSON.stringify({ tableNumber: newNum, label: newLabel, capacity: newCap, zone: newZone }),
      });
      setShowAddForm(false);
      setNewNum('');
      setNewLabel('');
      await refreshBootstrap();
      notify('Table and unique QR code created', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to create table', 'error');
    }
  };

  const handleUpdateTable = async (tableId: number, updates: Record<string, unknown>) => {
    try {
      const res = await apiFetch<{ table: RestaurantTable }>(`/api/tables/${tableId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setSelectedTable((prev) => (prev && prev.id === tableId ? { ...prev, ...res.table } : prev));
      await refreshBootstrap();
      notify('Table status updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update table', 'error');
    }
  };

  const handleTransfer = async () => {
    if (!selectedTable || !transferToId) return;
    try {
      await apiFetch('/api/tables/transfer', {
        method: 'POST',
        body: JSON.stringify({ fromTableId: selectedTable.id, toTableId: Number(transferToId) }),
      });
      setTransferToId('');
      setSelectedTable(null);
      await refreshBootstrap();
      await loadOpsOrders();
      notify('Order transferred between tables', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Transfer failed', 'error');
    }
  };

  const handleDeleteTable = async (tableId: number) => {
    try {
      await apiFetch(`/api/tables/${tableId}`, { method: 'DELETE' });
      setSelectedTable(null);
      await refreshBootstrap();
      notify('Table removed', 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not delete table', 'error');
    }
  };

  const activeTableOrder = selectedTable
    ? orders.find((o) => o.id === selectedTable.activeOrderId || (o.tableNumber === selectedTable.tableNumber && o.status !== 'completed'))
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EC]">Floor & Table Management</h1>
          <p className="text-xs text-[#9CB3A6] mt-1">
            Interactive floor map with live 8-state statuses, order transfer, and printable QR codes.
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="px-4 py-2.5 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Table
        </motion.button>
      </div>

      {showAddForm && (
        <motion.form
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleAddTable}
          className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label htmlFor="tbl-num" className="block text-xs text-[#9CB3A6] mb-1">Table Code</label>
            <input
              id="tbl-num"
              required
              placeholder="T11"
              value={newNum}
              onChange={(e) => setNewNum(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC] uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="tbl-label" className="block text-xs text-[#9CB3A6] mb-1">Display Label</label>
            <input
              id="tbl-label"
              required
              placeholder="Table 11 · Terrace"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="tbl-zone" className="block text-xs text-[#9CB3A6] mb-1">Zone</label>
            <select
              id="tbl-zone"
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC]"
            >
              <option>Main Dining</option>
              <option>Patio</option>
              <option>Chef Counter</option>
              <option>Private Lounge</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={16}
              aria-label="Seats capacity"
              value={newCap}
              onChange={(e) => setNewCap(Number(e.target.value))}
              className="w-20 rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC]"
            />
            <button
              type="submit"
              className="flex-1 py-2 px-4 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors"
            >
              Save
            </button>
          </div>
        </motion.form>
      )}

      {/* Graphical Floor Map by Zone */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {zones.map((zone) => {
            const zoneTables = tables.filter((t) => t.zone === zone);
            return (
              <section key={zone} className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#223C31] pb-3">
                  <h2 className="text-sm font-bold text-[#F4F2EC]">{zone}</h2>
                  <span className="text-xs text-[#9CB3A6] font-mono tabular-nums">
                    {zoneTables.filter((t) => t.status === 'available').length}/{zoneTables.length} available
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {zoneTables.map((tbl) => {
                    const st = TABLE_STATUS_OPTIONS.find((s) => s.key === tbl.status) || TABLE_STATUS_OPTIONS[0];
                    const isSelected = selectedTable?.id === tbl.id;
                    return (
                      <motion.div
                        key={tbl.id}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        className={`rounded-2xl border p-4 transition-all ${st.style} ${
                          isSelected ? 'ring-2 ring-[#D4A34F]' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTable(tbl);
                            setGuestInput(tbl.currentGuestName || '');
                          }}
                          className="w-full text-left space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-base font-bold text-[#F4F2EC]">
                              {tbl.tableNumber}
                            </span>
                            <span className="text-[11px] font-mono inline-flex items-center gap-1 opacity-80 tabular-nums">
                              <Users className="w-3 h-3" /> {tbl.capacity}
                            </span>
                          </div>
                          <p className="text-xs font-semibold truncate">{st.label}</p>
                          <p className="text-[11px] opacity-80 truncate">
                            {tbl.currentGuestName || 'Ready for seating'}
                          </p>
                        </button>

                        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between">
                          <span className="text-[10px] font-mono opacity-75 tabular-nums">{tbl.scansCount || 0} scans</span>
                          <button
                            type="button"
                            onClick={() => setQrTable(tbl)}
                            aria-label={`View QR code for ${tbl.tableNumber}`}
                            className="p-1.5 rounded-lg bg-[#0D1B16]/60 hover:bg-[#0D1B16] text-[#F4F2EC] transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Right Table Inspector Panel */}
        <aside className="xl:col-span-4 bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-5">
          {selectedTable ? (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F4F2EC]">{selectedTable.label}</h2>
                  <p className="text-xs text-[#9CB3A6]">
                    {selectedTable.zone} · {selectedTable.capacity} seats
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrTable(selectedTable)}
                  className="px-3 py-1.5 rounded-lg bg-[#182E25] hover:bg-[#223C31] border border-[#2A483C] text-xs font-semibold inline-flex items-center gap-1.5 text-[#F4F2EC] transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#D4A34F]" /> QR Code
                </button>
              </div>

              <div>
                <label htmlFor="floor-guest-name" className="block text-xs text-[#9CB3A6] mb-1.5">
                  Assign Guest / Party Name
                </label>
                <div className="flex gap-2">
                  <input
                    id="floor-guest-name"
                    type="text"
                    value={guestInput}
                    onChange={(e) => setGuestInput(e.target.value)}
                    placeholder="Party name..."
                    className="flex-1 rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  />
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() =>
                      handleUpdateTable(selectedTable.id, {
                        currentGuestName: guestInput.trim() || null,
                        status: selectedTable.status === 'available' ? 'occupied' : selectedTable.status,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors"
                  >
                    Seat
                  </motion.button>
                </div>
              </div>

              <div>
                <span className="block text-xs text-[#9CB3A6] mb-2">Update Live Table Status</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {TABLE_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleUpdateTable(selectedTable.id, { status: opt.key })}
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left transition-colors ${
                        selectedTable.status === opt.key
                          ? 'border-[#D4A34F] bg-[#D4A34F]/20 text-[#F6DFB2]'
                          : 'border-[#223C31] bg-[#0F2019] text-[#C5D5CD] hover:bg-[#182E25]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeTableOrder && (
                <div className="p-3.5 rounded-xl bg-[#0F2019] border border-[#223C31] space-y-2 text-xs">
                  <div className="flex justify-between font-bold text-[#F4F2EC]">
                    <span>Active Order {activeTableOrder.orderNumber}</span>
                    <span className="font-mono text-[#D4A34F] tabular-nums">${activeTableOrder.totalAmount.toFixed(2)}</span>
                  </div>
                  <p className="text-[#9CB3A6]">
                    {activeTableOrder.items.map((i) => `${i.quantity}x ${i.foodName}`).join(', ')}
                  </p>
                  <p className="text-[#7C9487] uppercase">
                    Status: {activeTableOrder.status.replace(/_/g, ' ')} · Payment: {activeTableOrder.paymentStatus}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-[#223C31] space-y-2">
                <span className="block text-xs text-[#9CB3A6]">Transfer Table Order</span>
                <div className="flex gap-2">
                  <select
                    aria-label="Destination table for transfer"
                    value={transferToId}
                    onChange={(e) => setTransferToId(e.target.value ? Number(e.target.value) : '')}
                    className="flex-1 rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  >
                    <option value="">Select destination...</option>
                    {tables
                      .filter((t) => t.id !== selectedTable.id && t.status === 'available')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!transferToId}
                    onClick={handleTransfer}
                    className="px-3.5 py-2 rounded-xl bg-[#182E25] hover:bg-[#223C31] border border-[#2A483C] disabled:opacity-40 text-xs font-semibold text-[#F4F2EC] inline-flex items-center gap-1 transition-colors"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" /> Move
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#223C31]">
                <button
                  type="button"
                  onClick={() => handleUpdateTable(selectedTable.id, { status: 'available' })}
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  Mark Available
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTable(selectedTable.id)}
                  className="text-xs font-semibold text-rose-400 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Table
                </button>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#9CB3A6] space-y-2">
              <p className="font-semibold text-[#F4F2EC]">Select a Table on the Floor Map</p>
              <p>Click any table card to inspect its active order, update status, seat guests, transfer orders, or generate QR prints.</p>
            </div>
          )}
        </aside>
      </div>

      <QrModal
        table={qrTable}
        onClose={() => setQrTable(null)}
        onTestScan={(tableNum) => {
          setManualTable(tableNum);
          navigate('menu');
        }}
      />
    </div>
  );
}
