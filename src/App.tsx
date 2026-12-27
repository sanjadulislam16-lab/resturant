import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  ChefHat,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  Settings,
  ShoppingBag,
  Store,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppProvider, useApp, type AppRoute } from './context/AppContext';
import { DishModal } from './components/DishModal';
import { CartDrawer } from './components/CartDrawer';
import { CallWaiterModal } from './components/CallWaiterModal';
import { LiveOrderTrackerBar } from './components/LiveOrderTrackerBar';
import { HomePage, AboutPage, ContactPage } from './pages/LandingAndInfoPages';
import { MenuPage } from './pages/MenuPage';
import { CartPage, CheckoutPage, OrderConfirmationPage } from './pages/CheckoutAndConfirmation';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { CustomerLoginPage, CustomerAccountHub } from './pages/CustomerAccountPages';
import { OpsLoginPage } from './pages/OpsLoginPage';
import { KitchenDashboard } from './pages/KitchenDashboard';
import { FloorManagementPage } from './pages/FloorManagementPage';
import { StaffDashboard } from './pages/StaffDashboard';
import {
  AdminDashboardPage,
  AnalyticsReportsPage,
  RestaurantSettingsPage,
} from './pages/AdminConsolePages';

import {
  LIQUID_PAGE_VARIANTS,
  LIQUID_SNAPPY_SPRING,
  LIQUID_SPRING,
} from './utils/motionPresets';

const OPS_ROUTES = new Set<AppRoute>(['admin', 'kitchen', 'staff', 'floor', 'analytics', 'settings']);
const OPS_ROLES = new Set(['super_admin', 'owner', 'manager', 'kitchen', 'waiter', 'delivery']);

const HOLD_OPEN_OPS_MS = 3000;

