import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Printer, Receipt, X } from 'lucide-react';
import type { OrderData, RestaurantInfo } from '../types';
import { formatItemSelectionsSummary, getStageLabel } from '../utils/orderMath';
import { LIQUID_MODAL_VARIANTS } from '../utils/motionPresets';
import { downloadOrderInvoicePdf } from '../utils/pdfExport';

interface OrderReceiptModalProps {
  order: OrderData | null;
  restaurant?: RestaurantInfo | null;
  onClose: () => void;
  onDownload?: (order: OrderData) => void;
}

export function OrderReceiptModal({
  order,
  restaurant,
  onClose,
  onDownload,
}: OrderReceiptModalProps) {
  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, onClose]);

  const symbol = restaurant?.currencySymbol || '$';
  const brand = restaurant?.name || 'The Sun Developer';

  const handlePrint = () => {
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } finally {
      setTimeout(cleanup, 400);
    }
  };

  const handleDownloadPdf = () => {
    if (!order) return;
    downloadOrderInvoicePdf(order, restaurant);
    onDownload?.(order);
  };

  return (
    <AnimatePresence>
      {order && (
        <motion.div
          key="order-receipt-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08130F]/70 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-receipt-title"
            variants={LIQUID_MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-white text-[#143326] shadow-[0_26px_64px_-16px_rgba(0,0,0,0.5)] border border-white/85 overflow-hidden"
          >
            {/* Modal Top Controls (hidden when printing) */}
            <div className="print:hidden px-6 py-4 bg-[#F8F7F3] border-b border-[#E0E3D9] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#143326] text-[#F4F2EC] flex items-center justify-center">
                  <Receipt className="w-4 h-4 text-[#D4A34F]" />
                </div>
                <div>
                  <h2 id="admin-receipt-title" className="text-sm font-bold text-[#143326] font-display">
                    Customer Order Receipt
                  </h2>
                  <p className="text-[11px] text-[#5A6860] font-mono">
                    {order.invoice?.invoiceNumber || `INV-${order.orderNumber}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt preview"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A6860] hover:bg-[#E6E9E0] hover:text-[#143326] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Receipt Body */}
            <div id="printable-order-receipt" className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-5 bg-white text-[#143326]">
              {/* Restaurant & Invoice Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E0E3D9]">
                <div>
                  <p className="text-xl font-bold font-display text-[#143326]">{brand}</p>
                  <p className="text-xs text-[#5A6860] mt-0.5">
                    {restaurant?.address || '418 Mercer Street, Culinary District, NY'}
                  </p>
                  <p className="text-xs text-[#5A6860]">
                    {restaurant?.phone || '+1 (212) 555-0194'} · {restaurant?.email || 'concierge@saffronember.com'}
                  </p>
                </div>
                <div className="sm:text-right text-xs space-y-0.5">
                  <p className="font-mono font-bold text-[#143326]">
                    {order.invoice?.invoiceNumber || `INV-${order.orderNumber}`}
                  </p>
                  <p className="font-mono text-[#5A6860]">Order: {order.orderNumber}</p>
                  <p className="text-[#5A6860]">{new Date(order.createdAt).toLocaleString()}</p>
                  <p className="font-semibold uppercase text-[#9E2A2B]">
                    {order.paymentStatus} · {order.paymentMethod.replace('_', ' ')}
                  </p>
                </div>
              </div>

              {/* Guest & Channel Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#F8F7F3] border border-[#E6E9E0] p-4 text-xs">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64746B]">Guest</p>
                  <p className="font-bold text-[#143326] text-sm">{order.customerName}</p>
                  <p className="text-[#4A5C53]">{order.customerPhone}</p>
                  {order.customerEmail && <p className="text-[#5A6860]">{order.customerEmail}</p>}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64746B]">Service & Stage</p>
                  <p className="font-semibold text-[#143326] capitalize">
                    {order.orderType === 'dine_in'
                      ? `Dine-In · Table ${order.tableNumber || 'N/A'}`
                      : order.orderType === 'delivery'
                        ? `Delivery${order.deliveryZone ? ` · ${order.deliveryZone}` : ''}`
                        : 'Takeaway Pickup'}
                  </p>
                  {order.orderType === 'delivery' && order.deliveryAddress && (
                    <p className="text-[#4A5C53]">{order.deliveryAddress}</p>
                  )}
                  <p className="text-[#9E2A2B] font-semibold">
                    {getStageLabel(order.status, order.orderType)}
                  </p>
                </div>
              </div>

              {/* Itemized List */}
              <div>
                <div className="grid grid-cols-12 gap-2 pb-2 border-b border-[#E0E3D9] text-[11px] font-semibold uppercase tracking-wider text-[#64746B]">
                  <span className="col-span-6">Item</span>
                  <span className="col-span-2 text-center">Qty</span>
                  <span className="col-span-2 text-right">Unit</span>
                  <span className="col-span-2 text-right">Total</span>
                </div>
                <div className="divide-y divide-[#EFF1EB] text-xs">
                  {order.items.map((item) => {
                    const summary = formatItemSelectionsSummary(item, {
                      includeGroupNames: true,
                      prefixSpice: true,
                    });
                    return (
                      <div key={item.id} className="py-2.5 grid grid-cols-12 gap-2 items-start">
                        <div className="col-span-6 min-w-0">
                          <p className="font-semibold text-[#143326]">{item.foodName}</p>
                          {summary && <p className="text-[11px] text-[#5A6860] mt-0.5">{summary}</p>}
                          {item.specialInstructions && (
                            <p className="text-[11px] text-[#9E2A2B] italic mt-0.5">
                              Note: {item.specialInstructions}
                            </p>
                          )}
                        </div>
                        <span className="col-span-2 text-center font-mono tabular-nums text-[#3B4E44]">
                          {item.quantity}
                        </span>
                        <span className="col-span-2 text-right font-mono tabular-nums text-[#5A6860]">
                          {symbol}{item.unitPrice.toFixed(2)}
                        </span>
                        <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-[#143326]">
                          {symbol}{item.totalPrice.toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {order.specialInstructions && (
                <div className="rounded-xl bg-[#F8F7F3] border border-[#E6E9E0] px-3.5 py-2.5 text-xs text-[#4A5C53]">
                  <strong className="text-[#143326]">Order Note:</strong> {order.specialInstructions}
                </div>
              )}

              {/* Totals Summary */}
              <div className="pt-3 border-t border-[#E0E3D9] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#4A5C53]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{symbol}{order.subtotal.toFixed(2)}</span>
                </div>
                {(order.discountAmount > 0 || order.loyaltyDiscount > 0) && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>
                      Discounts & Loyalty
                      {(() => {
                        const tags: string[] = [];
                        if (order.promoCode) tags.push(order.promoCode);
                        if (order.manualDiscountPercent && order.manualDiscountPercent > 0) {
                          tags.push(
                            order.manualDiscountLabel
                              ? `${order.manualDiscountLabel} ${order.manualDiscountPercent}%`
                              : `${order.manualDiscountPercent}% Billing Offer`
                          );
                        }
                        return tags.length > 0 ? ` (${tags.join(' + ')})` : '';
                      })()}
                    </span>
                    <span className="font-mono tabular-nums">
                      -{symbol}{(order.discountAmount + order.loyaltyDiscount).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#4A5C53]">
                  <span>Tax</span>
                  <span className="font-mono tabular-nums">{symbol}{order.taxAmount.toFixed(2)}</span>
                </div>
                {order.serviceCharge > 0 && (
                  <div className="flex justify-between text-[#4A5C53]">
                    <span>Service Charge</span>
                    <span className="font-mono tabular-nums">{symbol}{order.serviceCharge.toFixed(2)}</span>
                  </div>
                )}
                {order.deliveryFee > 0 && (
                  <div className="flex justify-between text-[#4A5C53]">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">{symbol}{order.deliveryFee.toFixed(2)}</span>
                  </div>
                )}
                {order.tipAmount > 0 && (
                  <div className="flex justify-between text-[#4A5C53]">
                    <span>Tip</span>
                    <span className="font-mono tabular-nums">{symbol}{order.tipAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-[#143326] pt-2.5 border-t border-[#D3D9CC]">
                  <span>Total Amount</span>
                  <span className="font-mono tabular-nums">{symbol}{order.totalAmount.toFixed(2)}</span>
                </div>
                {order.splitCount > 1 && (
                  <p className="text-[11px] text-[#5A6860] text-right font-mono tabular-nums">
                    Split across {order.splitCount} guests (~{symbol}
                    {(order.totalAmount / order.splitCount).toFixed(2)} each)
                  </p>
                )}
                {(order.pointsEarned > 0 || order.pointsRedeemed > 0) && (
                  <p className="text-[11px] text-[#64746B] text-right">
                    {order.pointsEarned > 0 ? `+${order.pointsEarned} loyalty pts earned` : ''}
                    {order.pointsEarned > 0 && order.pointsRedeemed > 0 ? ' · ' : ''}
                    {order.pointsRedeemed > 0 ? `${order.pointsRedeemed} pts redeemed` : ''}
                  </p>
                )}
              </div>

              <p className="text-center text-[11px] text-[#64746B] pt-2 border-t border-dashed border-[#D3D9CC]">
                Thank you for dining with {brand}.
              </p>
            </div>

            {/* Action Bar (hidden when printing) */}
            <div className="print:hidden px-6 py-4 bg-[#F8F7F3] border-t border-[#E0E3D9] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2.5 rounded-xl border border-[#CED4C6] bg-white hover:bg-[#EFF1EB] text-[#143326] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-4 py-2.5 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Download className="w-4 h-4" /> Download PDF Receipt
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
