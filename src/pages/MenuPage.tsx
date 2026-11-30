import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Search, Bell, QrCode, Lock, ShoppingBag, UtensilsCrossed, ArrowLeftRight, Tag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DishCard } from '../components/DishCard';
import { LIQUID_SNAPPY_SPRING, getStaggerDelay } from '../utils/motionPresets';

export function MenuPage() {
  const {
    categories,
    menuItems,
    restaurant,
    activeTableLock,
    setManualTable,
    tables,
    preferredOrderType,
    setPreferredOrderType,
    setSelectedDish,
    menuFocusDishId,
    setMenuFocusDishId,
    setCallWaiterOpen,
    cart,
    setCartOpen,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);

  useEffect(() => {
    if (!menuFocusDishId) return;
    const focusDish = menuItems.find((item) => item.id === menuFocusDishId);
    if (focusDish) {
      setSelectedCategory(focusDish.categorySlug || 'all');
      setSearchQuery('');
      setVegOnly(false);
      setOffersOnly(false);
    }
    setMenuFocusDishId(null);
  }, [menuFocusDishId, menuItems, setMenuFocusDishId]);

  const symbol = restaurant?.currencySymbol || '$';
  const offerCount = useMemo(
    () => menuItems.filter((item) => item.discountPercent > 0 || Boolean(item.offerLabel?.trim())).length,
    [menuItems]
  );

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (selectedCategory !== 'all' && item.categorySlug !== selectedCategory) return false;
      if (vegOnly && !item.isVegetarian) return false;
      if (offersOnly && item.discountPercent <= 0 && !item.offerLabel?.trim()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.name} ${item.description} ${item.categoryName} ${item.offerLabel || ''} ${item.ingredients.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menuItems, selectedCategory, vegOnly, offersOnly, searchQuery]);

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartSubtotal = cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      {/* QR Table Lock or Order Mode Toolbar — Liquid Glass */}
      <div className="liquid-glass rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {activeTableLock ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#9E2A2B]/10 text-[#9E2A2B] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#143326]">{activeTableLock.label}</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Lock className="w-3 h-3" /> QR Table Verified
                </span>
              </div>
              <p className="text-xs text-[#5A6860]">
                {activeTableLock.zone} · Orders go straight to the kitchen for {activeTableLock.tableNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setManualTable(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#C6923A]/60 bg-[#FDF7EA] hover:bg-[#9E2A2B] hover:border-[#9E2A2B] text-[#6E490A] hover:text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 sm:ml-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6923A]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>Order Pickup or Delivery Instead</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex p-1 bg-[#E5E8DF]/75 border border-white/80 rounded-2xl shadow-[inset_0_1px_2px_rgba(20,51,38,0.06)]">
              {(
                [
                  { id: 'delivery', label: 'Delivery' },
                  { id: 'takeaway', label: 'Takeaway' },
                  { id: 'dine_in', label: 'Dine-In Table' },
                ] as const
              ).map((mode) => {
                const active = preferredOrderType === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPreferredOrderType(mode.id)}
                    className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-[#143326]' : 'text-[#5A6860] hover:text-[#143326]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="menu-mode-glass"
                        transition={LIQUID_SNAPPY_SPRING}
                        className="absolute inset-0 rounded-xl liquid-glass-lens"
                      />
                    )}
                    <span className="relative z-10">{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {preferredOrderType === 'dine_in' && (
              <div className="flex items-center gap-2">
                <label htmlFor="quick-table-pick" className="text-xs font-semibold text-[#3B4E44]">
                  Table:
                </label>
                <select
                  id="quick-table-pick"
                  value=""
                  onChange={(e) => e.target.value && setManualTable(e.target.value)}
                  className="rounded-xl border border-[#E0E3D9] px-3 py-2 text-xs bg-white font-medium text-[#143326]"
                >
                  <option value="">Select Table...</option>
                  {tables.map((t) => (
                    <option key={t.id} value={t.tableNumber}>
                      {t.label} ({t.zone})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setCallWaiterOpen(true)}
            className="px-4 py-2.5 rounded-xl border border-[#D4D9CE] bg-white hover:bg-[#EFF1EB] text-[#143326] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Bell className="w-4 h-4 text-[#9E2A2B]" />
            <span>Call Waiter</span>
          </motion.button>

          {cartCount > 0 && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#143326] hover:bg-[#9E2A2B] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {cartCount} {cartCount === 1 ? 'Item' : 'Items'} · {symbol}{cartSubtotal.toFixed(2)}
              </span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Search & Dietary Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#7E8E85] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
          <input
            type="search"
            aria-label="Search dishes, ingredients, or categories"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Paneer, Biryani, Sourdough Pizza..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl liquid-glass text-sm text-[#143326] placeholder:text-[#7E8E85] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {offerCount > 0 && (
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => {
                const next = !offersOnly;
                setOffersOnly(next);
                if (next) {
                  setSelectedCategory('all');
                }
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                offersOnly
                  ? 'bg-[#9E2A2B] text-white shadow-xs'
                  : 'liquid-glass text-[#9E2A2B] hover:bg-white/95'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{offersOnly ? `Showing Sale Offers (${offerCount})` : `Sale Offers (${offerCount})`}</span>
            </motion.button>
          )}
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              vegOnly
                ? 'border border-emerald-700/40 bg-emerald-500/15 backdrop-blur-md text-emerald-900 shadow-xs'
                : 'liquid-glass text-[#3B4E44] hover:bg-white/95'
            }`}
          >
            {vegOnly ? 'Showing Vegetarian Only' : 'Filter: Vegetarian'}
          </motion.button>
        </div>
      </div>

      {/* Animated 10-Category Filter Tabs — Sliding Optical Glass Lens */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'text-white'
              : 'liquid-glass text-[#3B4E44] hover:bg-white/95'
          }`}
        >
          {selectedCategory === 'all' && (
            <motion.span
              layoutId="menu-cat-pill"
              transition={LIQUID_SNAPPY_SPRING}
              className="absolute inset-0 liquid-glass-lens-dark rounded-xl"
            />
          )}
          <span className="relative z-10">All Dishes ({menuItems.length})</span>
        </button>
        {categories.map((cat) => {
          const active = selectedCategory === cat.slug;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-white'
                  : 'liquid-glass text-[#3B4E44] hover:bg-white/95'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="menu-cat-pill"
                  transition={LIQUID_SNAPPY_SPRING}
                  className="absolute inset-0 liquid-glass-lens-dark rounded-xl"
                />
              )}
              <span className="relative z-10">{cat.name}</span>
            </button>
          );
        })}
      </div>

      {/* Menu Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E0E3D9] rounded-2xl py-16 px-6 text-center">
          <UtensilsCrossed className="w-10 h-10 text-[#C6CCC0] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#143326]">No dishes matched your filter</h2>
          <p className="text-sm text-[#5A6860] mt-1 mb-4">
            Try clearing your search or viewing all 10 culinary categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
              setVegOnly(false);
              setOffersOnly(false);
            }}
            className="px-4 py-2 rounded-xl bg-[#9E2A2B] text-white text-xs font-semibold hover:bg-[#822021]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item, idx) => (
            <DishCard
              key={item.id}
              dish={item}
              currencySymbol={symbol}
              initialDelay={getStaggerDelay(idx, 0.02, 0.12)}
              onSelect={setSelectedDish}
              variant="menu"
            />
          ))}
        </div>
      )}
    </div>
  );
}
