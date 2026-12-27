import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, X, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LIQUID_MODAL_VARIANTS } from '../utils/motionPresets';

const REQUEST_OPTIONS = [
  { key: 'water', label: 'Water Refill' },
  { key: 'napkins', label: 'Fresh Napkins & Cutlery' },
  { key: 'bill', label: 'Request Check / Bill' },
  { key: 'assistance', label: 'Waiter Assistance' },
  { key: 'other', label: 'Other Request' },
];

export function CallWaiterModal() {
  const { callWaiterOpen, setCallWaiterOpen, activeTableLock, tables, notify, playSound } = useApp();
  const [selectedTable, setSelectedTable] = useState(activeTableLock?.tableNumber || 'T01');
  const [requestType, setRequestType] = useState('water');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const effectiveTable = activeTableLock?.tableNumber || selectedTable;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/waiter-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: effectiveTable,
          requestType,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send request');
      setSent(true);
      playSound('waiterCall');
      notify(`Floor staff notified for Table ${effectiveTable}`, 'success');
      setTimeout(() => {
        setSent(false);
        setNote('');
        setCallWaiterOpen(false);
      }, 1100);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to send waiter call', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {callWaiterOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1B16]/55 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="call-waiter-title"
        >
          <motion.div
            variants={LIQUID_MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="liquid-glass-elevated text-[#143326] rounded-3xl max-w-md w-full p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#9E2A2B]/10 text-[#9E2A2B] flex items-center justify-center">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="call-waiter-title" className="text-lg font-bold font-display">
                    Call Table Staff
                  </h2>
                  <p className="text-xs text-[#5A6860]">Immediate alert to your dining room server</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCallWaiterOpen(false)}
                aria-label="Close waiter call modal"
                className="w-9 h-9 rounded-lg border border-[#E0E3D9] flex items-center justify-center hover:bg-[#EFF1EB]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sent ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-10 text-center space-y-2"
              >
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-[#143326]">Request Sent to Staff Dashboard</p>
                <p className="text-xs text-[#5A6860]">A server will be at {effectiveTable} shortly.</p>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="waiter-table-select" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                    Table Number
                  </label>
                  {activeTableLock ? (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] border border-[#E0E3D9] text-sm font-semibold text-[#143326]">
                      {activeTableLock.label} (QR Locked)
                    </div>
                  ) : (
                    <select
                      id="waiter-table-select"
                      value={selectedTable}
                      onChange={(e) => setSelectedTable(e.target.value)}
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                    >
                      {tables.map((t) => (
                        <option key={t.id} value={t.tableNumber}>
                          {t.label} ({t.zone})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#3B4E44] mb-2">How can we assist you?</span>
                  <div className="grid grid-cols-2 gap-2">
                    {REQUEST_OPTIONS.map((opt) => (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        key={opt.key}
                        type="button"
                        onClick={() => setRequestType(opt.key)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors ${
                          requestType === opt.key
                            ? 'border-[#9E2A2B] bg-[#9E2A2B]/10 text-[#9E2A2B] font-semibold'
                            : 'border-[#E0E3D9] hover:bg-[#F8F7F3] text-[#3B4E44]'
                        }`}
                      >
                        {opt.label}
                      </motion.button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="waiter-note" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                    Additional Note (Optional)
                  </label>
                  <input
                    id="waiter-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="E.g. Split bill 2 ways, high chair needed..."
                    className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                  />
                </div>

                <motion.button
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  disabled={submitting}
                  className="liquid-specular-sweep w-full py-3 rounded-xl liquid-glass-crimson hover:brightness-110 disabled:opacity-60 text-white text-sm font-semibold transition-all"
                >
                  {submitting ? 'Sending Request...' : `Notify Waiter · ${effectiveTable}`}
                </motion.button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
