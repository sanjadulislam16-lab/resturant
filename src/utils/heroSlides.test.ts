import test from 'node:test';
import assert from 'node:assert/strict';
import type { FoodItem } from '../types';
import {
  buildDefaultHeroSlides,
  getActiveHeroSlides,
  resolveSlideLinkedDish,
  sanitizeHeroSlides,
} from './heroSlides';

const SAMPLE_DISHES: FoodItem[] = [
  {
    id: 1,
    categoryId: 1,
    categoryName: 'Curry',
    categorySlug: 'curry',
    slug: 'paneer-butter-masala',
    name: 'Paneer Butter Masala',
    description: 'Rich tomato cream',
    price: 18,
    discountPercent: 0,
    offerLabel: null,
    imageUrl: '/src/assets/images/hero_saffron_ember_1795067718969.jpg',
    isAvailable: true,
    isFeatured: true,
    isVegetarian: true,
    stockQuantity: 20,
    prepTimeMinutes: 15,
    ingredients: ['Paneer'],
    allergens: ['Dairy'],
    spiceLevels: ['Medium'],
    ratingAvg: 4.8,
    ratingCount: 12,
    customizations: [],
    addons: [],
  },
  {
    id: 5,
    categoryId: 5,
    categoryName: 'Special Offers',
    categorySlug: 'special-offers',
    slug: 'ember-double-smash-burger',
    name: 'Ember Double Smash Burger',
    description: 'Charcoal seared',
    price: 16,
    discountPercent: 25,
    offerLabel: 'Black Friday Sale',
    imageUrl: '/src/assets/images/dish_wagyu_burger_1795067718657.jpg',
    isAvailable: true,
    isFeatured: true,
    isVegetarian: false,
    stockQuantity: 15,
    prepTimeMinutes: 14,
    ingredients: ['Beef'],
    allergens: [],
    spiceLevels: ['Medium'],
    ratingAvg: 4.9,
    ratingCount: 25,
    customizations: [],
    addons: [],
  },
];

test('sanitizeHeroSlides rejects invalid URLs and unknown foodItemIds safely', () => {
  const validIds = new Set([1, 5]);
  const sanitized = sanitizeHeroSlides(
    [
      {
        id: 'black-friday',
        eyebrow: 'Black Friday',
        headline: 'Black Friday Wagyu Burger 25% Off',
        subcopy: 'Limited time hearth special',
        promoLabel: 'Black Friday Sale',
        imageUrl: 'javascript:alert(1)',
        foodItemId: 5,
        isActive: true,
      },
      {
        id: 'bad-dish',
        headline: 'Unknown Dish Slide',
        imageUrl: 'https://example.com/banner.jpg',
        foodItemId: 999,
        isActive: false,
      },
      {
        headline: '   ', // empty headline skipped
      },
    ],
    validIds
  );

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].foodItemId, 5);
  assert.equal(sanitized[0].imageUrl, '/src/assets/images/hero_saffron_ember_1795067718969.jpg');
  assert.equal(sanitized[1].foodItemId, null);
  assert.equal(sanitized[1].imageUrl, 'https://example.com/banner.jpg');
  assert.equal(sanitized[1].isActive, false);
});

test('buildDefaultHeroSlides binds seeded food item IDs and getActiveHeroSlides filters inactive slides', () => {
  const defaults = buildDefaultHeroSlides(SAMPLE_DISHES);
  const paneerSlide = defaults.find((s) => s.dishMatchName === 'Paneer Butter Masala');
  const burgerSlide = defaults.find((s) => s.dishMatchName === 'Ember Double Smash Burger');
  assert.equal(paneerSlide?.foodItemId, 1);
  assert.equal(burgerSlide?.foodItemId, 5);

  const active = getActiveHeroSlides(
    [
      { ...defaults[0], isActive: false },
      { ...defaults[1], isActive: true },
    ],
    SAMPLE_DISHES
  );
  assert.equal(active.length, 1);
  assert.equal(active[0].id, defaults[1].id);

  const fallback = getActiveHeroSlides([{ ...defaults[0], isActive: false }], SAMPLE_DISHES);
  assert.equal(fallback.length, defaults.length);
});

test('resolveSlideLinkedDish prefers foodItemId then dishMatchName then featured dish', () => {
  const byId = resolveSlideLinkedDish({ foodItemId: 5, dishMatchName: 'Paneer Butter Masala' }, SAMPLE_DISHES);
  assert.equal(byId?.id, 5);

  const byName = resolveSlideLinkedDish({ foodItemId: null, dishMatchName: 'Paneer Butter Masala' }, SAMPLE_DISHES);
  assert.equal(byName?.id, 1);

  const byFallback = resolveSlideLinkedDish({ foodItemId: 999, dishMatchName: 'Missing Dish' }, SAMPLE_DISHES);
  assert.equal(byFallback?.id, 1);
});
