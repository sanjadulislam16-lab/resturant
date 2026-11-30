import type { FoodItem, HeroOfferSlide } from '../types';
import { sanitizeDishImageUrl } from './imageUpload';

export const OFFER_LABEL_PRESETS = [
  'Mega Sale',
  'Black Friday Sale',
  'Flash Deal',
  'Chef Special',
  'Weekend Offer',
] as const;

export const DEFAULT_HERO_SLIDES: HeroOfferSlide[] = [
  {
    id: 'feast',
    eyebrow: 'Evening Chef Tasting · Limited Seating',
    headline: 'Open-Hearth Saffron Feast for Table or Delivery',
    subcopy: 'Complimentary Saffron Alphonso Mango Lassi on dine-in orders over $40 or 15% off pickup with EMBER15.',
    promoLabel: 'Code: EMBER15',
    imageUrl: '/src/assets/images/hero_saffron_ember_1795067718969.jpg',
    dishMatchName: 'Paneer Butter Masala',
    isActive: true,
  },
  {
    id: 'pizza',
    eyebrow: '72-Hour Fermented Sourdough',
    headline: 'Wood-Fired Burrata Margherita & Charred Basil',
    subcopy: 'Blistered at 850°F in our oak-fired brick oven with San Marzano tomatoes and cold-pressed olive oil.',
    promoLabel: 'Wood-Fired Favorite',
    imageUrl: '/src/assets/images/dish_woodfired_pizza_1795067719155.jpg',
    dishMatchName: 'Wood-Fired Burrata Margherita',
    isActive: true,
  },
  {
    id: 'biryani',
    eyebrow: 'Sealed Clay-Pot Dum Craft',
    headline: 'Royal Clay-Pot Kashmiri Saffron Biryani',
    subcopy: 'Aged basmati steamed under a golden pastry seal with caramelized shallots, rosewater, and toasted cashews.',
    promoLabel: 'House Signature',
    imageUrl: '/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg',
    dishMatchName: 'Royal Clay-Pot Saffron Biryani',
    isActive: true,
  },
  {
    id: 'burger',
    eyebrow: 'Charcoal Grill Special',
    headline: 'Ember Double Wagyu Smash & Aged Cheddar',
    subcopy: 'Seared over glowing hardwood embers on toasted brioche with smoked harissa aioli and crisp pickles.',
    promoLabel: 'Fresh Off The Grill',
    imageUrl: '/src/assets/images/dish_wagyu_burger_1795067718657.jpg',
    dishMatchName: 'Ember Double Smash Burger',
    isActive: true,
  },
  {
    id: 'drinks',
    eyebrow: 'Crafted Beverages & Desserts',
    headline: 'Alphonso Mango Lassi & Saffron Pistachio Treats',
    subcopy: 'Velvety chilled yogurt elixirs and warm cardamom sweets crafted to pair with every spice level.',
    promoLabel: 'Sweet Pairing',
    imageUrl: '/src/assets/images/dish_drinks_desserts_1795067719027.jpg',
    dishMatchName: 'Saffron Alphonso Mango Lassi',
    isActive: true,
  },
];

const FALLBACK_SLIDE_IMAGE = '/src/assets/images/hero_saffron_ember_1795067718969.jpg';

export function buildDefaultHeroSlides(menuItems: Array<Pick<FoodItem, 'id' | 'name'>> = []): HeroOfferSlide[] {
  return DEFAULT_HERO_SLIDES.map((slide) => {
    const matched = slide.dishMatchName
      ? menuItems.find((item) => item.name.toLowerCase() === slide.dishMatchName!.toLowerCase())
      : undefined;
    return {
      ...slide,
      foodItemId: matched?.id ?? null,
    };
  });
}

export function sanitizeHeroSlides(
  input: unknown,
  validFoodIds?: Set<number>
): HeroOfferSlide[] {
  if (!Array.isArray(input)) return [];
  const results: HeroOfferSlide[] = [];

  for (let i = 0; i < Math.min(input.length, 12); i++) {
    const raw = input[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    const headline = String(item.headline ?? '').trim().slice(0, 140);
    if (!headline) continue;

    const idRaw = String(item.id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const id = idRaw || `slide-${i + 1}-${Date.now().toString(36)}`;
    const eyebrow = String(item.eyebrow ?? '').trim().slice(0, 90) || 'Featured Special';
    const subcopy = String(item.subcopy ?? '').trim().slice(0, 260);
    const promoLabel = String(item.promoLabel ?? '').trim().slice(0, 48) || 'Special Offer';
    const safeImg =
      sanitizeDishImageUrl(typeof item.imageUrl === 'string' ? item.imageUrl : '') ??
      FALLBACK_SLIDE_IMAGE;

    let foodItemId: number | null = null;
    if (item.foodItemId !== null && item.foodItemId !== undefined && item.foodItemId !== '') {
      const parsedId = Number(item.foodItemId);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        if (!validFoodIds || validFoodIds.has(parsedId)) {
          foodItemId = parsedId;
        }
      }
    }

    const dishMatchName =
      typeof item.dishMatchName === 'string' && item.dishMatchName.trim()
        ? item.dishMatchName.trim().slice(0, 120)
        : null;

    results.push({
      id,
      eyebrow,
      headline,
      subcopy,
      promoLabel,
      imageUrl: safeImg,
      foodItemId,
      dishMatchName,
      isActive: item.isActive !== false,
    });
  }

  return results;
}

export function resolveSlideLinkedDish(
  slide: Pick<HeroOfferSlide, 'foodItemId' | 'dishMatchName'>,
  menuItems: FoodItem[]
): FoodItem | undefined {
  if (menuItems.length === 0) return undefined;
  if (slide.foodItemId) {
    const byId = menuItems.find((m) => m.id === slide.foodItemId);
    if (byId) return byId;
  }
  if (slide.dishMatchName) {
    const target = slide.dishMatchName.trim().toLowerCase();
    const byName = menuItems.find((m) => m.name.trim().toLowerCase() === target);
    if (byName) return byName;
  }
  return menuItems.find((m) => m.isFeatured && m.isAvailable) || menuItems[0];
}

export function getActiveHeroSlides(
  slides: HeroOfferSlide[] | null | undefined,
  menuItems: FoodItem[] = []
): HeroOfferSlide[] {
  if (Array.isArray(slides) && slides.length > 0) {
    const active = slides.filter((s) => s.isActive !== false);
    if (active.length > 0) return active;
  }
  return buildDefaultHeroSlides(menuItems);
}
