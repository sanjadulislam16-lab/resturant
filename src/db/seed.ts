import bcrypt from 'bcryptjs';
import { count, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { ensurePostgresSchemaTables } from './ensureSchemaTables.ts';
import { resolveDbTarget } from '../utils/dbUrl.ts';
import { buildDefaultHeroSlides } from '../utils/heroSlides.ts';
import {
  addons,
  auditLogs,
  customerAddresses,
  customers,
  deliveryAssignments,
  foodCategories,
  foodCustomizations,
  foodItems,
  invoices,
  loyaltyPoints,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  permissions,
  promotions,
  qrCodes,
  restaurantSettings,
  restaurantTables,
  restaurants,
  reviews,
  rewards,
  roles,
  staff,
  users,
  waiterRequests,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function ensureSchemaColumns(): Promise<void> {
  const existing = await db.execute(sql`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (table_name = 'restaurant_settings' AND column_name = 'hero_slides')
        OR (table_name = 'food_items' AND column_name = 'offer_label')
        OR (table_name = 'orders' AND column_name IN ('manual_discount_percent', 'manual_discount_label'))
      )
  `);
  const found = new Set(
    (existing.rows as Array<{ table_name: string; column_name: string }>).map(
      (r) => `${r.table_name}.${r.column_name}`
    )
  );
  if (
    found.has('restaurant_settings.hero_slides') &&
    found.has('food_items.offer_label') &&
    found.has('orders.manual_discount_percent') &&
    found.has('orders.manual_discount_label')
  ) {
    return;
  }

  try {
    if (!found.has('restaurant_settings.hero_slides')) {
      await db.execute(
        sql`ALTER TABLE restaurant_settings ADD COLUMN IF NOT EXISTS hero_slides jsonb NOT NULL DEFAULT '[]'::jsonb`
      );
    }
    if (!found.has('food_items.offer_label')) {
      await db.execute(sql`ALTER TABLE food_items ADD COLUMN IF NOT EXISTS offer_label text`);
    }
    if (!found.has('orders.manual_discount_percent')) {
      await db.execute(
        sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS manual_discount_percent integer NOT NULL DEFAULT 0`
      );
    }
    if (!found.has('orders.manual_discount_label')) {
      await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS manual_discount_label text`);
    }
  } catch (err) {
    console.warn('Skipping schema column auto-migration (manage schema via UpdateSchema):', err);
  }
}

async function ensureHeroSlidesAndOffersSeeded(): Promise<void> {
  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return;
  const [settingsRow] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, restaurant.id))
    .limit(1);
  const allItems = await db.select().from(foodItems);

  if (settingsRow && (!Array.isArray(settingsRow.heroSlides) || settingsRow.heroSlides.length === 0)) {
    const defaultSlides = buildDefaultHeroSlides(allItems);
    await db
      .update(restaurantSettings)
      .set({ heroSlides: defaultSlides, updatedAt: new Date() })
      .where(eq(restaurantSettings.id, settingsRow.id));
  }

  const feastCombo = allItems.find((it) => it.slug === 'fire-kitchen-feast-for-two');
  if (feastCombo && feastCombo.discountPercent > 0 && !feastCombo.offerLabel) {
    await db
      .update(foodItems)
      .set({ offerLabel: 'Mega Sale' })
      .where(eq(foodItems.id, feastCombo.id));
  }
}

