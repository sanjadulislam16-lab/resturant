import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Bell, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getStageIndex, getStageLabel, ORDER_STAGES } from '../utils/orderMath';
import { LIQUID_SNAPPY_SPRING } from '../utils/motionPresets';

export function LiveOrderTrackerBar() {
  const {
    route,
    navigate,
    lastConfirmedOrder,
    watchedOrders,
    unreadOrderAlertCount,
    trackingBarDismissed,
    dismissTrackingBar,
    selectTrackedOrder,
  } = useApp();

  const order = lastConfirmedOrder;
  const shouldShow =
    Boolean(order) &&
    !trackingBarDismissed &&
    route !== 'track' &&
    route !== 'confirmation';

  const currentIdx = order ? getStageIndex(order.status) : -1;
  const isRejectedOrCancelled = order?.status === 'rejected' || order?.status === 'cancelled';
  const stepNumber = order
    ? order.status === 'completed'
      ? ORDER_STAGES.length
      : isRejectedOrCancelled
        ? 0
        : Math.max(1, currentIdx + 1)
    : 0;
  const stageLabel = order ? getStageLabel(order.status, order.orderType) : '';
  const progressPercent = order && !isRejectedOrCancelled
    ? Math.min(100, Math.round((stepNumber / ORDER_STAGES.length) * 100))
    : 0;

  return (
    <AnimatePresence>
      {shouldShow && order && (
        <motion.aside
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={LIQUID_SNAPPY_SPRING}
          aria-label="Live order status tracker"
          className="relative z-30 border-b border-[#223C31] bg-[#10221B]/95 backdrop-blur-xl text-[#F8F7F3] shadow-[0_10px_28px_-14px_rgba(13,27,22,0.55)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                  {order.status !== 'completed' && !isRejectedOrCancelled && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4A34F] opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      isRejectedOrCancelled
                        ? 'bg-rose-400'
                        : order.status === 'completed'
                          ? 'bg-emerald-400'
                          : 'bg-[#D4A34F]'
                    }`}
                  />
                </span>

                <span className="text-[11px] font-mono font-bold tracking-wide text-[#D4A34F] shrink-0">
                  {order.orderNumber}
                </span>

                {!isRejectedOrCancelled && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#D4A34F]/18 border border-[#D4A34F]/40 text-[10px] font-mono font-bold text-[#F6DFB2] shrink-0 tabular-nums">
                    Step {stepNumber}/{ORDER_STAGES.length}
                  </span>
                )}

                <span className="text-xs sm:text-sm font-semibold text-[#F8F7F3] truncate">
                  {stageLabel}
                </span>

                {unreadOrderAlertCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9E2A2B] text-white text-[10px] font-semibold shrink-0">
                    <Bell className="w-3 h-3" />
                    {unreadOrderAlertCount} New
                  </span>
                )}

                <span className="hidden sm:inline text-[11px] font-mono text-[#9CB3A6] tabular-nums">
                  {isRejectedOrCancelled ? '' : `${progressPercent}%`}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {watchedOrders.length > 1 && (
                  <div className="hidden md:flex items-center gap-1">
                    {watchedOrders.slice(0, 3).map((ref) => {
                      const active = ref.orderNumber === order.orderNumber;
                      return (
                        <button
                          key={ref.orderNumber}
                          type="button"
                          onClick={() => {
                            if (ref.trackingToken) {
                              selectTrackedOrder(ref.trackingToken, ref.orderNumber);
                            }
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-mono border transition-colors ${
                            active
                              ? 'bg-[#D4A34F]/25 border-[#D4A34F] text-[#F6DFB2]'
                              : 'bg-white/5 border-white/15 text-[#9CB3A6] hover:text-white'
                          }`}
                        >
                          {ref.orderNumber.replace('SE-', '#')}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    navigate('track', {
                      trackToken: order.trackingToken,
                      orderNumber: order.orderNumber,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <span>Live Track</span>
                  <ArrowRight className="w-3 h-3" />
                </button>

                <button
                  type="button"
                  onClick={dismissTrackingBar}
                  aria-label="Hide live order bar"
                  className="p-1.5 rounded-lg border border-white/15 text-[#9CB3A6] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Step-by-step progress points */}
            {!isRejectedOrCancelled && (
              <div
                className="flex items-center gap-1.5"
                role="progressbar"
                aria-valuenow={stepNumber}
                aria-valuemin={1}
                aria-valuemax={ORDER_STAGES.length}
                aria-label={`Order progress step ${stepNumber} of ${ORDER_STAGES.length}: ${stageLabel}`}
              >
                {ORDER_STAGES.map((stage, idx) => {
                  const isDone = order.status === 'completed' || idx < currentIdx;
                  const isCurrent = order.status !== 'completed' && idx === currentIdx;
                  const label = getStageLabel(stage.key, order.orderType);

                  return (
                    <div
                      key={stage.key}
                      className="flex-1 flex items-center gap-1"
                      title={`Step ${idx + 1}: ${label}`}
                    >
                      <span
                        className={`h-1.5 w-full rounded-full transition-colors ${
                          isDone
                            ? 'bg-emerald-400'
                            : isCurrent
                              ? 'bg-[#D4A34F] shadow-[0_0_8px_rgba(212,163,79,0.75)]'
                              : 'bg-white/18'
                        }`}
                      />
                      <span
                        className={`hidden sm:inline-flex w-3.5 h-3.5 rounded-full items-center justify-center shrink-0 text-[8px] font-bold transition-transform ${
                          isDone
                            ? 'bg-emerald-400 text-[#0D1B16]'
                            : isCurrent
                              ? 'bg-[#D4A34F] text-[#0D1B16] scale-110 ring-2 ring-[#D4A34F]/40'
                              : 'bg-white/15 text-[#9CB3A6]'
                        }`}
                      >
                        {isDone ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
