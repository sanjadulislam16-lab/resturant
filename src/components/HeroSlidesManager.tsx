import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { FoodItem, HeroOfferSlide } from '../types';
import { buildDefaultHeroSlides, OFFER_LABEL_PRESETS } from '../utils/heroSlides';
import { calculateDiscountedPrice } from '../utils/orderMath';
import { isValidDishImageUrl } from '../utils/imageUpload';
import { DishPhotoPicker } from './DishPhotoPicker';

interface HeroSlidesManagerProps {
  slides: HeroOfferSlide[];
  menuItems: FoodItem[];
  currencySymbol: string;
  onSave: (nextSlides: HeroOfferSlide[]) => Promise<void>;
  onError: (msg: string) => void;
}

export function HeroSlidesManager({
  slides,
  menuItems,
  currencySymbol,
  onSave,
  onError,
}: HeroSlidesManagerProps) {
  const [draftSlides, setDraftSlides] = useState<HeroOfferSlide[]>(() =>
    slides.length > 0 ? slides : buildDefaultHeroSlides(menuItems)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftSlides(slides.length > 0 ? slides : buildDefaultHeroSlides(menuItems));
  }, [slides, menuItems]);

  const updateSlide = (idx: number, patch: Partial<HeroOfferSlide>) => {
    setDraftSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftSlides.length) return;
    setDraftSlides((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleAddSlide = () => {
    const firstDish = menuItems[0];
    const newSlide: HeroOfferSlide = {
      id: `offer-${Date.now().toString(36)}`,
      eyebrow: 'Limited-Time Offer',
      headline: firstDish
        ? `${firstDish.name} — Special Chef Offer`
        : 'Mega Sale · Fire-Kitchen Special',
      subcopy: 'Click this banner to jump straight into the Menu Order System and customize your plate.',
      promoLabel: 'Mega Sale',
      imageUrl: firstDish?.imageUrl || '/src/assets/images/hero_saffron_ember_1795067718969.jpg',
      foodItemId: firstDish?.id ?? null,
      dishMatchName: firstDish?.name ?? null,
      isActive: true,
    };
    setDraftSlides((prev) => [...prev, newSlide]);
  };

  const handleDeleteSlide = (idx: number) => {
    if (draftSlides.length <= 1) {
      onError('Keep at least one front showcase slide active.');
      return;
    }
    setDraftSlides((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < draftSlides.length; i++) {
      const s = draftSlides[i];
      if (!s.headline.trim()) {
        onError(`Slide ${i + 1} requires a headline.`);
        return;
      }
      if (!isValidDishImageUrl(s.imageUrl)) {
        onError(`Slide ${i + 1} needs a valid photo URL or uploaded image.`);
        return;
      }
    }
    setSaving(true);
    try {
      await onSave(draftSlides);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-5">
      <div className="bg-[#13251E] border border-[#223C31] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#F4F2EC] inline-flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#D4A34F]" />
            Front Billboard Slider & Click-to-Order Offers
          </h2>
          <p className="text-xs text-[#9CB3A6] mt-1">
            Edit existing front hero pictures, add new seasonal offer slides, and link each slide to a menu dish so clicking the running banner opens that product in the Menu Order System.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddSlide}
            className="px-4 py-2 rounded-xl border border-[#2A483C] bg-[#0F2019] hover:border-[#D4A34F] text-[#F4F2EC] hover:text-[#D4A34F] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add Offer Slide
          </button>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#D4A34F] hover:bg-[#E0B463] disabled:opacity-60 text-[#0D1B16] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving Slider...' : 'Save Front Slider'}
          </motion.button>
        </div>
      </div>

      <div className="space-y-4">
        {draftSlides.map((slide, idx) => {
          const linkedDish =
            menuItems.find((m) => m.id === slide.foodItemId) ||
            (slide.dishMatchName
              ? menuItems.find((m) => m.name.toLowerCase() === slide.dishMatchName!.toLowerCase())
              : undefined);

          return (
            <div
              key={slide.id}
              className={`bg-[#13251E] border rounded-2xl p-5 space-y-4 transition-opacity ${
                slide.isActive ? 'border-[#223C31]' : 'border-[#223C31]/60 opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#223C31]">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-1 rounded-lg bg-[#0F2019] border border-[#223C31] font-mono text-xs font-bold text-[#D4A34F]">
                    Slide 0{idx + 1}
                  </span>
                  <span className="text-xs font-semibold text-[#F4F2EC] truncate max-w-md">
                    {slide.headline || 'Untitled Slide'}
                  </span>
                  {linkedDish && (
                    <span className="text-[11px] text-[#9CB3A6]">
                      → Links to <strong className="text-[#E8EFEA]">{linkedDish.name}</strong> ({currencySymbol}
                      {calculateDiscountedPrice(linkedDish.price, linkedDish.discountPercent).toFixed(2)})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move slide ${idx + 1} up`}
                    className="p-1.5 rounded-lg border border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC] disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === draftSlides.length - 1}
                    aria-label={`Move slide ${idx + 1} down`}
                    className="p-1.5 rounded-lg border border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC] disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSlide(idx, { isActive: !slide.isActive })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      slide.isActive
                        ? 'border-emerald-600/40 bg-emerald-600/15 text-emerald-300'
                        : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6]'
                    }`}
                  >
                    {slide.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {slide.isActive ? 'Visible' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlide(idx)}
                    aria-label={`Delete slide ${idx + 1}`}
                    className="p-1.5 rounded-lg border border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-rose-400 hover:border-rose-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5">
                  <label htmlFor={`slide-headline-${slide.id}`} className="block text-xs text-[#9CB3A6] mb-1">
                    Slide Headline *
                  </label>
                  <input
                    id={`slide-headline-${slide.id}`}
                    required
                    value={slide.headline}
                    onChange={(e) => updateSlide(idx, { headline: e.target.value })}
                    placeholder="Black Friday Feast · 25% Off"
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  />
                </div>

                <div className="md:col-span-4">
                  <label htmlFor={`slide-dish-${slide.id}`} className="block text-xs text-[#9CB3A6] mb-1">
                    Opens Menu Product on Click
                  </label>
                  <select
                    id={`slide-dish-${slide.id}`}
                    value={linkedDish?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value ? Number(e.target.value) : null;
                      const dish = menuItems.find((m) => m.id === nextId);
                      updateSlide(idx, {
                        foodItemId: nextId,
                        dishMatchName: dish?.name ?? null,
                      });
                    }}
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  >
                    <option value="">Auto-select featured dish</option>
                    {menuItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({currencySymbol}
                        {calculateDiscountedPrice(item.price, item.discountPercent).toFixed(2)}
                        {item.discountPercent > 0 ? ` · ${item.discountPercent}% off` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label htmlFor={`slide-badge-${slide.id}`} className="block text-xs text-[#9CB3A6] mb-1">
                    Offer Pill / Tag
                  </label>
                  <input
                    id={`slide-badge-${slide.id}`}
                    value={slide.promoLabel}
                    onChange={(e) => updateSlide(idx, { promoLabel: e.target.value })}
                    placeholder="Mega Sale"
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  />
                </div>

                <div className="md:col-span-4">
                  <label htmlFor={`slide-eyebrow-${slide.id}`} className="block text-xs text-[#9CB3A6] mb-1">
                    Eyebrow Subtitle
                  </label>
                  <input
                    id={`slide-eyebrow-${slide.id}`}
                    value={slide.eyebrow}
                    onChange={(e) => updateSlide(idx, { eyebrow: e.target.value })}
                    placeholder="Limited Weekend Event"
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  />
                </div>

                <div className="md:col-span-8">
                  <label htmlFor={`slide-subcopy-${slide.id}`} className="block text-xs text-[#9CB3A6] mb-1">
                    Slide Description
                  </label>
                  <input
                    id={`slide-subcopy-${slide.id}`}
                    value={slide.subcopy}
                    onChange={(e) => updateSlide(idx, { subcopy: e.target.value })}
                    placeholder="Order now for dine-in or instant delivery..."
                    className="w-full rounded-xl bg-[#0F2019] border border-[#223C31] px-3 py-2 text-xs text-[#F4F2EC]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#7C9487]">Campaign presets:</span>
                {OFFER_LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateSlide(idx, { promoLabel: preset })}
                    className={`px-2 py-0.5 rounded-md border text-[11px] transition-colors ${
                      slide.promoLabel === preset
                        ? 'border-[#D4A34F] bg-[#D4A34F]/15 text-[#F6DFB2] font-semibold'
                        : 'border-[#223C31] bg-[#0F2019] text-[#9CB3A6] hover:text-[#F4F2EC]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-[#223C31]/70">
                <p className="text-xs text-[#9CB3A6] mb-2">Slide Banner Image</p>
                <DishPhotoPicker
                  compact
                  value={slide.imageUrl}
                  onChange={(nextUrl) => updateSlide(idx, { imageUrl: nextUrl })}
                  onError={onError}
                  dishName={slide.headline || `Slide ${idx + 1}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </form>
  );
}
