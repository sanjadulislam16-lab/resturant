import { jsPDF } from 'jspdf';
import type { AnalyticsSummary, OrderData, RestaurantInfo } from '../types';
import type { AnalyticsPeriodReport } from './analyticsReport';
import { formatItemSelectionsSummary } from './orderMath';
import { DEFAULT_CURRENCY_SYMBOL, getPdfCurrencyPrefix } from './currency';

export function downloadOrderInvoicePdf(order: OrderData, restaurant?: RestaurantInfo | null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const brand = restaurant?.name || 'The Sun Developer';
  const symbol = getPdfCurrencyPrefix(restaurant?.currencySymbol, restaurant?.currency);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(brand, 48, 56);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(restaurant?.address || '418 Mercer Street, Culinary District, NY', 48, 74);
  doc.text(`${restaurant?.phone || '+1 (212) 555-0194'} · ${restaurant?.email || 'concierge@saffronember.com'}`, 48, 88);

  doc.setTextColor(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`INVOICE ${order.invoice?.invoiceNumber || `INV-${order.orderNumber}`}`, 360, 56);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Order ID: ${order.orderNumber}`, 360, 74);
  doc.text(`Date: ${new Date(order.createdAt).toLocaleString()}`, 360, 88);
  doc.text(`Payment: ${order.paymentStatus.toUpperCase()} (${order.paymentMethod.toUpperCase()})`, 360, 102);

  doc.setDrawColor(220);
  doc.line(48, 120, 548, 120);

  doc.setFont('helvetica', 'bold');
  doc.text('Guest & Service Details', 48, 142);
  doc.setFont('helvetica', 'normal');
  doc.text(`Customer: ${order.customerName} (${order.customerPhone})`, 48, 158);
  const serviceText =
    order.orderType === 'dine_in'
      ? `Dine-In · Table ${order.tableNumber || 'N/A'}`
      : order.orderType === 'delivery'
        ? `Delivery · ${order.deliveryAddress || ''}`
        : 'Takeaway Pickup';
  doc.text(`Service: ${serviceText}`, 48, 174);

  let y = 208;
  doc.setFillColor(245, 245, 244);
  doc.rect(48, y - 14, 500, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Item', 56, y);
  doc.text('Qty', 340, y);
  doc.text('Unit', 405, y);
  doc.text('Total', 485, y);

  y += 22;
  doc.setFont('helvetica', 'normal');
  for (const item of order.items) {
    doc.text(item.foodName.slice(0, 42), 56, y);
    doc.text(String(item.quantity), 346, y);
    doc.text(`${symbol}${item.unitPrice.toFixed(2)}`, 405, y);
    doc.text(`${symbol}${item.totalPrice.toFixed(2)}`, 485, y);
    y += 16;

    const customSummary = formatItemSelectionsSummary(item, {
      includeGroupNames: true,
      prefixSpice: true,
    });
    if (customSummary) {
      doc.setFontSize(8.5);
      doc.setTextColor(110);
      doc.text(customSummary.slice(0, 75), 64, y);
      doc.setFontSize(10);
      doc.setTextColor(20);
      y += 14;
    }
    if (y > 710) {
      doc.addPage();
      y = 60;
    }
  }

  y += 12;
  doc.line(300, y, 548, y);
  y += 20;

  const discountNotes: string[] = [];
  if (order.promoCode) discountNotes.push(order.promoCode);
  if (order.manualDiscountPercent && order.manualDiscountPercent > 0) {
    discountNotes.push(
      order.manualDiscountLabel
        ? `${order.manualDiscountLabel} ${order.manualDiscountPercent}%`
        : `${order.manualDiscountPercent}% Offer`
    );
  }
  const discountTitle =
    discountNotes.length > 0 ? `Discounts (${discountNotes.join(' + ')})` : 'Discounts & Loyalty';

  const summaryRows: Array<[string, number]> = [
    ['Subtotal', order.subtotal],
    [discountTitle, -(order.discountAmount + order.loyaltyDiscount)],
    ['Tax', order.taxAmount],
    ['Service Charge', order.serviceCharge],
    ['Delivery Fee', order.deliveryFee],
    ['Tip', order.tipAmount],
  ];

  for (const [label, val] of summaryRows) {
    if (val === 0 && label !== 'Subtotal' && label !== 'Tax') continue;
    doc.text(label, 330, y);
    const formatted = val < 0 ? `-${symbol}${Math.abs(val).toFixed(2)}` : `${symbol}${val.toFixed(2)}`;
    doc.text(formatted, 485, y);
    y += 16;
  }

  doc.line(300, y, 548, y);
  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Total Amount', 330, y);
  doc.text(`${symbol}${order.totalAmount.toFixed(2)}`, 485, y);

  if (order.splitCount > 1) {
    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Split across ${order.splitCount} guests (~${symbol}${(order.totalAmount / order.splitCount).toFixed(2)} each)`, 330, y);
  }

  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Thank you for dining with ${brand}.`, 48, 780);
  doc.save(`Invoice-${order.orderNumber}.pdf`);
}

export function downloadAnalyticsPdf(
  summary: AnalyticsSummary,
  restaurantName = 'The Sun Developer',
  periodReport?: AnalyticsPeriodReport,
  currencySymbol = DEFAULT_CURRENCY_SYMBOL
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pdfCurrency = getPdfCurrencyPrefix(currencySymbol);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`${restaurantName} — Sales, Crowd & Billing Report`, 48, 56);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100);
  const periodLine = periodReport
    ? `Period: ${periodReport.fromDate} to ${periodReport.toDate} (${periodReport.dayCount} day${periodReport.dayCount === 1 ? '' : 's'}) · Generated: ${new Date().toLocaleString()}`
    : `Generated: ${new Date().toLocaleString()}`;
  doc.text(periodLine, 48, 74);

  doc.setTextColor(20);
  let y = 108;

  if (periodReport) {
    const kpis: Array<[string, string]> = [
      ['Selected Range Revenue', `${pdfCurrency}${periodReport.totalSales.toFixed(2)} (Paid: ${pdfCurrency}${periodReport.paidSales.toFixed(2)})`],
      ['Total Bills / Orders', `${periodReport.totalOrders} orders (${periodReport.totalItemsSold} dishes sold)`],
      ['Customer Crowd / Guests', `${periodReport.estimatedCrowdCount} guests (${periodReport.uniqueCustomersCount} unique customers)`],
      ['Average Bill & Party', `${pdfCurrency}${periodReport.avgBillValue.toFixed(2)} avg bill · ${periodReport.avgPartySize} guests/order`],
      ['Peak Crowd Hour', periodReport.peakHour ? `${periodReport.peakHour.label} (${periodReport.peakHour.guests} guests)` : 'N/A'],
      ['Financial Ledger', `Sub ${pdfCurrency}${periodReport.subtotalTotal.toFixed(2)} · Tax ${pdfCurrency}${periodReport.taxTotal.toFixed(2)} · Service/Deliv ${pdfCurrency}${(periodReport.serviceChargeTotal + periodReport.deliveryFeeTotal).toFixed(2)} · Tips ${pdfCurrency}${periodReport.tipTotal.toFixed(2)}`],
    ];

    doc.setFont('helvetica', 'bold');
    doc.text('Period Performance & Crowd Summary', 48, y);
    y += 18;
    doc.setFont('helvetica', 'normal');
    for (const [k, v] of kpis) {
      doc.text(`${k}:`, 48, y);
      doc.text(v, 210, y);
      y += 16;
    }

    y += 14;
    doc.setFont('helvetica', 'bold');
    doc.text(`Itemized Bills (${periodReport.validOrders.length})`, 48, y);
    y += 16;
    doc.setFontSize(9);
    for (const o of periodReport.validOrders.slice(0, 26)) {
      if (y > 750) {
        doc.addPage();
        y = 56;
      }
      const dateStr = new Date(o.createdAt).toLocaleString();
      const crowd = Math.max(1, o.splitCount || 1);
      doc.text(`${o.orderNumber} · ${dateStr}`, 48, y);
      doc.text(`${o.customerName} (${crowd}g)`, 245, y);
      doc.text(`${o.paymentMethod.toUpperCase()} (${o.paymentStatus})`, 390, y);
      doc.text(`${pdfCurrency}${o.totalAmount.toFixed(2)}`, 490, y);
      y += 14;
    }
    doc.setFontSize(10);
  } else {
    const kpis = [
      ['Total Revenue', `${pdfCurrency}${summary.totalSales.toFixed(2)}`],
      ["Today's Revenue", `${pdfCurrency}${summary.todaySales.toFixed(2)}`],
      ['Total Orders', String(summary.totalOrders)],
      ['Active / Completed Orders', `${summary.activeOrders} active / ${summary.completedOrders} completed`],
      ['Total Customers', String(summary.totalCustomers)],
      ['Avg Prep / Completion Time', `${summary.avgPrepMinutes} min prep / ${summary.avgCompletionMinutes} min total`],
    ];

    doc.setFont('helvetica', 'bold');
    doc.text('Key Performance Summary', 48, y);
    y += 18;
    doc.setFont('helvetica', 'normal');
    for (const [k, v] of kpis) {
      doc.text(`${k}:`, 48, y);
      doc.text(v, 240, y);
      y += 16;
    }
  }

  y += 16;
  if (y > 680) {
    doc.addPage();
    y = 56;
  }
  doc.setFont('helvetica', 'bold');
  doc.text('Top-Selling Menu Items', 48, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  const dishList = periodReport ? periodReport.topDishes.slice(0, 6) : summary.bestSellingItems;
  for (const item of dishList) {
    doc.text(`${item.name}`, 48, y);
    doc.text(`${item.quantity} sold`, 320, y);
    doc.text(`${pdfCurrency}${item.revenue.toFixed(2)}`, 440, y);
    y += 16;
  }

  const suffix = periodReport ? `${periodReport.fromDate}_to_${periodReport.toDate}` : new Date().toISOString().slice(0, 10);
  doc.save(`The-Sun-Developer-Analytics-${suffix}.pdf`);
}

export function downloadCsvReport(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