function CustomerShell() {
  const {
    route,
    navigate,
    cart,
    cartPulseKey,
    setCartOpen,
    user,
    restaurant,
    loading,
    bootstrapError,
    refreshBootstrap,
    unreadOrderAlertCount,
    soundEnabled,
    toggleSound,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const holdTriggeredRef = useRef(false);

  const clearHoldTimers = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearHoldTimers();
  }, [clearHoldTimers]);

  const startBrandHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearHoldTimers();
    holdTriggeredRef.current = false;
    const startedAt = Date.now();

    holdIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setHoldProgress(Math.min(100, (elapsed / HOLD_OPEN_OPS_MS) * 100));
    }, 50);

    holdTimerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true;
      clearHoldTimers();
      setHoldProgress(0);
      navigate(user && OPS_ROLES.has(user.roleName) ? 'admin' : 'ops-login');
    }, HOLD_OPEN_OPS_MS);
  };

  const cancelBrandHold = () => {
    clearHoldTimers();
    setHoldProgress(0);
  };

  const handleBrandClick = () => {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }
    navigate('home');
  };

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col liquid-canvas-light text-[#143326]">
      {/* Strict 3-Zone Top Bar Contract — iOS Liquid Glass Bar */}
      <header className="sticky top-0 z-40 liquid-glass-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Single-element brand wordmark (tap for Home, hold 3s for Staff Portal) */}
          <button
            type="button"
            onPointerDown={startBrandHold}
            onPointerUp={cancelBrandHold}
            onPointerLeave={cancelBrandHold}
            onPointerCancel={cancelBrandHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={handleBrandClick}
            className="relative py-1 text-lg sm:text-xl font-bold tracking-tight text-[#143326] truncate max-w-[180px] sm:max-w-[260px] md:max-w-none min-w-0 font-display select-none touch-none"
          >
            {restaurant?.name || 'The Sun Developer'}
            {holdProgress > 12 && (
              <span
                aria-hidden="true"
                style={{ width: `${holdProgress}%` }}
                className="absolute left-0 bottom-0 h-0.5 rounded-full bg-[#C6923A] transition-[width] duration-75"
              />
            )}
          </button>

          {/* Zone 2: Concise single-line nav links with sliding Liquid Glass optical lens */}
          <nav
            className="hidden md:flex items-center gap-1.5 px-1.5 py-1 rounded-2xl bg-white/55 border border-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] text-sm font-medium text-[#3B4E44]"
            aria-label="Main navigation"
          >
            {(
              [
                {
                  id: 'menu' as AppRoute,
                  label: 'Menu',
                  active: route === 'menu',
                },
                {
                  id: 'track' as AppRoute,
                  label: 'Track Order',
                  active: route === 'track',
                  badge: unreadOrderAlertCount,
                },
                {
                  id: 'rewards' as AppRoute,
                  label: 'Rewards',
                  active: route === 'rewards',
                },
                {
                  id: (user ? 'profile' : 'login') as AppRoute,
                  label: user ? 'Account' : 'Sign In',
                  active: route === 'profile' || route === 'history' || route === 'login',
                },
              ]
            ).map((navItem) => (
              <button
                key={navItem.id}
                type="button"
                onClick={() => navigate(navItem.id)}
                aria-label={
                  navItem.badge && navItem.badge > 0
                    ? `${navItem.label} (${navItem.badge} live updates)`
                    : navItem.label
                }
                className={`relative px-3.5 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  navItem.active ? 'text-[#143326] font-semibold' : 'hover:text-[#143326]'
                }`}
              >
                {navItem.active && (
                  <motion.span
                    layoutId="top-nav-glass"
                    transition={LIQUID_SNAPPY_SPRING}
                    className="absolute inset-0 rounded-xl liquid-glass-lens"
                  />
                )}
                <span className="relative z-10">{navItem.label}</span>
                {navItem.badge !== undefined && navItem.badge > 0 && (
                  <span className="relative z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#9E2A2B] text-white text-[10px] font-mono font-bold leading-none tabular-nums shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F6DFB2]" aria-hidden="true" />
                    {navItem.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: Sound toggle + primary Cart action + mobile menu trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              aria-pressed={soundEnabled}
              title={soundEnabled ? 'Electric sounds ON (click to mute)' : 'Electric sounds muted (click to enable)'}
              className={`p-2 rounded-xl border transition-colors shrink-0 ${
                soundEnabled
                  ? 'liquid-glass text-[#143326] border-white/80 hover:border-[#C6923A]/60'
                  : 'bg-white/45 border-[#D8DACE] text-[#7E8E85] hover:text-[#143326]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#C6923A]" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </motion.button>
            <motion.button
              key={cartPulseKey}
              initial={cartPulseKey > 0 ? { scale: 1.15 } : false}
              animate={{ scale: 1 }}
              transition={LIQUID_SNAPPY_SPRING}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => setCartOpen(true)}
              className="liquid-specular-sweep px-4 py-2 rounded-xl liquid-glass-lens-dark hover:brightness-110 text-[#F8F7F3] text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4 text-[#D4A34F]" />
              <span>Cart ({cartCount})</span>
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={
                unreadOrderAlertCount > 0
                  ? `Toggle mobile navigation (${unreadOrderAlertCount} live updates)`
                  : 'Toggle mobile navigation'
              }
              className="relative md:hidden p-2 rounded-xl liquid-glass text-[#143326]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
              {unreadOrderAlertCount > 0 && !mobileMenuOpen && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#9E2A2B] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                  {unreadOrderAlertCount}
                </span>
              )}
            </motion.button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
              transition={LIQUID_SNAPPY_SPRING}
              className="md:hidden border-t border-white/60 bg-[#FCFAF5]/85 backdrop-blur-2xl px-4 py-3 grid grid-cols-2 gap-2 text-sm font-medium shadow-lg"
            >
              {(
                [
                  { id: 'menu', label: 'Menu' },
                  { id: 'track', label: 'Track Order' },
                  { id: 'rewards', label: 'Rewards' },
                  { id: user ? 'profile' : 'login', label: user ? 'Account' : 'Sign In' },
                  { id: 'about', label: 'About Us' },
                  { id: 'contact', label: 'Contact' },
                ] as Array<{ id: AppRoute; label: string }>
              ).map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => {
                    navigate(link.id);
                    setMobileMenuOpen(false);
                  }}
                  className="text-left px-3 py-2.5 rounded-lg hover:bg-[#EFF1EB] text-[#143326] flex items-center justify-between gap-2"
                >
                  <span>{link.label}</span>
                  {link.id === 'track' && unreadOrderAlertCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#9E2A2B] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                      {unreadOrderAlertCount}
                    </span>
                  )}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <LiveOrderTrackerBar />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-7xl mx-auto px-4 py-20 text-center text-sm text-[#5A6860]">
            Loading {restaurant?.name || 'The Sun Developer'}...
          </div>
        ) : bootstrapError && !restaurant ? (
          <div className="max-w-lg mx-auto px-4 py-16">
            <div className="bg-white border border-[#E0E3D9] rounded-2xl p-6 text-center space-y-4 shadow-sm">
              <h1 className="font-display text-xl font-bold text-[#143326]">
                Database Connection Unavailable
              </h1>
              <p className="text-xs sm:text-sm text-[#4F6358] leading-relaxed">
                {bootstrapError}
              </p>
              <button
                type="button"
                onClick={() => refreshBootstrap()}
                className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] text-white text-xs font-semibold transition-colors"
              >
                Retry Connection
              </button>
            </div>
          </div>
        ) : (
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={route}
              variants={LIQUID_PAGE_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {route === 'home' && <HomePage />}
              {route === 'about' && <AboutPage />}
              {route === 'menu' && <MenuPage />}
              {route === 'cart' && <CartPage />}
              {route === 'checkout' && <CheckoutPage />}
              {route === 'confirmation' && <OrderConfirmationPage />}
              {route === 'track' && <OrderTrackingPage />}
              {route === 'login' && <CustomerLoginPage />}
              {route === 'profile' && <CustomerAccountHub activeTab="profile" />}
              {route === 'history' && <CustomerAccountHub activeTab="history" />}
              {route === 'rewards' && <CustomerAccountHub activeTab="rewards" />}
              {route === 'contact' && <ContactPage />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="border-t border-white/75 bg-white/65 backdrop-blur-xl py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#5A6860]">
          <div>
            <p className="font-bold text-base text-[#143326] font-display">{restaurant?.name || 'The Sun Developer'}</p>
            <p className="mt-1">
              {restaurant?.address || '418 Mercer Street, NY'} · {restaurant?.openingHours || 'Daily 08:00 AM – 11:30 PM'}
            </p>
          </div>
          <div className="flex flex-wrap gap-5 font-medium text-[#2A3F35]">
            <button type="button" onClick={() => navigate('about')} className="hover:text-[#9E2A2B] transition-colors">
              About Us
            </button>
            <button type="button" onClick={() => navigate('menu')} className="hover:text-[#9E2A2B] transition-colors">
              Digital Menu
            </button>
            <button type="button" onClick={() => navigate('history')} className="hover:text-[#9E2A2B] transition-colors">
              Order History
            </button>
            <button type="button" onClick={() => navigate('contact')} className="hover:text-[#9E2A2B] transition-colors">
              Contact & Spice Quiz
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function OpsConsoleShell() {
  const {
    route,
    navigate,
    user,
    logout,
    wsConnected,
    restaurant,
    orderStageAlerts,
    unreadOrderAlertCount,
    unreadOpsReadyCount,
    markOrderAlertsAsRead,
    soundEnabled,
    toggleSound,
  } = useApp();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!alertsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (alertsPopoverRef.current && !alertsPopoverRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAlertsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [alertsOpen]);

  if (!user || !OPS_ROLES.has(user.roleName)) {
    return <OpsLoginPage />;
  }

  const navItems: Array<{
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    { id: 'admin', label: 'Admin Dashboard', icon: LayoutDashboard },
    { id: 'kitchen', label: 'Kitchen KDS', icon: ChefHat, badgeCount: route !== 'kitchen' ? unreadOrderAlertCount : 0 },
    { id: 'floor', label: 'Floor & QR Map', icon: LayoutGrid },
    { id: 'staff', label: 'Staff & Dispatch', icon: Users, badgeCount: route !== 'staff' ? unreadOpsReadyCount : 0 },
    { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen liquid-canvas-dark text-[#EEF2EF] flex flex-col lg:flex-row">
      {/* Sidebar — Smoked Optical Crystal */}
      <aside className="w-full lg:w-64 bg-[#10221B]/82 backdrop-blur-2xl border-b lg:border-b-0 lg:border-r border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div ref={alertsPopoverRef} className="relative flex items-center justify-between gap-2 px-2">
            <div>
              <span className="text-lg font-bold tracking-tight text-[#F8F7F3] font-display block">
                {restaurant?.name || 'The Sun Developer'}
              </span>
              <span className="text-[11px] text-[#D4A34F] font-medium capitalize">
                {user.roleName.replace('_', ' ')} Console
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                aria-pressed={soundEnabled}
                title={soundEnabled ? 'Sound alerts ON (click to mute)' : 'Sound alerts muted (click to enable)'}
                className={`p-1.5 rounded-lg border backdrop-blur-md transition-colors ${
                  soundEnabled
                    ? 'border-white/15 bg-white/8 text-[#D4A34F] hover:border-[#D4A34F]/55'
                    : 'border-white/10 bg-white/4 text-[#7E9288] hover:text-[#CDE0D6]'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                aria-label={
                  unreadOrderAlertCount > 0
                    ? `KDS notifications (${unreadOrderAlertCount} unread)`
                    : 'KDS notifications'
                }
                aria-expanded={alertsOpen}
                className="relative p-1.5 rounded-lg border border-white/15 bg-white/8 backdrop-blur-md hover:border-[#D4A34F]/55 text-[#CDE0D6] transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadOrderAlertCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D4A34F] text-[#0D1B16] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadOrderAlertCount}
                  </span>
                )}
              </motion.button>
              <span
                title={wsConnected ? 'Real-time WebSocket synced' : 'Auto-polling live sync active'}
                className={`text-[10px] font-mono px-2 py-0.5 rounded border backdrop-blur-md ${
                  wsConnected
                    ? 'border-emerald-400/35 bg-emerald-400/12 text-emerald-300'
                    : 'border-[#D4A34F]/35 bg-[#D4A34F]/12 text-[#F6DFB2]'
                }`}
              >
                {wsConnected ? 'Live' : 'Auto Sync'}
              </span>
            </div>

            <AnimatePresence>
              {alertsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.96, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, scale: 0.96, filter: 'blur(4px)' }}
                  transition={LIQUID_SNAPPY_SPRING}
                  className="absolute left-0 right-0 lg:left-2 lg:w-72 top-full mt-2 z-50 rounded-2xl liquid-glass-dark p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-[#223C31] pb-2">
                    <span className="text-xs font-bold text-[#F4F2EC]">KDS Stage Updates</span>
                    {unreadOrderAlertCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markOrderAlertsAsRead()}
                        className="text-[11px] font-semibold text-[#D4A34F] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {orderStageAlerts.length === 0 ? (
                    <p className="text-[11px] text-[#7C9487] py-4 text-center">
                      Live KDS stage transitions will appear here.
                    </p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto space-y-1.5">
                      {orderStageAlerts.slice(0, 8).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            markOrderAlertsAsRead({ orderId: a.orderId });
                            setAlertsOpen(false);
                            navigate(
                              a.newStatus === 'food_ready' || a.newStatus === 'ready_for_handoff'
                                ? 'staff'
                                : 'kitchen'
                            );
                          }}
                          className={`w-full text-left p-2 rounded-lg border transition-colors ${
                            a.read
                              ? 'border-[#1E352B] bg-[#13251E]/60 text-[#9CB3A6]'
                              : 'border-[#D4A34F]/40 bg-[#182E25] text-[#F4F2EC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                            <span className="truncate">{a.orderNumber} · {a.stageLabel}</span>
                            {!a.read && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#D4A34F] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] opacity-75 truncate mt-0.5">{a.subtitle}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0" aria-label="Operations navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'kitchen' || item.id === 'staff') {
                      markOrderAlertsAsRead();
                    }
                    navigate(item.id);
                  }}
                  className={`relative flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#0D1B16]'
                      : 'text-[#A3B8AE] hover:text-[#F8F7F3] hover:bg-white/6'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ops-nav-glass"
                      transition={LIQUID_SPRING}
                      className="absolute inset-0 rounded-xl bg-gradient-to-b from-[#E5B869] to-[#C8943A] shadow-[0_6px_18px_-4px_rgba(212,163,79,0.45),inset_0_1px_0_rgba(255,255,255,0.6)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {(item.badgeCount ?? 0) > 0 && (
                    <span
                      className={`relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none tabular-nums ${
                        active
                          ? 'bg-[#0D1B16] text-[#D4A34F]'
                          : 'bg-[#D4A34F] text-[#0D1B16]'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 pt-4 border-t border-[#223C31]">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#CDE0D6] hover:bg-[#1B332A]"
          >
            <Store className="w-4 h-4 text-[#D4A34F]" />
            <span>Customer Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('ops-login');
            }}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#9AB0A6] hover:text-rose-300 hover:bg-[#1B332A]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out ({user.name})</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
        <div className="max-w-7xl mx-auto">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={route}
              variants={LIQUID_PAGE_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {route === 'admin' && <AdminDashboardPage />}
              {route === 'kitchen' && <KitchenDashboard />}
              {route === 'floor' && <FloorManagementPage />}
              {route === 'staff' && <StaffDashboard />}
              {route === 'analytics' && <AnalyticsReportsPage />}
              {route === 'settings' && <RestaurantSettingsPage />}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function AppShell() {
  const { route } = useApp();
  const isOps = OPS_ROUTES.has(route) || route === 'ops-login';

  return (
    <>
      {route === 'ops-login' ? (
        <AnimatePresence mode="wait">
          <motion.div
            key="ops-login"
            variants={LIQUID_PAGE_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <OpsLoginPage />
          </motion.div>
        </AnimatePresence>
      ) : isOps ? (
        <OpsConsoleShell />
      ) : (
        <CustomerShell />
      )}
      <DishModal />
      <CartDrawer />
      <CallWaiterModal />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppShell />
      </AppProvider>
    </MotionConfig>
  );
}
