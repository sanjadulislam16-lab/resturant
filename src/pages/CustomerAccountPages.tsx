import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Check, Copy, Download, Gift, LogOut, MapPin, Plus, ShoppingBag, TrendingUp, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import type { CustomerProfile, OrderData } from '../types';
import { downloadOrderInvoicePdf } from '../utils/pdfExport';
import {
  LOYALTY_MILESTONE_TIERS,
  estimatePointsForSpend,
  getFutureRewardsProgress,
  getMilestoneProgress,
} from '../utils/loyaltyMath';
import { applyOrderWsEvent } from '../utils/orderNotifications';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { LIQUID_SNAPPY_SPRING, LIQUID_SPRING } from '../utils/motionPresets';

export function CustomerLoginPage() {
  const { loginWithEmail, registerWithEmail, loginWithGoogle, navigate, notify } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('guest@saffronember.com');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('SaffronDemo2026!');
  const [referralCode, setReferralCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        notify('Welcome back!', 'success');
      } else {
        await registerWithEmail({ name, email, phone, password, referralCode });
        notify('Account created with welcome loyalty bonus!', 'success');
      }
      navigate('profile');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await loginWithGoogle();
      notify('Signed in with Google', 'success');
      navigate('profile');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Google sign-in cancelled or failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
        transition={LIQUID_SPRING}
        className="liquid-glass-elevated rounded-3xl p-6 sm:p-8 space-y-6"
      >
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9E2A2B] mb-1">
            The Sun Developer Loyalty Club
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#143326]">
            {mode === 'login' ? 'Guest Sign In' : 'Create Guest Account'}
          </h1>
          <p className="text-sm text-[#4F6358] mt-1">
            Access your saved addresses, order history, and The Sun Developer Rewards.
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full py-3 px-4 rounded-xl border border-[#D3D9CC] bg-[#F8F7F3] hover:bg-[#EFECE4] text-[#143326] text-sm font-semibold transition-colors"
        >
          Continue with Google
        </motion.button>

        <div className="relative text-center">
          <div className="border-t border-[#E0E3D9]" />
          <span className="bg-white px-3 text-xs text-[#64746B] relative -top-2.5">or with email</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="cust-name" className="block text-xs font-semibold text-[#143326] mb-1">
                  Full Name
                </label>
                <input
                  id="cust-name"
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/60 px-3.5 py-2.5 text-sm text-[#143326] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                />
              </div>
              <div>
                <label htmlFor="cust-phone" className="block text-xs font-semibold text-[#143326] mb-1">
                  Phone Number
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/60 px-3.5 py-2.5 text-sm text-[#143326] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="cust-email" className="block text-xs font-semibold text-[#143326] mb-1">
              Email Address
            </label>
            <input
              id="cust-email"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/60 px-3.5 py-2.5 text-sm text-[#143326] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
            />
          </div>

          <div>
            <label htmlFor="cust-password" className="block text-xs font-semibold text-[#143326] mb-1">
              Password
            </label>
            <input
              id="cust-password"
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/60 px-3.5 py-2.5 text-sm text-[#143326] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="cust-ref" className="block text-xs font-semibold text-[#143326] mb-1">
                Referral Code (Optional · +200 bonus pts)
              </label>
              <input
                id="cust-ref"
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="NADIA-SE26"
                className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/60 px-3.5 py-2.5 text-sm font-mono uppercase text-[#143326] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
              />
            </div>
          )}

          <motion.button
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-[#9E2A2B] hover:bg-[#7D1E1F] text-white text-sm font-semibold transition-colors shadow-sm"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </motion.button>
        </form>

        <div className="text-center text-xs text-[#4F6358]">
          {mode === 'login' ? (
            <button type="button" onClick={() => setMode('register')} className="text-[#9E2A2B] font-semibold hover:underline">
              New guest? Create an account
            </button>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="text-[#9E2A2B] font-semibold hover:underline">
              Already have an account? Sign in
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export function CustomerAccountHub({ activeTab }: { activeTab: 'profile' | 'history' | 'rewards' }) {
  const {
    user,
    apiFetch,
    rewards,
    settings,
    navigate,
    logout,
    restaurant,
    notify,
    autoApplyMilestoneDiscount,
    setAutoApplyMilestoneDiscount,
    watchOrders,
    lastWsEvent,
  } = useApp();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'earned' | 'redeemed' | 'bonus'>('all');
  const [unlockedVouchers, setUnlockedVouchers] = useState<string[]>([]);

  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBirthday, setEditBirthday] = useState('');
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrCity, setNewAddrCity] = useState('New York, NY');

  const symbol = restaurant?.currencySymbol || '$';
  const pointsPerDollar = settings?.pointsPerDollar ?? 10;
  const pointValueInCents = settings?.pointValueInCents ?? 1;

  const loadAccount = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ profile: CustomerProfile; orders: OrderData[] }>('/api/customer/profile');
      setProfile(data.profile);
      setOrders(data.orders);
      watchOrders(data.orders);
      setEditName(data.profile.name);
      setEditPhone(data.profile.phone);
      setEditBirthday(data.profile.birthday || '');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, watchOrders]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    if (!lastWsEvent) return;
    setOrders((prev) => {
      const result = applyOrderWsEvent(prev, lastWsEvent, { allowCreatedInsert: false });
      return result.changed ? result.orders : prev;
    });
  }, [lastWsEvent]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/customer/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, phone: editPhone, birthday: editBirthday }),
      });
      notify('Profile updated', 'success');
      loadAccount();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: newAddrLabel,
          street: newAddrStreet,
          city: newAddrCity,
          zone: 'Central District',
        }),
      });
      setNewAddrStreet('');
      notify('Address saved', 'success');
      loadAccount();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not save address', 'error');
    }
  };

  const handleRedeem = async (rewardId: number) => {
    if (!user) {
      navigate('login');
      return;
    }
    try {
      const res = await apiFetch<{ voucherCode: string; remainingPoints: number }>(
        '/api/customer/rewards/redeem',
        { method: 'POST', body: JSON.stringify({ rewardId }) }
      );
      setUnlockedVouchers((prev) => (prev.includes(res.voucherCode) ? prev : [...prev, res.voucherCode]));
      notify(`Unlocked voucher ${res.voucherCode}! Apply it at checkout.`, 'success');
      loadAccount();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Redemption failed', 'error');
    }
  };

  const currentPoints = profile?.totalPoints ?? 0;
  const milestoneProgress = useMemo(() => getMilestoneProgress(currentPoints), [currentPoints]);
  const futureRewards = useMemo(
    () => getFutureRewardsProgress(currentPoints, rewards, pointsPerDollar),
    [currentPoints, rewards, pointsPerDollar]
  );
  const filteredLedger = useMemo(() => {
    const entries = profile?.pointsLedger ?? [];
    if (historyFilter === 'all') return entries;
    if (historyFilter === 'earned') return entries.filter((e) => e.type === 'earned' && e.pointsDelta > 0);
    if (historyFilter === 'redeemed') return entries.filter((e) => e.type === 'redeemed' || e.pointsDelta < 0);
    return entries.filter((e) => e.type === 'birthday_bonus' || e.type === 'referral_bonus');
  }, [profile?.pointsLedger, historyFilter]);

  const cashValue = (currentPoints * pointValueInCents) / 100;

  if (!user && activeTab !== 'rewards') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#143326]/10 text-[#143326] flex items-center justify-center mx-auto">
          <User className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#143326]">Sign in to view your account</h1>
        <p className="text-sm text-[#4F6358]">Manage your profile, saved addresses, and full order history.</p>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => navigate('login')}
          className="px-6 py-3 rounded-xl bg-[#9E2A2B] text-white text-sm font-semibold hover:bg-[#7D1E1F] transition-colors"
        >
          Sign In / Register
        </motion.button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#143326]/10 pb-4">
        <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 sm:pb-0">
          {(
            [
              { id: 'profile', label: 'Profile & Addresses' },
              { id: 'history', label: 'Order History' },
              { id: 'rewards', label: 'Rewards & Loyalty' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'text-white'
                  : 'liquid-glass text-[#4F6358] hover:text-[#143326] hover:bg-white/95'
              }`}
            >
              {activeTab === tab.id && (
                <motion.span
                  layoutId="account-tab-pill"
                  transition={LIQUID_SNAPPY_SPRING}
                  className="absolute inset-0 rounded-xl liquid-glass-lens-dark -z-0"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          ))}
        </div>

        {user && (
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('home');
            }}
            className="text-xs font-semibold text-[#4F6358] hover:text-[#9E2A2B] inline-flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign Out ({user.name})
          </button>
        )}
      </div>

      {loading && <p className="text-sm text-[#4F6358]">Loading account details...</p>}

      {activeTab === 'profile' && profile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={LIQUID_SPRING}
            className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-4"
          >
            <h1 className="font-display text-xl font-bold text-[#143326]">Guest Profile</h1>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-semibold text-[#143326] mb-1">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/50 px-3.5 py-2.5 text-sm text-[#143326]"
                />
              </div>
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-semibold text-[#143326] mb-1">
                  Phone Number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/50 px-3.5 py-2.5 text-sm text-[#143326]"
                />
              </div>
              <div>
                <label htmlFor="prof-bday" className="block text-xs font-semibold text-[#143326] mb-1">
                  Birthday (for annual bonus points)
                </label>
                <input
                  id="prof-bday"
                  type="date"
                  value={editBirthday}
                  onChange={(e) => setEditBirthday(e.target.value)}
                  className="w-full rounded-xl border border-[#D3D9CC] bg-[#F8F7F3]/50 px-3.5 py-2.5 text-sm text-[#143326]"
                />
              </div>
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] hover:bg-[#7D1E1F] text-white text-xs font-semibold transition-colors"
              >
                Save Changes
              </motion.button>
            </form>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...LIQUID_SPRING, delay: 0.05 }}
            className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-4"
          >
            <h2 className="font-display text-xl font-bold text-[#143326]">Saved Delivery Addresses</h2>
            <div className="space-y-2.5">
              {profile.addresses.map((addr) => (
                <div key={addr.id} className="p-3.5 rounded-xl border border-[#E0E3D9] bg-[#F8F7F3]/60 flex items-start gap-3 text-sm">
                  <MapPin className="w-4 h-4 text-[#9E2A2B] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#143326]">{addr.label} · {addr.zone}</p>
                    <p className="text-xs text-[#4F6358]">{addr.street} {addr.apartment || ''}, {addr.city}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddAddress} className="pt-4 border-t border-[#E0E3D9] space-y-3">
              <p className="text-xs font-semibold text-[#143326]">Add New Address</p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Label (Home)"
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  className="rounded-xl border border-[#D3D9CC] px-3 py-2 text-xs text-[#143326]"
                />
                <input
                  type="text"
                  required
                  placeholder="Street Address"
                  value={newAddrStreet}
                  onChange={(e) => setNewAddrStreet(e.target.value)}
                  className="col-span-2 rounded-xl border border-[#D3D9CC] px-3 py-2 text-xs text-[#143326]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={newAddrCity}
                  onChange={(e) => setNewAddrCity(e.target.value)}
                  className="flex-1 rounded-xl border border-[#D3D9CC] px-3 py-2 text-xs text-[#143326]"
                />
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#143326] hover:bg-[#1E4A38] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </motion.button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#143326]">Your Order History</h1>
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E0E3D9] rounded-2xl p-10 text-center text-sm text-[#4F6358]">
              You have not placed any orders yet.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord, idx) => (
                <motion.div
                  key={ord.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                  className="bg-white border border-[#E0E3D9] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm hover:border-[#C6923A] transition-colors"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4F6358] mb-1">
                      <span className="font-mono font-bold text-[#143326]">{ord.orderNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{ord.orderType.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(ord.createdAt).toLocaleDateString()}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-[#9E2A2B]">{ord.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-sm font-medium text-[#143326]">
                      {ord.items.map((i) => `${i.quantity}x ${i.foodName}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-[#143326] tabular-nums">
                      {symbol}{ord.totalAmount.toFixed(2)}
                    </span>
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => navigate('track', { trackToken: ord.trackingToken, orderNumber: ord.orderNumber })}
                      className="px-3.5 py-2 rounded-xl bg-[#143326] text-white text-xs font-semibold hover:bg-[#9E2A2B] transition-colors"
                    >
                      Track
                    </motion.button>
                    <button
                      type="button"
                      onClick={() => downloadOrderInvoicePdf(ord, restaurant)}
                      aria-label={`Download invoice for ${ord.orderNumber}`}
                      className="p-2 rounded-xl border border-[#E0E3D9] hover:bg-[#F2EFE9] text-[#143326] transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'rewards' && (
        <div className="space-y-6">
          {/* Loyalty Hero Summary — Smoked Emerald Liquid Glass */}
          <LiquidGlassCard
            variant="dark"
            hoverLift={false}
            className="text-[#F8F7F3] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs tracking-wider text-[#D4A34F] font-semibold inline-flex items-center gap-1.5">
                <Award className="w-4 h-4" /> The Sun Developer Loyalty & Points Tracker
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-balance">
                {user && profile
                  ? `${currentPoints.toLocaleString()} Points · ${milestoneProgress.currentTier.name} Member`
                  : `Earn ${pointsPerDollar} Points Per ${symbol}1 Spent`}
              </h1>
              <p className="text-sm text-[#D1DCD5] leading-relaxed">
                {user
                  ? `Signed in as ${user.email}. Every purchase automatically adds ${pointsPerDollar} pts per ${symbol}1 toward threshold discounts and reward vouchers.`
                  : 'Sign in with your Gmail or Email account so every order adds points to your balance and automatically unlocks 5%–15% milestone discounts.'}
              </p>
            </div>

            {user ? (
              profile?.referralCode && (
                <div className="bg-[#0D1B16] border border-[#223C31] rounded-2xl p-4 flex items-center gap-3 shrink-0">
                  <div>
                    <span className="text-xs text-[#9CB3A6] block">Your Referral Code</span>
                    <span className="font-mono font-bold text-[#D4A34F] text-sm tabular-nums">
                      {profile.referralCode}
                    </span>
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(profile.referralCode || '');
                      notify('Referral code copied!', 'success');
                    }}
                    aria-label="Copy referral code"
                    className="p-2 rounded-lg bg-[#1A3329] hover:bg-[#234537] text-[#F8F7F3] transition-colors"
                  >
                    <Copy className="w-4 h-4" />
                  </motion.button>
                </div>
              )
            ) : (
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigate('login')}
                className="px-5 py-3 rounded-xl bg-[#D4A34F] hover:bg-[#E2B563] text-[#0D1B16] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                Sign In with Google or Email
              </motion.button>
            )}
          </LiquidGlassCard>

          {/* 4-Column Loyalty KPI Strip (Signed-in Balance & Active Perks) */}
          {user && profile && (
            <div className="liquid-glass rounded-3xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#143326]/10">
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#5A6860] font-medium">Current Points Balance</p>
                <p className="text-2xl font-mono font-bold text-[#143326] tabular-nums">
                  {currentPoints.toLocaleString()} pts
                </p>
                <p className="text-xs text-[#4F6358] font-mono tabular-nums">
                  {symbol}{cashValue.toFixed(2)} redeemable credit
                </p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#5A6860] font-medium">Unlocked Threshold Discount</p>
                <p className="text-2xl font-mono font-bold text-[#9E2A2B] tabular-nums">
                  {milestoneProgress.currentTier.discountPercent > 0
                    ? `${milestoneProgress.currentTier.discountPercent}% Off`
                    : '0% Starter'}
                </p>
                <p className="text-xs text-[#4F6358]">
                  {milestoneProgress.currentTier.discountPercent > 0
                    ? `${milestoneProgress.currentTier.name} tier · Orders ${symbol}${milestoneProgress.currentTier.minOrderAmount}+`
                    : `Reach ${LOYALTY_MILESTONE_TIERS[1].minPoints} pts for 5% off`}
                </p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#5A6860] font-medium">Next Milestone Target</p>
                <p className="text-2xl font-mono font-bold text-[#143326] tabular-nums">
                  {milestoneProgress.nextTier
                    ? `${milestoneProgress.pointsToNext.toLocaleString()} pts`
                    : 'Max Tier'}
                </p>
                <p className="text-xs text-[#4F6358]">
                  {milestoneProgress.nextTier
                    ? `To unlock ${milestoneProgress.nextTier.discountPercent}% off (${milestoneProgress.nextTier.name})`
                    : 'Highest 15% discount active'}
                </p>
              </div>
              <div className="p-5 space-y-1">
                <p className="text-xs text-[#5A6860] font-medium">Purchases Tracked</p>
                <p className="text-2xl font-mono font-bold text-[#143326] tabular-nums">
                  {profile.totalOrders} {profile.totalOrders === 1 ? 'Order' : 'Orders'}
                </p>
                <p className="text-xs text-[#4F6358] font-mono tabular-nums">
                  {symbol}{profile.lifetimeSpend.toFixed(2)} lifetime spend
                </p>
              </div>
            </div>
          )}

          {/* Point Threshold Milestone Discount Tracker + Checkout Auto-Apply Option */}
          <div className="liquid-glass rounded-3xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-[#143326] inline-flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#9E2A2B]" />
                  Milestone Point Discounts
                </h2>
                <p className="text-xs sm:text-sm text-[#4F6358]">
                  Cross a point threshold to unlock automatic order discounts without spending your points balance.
                </p>
              </div>

              {user && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoApplyMilestoneDiscount}
                  onClick={() => {
                    const next = !autoApplyMilestoneDiscount;
                    setAutoApplyMilestoneDiscount(next);
                    notify(
                      next
                        ? 'Auto-apply milestone discount enabled for checkout'
                        : 'Auto-apply milestone discount paused',
                      'info'
                    );
                  }}
                  className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    autoApplyMilestoneDiscount
                      ? 'border-[#143326] bg-[#143326] text-white'
                      : 'border-[#D3D9CC] bg-[#F8F7F3] text-[#3B4E44] hover:bg-[#EFF1EB]'
                  }`}
                >
                  <Check className={`w-3.5 h-3.5 ${autoApplyMilestoneDiscount ? 'opacity-100' : 'opacity-30'}`} />
                  <span>
                    {autoApplyMilestoneDiscount
                      ? 'Auto-Apply Discount at Checkout: ON'
                      : 'Auto-Apply Discount at Checkout: OFF'}
                  </span>
                </button>
              )}
            </div>

            {user && profile && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#4F6358]">
                  <span>
                    Current: <strong className="text-[#143326]">{milestoneProgress.currentTier.name}</strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    {milestoneProgress.nextTier
                      ? `${currentPoints.toLocaleString()} / ${milestoneProgress.nextTier.minPoints.toLocaleString()} pts (${milestoneProgress.progressPercent}%)`
                      : `${currentPoints.toLocaleString()} pts · Top Tier Unlocked`}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#EFF1EB] overflow-hidden">
                  <div
                    className="h-full bg-[#9E2A2B] rounded-full transition-all duration-300"
                    style={{ width: `${milestoneProgress.progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E0E3D9] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E0E3D9]">
              {LOYALTY_MILESTONE_TIERS.map((tier) => {
                const passed = user && profile ? currentPoints >= tier.minPoints : false;
                const isCurrent = user && profile ? milestoneProgress.currentTier.id === tier.id : false;
                const remaining = user && profile ? Math.max(0, tier.minPoints - currentPoints) : tier.minPoints;
                return (
                  <div
                    key={tier.id}
                    className={`p-4 space-y-1.5 ${isCurrent ? 'bg-[#FDF7EA]/60' : 'bg-white'}`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#143326]">{tier.name}</span>
                      <span className="font-mono text-[#5A6860] tabular-nums">
                        {tier.minPoints.toLocaleString()}+ pts
                      </span>
                    </div>
                    <p className="text-base font-bold text-[#9E2A2B] font-mono tabular-nums">
                      {tier.discountPercent > 0 ? `${tier.discountPercent}% Off Orders` : 'Base Earning'}
                    </p>
                    <p className="text-xs text-[#4F6358] leading-snug">
                      {tier.id === 'bronze'
                        ? `Earn ${pointsPerDollar} ${pointsPerDollar === 1 ? 'pt' : 'pts'} per ${symbol}1 on every signed-in order`
                        : tier.perksSummary}
                    </p>
                    <p className="text-xs font-semibold pt-1 text-[#143326]">
                      {!user
                        ? `Unlocks at ${tier.minPoints.toLocaleString()} pts`
                        : isCurrent
                          ? 'Active Tier'
                          : passed
                            ? 'Threshold Passed'
                            : `${remaining.toLocaleString()} pts away`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Two-Column Tracking Split: Potential Future Rewards + Recent Reward & Points History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Potential Future Rewards */}
            <div className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#143326]">
                    Potential Future Rewards
                  </h2>
                  <p className="text-xs text-[#5A6860]">
                    Redeem points for instant vouchers or track how close you are to unlocking each perk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('menu')}
                  className="text-xs font-semibold text-[#9E2A2B] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Earn More</span>
                </button>
              </div>

              <div className="divide-y divide-[#E0E3D9]">
                {futureRewards.map(({ reward, unlocked, pointsMissing, progressPercent, estimatedSpendNeeded }) => {
                  const recentlyUnlocked = unlockedVouchers.includes(reward.voucherCode);
                  return (
                    <div key={reward.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A6860]">
                            <span className="inline-flex items-center gap-1 text-[#9E2A2B] font-semibold">
                              <Gift className="w-3.5 h-3.5" />
                              {reward.discountType === 'percent'
                                ? `${reward.discountValue}% Off`
                                : `${symbol}${reward.discountValue.toFixed(0)} Off`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Min order {symbol}{reward.minOrderAmount.toFixed(0)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-[#143326] tabular-nums">
                              {reward.pointsCost.toLocaleString()} pts
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-[#143326]">{reward.title}</h3>
                          <p className="text-xs text-[#4F6358]">{reward.description}</p>
                        </div>
                      </div>

                      {user && (
                        <div className="space-y-1">
                          <div className="h-1.5 w-full rounded-full bg-[#EFF1EB] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                unlocked ? 'bg-emerald-600' : 'bg-[#C6923A]'
                              }`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs text-[#5A6860] font-mono tabular-nums">
                            <span>
                              {unlocked
                                ? 'Ready to unlock now'
                                : `${pointsMissing.toLocaleString()} pts needed (~${symbol}${estimatedSpendNeeded} spend)`}
                            </span>
                            <span>{progressPercent}%</span>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {!user ? (
                          <button
                            type="button"
                            onClick={() => navigate('login')}
                            className="px-3.5 py-2 rounded-xl border border-[#D3D9CC] bg-[#F8F7F3] hover:bg-[#EFF1EB] text-[#143326] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                          >
                            Sign In to Unlock ({reward.voucherCode})
                          </button>
                        ) : unlocked ? (
                          <>
                            <motion.button
                              whileTap={{ scale: 0.97 }}
                              type="button"
                              onClick={() => handleRedeem(reward.id)}
                              className="px-4 py-2 rounded-xl bg-[#143326] hover:bg-[#9E2A2B] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                            >
                              {recentlyUnlocked
                                ? `Unlocked (${reward.voucherCode}) · Redeem Again`
                                : `Unlock Voucher (${reward.voucherCode})`}
                            </motion.button>
                            {recentlyUnlocked && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(reward.voucherCode);
                                  notify(`Copied ${reward.voucherCode} — paste at checkout!`, 'success');
                                }}
                                className="px-3 py-2 rounded-xl border border-[#D3D9CC] text-xs font-mono font-semibold text-[#143326] hover:bg-[#EFF1EB] whitespace-nowrap shrink-0"
                              >
                                Copy {reward.voucherCode}
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate('menu')}
                            className="px-3.5 py-2 rounded-xl border border-[#E0E3D9] bg-[#F8F7F3] hover:bg-[#EFF1EB] text-[#3B4E44] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                          >
                            Order to Earn +{estimatePointsForSpend(18, pointsPerDollar)} pts
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recent Reward & Points Activity History */}
            <div className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#143326]">
                    Recent Reward History
                  </h2>
                  <p className="text-xs text-[#5A6860]">
                    Every purchase, bonus, and voucher redemption tracked in real time.
                  </p>
                </div>

                {user && (
                  <div className="inline-flex p-1 bg-[#E5E8DF]/75 border border-white/80 rounded-xl self-start">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'earned', label: 'Earned' },
                        { id: 'redeemed', label: 'Redeemed' },
                        { id: 'bonus', label: 'Bonuses' },
                      ] as const
                    ).map((f) => {
                      const active = historyFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setHistoryFilter(f.id)}
                          className={`relative px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active ? 'text-[#143326] font-semibold' : 'text-[#5A6860] hover:text-[#143326]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="reward-history-filter"
                              transition={LIQUID_SNAPPY_SPRING}
                              className="absolute inset-0 rounded-lg liquid-glass-lens"
                            />
                          )}
                          <span className="relative z-10">{f.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {!user ? (
                <div className="py-10 text-center space-y-3 border-t border-[#E0E3D9]">
                  <p className="text-sm font-semibold text-[#143326]">
                    Sign in to view your points and reward history
                  </p>
                  <p className="text-xs text-[#5A6860] max-w-sm mx-auto">
                    Log in with Google (Gmail) or your email address to automatically record points on every order.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('login')}
                    className="px-4 py-2 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] text-white text-xs font-semibold transition-colors"
                  >
                    Sign In Now
                  </button>
                </div>
              ) : filteredLedger.length === 0 ? (
                <div className="py-10 text-center space-y-3 border-t border-[#E0E3D9]">
                  <p className="text-sm font-semibold text-[#143326]">
                    {historyFilter === 'all'
                      ? 'No loyalty activity recorded yet'
                      : `No ${historyFilter} entries yet`}
                  </p>
                  <p className="text-xs text-[#5A6860]">
                    Place an order while signed in to earn {pointsPerDollar} points per {symbol}1 spent.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('menu')}
                    className="px-4 py-2 rounded-xl bg-[#143326] hover:bg-[#9E2A2B] text-white text-xs font-semibold transition-colors"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E0E3D9] text-sm">
                  {filteredLedger.map((entry) => {
                    const isPositive = entry.pointsDelta >= 0;
                    const typeLabel =
                      entry.type === 'birthday_bonus'
                        ? 'Birthday Bonus'
                        : entry.type === 'referral_bonus'
                          ? 'Referral Bonus'
                          : entry.type === 'redeemed'
                            ? 'Redeemed'
                            : 'Purchase Earned';
                    return (
                      <div key={entry.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-[#143326] truncate">{entry.description}</p>
                          <div className="flex items-center gap-2 text-xs text-[#64746B] mt-0.5">
                            <span>{typeLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(entry.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums whitespace-nowrap shrink-0 ${
                            isPositive ? 'text-emerald-700' : 'text-[#9E2A2B]'
                          }`}
                        >
                          {isPositive ? `+${entry.pointsDelta}` : entry.pointsDelta} pts
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
