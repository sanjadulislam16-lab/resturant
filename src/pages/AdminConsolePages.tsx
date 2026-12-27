import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Download,
  ImagePlus,
  Percent,
  Plus,
  Receipt,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { AnalyticsReportsView } from '../components/AnalyticsReportsView';
import { DishImage } from '../components/DishImage';
import { DishPhotoPicker } from '../components/DishPhotoPicker';
import { HeroSlidesManager } from '../components/HeroSlidesManager';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import type { AnalyticsSummary, FoodItem, HeroOfferSlide, OrderData, StaffMember } from '../types';
import { downloadOrderInvoicePdf } from '../utils/pdfExport';
import { OFFER_LABEL_PRESETS } from '../utils/heroSlides';
import {
  calculateDiscountedPrice,
  clampDiscountPercent,
  formatProductOfferBadge,
  recalculateOrderBillingDiscount,
  type OrderStageKey,
} from '../utils/orderMath';
import { applyOrderWsEvent } from '../utils/orderNotifications';
import { isValidDishImageUrl } from '../utils/imageUpload';

interface AdminCustomerRow {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  membershipTier: string;
  totalPoints: number;
  lifetimeSpend: number;
  totalOrders: number;
}

interface AuditRow {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export function AdminDashboardPage() {
  const {
    apiFetch,
    menuItems,
    categories,
    promotions,
    refreshBootstrap,
    restaurant,
    settings,
    wsConnected,
    lastWsEvent,
    markLocalOrderMutation,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'overview' | 'orders' | 'menu' | 'banners' | 'customers' | 'staff' | 'promos' | 'loyalty' | 'audit'>('overview');
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('all');
  const [receiptOrder, setReceiptOrder] = useState<OrderData | null>(null);

  // Billing-time % discount modal
  const [editingDiscountOrder, setEditingDiscountOrder] = useState<OrderData | null>(null);
  const [editingOrderDiscountPct, setEditingOrderDiscountPct] = useState('0');
  const [editingOrderDiscountLabel, setEditingOrderDiscountLabel] = useState('');
  const [savingOrderDiscount, setSavingOrderDiscount] = useState(false);

  // New Menu Item form
  const [newDishName, setNewDishName] = useState('');
  const [newDishCatId, setNewDishCatId] = useState<number>(categories[0]?.id || 1);
  const [newDishPrice, setNewDishPrice] = useState('16.00');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishVeg, setNewDishVeg] = useState(false);
  const [newDishImageUrl, setNewDishImageUrl] = useState('');
  const [newDishDiscount, setNewDishDiscount] = useState('0');
  const [newDishOfferLabel, setNewDishOfferLabel] = useState('');
  const [editingPhotoDish, setEditingPhotoDish] = useState<FoodItem | null>(null);
  const [editingPhotoUrl, setEditingPhotoUrl] = useState('');
  const [savingDishPhoto, setSavingDishPhoto] = useState(false);
  const [editingOfferDish, setEditingOfferDish] = useState<FoodItem | null>(null);
  const [editingOfferDiscount, setEditingOfferDiscount] = useState('0');
  const [editingOfferLabel, setEditingOfferLabel] = useState('');
  const [savingDishOffer, setSavingDishOffer] = useState(false);

  // New Staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState('waiter');
  const [staffZone, setStaffZone] = useState('Main Dining');

  // New Promo form
  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoVal, setPromoVal] = useState('15');
  const [deletingPromoId, setDeletingPromoId] = useState<number | null>(null);

  // Loyalty earning & redemption rules
  const [loyaltyPtsPerDollar, setLoyaltyPtsPerDollar] = useState(String(settings?.pointsPerDollar ?? 10));
  const [loyaltyPointValueCents, setLoyaltyPointValueCents] = useState(String(settings?.pointValueInCents ?? 1));
  const [loyaltyMinRedeem, setLoyaltyMinRedeem] = useState(String(settings?.minRedeemPoints ?? 100));
  const [loyaltyMaxRedeemPct, setLoyaltyMaxRedeemPct] = useState(String(settings?.maxRedeemPercent ?? 50));
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  const symbol = restaurant?.currencySymbol || '৳';

  useEffect(() => {
    if (!settings) return;
    setLoyaltyPtsPerDollar(String(settings.pointsPerDollar ?? 10));
    setLoyaltyPointValueCents(String(settings.pointValueInCents ?? 1));
    setLoyaltyMinRedeem(String(settings.minRedeemPoints ?? 100));
    setLoyaltyMaxRedeemPct(String(settings.maxRedeemPercent ?? 50));
  }, [settings]);

  const loadAdminData = useCallback(async () => {
    try {
      const [anaRes, ordRes, custRes, stRes] = await Promise.all([
        apiFetch<{ summary: AnalyticsSummary; auditLogs: AuditRow[] }>('/api/admin/analytics'),
        apiFetch<{ orders: OrderData[] }>('/api/ops/orders'),
        apiFetch<{ customers: AdminCustomerRow[] }>('/api/admin/customers'),
        apiFetch<{ staff: StaffMember[] }>('/api/admin/staff'),
      ]);
      setSummary(anaRes.summary);
      setAuditLogs(anaRes.auditLogs || []);
      setOrders(ordRes.orders);
      setCustomers(custRes.customers);
      setStaffList(stRes.staff);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Admin permission required', 'error');
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (wsConnected) return;
    const poll = setInterval(() => {
      loadAdminData();
    }, 8000);
    return () => clearInterval(poll);
  }, [wsConnected, loadAdminData]);

  useEffect(() => {
    if (!lastWsEvent) return;
    setOrders((prev) => {
      const result = applyOrderWsEvent(prev, lastWsEvent);
      return result.changed ? result.orders : prev;
    });
  }, [lastWsEvent]);

  const handleOrderStatus = async (orderId: number, status: OrderStageKey) => {
    markLocalOrderMutation(orderId, status);
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      notify(`Order ${res.order.orderNumber} marked ${status.replace(/_/g, ' ')}`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update order', 'error');
    }
  };

  const handleCreateDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newDishImageUrl.trim() && !isValidDishImageUrl(newDishImageUrl)) {
      notify('Please upload a valid photo or paste a valid http/https image URL.', 'error');
      return;
    }
    try {
      await apiFetch('/api/admin/menu', {
        method: 'POST',
        body: JSON.stringify({
          name: newDishName,
          categoryId: newDishCatId || categories[0]?.id,
          price: Number(newDishPrice),
          description: newDishDesc,
          isVegetarian: newDishVeg,
          imageUrl: newDishImageUrl.trim() || undefined,
          discountPercent: clampDiscountPercent(Number(newDishDiscount || 0)),
          offerLabel: newDishOfferLabel.trim() || null,
        }),
      });
      setNewDishName('');
      setNewDishDesc('');
      setNewDishImageUrl('');
      setNewDishDiscount('0');
      setNewDishOfferLabel('');
      await refreshBootstrap();
      notify('Menu dish added to PostgreSQL catalog', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not add dish', 'error');
    }
  };

