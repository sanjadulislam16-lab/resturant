import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Receipt,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import type { AnalyticsSummary, OrderData } from '../types';
import {
  buildAllOrderDayStats,
  buildCalendarMonthGrid,
  computeAnalyticsReport,
  getCurrentCalendarContext,
  getPresetDateRange,
  normalizeDateRange,
  parseDateKeyLocal,
  type ReportPreset,
} from '../utils/analyticsReport';
import {
  downloadAnalyticsPdf,
  downloadCsvReport,
  downloadOrderInvoicePdf,
} from '../utils/pdfExport';
import { OrderReceiptModal } from './OrderReceiptModal';

const PRESET_OPTIONS: Array<{ id: Exclude<ReportPreset, 'custom'>; label: string }> = [
  { id: '1d', label: 'Last 1 Day' },
  { id: '2d', label: 'Last 2 Days' },
  { id: '3d', label: 'Last 3 Days' },
  { id: '7d', label: 'Last Week (7D)' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
];

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AnalyticsReportsView() {
  const { apiFetch, restaurant, lastWsEvent, notify } = useApp();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);

  const initialRange = useMemo(() => getPresetDateRange('7d'), []);
  const [preset, setPreset] = useState<ReportPreset>('7d');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');

  // Interactive month calendar state
  const [calendarMode, setCalendarMode] = useState<'single' | 'range'>('range');
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null);
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());

  // Receipt modal state
  const [receiptOrder, setReceiptOrder] = useState<OrderData | null>(null);

  const symbol = restaurant?.currencySymbol || '$';
  const currentCtx = useMemo(() => getCurrentCalendarContext(), []);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await apiFetch<{ summary: AnalyticsSummary; orders?: OrderData[] }>('/api/admin/analytics');
      setSummary(res.summary);
      setOrders(res.orders || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analytics load error', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!lastWsEvent) return;
    if (
      lastWsEvent.event === 'order:created' ||
      lastWsEvent.event === 'order:updated' ||
      lastWsEvent.event === 'order:stage_changed'
    ) {
      loadAnalytics();
    }
  }, [lastWsEvent, loadAnalytics]);

  const applyPreset = (nextPreset: Exclude<ReportPreset, 'custom'>) => {
    const r = getPresetDateRange(nextPreset);
    setPreset(nextPreset);
    setFromDate(r.from);
    setToDate(r.to);
    setRangeAnchor(null);
    const parsedEnd = parseDateKeyLocal(r.to);
    if (parsedEnd) {
      setCalYear(parsedEnd.getFullYear());
      setCalMonth(parsedEnd.getMonth());
    }
  };

  const handleCheckSingleDate = (dateKey: string) => {
    if (!dateKey) return;
    setPreset('custom');
    setFromDate(dateKey);
    setToDate(dateKey);
    setRangeAnchor(null);
    const parsed = parseDateKeyLocal(dateKey);
    if (parsed) {
      setCalYear(parsed.getFullYear());
      setCalMonth(parsed.getMonth());
    }
  };

  const handleCustomFromChange = (nextFrom: string) => {
    if (!nextFrom) return;
    setPreset('custom');
    const norm = normalizeDateRange(nextFrom, toDate);
    setFromDate(norm.from);
    setToDate(norm.to);
    setRangeAnchor(null);
  };

  const handleCustomToChange = (nextTo: string) => {
    if (!nextTo) return;
    setPreset('custom');
    const norm = normalizeDateRange(fromDate, nextTo);
    setFromDate(norm.from);
    setToDate(norm.to);
    setRangeAnchor(null);
  };

  const handleCalendarDayClick = (dateKey: string) => {
    setPreset('custom');
    const clicked = parseDateKeyLocal(dateKey);
    if (clicked && (clicked.getMonth() !== calMonth || clicked.getFullYear() !== calYear)) {
      setCalYear(clicked.getFullYear());
      setCalMonth(clicked.getMonth());
    }

    if (calendarMode === 'single') {
      setFromDate(dateKey);
      setToDate(dateKey);
      setRangeAnchor(null);
      return;
    }

    if (!rangeAnchor) {
      setRangeAnchor(dateKey);
      setFromDate(dateKey);
      setToDate(dateKey);
    } else {
      const norm = normalizeDateRange(rangeAnchor, dateKey);
      setFromDate(norm.from);
      setToDate(norm.to);
      setRangeAnchor(null);
    }
  };

  const shiftCalendarMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  const allDayStats = useMemo(() => buildAllOrderDayStats(orders), [orders]);

  const calendarCells = useMemo(
    () => buildCalendarMonthGrid(calYear, calMonth, fromDate, toDate, allDayStats),
    [calYear, calMonth, fromDate, toDate, allDayStats]
  );

  const periodReport = useMemo(
    () => computeAnalyticsReport(orders, fromDate, toDate, searchQuery),
    [orders, fromDate, toDate, searchQuery]
  );

  const displayedBills = useMemo(() => {
    if (paymentStatusFilter === 'all') return periodReport.filteredOrders;
    if (paymentStatusFilter === 'paid') {
      return periodReport.filteredOrders.filter((o) => o.paymentStatus === 'paid');
    }
    return periodReport.filteredOrders.filter((o) => o.paymentStatus !== 'paid');
  }, [periodReport.filteredOrders, paymentStatusFilter]);

  const isSingleDayView = periodReport.fromDate === periodReport.toDate;
  const chartBars = useMemo(() => {
    if (isSingleDayView) {
      const activeHours = periodReport.hourlyCrowd.filter((h) => h.orders > 0 || (h.hour >= 11 && h.hour <= 22));
      return activeHours.map((h) => ({
        key: h.label,
        label: h.label.slice(0, 2) + 'h',
        revenue: h.revenue,
        orders: h.orders,
        guests: h.guests,
        tooltip: `${h.label}: ${symbol}${h.revenue.toFixed(2)} · ${h.orders} orders · ${h.guests} guests`,
      }));
    }
    return periodReport.dailyBreakdown.map((d) => ({
      key: d.date,
      label: d.date.slice(5),
      revenue: d.revenue,
      orders: d.orders,
      guests: d.guests,
      tooltip: `${d.date} (${d.dayLabel}): ${symbol}${d.revenue.toFixed(2)} · ${d.orders} orders · ${d.guests} guests`,
    }));
  }, [isSingleDayView, periodReport.dailyBreakdown, periodReport.hourlyCrowd, symbol]);

  const maxChartRev = useMemo(
    () => Math.max(1, ...chartBars.map((b) => b.revenue)),
    [chartBars]
  );

  const calendarMonthLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  if (loading && !summary) {
    return (
      <div className="space-y-4">
        <div className="h-20 rounded-2xl bg-[#13251E] border border-[#223C31] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-[#13251E] border border-[#223C31] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const handleExportBillsCsv = () => {
    downloadCsvReport(
      `The-Sun-Developer-Report-${periodReport.fromDate}-to-${periodReport.toDate}.csv`,
      [
        'Date',
        'Time',
        'Order #',
        'Invoice #',
        'Customer',
        'Phone',
        'Channel',
        'Table',
        'Guests (Crowd)',
        'Items',
        'Subtotal',
        'Discounts',
        'Tax',
        'Service/Delivery',
        'Tip',
        'Total Bill',
        'Payment Method',
        'Payment Status',
        'Order Status',
      ],
      periodReport.filteredOrders.map((o) => {
        const dt = new Date(o.createdAt);
        const itemQty = o.items.reduce((s, it) => s + it.quantity, 0);
        return [
          dt.toLocaleDateString('en-CA'),
          dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          o.orderNumber,
          o.invoice?.invoiceNumber || `INV-${o.orderNumber}`,
          o.customerName,
          o.customerPhone,
          o.orderType,
          o.tableNumber || '-',
          Math.max(1, o.splitCount || 1),
          itemQty,
          o.subtotal.toFixed(2),
          (o.discountAmount + o.loyaltyDiscount).toFixed(2),
          o.taxAmount.toFixed(2),
          (o.serviceCharge + o.deliveryFee).toFixed(2),
          o.tipAmount.toFixed(2),
          o.totalAmount.toFixed(2),
          o.paymentMethod,
          o.paymentStatus,
          o.status,
        ];
      })
    );
    notify('Detailed period report exported to CSV', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header + Current Calendar Context Strip */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EC] inline-flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#D4A34F]" /> Reports & Analytics
          </h1>
          <p className="text-xs text-[#9CB3A6] mt-1">
            Sales velocity, customer crowd volume, itemized bills, financial accounting, and interactive calendar date filtering.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadAnalytics()}
            className="px-3.5 py-2 rounded-xl bg-[#13251E] hover:bg-[#1A3128] border border-[#223C31] text-[#E8EFEA] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4A34F]" /> Refresh
          </button>

          <button
            type="button"
            onClick={handleExportBillsCsv}
            className="px-4 py-2 rounded-xl bg-[#182E25] hover:bg-[#223C31] border border-[#2A483C] text-[#F4F2EC] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>

          {summary && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => downloadAnalyticsPdf(summary, restaurant?.name, periodReport, symbol)}
              className="px-4 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" /> PDF Report
            </motion.button>
          )}
        </div>
      </div>

      {/* Live Year / Month / Day / Date Context Banner */}
      <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-5 gap-4 items-center">
        <div>
          <p className="text-[11px] text-[#9CB3A6]">Current Year</p>
          <p className="text-lg font-mono font-bold text-[#F4F2EC] tabular-nums">{currentCtx.year}</p>
        </div>
        <div>
          <p className="text-[11px] text-[#9CB3A6]">Current Month</p>
          <p className="text-lg font-display font-bold text-[#D4A34F]">
            {currentCtx.monthName} <span className="text-xs font-mono text-[#9CB3A6]">({currentCtx.monthNumber}/12)</span>
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[#9CB3A6]">Current Day</p>
          <p className="text-lg font-semibold text-[#F4F2EC]">{currentCtx.dayName}</p>
        </div>
        <div>
          <p className="text-[11px] text-[#9CB3A6]">Today&apos;s Date</p>
          <p className="text-sm font-mono font-bold text-emerald-400 tabular-nums">{currentCtx.formattedDate}</p>
        </div>
        <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 sm:border-l border-[#223C31] pt-3 sm:pt-0 sm:pl-4">
          <p className="text-[11px] text-[#9CB3A6]">Active Report Window</p>
          <p className="text-xs font-mono font-semibold text-[#F4F2EC] tabular-nums mt-0.5">
            {periodReport.fromDate === periodReport.toDate
              ? periodReport.fromDate
              : `${periodReport.fromDate} → ${periodReport.toDate}`}
          </p>
          <p className="text-[11px] text-[#D4A34F] mt-0.5 tabular-nums">
            {periodReport.dayCount} {periodReport.dayCount === 1 ? 'day' : 'days'} selected
          </p>
        </div>
      </div>

      {/* Period Presets + Specific Date Check + From/To + Search */}
      <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 bg-[#0F2019] border border-[#223C31] p-1 rounded-xl">
            {PRESET_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyPreset(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  preset === opt.id
                    ? 'bg-[#D4A34F] text-[#0D1B16] font-bold'
                    : 'text-[#9CB3A6] hover:text-[#F4F2EC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-[#9CB3A6] font-mono tabular-nums">
            {periodReport.totalOrders} valid {periodReport.totalOrders === 1 ? 'bill' : 'bills'} · {periodReport.estimatedCrowdCount} guests
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end pt-2 border-t border-[#223C31]">
          <div className="lg:col-span-3">
            <label htmlFor="report-check-date" className="block text-[11px] font-medium text-[#9CB3A6] mb-1">
              Check Specific Date (Single Day)
            </label>
            <input
              id="report-check-date"
              type="date"
              value={isSingleDayView ? fromDate : ''}
              onChange={(e) => handleCheckSingleDate(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs font-mono text-[#F4F2EC] [color-scheme:dark]"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="report-from-date" className="block text-[11px] font-medium text-[#9CB3A6] mb-1">
              From Date
            </label>
            <input
              id="report-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => handleCustomFromChange(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs font-mono text-[#F4F2EC] [color-scheme:dark]"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="report-to-date" className="block text-[11px] font-medium text-[#9CB3A6] mb-1">
              To Date
            </label>
            <input
              id="report-to-date"
              type="date"
              value={toDate}
              onChange={(e) => handleCustomToChange(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs font-mono text-[#F4F2EC] [color-scheme:dark]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <label htmlFor="report-search" className="block text-[11px] font-medium text-[#9CB3A6] mb-1">
              Search Date, Bill #, Guest, Phone, or Dish
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#7C9487] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="report-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. 2026-11-27, SE-104101, Nadia, Biryani..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0F2019] border border-[#223C31] text-xs text-[#F4F2EC]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Month Calendar + Period KPIs & Money Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Calendar Widget */}
        <div className="lg:col-span-5 bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#D4A34F]" />
              <h2 className="text-sm font-bold text-[#F4F2EC]">Calendar Date Selector</h2>
            </div>

            <div className="inline-flex bg-[#0F2019] border border-[#223C31] p-0.5 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setCalendarMode('single');
                  setRangeAnchor(null);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  calendarMode === 'single' ? 'bg-[#D4A34F] text-[#0D1B16]' : 'text-[#9CB3A6] hover:text-[#F4F2EC]'
                }`}
              >
                Single Day
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalendarMode('range');
                  setRangeAnchor(null);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  calendarMode === 'range' ? 'bg-[#D4A34F] text-[#0D1B16]' : 'text-[#9CB3A6] hover:text-[#F4F2EC]'
                }`}
              >
                From → To
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#0F2019] border border-[#223C31] rounded-xl px-3 py-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftCalendarMonth(-1)}
              className="p-1 rounded-lg hover:bg-[#182E25] text-[#C5D5CD] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-[#F4F2EC] font-display tracking-wide">
              {calendarMonthLabel}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCalYear(now.getFullYear());
                  setCalMonth(now.getMonth());
                  applyPreset('1d');
                }}
                className="px-2 py-0.5 rounded text-[11px] font-semibold text-[#D4A34F] hover:bg-[#182E25]"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftCalendarMonth(1)}
                className="p-1 rounded-lg hover:bg-[#182E25] text-[#C5D5CD] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#7C9487]">
            {WEEKDAY_HEADERS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              const isEndpoint = cell.isSelectedStart || cell.isSelectedEnd;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => handleCalendarDayClick(cell.dateKey)}
                  aria-label={`Select ${cell.dateKey}${cell.orders > 0 ? `, ${cell.orders} orders, ${symbol}${cell.revenue.toFixed(0)}` : ''}`}
                  className={`relative h-14 rounded-lg border text-left p-1.5 flex flex-col justify-between transition-colors ${
                    isEndpoint
                      ? 'bg-[#D4A34F] border-[#E0B463] text-[#0D1B16]'
                      : cell.isInRange
                        ? 'bg-[#223C31]/80 border-[#D4A34F]/50 text-[#F4F2EC]'
                        : cell.inCurrentMonth
                          ? 'bg-[#0F2019] border-[#1E352B] text-[#E8EFEA] hover:border-[#D4A34F]/45'
                          : 'bg-[#0B1712] border-transparent text-[#51685D] hover:border-[#1E352B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className={`text-[11px] font-mono tabular-nums ${isEndpoint ? 'font-bold' : 'font-semibold'}`}>
                      {cell.dayNumber}
                    </span>
                    {cell.isToday && (
                      <span
                        className={`text-[9px] font-bold whitespace-nowrap ${
                          isEndpoint ? 'text-[#0D1B16]' : 'text-emerald-400'
                        }`}
                      >
                        Today
                      </span>
                    )}
                  </div>
                  {cell.orders > 0 ? (
                    <span
                      className={`text-[9px] font-mono tabular-nums truncate w-full ${
                        isEndpoint ? 'text-[#0D1B16] font-bold' : 'text-[#D4A34F]'
                      }`}
                    >
                      {cell.orders}·{symbol}{Math.round(cell.revenue)}
                    </span>
                  ) : (
                    <span className="text-[9px] opacity-30">—</span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-[#9CB3A6]">
            {calendarMode === 'range'
              ? rangeAnchor
                ? `Start locked at ${rangeAnchor} — click a second date to complete range.`
                : 'Click a start date and end date on the calendar to build a custom report.'
              : 'Click any date on the calendar to view that entire day.'}
          </p>
        </div>

        {/* Right Panel: KPI Strip & Financial Ledger Breakdown */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5">
              <p className="text-xs text-[#9CB3A6]">Period Sales & Money Total</p>
              <p className="text-2xl font-mono font-bold text-[#F4F2EC] mt-1 tabular-nums">
                {symbol}{periodReport.totalSales.toFixed(2)}
              </p>
              <p className="text-xs text-emerald-400 mt-1 font-mono tabular-nums">
                Paid {symbol}{periodReport.paidSales.toFixed(2)} · Pending {symbol}{periodReport.pendingSales.toFixed(2)}
              </p>
            </div>

            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5">
              <p className="text-xs text-[#9CB3A6]">Sales Volume & Dishes Sold</p>
              <p className="text-2xl font-mono font-bold text-[#D4A34F] mt-1 tabular-nums">
                {periodReport.totalOrders} Bills
              </p>
              <p className="text-xs text-[#C5D5CD] mt-1 font-mono tabular-nums">
                {periodReport.totalItemsSold} dishes sold · Avg bill {symbol}{periodReport.avgBillValue.toFixed(2)}
              </p>
            </div>

            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5">
              <p className="text-xs text-[#9CB3A6] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#D4A34F]" /> Customer Crowd & Headcount
              </p>
              <p className="text-2xl font-mono font-bold text-[#F4F2EC] mt-1 tabular-nums">
                {periodReport.estimatedCrowdCount} Guests
              </p>
              <p className="text-xs text-[#9CB3A6] mt-1 font-mono tabular-nums">
                {periodReport.uniqueCustomersCount} unique customers · {periodReport.avgPartySize} avg party
              </p>
            </div>

            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5">
              <p className="text-xs text-[#9CB3A6] inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" /> Peak Crowd & Service Speed
              </p>
              <p className="text-2xl font-mono font-bold text-emerald-400 mt-1 tabular-nums">
                {periodReport.peakHour ? periodReport.peakHour.label : '—'}
              </p>
              <p className="text-xs text-[#9CB3A6] mt-1 font-mono tabular-nums">
                {periodReport.peakHour
                  ? `${periodReport.peakHour.guests} guests at peak · ${summary?.avgPrepMinutes ?? 14}m prep`
                  : `${summary?.avgPrepMinutes ?? 14}m avg prep · ${summary?.avgCompletionMinutes ?? 22}m total`}
              </p>
            </div>
          </div>

          {/* Money & Financial Breakdown */}
          <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#F4F2EC]">Financial Accounting Summary</h2>
              <span className="text-[11px] font-mono text-[#9CB3A6] tabular-nums">
                {periodReport.completedOrders} completed · {periodReport.activeOrders} active · {periodReport.cancelledOrders} cancelled
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#223C31] text-xs">
              <div>
                <span className="text-[#9CB3A6] block">Food Subtotal</span>
                <span className="font-mono font-bold text-[#F4F2EC] tabular-nums">
                  {symbol}{periodReport.subtotalTotal.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#9CB3A6] block">Discounts & Loyalty</span>
                <span className="font-mono font-bold text-rose-300 tabular-nums">
                  -{symbol}{periodReport.discountTotal.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#9CB3A6] block">Tax Collected</span>
                <span className="font-mono font-bold text-[#F4F2EC] tabular-nums">
                  {symbol}{periodReport.taxTotal.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#9CB3A6] block">Service & Delivery</span>
                <span className="font-mono font-bold text-[#F4F2EC] tabular-nums">
                  {symbol}{(periodReport.serviceChargeTotal + periodReport.deliveryFeeTotal).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#9CB3A6] block">Guest Tips</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {symbol}{periodReport.tipTotal.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[#9CB3A6] block">Net Total Billed</span>
                <span className="font-mono font-bold text-[#D4A34F] tabular-nums">
                  {symbol}{periodReport.totalSales.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Revenue + Crowd Chart & Hourly Crowd Rush Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#F4F2EC]">
              {isSingleDayView ? `Hourly Revenue & Crowd (${periodReport.fromDate})` : 'Daily Sales & Guest Crowd Trend'}
            </h2>
            <span className="text-xs font-mono text-[#9CB3A6] tabular-nums">
              {chartBars.length} {isSingleDayView ? 'hours' : 'days'} shown
            </span>
          </div>
          {chartBars.length === 0 ? (
            <p className="text-xs text-[#7C9487] py-12 text-center">No chart activity in selected range.</p>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="h-52 flex items-end gap-2 pt-4 min-w-full" style={{ width: `${Math.max(460, chartBars.length * 40)}px` }}>
                {chartBars.map((bar, idx) => {
                  const pct = bar.revenue > 0 ? Math.max(10, Math.round((bar.revenue / maxChartRev) * 100)) : 4;
                  const shortLabel = isSingleDayView ? bar.label : bar.label.replace('-', '/');
                  return (
                    <div key={bar.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-[34px]">
                      <span className="text-[10px] font-mono text-[#C5D5CD] tabular-nums whitespace-nowrap">
                        {bar.revenue > 0 ? `${symbol}${Math.round(bar.revenue)}` : '·'}
                      </span>
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: 0.35, delay: Math.min(idx * 0.015, 0.25), ease: 'easeOut' }}
                        className={`w-full rounded-t-md transition-colors ${
                          bar.revenue > 0 ? 'bg-[#D4A34F]/85 hover:bg-[#E0B463]' : 'bg-[#1D352B]'
                        }`}
                        title={bar.tooltip}
                      />
                      <span className="text-[10px] font-mono text-[#7C9487] tabular-nums whitespace-nowrap">{shortLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F4F2EC]">Crowd Density by Hour</h2>
            <span className="text-xs font-mono text-[#D4A34F] tabular-nums">
              {periodReport.estimatedCrowdCount} total guests
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-[#223C31]/70 pr-1 text-xs">
            {periodReport.hourlyCrowd.filter((h) => h.orders > 0).length === 0 ? (
              <p className="text-[#7C9487] py-8 text-center">No customer crowd recorded in this date window.</p>
            ) : (
              periodReport.hourlyCrowd
                .filter((h) => h.orders > 0)
                .map((h) => (
                  <div key={h.hour} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-[#F4F2EC] tabular-nums w-12">{h.label}</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          h.crowdLevel === 'Peak Crowd'
                            ? 'text-[#D4A34F]'
                            : h.crowdLevel === 'Busy'
                              ? 'text-emerald-400'
                              : 'text-[#9CB3A6]'
                        }`}
                      >
                        {h.crowdLevel}
                      </span>
                    </div>
                    <span className="font-mono text-[#C5D5CD] tabular-nums">
                      {h.guests} guests · {h.orders} bills · <strong className="text-[#F4F2EC]">{symbol}{h.revenue.toFixed(2)}</strong>
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>

      {/* Channel Crowd Split, Payment Breakdown, Top Dishes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-[#F4F2EC]">Crowd by Service Channel</h2>
          <div className="divide-y divide-[#223C31] text-xs">
            {periodReport.channelBreakdown.map((ch) => (
              <div key={ch.channel} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-[#F4F2EC] block">{ch.label}</span>
                  <span className="text-[#7C9487] font-mono tabular-nums">
                    {ch.orders} orders · {ch.guests} guests
                  </span>
                </div>
                <span className="font-mono font-bold text-[#D4A34F] tabular-nums">
                  {symbol}{ch.revenue.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-[#F4F2EC]">Payment Method Breakdown</h2>
          <div className="space-y-3 text-xs">
            {periodReport.paymentBreakdown.length === 0 ? (
              <p className="text-[#7C9487] py-4">No payments recorded for this period.</p>
            ) : (
              periodReport.paymentBreakdown.map((pm) => {
                const widthPct = Math.min(
                  100,
                  Math.round((pm.amount / Math.max(1, periodReport.totalSales)) * 100)
                );
                return (
                  <div key={pm.method} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="uppercase font-semibold text-[#E8EFEA]">{pm.method}</span>
                      <span className="font-mono text-[#9CB3A6] tabular-nums">
                        {pm.count} bills · {symbol}{pm.amount.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0F2019] overflow-hidden">
                      <div className="h-full bg-[#D4A34F]" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-[#F4F2EC]">Top Dishes Sold in Period</h2>
          <div className="divide-y divide-[#223C31] text-xs">
            {periodReport.topDishes.length === 0 ? (
              <p className="text-[#7C9487] py-4">No dishes sold in selected range.</p>
            ) : (
              periodReport.topDishes.slice(0, 5).map((dish) => (
                <div key={dish.name} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#E8EFEA] truncate">{dish.name}</span>
                  <span className="font-mono text-[#9CB3A6] tabular-nums shrink-0">
                    {dish.quantity} sold · <strong className="text-[#F4F2EC]">{symbol}{dish.revenue.toFixed(2)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Detailed Customer Bills & Accounting Ledger Table */}
      <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#F4F2EC]">
              Itemized Customer Bills & Money Ledger
            </h2>
            <p className="text-xs text-[#9CB3A6] mt-0.5 tabular-nums">
              Showing {displayedBills.length} {displayedBills.length === 1 ? 'bill' : 'bills'} for{' '}
              {periodReport.fromDate === periodReport.toDate
                ? periodReport.fromDate
                : `${periodReport.fromDate} to ${periodReport.toDate}`}
            </p>
          </div>

          <div className="inline-flex bg-[#0F2019] border border-[#223C31] p-1 rounded-xl text-xs">
            {(
              [
                { id: 'all', label: 'All Bills' },
                { id: 'paid', label: 'Paid Only' },
                { id: 'pending', label: 'Pending' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPaymentStatusFilter(f.id)}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                  paymentStatusFilter === f.id
                    ? 'bg-[#D4A34F] text-[#0D1B16] font-bold'
                    : 'text-[#9CB3A6] hover:text-[#F4F2EC]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {displayedBills.length === 0 ? (
          <div className="py-12 text-center space-y-3 border border-dashed border-[#223C31] rounded-xl bg-[#0F2019]/50">
            <p className="text-sm font-semibold text-[#F4F2EC]">No bills found for this date selection</p>
            <p className="text-xs text-[#9CB3A6]">
              Try selecting another date on the calendar or reset to the Last 30 Days to see all recent bills.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setPaymentStatusFilter('all');
                applyPreset('30d');
              }}
              className="px-4 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors"
            >
              Show Last 30 Days
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#223C31] text-[#9CB3A6] bg-[#0F2019]">
                <tr>
                  <th className="py-2.5 px-3">Date & Time</th>
                  <th className="py-2.5 px-3">Bill / Invoice #</th>
                  <th className="py-2.5 px-3">Customer & Crowd</th>
                  <th className="py-2.5 px-3">Items Ordered</th>
                  <th className="py-2.5 px-3 text-right">Sub / Tax / Tip</th>
                  <th className="py-2.5 px-3 text-right">Total & Payment</th>
                  <th className="py-2.5 px-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223C31]/70">
                {displayedBills.map((o) => {
                  const dt = new Date(o.createdAt);
                  const partyCount = Math.max(1, o.splitCount || 1);
                  const totalQty = o.items.reduce((s, it) => s + it.quantity, 0);
                  const itemPreview = o.items
                    .slice(0, 2)
                    .map((it) => `${it.quantity}× ${it.foodName}`)
                    .join(', ');
                  return (
                    <tr key={o.id} className="hover:bg-[#182E25]/60 transition-colors">
                      <td className="py-3 px-3 font-mono text-[#C5D5CD] whitespace-nowrap tabular-nums">
                        <span className="block text-[#F4F2EC] font-semibold">
                          {dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        <span className="text-[11px] text-[#7C9487]">
                          {dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(o)}
                          className="font-bold text-[#D4A34F] hover:underline block"
                        >
                          {o.orderNumber}
                        </button>
                        <span className="text-[11px] text-[#7C9487]">
                          {o.invoice?.invoiceNumber || `INV-${o.orderNumber.replace('SE-', '')}`}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[#F4F2EC] font-semibold block">{o.customerName}</span>
                        <span className="text-[11px] text-[#9CB3A6]">
                          {o.orderType.replace('_', ' ')}
                          {o.tableNumber ? ` · ${o.tableNumber}` : ''} · {partyCount} {partyCount === 1 ? 'guest' : 'guests'}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-[240px]">
                        <span className="text-[#E8EFEA] block truncate" title={o.items.map((it) => `${it.quantity}x ${it.foodName}`).join(', ')}>
                          {itemPreview || 'Menu items'}
                          {o.items.length > 2 ? ` +${o.items.length - 2} more` : ''}
                        </span>
                        <span className="text-[11px] font-mono text-[#7C9487] tabular-nums">
                          {totalQty} {totalQty === 1 ? 'item' : 'items'} · {o.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[11px] text-[#9CB3A6] whitespace-nowrap tabular-nums">
                        <span className="block">Sub {symbol}{o.subtotal.toFixed(2)}</span>
                        <span>
                          Tax {symbol}{o.taxAmount.toFixed(2)}
                          {o.tipAmount > 0 ? ` · Tip ${symbol}${o.tipAmount.toFixed(2)}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap tabular-nums">
                        <span className="block text-sm font-bold text-[#F4F2EC]">
                          {symbol}{o.totalAmount.toFixed(2)}
                        </span>
                        <span
                          className={`text-[11px] uppercase font-semibold ${
                            o.paymentStatus === 'paid' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {o.paymentStatus} · {o.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReceiptOrder(o)}
                            aria-label={`View bill receipt for ${o.orderNumber}`}
                            className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#E8EFEA] hover:text-[#D4A34F] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Receipt className="w-3 h-3" /> Bill
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadOrderInvoicePdf(o, restaurant);
                              notify(`Invoice PDF downloaded for ${o.orderNumber}`, 'success');
                            }}
                            aria-label={`Download PDF invoice for ${o.orderNumber}`}
                            className="px-2 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#C5D5CD] hover:text-[#F4F2EC] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Download className="w-3 h-3" /> PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <OrderReceiptModal
        order={receiptOrder}
        restaurant={restaurant}
        onClose={() => setReceiptOrder(null)}
        onDownload={(ord) => notify(`Receipt PDF downloaded for ${ord.orderNumber}`, 'success')}
      />
    </div>
  );
}