async function runSeed(): Promise<void> {
  if (resolveDbTarget(process.env).mode === 'connection_string') {
    await ensurePostgresSchemaTables();
  }
  await ensureSchemaColumns();
  const existing = await db.select({ total: count() }).from(restaurants);
  if (Number(existing[0]?.total ?? 0) > 0) {
    await ensureHistoricalOrdersSeeded();
    await ensureHeroSlidesAndOffersSeeded();
    return;
  }

  // 1. Roles
  const insertedRoles = await db
    .insert(roles)
    .values([
      { name: 'super_admin', label: 'Super Admin', description: 'Full platform, billing, staff, and settings control' },
      { name: 'owner', label: 'Restaurant Owner', description: 'Executive analytics, financials, and multi-branch control' },
      { name: 'manager', label: 'Floor & Shift Manager', description: 'Orders, floor tables, menu availability, and staff shifts' },
      { name: 'kitchen', label: 'Kitchen Staff', description: 'Kitchen Display System (KDS) and food preparation workflow' },
      { name: 'waiter', label: 'Waiter / Floor Staff', description: 'Assigned tables, waiter calls, serving, and bill requests' },
      { name: 'delivery', label: 'Delivery Courier', description: 'Delivery queue, dispatch status, and handoff confirmation' },
      { name: 'customer', label: 'Customer', description: 'Online ordering, QR table dining, rewards, and live tracking' },
    ])
    .returning();

  const roleMap = new Map(insertedRoles.map((r) => [r.name, r.id]));

  await db.insert(permissions).values([
    { roleId: roleMap.get('super_admin')!, resource: 'all', canRead: true, canWrite: true, canDelete: true },
    { roleId: roleMap.get('manager')!, resource: 'orders', canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get('kitchen')!, resource: 'kitchen', canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get('waiter')!, resource: 'floor', canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get('delivery')!, resource: 'delivery', canRead: true, canWrite: true, canDelete: false },
  ]);

  // 2. Restaurant & Settings
  const [restaurant] = await db
    .insert(restaurants)
    .values({
      slug: 'the-sun-developer',
      name: 'The Sun Developer',
      tagline: 'Contemporary Fire-Kitchen & Dining Room',
      description:
        'An open-hearth culinary house pairing slow-simmered saffron curries, blistered wood-fired sourdough pizzas, and charcoal-seared classics with seamless table QR and live delivery orchestration.',
      address: '418 Mercer Street, Culinary District, NY 10013',
      phone: '+1 (212) 555-0194',
      email: 'concierge@saffronember.com',
      openingHours: 'Daily 08:00 AM – 11:30 PM',
      currency: 'USD',
      currencySymbol: '$',
    })
    .returning();

  await db.insert(restaurantSettings).values({
    restaurantId: restaurant.id,
    taxRatePercent: '8.50',
    serviceChargePercent: '5.00',
    baseDeliveryFee: '4.50',
    freeDeliveryThreshold: '45.00',
    deliveryZones: [
      { name: 'Central District', fee: 3.5, etaMinutes: 25 },
      { name: 'Midtown Core', fee: 4.5, etaMinutes: 35 },
      { name: 'Riverside North', fee: 6.0, etaMinutes: 45 },
    ],
    pointsPerDollar: 10,
    pointValueInCents: 1,
    minRedeemPoints: 100,
    maxRedeemPercent: 50,
    paymentMethods: ['card', 'cash', 'bkash', 'nagad', 'rocket', 'bank_transfer'],
    announcementText: 'Complimentary Saffron Mango Lassi on dine-in orders over $40 · Use code EMBER15 for 15% off online pickup.',
    autoAcceptOrders: false,
  });

  // 3. Users & Staff & Customers
  const passwordHash = await bcrypt.hash('SaffronDemo2026!', 10);
  const superAdminPasswordHash = await bcrypt.hash('sanjadul@19091', 10);
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'local-admin-01',
        email: 'sanjadulislamsun15@gmail.com',
        name: 'Aarav Mehta',
        phone: '+12125550101',
        passwordHash: superAdminPasswordHash,
        roleId: roleMap.get('super_admin'),
        roleName: 'super_admin',
      },
      {
        uid: 'local-kitchen-01',
        email: 'kitchen@saffronember.com',
        name: 'Chef Elena Vance',
        phone: '+12125550102',
        passwordHash,
        roleId: roleMap.get('kitchen'),
        roleName: 'kitchen',
      },
      {
        uid: 'local-staff-01',
        email: 'staff@saffronember.com',
        name: 'Marcus Reed',
        phone: '+12125550103',
        passwordHash,
        roleId: roleMap.get('waiter'),
        roleName: 'waiter',
      },
      {
        uid: 'local-delivery-01',
        email: 'courier@saffronember.com',
        name: 'Tariq Hassan',
        phone: '+12125550104',
        passwordHash,
        roleId: roleMap.get('delivery'),
        roleName: 'delivery',
      },
      {
        uid: 'local-customer-01',
        email: 'guest@saffronember.com',
        name: 'Nadia Rahman',
        phone: '+12125550188',
        passwordHash,
        roleId: roleMap.get('customer'),
        roleName: 'customer',
      },
    ])
    .returning();

  const userByEmail = new Map(insertedUsers.map((u) => [u.email, u]));

  const insertedStaff = await db
    .insert(staff)
    .values([
      {
        userId: userByEmail.get('sanjadulislamsun15@gmail.com')!.id,
        restaurantId: restaurant.id,
        name: 'Aarav Mehta',
        email: 'sanjadulislamsun15@gmail.com',
        phone: '+12125550101',
        role: 'super_admin',
        shiftStatus: 'on_duty',
        assignedZone: 'All Operations',
        ordersHandled: 148,
        avgServeMinutes: 11,
      },
      {
        userId: userByEmail.get('kitchen@saffronember.com')!.id,
        restaurantId: restaurant.id,
        name: 'Chef Elena Vance',
        email: 'kitchen@saffronember.com',
        phone: '+12125550102',
        role: 'kitchen',
        shiftStatus: 'on_duty',
        assignedZone: 'Wood Hearth & Curry Pass',
        ordersHandled: 214,
        avgServeMinutes: 13,
      },
      {
        userId: userByEmail.get('staff@saffronember.com')!.id,
        restaurantId: restaurant.id,
        name: 'Marcus Reed',
        email: 'staff@saffronember.com',
        phone: '+12125550103',
        role: 'waiter',
        shiftStatus: 'on_duty',
        assignedZone: 'Main Dining',
        ordersHandled: 186,
        avgServeMinutes: 12,
      },
      {
        userId: userByEmail.get('courier@saffronember.com')!.id,
        restaurantId: restaurant.id,
        name: 'Tariq Hassan',
        email: 'courier@saffronember.com',
        phone: '+12125550104',
        role: 'delivery',
        shiftStatus: 'on_duty',
        assignedZone: 'Central District',
        ordersHandled: 94,
        avgServeMinutes: 24,
      },
    ])
    .returning();

  const waiterStaff = insertedStaff.find((s) => s.role === 'waiter')!;
  const courierStaff = insertedStaff.find((s) => s.role === 'delivery')!;

  const [demoCustomer] = await db
    .insert(customers)
    .values({
      userId: userByEmail.get('guest@saffronember.com')!.id,
      name: 'Nadia Rahman',
      email: 'guest@saffronember.com',
      phone: '+12125550188',
      birthday: '1995-05-14',
      referralCode: 'NADIA-SE26',
      membershipTier: 'Gold',
      totalPoints: 2340,
      lifetimeSpend: '428.50',
      totalOrders: 9,
    })
    .returning();

  await db.insert(customerAddresses).values([
    {
      customerId: demoCustomer.id,
      label: 'Home',
      street: '74 Crosby Street',
      apartment: 'Apt 4B',
      city: 'New York, NY',
      zone: 'Central District',
      instructions: 'Call on arrival at front intercom.',
      isDefault: true,
    },
    {
      customerId: demoCustomer.id,
      label: 'Studio Office',
      street: '215 Hudson Street',
      apartment: 'Suite 900',
      city: 'New York, NY',
      zone: 'Midtown Core',
      instructions: 'Leave with lobby reception.',
      isDefault: false,
    },
  ]);

  await db.insert(loyaltyPoints).values([
    {
      customerId: demoCustomer.id,
      pointsDelta: 1500,
      type: 'earned',
      description: 'Accumulated dining & online ordering points',
    },
    {
      customerId: demoCustomer.id,
      pointsDelta: 500,
      type: 'birthday_bonus',
      description: 'Annual Gold Member Birthday Bonus',
    },
    {
      customerId: demoCustomer.id,
      pointsDelta: 340,
      type: 'referral_bonus',
      description: 'Referred 2 friends to The Sun Developer',
    },
  ]);

  // 4. Categories (All 10 Requested Categories)
  const insertedCategories = await db
    .insert(foodCategories)
    .values([
      { restaurantId: restaurant.id, slug: 'breakfast', name: 'Breakfast', description: 'Morning hearth plates & artisan chai', sortOrder: 1 },
      { restaurantId: restaurant.id, slug: 'lunch', name: 'Lunch', description: 'Midday curries, grain bowls & flatbreads', sortOrder: 2 },
      { restaurantId: restaurant.id, slug: 'dinner', name: 'Dinner', description: 'Signature saffron mains & slow-cooked pots', sortOrder: 3 },
      { restaurantId: restaurant.id, slug: 'fast-food', name: 'Fast Food', description: 'Crispy street bites & charcoal skewers', sortOrder: 4 },
      { restaurantId: restaurant.id, slug: 'pizza', name: 'Pizza', description: '72-hour fermented wood-fired sourdough pies', sortOrder: 5 },
      { restaurantId: restaurant.id, slug: 'burgers', name: 'Burgers', description: 'Dry-aged double-seared smash burgers', sortOrder: 6 },
      { restaurantId: restaurant.id, slug: 'rice-biryani', name: 'Rice & Biryani', description: 'Clay-pot saffron dum biryani & fragrant rice', sortOrder: 7 },
      { restaurantId: restaurant.id, slug: 'drinks', name: 'Drinks', description: 'Mango lassi, cold brews & botanical coolers', sortOrder: 8 },
      { restaurantId: restaurant.id, slug: 'desserts', name: 'Desserts', description: 'Warm tarts, cardamom custards & gelato', sortOrder: 9 },
      { restaurantId: restaurant.id, slug: 'special-offers', name: 'Special Offers', description: 'Chef combos & limited seasonal specials', sortOrder: 10 },
    ])
    .returning();

  const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));

  const IMG_HERO = '/src/assets/images/hero_saffron_ember_1795067718969.jpg';
  const IMG_MASALA = '/src/assets/images/dish_butter_masala_1795067719023.jpg';
  const IMG_PIZZA = '/src/assets/images/dish_woodfired_pizza_1795067719155.jpg';
  const IMG_BURGER = '/src/assets/images/dish_wagyu_burger_1795067718657.jpg';
  const IMG_BIRYANI = '/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg';
  const IMG_DRINK_DESSERT = '/src/assets/images/dish_drinks_desserts_1795067719027.jpg';

  // 5. Food Items
  const insertedItems = await db
    .insert(foodItems)
    .values([
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('dinner')!,
        slug: 'paneer-butter-masala',
        name: 'Paneer Butter Masala',
        description:
          'Hand-pressed paneer cubes simmered in velvety Kashmiri tomato-cashew gravy finished with saffron threads, cultured butter, and charred garlic naan.',
        price: '16.50',
        discountPercent: 0,
        imageUrl: IMG_MASALA,
        isAvailable: true,
        isFeatured: true,
        isVegetarian: true,
        stockQuantity: 42,
        prepTimeMinutes: 16,
        calories: 620,
        ingredients: ['Artisan Paneer', 'San Marzano Tomatoes', 'Kashmiri Saffron', 'Cultured Butter', 'Cashew Cream', 'Fenugreek Leaves'],
        allergens: ['Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.90',
        ratingCount: 64,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('pizza')!,
        slug: 'woodfired-margherita-sourdough',
        name: 'Wood-Fired Burrata Margherita',
        description:
          'Blistered 72-hour fermented sourdough crust topped with crushed San Marzano tomatoes, creamy buffalo mozzarella, garden basil, and cold-pressed olive oil.',
        price: '19.00',
        discountPercent: 0,
        imageUrl: IMG_PIZZA,
        isAvailable: true,
        isFeatured: true,
        isVegetarian: true,
        stockQuantity: 28,
        prepTimeMinutes: 14,
        calories: 780,
        ingredients: ['Sourdough Flour', 'San Marzano Tomato', 'Buffalo Mozzarella', 'Fresh Basil', 'Extra Virgin Olive Oil'],
        allergens: ['Gluten', 'Dairy'],
        spiceLevels: ['Mild', 'Medium'],
        ratingAvg: '4.85',
        ratingCount: 51,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('burgers')!,
        slug: 'ember-wagyu-smash-burger',
        name: 'Ember Double Smash Burger',
        description:
          'Double seared prime beef patties with aged sharp cheddar, pickled shallots, arugula, and smoky chipotle ember glaze on toasted brioche with herb fries.',
        price: '18.50',
        discountPercent: 10,
        imageUrl: IMG_BURGER,
        isAvailable: true,
        isFeatured: true,
        isVegetarian: false,
        stockQuantity: 35,
        prepTimeMinutes: 15,
        calories: 890,
        ingredients: ['Prime Beef', 'Aged Cheddar', 'Brioche Bun', 'Smoky Ember Sauce', 'Rosemary Fries'],
        allergens: ['Gluten', 'Dairy', 'Eggs'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.92',
        ratingCount: 83,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('rice-biryani')!,
        slug: 'royal-hyderabadi-dum-biryani',
        name: 'Royal Clay-Pot Saffron Biryani',
        description:
          'Aged basmati rice steamed under pastry seal in an earthen handi with roasted whole spices, caramelized shallots, toasted cashews, mint, and cucumber raita.',
        price: '21.00',
        discountPercent: 0,
        imageUrl: IMG_BIRYANI,
        isAvailable: true,
        isFeatured: true,
        isVegetarian: false,
        stockQuantity: 30,
        prepTimeMinutes: 22,
        calories: 740,
        ingredients: ['Aged Basmati Rice', 'Saffron Infusion', 'Caramelized Onions', 'Toasted Cashews', 'Mint', 'Cucumber Raita'],
        allergens: ['Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.95',
        ratingCount: 92,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('drinks')!,
        slug: 'saffron-alphonso-mango-lassi',
        name: 'Saffron Alphonso Mango Lassi',
        description:
          'Chilled stone-churned yogurt blended with ripe Alphonso mango puree, Kashmiri saffron strands, crushed green cardamom, and roasted pistachios.',
        price: '7.50',
        discountPercent: 0,
        imageUrl: IMG_DRINK_DESSERT,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: true,
        stockQuantity: 60,
        prepTimeMinutes: 5,
        calories: 240,
        ingredients: ['Alphonso Mango', 'Artisan Yogurt', 'Saffron', 'Green Cardamom', 'Pistachios'],
        allergens: ['Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild'],
        ratingAvg: '4.88',
        ratingCount: 38,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('desserts')!,
        slug: 'dark-chocolate-pistachio-tart',
        name: 'Dark Chocolate Pistachio Tart',
        description:
          'Warm 70% Valrhona dark chocolate ganache tart in a cocoa sablé shell finished with sea salt flakes and toasted Sicilian pistachio crumble.',
        price: '11.50',
        discountPercent: 0,
        imageUrl: IMG_DRINK_DESSERT,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: true,
        stockQuantity: 18,
        prepTimeMinutes: 8,
        calories: 430,
        ingredients: ['70% Dark Chocolate', 'Roasted Pistachios', 'Cultured Butter', 'Cocoa Pastry', 'Sea Salt'],
        allergens: ['Gluten', 'Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild'],
        ratingAvg: '4.91',
        ratingCount: 44,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('breakfast')!,
        slug: 'hearth-shakshuka-flatbread',
        name: 'Wood-Hearth Shakshuka & Flatbread',
        description:
          'Two farm eggs poached in smoky roasted pepper and spiced tomato ragout, topped with whipped feta and served straight with blistered hearth flatbread.',
        price: '14.50',
        discountPercent: 0,
        imageUrl: IMG_HERO,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: true,
        stockQuantity: 25,
        prepTimeMinutes: 12,
        calories: 510,
        ingredients: ['Farm Eggs', 'Charred Bell Peppers', 'Whipped Feta', 'Wood-Fired Flatbread', 'Zaatar'],
        allergens: ['Gluten', 'Dairy', 'Eggs'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.78',
        ratingCount: 29,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('lunch')!,
        slug: 'charred-chicken-saffron-bowl',
        name: 'Charred Herb Chicken & Saffron Bowl',
        description:
          'Charcoal-grilled free-range chicken thighs over fragrant saffron rice, pickled cucumber, hummus, and warm flatbread.',
        price: '17.00',
        discountPercent: 0,
        imageUrl: IMG_HERO,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: false,
        stockQuantity: 32,
        prepTimeMinutes: 14,
        calories: 640,
        ingredients: ['Free-Range Chicken', 'Saffron Rice', 'Chickpea Hummus', 'Fresh Herbs', 'Lemon'],
        allergens: ['Sesame'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.82',
        ratingCount: 41,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('fast-food')!,
        slug: 'crispy-ember-fries-sliders',
        name: 'Crispy Loaded Ember Fries & Sliders',
        description:
          'Hand-cut rosemary fries tossed with ember spice dust alongside twin mini smash sliders and house garlic aioli.',
        price: '13.50',
        discountPercent: 0,
        imageUrl: IMG_BURGER,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: false,
        stockQuantity: 45,
        prepTimeMinutes: 10,
        calories: 690,
        ingredients: ['Russet Potatoes', 'Beef Sliders', 'Aged Cheddar', 'Rosemary', 'Garlic Aioli'],
        allergens: ['Gluten', 'Dairy', 'Eggs'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.74',
        ratingCount: 33,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('pizza')!,
        slug: 'smoky-harissa-pepperoni-pie',
        name: 'Smoky Harissa & Pepperoni Sourdough',
        description:
          'Crisp artisan pepperoni cups, hot honey drizzle, harissa tomato base, and aged provolone baked at 850°F.',
        price: '21.50',
        discountPercent: 0,
        imageUrl: IMG_PIZZA,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: false,
        stockQuantity: 22,
        prepTimeMinutes: 15,
        calories: 860,
        ingredients: ['Sourdough Crust', 'Pepperoni', 'Harissa Sauce', 'Provolone', 'Hot Honey'],
        allergens: ['Gluten', 'Dairy'],
        spiceLevels: ['Medium', 'Hot'],
        ratingAvg: '4.89',
        ratingCount: 47,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('rice-biryani')!,
        slug: 'paneer-subz-dum-biryani',
        name: 'Charred Paneer & Vegetable Dum Biryani',
        description:
          'Slow-cooked saffron basmati layered with smoky paneer, seasonal vegetables, rose water, and mint raita.',
        price: '18.00',
        discountPercent: 0,
        imageUrl: IMG_BIRYANI,
        isAvailable: true,
        isFeatured: false,
        isVegetarian: true,
        stockQuantity: 24,
        prepTimeMinutes: 20,
        calories: 680,
        ingredients: ['Basmati Rice', 'Paneer', 'Seasonal Vegetables', 'Saffron', 'Rose Water'],
        allergens: ['Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.84',
        ratingCount: 27,
      },
      {
        restaurantId: restaurant.id,
        categoryId: catMap.get('special-offers')!,
        slug: 'fire-kitchen-feast-for-two',
        name: 'Fire-Kitchen Feast Combo for Two',
        description:
          'Includes 1 Paneer Butter Masala, 1 Royal Clay-Pot Biryani, 2 Garlic Naans, and 2 Saffron Mango Lassis at 20% bundle savings.',
        price: '44.00',
        discountPercent: 20,
        offerLabel: 'Mega Sale',
        imageUrl: IMG_HERO,
        isAvailable: true,
        isFeatured: true,
        isVegetarian: false,
        stockQuantity: 6, // Low-stock alert trigger for Admin Dashboard!
        prepTimeMinutes: 24,
        calories: 1620,
        ingredients: ['Paneer Butter Masala', 'Clay-Pot Biryani', 'Garlic Naan', 'Mango Lassi'],
        allergens: ['Gluten', 'Dairy', 'Tree Nuts'],
        spiceLevels: ['Mild', 'Medium', 'Hot'],
        ratingAvg: '4.96',
        ratingCount: 58,
      },
    ])
    .returning();

  // Add Customizations (Half/Full, Size) and Addons to every item
  for (const item of insertedItems) {
    const isCurryOrBiryani =
      item.slug.includes('masala') || item.slug.includes('biryani') || item.slug.includes('bowl');
    const isPizza = item.slug.includes('pizza') || item.slug.includes('margherita') || item.slug.includes('pie');

    if (isCurryOrBiryani) {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: 'Portion', optionName: 'Half', priceDelta: '0.00', isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: 'Portion', optionName: 'Full', priceDelta: '6.00', isDefault: false, isRequired: true },
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: 'Add Cheese', price: '2.00', isAvailable: true },
        { foodItemId: item.id, name: 'Add Extra Sauce', price: '1.50', isAvailable: true },
        { foodItemId: item.id, name: 'Extra Garlic Naan', price: '3.00', isAvailable: true },
      ]);
    } else if (isPizza) {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: 'Size', optionName: '10" Classic', priceDelta: '0.00', isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: 'Size', optionName: '14" Shareable', priceDelta: '7.00', isDefault: false, isRequired: true },
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: 'Extra Burrata Cheese', price: '3.50', isAvailable: true },
        { foodItemId: item.id, name: 'Truffle Chili Oil Drizzle', price: '2.00', isAvailable: true },
        { foodItemId: item.id, name: 'Crispy Prosciutto', price: '4.00', isAvailable: true },
      ]);
    } else {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: 'Portion', optionName: 'Regular', priceDelta: '0.00', isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: 'Portion', optionName: 'Large', priceDelta: '4.50', isDefault: false, isRequired: true },
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: 'Add Cheese', price: '2.00', isAvailable: true },
        { foodItemId: item.id, name: 'Add Extra Sauce', price: '1.50', isAvailable: true },
      ]);
    }
  }

  // 6. Tables & QR Codes
  const tableSeeds = [
    { tableNumber: 'T01', label: 'Table 01 · Window', capacity: 2, zone: 'Main Dining', status: 'available', posX: 0, posY: 0, shape: 'square' },
    { tableNumber: 'T02', label: 'Table 02 · Window', capacity: 4, zone: 'Main Dining', status: 'preparing', posX: 1, posY: 0, shape: 'square', currentGuestName: 'Elena & Sam' },
    { tableNumber: 'T03', label: 'Table 03 · Center', capacity: 4, zone: 'Main Dining', status: 'food_served', posX: 2, posY: 0, shape: 'round', currentGuestName: 'Liam Chen' },
    { tableNumber: 'T04', label: 'Table 04 · Hearthside', capacity: 6, zone: 'Main Dining', status: 'bill_requested', posX: 3, posY: 0, shape: 'rectangle', currentGuestName: 'Priya Patel' },
    { tableNumber: 'T05', label: 'Table 05 · Chef Counter', capacity: 2, zone: 'Chef Counter', status: 'available', posX: 0, posY: 1, shape: 'round' },
    { tableNumber: 'T06', label: 'Table 06 · Chef Counter', capacity: 2, zone: 'Chef Counter', status: 'occupied', posX: 1, posY: 1, shape: 'round', currentGuestName: 'David Kim' },
    { tableNumber: 'T07', label: 'Table 07 · Courtyard', capacity: 4, zone: 'Patio', status: 'available', posX: 2, posY: 1, shape: 'square' },
    { tableNumber: 'T08', label: 'Table 08 · Courtyard', capacity: 4, zone: 'Patio', status: 'ordering', posX: 3, posY: 1, shape: 'square', currentGuestName: 'Maya Lin' },
    { tableNumber: 'T09', label: 'Table 09 · Ember Booth', capacity: 6, zone: 'Private Lounge', status: 'available', posX: 0, posY: 2, shape: 'rectangle' },
    { tableNumber: 'T10', label: 'Table 10 · Ember Booth', capacity: 8, zone: 'Private Lounge', status: 'available', posX: 1, posY: 2, shape: 'rectangle' },
  ];

  const insertedTables = await db
    .insert(restaurantTables)
    .values(
      tableSeeds.map((t) => ({
        ...t,
        restaurantId: restaurant.id,
        assignedStaffId: waiterStaff.id,
      }))
    )
    .returning();

  const tableMap = new Map(insertedTables.map((t) => [t.tableNumber, t]));

  await db.insert(qrCodes).values(
    insertedTables.map((t) => ({
      restaurantId: restaurant.id,
      tableId: t.id,
      codeToken: `qr-${t.tableNumber.toLowerCase()}-${restaurant.slug}`,
      targetPath: `/?table=${t.tableNumber}`,
      scansCount: t.status === 'available' ? 12 : 29,
    }))
  );

  // 7. Promotions & Rewards
  await db.insert(promotions).values([
    {
      code: 'EMBER15',
      title: '15% Off Hearth Pickup & Online Orders',
      description: 'Valid on orders over $25 across all fire-kitchen specialties.',
      discountType: 'percent',
      discountValue: '15.00',
      minOrderAmount: '25.00',
      isActive: true,
    },
    {
      code: 'WELCOME10',
      title: '$10 Off First Saffron Feast',
      description: 'Enjoy $10 off orders over $40 for new digital dining guests.',
      discountType: 'fixed',
      discountValue: '10.00',
      minOrderAmount: '40.00',
      isActive: true,
    },
    {
      code: 'FEAST20',
      title: '20% Weekend Biryani & Pizza Special',
      description: 'Applicable on orders above $55.',
      discountType: 'percent',
      discountValue: '20.00',
      minOrderAmount: '55.00',
      isActive: true,
    },
  ]);

  await db.insert(rewards).values([
    {
      title: '$5 Saffron Table Credit',
      description: 'Instant $5 credit on your next dine-in, takeaway, or delivery order.',
      pointsCost: 500,
      discountType: 'fixed',
      discountValue: '5.00',
      minOrderAmount: '15.00',
      voucherCode: 'REWARD5',
      isActive: true,
    },
    {
      title: '$15 Signature Tasting Credit',
      description: 'Redeem 1,400 points for $15 off any chef tasting or family meal.',
      pointsCost: 1400,
      discountType: 'fixed',
      discountValue: '15.00',
      minOrderAmount: '35.00',
      voucherCode: 'REWARD15',
      isActive: true,
    },
    {
      title: '25% Birthday Celebration Voucher',
      description: 'Special Gold & Platinum member celebration discount.',
      pointsCost: 2000,
      discountType: 'percent',
      discountValue: '25.00',
      minOrderAmount: '40.00',
      voucherCode: 'BDAY25',
      isActive: true,
    },
  ]);

  // 8. Seed Orders (Dine-in Active, Takeaway Ready, Delivery Out, Completed Historical)
  const itemMasala = insertedItems[0];
  const itemPizza = insertedItems[1];
  const itemBurger = insertedItems[2];
  const itemBiryani = insertedItems[3];

  const [order1] = await db
    .insert(orders)
    .values({
      orderNumber: 'SE-104201',
      trackingToken: 'trk-se-104201-demo',
      restaurantId: restaurant.id,
      customerId: demoCustomer.id,
      tableId: tableMap.get('T02')!.id,
      tableNumber: 'T02',
      orderType: 'dine_in',
      customerName: 'Elena & Sam',
      customerPhone: '+12125550188',
      customerEmail: 'guest@saffronember.com',
      status: 'being_prepared',
      paymentStatus: 'pending',
      paymentMethod: 'card',
      subtotal: '43.50',
      taxAmount: '3.70',
      serviceCharge: '2.18',
      totalAmount: '49.38',
      estimatedPrepMinutes: 18,
      specialInstructions: 'Please serve garlic naan piping hot with the masala.',
      kitchenStartedAt: new Date(Date.now() - 8 * 60000),
      createdAt: new Date(Date.now() - 10 * 60000),
    })
    .returning();

  await db.insert(orderItems).values([
    {
      orderId: order1.id,
      foodItemId: itemMasala.id,
      foodName: itemMasala.name,
      quantity: 1,
      unitPrice: '24.50',
      totalPrice: '24.50',
      selectedCustomizations: [{ group: 'Portion', option: 'Full', priceDelta: 6 }],
      selectedAddons: [{ name: 'Add Cheese', price: 2 }],
      spiceLevel: 'Hot',
      specialInstructions: 'Extra charred garlic on the naan',
    },
    {
      orderId: order1.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: '19.00',
      totalPrice: '19.00',
      selectedCustomizations: [{ group: 'Size', option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Mild',
    },
  ]);

  await db.insert(orderStatusHistory).values([
    { orderId: order1.id, status: 'order_placed', note: 'QR Table T02 order placed', updatedBy: 'Guest', createdAt: new Date(Date.now() - 10 * 60000) },
    { orderId: order1.id, status: 'order_confirmed', note: 'Confirmed automatically', updatedBy: 'System', createdAt: new Date(Date.now() - 9 * 60000) },
    { orderId: order1.id, status: 'accepted_by_kitchen', note: 'Accepted on pass', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 8 * 60000) },
    { orderId: order1.id, status: 'prep_started', note: 'Fire station started', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 7 * 60000) },
    { orderId: order1.id, status: 'being_prepared', note: 'Simmering saffron masala & baking sourdough', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 4 * 60000) },
  ]);

  const [order2] = await db
    .insert(orders)
    .values({
      orderNumber: 'SE-104202',
      trackingToken: 'trk-se-104202-demo',
      restaurantId: restaurant.id,
      customerId: demoCustomer.id,
      orderType: 'delivery',
      customerName: 'Nadia Rahman',
      customerPhone: '+12125550188',
      customerEmail: 'guest@saffronember.com',
      deliveryAddress: '74 Crosby Street, Apt 4B, New York, NY',
      deliveryZone: 'Central District',
      deliveryNotes: 'Call on arrival at front intercom.',
      status: 'ready_for_handoff',
      paymentStatus: 'paid',
      paymentMethod: 'card',
      subtotal: '39.50',
      taxAmount: '3.36',
      deliveryFee: '3.50',
      tipAmount: '5.00',
      totalAmount: '51.36',
      pointsEarned: 513,
      estimatedPrepMinutes: 22,
      kitchenStartedAt: new Date(Date.now() - 19 * 60000),
      readyAt: new Date(Date.now() - 3 * 60000),
      createdAt: new Date(Date.now() - 22 * 60000),
    })
    .returning();

  await db.insert(orderItems).values([
    {
      orderId: order2.id,
      foodItemId: itemBiryani.id,
      foodName: itemBiryani.name,
      quantity: 1,
      unitPrice: '21.00',
      totalPrice: '21.00',
      selectedCustomizations: [{ group: 'Portion', option: 'Half', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Medium',
    },
    {
      orderId: order2.id,
      foodItemId: itemBurger.id,
      foodName: itemBurger.name,
      quantity: 1,
      unitPrice: '18.50',
      totalPrice: '18.50',
      selectedCustomizations: [{ group: 'Portion', option: 'Regular', priceDelta: 0 }],
      selectedAddons: [{ name: 'Add Cheese', price: 2 }],
      spiceLevel: 'Medium',
    },
  ]);

  await db.insert(orderStatusHistory).values([
    { orderId: order2.id, status: 'order_placed', note: 'Online delivery order placed', updatedBy: 'Nadia Rahman', createdAt: new Date(Date.now() - 22 * 60000) },
    { orderId: order2.id, status: 'order_confirmed', note: 'Card payment verified', updatedBy: 'System', createdAt: new Date(Date.now() - 21 * 60000) },
    { orderId: order2.id, status: 'accepted_by_kitchen', note: 'Kitchen accepted', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 20 * 60000) },
    { orderId: order2.id, status: 'prep_started', note: 'Cooking started', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 18 * 60000) },
    { orderId: order2.id, status: 'being_prepared', note: 'Biryani sealed & burger on grill', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 12 * 60000) },
    { orderId: order2.id, status: 'food_ready', note: 'Packed in thermal bag', updatedBy: 'Chef Elena Vance', createdAt: new Date(Date.now() - 4 * 60000) },
    { orderId: order2.id, status: 'ready_for_handoff', note: 'Courier Tariq Hassan en route', updatedBy: 'Tariq Hassan', createdAt: new Date(Date.now() - 2 * 60000) },
  ]);

  await db.insert(deliveryAssignments).values({
    orderId: order2.id,
    driverStaffId: courierStaff.id,
    driverName: courierStaff.name,
    driverPhone: courierStaff.phone,
    deliveryStatus: 'out_for_delivery',
    estimatedDeliveryMinutes: 14,
    dispatchedAt: new Date(Date.now() - 2 * 60000),
  });

  await db.insert(payments).values({
    orderId: order2.id,
    transactionRef: 'TXN-CARD-104202',
    method: 'card',
    amount: '51.36',
    status: 'verified',
    verifiedByServer: true,
    metadata: { last4: '4242', brand: 'Visa' },
  });

  await db.insert(invoices).values({
    orderId: order2.id,
    invoiceNumber: 'INV-2026-104202',
    subtotal: '39.50',
    taxAmount: '3.36',
    serviceCharge: '0.00',
    deliveryFee: '3.50',
    discountAmount: '0.00',
    tipAmount: '5.00',
    totalAmount: '51.36',
  });

  // Historical completed order for analytics & customer order history
  const [order3] = await db
    .insert(orders)
    .values({
      orderNumber: 'SE-104198',
      trackingToken: 'trk-se-104198-demo',
      restaurantId: restaurant.id,
      customerId: demoCustomer.id,
      orderType: 'takeaway',
      customerName: 'Nadia Rahman',
      customerPhone: '+12125550188',
      customerEmail: 'guest@saffronember.com',
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'bkash',
      subtotal: '35.50',
      taxAmount: '3.02',
      totalAmount: '38.52',
      pointsEarned: 385,
      estimatedPrepMinutes: 16,
      completedAt: new Date(Date.now() - 24 * 3600000),
      createdAt: new Date(Date.now() - 25 * 3600000),
    })
    .returning();

  await db.insert(orderItems).values([
    {
      orderId: order3.id,
      foodItemId: itemMasala.id,
      foodName: itemMasala.name,
      quantity: 1,
      unitPrice: '16.50',
      totalPrice: '16.50',
      selectedCustomizations: [{ group: 'Portion', option: 'Half', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Medium',
    },
    {
      orderId: order3.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: '19.00',
      totalPrice: '19.00',
      selectedCustomizations: [{ group: 'Size', option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Mild',
    },
  ]);

  await db.insert(orderStatusHistory).values([
    { orderId: order3.id, status: 'order_placed', note: 'Takeaway order placed', updatedBy: 'Nadia Rahman', createdAt: new Date(Date.now() - 25 * 3600000) },
    { orderId: order3.id, status: 'completed', note: 'Picked up & paid via bKash', updatedBy: 'Marcus Reed', createdAt: new Date(Date.now() - 24 * 3600000) },
  ]);

  await db.insert(payments).values({
    orderId: order3.id,
    transactionRef: 'TXN-BKASH-104198',
    method: 'bkash',
    amount: '38.52',
    status: 'verified',
    verifiedByServer: true,
    metadata: { walletMasked: '017****8812' },
  });

  await db.insert(invoices).values({
    orderId: order3.id,
    invoiceNumber: 'INV-2026-104198',
    subtotal: '35.50',
    taxAmount: '3.02',
    serviceCharge: '0.00',
    deliveryFee: '0.00',
    discountAmount: '0.00',
    tipAmount: '0.00',
    totalAmount: '38.52',
  });

  // New incoming order for KDS "New Orders" column
  const [order4] = await db
    .insert(orders)
    .values({
      orderNumber: 'SE-104205',
      trackingToken: 'trk-se-104205-demo',
      restaurantId: restaurant.id,
      tableId: tableMap.get('T08')!.id,
      tableNumber: 'T08',
      orderType: 'dine_in',
      customerName: 'Maya Lin',
      customerPhone: '+12125550142',
      status: 'order_placed',
      paymentStatus: 'pending',
      paymentMethod: 'cash',
      subtotal: '26.50',
      taxAmount: '2.25',
      serviceCharge: '1.33',
      totalAmount: '30.08',
      estimatedPrepMinutes: 15,
      specialInstructions: 'Allergy note: no sesame garnish please.',
      createdAt: new Date(Date.now() - 2 * 60000),
    })
    .returning();

  await db.insert(orderItems).values([
    {
      orderId: order4.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: '19.00',
      totalPrice: '19.00',
      selectedCustomizations: [{ group: 'Size', option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Mild',
    },
    {
      orderId: order4.id,
      foodItemId: insertedItems[4].id,
      foodName: insertedItems[4].name,
      quantity: 1,
      unitPrice: '7.50',
      totalPrice: '7.50',
      selectedCustomizations: [{ group: 'Portion', option: 'Regular', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: 'Mild',
    },
  ]);

  await db.insert(orderStatusHistory).values([
    { orderId: order4.id, status: 'order_placed', note: 'Submitted from Table 08 QR menu', updatedBy: 'Maya Lin', createdAt: new Date(Date.now() - 2 * 60000) },
  ]);

  // 9. Waiter Requests
  await db.insert(waiterRequests).values([
    {
      tableId: tableMap.get('T04')!.id,
      tableNumber: 'T04',
      requestType: 'bill',
      note: 'Ready to settle bill (split 2 ways)',
      status: 'pending',
      assignedStaffId: waiterStaff.id,
      createdAt: new Date(Date.now() - 3 * 60000),
    },
    {
      tableId: tableMap.get('T03')!.id,
      tableNumber: 'T03',
      requestType: 'water',
      note: 'Sparkling water refill for 4 guests',
      status: 'pending',
      assignedStaffId: waiterStaff.id,
      createdAt: new Date(Date.now() - 1 * 60000),
    },
  ]);

  // 10. Reviews
  await db.insert(reviews).values([
    {
      foodItemId: itemMasala.id,
      orderId: order3.id,
      customerId: demoCustomer.id,
      customerName: 'Nadia Rahman',
      rating: 5,
      comment: 'The saffron aroma in the Paneer Butter Masala paired with blistered garlic naan is unmatched in the neighborhood.',
    },
    {
      foodItemId: itemBiryani.id,
      customerName: 'Daniel Brooks',
      rating: 5,
      comment: 'Arrived piping hot in the clay pot—fluffy saffron rice and perfectly balanced spice.',
    },
    {
      foodItemId: itemPizza.id,
      customerName: 'Sophia Alvarez',
      rating: 5,
      comment: '72-hour sourdough crust has that authentic wood-fired leopard spotting. Ordered via QR at Table 03 in under a minute.',
    },
  ]);

  await db.insert(notifications).values([
    {
      targetRole: 'kitchen',
      orderId: order4.id,
      title: 'New Table Order · T08',
      message: 'Order SE-104205 placed from Table 08 (2 items).',
      channel: 'in_app',
    },
    {
      targetRole: 'waiter',
      title: 'Bill Requested · T04',
      message: 'Table 04 requested check split 2 ways.',
      channel: 'in_app',
    },
  ]);

  await db.insert(auditLogs).values([
    {
      actorEmail: 'sanjadulislamsun15@gmail.com',
      actorRole: 'super_admin',
      action: 'INITIALIZE_RESTAURANT',
      entityType: 'restaurant',
      entityId: String(restaurant.id),
      details: { name: restaurant.name, tablesCount: 10 },
    },
  ]);

  await ensureHistoricalOrdersSeeded();
}

async function ensureHistoricalOrdersSeeded(): Promise<void> {
  const [alreadySeeded] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.orderNumber, 'SE-104101'))
    .limit(1);
  if (alreadySeeded) return;

  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return;

  const [allItems, allTables, allCustomers] = await Promise.all([
    db.select().from(foodItems),
    db.select().from(restaurantTables),
    db.select().from(customers),
  ]);
  if (allItems.length === 0) return;

  const demoCustomer = allCustomers[0];
  const pickItem = (idx: number) => allItems[idx % allItems.length];
  const pickTable = (idx: number) => allTables[idx % Math.max(1, allTables.length)];

  const historicalSpecs: Array<{
    orderNumber: string;
    daysAgo: number;
    hour: number;
    minute: number;
    orderType: 'dine_in' | 'takeaway' | 'delivery';
    customerName: string;
    customerPhone: string;
    splitCount: number;
    paymentMethod: string;
    paymentStatus: string;
    tipAmount: number;
    deliveryFee: number;
    itemIndices: Array<[number, number]>;
  }> = [
    { orderNumber: 'SE-104101', daysAgo: 1, hour: 13, minute: 20, orderType: 'dine_in', customerName: 'Rafiul Islam', customerPhone: '+12125550201', splitCount: 3, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 6.0, deliveryFee: 0, itemIndices: [[0, 2], [4, 2]] },
    { orderNumber: 'SE-104102', daysAgo: 1, hour: 20, minute: 10, orderType: 'delivery', customerName: 'Farhana Akter', customerPhone: '+12125550202', splitCount: 1, paymentMethod: 'bkash', paymentStatus: 'paid', tipAmount: 3.5, deliveryFee: 3.5, itemIndices: [[3, 1], [1, 1]] },
    { orderNumber: 'SE-104103', daysAgo: 2, hour: 14, minute: 5, orderType: 'dine_in', customerName: 'Tanvir Ahmed', customerPhone: '+12125550203', splitCount: 4, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 8.0, deliveryFee: 0, itemIndices: [[1, 2], [2, 2], [4, 2]] },
    { orderNumber: 'SE-104104', daysAgo: 2, hour: 19, minute: 45, orderType: 'takeaway', customerName: 'Sadia Afrin', customerPhone: '+12125550204', splitCount: 1, paymentMethod: 'cash', paymentStatus: 'paid', tipAmount: 0, deliveryFee: 0, itemIndices: [[2, 2], [5, 1]] },
    { orderNumber: 'SE-104105', daysAgo: 3, hour: 12, minute: 40, orderType: 'dine_in', customerName: 'Mahmudul Hasan', customerPhone: '+12125550205', splitCount: 2, paymentMethod: 'nagad', paymentStatus: 'paid', tipAmount: 4.0, deliveryFee: 0, itemIndices: [[0, 1], [3, 1]] },
    { orderNumber: 'SE-104106', daysAgo: 3, hour: 21, minute: 15, orderType: 'delivery', customerName: 'Nusrat Jahan', customerPhone: '+12125550206', splitCount: 1, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 5.0, deliveryFee: 4.5, itemIndices: [[3, 2], [4, 2]] },
    { orderNumber: 'SE-104107', daysAgo: 5, hour: 19, minute: 30, orderType: 'dine_in', customerName: 'Karim & Family', customerPhone: '+12125550207', splitCount: 5, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 12.0, deliveryFee: 0, itemIndices: [[1, 2], [3, 2], [0, 1]] },
    { orderNumber: 'SE-104108', daysAgo: 6, hour: 13, minute: 15, orderType: 'takeaway', customerName: 'Imran Hossain', customerPhone: '+12125550208', splitCount: 1, paymentMethod: 'bkash', paymentStatus: 'paid', tipAmount: 0, deliveryFee: 0, itemIndices: [[2, 1], [4, 1]] },
    { orderNumber: 'SE-104109', daysAgo: 9, hour: 20, minute: 5, orderType: 'dine_in', customerName: 'Zara Siddiqui', customerPhone: '+12125550209', splitCount: 3, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 7.0, deliveryFee: 0, itemIndices: [[0, 2], [5, 2]] },
    { orderNumber: 'SE-104110', daysAgo: 12, hour: 18, minute: 40, orderType: 'delivery', customerName: 'Arifuzzaman Khan', customerPhone: '+12125550210', splitCount: 1, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 4.5, deliveryFee: 3.5, itemIndices: [[1, 1], [3, 1]] },
    { orderNumber: 'SE-104111', daysAgo: 15, hour: 19, minute: 50, orderType: 'dine_in', customerName: 'Mehedi & Friends', customerPhone: '+12125550211', splitCount: 6, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 14.0, deliveryFee: 0, itemIndices: [[1, 3], [2, 2], [4, 3]] },
    { orderNumber: 'SE-104112', daysAgo: 19, hour: 14, minute: 10, orderType: 'takeaway', customerName: 'Tahmid Rahman', customerPhone: '+12125550212', splitCount: 1, paymentMethod: 'cash', paymentStatus: 'paid', tipAmount: 0, deliveryFee: 0, itemIndices: [[3, 1], [5, 1]] },
    { orderNumber: 'SE-104113', daysAgo: 23, hour: 20, minute: 25, orderType: 'dine_in', customerName: 'Labiba Chowdhury', customerPhone: '+12125550213', splitCount: 4, paymentMethod: 'bkash', paymentStatus: 'paid', tipAmount: 9.0, deliveryFee: 0, itemIndices: [[0, 2], [1, 2]] },
    { orderNumber: 'SE-104114', daysAgo: 27, hour: 13, minute: 45, orderType: 'delivery', customerName: 'Shafiqul Alam', customerPhone: '+12125550214', splitCount: 1, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 5.0, deliveryFee: 4.5, itemIndices: [[2, 2], [4, 2]] },
    { orderNumber: 'SE-104115', daysAgo: 32, hour: 19, minute: 15, orderType: 'dine_in', customerName: 'Anika Tabassum', customerPhone: '+12125550215', splitCount: 4, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 8.5, deliveryFee: 0, itemIndices: [[3, 2], [0, 1], [4, 2]] },
    { orderNumber: 'SE-104116', daysAgo: 36, hour: 20, minute: 35, orderType: 'dine_in', customerName: 'Rezaul Karim', customerPhone: '+12125550216', splitCount: 3, paymentMethod: 'nagad', paymentStatus: 'paid', tipAmount: 6.0, deliveryFee: 0, itemIndices: [[1, 2], [5, 2]] },
    { orderNumber: 'SE-104117', daysAgo: 40, hour: 14, minute: 20, orderType: 'takeaway', customerName: 'Nadia Rahman', customerPhone: '+12125550188', splitCount: 1, paymentMethod: 'card', paymentStatus: 'paid', tipAmount: 2.0, deliveryFee: 0, itemIndices: [[0, 1], [2, 1]] },
  ];

  const now = new Date();
  for (let idx = 0; idx < historicalSpecs.length; idx++) {
    const spec = historicalSpecs[idx];
    const orderDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - spec.daysAgo,
      spec.hour,
      spec.minute,
      0,
      0
    );

    const lineItems = spec.itemIndices.map(([itemIdx, qty]) => {
      const fi = pickItem(itemIdx);
      const unitPrice = Number(fi.price);
      const totalPrice = Math.round(unitPrice * qty * 100) / 100;
      return {
        foodItemId: fi.id,
        foodName: fi.name,
        quantity: qty,
        unitPrice,
        totalPrice,
      };
    });

    const subtotal = lineItems.reduce((s, li) => s + li.totalPrice, 0);
    const taxAmount = Math.round(subtotal * 0.085 * 100) / 100;
    const serviceCharge = spec.orderType === 'dine_in' ? Math.round(subtotal * 0.05 * 100) / 100 : 0;
    const totalAmount =
      Math.round((subtotal + taxAmount + serviceCharge + spec.deliveryFee + spec.tipAmount) * 100) / 100;
    const tbl = spec.orderType === 'dine_in' && allTables.length > 0 ? pickTable(idx) : null;

    const [created] = await db
      .insert(orders)
      .values({
        orderNumber: spec.orderNumber,
        trackingToken: `trk-${spec.orderNumber.toLowerCase()}-hist`,
        restaurantId: restaurant.id,
        customerId: demoCustomer?.id || null,
        tableId: tbl?.id || null,
        tableNumber: tbl?.tableNumber || null,
        orderType: spec.orderType,
        customerName: spec.customerName,
        customerPhone: spec.customerPhone,
        status: 'completed',
        paymentStatus: spec.paymentStatus,
        paymentMethod: spec.paymentMethod,
        subtotal: subtotal.toFixed(2),
        taxAmount: taxAmount.toFixed(2),
        serviceCharge: serviceCharge.toFixed(2),
        deliveryFee: spec.deliveryFee.toFixed(2),
        tipAmount: spec.tipAmount.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        splitCount: spec.splitCount,
        estimatedPrepMinutes: 16,
        kitchenStartedAt: new Date(orderDate.getTime() + 3 * 60000),
        readyAt: new Date(orderDate.getTime() + 16 * 60000),
        completedAt: new Date(orderDate.getTime() + 24 * 60000),
        createdAt: orderDate,
        updatedAt: new Date(orderDate.getTime() + 24 * 60000),
      })
      .onConflictDoNothing()
      .returning();

    if (!created) continue;

    await db.insert(orderItems).values(
      lineItems.map((li) => ({
        orderId: created.id,
        foodItemId: li.foodItemId,
        foodName: li.foodName,
        quantity: li.quantity,
        unitPrice: li.unitPrice.toFixed(2),
        totalPrice: li.totalPrice.toFixed(2),
        selectedCustomizations: [],
        selectedAddons: [],
        spiceLevel: 'Medium',
      }))
    );

    await db
      .insert(payments)
      .values({
        orderId: created.id,
        transactionRef: `TXN-${spec.paymentMethod.toUpperCase()}-${spec.orderNumber.replace('SE-', '')}`,
        method: spec.paymentMethod,
        amount: totalAmount.toFixed(2),
        status: 'verified',
        verifiedByServer: true,
        metadata: { seededHistorical: true },
        createdAt: orderDate,
      })
      .onConflictDoNothing();

    await db
      .insert(invoices)
      .values({
        orderId: created.id,
        invoiceNumber: `INV-${orderDate.getFullYear()}-${spec.orderNumber.replace('SE-', '')}`,
        subtotal: subtotal.toFixed(2),
        taxAmount: taxAmount.toFixed(2),
        serviceCharge: serviceCharge.toFixed(2),
        deliveryFee: spec.deliveryFee.toFixed(2),
        discountAmount: '0.00',
        tipAmount: spec.tipAmount.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        issuedAt: orderDate,
      })
      .onConflictDoNothing();
  }
}