  const handleSaveDishPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhotoDish) return;
    if (!isValidDishImageUrl(editingPhotoUrl)) {
      notify('Please upload a valid photo or paste a valid http/https image URL.', 'error');
      return;
    }
    setSavingDishPhoto(true);
    try {
      await apiFetch(`/api/admin/menu/${editingPhotoDish.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: editingPhotoUrl }),
      });
      await refreshBootstrap();
      notify(`Updated photo for ${editingPhotoDish.name}`, 'success');
      setEditingPhotoDish(null);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not update photo', 'error');
    } finally {
      setSavingDishPhoto(false);
    }
  };

  const handleSaveDishOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOfferDish) return;
    const pct = clampDiscountPercent(Number(editingOfferDiscount || 0));
    const cleanLabel = editingOfferLabel.trim() || null;
    setSavingDishOffer(true);
    try {
      await apiFetch(`/api/admin/menu/${editingOfferDish.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          discountPercent: pct,
          offerLabel: cleanLabel,
        }),
      });
      await refreshBootstrap();
      notify(
        pct > 0
          ? `Offer updated: ${cleanLabel ? `${cleanLabel} · ` : ''}${pct}% off on ${editingOfferDish.name}`
          : `Offer cleared for ${editingOfferDish.name}`,
        'success'
      );
      setEditingOfferDish(null);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not update dish offer', 'error');
    } finally {
      setSavingDishOffer(false);
    }
  };

  const handleSaveOrderDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDiscountOrder) return;
    const pct = clampDiscountPercent(Number(editingOrderDiscountPct || 0));
    const cleanLabel = editingOrderDiscountLabel.trim() || null;
    setSavingOrderDiscount(true);
    try {
      const res = await apiFetch<{ order: OrderData }>(`/api/orders/${editingDiscountOrder.id}/discount`, {
        method: 'PATCH',
        body: JSON.stringify({
          discountPercent: pct,
          label: cleanLabel,
        }),
      });
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setReceiptOrder((prev) => (prev && prev.id === res.order.id ? res.order : prev));
      await loadAdminData();
      notify(
        pct > 0
          ? `${pct}% billing discount applied to ${res.order.orderNumber}`
          : `Billing discount cleared for ${res.order.orderNumber}`,
        'success'
      );
      setEditingDiscountOrder(null);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not update billing discount', 'error');
    } finally {
      setSavingOrderDiscount(false);
    }
  };

  const handleSaveHeroSlides = async (nextSlides: HeroOfferSlide[]) => {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ heroSlides: nextSlides }),
      });
      await Promise.all([refreshBootstrap(), loadAdminData()]);
      notify('Front storefront slider & offer links updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not save front slider', 'error');
      throw err;
    }
  };

  const handleToggleDish = async (id: number, isAvailable: boolean) => {
    try {
      await apiFetch(`/api/admin/menu/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !isAvailable }),
      });
      await refreshBootstrap();
      notify('Dish availability updated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to toggle availability', 'error');
    }
  };

  const handleDeleteDish = async (id: number) => {
    try {
      await apiFetch(`/api/admin/menu/${id}`, { method: 'DELETE' });
      await refreshBootstrap();
      notify('Dish deleted', 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({ name: staffName, email: staffEmail, role: staffRole, assignedZone: staffZone }),
      });
      setStaffName('');
      setStaffEmail('');
      await loadAdminData();
      notify('Staff member added', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to add staff', 'error');
    }
  };

  const handleDeleteStaff = async (id: number) => {
    try {
      await apiFetch(`/api/admin/staff/${id}`, { method: 'DELETE' });
      await loadAdminData();
      notify('Staff member removed', 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to remove staff', 'error');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({
          code: promoCode,
          title: promoTitle,
          description: promoTitle,
          discountType: 'percent',
          discountValue: Number(promoVal),
        }),
      });
      setPromoCode('');
      setPromoTitle('');
      await Promise.all([refreshBootstrap(), loadAdminData()]);
      notify('Promotion activated', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to add promotion', 'error');
    }
  };

  const handleDeletePromo = async (id: number, code: string) => {
    setDeletingPromoId(id);
    try {
      await apiFetch(`/api/admin/promotions/${id}`, { method: 'DELETE' });
      await Promise.all([refreshBootstrap(), loadAdminData()]);
      notify(`Promotion ${code} deleted`, 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to delete promotion', 'error');
    } finally {
      setDeletingPromoId(null);
    }
  };

  const handleSaveLoyaltyRules = async (e: React.FormEvent) => {
    e.preventDefault();
    const ptsRate = Math.round(Number(loyaltyPtsPerDollar));
    const valCents = Math.round(Number(loyaltyPointValueCents));
    const minPts = Math.round(Number(loyaltyMinRedeem));
    const maxPct = Math.round(Number(loyaltyMaxRedeemPct));
    if (!Number.isFinite(ptsRate) || ptsRate < 0) {
      notify(`Enter a valid non-negative points per ${symbol}1 rate`, 'error');
      return;
    }
    setSavingLoyalty(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          pointsPerDollar: ptsRate,
          pointValueInCents: valCents,
          minRedeemPoints: minPts,
          maxRedeemPercent: maxPct,
        }),
      });
      await Promise.all([refreshBootstrap(), loadAdminData()]);
      notify(`Loyalty offer updated: ${ptsRate} pts per ${symbol}1 spent`, 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save loyalty rules', 'error');
    } finally {
      setSavingLoyalty(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase();
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.tableNumber || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F4F2EC]">Restaurant Command Dashboard</h1>
          <p className="text-xs text-[#9CB3A6] mt-1">
            Unified control across orders, digital menu, guests, staff roles, and audit logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#13251E] border border-[#223C31] p-1 rounded-xl">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'orders', label: 'Orders' },
              { id: 'menu', label: 'Menu CRUD' },
              { id: 'banners', label: 'Front Slides' },
              { id: 'customers', label: 'Customers' },
              { id: 'staff', label: 'Staff & Roles' },
              { id: 'promos', label: 'Promotions' },
              { id: 'loyalty', label: 'Loyalty Rules' },
              { id: 'audit', label: 'Audit Logs' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id ? 'text-[#0D1B16] font-bold' : 'text-[#9CB3A6] hover:text-[#F4F2EC]'
              }`}
            >
              {tab === t.id && (
                <motion.span
                  layoutId="admin-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-[#D4A34F]"
                />
              )}
              <span className="relative z-10">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && summary && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Sales', value: `${symbol}${summary.totalSales.toFixed(2)}`, sub: `${summary.totalOrders} total orders` },
              { label: "Today's Sales", value: `${symbol}${summary.todaySales.toFixed(2)}`, sub: `${summary.activeOrders} active now` },
              { label: 'Tables Available', value: `${summary.availableTables} / ${summary.totalTables}`, sub: `${summary.occupiedTables} occupied` },
              { label: 'Registered Guests', value: String(summary.totalCustomers), sub: `${summary.completedOrders} completed orders` },
            ].map((kpi) => (
              <motion.div
                key={kpi.label}
                initial={{ y: 8 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.2 }}
                className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5"
              >
                <p className="text-xs text-[#9CB3A6]">{kpi.label}</p>
                <p className="text-2xl font-mono font-bold text-[#F4F2EC] mt-1 tabular-nums">{kpi.value}</p>
                <p className="text-xs text-[#D4A34F] mt-1">{kpi.sub}</p>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#F4F2EC]">Best-Selling Menu Items</h2>
              <div className="divide-y divide-[#223C31] text-xs">
                {summary.bestSellingItems.map((item) => (
                  <div key={item.name} className="py-2.5 flex items-center justify-between">
                    <span className="text-[#E8EFEA] font-medium">{item.name}</span>
                    <span className="font-mono text-[#9CB3A6] tabular-nums">
                      {item.quantity} sold · <strong className="text-[#F4F2EC]">{symbol}{item.revenue.toFixed(2)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#F4F2EC] inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Low-Stock Menu Alerts
              </h2>
              {summary.lowStockItems.length === 0 ? (
                <p className="text-xs text-[#7C9487] py-4">All menu dishes are well stocked.</p>
              ) : (
                <div className="divide-y divide-[#223C31] text-xs">
                  {summary.lowStockItems.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between">
                      <span className="text-[#E8EFEA]">{item.name}</span>
                      <span className="font-mono text-amber-400 font-bold tabular-nums">{item.stockQuantity} left</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-[#7C9487] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, guest, table..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0F2019] border border-[#223C31] text-xs text-[#F4F2EC]"
              />
            </div>
            <select
              aria-label="Filter orders by status"
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              className="rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
            >
              <option value="all">All Statuses</option>
              <option value="order_placed">Order Placed</option>
              <option value="order_confirmed">Confirmed</option>
              <option value="being_prepared">Preparing</option>
              <option value="food_ready">Food Ready</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#223C31] text-[#9CB3A6]">
                <tr>
                  <th className="py-2.5 px-2">Order ID</th>
                  <th className="py-2.5 px-2">Guest & Channel</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2">Payment</th>
                  <th className="py-2.5 px-2 text-right">Total</th>
                  <th className="py-2.5 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223C31]/70">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#182E25]/60 transition-colors">
                    <td className="py-3 px-2 font-mono font-bold text-[#F4F2EC]">
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(o)}
                        title={`View receipt for ${o.orderNumber}`}
                        className="hover:text-[#D4A34F] transition-colors underline decoration-[#223C31] underline-offset-4"
                      >
                        {o.orderNumber}
                      </button>
                    </td>
                    <td className="py-3 px-2">
                      <span className="text-[#E8EFEA] font-medium block">{o.customerName}</span>
                      <span className="text-[#7C9487] capitalize">
                        {o.orderType.replace('_', ' ')}{o.tableNumber ? ` · ${o.tableNumber}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-[#D4A34F] capitalize">{o.status.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-2 uppercase text-[#C5D5CD]">{o.paymentStatus} · {o.paymentMethod}</td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#F4F2EC] font-semibold">
                      <div>{symbol}{o.totalAmount.toFixed(2)}</div>
                      {(o.manualDiscountPercent ?? 0) > 0 && (
                        <div className="text-[10px] font-sans font-semibold text-emerald-300 mt-0.5">
                          {o.manualDiscountLabel || 'Bill Discount'} · {o.manualDiscountPercent}% Off
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {o.paymentStatus !== 'paid' && o.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDiscountOrder(o);
                              setEditingOrderDiscountPct(String(o.manualDiscountPercent ?? 0));
                              setEditingOrderDiscountLabel(o.manualDiscountLabel || '');
                            }}
                            aria-label={`Apply billing discount % for ${o.orderNumber}`}
                            className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#D4A34F] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Percent className="w-3 h-3" /> Discount
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(o)}
                          aria-label={`View & print receipt for ${o.orderNumber}`}
                          className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#E8EFEA] hover:text-[#D4A34F] font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Receipt className="w-3 h-3" /> Receipt
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadOrderInvoicePdf(o, restaurant);
                            notify(`Receipt PDF downloaded for ${o.orderNumber}`, 'success');
                          }}
                          aria-label={`Download PDF receipt for ${o.orderNumber}`}
                          className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#C5D5CD] hover:text-[#F4F2EC] font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          <Download className="w-3 h-3" /> PDF
                        </button>
                        {o.status === 'order_placed' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'order_confirmed')}
                            className="px-2.5 py-1 rounded bg-[#D4A34F] text-[#0D1B16] font-bold"
                          >
                            Confirm
                          </button>
                        )}
                        {o.status !== 'completed' && o.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'cancelled')}
                            className="px-2.5 py-1 rounded border border-[#2A483C] text-[#C5D5CD] hover:text-rose-400"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'menu' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateDish}
            className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label htmlFor="new-dish-name" className="block text-xs text-[#9CB3A6] mb-1">Dish Name</label>
              <input
                id="new-dish-name"
                required
                value={newDishName}
                onChange={(e) => setNewDishName(e.target.value)}
                placeholder="Smoked Lamb Rogan Josh"
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <div>
              <label htmlFor="new-dish-cat" className="block text-xs text-[#9CB3A6] mb-1">Category</label>
              <select
                id="new-dish-cat"
                value={newDishCatId}
                onChange={(e) => setNewDishCatId(Number(e.target.value))}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-dish-price" className="block text-xs text-[#9CB3A6] mb-1">Price ({symbol})</label>
              <input
                id="new-dish-price"
                type="number"
                step="0.50"
                required
                value={newDishPrice}
                onChange={(e) => setNewDishPrice(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC] font-mono"
              />
            </div>
            <div>
              <label htmlFor="new-dish-desc" className="block text-xs text-[#9CB3A6] mb-1">Short Description</label>
              <input
                id="new-dish-desc"
                value={newDishDesc}
                onChange={(e) => setNewDishDesc(e.target.value)}
                placeholder="Slow-simmered spices..."
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-[#C5D5CD] flex items-center gap-1.5">
                <input type="checkbox" checked={newDishVeg} onChange={(e) => setNewDishVeg(e.target.checked)} />
                Veg
              </label>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="submit"
                className="flex-1 py-2 px-3 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Dish
              </motion.button>
            </div>
            <div className="sm:col-span-6 grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[#223C31] items-end">
              <div className="sm:col-span-3">
                <label htmlFor="new-dish-discount" className="block text-xs text-[#9CB3A6] mb-1">
                  Product Discount (%)
                </label>
                <input
                  id="new-dish-discount"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  value={newDishDiscount}
                  onChange={(e) => setNewDishDiscount(e.target.value)}
                  className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC] font-mono"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="new-dish-offer-label" className="block text-xs text-[#9CB3A6] mb-1">
                  Offer / Sale Tag (Optional)
                </label>
                <input
                  id="new-dish-offer-label"
                  value={newDishOfferLabel}
                  onChange={(e) => setNewDishOfferLabel(e.target.value)}
                  placeholder="Mega Sale / Black Friday Sale"
                  className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                />
              </div>
              <div className="sm:col-span-5 flex flex-wrap items-center gap-1.5">
                {OFFER_LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewDishOfferLabel(preset)}
                    className={`px-2 py-1 rounded-lg border text-[11px] transition-colors ${
                      newDishOfferLabel === preset
                        ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2] font-semibold'
                        : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-6 pt-2 border-t border-[#223C31]">
              <p className="text-xs text-[#9CB3A6] mb-2">
                Dish Photo <span className="text-[#7C9487]">(Upload from device, paste image URL, or choose studio photo)</span>
              </p>
              <DishPhotoPicker
                value={newDishImageUrl}
                onChange={setNewDishImageUrl}
                onError={(msg) => notify(msg, 'error')}
                dishName={newDishName || 'New Dish'}
              />
            </div>
          </form>

          <div className="bg-[#13251E] border border-[#223C31] rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#223C31] text-[#9CB3A6] bg-[#0F2019]">
                <tr>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Price & Offer</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-4 text-right">Availability</th>
                  <th className="py-3 px-4 text-right">Offers, Photo & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223C31]">
                {menuItems.map((item) => {
                  const discountedPrice = calculateDiscountedPrice(item.price, item.discountPercent);
                  const offerBadge = formatProductOfferBadge(item.discountPercent, item.offerLabel);
                  return (
                    <tr key={item.id} className="hover:bg-[#182E25]/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#0F2019] border border-[#223C31] shrink-0">
                            <DishImage src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <span className="font-semibold text-[#F4F2EC] block">{item.name}</span>
                            {offerBadge && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#D4A34F] mt-0.5">
                                <Sparkles className="w-2.5 h-2.5" /> {offerBadge}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#9CB3A6]">{item.categoryName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F2EC]">
                        {item.discountPercent > 0 ? (
                          <div>
                            <span className="text-[#D4A34F] font-bold">{symbol}{discountedPrice.toFixed(2)}</span>
                            <span className="block text-[10px] text-[#7C9487] line-through">
                              {symbol}{item.price.toFixed(2)}
                            </span>
                          </div>
                        ) : (
                          <span>{symbol}{item.price.toFixed(2)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#C5D5CD]">{item.stockQuantity}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleDish(item.id, item.isAvailable)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                            item.isAvailable ? 'bg-emerald-600/20 text-emerald-300' : 'bg-rose-600/20 text-rose-300'
                          }`}
                        >
                          {item.isAvailable ? 'Available' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOfferDish(item);
                              setEditingOfferDiscount(String(item.discountPercent || 0));
                              setEditingOfferLabel(item.offerLabel || '');
                            }}
                            aria-label={`Set discount offer for ${item.name}`}
                            className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#D4A34F] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Percent className="w-3 h-3" /> Offer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPhotoDish(item);
                              setEditingPhotoUrl(item.imageUrl || '');
                            }}
                            aria-label={`Change photo for ${item.name}`}
                            className="px-2.5 py-1 rounded border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#C5D5CD] hover:text-[#D4A34F] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <ImagePlus className="w-3 h-3" /> Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDish(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="text-[#7C9487] hover:text-rose-400 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'banners' && (
        <HeroSlidesManager
          slides={settings?.heroSlides || []}
          menuItems={menuItems}
          currencySymbol={symbol}
          onSave={handleSaveHeroSlides}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      {tab === 'customers' && (
        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#223C31] text-[#9CB3A6] bg-[#0F2019]">
              <tr>
                <th className="py-3 px-4">Guest Name</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4 text-right">Points</th>
                <th className="py-3 px-4 text-right">Orders</th>
                <th className="py-3 px-4 text-right">Lifetime Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#223C31]">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#182E25]/50 transition-colors">
                  <td className="py-3 px-4 font-semibold text-[#F4F2EC]">{c.name}</td>
                  <td className="py-3 px-4 text-[#9CB3A6]">{c.phone} {c.email ? `· ${c.email}` : ''}</td>
                  <td className="py-3 px-4 text-[#D4A34F] font-semibold">{c.membershipTier}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F2EC]">{c.totalPoints}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#C5D5CD]">{c.totalOrders}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F2EC]">
                    {symbol}{c.lifetimeSpend.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'staff' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddStaff}
            className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label htmlFor="st-name" className="block text-xs text-[#9CB3A6] mb-1">Full Name</label>
              <input
                id="st-name"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <div>
              <label htmlFor="st-email" className="block text-xs text-[#9CB3A6] mb-1">Work Email</label>
              <input
                id="st-email"
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <div>
              <label htmlFor="st-role" className="block text-xs text-[#9CB3A6] mb-1">Role</label>
              <select
                id="st-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              >
                <option value="manager">Manager</option>
                <option value="kitchen">Kitchen Staff</option>
                <option value="waiter">Waiter</option>
                <option value="delivery">Delivery Courier</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-zone" className="block text-xs text-[#9CB3A6] mb-1">Assigned Zone</label>
              <input
                id="st-zone"
                value={staffZone}
                onChange={(e) => setStaffZone(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="submit"
              className="py-2 px-4 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors"
            >
              Add Staff
            </motion.button>
          </form>

          <div className="bg-[#13251E] border border-[#223C31] rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#223C31] text-[#9CB3A6] bg-[#0F2019]">
                <tr>
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Zone</th>
                  <th className="py-3 px-4 text-right">Orders Handled</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223C31]">
                {staffList.map((s) => (
                  <tr key={s.id} className="hover:bg-[#182E25]/50 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-semibold text-[#F4F2EC] block">{s.name}</span>
                      <span className="text-[#7C9487]">{s.email}</span>
                    </td>
                    <td className="py-3 px-4 uppercase text-[#D4A34F] font-semibold">{s.role}</td>
                    <td className="py-3 px-4 text-[#C5D5CD]">{s.assignedZone || 'General'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#F4F2EC]">{s.ordersHandled}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(s.id)}
                        aria-label={`Remove ${s.name}`}
                        className="text-[#7C9487] hover:text-rose-400 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'promos' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreatePromo}
            className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label htmlFor="pr-code" className="block text-xs text-[#9CB3A6] mb-1">Promo Code</label>
              <input
                id="pr-code"
                required
                placeholder="FIRE25"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC] font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="pr-title" className="block text-xs text-[#9CB3A6] mb-1">Campaign Title</label>
              <input
                id="pr-title"
                required
                placeholder="25% Off Chef Hearth Combos"
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                aria-label="Discount percent"
                value={promoVal}
                onChange={(e) => setPromoVal(e.target.value)}
                className="w-20 rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC] font-mono"
              />
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="submit"
                className="flex-1 py-2 px-3 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors whitespace-nowrap"
              >
                Add Promo
              </motion.button>
            </div>
          </form>

          {promotions.length === 0 ? (
            <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-[#F4F2EC]">No active promotions</p>
              <p className="text-xs text-[#9CB3A6] mt-1">
                Use the form above to add a new promo code whenever you want.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {promotions.map((p) => (
                <div key={p.id} className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-sm font-bold text-[#D4A34F]">{p.code}</span>
                        <p className="text-[11px] font-mono text-[#9CB3A6] mt-0.5 tabular-nums">
                          {p.discountType === 'percent'
                            ? `${p.discountValue}% off`
                            : `${symbol}${p.discountValue.toFixed(2)} off`}
                          {p.minOrderAmount > 0 ? ` · Min ${symbol}${p.minOrderAmount.toFixed(2)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingPromoId === p.id}
                        onClick={() => handleDeletePromo(p.id, p.code)}
                        aria-label={`Delete promotion ${p.code}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#223C31] text-xs font-medium text-[#9CB3A6] hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 disabled:opacity-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{deletingPromoId === p.id ? 'Deleting...' : 'Delete'}</span>
                      </button>
                    </div>
                    <h3 className="text-sm font-semibold text-[#F4F2EC] pt-1">{p.title}</h3>
                    <p className="text-xs text-[#9CB3A6]">{p.description}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveLoyaltyRules}
            className="bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#223C31]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F4F2EC] inline-flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#D4A34F]" />
                  Loyalty Points Rate & Restaurant Offer Settings
                </h2>
                <p className="text-xs text-[#9CB3A6] mt-1">
                  Customize how many reward points customers earn per {symbol}1 spent and how points convert to order credit.
                </p>
              </div>
              <div className="bg-[#0F2019] border border-[#223C31] rounded-xl px-4 py-2 text-right shrink-0">
                <p className="text-[11px] text-[#9CB3A6]">Current Storefront Offer</p>
                <p className="text-sm font-mono font-bold text-[#D4A34F] tabular-nums">
                  {settings?.pointsPerDollar ?? 10} pts / {symbol}1
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label htmlFor="dash-pts-per-dollar" className="block text-xs font-semibold text-[#E8EFEA] mb-1.5">
                    Points Awarded Per {symbol}1 Spent
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="dash-pts-per-dollar"
                      type="number"
                      min="0"
                      max="10000"
                      step="1"
                      required
                      value={loyaltyPtsPerDollar}
                      onChange={(e) => setLoyaltyPtsPerDollar(e.target.value)}
                      className="w-28 rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm font-mono font-bold text-[#F4F2EC]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[1, 5, 10, 15, 20].map((preset) => {
                        const active = Number(loyaltyPtsPerDollar) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setLoyaltyPtsPerDollar(String(preset))}
                            className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                              active
                                ? 'bg-[#D4A34F] border-[#D4A34F] text-[#0D1B16]'
                                : 'bg-[#0F2019] border-[#223C31] text-[#9CB3A6] hover:text-[#F4F2EC] hover:border-[#375C4C]'
                            }`}
                          >
                            {preset} {preset === 1 ? 'pt' : 'pts'}/{symbol}1
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#9CB3A6] mt-1.5">
                    Set to 5 pts/{symbol}1, 10 pts/{symbol}1, or any custom rate for your restaurant. Set 0 to pause earning.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label htmlFor="dash-pt-value-cents" className="block text-xs text-[#9CB3A6] mb-1">
                      Value per Point (poisha)
                    </label>
                    <input
                      id="dash-pt-value-cents"
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      required
                      value={loyaltyPointValueCents}
                      onChange={(e) => setLoyaltyPointValueCents(e.target.value)}
                      className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dash-min-redeem" className="block text-xs text-[#9CB3A6] mb-1">
                      Min Points to Redeem
                    </label>
                    <input
                      id="dash-min-redeem"
                      type="number"
                      min="1"
                      max="100000"
                      step="1"
                      required
                      value={loyaltyMinRedeem}
                      onChange={(e) => setLoyaltyMinRedeem(e.target.value)}
                      className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dash-max-redeem-pct" className="block text-xs text-[#9CB3A6] mb-1">
                      Max Order Credit (%)
                    </label>
                    <input
                      id="dash-max-redeem-pct"
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      required
                      value={loyaltyMaxRedeemPct}
                      onChange={(e) => setLoyaltyMaxRedeemPct(e.target.value)}
                      className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#0F2019] border border-[#223C31] rounded-2xl p-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#D4A34F]">
                  Live Offer Preview
                </p>
                {(() => {
                  const previewRate = Math.max(0, Math.round(Number(loyaltyPtsPerDollar) || 0));
                  const previewValCents = Math.max(1, Math.round(Number(loyaltyPointValueCents) || 1));
                  const earnedOn20 = previewRate * 20;
                  const creditValueOn20 = (earnedOn20 * previewValCents) / 100;
                  const hundredPtsCredit = (100 * previewValCents) / 100;
                  return (
                    <div className="space-y-2.5 text-xs text-[#C5D5CD]">
                      <div className="flex items-center justify-between py-1.5 border-b border-[#223C31]">
                        <span>Earning Rate</span>
                        <span className="font-mono font-bold text-[#F4F2EC] tabular-nums">
                          {previewRate} {previewRate === 1 ? 'pt' : 'pts'} per {symbol}1
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-[#223C31]">
                        <span>Customer spends {symbol}20.00</span>
                        <span className="font-mono font-bold text-emerald-400 tabular-nums">
                          +{earnedOn20} pts ({symbol}{creditValueOn20.toFixed(2)} value)
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-[#223C31]">
                        <span>Redemption Conversion</span>
                        <span className="font-mono text-[#F4F2EC] tabular-nums">
                          100 pts = {symbol}{hundredPtsCredit.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span>Checkout Rules</span>
                        <span className="font-mono text-[#9CB3A6] tabular-nums">
                          Min {Math.max(1, Math.round(Number(loyaltyMinRedeem) || 100))} pts · Max {Math.min(100, Math.max(0, Math.round(Number(loyaltyMaxRedeemPct) || 0)))}% off
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#223C31]">
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="submit"
                disabled={savingLoyalty}
                className="px-6 py-2.5 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold transition-colors disabled:opacity-60"
              >
                {savingLoyalty ? 'Saving Loyalty Rules...' : 'Save Loyalty Rules'}
              </motion.button>
            </div>
          </form>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-[#13251E] border border-[#223C31] rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#223C31] text-[#9CB3A6] bg-[#0F2019]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#223C31]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono text-[#9CB3A6]">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-[#E8EFEA]">{log.actorEmail} ({log.actorRole})</td>
                  <td className="py-2.5 px-4 font-mono text-[#D4A34F]">{log.action}</td>
                  <td className="py-2.5 px-4 text-[#9CB3A6]">{log.entityType} #{log.entityId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <OrderReceiptModal
        order={receiptOrder}
        restaurant={restaurant}
        onClose={() => setReceiptOrder(null)}
        onDownload={(ord) => notify(`Receipt PDF downloaded for ${ord.orderNumber}`, 'success')}
      />

      {editingPhotoDish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08130F]/75 backdrop-blur-md"
          onClick={() => setEditingPhotoDish(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dish-photo-title"
            onSubmit={handleSaveDishPhoto}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#13251E] border border-[#223C31] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-dish-photo-title" className="text-base font-bold text-[#F4F2EC] font-display">
                  Update Dish Photo
                </h2>
                <p className="text-xs text-[#9CB3A6] mt-0.5">{editingPhotoDish.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPhotoDish(null)}
                aria-label="Close photo editor"
                className="p-1.5 rounded-lg text-[#9CB3A6] hover:text-[#F4F2EC] hover:bg-[#1B3329]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <DishPhotoPicker
              value={editingPhotoUrl}
              onChange={setEditingPhotoUrl}
              onError={(msg) => notify(msg, 'error')}
              dishName={editingPhotoDish.name}
              compact
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[#223C31]">
              <button
                type="button"
                onClick={() => setEditingPhotoDish(null)}
                className="px-4 py-2 rounded-xl border border-[#2A483C] text-xs font-semibold text-[#C5D5CD] hover:text-[#F4F2EC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDishPhoto}
                className="px-5 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold disabled:opacity-60"
              >
                {savingDishPhoto ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingOfferDish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08130F]/75 backdrop-blur-md"
          onClick={() => setEditingOfferDish(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dish-offer-title"
            onSubmit={handleSaveDishOffer}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#13251E] border border-[#223C31] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-dish-offer-title" className="text-base font-bold text-[#F4F2EC] font-display">
                  Product Discount & Campaign Badge
                </h2>
                <p className="text-xs text-[#9CB3A6] mt-0.5">{editingOfferDish.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOfferDish(null)}
                aria-label="Close offer editor"
                className="p-1.5 rounded-lg text-[#9CB3A6] hover:text-[#F4F2EC] hover:bg-[#1B3329]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="modal-offer-pct" className="block text-xs text-[#9CB3A6] mb-1">
                  Discount Percent (0–90%)
                </label>
                <input
                  id="modal-offer-pct"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  required
                  value={editingOfferDiscount}
                  onChange={(e) => setEditingOfferDiscount(e.target.value)}
                  className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono font-bold text-[#F4F2EC]"
                />
              </div>
              <div className="rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 flex flex-col justify-center">
                <span className="text-[11px] text-[#7C9487]">Front Sale Price</span>
                <span className="text-sm font-mono font-bold text-[#D4A34F] tabular-nums">
                  {symbol}
                  {calculateDiscountedPrice(
                    editingOfferDish.price,
                    clampDiscountPercent(Number(editingOfferDiscount || 0))
                  ).toFixed(2)}
                  {clampDiscountPercent(Number(editingOfferDiscount || 0)) > 0 && (
                    <span className="ml-2 text-xs text-[#7C9487] line-through">
                      {symbol}{editingOfferDish.price.toFixed(2)}
                    </span>
                  )}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="modal-offer-label" className="block text-xs text-[#9CB3A6] mb-1">
                Campaign Name (shown on Menu & Storefront cards)
              </label>
              <input
                id="modal-offer-label"
                value={editingOfferLabel}
                onChange={(e) => setEditingOfferLabel(e.target.value)}
                placeholder="Mega Sale / Black Friday Sale"
                className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {OFFER_LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditingOfferLabel(preset)}
                    className={`px-2 py-0.5 rounded-md border text-[11px] transition-colors ${
                      editingOfferLabel === preset
                        ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2] font-semibold'
                        : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-between items-center gap-2 pt-2 border-t border-[#223C31]">
              <button
                type="button"
                onClick={() => {
                  setEditingOfferDiscount('0');
                  setEditingOfferLabel('');
                }}
                className="text-xs text-[#9CB3A6] hover:text-rose-300"
              >
                Clear Offer
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingOfferDish(null)}
                  className="px-4 py-2 rounded-xl border border-[#2A483C] text-xs font-semibold text-[#C5D5CD] hover:text-[#F4F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDishOffer}
                  className="px-5 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold disabled:opacity-60"
                >
                  {savingDishOffer ? 'Saving...' : 'Save Offer'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {editingDiscountOrder && (() => {
        const preview = recalculateOrderBillingDiscount({
          subtotal: editingDiscountOrder.subtotal,
          currentDiscountAmount: editingDiscountOrder.discountAmount,
          currentManualDiscountPercent: editingDiscountOrder.manualDiscountPercent ?? 0,
          loyaltyDiscount: editingDiscountOrder.loyaltyDiscount,
          orderType: editingDiscountOrder.orderType,
          deliveryFee: editingDiscountOrder.deliveryFee,
          tipAmount: editingDiscountOrder.tipAmount,
          taxRatePercent: settings?.taxRatePercent ?? 8.5,
          serviceChargePercent: settings?.serviceChargePercent ?? 5,
          nextManualDiscountPercent: Number(editingOrderDiscountPct || 0),
        });
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#08130F]/75 backdrop-blur-md"
            onClick={() => setEditingDiscountOrder(null)}
          >
            <form
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-order-discount-title"
              onSubmit={handleSaveOrderDiscount}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#13251E] border border-[#223C31] p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 id="edit-order-discount-title" className="text-base font-bold text-[#F4F2EC] font-display">
                    Billing-Time Offer Discount (%)
                  </h2>
                  <p className="text-xs text-[#9CB3A6] mt-0.5">
                    {editingDiscountOrder.orderNumber} · {editingDiscountOrder.customerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingDiscountOrder(null)}
                  aria-label="Close billing discount editor"
                  className="p-1.5 rounded-lg text-[#9CB3A6] hover:text-[#F4F2EC] hover:bg-[#1B3329]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="modal-bill-pct" className="block text-xs text-[#9CB3A6] mb-1">
                    Discount Percent (0–90%)
                  </label>
                  <input
                    id="modal-bill-pct"
                    type="number"
                    min="0"
                    max="90"
                    step="1"
                    required
                    value={editingOrderDiscountPct}
                    onChange={(e) => setEditingOrderDiscountPct(e.target.value)}
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono font-bold text-[#F4F2EC]"
                  />
                </div>
                <div className="rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 flex flex-col justify-center">
                  <span className="text-[11px] text-[#7C9487]">Updated Bill Total</span>
                  <span className="text-sm font-mono font-bold text-[#D4A34F] tabular-nums">
                    {symbol}{preview.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="modal-bill-label" className="block text-xs text-[#9CB3A6] mb-1">
                  Offer Label on Receipt / Invoice
                </label>
                <input
                  id="modal-bill-label"
                  value={editingOrderDiscountLabel}
                  onChange={(e) => setEditingOrderDiscountLabel(e.target.value)}
                  placeholder="Mega Sale / Black Friday Sale"
                  className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {OFFER_LABEL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditingOrderDiscountLabel(preset)}
                      className={`px-2 py-0.5 rounded-md border text-[11px] transition-colors ${
                        editingOrderDiscountLabel === preset
                          ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2] font-semibold'
                          : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#0F2019] border border-[#223C31] p-3 text-xs space-y-1 text-[#C5D5CD]">
                <div className="flex justify-between">
                  <span>Items Subtotal</span>
                  <span className="font-mono tabular-nums">{symbol}{preview.subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Manual Discount ({preview.nextManualDiscountPercent}%)</span>
                  <span className="font-mono tabular-nums">-{symbol}{preview.manualDiscountAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax & Service</span>
                  <span className="font-mono tabular-nums">
                    {symbol}{(preview.taxAmount + preview.serviceCharge).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-[#223C31] font-bold text-[#F4F2EC]">
                  <span>New Payable Total</span>
                  <span className="font-mono tabular-nums text-[#D4A34F]">{symbol}{preview.totalAmount.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#223C31]">
                <button
                  type="button"
                  onClick={() => setEditingDiscountOrder(null)}
                  className="px-4 py-2 rounded-xl border border-[#2A483C] text-xs font-semibold text-[#C5D5CD] hover:text-[#F4F2EC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOrderDiscount}
                  className="px-5 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-xs font-bold disabled:opacity-60"
                >
                  {savingOrderDiscount ? 'Applying...' : 'Apply Billing Discount'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}

export function AnalyticsReportsPage() {
  return <AnalyticsReportsView />;
}

export function RestaurantSettingsPage() {
  const { restaurant, settings, apiFetch, refreshBootstrap, notify } = useApp();

  const [name, setName] = useState(restaurant?.name || '');
  const [address, setAddress] = useState(restaurant?.address || '');
  const [phone, setPhone] = useState(restaurant?.phone || '');
  const [email, setEmail] = useState(restaurant?.email || '');
  const [openingHours, setOpeningHours] = useState(restaurant?.openingHours || '');
  const [currency, setCurrency] = useState(restaurant?.currency || 'BDT');
  const [currencySymbol, setCurrencySymbol] = useState(restaurant?.currencySymbol || '৳');

  const [taxRate, setTaxRate] = useState(String(settings?.taxRatePercent ?? 8.5));
  const [serviceRate, setServiceRate] = useState(String(settings?.serviceChargePercent ?? 5));
  const [deliveryFee, setDeliveryFee] = useState(String(settings?.baseDeliveryFee ?? 4.5));
  const [freeThreshold, setFreeThreshold] = useState(String(settings?.freeDeliveryThreshold ?? 45));
  const [pointsPerDollar, setPointsPerDollar] = useState(String(settings?.pointsPerDollar ?? 10));
  const [pointValueInCents, setPointValueInCents] = useState(String(settings?.pointValueInCents ?? 1));
  const [minRedeemPoints, setMinRedeemPoints] = useState(String(settings?.minRedeemPoints ?? 100));
  const [maxRedeemPercent, setMaxRedeemPercent] = useState(String(settings?.maxRedeemPercent ?? 50));
  const [announcement, setAnnouncement] = useState(settings?.announcementText || '');
  const [autoAccept, setAutoAccept] = useState(settings?.autoAcceptOrders || false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setName(restaurant.name || '');
    setAddress(restaurant.address || '');
    setPhone(restaurant.phone || '');
    setEmail(restaurant.email || '');
    setOpeningHours(restaurant.openingHours || '');
    setCurrency(restaurant.currency || 'BDT');
    setCurrencySymbol(restaurant.currencySymbol || '৳');
  }, [restaurant]);

  useEffect(() => {
    if (!settings) return;
    setTaxRate(String(settings.taxRatePercent ?? 8.5));
    setServiceRate(String(settings.serviceChargePercent ?? 5));
    setDeliveryFee(String(settings.baseDeliveryFee ?? 4.5));
    setFreeThreshold(String(settings.freeDeliveryThreshold ?? 45));
    setPointsPerDollar(String(settings.pointsPerDollar ?? 10));
    setPointValueInCents(String(settings.pointValueInCents ?? 1));
    setMinRedeemPoints(String(settings.minRedeemPoints ?? 100));
    setMaxRedeemPercent(String(settings.maxRedeemPercent ?? 50));
    setAnnouncement(settings.announcementText || '');
    setAutoAccept(Boolean(settings.autoAcceptOrders));
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          address,
          phone,
          email,
          openingHours,
          currency,
          currencySymbol,
          taxRatePercent: Number(taxRate),
          serviceChargePercent: Number(serviceRate),
          baseDeliveryFee: Number(deliveryFee),
          freeDeliveryThreshold: Number(freeThreshold),
          pointsPerDollar: Number(pointsPerDollar),
          pointValueInCents: Number(pointValueInCents),
          minRedeemPoints: Number(minRedeemPoints),
          maxRedeemPercent: Number(maxRedeemPercent),
          announcementText: announcement,
          autoAcceptOrders: autoAccept,
        }),
      });
      await refreshBootstrap();
      notify('Restaurant settings saved to PostgreSQL', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F4F2EC] inline-flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#D4A34F]" /> Restaurant Settings
        </h1>
        <p className="text-xs text-[#9CB3A6] mt-1">
          Configure restaurant profile, tax rates, delivery fees, loyalty earning rules, and store banners.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-[#13251E] border border-[#223C31] rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs text-[#9CB3A6] mb-1">Restaurant Name</label>
            <input
              id="set-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-hours" className="block text-xs text-[#9CB3A6] mb-1">Opening Hours</label>
            <input
              id="set-hours"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-addr" className="block text-xs text-[#9CB3A6] mb-1">Address</label>
            <input
              id="set-addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-phone" className="block text-xs text-[#9CB3A6] mb-1">Phone</label>
            <input
              id="set-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-email" className="block text-xs text-[#9CB3A6] mb-1">Email</label>
            <input
              id="set-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-[#223C31]">
          <div>
            <label htmlFor="set-tax" className="block text-xs text-[#9CB3A6] mb-1">Tax (%)</label>
            <input
              id="set-tax"
              type="number"
              step="0.1"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-srv" className="block text-xs text-[#9CB3A6] mb-1">Service (%)</label>
            <input
              id="set-srv"
              type="number"
              step="0.1"
              value={serviceRate}
              onChange={(e) => setServiceRate(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-del" className="block text-xs text-[#9CB3A6] mb-1">Base Delivery</label>
            <input
              id="set-del"
              type="number"
              step="0.5"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-free" className="block text-xs text-[#9CB3A6] mb-1">Free Deliv Min</label>
            <input
              id="set-free"
              type="number"
              step="1"
              value={freeThreshold}
              onChange={(e) => setFreeThreshold(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-pts" className="block text-xs text-[#9CB3A6] mb-1">Pts / {currencySymbol || '৳'}1</label>
            <input
              id="set-pts"
              type="number"
              value={pointsPerDollar}
              onChange={(e) => setPointsPerDollar(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 pt-2">
          <div>
            <label htmlFor="set-curr-code" className="block text-xs text-[#9CB3A6] mb-1">Currency Code</label>
            <input
              id="set-curr-code"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              placeholder="BDT"
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div>
            <label htmlFor="set-curr" className="block text-xs text-[#9CB3A6] mb-1">Currency Symbol</label>
            <input
              id="set-curr"
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              placeholder="৳"
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm font-mono text-[#F4F2EC]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="set-ann" className="block text-xs text-[#9CB3A6] mb-1">Top Storefront Announcement</label>
            <input
              id="set-ann"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-sm text-[#F4F2EC]"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#C5D5CD]">
          <input type="checkbox" checked={autoAccept} onChange={(e) => setAutoAccept(e.target.checked)} />
          Automatically confirm incoming orders before kitchen acceptance
        </label>

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16] text-sm font-bold transition-colors"
        >
          {saving ? 'Saving Settings...' : 'Save Restaurant Settings'}
        </motion.button>
      </form>
    </div>
  );
}
