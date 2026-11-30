import { motion } from 'motion/react';
import { Star } from 'lucide-react';
import type { FoodItem } from '../types';
import { calculateDiscountedPrice, formatProductOfferBadge } from '../utils/orderMath';
import { DishImage } from './DishImage';
import { LiquidGlassCard } from './LiquidGlassCard';

interface DishCardProps {
  dish: FoodItem;
  currencySymbol: string;
  initialDelay: number;
  onSelect: (dish: FoodItem) => void;
  variant?: 'featured' | 'menu';
}

export function DishCard({
  dish,
  currencySymbol,
  initialDelay,
  onSelect,
  variant = 'menu',
}: DishCardProps) {
  const finalPrice = calculateDiscountedPrice(dish.price, dish.discountPercent);
  const offerBadge = formatProductOfferBadge(dish.discountPercent, dish.offerLabel);
  const isMenu = variant === 'menu';
  const TitleTag = isMenu ? 'h2' : 'h3';

  return (
    <LiquidGlassCard
      initialDelay={initialDelay}
      className={`group rounded-3xl flex flex-col ${isMenu && !dish.isAvailable ? 'opacity-65' : ''}`}
    >
      <div className="aspect-[4/3] bg-[#EFF1EB] relative overflow-hidden">
        <DishImage
          src={dish.imageUrl}
          alt={dish.name}
          className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-600 ease-out"
        />
        {offerBadge && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#9E2A2B] text-white text-[11px] font-bold tracking-wide shadow-sm">
            {offerBadge}
          </span>
        )}
        {isMenu && !dish.isAvailable && (
          <div className="absolute inset-0 bg-[#0D1B16]/55 backdrop-blur-xs flex items-center justify-center">
            <span className="text-xs font-bold uppercase tracking-wider text-white liquid-glass-pill px-3.5 py-1.5 rounded-xl">
              Sold Out Today
            </span>
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col relative z-10">
        <div className="flex items-center gap-2 text-xs text-[#5A6860] mb-1.5">
          <span>{dish.categoryName}</span>
          <span aria-hidden="true">·</span>
          {isMenu ? (
            <>
              <span>{dish.isVegetarian ? 'Vegetarian' : 'House Classic'}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#143326] font-medium">
                <Star className="w-3.5 h-3.5 fill-[#C6923A] text-[#C6923A]" />
                {dish.ratingAvg.toFixed(1)}
              </span>
            </>
          ) : (
            <span>{dish.prepTimeMinutes} min</span>
          )}
        </div>

        <TitleTag className="text-lg font-bold text-[#143326] mb-1.5 font-display">
          {dish.name}
        </TitleTag>
        <p className="text-sm text-[#4A5C53] line-clamp-2 mb-4 flex-1">{dish.description}</p>

        <div className="flex items-center justify-between pt-3 border-t border-[#143326]/10 gap-3">
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-base font-bold text-[#143326]">
              {currencySymbol}{finalPrice.toFixed(2)}
            </span>
            {dish.discountPercent > 0 && (
              <span className="text-xs text-[#8E9C94] line-through">
                {currencySymbol}{dish.price.toFixed(2)}
              </span>
            )}
          </div>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            disabled={isMenu && !dish.isAvailable}
            onClick={() => onSelect(dish)}
            className={`liquid-specular-sweep px-4 py-2 rounded-xl text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              isMenu
                ? 'liquid-glass-crimson hover:brightness-110 disabled:opacity-50'
                : 'liquid-glass-lens-dark hover:brightness-115'
            }`}
          >
            {isMenu ? (dish.isAvailable ? 'Customize & Add' : 'Unavailable') : 'Customize & Order'}
          </motion.button>
        </div>
      </div>
    </LiquidGlassCard>
  );
}
