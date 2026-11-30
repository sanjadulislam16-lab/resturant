import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp, type AppRoute } from '../context/AppContext';
import { LIQUID_SPRING } from '../utils/motionPresets';

const ROLE_PRESETS: Array<{ label: string; email: string; password: string; target: AppRoute }> = [
  { label: 'Super Admin', email: 'sanjadulislamsun15@gmail.com', password: 'sanjadul@19091', target: 'admin' },
  { label: 'Kitchen Chef', email: 'kitchen@saffronember.com', password: 'SaffronDemo2026!', target: 'kitchen' },
  { label: 'Floor Waiter', email: 'staff@saffronember.com', password: 'SaffronDemo2026!', target: 'staff' },
  { label: 'Delivery Courier', email: 'courier@saffronember.com', password: 'SaffronDemo2026!', target: 'staff' },
];

export function OpsLoginPage() {
  const { loginWithEmail, navigate, notify } = useApp();
  const [email, setEmail] = useState('sanjadulislamsun15@gmail.com');
  const [password, setPassword] = useState('sanjadul@19091');
  const [targetRoute, setTargetRoute] = useState<AppRoute>('admin');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await loginWithEmail(email, password);
      notify(`Signed in as ${u.name} (${u.roleName.replace('_', ' ')})`, 'success');
      if (u.roleName === 'kitchen') navigate('kitchen');
      else if (u.roleName === 'waiter' || u.roleName === 'delivery') navigate('staff');
      else if (u.roleName === 'customer') navigate('profile');
      else navigate(targetRoute);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen liquid-canvas-dark text-[#F4F2EC] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
        transition={LIQUID_SPRING}
        className="liquid-glass-dark rounded-3xl max-w-md w-full p-7 space-y-6"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#D4A34F]/15 text-[#D4A34F] flex items-center justify-center border border-[#D4A34F]/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[#F4F2EC]">
              Operations Console Login
            </h1>
            <p className="text-xs text-[#9CB3A6]">Admin, Kitchen Display (KDS), Floor & Staff Portal</p>
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#9CB3A6] mb-2">
            Role Quick-Fill (Demo Credentials)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {ROLE_PRESETS.map((preset) => (
              <motion.button
                key={preset.email}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => {
                  setEmail(preset.email);
                  setPassword(preset.password);
                  setTargetRoute(preset.target);
                }}
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors ${
                  email === preset.email
                    ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2]'
                    : 'border-[#223C31] bg-[#0F2019] text-[#C5D5CD] hover:border-[#345949]'
                }`}
              >
                {preset.label}
              </motion.button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ops-email" className="block text-xs font-semibold text-[#C5D5CD] mb-1.5">
              Staff Email
            </label>
            <input
              id="ops-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC] focus:outline-none focus:ring-2 focus:ring-[#D4A34F]"
            />
          </div>
          <div>
            <label htmlFor="ops-password" className="block text-xs font-semibold text-[#C5D5CD] mb-1.5">
              Password
            </label>
            <input
              id="ops-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3.5 py-2.5 text-sm text-[#F4F2EC] focus:outline-none focus:ring-2 focus:ring-[#D4A34F]"
            />
          </div>
          <motion.button
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={busy}
            className="liquid-specular-sweep w-full py-3 rounded-xl bg-gradient-to-b from-[#E5B869] to-[#C8943A] hover:brightness-105 text-[#0D1B16] text-sm font-bold transition-all shadow-[0_8px_22px_-6px_rgba(212,163,79,0.5),inset_0_1px_0_rgba(255,255,255,0.6)]"
          >
            {busy ? 'Authenticating...' : 'Enter Operations Console'}
          </motion.button>
        </form>

        <div className="pt-2 border-t border-[#223C31] text-center">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="text-xs text-[#9CB3A6] hover:text-[#F4F2EC] transition-colors"
          >
            Return to Customer Storefront
          </button>
        </div>
      </motion.div>
    </div>
  );
}
