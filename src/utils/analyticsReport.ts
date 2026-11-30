import type { OrderData } from '../types';

export type ReportPreset =
  | '1d'
  | '2d'
  | '3d'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'custom';

export interface DailyReportBucket {
  date: string;
  dayLabel: string;
  orders: number;
  guests: number;
  itemsSold: number;
  revenue: number;
  avgBill: number;
}

export interface HourlyCrowdBucket {
  hour: number;
  label: string;
  orders: number;
  guests: number;
  revenue: number;
  crowdLevel: 'Quiet' | 'Steady' | 'Busy' | 'Peak Crowd';
}

export interface ChannelBreakdownRow {
  channel: 'dine_in' | 'takeaway' | 'delivery';
  label: string;
  orders: number;
  guests: number;
  revenue: number;
}

export interface PaymentMixRow {
  method: string;
  count: number;
  amount: number;
}

export interface DishSalesRow {
  name: string;
  quantity: number;
  revenue: number;
}

export interface CalendarDayCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelectedStart: boolean;
  isSelectedEnd: boolean;
  isInRange: boolean;
  orders: number;
  guests: number;
  revenue: number;
}

export interface AnalyticsPeriodReport {
  fromDate: string;
  toDate: string;
  dayCount: number;
  filteredOrders: OrderData[];
  validOrders: OrderData[];
  totalSales: number;
  paidSales: number;
  pendingSales: number;
  subtotalTotal: number;
  discountTotal: number;
  taxTotal: number;
  serviceChargeTotal: number;
  deliveryFeeTotal: number;
  tipTotal: number;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  totalItemsSold: number;
  uniqueCustomersCount: number;
  estimatedCrowdCount: number;
  avgBillValue: number;
  avgPartySize: number;
  peakHour: HourlyCrowdBucket | null;
  peakDay: DailyReportBucket | null;
  dailyBreakdown: DailyReportBucket[];
  hourlyCrowd: HourlyCrowdBucket[];
  channelBreakdown: ChannelBreakdownRow[];
  paymentBreakdown: PaymentMixRow[];
  topDishes: DishSalesRow[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toLocalDateKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDateKeyLocal(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const parsed = parseDateKeyLocal(dateKey);
  if (!parsed) return dateKey;
  parsed.setDate(parsed.getDate() + deltaDays);
  return toLocalDateKey(parsed);
}

export function countInclusiveDays(fromDate: string, toDate: string): number {
  const a = parseDateKeyLocal(fromDate);
  const b = parseDateKeyLocal(toDate);
  if (!a || !b) return 1;
  const diffMs = b.getTime() - a.getTime();
  return Math.max(1, Math.round(diffMs / 86400000) + 1);
}

export function normalizeDateRange(fromDate: string, toDate: string): { from: string; to: string } {
  if (!fromDate && !toDate) {
    const today = toLocalDateKey(new Date());
    return { from: today, to: today };
  }
  const f = fromDate || toDate;
  const t = toDate || fromDate;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}

export function getPresetDateRange(
  preset: Exclude<ReportPreset, 'custom'>,
  now: Date = new Date()
): { from: string; to: string; label: string } {
  const today = toLocalDateKey(now);
  switch (preset) {
    case '1d':
      return { from: today, to: today, label: 'Last 1 Day (Today)' };
    case '2d':
      return { from: addDaysToKey(today, -1), to: today, label: 'Last 2 Days' };
    case '3d':
      return { from: addDaysToKey(today, -2), to: today, label: 'Last 3 Days' };
    case '7d':
      return { from: addDaysToKey(today, -6), to: today, label: 'Last Week (7 Days)' };
    case '30d':
      return { from: addDaysToKey(today, -29), to: today, label: 'Last 30 Days' };
    case 'this_month': {
      const start = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
      return { from: start, to: today, label: 'This Month' };
    }
    case 'last_month': {
      const firstOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastOfPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      return {
        from: toLocalDateKey(firstOfPrevMonth),
        to: toLocalDateKey(lastOfPrevMonth),
        label: 'Last Month',
      };
    }
  }
}

export function getCurrentCalendarContext(now: Date = new Date()) {
  const monthName = now.toLocaleDateString('en-US', { month: 'long' });
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });
  const formattedDate = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return {
    year: now.getFullYear(),
    monthName,
    monthNumber: now.getMonth() + 1,
    dayName,
    dayOfMonth: now.getDate(),
    dateKey: toLocalDateKey(now),
    formattedDate,
    timeFormatted: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function estimateOrderCrowd(order: Pick<OrderData, 'orderType' | 'splitCount'>): number {
  const party = Math.max(1, Number(order.splitCount) || 1);
  return order.orderType === 'dine_in' ? party : Math.max(1, party);
}

export function buildAllOrderDayStats(
  orders: OrderData[]
): Map<string, { orders: number; guests: number; revenue: number }> {
  const map = new Map<string, { orders: number; guests: number; revenue: number }>();
  for (const o of orders) {
    if (o.status === 'rejected' || o.status === 'cancelled') continue;
    const key = toLocalDateKey(o.createdAt);
    if (!key) continue;
    const curr = map.get(key) || { orders: 0, guests: 0, revenue: 0 };
    curr.orders += 1;
    curr.guests += estimateOrderCrowd(o);
    curr.revenue += Number(o.totalAmount) || 0;
    map.set(key, curr);
  }
  return map;
}

export function buildCalendarMonthGrid(
  year: number,
  monthIndex: number,
  selectedFrom: string,
  selectedTo: string,
  dayStats: Map<string, { orders: number; guests: number; revenue: number }>,
  todayDate: Date = new Date()
): CalendarDayCell[] {
  const { from, to } = normalizeDateRange(selectedFrom, selectedTo);
  const todayKey = toLocalDateKey(todayDate);
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun .. 6 = Sat
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateKey = toLocalDateKey(cellDate);
    const stat = dayStats.get(dateKey);
    cells.push({
      dateKey,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      isToday: dateKey === todayKey,
      isSelectedStart: dateKey === from,
      isSelectedEnd: dateKey === to,
      isInRange: dateKey >= from && dateKey <= to,
      orders: stat?.orders ?? 0,
      guests: stat?.guests ?? 0,
      revenue: Math.round((stat?.revenue ?? 0) * 100) / 100,
    });
  }
  return cells;
}

function matchesOrderSearch(order: OrderData, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const dateKey = toLocalDateKey(order.createdAt).toLowerCase();
  const formatted = new Date(order.createdAt)
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    .toLowerCase();

  return (
    dateKey.includes(q) ||
    formatted.includes(q) ||
    order.orderNumber.toLowerCase().includes(q) ||
    (order.invoice?.invoiceNumber || '').toLowerCase().includes(q) ||
    order.customerName.toLowerCase().includes(q) ||
    order.customerPhone.toLowerCase().includes(q) ||
    (order.customerEmail || '').toLowerCase().includes(q) ||
    (order.tableNumber || '').toLowerCase().includes(q) ||
    order.paymentMethod.toLowerCase().includes(q) ||
    order.items.some((it) => it.foodName.toLowerCase().includes(q))
  );
}

export function computeAnalyticsReport(
  orders: OrderData[],
  fromDate: string,
  toDate: string,
  searchQuery = ''
): AnalyticsPeriodReport {
  const { from, to } = normalizeDateRange(fromDate, toDate);
  const dayCount = countInclusiveDays(from, to);

  const filteredOrders = orders
    .filter((o) => {
      const key = toLocalDateKey(o.createdAt);
      if (!key || key < from || key > to) return false;
      return matchesOrderSearch(o, searchQuery);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const validOrders = filteredOrders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled');
  const cancelledOrders = filteredOrders.length - validOrders.length;

  let totalSales = 0;
  let paidSales = 0;
  let pendingSales = 0;
  let subtotalTotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;
  let serviceChargeTotal = 0;
  let deliveryFeeTotal = 0;
  let tipTotal = 0;
  let totalItemsSold = 0;
  let estimatedCrowdCount = 0;
  let completedOrders = 0;

  const uniqueCustomerKeys = new Set<string>();
  const payMap = new Map<string, PaymentMixRow>();
  const dishMap = new Map<string, DishSalesRow>();
  const channelMap = new Map<'dine_in' | 'takeaway' | 'delivery', ChannelBreakdownRow>([
    ['dine_in', { channel: 'dine_in', label: 'Dine-In', orders: 0, guests: 0, revenue: 0 }],
    ['takeaway', { channel: 'takeaway', label: 'Takeaway', orders: 0, guests: 0, revenue: 0 }],
    ['delivery', { channel: 'delivery', label: 'Delivery', orders: 0, guests: 0, revenue: 0 }],
  ]);

  const dailyBucketsMap = new Map<string, DailyReportBucket>();
  if (dayCount <= 62) {
    for (let i = 0; i < dayCount; i++) {
      const key = addDaysToKey(from, i);
      const d = parseDateKeyLocal(key);
      const dayLabel = d
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : key.slice(5);
      dailyBucketsMap.set(key, {
        date: key,
        dayLabel,
        orders: 0,
        guests: 0,
        itemsSold: 0,
        revenue: 0,
        avgBill: 0,
      });
    }
  }

  const hourlyRaw = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${pad2(hour)}:00`,
    orders: 0,
    guests: 0,
    revenue: 0,
  }));

  for (const o of validOrders) {
    const total = Number(o.totalAmount) || 0;
    const crowd = estimateOrderCrowd(o);
    totalSales += total;
    if (o.paymentStatus === 'paid') {
      paidSales += total;
    } else {
      pendingSales += total;
    }
    subtotalTotal += Number(o.subtotal) || 0;
    discountTotal += (Number(o.discountAmount) || 0) + (Number(o.loyaltyDiscount) || 0);
    taxTotal += Number(o.taxAmount) || 0;
    serviceChargeTotal += Number(o.serviceCharge) || 0;
    deliveryFeeTotal += Number(o.deliveryFee) || 0;
    tipTotal += Number(o.tipAmount) || 0;
    estimatedCrowdCount += crowd;

    if (o.status === 'completed' || o.status === 'delivered_served') {
      completedOrders += 1;
    }

    const custIdentity =
      o.customerEmail?.trim().toLowerCase() ||
      o.customerPhone.replace(/\D/g, '') ||
      o.customerName.trim().toLowerCase();
    if (custIdentity) uniqueCustomerKeys.add(custIdentity);

    const ch = channelMap.get(o.orderType);
    if (ch) {
      ch.orders += 1;
      ch.guests += crowd;
      ch.revenue += total;
    }

    const pmKey = (o.paymentMethod || 'cash').toLowerCase();
    const pm = payMap.get(pmKey) || { method: pmKey, count: 0, amount: 0 };
    pm.count += 1;
    pm.amount += total;
    payMap.set(pmKey, pm);

    let orderQty = 0;
    for (const item of o.items) {
      const qty = Number(item.quantity) || 0;
      orderQty += qty;
      const dish = dishMap.get(item.foodName) || { name: item.foodName, quantity: 0, revenue: 0 };
      dish.quantity += qty;
      dish.revenue += Number(item.totalPrice) || 0;
      dishMap.set(item.foodName, dish);
    }
    totalItemsSold += orderQty;

    const dateKey = toLocalDateKey(o.createdAt);
    let bucket = dailyBucketsMap.get(dateKey);
    if (!bucket) {
      const d = parseDateKeyLocal(dateKey);
      bucket = {
        date: dateKey,
        dayLabel: d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : dateKey.slice(5),
        orders: 0,
        guests: 0,
        itemsSold: 0,
        revenue: 0,
        avgBill: 0,
      };
      dailyBucketsMap.set(dateKey, bucket);
    }
    bucket.orders += 1;
    bucket.guests += crowd;
    bucket.itemsSold += orderQty;
    bucket.revenue += total;

    const hour = new Date(o.createdAt).getHours();
    if (hour >= 0 && hour < 24) {
      hourlyRaw[hour].orders += 1;
      hourlyRaw[hour].guests += crowd;
      hourlyRaw[hour].revenue += total;
    }
  }

  const dailyBreakdown = Array.from(dailyBucketsMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => ({
      ...b,
      revenue: Math.round(b.revenue * 100) / 100,
      avgBill: b.orders > 0 ? Math.round((b.revenue / b.orders) * 100) / 100 : 0,
    }));

  const maxHourGuests = Math.max(0, ...hourlyRaw.map((h) => h.guests));
  const hourlyCrowd: HourlyCrowdBucket[] = hourlyRaw
    .filter((h) => (h.hour >= 8 && h.hour <= 23) || h.orders > 0)
    .map((h) => {
      let crowdLevel: HourlyCrowdBucket['crowdLevel'] = 'Quiet';
      if (h.guests > 0 && maxHourGuests > 0) {
        const ratio = h.guests / maxHourGuests;
        if (ratio >= 0.78) crowdLevel = 'Peak Crowd';
        else if (ratio >= 0.48) crowdLevel = 'Busy';
        else crowdLevel = 'Steady';
      }
      return {
        ...h,
        revenue: Math.round(h.revenue * 100) / 100,
        crowdLevel,
      };
    });

  const activeHoursWithOrders = hourlyCrowd.filter((h) => h.orders > 0);
  const peakHour =
    activeHoursWithOrders.length > 0
      ? activeHoursWithOrders.reduce((best, curr) => (curr.guests > best.guests ? curr : best))
      : null;

  const activeDaysWithOrders = dailyBreakdown.filter((d) => d.orders > 0);
  const peakDay =
    activeDaysWithOrders.length > 0
      ? activeDaysWithOrders.reduce((best, curr) => (curr.revenue > best.revenue ? curr : best))
      : null;

  const round2 = (n: number) => Math.round(n * 100) / 100;

  return {
    fromDate: from,
    toDate: to,
    dayCount,
    filteredOrders,
    validOrders,
    totalSales: round2(totalSales),
    paidSales: round2(paidSales),
    pendingSales: round2(pendingSales),
    subtotalTotal: round2(subtotalTotal),
    discountTotal: round2(discountTotal),
    taxTotal: round2(taxTotal),
    serviceChargeTotal: round2(serviceChargeTotal),
    deliveryFeeTotal: round2(deliveryFeeTotal),
    tipTotal: round2(tipTotal),
    totalOrders: validOrders.length,
    completedOrders,
    activeOrders: validOrders.length - completedOrders,
    cancelledOrders,
    totalItemsSold,
    uniqueCustomersCount: uniqueCustomerKeys.size,
    estimatedCrowdCount,
    avgBillValue: validOrders.length > 0 ? round2(totalSales / validOrders.length) : 0,
    avgPartySize: validOrders.length > 0 ? Math.round((estimatedCrowdCount / validOrders.length) * 10) / 10 : 0,
    peakHour,
    peakDay,
    dailyBreakdown,
    hourlyCrowd,
    channelBreakdown: Array.from(channelMap.values()).map((c) => ({ ...c, revenue: round2(c.revenue) })),
    paymentBreakdown: Array.from(payMap.values())
      .map((p) => ({ ...p, amount: round2(p.amount) }))
      .sort((a, b) => b.amount - a.amount),
    topDishes: Array.from(dishMap.values())
      .map((d) => ({ ...d, revenue: round2(d.revenue) }))
      .sort((a, b) => b.quantity - a.quantity),
  };
}
