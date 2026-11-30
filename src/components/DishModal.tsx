import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Star, AlertCircle, Flame, Clock, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { calculateDiscountedPrice, calculateItemUnitPrice, formatProductOfferBadge } from '../utils/orderMath';
import { LIQUID_MODAL_VARIANTS, LIQUID_SNAPPY_SPRING } from '../utils/motionPresets';
import { DishImage } from './DishImage';
import { QuantityStepper } from './QuantityStepper';

export function DishModal() {
  const { selectedDish, setSelectedDish, addToCart, restaurant } = useApp();
  const symbol = restaurant?.currencySymbol || '$';

  const [quantity, setQuantity] = useState(1);
  const [selectedCustoms, setSelectedCustoms] = useState<Record<string, { option: string; priceDelta: number }>>({});
  const [selectedAddons, setSelectedAddons] = useState<Array<{ name: string; price: number }>>([]);
  const [spiceLevel, setSpiceLevel] = useState('Medium');
  const [specialInstructions, setSpecialInstructions] = useState('');

  useEffect(() => {
    if (!selectedDish) return;
    setQuantity(1);
    const defaults: Record<string, { option: string; priceDelta: number }> = {};
    for (const c of selectedDish.customizations) {
      if (c.isDefault || !defaults[c.groupName]) {
        defaults[c.groupName] = { option: c.optionName, priceDelta: c.priceDelta };
      }
    }
    setSelectedCustoms(defaults);
    setSelectedAddons([]);
    setSpiceLevel(selectedDish.spiceLevels?.[1] || selectedDish.spiceLevels?.[0] || 'Medium');
    setSpecialInstructions('');
  }, [selectedDish]);

  const groupedCustomizations = selectedDish
    ? selectedDish.customizations.reduce<Record<string, typeof selectedDish.customizations>>(
        (acc, c) => {
          acc[c.groupName] = acc[c.groupName] || [];
          acc[c.groupName].push(c);
          return acc;
        },
        {}
      )
    : {};

  const customList = Object.entries(selectedCustoms).map(([group, val]) => ({
    group,
    option: val.option,
    priceDelta: val.priceDelta,
  }));

  const unitPrice = selectedDish
    ? calculateItemUnitPrice(
        selectedDish.price,
        selectedDish.discountPercent,
        customList.map((c) => c.priceDelta),
        selectedAddons.map((a) => a.price)
      )
    : 0;
  const lineTotal = unitPrice * quantity;

  const toggleAddon = (addon: { name: string; price: number }) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.name === addon.name)
        ? prev.filter((a) => a.name !== addon.name)
        : [...prev, addon]
    );
  };

  const handleAdd = () => {
    if (!selectedDish || !selectedDish.isAvailable) return;
    const cartKey = JSON.stringify({
      id: selectedDish.id,
      customs: customList,
      addons: selectedAddons.map((a) => a.name).sort(),
      spiceLevel,
      specialInstructions: specialInstructions.trim(),
    });
    addToCart({
      cartKey,
      foodItem: selectedDish,
      quantity,
      selectedCustomizations: customList,
      selectedAddons,
      spiceLevel,
      specialInstructions: specialInstructions.trim(),
      unitPrice,
    });
    setSelectedDish(null);
  };

  return (
    <AnimatePresence>
      {selectedDish && (
        <motion.div
          key="dish-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1B16]/55 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dish-modal-title"
        >
          <motion.div
            key={`dish-modal-${selectedDish.id}`}
            variants={LIQUID_MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="bg-white/95 backdrop-blur-2xl backdrop-saturate-180 border border-white shadow-[0_28px_64px_-16px_rgba(13,27,22,0.34),inset_0_1.5px_0_rgba(255,255,255,1)] text-[#143326] rounded-3xl max-w-3xl w-full overflow-hidden my-auto max-h-[92vh] flex flex-col"
          >
            <div className="relative h-56 sm:h-64 shrink-0 bg-[#EFF1EB] overflow-hidden">
              <motion.div
                initial={{ scale: 1.07 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-full"
              >
                <DishImage
                  src={selectedDish.imageUrl}
                  alt={selectedDish.name}
                  className="w-full h-full object-cover"
                />
              </motion.div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D1B16]/85 via-[#0D1B16]/30 to-transparent" />
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => setSelectedDish(null)}
                aria-label="Close food details"
                className="absolute top-4 right-4 w-10 h-10 rounded-full liquid-glass-pill text-white flex items-center justify-center hover:bg-white/30 transition-colors"
              >
                <X className="w-5 h-5" />
              </motion.button>
              <div className="absolute bottom-4 left-6 right-6 text-white">
                {(() => {
                  const badge = formatProductOfferBadge(selectedDish.discountPercent, selectedDish.offerLabel);
                  return badge ? (
                    <span className="inline-block mb-2 px-2.5 py-1 rounded-lg bg-[#9E2A2B] text-white text-[11px] font-bold tracking-wide shadow-sm">
                      {badge}
                    </span>
                  ) : null;
                })()}
                <div className="flex items-center gap-2 text-xs text-white/85 mb-1">
                  <span>{selectedDish.categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {selectedDish.prepTimeMinutes} min prep
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-[#D4A34F] text-[#D4A34F]" /> {selectedDish.ratingAvg.toFixed(1)} ({selectedDish.ratingCount})
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="dish-modal-title" className="text-2xl font-bold tracking-tight font-display">
                    {selectedDish.name}
                  </h2>
                  <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                    <span className="text-lg font-bold text-[#F6DFB2]">
                      {symbol}{calculateDiscountedPrice(selectedDish.price, selectedDish.discountPercent).toFixed(2)}
                    </span>
                    {selectedDish.discountPercent > 0 && (
                      <span className="text-xs text-white/70 line-through">
                        {symbol}{selectedDish.price.toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-white/92 backdrop-blur-xl">
              <p className="text-sm text-[#3B4E44] leading-relaxed">{selectedDish.description}</p>

              {/* Ingredients & Allergens */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3 border-y border-[#E6E9E0] text-xs">
                <div>
                  <span className="font-semibold text-[#143326] block mb-1">Key Ingredients</span>
                  <p className="text-[#5A6860]">{selectedDish.ingredients.join(' · ')}</p>
                </div>
                <div>
                  <span className="font-semibold text-[#143326] block mb-1">Allergens & Nutrition</span>
                  <p className="text-[#5A6860]">
                    {selectedDish.allergens.length > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#9E2A2B] font-medium">
                        <AlertCircle className="w-3.5 h-3.5" /> Contains: {selectedDish.allergens.join(', ')}
                      </span>
                    ) : (
                      'No major allergens listed'
                    )}
                    {selectedDish.calories ? ` · ${selectedDish.calories} kcal` : ''}
                  </p>
                </div>
              </div>

              {/* Portion / Size Customizations */}
              {Object.entries(groupedCustomizations).map(([groupName, options]) => (
                <div
                  key={groupName}
                  className="rounded-2xl p-4 bg-white/96 backdrop-blur-xl border border-[#E6E9E0] shadow-[0_6px_18px_-8px_rgba(20,51,38,0.08),inset_0_1px_0_rgba(255,255,255,1)]"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-semibold text-[#143326]">{groupName}</h3>
                    <span className="text-xs font-medium text-[#4A5C53]">Select one</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {options.map((opt) => {
                      const active = selectedCustoms[groupName]?.option === opt.optionName;
                      return (
                        <motion.button
                          key={opt.id}
                          whileTap={{ scale: 0.97 }}
                          type="button"
                          onClick={() =>
                            setSelectedCustoms((prev) => ({
                              ...prev,
                              [groupName]: { option: opt.optionName, priceDelta: opt.priceDelta },
                            }))
                          }
                          className={`px-4 py-3 rounded-xl border text-left transition-all flex items-center justify-between ${
                            active
                              ? 'border-[#9E2A2B] bg-[#FFF8F7] text-[#143326] ring-1 ring-[#9E2A2B] shadow-xs'
                              : 'border-[#D8DCD0] bg-white hover:border-[#9EB0A6] hover:bg-[#FAFBF8] text-[#143326]'
                          }`}
                        >
                          <span className="text-sm font-medium inline-flex items-center gap-2">
                            {active && <Check className="w-3.5 h-3.5 text-[#9E2A2B]" />}
                            {opt.optionName}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#4A5C53]">
                            {opt.priceDelta > 0 ? `+${symbol}${opt.priceDelta.toFixed(2)}` : 'Included'}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Spice Level */}
              {selectedDish.spiceLevels.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-semibold text-[#143326] inline-flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-[#9E2A2B]" /> Spice Level
                    </h3>
                  </div>
                  <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#EAECE4]/80 border border-white/70">
                    {selectedDish.spiceLevels.map((lvl) => {
                      const active = spiceLevel === lvl;
                      return (
                        <motion.button
                          key={lvl}
                          whileTap={{ scale: 0.94 }}
                          type="button"
                          onClick={() => setSpiceLevel(lvl)}
                          className={`relative px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-[#3B4E44] hover:text-[#143326]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="dish-spice-lens"
                              transition={LIQUID_SNAPPY_SPRING}
                              className="absolute inset-0 rounded-xl liquid-glass-lens-dark"
                            />
                          )}
                          <span className="relative z-10">{lvl}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Extra Toppings / Add-ons */}
              {selectedDish.addons.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-sm font-semibold text-[#143326]">Extra Toppings & Add-ons</h3>
                    <span className="text-xs text-[#5A6860]">Optional</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedDish.addons.map((addon) => {
                      const checked = selectedAddons.some((a) => a.name === addon.name);
                      return (
                        <motion.button
                          key={addon.id}
                          whileTap={{ scale: 0.97 }}
                          type="button"
                          onClick={() => toggleAddon({ name: addon.name, price: addon.price })}
                          className={`px-4 py-2.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                            checked
                              ? 'border-[#9E2A2B] bg-[#9E2A2B]/8 text-[#143326] ring-1 ring-[#9E2A2B]'
                              : 'border-[#E0E3D9] hover:border-[#B6BEB2] text-[#3B4E44]'
                          }`}
                        >
                          <span className="text-sm font-medium inline-flex items-center gap-2">
                            {checked && <Check className="w-3.5 h-3.5 text-[#9E2A2B]" />}
                            {addon.name}
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#5A6860]">
                            +{symbol}{addon.price.toFixed(2)}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Special Instructions */}
              <div>
                <label htmlFor="dish-special-instructions" className="block text-sm font-semibold text-[#143326] mb-2">
                  Special Kitchen Instructions
                </label>
                <textarea
                  id="dish-special-instructions"
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="E.g. Extra crispy, sauce on the side, nut allergy note..."
                  className="w-full rounded-xl border border-[#E0E3D9] px-3.5 py-2.5 text-sm text-[#143326] placeholder:text-[#8E9C94] focus:outline-none focus:ring-2 focus:ring-[#9E2A2B]"
                />
              </div>

              {/* Guest Reviews */}
              {selectedDish.reviews && selectedDish.reviews.length > 0 && (
                <div className="pt-2 border-t border-[#E6E9E0]">
                  <h3 className="text-sm font-semibold text-[#143326] mb-3">Recent Guest Reviews</h3>
                  <div className="space-y-2.5">
                    {selectedDish.reviews.slice(0, 3).map((rev) => (
                      <div key={rev.id} className="bg-[#F8F7F3] rounded-xl p-3 text-xs border border-[#E6E9E0]">
                        <div className="flex items-center justify-between text-[#143326] font-medium mb-1">
                          <span>{rev.customerName}</span>
                          <span className="inline-flex items-center gap-1 text-[#C6923A]">
                            <Star className="w-3.5 h-3.5 fill-[#C6923A]" /> {rev.rating}.0
                          </span>
                        </div>
                        <p className="text-[#4A5C53]">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Footer CTA */}
            <div className="p-4 sm:px-6 border-t border-white/75 bg-white/75 backdrop-blur-xl flex items-center justify-between gap-4 shrink-0">
              <QuantityStepper
                quantity={quantity}
                onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
                onIncrement={() => setQuantity((q) => Math.min(20, q + 1))}
                size="lg"
              />

              <motion.button
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                disabled={!selectedDish.isAvailable}
                onClick={handleAdd}
                className="liquid-specular-sweep flex-1 py-3 px-6 rounded-xl liquid-glass-crimson hover:brightness-110 disabled:opacity-50 text-white font-semibold text-sm transition-all flex items-center justify-between"
              >
                <span>{selectedDish.isAvailable ? 'Add to Cart' : 'Currently Unavailable'}</span>
                <motion.span
                  key={lineTotal}
                  initial={{ scale: 1.15 }}
                  animate={{ scale: 1 }}
                  transition={LIQUID_SNAPPY_SPRING}
                  className="font-mono tabular-nums"
                >
                  {symbol}{lineTotal.toFixed(2)}
                </motion.span>
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
