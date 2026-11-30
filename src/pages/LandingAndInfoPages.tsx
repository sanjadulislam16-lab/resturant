import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  QrCode,
  Flame,
  Clock,
  Star,
  MapPin,
  Phone,
  Mail,
  CheckCircle2,
  Pause,
  Play,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DishImage } from '../components/DishImage';
import { DishCard } from '../components/DishCard';
import { LiquidGlassCard } from '../components/LiquidGlassCard';
import { calculateDiscountedPrice } from '../utils/orderMath';
import { getActiveHeroSlides, resolveSlideLinkedDish } from '../utils/heroSlides';
import { LIQUID_EASE, LIQUID_SNAPPY_SPRING, LIQUID_SPRING, getStaggerDelay } from '../utils/motionPresets';

export function HomePage() {
  const {
    restaurant,
    settings,
    menuItems,
    reviews,
    navigate,
    setSelectedDish,
    openDishInMenu,
    setManualTable,
    setPreferredOrderType,
  } = useApp();

  const activeSlides = getActiveHeroSlides(settings?.heroSlides, menuItems);
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slideIdx >= activeSlides.length) {
      setSlideIdx(0);
    }
  }, [activeSlides.length, slideIdx]);

  useEffect(() => {
    if (paused || activeSlides.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [paused, activeSlides.length]);

  const symbol = restaurant?.currencySymbol || '$';
  const featuredDishes = menuItems.filter((i) => i.isFeatured).slice(0, 6);
  const showcaseDishes = featuredDishes.length >= 3 ? featuredDishes : menuItems.slice(0, 6);
  const safeSlideIdx = activeSlides.length > 0 ? slideIdx % activeSlides.length : 0;
  const activeSlide = activeSlides[safeSlideIdx];
  const matchedSlideDish = activeSlide ? resolveSlideLinkedDish(activeSlide, menuItems) : undefined;

  return (
    <div className="space-y-16 pb-20">
      {/* Slim Informational Announcement Strip */}
      {settings?.announcementText && (
        <div className="bg-[#143326] text-[#F8F7F3] text-xs py-2.5 px-4 text-center">
          <p className="max-w-5xl mx-auto leading-relaxed">{settings.announcementText}</p>
        </div>
      )}

      {/* Editorial Hero Intro + Large Sliding Food Ad Billboard */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#9E2A2B]">
              {restaurant?.tagline || 'Contemporary Fire-Kitchen & Dining Room'}
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#143326] leading-[1.08] text-balance font-display">
              Wood-fired saffron plates, ordered from table or home in seconds.
            </h1>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-1.5 text-xs text-[#5A6860]">
              <span>{restaurant?.openingHours || 'Daily 08:00 AM – 11:30 PM'}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>{restaurant?.address || '418 Mercer Street, NY'}</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>Free delivery over {symbol}{settings?.freeDeliveryThreshold ?? 45}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <motion.button
              whileHover={{ scale: 1.025 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => {
                setPreferredOrderType('delivery');
                navigate('menu');
              }}
              className="liquid-specular-sweep px-6 py-3.5 rounded-xl liquid-glass-crimson hover:brightness-110 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
            >
              <span>Order Online</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => {
                setManualTable('T01');
                navigate('menu');
              }}
              className="px-5 py-3.5 rounded-xl liquid-glass hover:bg-white/95 text-[#143326] font-semibold text-sm inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4 text-[#9E2A2B]" />
              <span>Try Table 01 QR Menu</span>
            </motion.button>
          </div>
        </div>

        {/* Large Sliding Food Ad Billboard — Liquid Glass HUD */}
        {activeSlide && (
          <div
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className="relative rounded-3xl overflow-hidden border border-white/60 bg-[#143326] text-white shadow-[0_26px_60px_-18px_rgba(13,27,22,0.45)]"
            aria-roledescription="carousel"
            aria-label="Featured culinary showcase billboard"
          >
            <div className="relative min-h-[430px] sm:min-h-[460px] w-full overflow-hidden flex flex-col">
              <AnimatePresence initial={false}>
                <motion.div
                  key={activeSlide.id}
                  initial={{ opacity: 0, scale: 1.07, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, filter: 'blur(4px)' }}
                  transition={{ duration: 0.6, ease: LIQUID_EASE }}
                  className="absolute inset-0 z-0"
                >
                  <DishImage
                    src={activeSlide.imageUrl}
                    alt={activeSlide.headline}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0D1B16]/90 via-[#0D1B16]/60 to-[#0D1B16]/15" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D1B16]/85 via-transparent to-transparent" />
                </motion.div>
              </AnimatePresence>

              {/* Clickable Slide Backdrop -> Opens linked product in Menu Order System */}
              {matchedSlideDish && (
                <button
                  type="button"
                  onClick={() => openDishInMenu(matchedSlideDish)}
                  aria-label={`Open ${matchedSlideDish.name} in Menu Order System`}
                  className="absolute inset-0 z-[5] cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4A34F]"
                />
              )}

              {/* Foreground Ad Content */}
              <div className="relative z-10 h-full flex flex-col justify-between p-6 sm:p-10 lg:p-12 pointer-events-none">
                <div className="flex items-center justify-between gap-4">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={`${activeSlide.id}-promo`}
                      initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                      transition={LIQUID_SNAPPY_SPRING}
                      className="liquid-glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-[#F6DFB2]"
                    >
                      {activeSlide.promoLabel}
                    </motion.span>
                  </AnimatePresence>
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      aria-label={paused ? 'Play food showcase slider' : 'Pause food showcase slider'}
                      className="w-9 h-9 rounded-full liquid-glass-pill hover:bg-white/28 flex items-center justify-center text-white transition-colors"
                    >
                      {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={() => setSlideIdx((i) => (i - 1 + activeSlides.length) % activeSlides.length)}
                      aria-label="Previous featured dish"
                      className="w-9 h-9 rounded-full liquid-glass-pill hover:bg-white/28 flex items-center justify-center text-white transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      type="button"
                      onClick={() => setSlideIdx((i) => (i + 1) % activeSlides.length)}
                      aria-label="Next featured dish"
                      className="w-9 h-9 rounded-full liquid-glass-pill hover:bg-white/28 flex items-center justify-center text-white transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  </div>
                </div>

                <div className="max-w-2xl">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeSlide.id}-copy`}
                      initial={{ opacity: 0, y: 14, filter: 'blur(5px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
                      transition={LIQUID_SPRING}
                      className="space-y-4"
                    >
                      <div className="space-y-3">
                        <p className="text-xs font-medium text-[#D8E2DC]">{activeSlide.eyebrow}</p>
                        <h2 className="text-2xl sm:text-4xl font-bold tracking-tight leading-[1.12] font-display text-white text-balance">
                          {activeSlide.headline}
                        </h2>
                        <p className="text-sm sm:text-base text-[#E2E8E4] leading-relaxed max-w-xl">
                          {activeSlide.subcopy}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1 pointer-events-auto">
                        {matchedSlideDish && (
                          <motion.button
                            whileHover={{ scale: 1.025 }}
                            whileTap={{ scale: 0.95 }}
                            type="button"
                            onClick={() => openDishInMenu(matchedSlideDish)}
                            className="liquid-specular-sweep px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#E5B869] to-[#C8943A] hover:brightness-105 text-[#0D1B16] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap shadow-[0_8px_22px_-6px_rgba(212,163,79,0.55),inset_0_1px_0_rgba(255,255,255,0.6)]"
                          >
                            <span>
                              Order {matchedSlideDish.name} · {symbol}
                              {calculateDiscountedPrice(matchedSlideDish.price, matchedSlideDish.discountPercent).toFixed(2)}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </motion.button>
                        )}
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => navigate('track')}
                          className="px-4 py-2.5 rounded-xl liquid-glass-pill hover:bg-white/28 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          Track Live Order
                        </motion.button>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Animated Progress Indicator Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:flex md:items-center gap-2 pt-2 pointer-events-auto">
                  {activeSlides.map((slide, idx) => {
                    const isActive = idx === safeSlideIdx;
                    const linkedDish = resolveSlideLinkedDish(slide, menuItems);
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setSlideIdx(idx)}
                        aria-label={`View slide ${idx + 1}: ${slide.headline}`}
                        className="group text-left space-y-1.5 py-1 md:flex-1 md:min-w-0"
                      >
                        <div className="h-1 w-full rounded-full bg-white/25 overflow-hidden">
                          {isActive ? (
                            <motion.div
                              key={`${safeSlideIdx}-${paused}`}
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: paused ? 0.5 : 1 }}
                              transition={{ duration: paused ? 0.3 : 4.5, ease: 'linear' }}
                              style={{ transformOrigin: 'left' }}
                              className="h-full bg-[#D4A34F]"
                            />
                          ) : (
                            <div className={`h-full ${idx < safeSlideIdx ? 'bg-white/75' : 'bg-transparent'}`} />
                          )}
                        </div>
                        <span
                          className={`hidden sm:block text-[11px] font-medium truncate transition-colors ${
                            isActive ? 'text-[#D4A34F]' : 'text-white/65 group-hover:text-white'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}. {linkedDish?.name || slide.dishMatchName || slide.eyebrow}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Featured Menu Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B] mb-1">
              Chef Selection
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#143326] font-display">
              Signature Fire-Kitchen Dishes
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('menu')}
            className="text-sm font-semibold text-[#9E2A2B] hover:text-[#7E1F20] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Explore Full 10-Category Menu</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {showcaseDishes.map((dish, idx) => (
            <DishCard
              key={dish.id}
              dish={dish}
              currencySymbol={symbol}
              initialDelay={getStaggerDelay(idx, 0.045, 0.25)}
              onSelect={setSelectedDish}
              variant="featured"
            />
          ))}
        </div>
      </section>

      {/* Connected Restaurant Workflow (3 Pillars) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="liquid-glass rounded-3xl p-6 sm:p-10">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B] mb-1">
              Connected Hospitality
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#143326] font-display">
              Built for effortless dining, pickup, and live kitchen visibility.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#9E2A2B]/10 text-[#9E2A2B] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#143326]">01. Scan & Order at Your Table</h3>
              <p className="text-sm text-[#4A5C53] leading-relaxed">
                Every table carries a dedicated QR code that locks your menu session to your exact table number and lets you call floor staff anytime.
              </p>
            </div>
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#143326]/10 text-[#143326] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#143326]">02. Real-Time 9-Stage Tracking</h3>
              <p className="text-sm text-[#4A5C53] leading-relaxed">
                Watch every milestone from kitchen acceptance and hearth firing to ready-to-serve or courier dispatch with instant WebSocket updates.
              </p>
            </div>
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#C6923A]/15 text-[#9B6D1F] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#143326]">
                03. Earn {restaurant?.name || 'The Sun Developer'} Rewards
              </h3>
              <p className="text-sm text-[#4A5C53] leading-relaxed">
                Collect {settings?.pointsPerDollar ?? 10}{' '}
                {(settings?.pointsPerDollar ?? 10) === 1 ? 'point' : 'points'} per {symbol}1 spent across dine-in, takeaway, and delivery orders to unlock dining credits and birthday perks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guest Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B] mb-1">
              Guest Voices
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-[#143326] font-display">Recent Dining Reviews</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('about')}
            className="text-sm font-semibold text-[#3B4E44] hover:text-[#143326]"
          >
            Our Story
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.slice(0, 3).map((r, idx) => (
            <LiquidGlassCard key={r.id} initialDelay={getStaggerDelay(idx, 0.05)} className="rounded-3xl p-6 space-y-3">
              <div className="relative z-10 flex items-center justify-between text-xs text-[#5A6860]">
                <span className="font-semibold text-[#143326]">{r.customerName}</span>
                <span className="inline-flex items-center gap-1 text-[#C6923A] font-semibold">
                  <Star className="w-3.5 h-3.5 fill-[#C6923A]" /> {r.rating}.0 / 5
                </span>
              </div>
              <p className="relative z-10 text-sm text-[#3B4E44] leading-relaxed">"{r.comment}"</p>
            </LiquidGlassCard>
          ))}
        </div>
      </section>
    </div>
  );
}

export function AboutPage() {
  const { restaurant, navigate } = useApp();
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B]">
            About {restaurant?.name || 'The Sun Developer'}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#143326] text-balance font-display">
            Crafted around an open wood hearth, built on transparent hospitality.
          </h1>
          <p className="text-base text-[#4A5C53] leading-relaxed">
            Founded in the heart of the Culinary District, {restaurant?.name || 'The Sun Developer'} blends time-honored spice craft with modern wood-fired baking. From 72-hour fermented sourdough crusts to earthen handi biryanis, every plate is cooked to order and tracked live from our kitchen pass to your table or doorstep.
          </p>
          <div className="flex gap-3 pt-2">
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => navigate('menu')}
              className="px-5 py-2.5 rounded-xl bg-[#9E2A2B] text-white text-sm font-semibold hover:bg-[#822021]"
            >
              Browse Our Menu
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => navigate('contact')}
              className="px-5 py-2.5 rounded-xl border border-[#CED4C6] bg-white text-[#143326] text-sm font-semibold hover:bg-[#EFF1EB]"
            >
              Contact & Location
            </motion.button>
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="rounded-2xl overflow-hidden border border-[#E0E3D9] h-full min-h-[260px]">
            <DishImage
              src="/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg"
              alt="Traditional saffron clay pot biryani"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="liquid-glass rounded-3xl p-6 space-y-2">
          <h2 className="text-base font-bold text-[#143326] font-display">Single-Origin Spices</h2>
          <p className="text-sm text-[#4A5C53]">
            Whole Kashmiri saffron, Malabar black pepper, and hand-toasted cumin ground in small batches every morning.
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-6 space-y-2">
          <h2 className="text-base font-bold text-[#143326] font-display">Live Kitchen Transparency</h2>
          <p className="text-sm text-[#4A5C53]">
            Our custom Kitchen Display System keeps diners informed through every cooking milestone without guesswork.
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-6 space-y-2">
          <h2 className="text-base font-bold text-[#143326] font-display">Three Seamless Channels</h2>
          <p className="text-sm text-[#4A5C53]">
            Dine-in QR table ordering, zero-wait counter takeaway, and insulated courier delivery run on one unified ledger.
          </p>
        </div>
      </div>
    </div>
  );
}

const SPICE_QUIZ = [
  {
    q: 'How do you like your warmth when dining out?',
    opts: [
      { label: 'Creamy, aromatic & gentle', result: 'Mild' },
      { label: 'Balanced tang with pleasant heat', result: 'Medium' },
      { label: 'Bold Kashmiri chili kick', result: 'Hot' },
    ],
  },
  {
    q: 'Pick your ideal evening comfort pairing:',
    opts: [
      { label: 'Blistered sourdough & burrata', result: 'Mild' },
      { label: 'Clay-pot saffron rice & herbs', result: 'Medium' },
      { label: 'Charcoal-seared burger & harissa', result: 'Hot' },
    ],
  },
];

export function ContactPage() {
  const { restaurant, menuItems, setSelectedDish, notify } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Table Reservation / Private Dining');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const [quizStep, setQuizStep] = useState(0);
  const [quizScore, setQuizScore] = useState<string[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message');
      setSent(true);
      setName('');
      setEmail('');
      setMessage('');
      notify('Message received by our restaurant concierge', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to submit message', 'error');
    } finally {
      setSending(false);
    }
  };

  const recommendedLevel =
    quizScore.filter((s) => s === 'Hot').length >= 1
      ? 'Hot'
      : quizScore.filter((s) => s === 'Medium').length >= 1
        ? 'Medium'
        : 'Mild';
  const matchedDish =
    menuItems.find((i) => i.spiceLevels.includes(recommendedLevel)) || menuItems[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9E2A2B] mb-1">
              Visit & Connect
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#143326] font-display">
              Contact {restaurant?.name || 'The Sun Developer'}
            </h1>
          </div>

          <div className="bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[#9E2A2B] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#143326]">Dining Room Address</p>
                <p className="text-[#4A5C53]">{restaurant?.address || '418 Mercer Street, Culinary District, NY 10013'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-5 h-5 text-[#9E2A2B] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#143326]">Concierge Line</p>
                <p className="text-[#4A5C53] font-mono">{restaurant?.phone || '+1 (212) 555-0194'}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-[#9E2A2B] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#143326]">Email & Hours</p>
                <p className="text-[#4A5C53]">{restaurant?.email || 'concierge@saffronember.com'}</p>
                <p className="text-[#5A6860] text-xs mt-0.5">{restaurant?.openingHours}</p>
              </div>
            </div>
          </div>

          {/* Spice Profile Quiz */}
          <div className="bg-white border border-[#E0E3D9] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#143326] font-display">Waiting? Find Your Spice Match</h2>
              {quizStep >= SPICE_QUIZ.length && (
                <button
                  type="button"
                  onClick={() => {
                    setQuizStep(0);
                    setQuizScore([]);
                  }}
                  className="text-xs font-semibold text-[#9E2A2B] hover:underline"
                >
                  Retake
                </button>
              )}
            </div>
            {quizStep < SPICE_QUIZ.length ? (
              <div className="space-y-2.5">
                <p className="text-sm text-[#3B4E44] font-medium">{SPICE_QUIZ[quizStep].q}</p>
                <div className="space-y-2">
                  {SPICE_QUIZ[quizStep].opts.map((opt) => (
                    <motion.button
                      whileTap={{ scale: 0.98 }}
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        setQuizScore((prev) => [...prev, opt.result]);
                        setQuizStep((s) => s + 1);
                      }}
                      className="w-full text-left px-4 py-2.5 rounded-xl border border-[#E0E3D9] hover:border-[#9E2A2B] hover:bg-[#9E2A2B]/5 text-xs font-medium text-[#143326] transition-colors"
                    >
                      {opt.label}
                    </motion.button>
                  ))}
                </div>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                <p className="text-sm text-[#3B4E44]">
                  Your ideal profile is <span className="font-bold text-[#9E2A2B]">{recommendedLevel}</span>.
                  {matchedDish && ` We recommend trying ${matchedDish.name}.`}
                </p>
                {matchedDish && (
                  <button
                    type="button"
                    onClick={() => setSelectedDish(matchedDish)}
                    className="px-4 py-2 rounded-xl bg-[#143326] text-white text-xs font-semibold hover:bg-[#9E2A2B]"
                  >
                    Inspect {matchedDish.name}
                  </button>
                )}
              </motion.div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white border border-[#E0E3D9] rounded-2xl p-6 sm:p-8">
            <h2 className="text-xl font-bold text-[#143326] mb-1 font-display">Send Us a Note</h2>
            <p className="text-sm text-[#5A6860] mb-6">
              Catering inquiries, private dining bookings, or dining feedback go directly to our shift manager.
            </p>

            {sent ? (
              <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="py-12 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
                <h3 className="text-lg font-bold text-[#143326]">Inquiry Sent</h3>
                <p className="text-sm text-[#4A5C53]">Our hospitality team will respond shortly.</p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-4 py-2 rounded-xl border border-[#E0E3D9] text-sm font-semibold hover:bg-[#EFF1EB]"
                >
                  Send Another Message
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      required
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                      placeholder="Nadia Rahman"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                    Subject
                  </label>
                  <select
                    id="contact-subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                  >
                    <option>Table Reservation / Private Dining</option>
                    <option>Catering & Group Orders</option>
                    <option>Order Feedback</option>
                    <option>Allergy & Dietary Inquiry</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="contact-msg" className="block text-xs font-semibold text-[#3B4E44] mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="contact-msg"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                    placeholder="How can we make your experience memorable?"
                  />
                </div>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={sending}
                  className="px-6 py-3 rounded-xl bg-[#9E2A2B] hover:bg-[#822021] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {sending ? 'Sending...' : 'Send Message'}
                </motion.button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
