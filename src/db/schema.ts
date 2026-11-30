import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import type { HeroOfferSlide } from '../types.ts';

// 1. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // super_admin, owner, manager, kitchen, waiter, delivery, customer
  label: text('label').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Permissions
export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  roleId: integer('role_id')
    .references(() => roles.id, { onDelete: 'cascade' })
    .notNull(),
  resource: text('resource').notNull(), // orders, menu, floor, kitchen, staff, analytics, settings
  canRead: boolean('can_read').default(true).notNull(),
  canWrite: boolean('can_write').default(false).notNull(),
  canDelete: boolean('can_delete').default(false).notNull(),
});

// 3. Users
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID or local user UUID
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    roleId: integer('role_id').references(() => roles.id),
    roleName: text('role_name').default('customer').notNull(),
    avatarUrl: text('avatar_url'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email)]
);

// 4. Restaurants
export const restaurants = pgTable('restaurants', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  tagline: text('tagline'),
  description: text('description'),
  logoUrl: text('logo_url'),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  openingHours: text('opening_hours').notNull(),
  currency: text('currency').default('USD').notNull(),
  currencySymbol: text('currency_symbol').default('$').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Restaurant Settings
export const restaurantSettings = pgTable('restaurant_settings', {
  id: serial('id').primaryKey(),
  restaurantId: integer('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  taxRatePercent: numeric('tax_rate_percent', { precision: 5, scale: 2 }).default('8.50').notNull(),
  serviceChargePercent: numeric('service_charge_percent', { precision: 5, scale: 2 }).default('5.00').notNull(),
  baseDeliveryFee: numeric('base_delivery_fee', { precision: 10, scale: 2 }).default('4.50').notNull(),
  freeDeliveryThreshold: numeric('free_delivery_threshold', { precision: 10, scale: 2 }).default('45.00').notNull(),
  deliveryZones: jsonb('delivery_zones').$type<Array<{ name: string; fee: number; etaMinutes: number }>>().default([]).notNull(),
  heroSlides: jsonb('hero_slides').$type<HeroOfferSlide[]>().default([]).notNull(),
  pointsPerDollar: integer('points_per_dollar').default(10).notNull(),
  pointValueInCents: integer('point_value_in_cents').default(1).notNull(),
  minRedeemPoints: integer('min_redeem_points').default(100).notNull(),
  maxRedeemPercent: integer('max_redeem_percent').default(50).notNull(),
  paymentMethods: jsonb('payment_methods').$type<string[]>().default(['card', 'cash', 'bkash', 'nagad', 'rocket', 'bank_transfer']).notNull(),
  announcementText: text('announcement_text'),
  autoAcceptOrders: boolean('auto_accept_orders').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Restaurant Tables
export const restaurantTables = pgTable('restaurant_tables', {
  id: serial('id').primaryKey(),
  restaurantId: integer('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull(),
  tableNumber: text('table_number').notNull().unique(), // e.g., T01
  label: text('label').notNull(), // e.g., Table 01 · Window
  capacity: integer('capacity').default(4).notNull(),
  zone: text('zone').default('Main Dining').notNull(), // Main Dining, Patio, Chef Counter, Private Lounge
  status: text('status').default('available').notNull(), // available, occupied, ordering, preparing, food_served, bill_requested, payment_pending, completed
  posX: integer('pos_x').default(0).notNull(),
  posY: integer('pos_y').default(0).notNull(),
  shape: text('shape').default('square').notNull(), // square, round, rectangle
  assignedStaffId: integer('assigned_staff_id'),
  currentGuestName: text('current_guest_name'),
  activeOrderId: integer('active_order_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. QR Codes
export const qrCodes = pgTable('qr_codes', {
  id: serial('id').primaryKey(),
  restaurantId: integer('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull(),
  tableId: integer('table_id')
    .references(() => restaurantTables.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  codeToken: text('code_token').notNull().unique(),
  targetPath: text('target_path').notNull(),
  scansCount: integer('scans_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. Food Categories
export const foodCategories = pgTable('food_categories', {
  id: serial('id').primaryKey(),
  restaurantId: integer('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
});

// 9. Food Items
export const foodItems = pgTable(
  'food_items',
  {
    id: serial('id').primaryKey(),
    restaurantId: integer('restaurant_id')
      .references(() => restaurants.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => foodCategories.id, { onDelete: 'cascade' })
      .notNull(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    discountPercent: integer('discount_percent').default(0).notNull(),
    offerLabel: text('offer_label'),
    imageUrl: text('image_url').notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    isVegetarian: boolean('is_vegetarian').default(false).notNull(),
    stockQuantity: integer('stock_quantity').default(50).notNull(),
    prepTimeMinutes: integer('prep_time_minutes').default(15).notNull(),
    calories: integer('calories').default(480),
    ingredients: jsonb('ingredients').$type<string[]>().default([]).notNull(),
    allergens: jsonb('allergens').$type<string[]>().default([]).notNull(),
    spiceLevels: jsonb('spice_levels').$type<string[]>().default(['Mild', 'Medium', 'Hot']).notNull(),
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).default('4.80').notNull(),
    ratingCount: integer('rating_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('food_items_cat_idx').on(table.categoryId)]
);

// 10. Food Customizations (e.g. Half / Full, Size, Crust)
export const foodCustomizations = pgTable('food_customizations', {
  id: serial('id').primaryKey(),
  foodItemId: integer('food_item_id')
    .references(() => foodItems.id, { onDelete: 'cascade' })
    .notNull(),
  groupName: text('group_name').notNull(), // Portion, Size, Spice Level
  optionName: text('option_name').notNull(), // Half, Full, Regular, Large
  priceDelta: numeric('price_delta', { precision: 10, scale: 2 }).default('0.00').notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  isRequired: boolean('is_required').default(false).notNull(),
});

// 11. Addons / Extra Toppings
export const addons = pgTable('addons', {
  id: serial('id').primaryKey(),
  foodItemId: integer('food_item_id')
    .references(() => foodItems.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(), // Extra Cheese, Truffle Butter, Extra Sauce
  price: numeric('price', { precision: 10, scale: 2 }).notNull(),
  isAvailable: boolean('is_available').default(true).notNull(),
});

// 12. Customers
export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone').notNull(),
  birthday: text('birthday'),
  referralCode: text('referral_code').unique(),
  referredBy: text('referred_by'),
  membershipTier: text('membership_tier').default('Bronze').notNull(), // Bronze, Silver, Gold, Platinum
  totalPoints: integer('total_points').default(0).notNull(),
  lifetimeSpend: numeric('lifetime_spend', { precision: 10, scale: 2 }).default('0.00').notNull(),
  totalOrders: integer('total_orders').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Customer Addresses
export const customerAddresses = pgTable('customer_addresses', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(), // Home, Office
  street: text('street').notNull(),
  apartment: text('apartment'),
  city: text('city').notNull(),
  zone: text('zone').default('Central District').notNull(),
  instructions: text('instructions'),
  isDefault: boolean('is_default').default(false).notNull(),
});

// 14. Staff
export const staff = pgTable('staff', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  restaurantId: integer('restaurant_id')
    .references(() => restaurants.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  role: text('role').notNull(), // manager, kitchen, waiter, delivery
  shiftStatus: text('shift_status').default('on_duty').notNull(), // on_duty, break, off_duty
  assignedZone: text('assigned_zone'),
  ordersHandled: integer('orders_handled').default(0).notNull(),
  avgServeMinutes: integer('avg_serve_minutes').default(14).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Orders
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(), // e.g., SE-104829
    trackingToken: text('tracking_token').notNull().unique(),
    restaurantId: integer('restaurant_id')
      .references(() => restaurants.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    tableId: integer('table_id').references(() => restaurantTables.id, { onDelete: 'set null' }),
    tableNumber: text('table_number'),
    orderType: text('order_type').notNull(), // dine_in, takeaway, delivery
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email'),
    deliveryAddress: text('delivery_address'),
    deliveryZone: text('delivery_zone'),
    deliveryNotes: text('delivery_notes'),
    status: text('status').default('order_placed').notNull(),
    // 9 canonical stages: order_placed, order_confirmed, accepted_by_kitchen, prep_started, being_prepared, food_ready, ready_for_handoff, delivered_served, completed (+ rejected, cancelled)
    rejectionReason: text('rejection_reason'),
    paymentStatus: text('payment_status').default('pending').notNull(), // pending, paid, partially_paid, refunded, failed
    paymentMethod: text('payment_method').default('card').notNull(),
    subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
    manualDiscountPercent: integer('manual_discount_percent').default(0).notNull(),
    manualDiscountLabel: text('manual_discount_label'),
    loyaltyDiscount: numeric('loyalty_discount', { precision: 10, scale: 2 }).default('0.00').notNull(),
    pointsRedeemed: integer('points_redeemed').default(0).notNull(),
    pointsEarned: integer('points_earned').default(0).notNull(),
    taxAmount: numeric('tax_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
    serviceCharge: numeric('service_charge', { precision: 10, scale: 2 }).default('0.00').notNull(),
    deliveryFee: numeric('delivery_fee', { precision: 10, scale: 2 }).default('0.00').notNull(),
    tipAmount: numeric('tip_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
    totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
    promoCode: text('promo_code'),
    estimatedPrepMinutes: integer('estimated_prep_minutes').default(20).notNull(),
    splitCount: integer('split_count').default(1).notNull(),
    specialInstructions: text('special_instructions'),
    kitchenStartedAt: timestamp('kitchen_started_at'),
    readyAt: timestamp('ready_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('orders_status_idx').on(table.status),
    index('orders_number_idx').on(table.orderNumber),
  ]
);

// 16. Order Items
export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  foodItemId: integer('food_item_id')
    .references(() => foodItems.id, { onDelete: 'set null' }),
  foodName: text('food_name').notNull(),
  quantity: integer('quantity').default(1).notNull(),
  unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
  totalPrice: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
  selectedCustomizations: jsonb('selected_customizations').$type<Array<{ group: string; option: string; priceDelta: number }>>().default([]).notNull(),
  selectedAddons: jsonb('selected_addons').$type<Array<{ name: string; price: number }>>().default([]).notNull(),
  spiceLevel: text('spice_level').default('Medium'),
  specialInstructions: text('special_instructions'),
});

// 17. Order Status History
export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull(),
  note: text('note'),
  updatedBy: text('updated_by').default('System').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 18. Payments
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  transactionRef: text('transaction_ref').notNull().unique(),
  method: text('method').notNull(), // card, cash, bkash, nagad, rocket, bank_transfer
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  splitIndex: integer('split_index').default(1).notNull(),
  status: text('status').default('verified').notNull(), // pending, verified, refunded, failed
  verifiedByServer: boolean('verified_by_server').default(true).notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. Invoices
export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 10, scale: 2 }).notNull(),
  serviceCharge: numeric('service_charge', { precision: 10, scale: 2 }).notNull(),
  deliveryFee: numeric('delivery_fee', { precision: 10, scale: 2 }).notNull(),
  discountAmount: numeric('discount_amount', { precision: 10, scale: 2 }).notNull(),
  tipAmount: numeric('tip_amount', { precision: 10, scale: 2 }).notNull(),
  totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

// 20. Loyalty Points Ledger
export const loyaltyPoints = pgTable('loyalty_points', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  pointsDelta: integer('points_delta').notNull(),
  type: text('type').notNull(), // earned, redeemed, birthday_bonus, referral_bonus, admin_adjustment
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. Rewards / Vouchers
export const rewards = pgTable('rewards', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  pointsCost: integer('points_cost').notNull(),
  discountType: text('discount_type').notNull(), // fixed, percent, free_item
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
  voucherCode: text('voucher_code').notNull().unique(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 22. Reviews
export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  foodItemId: integer('food_item_id').references(() => foodItems.id, { onDelete: 'cascade' }),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 23. Waiter Requests
export const waiterRequests = pgTable('waiter_requests', {
  id: serial('id').primaryKey(),
  tableId: integer('table_id').references(() => restaurantTables.id, { onDelete: 'cascade' }),
  tableNumber: text('table_number').notNull(),
  requestType: text('request_type').notNull(), // water, napkins, bill, assistance, other
  note: text('note'),
  status: text('status').default('pending').notNull(), // pending, acknowledged, resolved
  assignedStaffId: integer('assigned_staff_id').references(() => staff.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

// 24. Delivery Assignments
export const deliveryAssignments = pgTable('delivery_assignments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  driverStaffId: integer('driver_staff_id').references(() => staff.id, { onDelete: 'set null' }),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  deliveryStatus: text('delivery_status').default('unassigned').notNull(), // unassigned, assigned, picked_up, out_for_delivery, delivered
  estimatedDeliveryMinutes: integer('estimated_delivery_minutes').default(35).notNull(),
  dispatchedAt: timestamp('dispatched_at'),
  deliveredAt: timestamp('delivered_at'),
});

// 25. Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  targetRole: text('target_role').default('all').notNull(), // customer, kitchen, waiter, admin, all
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  channel: text('channel').default('in_app').notNull(), // in_app, email, sms
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 26. Promotions
export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  discountType: text('discount_type').notNull(), // percent, fixed
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 10, scale: 2 }).default('0.00').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. Audit Logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Drizzle Relations
export const foodCategoriesRelations = relations(foodCategories, ({ many }) => ({
  items: many(foodItems),
}));

export const foodItemsRelations = relations(foodItems, ({ one, many }) => ({
  category: one(foodCategories, {
    fields: [foodItems.categoryId],
    references: [foodCategories.id],
  }),
  customizations: many(foodCustomizations),
  addons: many(addons),
  reviews: many(reviews),
}));

export const foodCustomizationsRelations = relations(foodCustomizations, ({ one }) => ({
  foodItem: one(foodItems, {
    fields: [foodCustomizations.foodItemId],
    references: [foodItems.id],
  }),
}));

export const addonsRelations = relations(addons, ({ one }) => ({
  foodItem: one(foodItems, {
    fields: [addons.foodItemId],
    references: [foodItems.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  items: many(orderItems),
  statusHistory: many(orderStatusHistory),
  payments: many(payments),
  invoice: one(invoices, {
    fields: [orders.id],
    references: [invoices.orderId],
  }),
  deliveryAssignment: one(deliveryAssignments, {
    fields: [orders.id],
    references: [deliveryAssignments.orderId],
  }),
  table: one(restaurantTables, {
    fields: [orders.tableId],
    references: [restaurantTables.id],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderStatusHistory.orderId],
    references: [orders.id],
  }),
}));
