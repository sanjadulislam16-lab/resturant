var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/server/createApiApp.ts
import crypto2 from "node:crypto";
import bcrypt2 from "bcryptjs";
import { and, desc as desc2, eq as eq4, sql as sql3 } from "drizzle-orm";
import express from "express";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  addons: () => addons,
  addonsRelations: () => addonsRelations,
  auditLogs: () => auditLogs,
  customerAddresses: () => customerAddresses,
  customers: () => customers,
  deliveryAssignments: () => deliveryAssignments,
  foodCategories: () => foodCategories,
  foodCategoriesRelations: () => foodCategoriesRelations,
  foodCustomizations: () => foodCustomizations,
  foodCustomizationsRelations: () => foodCustomizationsRelations,
  foodItems: () => foodItems,
  foodItemsRelations: () => foodItemsRelations,
  invoices: () => invoices,
  loyaltyPoints: () => loyaltyPoints,
  notifications: () => notifications,
  orderItems: () => orderItems,
  orderItemsRelations: () => orderItemsRelations,
  orderStatusHistory: () => orderStatusHistory,
  orderStatusHistoryRelations: () => orderStatusHistoryRelations,
  orders: () => orders,
  ordersRelations: () => ordersRelations,
  payments: () => payments,
  permissions: () => permissions,
  promotions: () => promotions,
  qrCodes: () => qrCodes,
  restaurantSettings: () => restaurantSettings,
  restaurantTables: () => restaurantTables,
  restaurants: () => restaurants,
  reviews: () => reviews,
  rewards: () => rewards,
  roles: () => roles,
  staff: () => staff,
  users: () => users,
  waiterRequests: () => waiterRequests
});
import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  index
} from "drizzle-orm/pg-core";
var roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  // super_admin, owner, manager, kitchen, waiter, delivery, customer
  label: text("label").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var permissions = pgTable("permissions", {
  id: serial("id").primaryKey(),
  roleId: integer("role_id").references(() => roles.id, { onDelete: "cascade" }).notNull(),
  resource: text("resource").notNull(),
  // orders, menu, floor, kitchen, staff, analytics, settings
  canRead: boolean("can_read").default(true).notNull(),
  canWrite: boolean("can_write").default(false).notNull(),
  canDelete: boolean("can_delete").default(false).notNull()
});
var users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(),
    // Firebase Auth UID or local user UUID
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    phone: text("phone"),
    passwordHash: text("password_hash"),
    roleId: integer("role_id").references(() => roles.id),
    roleName: text("role_name").default("customer").notNull(),
    avatarUrl: text("avatar_url"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [index("users_email_idx").on(table.email)]
);
var restaurants = pgTable("restaurants", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline"),
  description: text("description"),
  logoUrl: text("logo_url"),
  address: text("address").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  openingHours: text("opening_hours").notNull(),
  currency: text("currency").default("BDT").notNull(),
  currencySymbol: text("currency_symbol").default("\u09F3").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var restaurantSettings = pgTable("restaurant_settings", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull().unique(),
  taxRatePercent: numeric("tax_rate_percent", { precision: 5, scale: 2 }).default("8.50").notNull(),
  serviceChargePercent: numeric("service_charge_percent", { precision: 5, scale: 2 }).default("5.00").notNull(),
  baseDeliveryFee: numeric("base_delivery_fee", { precision: 10, scale: 2 }).default("4.50").notNull(),
  freeDeliveryThreshold: numeric("free_delivery_threshold", { precision: 10, scale: 2 }).default("45.00").notNull(),
  deliveryZones: jsonb("delivery_zones").$type().default([]).notNull(),
  heroSlides: jsonb("hero_slides").$type().default([]).notNull(),
  pointsPerDollar: integer("points_per_dollar").default(10).notNull(),
  pointValueInCents: integer("point_value_in_cents").default(1).notNull(),
  minRedeemPoints: integer("min_redeem_points").default(100).notNull(),
  maxRedeemPercent: integer("max_redeem_percent").default(50).notNull(),
  paymentMethods: jsonb("payment_methods").$type().default(["card", "cash", "bkash", "nagad", "rocket", "bank_transfer"]).notNull(),
  announcementText: text("announcement_text"),
  autoAcceptOrders: boolean("auto_accept_orders").default(false).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var restaurantTables = pgTable("restaurant_tables", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
  tableNumber: text("table_number").notNull().unique(),
  // e.g., T01
  label: text("label").notNull(),
  // e.g., Table 01 · Window
  capacity: integer("capacity").default(4).notNull(),
  zone: text("zone").default("Main Dining").notNull(),
  // Main Dining, Patio, Chef Counter, Private Lounge
  status: text("status").default("available").notNull(),
  // available, occupied, ordering, preparing, food_served, bill_requested, payment_pending, completed
  posX: integer("pos_x").default(0).notNull(),
  posY: integer("pos_y").default(0).notNull(),
  shape: text("shape").default("square").notNull(),
  // square, round, rectangle
  assignedStaffId: integer("assigned_staff_id"),
  currentGuestName: text("current_guest_name"),
  activeOrderId: integer("active_order_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
});
var qrCodes = pgTable("qr_codes", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
  tableId: integer("table_id").references(() => restaurantTables.id, { onDelete: "cascade" }).notNull().unique(),
  codeToken: text("code_token").notNull().unique(),
  targetPath: text("target_path").notNull(),
  scansCount: integer("scans_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var foodCategories = pgTable("food_categories", {
  id: serial("id").primaryKey(),
  restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull()
});
var foodItems = pgTable(
  "food_items",
  {
    id: serial("id").primaryKey(),
    restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
    categoryId: integer("category_id").references(() => foodCategories.id, { onDelete: "cascade" }).notNull(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    discountPercent: integer("discount_percent").default(0).notNull(),
    offerLabel: text("offer_label"),
    imageUrl: text("image_url").notNull(),
    isAvailable: boolean("is_available").default(true).notNull(),
    isFeatured: boolean("is_featured").default(false).notNull(),
    isVegetarian: boolean("is_vegetarian").default(false).notNull(),
    stockQuantity: integer("stock_quantity").default(50).notNull(),
    prepTimeMinutes: integer("prep_time_minutes").default(15).notNull(),
    calories: integer("calories").default(480),
    ingredients: jsonb("ingredients").$type().default([]).notNull(),
    allergens: jsonb("allergens").$type().default([]).notNull(),
    spiceLevels: jsonb("spice_levels").$type().default(["Mild", "Medium", "Hot"]).notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("4.80").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("food_items_cat_idx").on(table.categoryId)]
);
var foodCustomizations = pgTable("food_customizations", {
  id: serial("id").primaryKey(),
  foodItemId: integer("food_item_id").references(() => foodItems.id, { onDelete: "cascade" }).notNull(),
  groupName: text("group_name").notNull(),
  // Portion, Size, Spice Level
  optionName: text("option_name").notNull(),
  // Half, Full, Regular, Large
  priceDelta: numeric("price_delta", { precision: 10, scale: 2 }).default("0.00").notNull(),
  isDefault: boolean("is_default").default(false).notNull(),
  isRequired: boolean("is_required").default(false).notNull()
});
var addons = pgTable("addons", {
  id: serial("id").primaryKey(),
  foodItemId: integer("food_item_id").references(() => foodItems.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  // Extra Cheese, Truffle Butter, Extra Sauce
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  isAvailable: boolean("is_available").default(true).notNull()
});
var customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone").notNull(),
  birthday: text("birthday"),
  referralCode: text("referral_code").unique(),
  referredBy: text("referred_by"),
  membershipTier: text("membership_tier").default("Bronze").notNull(),
  // Bronze, Silver, Gold, Platinum
  totalPoints: integer("total_points").default(0).notNull(),
  lifetimeSpend: numeric("lifetime_spend", { precision: 10, scale: 2 }).default("0.00").notNull(),
  totalOrders: integer("total_orders").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var customerAddresses = pgTable("customer_addresses", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "cascade" }).notNull(),
  label: text("label").notNull(),
  // Home, Office
  street: text("street").notNull(),
  apartment: text("apartment"),
  city: text("city").notNull(),
  zone: text("zone").default("Central District").notNull(),
  instructions: text("instructions"),
  isDefault: boolean("is_default").default(false).notNull()
});
var staff = pgTable("staff", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  role: text("role").notNull(),
  // manager, kitchen, waiter, delivery
  shiftStatus: text("shift_status").default("on_duty").notNull(),
  // on_duty, break, off_duty
  assignedZone: text("assigned_zone"),
  ordersHandled: integer("orders_handled").default(0).notNull(),
  avgServeMinutes: integer("avg_serve_minutes").default(14).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    orderNumber: text("order_number").notNull().unique(),
    // e.g., SE-104829
    trackingToken: text("tracking_token").notNull().unique(),
    restaurantId: integer("restaurant_id").references(() => restaurants.id, { onDelete: "cascade" }).notNull(),
    customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }),
    tableId: integer("table_id").references(() => restaurantTables.id, { onDelete: "set null" }),
    tableNumber: text("table_number"),
    orderType: text("order_type").notNull(),
    // dine_in, takeaway, delivery
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    customerEmail: text("customer_email"),
    deliveryAddress: text("delivery_address"),
    deliveryZone: text("delivery_zone"),
    deliveryNotes: text("delivery_notes"),
    status: text("status").default("order_placed").notNull(),
    // 9 canonical stages: order_placed, order_confirmed, accepted_by_kitchen, prep_started, being_prepared, food_ready, ready_for_handoff, delivered_served, completed (+ rejected, cancelled)
    rejectionReason: text("rejection_reason"),
    paymentStatus: text("payment_status").default("pending").notNull(),
    // pending, paid, partially_paid, refunded, failed
    paymentMethod: text("payment_method").default("card").notNull(),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    manualDiscountPercent: integer("manual_discount_percent").default(0).notNull(),
    manualDiscountLabel: text("manual_discount_label"),
    loyaltyDiscount: numeric("loyalty_discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    pointsRedeemed: integer("points_redeemed").default(0).notNull(),
    pointsEarned: integer("points_earned").default(0).notNull(),
    taxAmount: numeric("tax_amount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    serviceCharge: numeric("service_charge", { precision: 10, scale: 2 }).default("0.00").notNull(),
    deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).default("0.00").notNull(),
    tipAmount: numeric("tip_amount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
    promoCode: text("promo_code"),
    estimatedPrepMinutes: integer("estimated_prep_minutes").default(20).notNull(),
    splitCount: integer("split_count").default(1).notNull(),
    specialInstructions: text("special_instructions"),
    kitchenStartedAt: timestamp("kitchen_started_at"),
    readyAt: timestamp("ready_at"),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull()
  },
  (table) => [
    index("orders_status_idx").on(table.status),
    index("orders_number_idx").on(table.orderNumber)
  ]
);
var orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
  foodItemId: integer("food_item_id").references(() => foodItems.id, { onDelete: "set null" }),
  foodName: text("food_name").notNull(),
  quantity: integer("quantity").default(1).notNull(),
  unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
  totalPrice: numeric("total_price", { precision: 10, scale: 2 }).notNull(),
  selectedCustomizations: jsonb("selected_customizations").$type().default([]).notNull(),
  selectedAddons: jsonb("selected_addons").$type().default([]).notNull(),
  spiceLevel: text("spice_level").default("Medium"),
  specialInstructions: text("special_instructions")
});
var orderStatusHistory = pgTable("order_status_history", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
  status: text("status").notNull(),
  note: text("note"),
  updatedBy: text("updated_by").default("System").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
  transactionRef: text("transaction_ref").notNull().unique(),
  method: text("method").notNull(),
  // card, cash, bkash, nagad, rocket, bank_transfer
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  splitIndex: integer("split_index").default(1).notNull(),
  status: text("status").default("verified").notNull(),
  // pending, verified, refunded, failed
  verifiedByServer: boolean("verified_by_server").default(true).notNull(),
  metadata: jsonb("metadata").$type().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull().unique(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
  taxAmount: numeric("tax_amount", { precision: 10, scale: 2 }).notNull(),
  serviceCharge: numeric("service_charge", { precision: 10, scale: 2 }).notNull(),
  deliveryFee: numeric("delivery_fee", { precision: 10, scale: 2 }).notNull(),
  discountAmount: numeric("discount_amount", { precision: 10, scale: 2 }).notNull(),
  tipAmount: numeric("tip_amount", { precision: 10, scale: 2 }).notNull(),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull(),
  issuedAt: timestamp("issued_at").defaultNow().notNull()
});
var loyaltyPoints = pgTable("loyalty_points", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "cascade" }).notNull(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
  pointsDelta: integer("points_delta").notNull(),
  type: text("type").notNull(),
  // earned, redeemed, birthday_bonus, referral_bonus, admin_adjustment
  description: text("description").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var rewards = pgTable("rewards", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  pointsCost: integer("points_cost").notNull(),
  discountType: text("discount_type").notNull(),
  // fixed, percent, free_item
  discountValue: numeric("discount_value", { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric("min_order_amount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  voucherCode: text("voucher_code").notNull().unique(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var reviews = pgTable("reviews", {
  id: serial("id").primaryKey(),
  foodItemId: integer("food_item_id").references(() => foodItems.id, { onDelete: "cascade" }),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }),
  customerName: text("customer_name").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var waiterRequests = pgTable("waiter_requests", {
  id: serial("id").primaryKey(),
  tableId: integer("table_id").references(() => restaurantTables.id, { onDelete: "cascade" }),
  tableNumber: text("table_number").notNull(),
  requestType: text("request_type").notNull(),
  // water, napkins, bill, assistance, other
  note: text("note"),
  status: text("status").default("pending").notNull(),
  // pending, acknowledged, resolved
  assignedStaffId: integer("assigned_staff_id").references(() => staff.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at")
});
var deliveryAssignments = pgTable("delivery_assignments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull().unique(),
  driverStaffId: integer("driver_staff_id").references(() => staff.id, { onDelete: "set null" }),
  driverName: text("driver_name"),
  driverPhone: text("driver_phone"),
  deliveryStatus: text("delivery_status").default("unassigned").notNull(),
  // unassigned, assigned, picked_up, out_for_delivery, delivered
  estimatedDeliveryMinutes: integer("estimated_delivery_minutes").default(35).notNull(),
  dispatchedAt: timestamp("dispatched_at"),
  deliveredAt: timestamp("delivered_at")
});
var notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  targetRole: text("target_role").default("all").notNull(),
  // customer, kitchen, waiter, admin, all
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  channel: text("channel").default("in_app").notNull(),
  // in_app, email, sms
  isRead: boolean("is_read").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var promotions = pgTable("promotions", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  discountType: text("discount_type").notNull(),
  // percent, fixed
  discountValue: numeric("discount_value", { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric("min_order_amount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorEmail: text("actor_email").notNull(),
  actorRole: text("actor_role").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  details: jsonb("details").$type().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var foodCategoriesRelations = relations(foodCategories, ({ many }) => ({
  items: many(foodItems)
}));
var foodItemsRelations = relations(foodItems, ({ one, many }) => ({
  category: one(foodCategories, {
    fields: [foodItems.categoryId],
    references: [foodCategories.id]
  }),
  customizations: many(foodCustomizations),
  addons: many(addons),
  reviews: many(reviews)
}));
var foodCustomizationsRelations = relations(foodCustomizations, ({ one }) => ({
  foodItem: one(foodItems, {
    fields: [foodCustomizations.foodItemId],
    references: [foodItems.id]
  })
}));
var addonsRelations = relations(addons, ({ one }) => ({
  foodItem: one(foodItems, {
    fields: [addons.foodItemId],
    references: [foodItems.id]
  })
}));
var ordersRelations = relations(orders, ({ one, many }) => ({
  items: many(orderItems),
  statusHistory: many(orderStatusHistory),
  payments: many(payments),
  invoice: one(invoices, {
    fields: [orders.id],
    references: [invoices.orderId]
  }),
  deliveryAssignment: one(deliveryAssignments, {
    fields: [orders.id],
    references: [deliveryAssignments.orderId]
  }),
  table: one(restaurantTables, {
    fields: [orders.tableId],
    references: [restaurantTables.id]
  })
}));
var orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id]
  })
}));
var orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderStatusHistory.orderId],
    references: [orders.id]
  })
}));

// src/utils/dbUrl.ts
function validatePostgresUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, reason: "Empty connection string" };
  }
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) {
    if (trimmed.startsWith("sb_")) {
      return {
        valid: false,
        reason: "Received a Supabase API key (sb_...) instead of a PostgreSQL connection string (postgresql://...)."
      };
    }
    return {
      valid: false,
      reason: "Connection string must start with postgresql:// or postgres://."
    };
  }
  if (/\[YOUR-PASSWORD\]|<PROJECT_REF>|<REGION>|<[^>]+>/i.test(trimmed)) {
    return {
      valid: false,
      reason: "Connection string still contains unreplaced placeholders (<...> or [YOUR-PASSWORD])."
    };
  }
  let normalized = trimmed;
  const schemeIdx = normalized.indexOf("://");
  const afterScheme = normalized.slice(schemeIdx + 3);
  const slashIdx = afterScheme.indexOf("/");
  const authority = slashIdx >= 0 ? afterScheme.slice(0, slashIdx) : afterScheme;
  const atCount = (authority.match(/@/g) || []).length;
  if (atCount > 1) {
    const lastAt = authority.lastIndexOf("@");
    const userInfo = authority.slice(0, lastAt);
    const hostPort = authority.slice(lastAt + 1);
    const colonIdx = userInfo.indexOf(":");
    if (colonIdx >= 0) {
      const user = userInfo.slice(0, colonIdx);
      const pass = userInfo.slice(colonIdx + 1).replace(/@/g, "%40");
      const fixedAuthority = `${user}:${pass}@${hostPort}`;
      normalized = `${normalized.slice(0, schemeIdx + 3)}${fixedAuthority}${slashIdx >= 0 ? afterScheme.slice(slashIdx) : ""}`;
    }
  }
  try {
    const parsed = new URL(normalized);
    if (!parsed.hostname || parsed.hostname === "base") {
      return { valid: false, reason: "Connection string is missing a valid database hostname." };
    }
    return { valid: true, url: normalized };
  } catch {
    return { valid: false, reason: "Malformed PostgreSQL URL." };
  }
}
function resolveDbTarget(env) {
  const rawConnection = (env.DATABASE_URL || env.SUPABASE_DB_URL || env.POSTGRES_URL || env.POSTGRESQL_URL || "").trim();
  const hasSqlParams = Boolean(env.SQL_HOST && env.SQL_DB_NAME && env.SQL_USER);
  if (rawConnection) {
    const check = validatePostgresUrl(rawConnection);
    if (check.valid) {
      const isLocal = check.url.includes("localhost") || check.url.includes("127.0.0.1") || env.PGSSLMODE === "disable";
      let connectionString = check.url;
      if (!isLocal) {
        try {
          const parsed = new URL(connectionString);
          if (parsed.searchParams.has("sslmode")) {
            parsed.searchParams.delete("sslmode");
          }
          if (parsed.hostname.endsWith(".pooler.supabase.com") && parsed.port === "5432") {
            parsed.port = "6543";
          }
          connectionString = parsed.toString();
        } catch {
        }
      }
      return {
        mode: "connection_string",
        connectionString,
        isLocal
      };
    }
    if (hasSqlParams) {
      return {
        mode: "params",
        warning: `[DB] Ignoring invalid DATABASE_URL (${check.reason}); falling back to SQL_HOST.`
      };
    }
    return {
      mode: "connection_string",
      connectionString: rawConnection,
      error: `[DB] Invalid DATABASE_URL: ${check.reason}`
    };
  }
  return { mode: "params" };
}

// src/db/index.ts
function buildPoolConfig() {
  const target = resolveDbTarget(process.env);
  if (target.warning) {
    console.warn(target.warning);
  }
  if (target.error) {
    console.error(target.error);
  }
  if (target.mode === "connection_string" && target.connectionString) {
    const isServerless = Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
    return {
      connectionString: target.connectionString,
      ssl: target.isLocal ? false : { rejectUnauthorized: false },
      max: isServerless ? 1 : 2,
      idleTimeoutMillis: 5e3,
      connectionTimeoutMillis: 15e3,
      allowExitOnIdle: true
    };
  }
  return {
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 12,
    connectionTimeoutMillis: 15e3
  };
}
var createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/db/seed.ts
import bcrypt from "bcryptjs";
import { count, eq, sql as sql2 } from "drizzle-orm";

// src/db/ensureSchemaTables.ts
import { sql } from "drizzle-orm";
var EXPECTED_PUBLIC_TABLES = [
  "roles",
  "permissions",
  "users",
  "restaurants",
  "restaurant_settings",
  "restaurant_tables",
  "qr_codes",
  "food_categories",
  "food_items",
  "food_customizations",
  "addons",
  "customers",
  "customer_addresses",
  "staff",
  "orders",
  "order_items",
  "order_status_history",
  "payments",
  "invoices",
  "loyalty_points",
  "rewards",
  "reviews",
  "waiter_requests",
  "delivery_assignments",
  "notifications",
  "promotions",
  "audit_logs"
];
async function ensurePostgresSchemaTables() {
  const existing = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `);
  const existingSet = new Set(
    existing.rows.map((r) => r.table_name)
  );
  if (EXPECTED_PUBLIC_TABLES.every((t) => existingSet.has(t))) {
    return;
  }
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "roles" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" text NOT NULL UNIQUE,
      "label" text NOT NULL,
      "description" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "permissions" (
      "id" serial PRIMARY KEY NOT NULL,
      "role_id" integer NOT NULL REFERENCES "roles"("id") ON DELETE cascade,
      "resource" text NOT NULL,
      "can_read" boolean DEFAULT true NOT NULL,
      "can_write" boolean DEFAULT false NOT NULL,
      "can_delete" boolean DEFAULT false NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "users" (
      "id" serial PRIMARY KEY NOT NULL,
      "uid" text NOT NULL UNIQUE,
      "email" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "phone" text,
      "password_hash" text,
      "role_id" integer REFERENCES "roles"("id"),
      "role_name" text DEFAULT 'customer' NOT NULL,
      "avatar_url" text,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "users_email_idx" ON "users" ("email");

    CREATE TABLE IF NOT EXISTS "restaurants" (
      "id" serial PRIMARY KEY NOT NULL,
      "slug" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "tagline" text,
      "description" text,
      "logo_url" text,
      "address" text NOT NULL,
      "phone" text NOT NULL,
      "email" text NOT NULL,
      "opening_hours" text NOT NULL,
      "currency" text DEFAULT 'BDT' NOT NULL,
      "currency_symbol" text DEFAULT '৳' NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "restaurant_settings" (
      "id" serial PRIMARY KEY NOT NULL,
      "restaurant_id" integer NOT NULL UNIQUE REFERENCES "restaurants"("id") ON DELETE cascade,
      "tax_rate_percent" numeric(5, 2) DEFAULT '8.50' NOT NULL,
      "service_charge_percent" numeric(5, 2) DEFAULT '5.00' NOT NULL,
      "base_delivery_fee" numeric(10, 2) DEFAULT '4.50' NOT NULL,
      "free_delivery_threshold" numeric(10, 2) DEFAULT '45.00' NOT NULL,
      "delivery_zones" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "hero_slides" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "points_per_dollar" integer DEFAULT 10 NOT NULL,
      "point_value_in_cents" integer DEFAULT 1 NOT NULL,
      "min_redeem_points" integer DEFAULT 100 NOT NULL,
      "max_redeem_percent" integer DEFAULT 50 NOT NULL,
      "payment_methods" jsonb DEFAULT '["card","cash","bkash","nagad","rocket","bank_transfer"]'::jsonb NOT NULL,
      "announcement_text" text,
      "auto_accept_orders" boolean DEFAULT false NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "restaurant_tables" (
      "id" serial PRIMARY KEY NOT NULL,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "table_number" text NOT NULL UNIQUE,
      "label" text NOT NULL,
      "capacity" integer DEFAULT 4 NOT NULL,
      "zone" text DEFAULT 'Main Dining' NOT NULL,
      "status" text DEFAULT 'available' NOT NULL,
      "pos_x" integer DEFAULT 0 NOT NULL,
      "pos_y" integer DEFAULT 0 NOT NULL,
      "shape" text DEFAULT 'square' NOT NULL,
      "assigned_staff_id" integer,
      "current_guest_name" text,
      "active_order_id" integer,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "qr_codes" (
      "id" serial PRIMARY KEY NOT NULL,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "table_id" integer NOT NULL UNIQUE REFERENCES "restaurant_tables"("id") ON DELETE cascade,
      "code_token" text NOT NULL UNIQUE,
      "target_path" text NOT NULL,
      "scans_count" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "food_categories" (
      "id" serial PRIMARY KEY NOT NULL,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "slug" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "description" text,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "food_items" (
      "id" serial PRIMARY KEY NOT NULL,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "category_id" integer NOT NULL REFERENCES "food_categories"("id") ON DELETE cascade,
      "slug" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "description" text NOT NULL,
      "price" numeric(10, 2) NOT NULL,
      "discount_percent" integer DEFAULT 0 NOT NULL,
      "offer_label" text,
      "image_url" text NOT NULL,
      "is_available" boolean DEFAULT true NOT NULL,
      "is_featured" boolean DEFAULT false NOT NULL,
      "is_vegetarian" boolean DEFAULT false NOT NULL,
      "stock_quantity" integer DEFAULT 50 NOT NULL,
      "prep_time_minutes" integer DEFAULT 15 NOT NULL,
      "calories" integer DEFAULT 480,
      "ingredients" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "allergens" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "spice_levels" jsonb DEFAULT '["Mild","Medium","Hot"]'::jsonb NOT NULL,
      "rating_avg" numeric(3, 2) DEFAULT '4.80' NOT NULL,
      "rating_count" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "food_items_cat_idx" ON "food_items" ("category_id");

    CREATE TABLE IF NOT EXISTS "food_customizations" (
      "id" serial PRIMARY KEY NOT NULL,
      "food_item_id" integer NOT NULL REFERENCES "food_items"("id") ON DELETE cascade,
      "group_name" text NOT NULL,
      "option_name" text NOT NULL,
      "price_delta" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "is_default" boolean DEFAULT false NOT NULL,
      "is_required" boolean DEFAULT false NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "addons" (
      "id" serial PRIMARY KEY NOT NULL,
      "food_item_id" integer NOT NULL REFERENCES "food_items"("id") ON DELETE cascade,
      "name" text NOT NULL,
      "price" numeric(10, 2) NOT NULL,
      "is_available" boolean DEFAULT true NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "customers" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer REFERENCES "users"("id") ON DELETE set null,
      "name" text NOT NULL,
      "email" text,
      "phone" text NOT NULL,
      "birthday" text,
      "referral_code" text UNIQUE,
      "referred_by" text,
      "membership_tier" text DEFAULT 'Bronze' NOT NULL,
      "total_points" integer DEFAULT 0 NOT NULL,
      "lifetime_spend" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "total_orders" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "customer_addresses" (
      "id" serial PRIMARY KEY NOT NULL,
      "customer_id" integer NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
      "label" text NOT NULL,
      "street" text NOT NULL,
      "apartment" text,
      "city" text NOT NULL,
      "zone" text DEFAULT 'Central District' NOT NULL,
      "instructions" text,
      "is_default" boolean DEFAULT false NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "staff" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer REFERENCES "users"("id") ON DELETE set null,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "name" text NOT NULL,
      "email" text NOT NULL,
      "phone" text,
      "role" text NOT NULL,
      "shift_status" text DEFAULT 'on_duty' NOT NULL,
      "assigned_zone" text,
      "orders_handled" integer DEFAULT 0 NOT NULL,
      "avg_serve_minutes" integer DEFAULT 14 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "orders" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_number" text NOT NULL UNIQUE,
      "tracking_token" text NOT NULL UNIQUE,
      "restaurant_id" integer NOT NULL REFERENCES "restaurants"("id") ON DELETE cascade,
      "customer_id" integer REFERENCES "customers"("id") ON DELETE set null,
      "table_id" integer REFERENCES "restaurant_tables"("id") ON DELETE set null,
      "table_number" text,
      "order_type" text NOT NULL,
      "customer_name" text NOT NULL,
      "customer_phone" text NOT NULL,
      "customer_email" text,
      "delivery_address" text,
      "delivery_zone" text,
      "delivery_notes" text,
      "status" text DEFAULT 'order_placed' NOT NULL,
      "rejection_reason" text,
      "payment_status" text DEFAULT 'pending' NOT NULL,
      "payment_method" text DEFAULT 'card' NOT NULL,
      "subtotal" numeric(10, 2) NOT NULL,
      "discount_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "manual_discount_percent" integer DEFAULT 0 NOT NULL,
      "manual_discount_label" text,
      "loyalty_discount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "points_redeemed" integer DEFAULT 0 NOT NULL,
      "points_earned" integer DEFAULT 0 NOT NULL,
      "tax_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "service_charge" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "delivery_fee" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "tip_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "total_amount" numeric(10, 2) NOT NULL,
      "promo_code" text,
      "estimated_prep_minutes" integer DEFAULT 20 NOT NULL,
      "split_count" integer DEFAULT 1 NOT NULL,
      "special_instructions" text,
      "kitchen_started_at" timestamp,
      "ready_at" timestamp,
      "completed_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "orders_status_idx" ON "orders" ("status");
    CREATE INDEX IF NOT EXISTS "orders_number_idx" ON "orders" ("order_number");

    CREATE TABLE IF NOT EXISTS "order_items" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE cascade,
      "food_item_id" integer REFERENCES "food_items"("id") ON DELETE set null,
      "food_name" text NOT NULL,
      "quantity" integer DEFAULT 1 NOT NULL,
      "unit_price" numeric(10, 2) NOT NULL,
      "total_price" numeric(10, 2) NOT NULL,
      "selected_customizations" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "selected_addons" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "spice_level" text DEFAULT 'Medium',
      "special_instructions" text
    );

    CREATE TABLE IF NOT EXISTS "order_status_history" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE cascade,
      "status" text NOT NULL,
      "note" text,
      "updated_by" text DEFAULT 'System' NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "payments" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL REFERENCES "orders"("id") ON DELETE cascade,
      "transaction_ref" text NOT NULL UNIQUE,
      "method" text NOT NULL,
      "amount" numeric(10, 2) NOT NULL,
      "split_index" integer DEFAULT 1 NOT NULL,
      "status" text DEFAULT 'verified' NOT NULL,
      "verified_by_server" boolean DEFAULT true NOT NULL,
      "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "invoices" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE cascade,
      "invoice_number" text NOT NULL UNIQUE,
      "subtotal" numeric(10, 2) NOT NULL,
      "tax_amount" numeric(10, 2) NOT NULL,
      "service_charge" numeric(10, 2) NOT NULL,
      "delivery_fee" numeric(10, 2) NOT NULL,
      "discount_amount" numeric(10, 2) NOT NULL,
      "tip_amount" numeric(10, 2) NOT NULL,
      "total_amount" numeric(10, 2) NOT NULL,
      "issued_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "loyalty_points" (
      "id" serial PRIMARY KEY NOT NULL,
      "customer_id" integer NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
      "order_id" integer REFERENCES "orders"("id") ON DELETE set null,
      "points_delta" integer NOT NULL,
      "type" text NOT NULL,
      "description" text NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "rewards" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" text NOT NULL,
      "description" text NOT NULL,
      "points_cost" integer NOT NULL,
      "discount_type" text NOT NULL,
      "discount_value" numeric(10, 2) NOT NULL,
      "min_order_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "voucher_code" text NOT NULL UNIQUE,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "reviews" (
      "id" serial PRIMARY KEY NOT NULL,
      "food_item_id" integer REFERENCES "food_items"("id") ON DELETE cascade,
      "order_id" integer REFERENCES "orders"("id") ON DELETE set null,
      "customer_id" integer REFERENCES "customers"("id") ON DELETE set null,
      "customer_name" text NOT NULL,
      "rating" integer NOT NULL,
      "comment" text NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "waiter_requests" (
      "id" serial PRIMARY KEY NOT NULL,
      "table_id" integer REFERENCES "restaurant_tables"("id") ON DELETE cascade,
      "table_number" text NOT NULL,
      "request_type" text NOT NULL,
      "note" text,
      "status" text DEFAULT 'pending' NOT NULL,
      "assigned_staff_id" integer REFERENCES "staff"("id") ON DELETE set null,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "resolved_at" timestamp
    );

    CREATE TABLE IF NOT EXISTS "delivery_assignments" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE cascade,
      "driver_staff_id" integer REFERENCES "staff"("id") ON DELETE set null,
      "driver_name" text,
      "driver_phone" text,
      "delivery_status" text DEFAULT 'unassigned' NOT NULL,
      "estimated_delivery_minutes" integer DEFAULT 35 NOT NULL,
      "dispatched_at" timestamp,
      "delivered_at" timestamp
    );

    CREATE TABLE IF NOT EXISTS "notifications" (
      "id" serial PRIMARY KEY NOT NULL,
      "target_role" text DEFAULT 'all' NOT NULL,
      "order_id" integer REFERENCES "orders"("id") ON DELETE cascade,
      "title" text NOT NULL,
      "message" text NOT NULL,
      "channel" text DEFAULT 'in_app' NOT NULL,
      "is_read" boolean DEFAULT false NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "promotions" (
      "id" serial PRIMARY KEY NOT NULL,
      "code" text NOT NULL UNIQUE,
      "title" text NOT NULL,
      "description" text NOT NULL,
      "discount_type" text NOT NULL,
      "discount_value" numeric(10, 2) NOT NULL,
      "min_order_amount" numeric(10, 2) DEFAULT '0.00' NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "expires_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "audit_logs" (
      "id" serial PRIMARY KEY NOT NULL,
      "actor_email" text NOT NULL,
      "actor_role" text NOT NULL,
      "action" text NOT NULL,
      "entity_type" text NOT NULL,
      "entity_id" text,
      "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
  `);
}

// src/utils/imageUpload.ts
function isValidDishImageUrl(raw) {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/src/assets/") || trimmed.startsWith("/assets/")) return true;
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function sanitizeDishImageUrl(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isValidDishImageUrl(trimmed) ? trimmed : null;
}

// src/utils/heroSlides.ts
var DEFAULT_HERO_SLIDES = [
  {
    id: "feast",
    eyebrow: "Evening Chef Tasting \xB7 Limited Seating",
    headline: "Open-Hearth Saffron Feast for Table or Delivery",
    subcopy: "Complimentary Saffron Alphonso Mango Lassi on dine-in orders over \u09F340 or 15% off pickup with EMBER15.",
    promoLabel: "Code: EMBER15",
    imageUrl: "/src/assets/images/hero_saffron_ember_1795067718969.jpg",
    dishMatchName: "Paneer Butter Masala",
    isActive: true
  },
  {
    id: "pizza",
    eyebrow: "72-Hour Fermented Sourdough",
    headline: "Wood-Fired Burrata Margherita & Charred Basil",
    subcopy: "Blistered at 850\xB0F in our oak-fired brick oven with San Marzano tomatoes and cold-pressed olive oil.",
    promoLabel: "Wood-Fired Favorite",
    imageUrl: "/src/assets/images/dish_woodfired_pizza_1795067719155.jpg",
    dishMatchName: "Wood-Fired Burrata Margherita",
    isActive: true
  },
  {
    id: "biryani",
    eyebrow: "Sealed Clay-Pot Dum Craft",
    headline: "Royal Clay-Pot Kashmiri Saffron Biryani",
    subcopy: "Aged basmati steamed under a golden pastry seal with caramelized shallots, rosewater, and toasted cashews.",
    promoLabel: "House Signature",
    imageUrl: "/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg",
    dishMatchName: "Royal Clay-Pot Saffron Biryani",
    isActive: true
  },
  {
    id: "burger",
    eyebrow: "Charcoal Grill Special",
    headline: "Ember Double Wagyu Smash & Aged Cheddar",
    subcopy: "Seared over glowing hardwood embers on toasted brioche with smoked harissa aioli and crisp pickles.",
    promoLabel: "Fresh Off The Grill",
    imageUrl: "/src/assets/images/dish_wagyu_burger_1795067718657.jpg",
    dishMatchName: "Ember Double Smash Burger",
    isActive: true
  },
  {
    id: "drinks",
    eyebrow: "Crafted Beverages & Desserts",
    headline: "Alphonso Mango Lassi & Saffron Pistachio Treats",
    subcopy: "Velvety chilled yogurt elixirs and warm cardamom sweets crafted to pair with every spice level.",
    promoLabel: "Sweet Pairing",
    imageUrl: "/src/assets/images/dish_drinks_desserts_1795067719027.jpg",
    dishMatchName: "Saffron Alphonso Mango Lassi",
    isActive: true
  }
];
var FALLBACK_SLIDE_IMAGE = "/src/assets/images/hero_saffron_ember_1795067718969.jpg";
function buildDefaultHeroSlides(menuItems = []) {
  return DEFAULT_HERO_SLIDES.map((slide) => {
    const matched = slide.dishMatchName ? menuItems.find((item) => item.name.toLowerCase() === slide.dishMatchName.toLowerCase()) : void 0;
    return {
      ...slide,
      foodItemId: matched?.id ?? null
    };
  });
}
function sanitizeHeroSlides(input, validFoodIds) {
  if (!Array.isArray(input)) return [];
  const results = [];
  for (let i = 0; i < Math.min(input.length, 12); i++) {
    const raw = input[i];
    if (!raw || typeof raw !== "object") continue;
    const item = raw;
    const headline = String(item.headline ?? "").trim().slice(0, 140);
    if (!headline) continue;
    const idRaw = String(item.id ?? "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const id = idRaw || `slide-${i + 1}-${Date.now().toString(36)}`;
    const eyebrow = String(item.eyebrow ?? "").trim().slice(0, 90) || "Featured Special";
    const subcopy = String(item.subcopy ?? "").trim().slice(0, 260);
    const promoLabel = String(item.promoLabel ?? "").trim().slice(0, 48) || "Special Offer";
    const safeImg = sanitizeDishImageUrl(typeof item.imageUrl === "string" ? item.imageUrl : "") ?? FALLBACK_SLIDE_IMAGE;
    let foodItemId = null;
    if (item.foodItemId !== null && item.foodItemId !== void 0 && item.foodItemId !== "") {
      const parsedId = Number(item.foodItemId);
      if (Number.isInteger(parsedId) && parsedId > 0) {
        if (!validFoodIds || validFoodIds.has(parsedId)) {
          foodItemId = parsedId;
        }
      }
    }
    const dishMatchName = typeof item.dishMatchName === "string" && item.dishMatchName.trim() ? item.dishMatchName.trim().slice(0, 120) : null;
    results.push({
      id,
      eyebrow,
      headline,
      subcopy,
      promoLabel,
      imageUrl: safeImg,
      foodItemId,
      dishMatchName,
      isActive: item.isActive !== false
    });
  }
  return results;
}

// src/db/seed.ts
var seedPromise = null;
async function ensureDatabaseSeeded() {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
async function ensureSchemaColumns() {
  const existing = await db.execute(sql2`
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
    existing.rows.map(
      (r) => `${r.table_name}.${r.column_name}`
    )
  );
  if (found.has("restaurant_settings.hero_slides") && found.has("food_items.offer_label") && found.has("orders.manual_discount_percent") && found.has("orders.manual_discount_label")) {
    return;
  }
  try {
    if (!found.has("restaurant_settings.hero_slides")) {
      await db.execute(
        sql2`ALTER TABLE restaurant_settings ADD COLUMN IF NOT EXISTS hero_slides jsonb NOT NULL DEFAULT '[]'::jsonb`
      );
    }
    if (!found.has("food_items.offer_label")) {
      await db.execute(sql2`ALTER TABLE food_items ADD COLUMN IF NOT EXISTS offer_label text`);
    }
    if (!found.has("orders.manual_discount_percent")) {
      await db.execute(
        sql2`ALTER TABLE orders ADD COLUMN IF NOT EXISTS manual_discount_percent integer NOT NULL DEFAULT 0`
      );
    }
    if (!found.has("orders.manual_discount_label")) {
      await db.execute(sql2`ALTER TABLE orders ADD COLUMN IF NOT EXISTS manual_discount_label text`);
    }
  } catch (err) {
    console.warn("Skipping schema column auto-migration (manage schema via UpdateSchema):", err);
  }
}
async function ensureHeroSlidesAndOffersSeeded() {
  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return;
  const [settingsRow] = await db.select().from(restaurantSettings).where(eq(restaurantSettings.restaurantId, restaurant.id)).limit(1);
  const allItems = await db.select().from(foodItems);
  if (settingsRow && (!Array.isArray(settingsRow.heroSlides) || settingsRow.heroSlides.length === 0)) {
    const defaultSlides = buildDefaultHeroSlides(allItems);
    await db.update(restaurantSettings).set({ heroSlides: defaultSlides, updatedAt: /* @__PURE__ */ new Date() }).where(eq(restaurantSettings.id, settingsRow.id));
  }
  const feastCombo = allItems.find((it) => it.slug === "fire-kitchen-feast-for-two");
  if (feastCombo && feastCombo.discountPercent > 0 && !feastCombo.offerLabel) {
    await db.update(foodItems).set({ offerLabel: "Mega Sale" }).where(eq(foodItems.id, feastCombo.id));
  }
}
async function runSeed() {
  if (resolveDbTarget(process.env).mode === "connection_string") {
    await ensurePostgresSchemaTables();
  }
  await ensureSchemaColumns();
  const existing = await db.select({ total: count() }).from(restaurants);
  if (Number(existing[0]?.total ?? 0) > 0) {
    await ensureHistoricalOrdersSeeded();
    await ensureHeroSlidesAndOffersSeeded();
    return;
  }
  const insertedRoles = await db.insert(roles).values([
    { name: "super_admin", label: "Super Admin", description: "Full platform, billing, staff, and settings control" },
    { name: "owner", label: "Restaurant Owner", description: "Executive analytics, financials, and multi-branch control" },
    { name: "manager", label: "Floor & Shift Manager", description: "Orders, floor tables, menu availability, and staff shifts" },
    { name: "kitchen", label: "Kitchen Staff", description: "Kitchen Display System (KDS) and food preparation workflow" },
    { name: "waiter", label: "Waiter / Floor Staff", description: "Assigned tables, waiter calls, serving, and bill requests" },
    { name: "delivery", label: "Delivery Courier", description: "Delivery queue, dispatch status, and handoff confirmation" },
    { name: "customer", label: "Customer", description: "Online ordering, QR table dining, rewards, and live tracking" }
  ]).returning();
  const roleMap = new Map(insertedRoles.map((r) => [r.name, r.id]));
  await db.insert(permissions).values([
    { roleId: roleMap.get("super_admin"), resource: "all", canRead: true, canWrite: true, canDelete: true },
    { roleId: roleMap.get("manager"), resource: "orders", canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get("kitchen"), resource: "kitchen", canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get("waiter"), resource: "floor", canRead: true, canWrite: true, canDelete: false },
    { roleId: roleMap.get("delivery"), resource: "delivery", canRead: true, canWrite: true, canDelete: false }
  ]);
  const [restaurant] = await db.insert(restaurants).values({
    slug: "the-sun-developer",
    name: "The Sun Developer",
    tagline: "Contemporary Fire-Kitchen & Dining Room",
    description: "An open-hearth culinary house pairing slow-simmered saffron curries, blistered wood-fired sourdough pizzas, and charcoal-seared classics with seamless table QR and live delivery orchestration.",
    address: "418 Mercer Street, Culinary District, NY 10013",
    phone: "+1 (212) 555-0194",
    email: "concierge@saffronember.com",
    openingHours: "Daily 08:00 AM \u2013 11:30 PM",
    currency: "BDT",
    currencySymbol: "\u09F3"
  }).returning();
  await db.insert(restaurantSettings).values({
    restaurantId: restaurant.id,
    taxRatePercent: "8.50",
    serviceChargePercent: "5.00",
    baseDeliveryFee: "4.50",
    freeDeliveryThreshold: "45.00",
    deliveryZones: [
      { name: "Central District", fee: 3.5, etaMinutes: 25 },
      { name: "Midtown Core", fee: 4.5, etaMinutes: 35 },
      { name: "Riverside North", fee: 6, etaMinutes: 45 }
    ],
    pointsPerDollar: 10,
    pointValueInCents: 1,
    minRedeemPoints: 100,
    maxRedeemPercent: 50,
    paymentMethods: ["card", "cash", "bkash", "nagad", "rocket", "bank_transfer"],
    announcementText: "Complimentary Saffron Mango Lassi on dine-in orders over \u09F340 \xB7 Use code EMBER15 for 15% off online pickup.",
    autoAcceptOrders: false
  });
  const passwordHash = await bcrypt.hash("SaffronDemo2026!", 10);
  const superAdminPasswordHash = await bcrypt.hash("sanjadul@19091", 10);
  const insertedUsers = await db.insert(users).values([
    {
      uid: "local-admin-01",
      email: "sanjadulislamsun15@gmail.com",
      name: "Aarav Mehta",
      phone: "+12125550101",
      passwordHash: superAdminPasswordHash,
      roleId: roleMap.get("super_admin"),
      roleName: "super_admin"
    },
    {
      uid: "local-kitchen-01",
      email: "kitchen@saffronember.com",
      name: "Chef Elena Vance",
      phone: "+12125550102",
      passwordHash,
      roleId: roleMap.get("kitchen"),
      roleName: "kitchen"
    },
    {
      uid: "local-staff-01",
      email: "staff@saffronember.com",
      name: "Marcus Reed",
      phone: "+12125550103",
      passwordHash,
      roleId: roleMap.get("waiter"),
      roleName: "waiter"
    },
    {
      uid: "local-delivery-01",
      email: "courier@saffronember.com",
      name: "Tariq Hassan",
      phone: "+12125550104",
      passwordHash,
      roleId: roleMap.get("delivery"),
      roleName: "delivery"
    },
    {
      uid: "local-customer-01",
      email: "guest@saffronember.com",
      name: "Nadia Rahman",
      phone: "+12125550188",
      passwordHash,
      roleId: roleMap.get("customer"),
      roleName: "customer"
    }
  ]).returning();
  const userByEmail = new Map(insertedUsers.map((u) => [u.email, u]));
  const insertedStaff = await db.insert(staff).values([
    {
      userId: userByEmail.get("sanjadulislamsun15@gmail.com").id,
      restaurantId: restaurant.id,
      name: "Aarav Mehta",
      email: "sanjadulislamsun15@gmail.com",
      phone: "+12125550101",
      role: "super_admin",
      shiftStatus: "on_duty",
      assignedZone: "All Operations",
      ordersHandled: 148,
      avgServeMinutes: 11
    },
    {
      userId: userByEmail.get("kitchen@saffronember.com").id,
      restaurantId: restaurant.id,
      name: "Chef Elena Vance",
      email: "kitchen@saffronember.com",
      phone: "+12125550102",
      role: "kitchen",
      shiftStatus: "on_duty",
      assignedZone: "Wood Hearth & Curry Pass",
      ordersHandled: 214,
      avgServeMinutes: 13
    },
    {
      userId: userByEmail.get("staff@saffronember.com").id,
      restaurantId: restaurant.id,
      name: "Marcus Reed",
      email: "staff@saffronember.com",
      phone: "+12125550103",
      role: "waiter",
      shiftStatus: "on_duty",
      assignedZone: "Main Dining",
      ordersHandled: 186,
      avgServeMinutes: 12
    },
    {
      userId: userByEmail.get("courier@saffronember.com").id,
      restaurantId: restaurant.id,
      name: "Tariq Hassan",
      email: "courier@saffronember.com",
      phone: "+12125550104",
      role: "delivery",
      shiftStatus: "on_duty",
      assignedZone: "Central District",
      ordersHandled: 94,
      avgServeMinutes: 24
    }
  ]).returning();
  const waiterStaff = insertedStaff.find((s) => s.role === "waiter");
  const courierStaff = insertedStaff.find((s) => s.role === "delivery");
  const [demoCustomer] = await db.insert(customers).values({
    userId: userByEmail.get("guest@saffronember.com").id,
    name: "Nadia Rahman",
    email: "guest@saffronember.com",
    phone: "+12125550188",
    birthday: "1995-05-14",
    referralCode: "NADIA-SE26",
    membershipTier: "Gold",
    totalPoints: 2340,
    lifetimeSpend: "428.50",
    totalOrders: 9
  }).returning();
  await db.insert(customerAddresses).values([
    {
      customerId: demoCustomer.id,
      label: "Home",
      street: "74 Crosby Street",
      apartment: "Apt 4B",
      city: "New York, NY",
      zone: "Central District",
      instructions: "Call on arrival at front intercom.",
      isDefault: true
    },
    {
      customerId: demoCustomer.id,
      label: "Studio Office",
      street: "215 Hudson Street",
      apartment: "Suite 900",
      city: "New York, NY",
      zone: "Midtown Core",
      instructions: "Leave with lobby reception.",
      isDefault: false
    }
  ]);
  await db.insert(loyaltyPoints).values([
    {
      customerId: demoCustomer.id,
      pointsDelta: 1500,
      type: "earned",
      description: "Accumulated dining & online ordering points"
    },
    {
      customerId: demoCustomer.id,
      pointsDelta: 500,
      type: "birthday_bonus",
      description: "Annual Gold Member Birthday Bonus"
    },
    {
      customerId: demoCustomer.id,
      pointsDelta: 340,
      type: "referral_bonus",
      description: "Referred 2 friends to The Sun Developer"
    }
  ]);
  const insertedCategories = await db.insert(foodCategories).values([
    { restaurantId: restaurant.id, slug: "breakfast", name: "Breakfast", description: "Morning hearth plates & artisan chai", sortOrder: 1 },
    { restaurantId: restaurant.id, slug: "lunch", name: "Lunch", description: "Midday curries, grain bowls & flatbreads", sortOrder: 2 },
    { restaurantId: restaurant.id, slug: "dinner", name: "Dinner", description: "Signature saffron mains & slow-cooked pots", sortOrder: 3 },
    { restaurantId: restaurant.id, slug: "fast-food", name: "Fast Food", description: "Crispy street bites & charcoal skewers", sortOrder: 4 },
    { restaurantId: restaurant.id, slug: "pizza", name: "Pizza", description: "72-hour fermented wood-fired sourdough pies", sortOrder: 5 },
    { restaurantId: restaurant.id, slug: "burgers", name: "Burgers", description: "Dry-aged double-seared smash burgers", sortOrder: 6 },
    { restaurantId: restaurant.id, slug: "rice-biryani", name: "Rice & Biryani", description: "Clay-pot saffron dum biryani & fragrant rice", sortOrder: 7 },
    { restaurantId: restaurant.id, slug: "drinks", name: "Drinks", description: "Mango lassi, cold brews & botanical coolers", sortOrder: 8 },
    { restaurantId: restaurant.id, slug: "desserts", name: "Desserts", description: "Warm tarts, cardamom custards & gelato", sortOrder: 9 },
    { restaurantId: restaurant.id, slug: "special-offers", name: "Special Offers", description: "Chef combos & limited seasonal specials", sortOrder: 10 }
  ]).returning();
  const catMap = new Map(insertedCategories.map((c) => [c.slug, c.id]));
  const IMG_HERO = "/src/assets/images/hero_saffron_ember_1795067718969.jpg";
  const IMG_MASALA = "/src/assets/images/dish_butter_masala_1795067719023.jpg";
  const IMG_PIZZA = "/src/assets/images/dish_woodfired_pizza_1795067719155.jpg";
  const IMG_BURGER = "/src/assets/images/dish_wagyu_burger_1795067718657.jpg";
  const IMG_BIRYANI = "/src/assets/images/dish_hyderabadi_biryani_1795067718103.jpg";
  const IMG_DRINK_DESSERT = "/src/assets/images/dish_drinks_desserts_1795067719027.jpg";
  const insertedItems = await db.insert(foodItems).values([
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("dinner"),
      slug: "paneer-butter-masala",
      name: "Paneer Butter Masala",
      description: "Hand-pressed paneer cubes simmered in velvety Kashmiri tomato-cashew gravy finished with saffron threads, cultured butter, and charred garlic naan.",
      price: "16.50",
      discountPercent: 0,
      imageUrl: IMG_MASALA,
      isAvailable: true,
      isFeatured: true,
      isVegetarian: true,
      stockQuantity: 42,
      prepTimeMinutes: 16,
      calories: 620,
      ingredients: ["Artisan Paneer", "San Marzano Tomatoes", "Kashmiri Saffron", "Cultured Butter", "Cashew Cream", "Fenugreek Leaves"],
      allergens: ["Dairy", "Tree Nuts"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.90",
      ratingCount: 64
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("pizza"),
      slug: "woodfired-margherita-sourdough",
      name: "Wood-Fired Burrata Margherita",
      description: "Blistered 72-hour fermented sourdough crust topped with crushed San Marzano tomatoes, creamy buffalo mozzarella, garden basil, and cold-pressed olive oil.",
      price: "19.00",
      discountPercent: 0,
      imageUrl: IMG_PIZZA,
      isAvailable: true,
      isFeatured: true,
      isVegetarian: true,
      stockQuantity: 28,
      prepTimeMinutes: 14,
      calories: 780,
      ingredients: ["Sourdough Flour", "San Marzano Tomato", "Buffalo Mozzarella", "Fresh Basil", "Extra Virgin Olive Oil"],
      allergens: ["Gluten", "Dairy"],
      spiceLevels: ["Mild", "Medium"],
      ratingAvg: "4.85",
      ratingCount: 51
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("burgers"),
      slug: "ember-wagyu-smash-burger",
      name: "Ember Double Smash Burger",
      description: "Double seared prime beef patties with aged sharp cheddar, pickled shallots, arugula, and smoky chipotle ember glaze on toasted brioche with herb fries.",
      price: "18.50",
      discountPercent: 10,
      imageUrl: IMG_BURGER,
      isAvailable: true,
      isFeatured: true,
      isVegetarian: false,
      stockQuantity: 35,
      prepTimeMinutes: 15,
      calories: 890,
      ingredients: ["Prime Beef", "Aged Cheddar", "Brioche Bun", "Smoky Ember Sauce", "Rosemary Fries"],
      allergens: ["Gluten", "Dairy", "Eggs"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.92",
      ratingCount: 83
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("rice-biryani"),
      slug: "royal-hyderabadi-dum-biryani",
      name: "Royal Clay-Pot Saffron Biryani",
      description: "Aged basmati rice steamed under pastry seal in an earthen handi with roasted whole spices, caramelized shallots, toasted cashews, mint, and cucumber raita.",
      price: "21.00",
      discountPercent: 0,
      imageUrl: IMG_BIRYANI,
      isAvailable: true,
      isFeatured: true,
      isVegetarian: false,
      stockQuantity: 30,
      prepTimeMinutes: 22,
      calories: 740,
      ingredients: ["Aged Basmati Rice", "Saffron Infusion", "Caramelized Onions", "Toasted Cashews", "Mint", "Cucumber Raita"],
      allergens: ["Dairy", "Tree Nuts"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.95",
      ratingCount: 92
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("drinks"),
      slug: "saffron-alphonso-mango-lassi",
      name: "Saffron Alphonso Mango Lassi",
      description: "Chilled stone-churned yogurt blended with ripe Alphonso mango puree, Kashmiri saffron strands, crushed green cardamom, and roasted pistachios.",
      price: "7.50",
      discountPercent: 0,
      imageUrl: IMG_DRINK_DESSERT,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: true,
      stockQuantity: 60,
      prepTimeMinutes: 5,
      calories: 240,
      ingredients: ["Alphonso Mango", "Artisan Yogurt", "Saffron", "Green Cardamom", "Pistachios"],
      allergens: ["Dairy", "Tree Nuts"],
      spiceLevels: ["Mild"],
      ratingAvg: "4.88",
      ratingCount: 38
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("desserts"),
      slug: "dark-chocolate-pistachio-tart",
      name: "Dark Chocolate Pistachio Tart",
      description: "Warm 70% Valrhona dark chocolate ganache tart in a cocoa sabl\xE9 shell finished with sea salt flakes and toasted Sicilian pistachio crumble.",
      price: "11.50",
      discountPercent: 0,
      imageUrl: IMG_DRINK_DESSERT,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: true,
      stockQuantity: 18,
      prepTimeMinutes: 8,
      calories: 430,
      ingredients: ["70% Dark Chocolate", "Roasted Pistachios", "Cultured Butter", "Cocoa Pastry", "Sea Salt"],
      allergens: ["Gluten", "Dairy", "Tree Nuts"],
      spiceLevels: ["Mild"],
      ratingAvg: "4.91",
      ratingCount: 44
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("breakfast"),
      slug: "hearth-shakshuka-flatbread",
      name: "Wood-Hearth Shakshuka & Flatbread",
      description: "Two farm eggs poached in smoky roasted pepper and spiced tomato ragout, topped with whipped feta and served straight with blistered hearth flatbread.",
      price: "14.50",
      discountPercent: 0,
      imageUrl: IMG_HERO,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: true,
      stockQuantity: 25,
      prepTimeMinutes: 12,
      calories: 510,
      ingredients: ["Farm Eggs", "Charred Bell Peppers", "Whipped Feta", "Wood-Fired Flatbread", "Zaatar"],
      allergens: ["Gluten", "Dairy", "Eggs"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.78",
      ratingCount: 29
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("lunch"),
      slug: "charred-chicken-saffron-bowl",
      name: "Charred Herb Chicken & Saffron Bowl",
      description: "Charcoal-grilled free-range chicken thighs over fragrant saffron rice, pickled cucumber, hummus, and warm flatbread.",
      price: "17.00",
      discountPercent: 0,
      imageUrl: IMG_HERO,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: false,
      stockQuantity: 32,
      prepTimeMinutes: 14,
      calories: 640,
      ingredients: ["Free-Range Chicken", "Saffron Rice", "Chickpea Hummus", "Fresh Herbs", "Lemon"],
      allergens: ["Sesame"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.82",
      ratingCount: 41
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("fast-food"),
      slug: "crispy-ember-fries-sliders",
      name: "Crispy Loaded Ember Fries & Sliders",
      description: "Hand-cut rosemary fries tossed with ember spice dust alongside twin mini smash sliders and house garlic aioli.",
      price: "13.50",
      discountPercent: 0,
      imageUrl: IMG_BURGER,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: false,
      stockQuantity: 45,
      prepTimeMinutes: 10,
      calories: 690,
      ingredients: ["Russet Potatoes", "Beef Sliders", "Aged Cheddar", "Rosemary", "Garlic Aioli"],
      allergens: ["Gluten", "Dairy", "Eggs"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.74",
      ratingCount: 33
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("pizza"),
      slug: "smoky-harissa-pepperoni-pie",
      name: "Smoky Harissa & Pepperoni Sourdough",
      description: "Crisp artisan pepperoni cups, hot honey drizzle, harissa tomato base, and aged provolone baked at 850\xB0F.",
      price: "21.50",
      discountPercent: 0,
      imageUrl: IMG_PIZZA,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: false,
      stockQuantity: 22,
      prepTimeMinutes: 15,
      calories: 860,
      ingredients: ["Sourdough Crust", "Pepperoni", "Harissa Sauce", "Provolone", "Hot Honey"],
      allergens: ["Gluten", "Dairy"],
      spiceLevels: ["Medium", "Hot"],
      ratingAvg: "4.89",
      ratingCount: 47
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("rice-biryani"),
      slug: "paneer-subz-dum-biryani",
      name: "Charred Paneer & Vegetable Dum Biryani",
      description: "Slow-cooked saffron basmati layered with smoky paneer, seasonal vegetables, rose water, and mint raita.",
      price: "18.00",
      discountPercent: 0,
      imageUrl: IMG_BIRYANI,
      isAvailable: true,
      isFeatured: false,
      isVegetarian: true,
      stockQuantity: 24,
      prepTimeMinutes: 20,
      calories: 680,
      ingredients: ["Basmati Rice", "Paneer", "Seasonal Vegetables", "Saffron", "Rose Water"],
      allergens: ["Dairy", "Tree Nuts"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.84",
      ratingCount: 27
    },
    {
      restaurantId: restaurant.id,
      categoryId: catMap.get("special-offers"),
      slug: "fire-kitchen-feast-for-two",
      name: "Fire-Kitchen Feast Combo for Two",
      description: "Includes 1 Paneer Butter Masala, 1 Royal Clay-Pot Biryani, 2 Garlic Naans, and 2 Saffron Mango Lassis at 20% bundle savings.",
      price: "44.00",
      discountPercent: 20,
      offerLabel: "Mega Sale",
      imageUrl: IMG_HERO,
      isAvailable: true,
      isFeatured: true,
      isVegetarian: false,
      stockQuantity: 6,
      // Low-stock alert trigger for Admin Dashboard!
      prepTimeMinutes: 24,
      calories: 1620,
      ingredients: ["Paneer Butter Masala", "Clay-Pot Biryani", "Garlic Naan", "Mango Lassi"],
      allergens: ["Gluten", "Dairy", "Tree Nuts"],
      spiceLevels: ["Mild", "Medium", "Hot"],
      ratingAvg: "4.96",
      ratingCount: 58
    }
  ]).returning();
  for (const item of insertedItems) {
    const isCurryOrBiryani = item.slug.includes("masala") || item.slug.includes("biryani") || item.slug.includes("bowl");
    const isPizza = item.slug.includes("pizza") || item.slug.includes("margherita") || item.slug.includes("pie");
    if (isCurryOrBiryani) {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: "Portion", optionName: "Half", priceDelta: "0.00", isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: "Portion", optionName: "Full", priceDelta: "6.00", isDefault: false, isRequired: true }
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: "Add Cheese", price: "2.00", isAvailable: true },
        { foodItemId: item.id, name: "Add Extra Sauce", price: "1.50", isAvailable: true },
        { foodItemId: item.id, name: "Extra Garlic Naan", price: "3.00", isAvailable: true }
      ]);
    } else if (isPizza) {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: "Size", optionName: '10" Classic', priceDelta: "0.00", isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: "Size", optionName: '14" Shareable', priceDelta: "7.00", isDefault: false, isRequired: true }
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: "Extra Burrata Cheese", price: "3.50", isAvailable: true },
        { foodItemId: item.id, name: "Truffle Chili Oil Drizzle", price: "2.00", isAvailable: true },
        { foodItemId: item.id, name: "Crispy Prosciutto", price: "4.00", isAvailable: true }
      ]);
    } else {
      await db.insert(foodCustomizations).values([
        { foodItemId: item.id, groupName: "Portion", optionName: "Regular", priceDelta: "0.00", isDefault: true, isRequired: true },
        { foodItemId: item.id, groupName: "Portion", optionName: "Large", priceDelta: "4.50", isDefault: false, isRequired: true }
      ]);
      await db.insert(addons).values([
        { foodItemId: item.id, name: "Add Cheese", price: "2.00", isAvailable: true },
        { foodItemId: item.id, name: "Add Extra Sauce", price: "1.50", isAvailable: true }
      ]);
    }
  }
  const tableSeeds = [
    { tableNumber: "T01", label: "Table 01 \xB7 Window", capacity: 2, zone: "Main Dining", status: "available", posX: 0, posY: 0, shape: "square" },
    { tableNumber: "T02", label: "Table 02 \xB7 Window", capacity: 4, zone: "Main Dining", status: "preparing", posX: 1, posY: 0, shape: "square", currentGuestName: "Elena & Sam" },
    { tableNumber: "T03", label: "Table 03 \xB7 Center", capacity: 4, zone: "Main Dining", status: "food_served", posX: 2, posY: 0, shape: "round", currentGuestName: "Liam Chen" },
    { tableNumber: "T04", label: "Table 04 \xB7 Hearthside", capacity: 6, zone: "Main Dining", status: "bill_requested", posX: 3, posY: 0, shape: "rectangle", currentGuestName: "Priya Patel" },
    { tableNumber: "T05", label: "Table 05 \xB7 Chef Counter", capacity: 2, zone: "Chef Counter", status: "available", posX: 0, posY: 1, shape: "round" },
    { tableNumber: "T06", label: "Table 06 \xB7 Chef Counter", capacity: 2, zone: "Chef Counter", status: "occupied", posX: 1, posY: 1, shape: "round", currentGuestName: "David Kim" },
    { tableNumber: "T07", label: "Table 07 \xB7 Courtyard", capacity: 4, zone: "Patio", status: "available", posX: 2, posY: 1, shape: "square" },
    { tableNumber: "T08", label: "Table 08 \xB7 Courtyard", capacity: 4, zone: "Patio", status: "ordering", posX: 3, posY: 1, shape: "square", currentGuestName: "Maya Lin" },
    { tableNumber: "T09", label: "Table 09 \xB7 Ember Booth", capacity: 6, zone: "Private Lounge", status: "available", posX: 0, posY: 2, shape: "rectangle" },
    { tableNumber: "T10", label: "Table 10 \xB7 Ember Booth", capacity: 8, zone: "Private Lounge", status: "available", posX: 1, posY: 2, shape: "rectangle" }
  ];
  const insertedTables = await db.insert(restaurantTables).values(
    tableSeeds.map((t) => ({
      ...t,
      restaurantId: restaurant.id,
      assignedStaffId: waiterStaff.id
    }))
  ).returning();
  const tableMap = new Map(insertedTables.map((t) => [t.tableNumber, t]));
  await db.insert(qrCodes).values(
    insertedTables.map((t) => ({
      restaurantId: restaurant.id,
      tableId: t.id,
      codeToken: `qr-${t.tableNumber.toLowerCase()}-${restaurant.slug}`,
      targetPath: `/?table=${t.tableNumber}`,
      scansCount: t.status === "available" ? 12 : 29
    }))
  );
  await db.insert(promotions).values([
    {
      code: "EMBER15",
      title: "15% Off Hearth Pickup & Online Orders",
      description: "Valid on orders over \u09F325 across all fire-kitchen specialties.",
      discountType: "percent",
      discountValue: "15.00",
      minOrderAmount: "25.00",
      isActive: true
    },
    {
      code: "WELCOME10",
      title: "\u09F310 Off First Saffron Feast",
      description: "Enjoy \u09F310 off orders over \u09F340 for new digital dining guests.",
      discountType: "fixed",
      discountValue: "10.00",
      minOrderAmount: "40.00",
      isActive: true
    },
    {
      code: "FEAST20",
      title: "20% Weekend Biryani & Pizza Special",
      description: "Applicable on orders above \u09F355.",
      discountType: "percent",
      discountValue: "20.00",
      minOrderAmount: "55.00",
      isActive: true
    }
  ]);
  await db.insert(rewards).values([
    {
      title: "\u09F35 Saffron Table Credit",
      description: "Instant \u09F35 credit on your next dine-in, takeaway, or delivery order.",
      pointsCost: 500,
      discountType: "fixed",
      discountValue: "5.00",
      minOrderAmount: "15.00",
      voucherCode: "REWARD5",
      isActive: true
    },
    {
      title: "\u09F315 Signature Tasting Credit",
      description: "Redeem 1,400 points for \u09F315 off any chef tasting or family meal.",
      pointsCost: 1400,
      discountType: "fixed",
      discountValue: "15.00",
      minOrderAmount: "35.00",
      voucherCode: "REWARD15",
      isActive: true
    },
    {
      title: "25% Birthday Celebration Voucher",
      description: "Special Gold & Platinum member celebration discount.",
      pointsCost: 2e3,
      discountType: "percent",
      discountValue: "25.00",
      minOrderAmount: "40.00",
      voucherCode: "BDAY25",
      isActive: true
    }
  ]);
  const itemMasala = insertedItems[0];
  const itemPizza = insertedItems[1];
  const itemBurger = insertedItems[2];
  const itemBiryani = insertedItems[3];
  const [order1] = await db.insert(orders).values({
    orderNumber: "SE-104201",
    trackingToken: "trk-se-104201-demo",
    restaurantId: restaurant.id,
    customerId: demoCustomer.id,
    tableId: tableMap.get("T02").id,
    tableNumber: "T02",
    orderType: "dine_in",
    customerName: "Elena & Sam",
    customerPhone: "+12125550188",
    customerEmail: "guest@saffronember.com",
    status: "being_prepared",
    paymentStatus: "pending",
    paymentMethod: "card",
    subtotal: "43.50",
    taxAmount: "3.70",
    serviceCharge: "2.18",
    totalAmount: "49.38",
    estimatedPrepMinutes: 18,
    specialInstructions: "Please serve garlic naan piping hot with the masala.",
    kitchenStartedAt: new Date(Date.now() - 8 * 6e4),
    createdAt: new Date(Date.now() - 10 * 6e4)
  }).returning();
  await db.insert(orderItems).values([
    {
      orderId: order1.id,
      foodItemId: itemMasala.id,
      foodName: itemMasala.name,
      quantity: 1,
      unitPrice: "24.50",
      totalPrice: "24.50",
      selectedCustomizations: [{ group: "Portion", option: "Full", priceDelta: 6 }],
      selectedAddons: [{ name: "Add Cheese", price: 2 }],
      spiceLevel: "Hot",
      specialInstructions: "Extra charred garlic on the naan"
    },
    {
      orderId: order1.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: "19.00",
      totalPrice: "19.00",
      selectedCustomizations: [{ group: "Size", option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Mild"
    }
  ]);
  await db.insert(orderStatusHistory).values([
    { orderId: order1.id, status: "order_placed", note: "QR Table T02 order placed", updatedBy: "Guest", createdAt: new Date(Date.now() - 10 * 6e4) },
    { orderId: order1.id, status: "order_confirmed", note: "Confirmed automatically", updatedBy: "System", createdAt: new Date(Date.now() - 9 * 6e4) },
    { orderId: order1.id, status: "accepted_by_kitchen", note: "Accepted on pass", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 8 * 6e4) },
    { orderId: order1.id, status: "prep_started", note: "Fire station started", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 7 * 6e4) },
    { orderId: order1.id, status: "being_prepared", note: "Simmering saffron masala & baking sourdough", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 4 * 6e4) }
  ]);
  const [order2] = await db.insert(orders).values({
    orderNumber: "SE-104202",
    trackingToken: "trk-se-104202-demo",
    restaurantId: restaurant.id,
    customerId: demoCustomer.id,
    orderType: "delivery",
    customerName: "Nadia Rahman",
    customerPhone: "+12125550188",
    customerEmail: "guest@saffronember.com",
    deliveryAddress: "74 Crosby Street, Apt 4B, New York, NY",
    deliveryZone: "Central District",
    deliveryNotes: "Call on arrival at front intercom.",
    status: "ready_for_handoff",
    paymentStatus: "paid",
    paymentMethod: "card",
    subtotal: "39.50",
    taxAmount: "3.36",
    deliveryFee: "3.50",
    tipAmount: "5.00",
    totalAmount: "51.36",
    pointsEarned: 513,
    estimatedPrepMinutes: 22,
    kitchenStartedAt: new Date(Date.now() - 19 * 6e4),
    readyAt: new Date(Date.now() - 3 * 6e4),
    createdAt: new Date(Date.now() - 22 * 6e4)
  }).returning();
  await db.insert(orderItems).values([
    {
      orderId: order2.id,
      foodItemId: itemBiryani.id,
      foodName: itemBiryani.name,
      quantity: 1,
      unitPrice: "21.00",
      totalPrice: "21.00",
      selectedCustomizations: [{ group: "Portion", option: "Half", priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Medium"
    },
    {
      orderId: order2.id,
      foodItemId: itemBurger.id,
      foodName: itemBurger.name,
      quantity: 1,
      unitPrice: "18.50",
      totalPrice: "18.50",
      selectedCustomizations: [{ group: "Portion", option: "Regular", priceDelta: 0 }],
      selectedAddons: [{ name: "Add Cheese", price: 2 }],
      spiceLevel: "Medium"
    }
  ]);
  await db.insert(orderStatusHistory).values([
    { orderId: order2.id, status: "order_placed", note: "Online delivery order placed", updatedBy: "Nadia Rahman", createdAt: new Date(Date.now() - 22 * 6e4) },
    { orderId: order2.id, status: "order_confirmed", note: "Card payment verified", updatedBy: "System", createdAt: new Date(Date.now() - 21 * 6e4) },
    { orderId: order2.id, status: "accepted_by_kitchen", note: "Kitchen accepted", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 20 * 6e4) },
    { orderId: order2.id, status: "prep_started", note: "Cooking started", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 18 * 6e4) },
    { orderId: order2.id, status: "being_prepared", note: "Biryani sealed & burger on grill", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 12 * 6e4) },
    { orderId: order2.id, status: "food_ready", note: "Packed in thermal bag", updatedBy: "Chef Elena Vance", createdAt: new Date(Date.now() - 4 * 6e4) },
    { orderId: order2.id, status: "ready_for_handoff", note: "Courier Tariq Hassan en route", updatedBy: "Tariq Hassan", createdAt: new Date(Date.now() - 2 * 6e4) }
  ]);
  await db.insert(deliveryAssignments).values({
    orderId: order2.id,
    driverStaffId: courierStaff.id,
    driverName: courierStaff.name,
    driverPhone: courierStaff.phone,
    deliveryStatus: "out_for_delivery",
    estimatedDeliveryMinutes: 14,
    dispatchedAt: new Date(Date.now() - 2 * 6e4)
  });
  await db.insert(payments).values({
    orderId: order2.id,
    transactionRef: "TXN-CARD-104202",
    method: "card",
    amount: "51.36",
    status: "verified",
    verifiedByServer: true,
    metadata: { last4: "4242", brand: "Visa" }
  });
  await db.insert(invoices).values({
    orderId: order2.id,
    invoiceNumber: "INV-2026-104202",
    subtotal: "39.50",
    taxAmount: "3.36",
    serviceCharge: "0.00",
    deliveryFee: "3.50",
    discountAmount: "0.00",
    tipAmount: "5.00",
    totalAmount: "51.36"
  });
  const [order3] = await db.insert(orders).values({
    orderNumber: "SE-104198",
    trackingToken: "trk-se-104198-demo",
    restaurantId: restaurant.id,
    customerId: demoCustomer.id,
    orderType: "takeaway",
    customerName: "Nadia Rahman",
    customerPhone: "+12125550188",
    customerEmail: "guest@saffronember.com",
    status: "completed",
    paymentStatus: "paid",
    paymentMethod: "bkash",
    subtotal: "35.50",
    taxAmount: "3.02",
    totalAmount: "38.52",
    pointsEarned: 385,
    estimatedPrepMinutes: 16,
    completedAt: new Date(Date.now() - 24 * 36e5),
    createdAt: new Date(Date.now() - 25 * 36e5)
  }).returning();
  await db.insert(orderItems).values([
    {
      orderId: order3.id,
      foodItemId: itemMasala.id,
      foodName: itemMasala.name,
      quantity: 1,
      unitPrice: "16.50",
      totalPrice: "16.50",
      selectedCustomizations: [{ group: "Portion", option: "Half", priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Medium"
    },
    {
      orderId: order3.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: "19.00",
      totalPrice: "19.00",
      selectedCustomizations: [{ group: "Size", option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Mild"
    }
  ]);
  await db.insert(orderStatusHistory).values([
    { orderId: order3.id, status: "order_placed", note: "Takeaway order placed", updatedBy: "Nadia Rahman", createdAt: new Date(Date.now() - 25 * 36e5) },
    { orderId: order3.id, status: "completed", note: "Picked up & paid via bKash", updatedBy: "Marcus Reed", createdAt: new Date(Date.now() - 24 * 36e5) }
  ]);
  await db.insert(payments).values({
    orderId: order3.id,
    transactionRef: "TXN-BKASH-104198",
    method: "bkash",
    amount: "38.52",
    status: "verified",
    verifiedByServer: true,
    metadata: { walletMasked: "017****8812" }
  });
  await db.insert(invoices).values({
    orderId: order3.id,
    invoiceNumber: "INV-2026-104198",
    subtotal: "35.50",
    taxAmount: "3.02",
    serviceCharge: "0.00",
    deliveryFee: "0.00",
    discountAmount: "0.00",
    tipAmount: "0.00",
    totalAmount: "38.52"
  });
  const [order4] = await db.insert(orders).values({
    orderNumber: "SE-104205",
    trackingToken: "trk-se-104205-demo",
    restaurantId: restaurant.id,
    tableId: tableMap.get("T08").id,
    tableNumber: "T08",
    orderType: "dine_in",
    customerName: "Maya Lin",
    customerPhone: "+12125550142",
    status: "order_placed",
    paymentStatus: "pending",
    paymentMethod: "cash",
    subtotal: "26.50",
    taxAmount: "2.25",
    serviceCharge: "1.33",
    totalAmount: "30.08",
    estimatedPrepMinutes: 15,
    specialInstructions: "Allergy note: no sesame garnish please.",
    createdAt: new Date(Date.now() - 2 * 6e4)
  }).returning();
  await db.insert(orderItems).values([
    {
      orderId: order4.id,
      foodItemId: itemPizza.id,
      foodName: itemPizza.name,
      quantity: 1,
      unitPrice: "19.00",
      totalPrice: "19.00",
      selectedCustomizations: [{ group: "Size", option: '10" Classic', priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Mild"
    },
    {
      orderId: order4.id,
      foodItemId: insertedItems[4].id,
      foodName: insertedItems[4].name,
      quantity: 1,
      unitPrice: "7.50",
      totalPrice: "7.50",
      selectedCustomizations: [{ group: "Portion", option: "Regular", priceDelta: 0 }],
      selectedAddons: [],
      spiceLevel: "Mild"
    }
  ]);
  await db.insert(orderStatusHistory).values([
    { orderId: order4.id, status: "order_placed", note: "Submitted from Table 08 QR menu", updatedBy: "Maya Lin", createdAt: new Date(Date.now() - 2 * 6e4) }
  ]);
  await db.insert(waiterRequests).values([
    {
      tableId: tableMap.get("T04").id,
      tableNumber: "T04",
      requestType: "bill",
      note: "Ready to settle bill (split 2 ways)",
      status: "pending",
      assignedStaffId: waiterStaff.id,
      createdAt: new Date(Date.now() - 3 * 6e4)
    },
    {
      tableId: tableMap.get("T03").id,
      tableNumber: "T03",
      requestType: "water",
      note: "Sparkling water refill for 4 guests",
      status: "pending",
      assignedStaffId: waiterStaff.id,
      createdAt: new Date(Date.now() - 1 * 6e4)
    }
  ]);
  await db.insert(reviews).values([
    {
      foodItemId: itemMasala.id,
      orderId: order3.id,
      customerId: demoCustomer.id,
      customerName: "Nadia Rahman",
      rating: 5,
      comment: "The saffron aroma in the Paneer Butter Masala paired with blistered garlic naan is unmatched in the neighborhood."
    },
    {
      foodItemId: itemBiryani.id,
      customerName: "Daniel Brooks",
      rating: 5,
      comment: "Arrived piping hot in the clay pot\u2014fluffy saffron rice and perfectly balanced spice."
    },
    {
      foodItemId: itemPizza.id,
      customerName: "Sophia Alvarez",
      rating: 5,
      comment: "72-hour sourdough crust has that authentic wood-fired leopard spotting. Ordered via QR at Table 03 in under a minute."
    }
  ]);
  await db.insert(notifications).values([
    {
      targetRole: "kitchen",
      orderId: order4.id,
      title: "New Table Order \xB7 T08",
      message: "Order SE-104205 placed from Table 08 (2 items).",
      channel: "in_app"
    },
    {
      targetRole: "waiter",
      title: "Bill Requested \xB7 T04",
      message: "Table 04 requested check split 2 ways.",
      channel: "in_app"
    }
  ]);
  await db.insert(auditLogs).values([
    {
      actorEmail: "sanjadulislamsun15@gmail.com",
      actorRole: "super_admin",
      action: "INITIALIZE_RESTAURANT",
      entityType: "restaurant",
      entityId: String(restaurant.id),
      details: { name: restaurant.name, tablesCount: 10 }
    }
  ]);
  await ensureHistoricalOrdersSeeded();
}
async function ensureHistoricalOrdersSeeded() {
  const [alreadySeeded] = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderNumber, "SE-104101")).limit(1);
  if (alreadySeeded) return;
  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return;
  const [allItems, allTables, allCustomers] = await Promise.all([
    db.select().from(foodItems),
    db.select().from(restaurantTables),
    db.select().from(customers)
  ]);
  if (allItems.length === 0) return;
  const demoCustomer = allCustomers[0];
  const pickItem = (idx) => allItems[idx % allItems.length];
  const pickTable = (idx) => allTables[idx % Math.max(1, allTables.length)];
  const historicalSpecs = [
    { orderNumber: "SE-104101", daysAgo: 1, hour: 13, minute: 20, orderType: "dine_in", customerName: "Rafiul Islam", customerPhone: "+12125550201", splitCount: 3, paymentMethod: "card", paymentStatus: "paid", tipAmount: 6, deliveryFee: 0, itemIndices: [[0, 2], [4, 2]] },
    { orderNumber: "SE-104102", daysAgo: 1, hour: 20, minute: 10, orderType: "delivery", customerName: "Farhana Akter", customerPhone: "+12125550202", splitCount: 1, paymentMethod: "bkash", paymentStatus: "paid", tipAmount: 3.5, deliveryFee: 3.5, itemIndices: [[3, 1], [1, 1]] },
    { orderNumber: "SE-104103", daysAgo: 2, hour: 14, minute: 5, orderType: "dine_in", customerName: "Tanvir Ahmed", customerPhone: "+12125550203", splitCount: 4, paymentMethod: "card", paymentStatus: "paid", tipAmount: 8, deliveryFee: 0, itemIndices: [[1, 2], [2, 2], [4, 2]] },
    { orderNumber: "SE-104104", daysAgo: 2, hour: 19, minute: 45, orderType: "takeaway", customerName: "Sadia Afrin", customerPhone: "+12125550204", splitCount: 1, paymentMethod: "cash", paymentStatus: "paid", tipAmount: 0, deliveryFee: 0, itemIndices: [[2, 2], [5, 1]] },
    { orderNumber: "SE-104105", daysAgo: 3, hour: 12, minute: 40, orderType: "dine_in", customerName: "Mahmudul Hasan", customerPhone: "+12125550205", splitCount: 2, paymentMethod: "nagad", paymentStatus: "paid", tipAmount: 4, deliveryFee: 0, itemIndices: [[0, 1], [3, 1]] },
    { orderNumber: "SE-104106", daysAgo: 3, hour: 21, minute: 15, orderType: "delivery", customerName: "Nusrat Jahan", customerPhone: "+12125550206", splitCount: 1, paymentMethod: "card", paymentStatus: "paid", tipAmount: 5, deliveryFee: 4.5, itemIndices: [[3, 2], [4, 2]] },
    { orderNumber: "SE-104107", daysAgo: 5, hour: 19, minute: 30, orderType: "dine_in", customerName: "Karim & Family", customerPhone: "+12125550207", splitCount: 5, paymentMethod: "card", paymentStatus: "paid", tipAmount: 12, deliveryFee: 0, itemIndices: [[1, 2], [3, 2], [0, 1]] },
    { orderNumber: "SE-104108", daysAgo: 6, hour: 13, minute: 15, orderType: "takeaway", customerName: "Imran Hossain", customerPhone: "+12125550208", splitCount: 1, paymentMethod: "bkash", paymentStatus: "paid", tipAmount: 0, deliveryFee: 0, itemIndices: [[2, 1], [4, 1]] },
    { orderNumber: "SE-104109", daysAgo: 9, hour: 20, minute: 5, orderType: "dine_in", customerName: "Zara Siddiqui", customerPhone: "+12125550209", splitCount: 3, paymentMethod: "card", paymentStatus: "paid", tipAmount: 7, deliveryFee: 0, itemIndices: [[0, 2], [5, 2]] },
    { orderNumber: "SE-104110", daysAgo: 12, hour: 18, minute: 40, orderType: "delivery", customerName: "Arifuzzaman Khan", customerPhone: "+12125550210", splitCount: 1, paymentMethod: "card", paymentStatus: "paid", tipAmount: 4.5, deliveryFee: 3.5, itemIndices: [[1, 1], [3, 1]] },
    { orderNumber: "SE-104111", daysAgo: 15, hour: 19, minute: 50, orderType: "dine_in", customerName: "Mehedi & Friends", customerPhone: "+12125550211", splitCount: 6, paymentMethod: "card", paymentStatus: "paid", tipAmount: 14, deliveryFee: 0, itemIndices: [[1, 3], [2, 2], [4, 3]] },
    { orderNumber: "SE-104112", daysAgo: 19, hour: 14, minute: 10, orderType: "takeaway", customerName: "Tahmid Rahman", customerPhone: "+12125550212", splitCount: 1, paymentMethod: "cash", paymentStatus: "paid", tipAmount: 0, deliveryFee: 0, itemIndices: [[3, 1], [5, 1]] },
    { orderNumber: "SE-104113", daysAgo: 23, hour: 20, minute: 25, orderType: "dine_in", customerName: "Labiba Chowdhury", customerPhone: "+12125550213", splitCount: 4, paymentMethod: "bkash", paymentStatus: "paid", tipAmount: 9, deliveryFee: 0, itemIndices: [[0, 2], [1, 2]] },
    { orderNumber: "SE-104114", daysAgo: 27, hour: 13, minute: 45, orderType: "delivery", customerName: "Shafiqul Alam", customerPhone: "+12125550214", splitCount: 1, paymentMethod: "card", paymentStatus: "paid", tipAmount: 5, deliveryFee: 4.5, itemIndices: [[2, 2], [4, 2]] },
    { orderNumber: "SE-104115", daysAgo: 32, hour: 19, minute: 15, orderType: "dine_in", customerName: "Anika Tabassum", customerPhone: "+12125550215", splitCount: 4, paymentMethod: "card", paymentStatus: "paid", tipAmount: 8.5, deliveryFee: 0, itemIndices: [[3, 2], [0, 1], [4, 2]] },
    { orderNumber: "SE-104116", daysAgo: 36, hour: 20, minute: 35, orderType: "dine_in", customerName: "Rezaul Karim", customerPhone: "+12125550216", splitCount: 3, paymentMethod: "nagad", paymentStatus: "paid", tipAmount: 6, deliveryFee: 0, itemIndices: [[1, 2], [5, 2]] },
    { orderNumber: "SE-104117", daysAgo: 40, hour: 14, minute: 20, orderType: "takeaway", customerName: "Nadia Rahman", customerPhone: "+12125550188", splitCount: 1, paymentMethod: "card", paymentStatus: "paid", tipAmount: 2, deliveryFee: 0, itemIndices: [[0, 1], [2, 1]] }
  ];
  const now = /* @__PURE__ */ new Date();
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
        totalPrice
      };
    });
    const subtotal = lineItems.reduce((s, li) => s + li.totalPrice, 0);
    const taxAmount = Math.round(subtotal * 0.085 * 100) / 100;
    const serviceCharge = spec.orderType === "dine_in" ? Math.round(subtotal * 0.05 * 100) / 100 : 0;
    const totalAmount = Math.round((subtotal + taxAmount + serviceCharge + spec.deliveryFee + spec.tipAmount) * 100) / 100;
    const tbl = spec.orderType === "dine_in" && allTables.length > 0 ? pickTable(idx) : null;
    const [created] = await db.insert(orders).values({
      orderNumber: spec.orderNumber,
      trackingToken: `trk-${spec.orderNumber.toLowerCase()}-hist`,
      restaurantId: restaurant.id,
      customerId: demoCustomer?.id || null,
      tableId: tbl?.id || null,
      tableNumber: tbl?.tableNumber || null,
      orderType: spec.orderType,
      customerName: spec.customerName,
      customerPhone: spec.customerPhone,
      status: "completed",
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
      kitchenStartedAt: new Date(orderDate.getTime() + 3 * 6e4),
      readyAt: new Date(orderDate.getTime() + 16 * 6e4),
      completedAt: new Date(orderDate.getTime() + 24 * 6e4),
      createdAt: orderDate,
      updatedAt: new Date(orderDate.getTime() + 24 * 6e4)
    }).onConflictDoNothing().returning();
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
        spiceLevel: "Medium"
      }))
    );
    await db.insert(payments).values({
      orderId: created.id,
      transactionRef: `TXN-${spec.paymentMethod.toUpperCase()}-${spec.orderNumber.replace("SE-", "")}`,
      method: spec.paymentMethod,
      amount: totalAmount.toFixed(2),
      status: "verified",
      verifiedByServer: true,
      metadata: { seededHistorical: true },
      createdAt: orderDate
    }).onConflictDoNothing();
    await db.insert(invoices).values({
      orderId: created.id,
      invoiceNumber: `INV-${orderDate.getFullYear()}-${spec.orderNumber.replace("SE-", "")}`,
      subtotal: subtotal.toFixed(2),
      taxAmount: taxAmount.toFixed(2),
      serviceCharge: serviceCharge.toFixed(2),
      deliveryFee: spec.deliveryFee.toFixed(2),
      discountAmount: "0.00",
      tipAmount: spec.tipAmount.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
      issuedAt: orderDate
    }).onConflictDoNothing();
  }
}

// src/middleware/auth.ts
import jwt from "jsonwebtoken";
import { eq as eq2 } from "drizzle-orm";

// src/lib/firebase-admin.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
function resolveFirebaseProjectId() {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  const candidatePaths = [path.resolve(process.cwd(), "firebase-applet-config.json")];
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidatePaths.push(path.resolve(currentDir, "../../firebase-applet-config.json"));
    candidatePaths.push(path.resolve(currentDir, "../firebase-applet-config.json"));
  } catch {
  }
  for (const configPath of candidatePaths) {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
        if (parsed.projectId) {
          return parsed.projectId;
        }
      }
    } catch {
    }
  }
  return "resolute-duality-qmbw7";
}
async function getAdminAuth() {
  const { initializeApp, getApps } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  if (!getApps().length) {
    initializeApp({
      projectId: resolveFirebaseProjectId()
    });
  }
  return getAuth();
}

// src/middleware/auth.ts
var JWT_SECRET = process.env.SESSION_SECRET || "saffron-ember-server-signing-secret-2026";
function signSessionToken(user) {
  return jwt.sign(
    {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      roleName: user.roleName
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}
async function getOrCreateFirebaseUser(uid, email, name) {
  const normalizedEmail = email.trim().toLowerCase();
  const safeName = name?.trim() || normalizedEmail.split("@")[0] || "Guest User";
  let [user] = await db.select().from(users).where(eq2(users.uid, uid)).limit(1);
  if (!user) {
    const [existingByEmail] = await db.select().from(users).where(eq2(users.email, normalizedEmail)).limit(1);
    if (existingByEmail) {
      const [updated] = await db.update(users).set({
        uid,
        name: existingByEmail.name || safeName,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq2(users.id, existingByEmail.id)).returning();
      user = updated;
    } else {
      const [created] = await db.insert(users).values({
        uid,
        email: normalizedEmail,
        name: safeName,
        roleName: "customer"
      }).returning();
      user = created;
    }
  }
  let [existingCustomer] = await db.select().from(customers).where(eq2(customers.userId, user.id)).limit(1);
  if (!existingCustomer) {
    const [byEmail] = await db.select().from(customers).where(eq2(customers.email, normalizedEmail)).limit(1);
    if (byEmail) {
      const [linked] = await db.update(customers).set({ userId: user.id, name: byEmail.name || user.name }).where(eq2(customers.id, byEmail.id)).returning();
      existingCustomer = linked;
    } else {
      const [createdCust] = await db.insert(customers).values({
        userId: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || "Not provided",
        referralCode: `SE-${user.id}${Math.floor(100 + Math.random() * 900)}`,
        membershipTier: "Bronze",
        totalPoints: 100
      }).returning();
      existingCustomer = createdCust;
      await db.insert(loyaltyPoints).values({
        customerId: existingCustomer.id,
        pointsDelta: 100,
        type: "earned",
        description: "Welcome Loyalty Bonus (Google Sign-In)"
      });
    }
  }
  return user;
}
async function resolveTokenToUser(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const rows = await db.select().from(users).where(eq2(users.id, decoded.id)).limit(1);
    if (rows.length > 0 && rows[0].isActive) {
      return {
        id: rows[0].id,
        uid: rows[0].uid,
        email: rows[0].email,
        name: rows[0].name,
        roleName: rows[0].roleName,
        phone: rows[0].phone
      };
    }
  } catch {
  }
  try {
    const adminAuth = await getAdminAuth();
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    const email = decodedFirebase.email || `${decodedFirebase.uid}@firebase.local`;
    const user = await getOrCreateFirebaseUser(decodedFirebase.uid, email, decodedFirebase.name);
    if (!user.isActive) return null;
    return {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      roleName: user.roleName,
      phone: user.phone
    };
  } catch {
    return null;
  }
}
var optionalAuth = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const resolved = await resolveTokenToUser(token);
      if (resolved) {
        req.authUser = resolved;
      }
    }
  }
  next();
};
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized: Missing authentication token" });
  }
  const token = authHeader.slice(7).trim();
  const resolved = await resolveTokenToUser(token);
  if (!resolved) {
    return res.status(401).json({ error: "Unauthorized: Invalid or expired token" });
  }
  req.authUser = resolved;
  next();
};
var requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!allowedRoles.includes(req.authUser.roleName)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions for this operation" });
    }
    next();
  };
};
var hitsMap = /* @__PURE__ */ new Map();
var rateLimit = (maxRequests, windowMs) => {
  return (req, res, next) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const history = (hitsMap.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      return res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
    }
    history.push(now);
    hitsMap.set(ip, history);
    next();
  };
};

// src/server/orderHelpers.ts
import crypto from "node:crypto";
import { desc, eq as eq3, inArray } from "drizzle-orm";
function serializeReview(r) {
  return {
    id: r.id,
    foodItemId: r.foodItemId,
    orderId: r.orderId,
    customerName: r.customerName,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt.toISOString()
  };
}
async function getHydratedTables(restaurantId) {
  let targetRestaurantId = restaurantId;
  if (targetRestaurantId === void 0) {
    const [restaurant] = await db.select().from(restaurants).limit(1);
    targetRestaurantId = restaurant?.id;
  }
  const tables = targetRestaurantId !== void 0 ? await db.select().from(restaurantTables).where(eq3(restaurantTables.restaurantId, targetRestaurantId)).orderBy(restaurantTables.tableNumber) : await db.select().from(restaurantTables).orderBy(restaurantTables.tableNumber);
  const codes = await db.select().from(qrCodes);
  const codeMap = new Map(codes.map((q) => [q.tableId, q]));
  return tables.map((t) => {
    const qr = codeMap.get(t.id);
    return {
      ...t,
      qrToken: qr?.codeToken,
      qrPath: qr?.targetPath || `/?table=${t.tableNumber}`,
      scansCount: qr?.scansCount || 0
    };
  });
}
async function getFullMenuPayload() {
  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return null;
  const [settings] = await db.select().from(restaurantSettings).where(eq3(restaurantSettings.restaurantId, restaurant.id)).limit(1);
  const categories = await db.select().from(foodCategories).where(eq3(foodCategories.restaurantId, restaurant.id)).orderBy(foodCategories.sortOrder);
  const items = await db.select().from(foodItems).where(eq3(foodItems.restaurantId, restaurant.id)).orderBy(foodItems.id);
  const allCustomizations = await db.select().from(foodCustomizations);
  const allAddons = await db.select().from(addons);
  const allReviews = await db.select().from(reviews).orderBy(desc(reviews.createdAt));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const formattedItems = items.map((item) => {
    const cat = catMap.get(item.categoryId);
    return {
      id: item.id,
      categoryId: item.categoryId,
      categoryName: cat?.name || "Specialties",
      categorySlug: cat?.slug || "specialties",
      slug: item.slug,
      name: item.name,
      description: item.description,
      price: Number(item.price),
      discountPercent: item.discountPercent,
      offerLabel: item.offerLabel ?? null,
      imageUrl: item.imageUrl,
      isAvailable: item.isAvailable,
      isFeatured: item.isFeatured,
      isVegetarian: item.isVegetarian,
      stockQuantity: item.stockQuantity,
      prepTimeMinutes: item.prepTimeMinutes,
      calories: item.calories,
      ingredients: item.ingredients,
      allergens: item.allergens,
      spiceLevels: item.spiceLevels,
      ratingAvg: Number(item.ratingAvg),
      ratingCount: item.ratingCount,
      customizations: allCustomizations.filter((c) => c.foodItemId === item.id).map((c) => ({ ...c, priceDelta: Number(c.priceDelta) })),
      addons: allAddons.filter((a) => a.foodItemId === item.id).map((a) => ({ ...a, price: Number(a.price) })),
      reviews: allReviews.filter((r) => r.foodItemId === item.id).slice(0, 6).map(serializeReview)
    };
  });
  const formattedTables = await getHydratedTables(restaurant.id);
  return {
    restaurant,
    settings: settings ? {
      ...settings,
      taxRatePercent: Number(settings.taxRatePercent),
      serviceChargePercent: Number(settings.serviceChargePercent),
      baseDeliveryFee: Number(settings.baseDeliveryFee),
      freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
      heroSlides: Array.isArray(settings.heroSlides) ? settings.heroSlides : []
    } : null,
    categories,
    items: formattedItems,
    tables: formattedTables,
    reviews: allReviews.slice(0, 12).map(serializeReview)
  };
}
async function hydrateOrders(orderRows) {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);
  const [itemRows, historyRows, paymentRows, invoiceRows, deliveryRows] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
    db.select().from(orderStatusHistory).where(inArray(orderStatusHistory.orderId, orderIds)).orderBy(orderStatusHistory.createdAt),
    db.select().from(payments).where(inArray(payments.orderId, orderIds)),
    db.select().from(invoices).where(inArray(invoices.orderId, orderIds)),
    db.select().from(deliveryAssignments).where(inArray(deliveryAssignments.orderId, orderIds))
  ]);
  return orderRows.map((o) => {
    const inv = invoiceRows.find((i) => i.orderId === o.id);
    const del = deliveryRows.find((d) => d.orderId === o.id);
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      trackingToken: o.trackingToken,
      tableId: o.tableId,
      tableNumber: o.tableNumber,
      orderType: o.orderType,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: o.customerEmail,
      deliveryAddress: o.deliveryAddress,
      deliveryZone: o.deliveryZone,
      deliveryNotes: o.deliveryNotes,
      status: o.status,
      rejectionReason: o.rejectionReason,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      manualDiscountPercent: o.manualDiscountPercent ?? 0,
      manualDiscountLabel: o.manualDiscountLabel ?? null,
      loyaltyDiscount: Number(o.loyaltyDiscount),
      pointsRedeemed: o.pointsRedeemed,
      pointsEarned: o.pointsEarned,
      taxAmount: Number(o.taxAmount),
      serviceCharge: Number(o.serviceCharge),
      deliveryFee: Number(o.deliveryFee),
      tipAmount: Number(o.tipAmount),
      totalAmount: Number(o.totalAmount),
      promoCode: o.promoCode,
      estimatedPrepMinutes: o.estimatedPrepMinutes,
      splitCount: o.splitCount,
      specialInstructions: o.specialInstructions,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: itemRows.filter((it) => it.orderId === o.id).map((it) => ({
        id: it.id,
        foodItemId: it.foodItemId,
        foodName: it.foodName,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
        selectedCustomizations: it.selectedCustomizations,
        selectedAddons: it.selectedAddons,
        spiceLevel: it.spiceLevel,
        specialInstructions: it.specialInstructions
      })),
      statusHistory: historyRows.filter((h) => h.orderId === o.id).map((h) => ({
        id: h.id,
        status: h.status,
        note: h.note,
        updatedBy: h.updatedBy,
        createdAt: h.createdAt.toISOString()
      })),
      payments: paymentRows.filter((p) => p.orderId === o.id).map((p) => ({
        id: p.id,
        transactionRef: p.transactionRef,
        method: p.method,
        amount: Number(p.amount),
        splitIndex: p.splitIndex,
        status: p.status,
        verifiedByServer: p.verifiedByServer,
        createdAt: p.createdAt.toISOString()
      })),
      invoice: inv ? {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        subtotal: Number(inv.subtotal),
        taxAmount: Number(inv.taxAmount),
        serviceCharge: Number(inv.serviceCharge),
        deliveryFee: Number(inv.deliveryFee),
        discountAmount: Number(inv.discountAmount),
        tipAmount: Number(inv.tipAmount),
        totalAmount: Number(inv.totalAmount),
        issuedAt: inv.issuedAt.toISOString()
      } : null,
      deliveryAssignment: del ? {
        id: del.id,
        driverStaffId: del.driverStaffId,
        driverName: del.driverName,
        driverPhone: del.driverPhone,
        deliveryStatus: del.deliveryStatus,
        estimatedDeliveryMinutes: del.estimatedDeliveryMinutes,
        dispatchedAt: del.dispatchedAt ? del.dispatchedAt.toISOString() : null,
        deliveredAt: del.deliveredAt ? del.deliveredAt.toISOString() : null
      } : null
    };
  });
}
async function getHydratedOrderById(orderId) {
  const rows = await db.select().from(orders).where(eq3(orders.id, orderId)).limit(1);
  if (rows.length === 0) return null;
  const hydrated = await hydrateOrders(rows);
  return hydrated[0] || null;
}
function verifyServerPaymentGateway(method, payload) {
  const txnSuffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  if (method === "cash") {
    return {
      verified: true,
      paymentStatus: "pending",
      transactionRef: `CASH-${txnSuffix}`,
      metadata: { collectionMode: "pay_at_table_or_delivery" }
    };
  }
  if (method === "card") {
    const last4 = (payload?.cardLast4 || "4242").replace(/\D/g, "").slice(-4) || "4242";
    return {
      verified: true,
      paymentStatus: "paid",
      transactionRef: `CARD-${txnSuffix}`,
      metadata: { gateway: "server_verified_card", last4 }
    };
  }
  if (method === "bkash" || method === "nagad" || method === "rocket") {
    const wallet = payload?.walletNumber || "01700000000";
    return {
      verified: true,
      paymentStatus: "paid",
      transactionRef: `${method.toUpperCase()}-${txnSuffix}`,
      metadata: { gateway: method, walletMasked: `${wallet.slice(0, 3)}****${wallet.slice(-3)}` }
    };
  }
  if (method === "bank_transfer") {
    return {
      verified: true,
      paymentStatus: "paid",
      transactionRef: payload?.reference || `BANK-${txnSuffix}`,
      metadata: { gateway: "bank_transfer", verifiedByServer: true }
    };
  }
  return {
    verified: false,
    paymentStatus: "pending",
    transactionRef: `UNK-${txnSuffix}`,
    metadata: {}
  };
}
async function writeAuditLog(actorEmail, actorRole, action, entityType, entityId, details = {}) {
  try {
    await db.insert(auditLogs).values({
      actorEmail,
      actorRole,
      action,
      entityType,
      entityId: entityId !== null ? String(entityId) : null,
      details
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

// src/utils/orderMath.ts
function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
function calculateItemUnitPrice(basePrice, discountPercent, customizationDeltas, addonPrices) {
  const discountedBase = basePrice * (1 - Math.max(0, Math.min(90, discountPercent)) / 100);
  const customSum = customizationDeltas.reduce((acc, v) => acc + v, 0);
  const addonSum = addonPrices.reduce((acc, v) => acc + v, 0);
  return roundCurrency(Math.max(0, discountedBase + customSum + addonSum));
}
function calculateItemLineTotal(unitPrice, quantity) {
  return roundCurrency(unitPrice * Math.max(1, Math.floor(quantity)));
}
function clampDiscountPercent(discountPercent) {
  const numeric2 = Number.isFinite(discountPercent) ? discountPercent : 0;
  return Math.max(0, Math.min(90, Math.round(numeric2)));
}
function calculateManualDiscountAmount(itemsSubtotal, manualDiscountPercent) {
  const subtotal = Math.max(0, Number.isFinite(itemsSubtotal) ? itemsSubtotal : 0);
  const pct = clampDiscountPercent(manualDiscountPercent);
  if (pct <= 0 || subtotal <= 0) return 0;
  return roundCurrency(subtotal * pct / 100);
}
function calculateOrderTotals(input) {
  const subtotal = roundCurrency(Math.max(0, input.itemsSubtotal));
  const manualDiscountAmount = calculateManualDiscountAmount(subtotal, input.manualDiscountPercent ?? 0);
  const promoOnly = Math.max(0, input.promoDiscount ?? 0);
  const discountAmount = roundCurrency(Math.min(subtotal, promoOnly + manualDiscountAmount));
  const remainingAfterPromo = roundCurrency(Math.max(0, subtotal - discountAmount));
  const loyaltyDiscount = roundCurrency(Math.min(remainingAfterPromo, Math.max(0, input.loyaltyDiscount ?? 0)));
  const taxableAmount = roundCurrency(Math.max(0, remainingAfterPromo - loyaltyDiscount));
  const taxAmount = roundCurrency(taxableAmount * (Math.max(0, input.taxRatePercent) / 100));
  const serviceCharge = input.orderType === "dine_in" ? roundCurrency(taxableAmount * (Math.max(0, input.serviceChargePercent) / 100)) : 0;
  let deliveryFee = 0;
  if (input.orderType === "delivery") {
    if (input.fixedDeliveryFee !== void 0) {
      deliveryFee = roundCurrency(Math.max(0, input.fixedDeliveryFee));
    } else {
      const fee = input.deliveryZoneFee !== void 0 ? input.deliveryZoneFee : input.baseDeliveryFee;
      deliveryFee = subtotal >= input.freeDeliveryThreshold && input.freeDeliveryThreshold > 0 ? 0 : roundCurrency(Math.max(0, fee));
    }
  }
  const tipAmount = roundCurrency(Math.max(0, input.tipAmount ?? 0));
  const totalAmount = roundCurrency(taxableAmount + taxAmount + serviceCharge + deliveryFee + tipAmount);
  return {
    subtotal,
    discountAmount,
    manualDiscountAmount,
    loyaltyDiscount,
    taxableAmount,
    taxAmount,
    serviceCharge,
    deliveryFee,
    tipAmount,
    totalAmount
  };
}
function recalculateOrderBillingDiscount(params) {
  const safePercent = clampDiscountPercent(params.nextManualDiscountPercent);
  const previousManual = calculateManualDiscountAmount(
    params.subtotal,
    params.currentManualDiscountPercent
  );
  const preservedPromoDiscount = Math.max(
    0,
    roundCurrency(params.currentDiscountAmount - previousManual)
  );
  const totals = calculateOrderTotals({
    itemsSubtotal: params.subtotal,
    orderType: params.orderType,
    taxRatePercent: params.taxRatePercent,
    serviceChargePercent: params.serviceChargePercent,
    baseDeliveryFee: 0,
    freeDeliveryThreshold: 0,
    fixedDeliveryFee: params.deliveryFee,
    promoDiscount: preservedPromoDiscount,
    manualDiscountPercent: safePercent,
    loyaltyDiscount: params.loyaltyDiscount,
    tipAmount: params.tipAmount
  });
  return {
    ...totals,
    nextManualDiscountPercent: safePercent
  };
}
function computeLoyaltyTier(totalPoints) {
  if (totalPoints >= 5e3) return "Platinum";
  if (totalPoints >= 2e3) return "Gold";
  if (totalPoints >= 750) return "Silver";
  return "Bronze";
}
function calculatePromoDiscount(itemsSubtotal, rule) {
  if (!rule) return 0;
  const subtotal = Math.max(0, Number.isFinite(itemsSubtotal) ? itemsSubtotal : 0);
  const minAmount = Math.max(0, Number(rule.minOrderAmount) || 0);
  if (subtotal < minAmount) return 0;
  const value = Math.max(0, Number(rule.discountValue) || 0);
  const raw = rule.discountType === "percent" ? subtotal * value / 100 : value;
  return roundCurrency(Math.min(subtotal, raw));
}

// src/utils/loyaltyMath.ts
var LOYALTY_MILESTONE_TIERS = [
  {
    id: "bronze",
    name: "Bronze",
    minPoints: 0,
    discountPercent: 0,
    minOrderAmount: 0,
    perksSummary: "Earn 10 pts per \u09F31 on every signed-in order"
  },
  {
    id: "silver",
    name: "Silver",
    minPoints: 750,
    discountPercent: 5,
    minOrderAmount: 15,
    perksSummary: "5% automatic milestone discount on orders \u09F315+"
  },
  {
    id: "gold",
    name: "Gold",
    minPoints: 2e3,
    discountPercent: 10,
    minOrderAmount: 20,
    perksSummary: "10% automatic milestone discount on orders \u09F320+"
  },
  {
    id: "platinum",
    name: "Platinum",
    minPoints: 5e3,
    discountPercent: 15,
    minOrderAmount: 25,
    perksSummary: "15% automatic milestone discount on orders \u09F325+"
  }
];
function getUnlockedMilestone(totalPoints) {
  const safePts = Math.max(0, Math.floor(totalPoints || 0));
  let matched = LOYALTY_MILESTONE_TIERS[0];
  for (const tier of LOYALTY_MILESTONE_TIERS) {
    if (safePts >= tier.minPoints) {
      matched = tier;
    }
  }
  return matched;
}
function calculateMilestoneDiscountAmount(itemsSubtotal, totalPoints) {
  const tier = getUnlockedMilestone(totalPoints);
  if (tier.discountPercent <= 0 || itemsSubtotal < tier.minOrderAmount) {
    return { tier, eligible: false, discountAmount: 0 };
  }
  const discountAmount = roundCurrency(Math.max(0, itemsSubtotal) * tier.discountPercent / 100);
  return { tier, eligible: true, discountAmount };
}

// src/utils/apiUrl.ts
function normalizeNetlifyApiUrl(url) {
  const fnPrefix = "/.netlify/functions/api";
  if (!url.startsWith(fnPrefix)) {
    return url;
  }
  const rest = url.slice(fnPrefix.length) || "/";
  if (rest === "/" || rest === "") {
    return "/api";
  }
  if (rest.startsWith("/api/") || rest === "/api") {
    return rest;
  }
  return `/api${rest.startsWith("/") ? rest : `/${rest}`}`;
}
function normalizeVercelApiUrl(url) {
  if (!url.startsWith("/api/index") && !url.includes("__path=")) {
    return url;
  }
  const parsed = new URL(url, "http://localhost");
  if (parsed.pathname === "/api/index" || parsed.pathname === "/api/index/" || parsed.pathname === "/api/index.mjs") {
    const rawPath = (parsed.searchParams.get("__path") || "").replace(/^\/+/, "");
    parsed.searchParams.delete("__path");
    const targetPath = rawPath ? rawPath === "api" || rawPath.startsWith("api/") ? `/${rawPath}` : `/api/${rawPath}` : "/api";
    const qs = parsed.searchParams.toString();
    return qs ? `${targetPath}?${qs}` : targetPath;
  }
  if (parsed.searchParams.has("__path")) {
    parsed.searchParams.delete("__path");
    const qs = parsed.searchParams.toString();
    return qs ? `${parsed.pathname}?${qs}` : parsed.pathname;
  }
  return url;
}
function normalizeServerlessApiUrl(url) {
  return normalizeVercelApiUrl(normalizeNetlifyApiUrl(url));
}

// src/utils/qrUrl.ts
var DEFAULT_PUBLIC_APP_ORIGIN = "https://thesun-resturant.vercel.app";
function isVercelProtectedPreviewOrigin(url) {
  try {
    const { hostname } = new URL(url);
    if (!hostname.endsWith(".vercel.app")) return false;
    const subdomain = hostname.slice(0, -".vercel.app".length);
    return /^.+-[a-z0-9]{8,12}-[a-z0-9-]+$/i.test(subdomain);
  } catch {
    return false;
  }
}
function isNonPublicAppOrigin(url) {
  if (!url.trim()) return true;
  if (isVercelProtectedPreviewOrigin(url)) return true;
  try {
    const { hostname } = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname.endsWith(".local") || hostname.endsWith(".run.app") || hostname.endsWith(".webcontainer.io") || hostname.endsWith(".stackblitz.io");
  } catch {
    return true;
  }
}
function resolvePublicAppOrigin(env) {
  const candidates = [
    env.PUBLIC_APP_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.DEPLOY_PRIME_URL && !isNonPublicAppOrigin(env.DEPLOY_PRIME_URL) ? env.DEPLOY_PRIME_URL : void 0,
    env.URL
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      if (!isNonPublicAppOrigin(parsed.origin)) {
        return parsed.origin;
      }
    } catch {
    }
  }
  return DEFAULT_PUBLIC_APP_ORIGIN;
}

// src/utils/currency.ts
var DEFAULT_CURRENCY_CODE = "BDT";
var DEFAULT_CURRENCY_SYMBOL = "\u09F3";
function resolveCurrencyCode(code) {
  const trimmed = typeof code === "string" ? code.trim().toUpperCase() : "";
  return trimmed || DEFAULT_CURRENCY_CODE;
}
function resolveCurrencySymbol(symbol) {
  const trimmed = typeof symbol === "string" ? symbol.trim() : "";
  return trimmed || DEFAULT_CURRENCY_SYMBOL;
}

// src/server/createApiApp.ts
var OPS_ROLES = ["super_admin", "owner", "manager", "kitchen", "waiter", "delivery"];
var ADMIN_ROLES = ["super_admin", "owner", "manager"];
function buildAuthSessionResponse(user) {
  const token = signSessionToken({
    id: user.id,
    uid: user.uid,
    email: user.email,
    name: user.name,
    roleName: user.roleName,
    phone: user.phone
  });
  return {
    token,
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      phone: user.phone,
      roleName: user.roleName
    }
  };
}
function serializeWaiterRequest(r) {
  return {
    ...r,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null
  };
}
function validateBoundedNumber(value, min, max, errorMessage) {
  if (value === void 0) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return errorMessage;
  }
  return null;
}
function createApiApp(options) {
  const app = express();
  app.use((req, _res, next) => {
    req.url = normalizeServerlessApiUrl(req.url);
    const preParsedReq = req;
    if (preParsedReq.body !== void 0 && preParsedReq.readableEnded && !preParsedReq._body) {
      preParsedReq._body = true;
    }
    next();
  });
  app.use(express.json({ limit: "5mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      mode: options?.onBroadcast ? "realtime-ws" : "serverless",
      publicOrigin: resolvePublicAppOrigin(process.env)
    });
  });
  app.get("/api/supabase-status", async (_req, res) => {
    const target = resolveDbTarget(process.env);
    const detectedEnvKeys = [
      "DATABASE_URL",
      "SUPABASE_DB_URL",
      "POSTGRES_URL",
      "POSTGRESQL_URL",
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "SQL_HOST"
    ].filter((key) => Boolean(process.env[key]?.trim()));
    try {
      const pool2 = createPool();
      const info = await pool2.query(
        "select current_database() as database, version() as version"
      );
      const tablesResult = await pool2.query(
        "select table_name from information_schema.tables where table_schema = 'public' order by table_name"
      );
      return res.json({
        connected: true,
        mode: target.mode === "connection_string" ? "supabase" : "cloudsql",
        detectedEnvKeys,
        database: info.rows[0]?.database ?? null,
        serverVersion: info.rows[0]?.version?.split(" ").slice(0, 2).join(" ") ?? null,
        tables: tablesResult.rows.map((r) => r.table_name)
      });
    } catch (error) {
      return res.status(503).json({
        connected: false,
        mode: target.mode === "connection_string" ? "supabase" : "params",
        detectedEnvKeys,
        warning: target.warning || target.error || null,
        error: error instanceof Error ? error.message : String(error),
        database: null,
        tables: []
      });
    }
  });
  const broadcast = options?.onBroadcast ?? (() => {
  });
  app.use("/api", async (_req, res, next) => {
    try {
      await ensureDatabaseSeeded();
      next();
    } catch (err) {
      console.error("Database initialization failed:", err);
      const target = resolveDbTarget(process.env);
      const hasAnyDbConfig = Boolean(target.connectionString) || Boolean(process.env.SQL_HOST?.trim());
      const message = !hasAnyDbConfig ? "Database connection is not configured. Add DATABASE_URL in Vercel Environment Variables and redeploy." : target.error || (err instanceof Error ? err.message : "Database service temporarily unavailable");
      res.status(503).json({ error: message });
    }
  });
  app.get("/api/bootstrap", async (_req, res) => {
    try {
      const payload = await getFullMenuPayload();
      if (!payload) return res.status(404).json({ error: "Restaurant not configured" });
      const activePromos = await db.select().from(promotions).where(eq4(promotions.isActive, true));
      const activeRewards = await db.select().from(rewards).where(eq4(rewards.isActive, true));
      res.json({
        ...payload,
        publicOrigin: resolvePublicAppOrigin(process.env),
        promotions: activePromos.map((p) => ({
          ...p,
          discountValue: Number(p.discountValue),
          minOrderAmount: Number(p.minOrderAmount)
        })),
        rewards: activeRewards.map((r) => ({
          ...r,
          discountValue: Number(r.discountValue),
          minOrderAmount: Number(r.minOrderAmount)
        }))
      });
    } catch (err) {
      console.error("Bootstrap error:", err);
      res.status(500).json({ error: "Failed to load restaurant catalog" });
    }
  });
  app.get("/api/qr/:tableNumber", async (req, res) => {
    try {
      const tableNum = String(req.params.tableNumber).trim().toUpperCase();
      const [table] = await db.select().from(restaurantTables).where(eq4(restaurantTables.tableNumber, tableNum)).limit(1);
      if (!table) {
        return res.status(404).json({ error: `Table ${tableNum} was not found in this restaurant.` });
      }
      await db.update(qrCodes).set({ scansCount: sql3`${qrCodes.scansCount} + 1` }).where(eq4(qrCodes.tableId, table.id));
      res.json({ table });
    } catch (err) {
      console.error("QR scan error:", err);
      res.status(500).json({ error: "Failed to verify table QR code" });
    }
  });
  app.post("/api/auth/register", rateLimit(20, 6e4), async (req, res) => {
    try {
      const { name, email, phone, password, referralCode } = req.body;
      if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
        return res.status(400).json({ error: "Name, valid email, and password (min 6 characters) are required." });
      }
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.select().from(users).where(eq4(users.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }
      const passwordHash = await bcrypt2.hash(password, 10);
      const uid = `local-${crypto2.randomUUID()}`;
      const [user] = await db.insert(users).values({
        uid,
        email: normalizedEmail,
        name: name.trim(),
        phone: phone?.trim() || null,
        passwordHash,
        roleName: "customer"
      }).returning();
      let welcomePoints = 150;
      if (referralCode?.trim()) {
        const [referrer] = await db.select().from(customers).where(eq4(customers.referralCode, referralCode.trim().toUpperCase())).limit(1);
        if (referrer) {
          welcomePoints += 200;
          await db.update(customers).set({ totalPoints: referrer.totalPoints + 250 }).where(eq4(customers.id, referrer.id));
          await db.insert(loyaltyPoints).values({
            customerId: referrer.id,
            pointsDelta: 250,
            type: "referral_bonus",
            description: `Referral bonus for inviting ${name.trim()}`
          });
        }
      }
      const [customer] = await db.insert(customers).values({
        userId: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || "+10000000000",
        referralCode: `SE-${user.id}${Math.floor(100 + Math.random() * 900)}`,
        referredBy: referralCode?.trim().toUpperCase() || null,
        membershipTier: "Bronze",
        totalPoints: welcomePoints
      }).returning();
      await db.insert(loyaltyPoints).values({
        customerId: customer.id,
        pointsDelta: welcomePoints,
        type: "earned",
        description: referralCode ? "Welcome + Referral Bonus" : "Welcome Loyalty Bonus"
      });
      res.status(201).json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Registration failed" });
    }
  });
  app.post("/api/auth/login", rateLimit(30, 6e4), async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email?.trim() || !password) {
        return res.status(400).json({ error: "Email and password are required." });
      }
      const normalizedEmail = email.trim().toLowerCase();
      const [user] = await db.select().from(users).where(eq4(users.email, normalizedEmail)).limit(1);
      if (!user || !user.passwordHash) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      const match = await bcrypt2.compare(password, user.passwordHash);
      if (!match) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      if (!user.isActive) {
        return res.status(403).json({ error: "This account has been deactivated." });
      }
      res.json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Login failed" });
    }
  });
  app.post("/api/auth/firebase-sync", requireAuth, async (req, res) => {
    try {
      if (!req.authUser) return res.status(401).json({ error: "Unauthorized" });
      const user = await getOrCreateFirebaseUser(req.authUser.uid, req.authUser.email, req.authUser.name);
      res.json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error("Firebase sync error:", err);
      res.status(500).json({ error: "Failed to sync user profile" });
    }
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.authUser });
  });
  app.post("/api/orders", rateLimit(25, 6e4), optionalAuth, async (req, res) => {
    try {
      const {
        orderType,
        tableNumber,
        customerName,
        customerPhone,
        customerEmail,
        deliveryAddress,
        deliveryZone,
        deliveryNotes,
        paymentMethod,
        paymentPayload,
        promoCode,
        redeemPoints,
        applyMilestoneDiscount,
        manualDiscountPercent,
        manualDiscountLabel,
        tipAmount,
        splitCount,
        specialInstructions,
        items
      } = req.body;
      if (!customerName?.trim() || !customerPhone?.trim() || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Customer name, phone number, and at least one menu item are required." });
      }
      if (!["dine_in", "takeaway", "delivery"].includes(orderType)) {
        return res.status(400).json({ error: "Invalid order type." });
      }
      if (orderType === "delivery" && !deliveryAddress?.trim()) {
        return res.status(400).json({ error: "Delivery address is required for delivery orders." });
      }
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const [settings] = await db.select().from(restaurantSettings).where(eq4(restaurantSettings.restaurantId, restaurant.id)).limit(1);
      let verifiedTable = null;
      if (orderType === "dine_in") {
        if (!tableNumber?.trim()) {
          return res.status(400).json({ error: "Please select or scan a valid table number for dine-in orders." });
        }
        const [tbl] = await db.select().from(restaurantTables).where(eq4(restaurantTables.tableNumber, tableNumber.trim().toUpperCase())).limit(1);
        if (!tbl) {
          return res.status(404).json({ error: `Table ${tableNumber} does not exist.` });
        }
        verifiedTable = tbl;
      }
      const allMenuItems = await db.select().from(foodItems);
      const allCustomizations = await db.select().from(foodCustomizations);
      const allAddons = await db.select().from(addons);
      const itemMap = new Map(allMenuItems.map((m) => [m.id, m]));
      let itemsSubtotal = 0;
      let maxPrepMinutes = 12;
      const verifiedLineItems = [];
      for (const reqItem of items) {
        const dbItem = itemMap.get(reqItem.foodItemId);
        if (!dbItem || !dbItem.isAvailable) {
          return res.status(400).json({ error: `Item #${reqItem.foodItemId} is currently unavailable.` });
        }
        const qty = Math.max(1, Math.min(25, Math.floor(reqItem.quantity || 1)));
        const itemCustomizations = allCustomizations.filter((c) => c.foodItemId === dbItem.id);
        const resolvedCustomizations = [];
        for (const sc of reqItem.selectedCustomizations || []) {
          const match = itemCustomizations.find(
            (c) => c.groupName === sc.group && c.optionName === sc.option
          );
          if (match) {
            resolvedCustomizations.push({
              group: match.groupName,
              option: match.optionName,
              priceDelta: Number(match.priceDelta)
            });
          }
        }
        const itemAddons = allAddons.filter((a) => a.foodItemId === dbItem.id && a.isAvailable);
        const resolvedAddons = [];
        for (const sa of reqItem.selectedAddons || []) {
          const match = itemAddons.find((a) => a.name === sa.name);
          if (match) {
            resolvedAddons.push({ name: match.name, price: Number(match.price) });
          }
        }
        const unitPrice = calculateItemUnitPrice(
          Number(dbItem.price),
          dbItem.discountPercent,
          resolvedCustomizations.map((c) => c.priceDelta),
          resolvedAddons.map((a) => a.price)
        );
        const totalPrice = calculateItemLineTotal(unitPrice, qty);
        itemsSubtotal += totalPrice;
        maxPrepMinutes = Math.max(maxPrepMinutes, dbItem.prepTimeMinutes);
        verifiedLineItems.push({
          foodItemId: dbItem.id,
          foodName: dbItem.name,
          quantity: qty,
          unitPrice,
          totalPrice,
          selectedCustomizations: resolvedCustomizations,
          selectedAddons: resolvedAddons,
          spiceLevel: reqItem.spiceLevel || "Medium",
          specialInstructions: reqItem.specialInstructions?.trim() || void 0
        });
      }
      let promoDiscount = 0;
      let appliedPromoCode = null;
      if (promoCode?.trim()) {
        const normalizedCode = promoCode.trim().toUpperCase();
        const [promo] = await db.select().from(promotions).where(and(eq4(promotions.code, normalizedCode), eq4(promotions.isActive, true))).limit(1);
        if (promo && itemsSubtotal >= Number(promo.minOrderAmount)) {
          appliedPromoCode = promo.code;
          promoDiscount = calculatePromoDiscount(itemsSubtotal, {
            discountType: promo.discountType,
            discountValue: Number(promo.discountValue),
            minOrderAmount: Number(promo.minOrderAmount)
          });
        } else {
          const [voucher] = await db.select().from(rewards).where(and(eq4(rewards.voucherCode, normalizedCode), eq4(rewards.isActive, true))).limit(1);
          if (voucher && itemsSubtotal >= Number(voucher.minOrderAmount)) {
            appliedPromoCode = voucher.voucherCode;
            promoDiscount = calculatePromoDiscount(itemsSubtotal, {
              discountType: voucher.discountType,
              discountValue: Number(voucher.discountValue),
              minOrderAmount: Number(voucher.minOrderAmount)
            });
          }
        }
      }
      let customerRecord = null;
      const normalizedOrderEmail = (customerEmail?.trim() || req.authUser?.email || "").toLowerCase();
      if (req.authUser) {
        const [foundByUser] = await db.select().from(customers).where(eq4(customers.userId, req.authUser.id)).limit(1);
        if (foundByUser) {
          customerRecord = foundByUser;
        } else if (req.authUser.email) {
          const [foundByAuthEmail] = await db.select().from(customers).where(eq4(customers.email, req.authUser.email.toLowerCase())).limit(1);
          if (foundByAuthEmail) {
            const [linked] = await db.update(customers).set({ userId: req.authUser.id }).where(eq4(customers.id, foundByAuthEmail.id)).returning();
            customerRecord = linked;
          }
        }
      }
      if (!customerRecord && normalizedOrderEmail) {
        const [byEmail] = await db.select().from(customers).where(eq4(customers.email, normalizedOrderEmail)).limit(1);
        if (byEmail) {
          customerRecord = byEmail;
        }
      }
      if (!customerRecord) {
        const [byPhone] = await db.select().from(customers).where(eq4(customers.phone, customerPhone.trim())).limit(1);
        if (byPhone) {
          customerRecord = byPhone;
        } else {
          const [createdCust] = await db.insert(customers).values({
            userId: req.authUser?.id || null,
            name: customerName.trim(),
            email: normalizedOrderEmail || null,
            phone: customerPhone.trim(),
            referralCode: `SE-${Math.floor(1e5 + Math.random() * 9e5)}`,
            membershipTier: "Bronze",
            totalPoints: 0
          }).returning();
          customerRecord = createdCust;
        }
      }
      if (req.authUser && customerRecord && !customerRecord.userId) {
        const [linked] = await db.update(customers).set({ userId: req.authUser.id, email: customerRecord.email || req.authUser.email }).where(eq4(customers.id, customerRecord.id)).returning();
        customerRecord = linked;
      }
      let milestoneDiscount = 0;
      if (applyMilestoneDiscount && req.authUser && customerRecord) {
        const milestoneCheck = calculateMilestoneDiscountAmount(itemsSubtotal, customerRecord.totalPoints);
        if (milestoneCheck.eligible) {
          milestoneDiscount = milestoneCheck.discountAmount;
        }
      }
      let pointsRedeemed = 0;
      let pointsCreditDiscount = 0;
      const reqPoints = Math.max(0, Math.floor(redeemPoints || 0));
      if (req.authUser && reqPoints >= (settings?.minRedeemPoints ?? 100) && customerRecord && customerRecord.totalPoints >= reqPoints) {
        const maxDiscount = itemsSubtotal * ((settings?.maxRedeemPercent ?? 50) / 100);
        const rawDollarValue = reqPoints * (settings?.pointValueInCents ?? 1) / 100;
        pointsCreditDiscount = Math.min(maxDiscount, rawDollarValue);
        pointsRedeemed = Math.floor(pointsCreditDiscount * 100 / (settings?.pointValueInCents ?? 1));
      }
      const loyaltyDiscount = Math.min(itemsSubtotal, milestoneDiscount + pointsCreditDiscount);
      const isOpsCreator = Boolean(req.authUser && OPS_ROLES.includes(req.authUser.roleName));
      const appliedManualDiscountPercent = isOpsCreator ? clampDiscountPercent(Number(manualDiscountPercent || 0)) : 0;
      const appliedManualDiscountLabel = isOpsCreator && appliedManualDiscountPercent > 0 ? manualDiscountLabel?.trim().slice(0, 60) || null : null;
      const zones = settings?.deliveryZones || [];
      const zoneMatch = zones.find((z) => z.name === deliveryZone);
      const totals = calculateOrderTotals({
        itemsSubtotal,
        orderType,
        taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
        serviceChargePercent: Number(settings?.serviceChargePercent ?? 5),
        baseDeliveryFee: Number(settings?.baseDeliveryFee ?? 4.5),
        freeDeliveryThreshold: Number(settings?.freeDeliveryThreshold ?? 45),
        deliveryZoneFee: zoneMatch?.fee,
        promoDiscount,
        manualDiscountPercent: appliedManualDiscountPercent,
        loyaltyDiscount,
        tipAmount: tipAmount || 0
      });
      const paymentCheck = verifyServerPaymentGateway(paymentMethod || "cash", paymentPayload);
      if (!paymentCheck.verified) {
        return res.status(400).json({ error: "Payment verification failed. Please choose a valid payment method." });
      }
      const initialStatus = settings?.autoAcceptOrders || paymentCheck.paymentStatus === "paid" ? "order_confirmed" : "order_placed";
      const orderNumber = `SE-${Math.floor(1e5 + Math.random() * 899999)}`;
      const trackingToken = `trk-${crypto2.randomBytes(8).toString("hex")}`;
      const pointsEarned = Math.floor(totals.taxableAmount * (settings?.pointsPerDollar ?? 10));
      const [createdOrder] = await db.insert(orders).values({
        orderNumber,
        trackingToken,
        restaurantId: restaurant.id,
        customerId: customerRecord.id,
        tableId: verifiedTable?.id || null,
        tableNumber: verifiedTable?.tableNumber || null,
        orderType,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail?.trim() || req.authUser?.email || null,
        deliveryAddress: orderType === "delivery" ? deliveryAddress?.trim() || null : null,
        deliveryZone: orderType === "delivery" ? deliveryZone || "Central District" : null,
        deliveryNotes: orderType === "delivery" ? deliveryNotes?.trim() || null : null,
        status: initialStatus,
        paymentStatus: paymentCheck.paymentStatus,
        paymentMethod: paymentMethod || "cash",
        subtotal: totals.subtotal.toFixed(2),
        discountAmount: totals.discountAmount.toFixed(2),
        manualDiscountPercent: appliedManualDiscountPercent,
        manualDiscountLabel: appliedManualDiscountLabel,
        loyaltyDiscount: totals.loyaltyDiscount.toFixed(2),
        pointsRedeemed,
        pointsEarned,
        taxAmount: totals.taxAmount.toFixed(2),
        serviceCharge: totals.serviceCharge.toFixed(2),
        deliveryFee: totals.deliveryFee.toFixed(2),
        tipAmount: totals.tipAmount.toFixed(2),
        totalAmount: totals.totalAmount.toFixed(2),
        promoCode: appliedPromoCode,
        estimatedPrepMinutes: maxPrepMinutes + (orderType === "delivery" ? zoneMatch?.etaMinutes ?? 15 : 5),
        splitCount: Math.max(1, Math.min(12, Math.floor(splitCount || 1))),
        specialInstructions: specialInstructions?.trim() || null
      }).returning();
      await db.insert(orderItems).values(
        verifiedLineItems.map((li) => ({
          orderId: createdOrder.id,
          foodItemId: li.foodItemId,
          foodName: li.foodName,
          quantity: li.quantity,
          unitPrice: li.unitPrice.toFixed(2),
          totalPrice: li.totalPrice.toFixed(2),
          selectedCustomizations: li.selectedCustomizations,
          selectedAddons: li.selectedAddons,
          spiceLevel: li.spiceLevel,
          specialInstructions: li.specialInstructions || null
        }))
      );
      for (const li of verifiedLineItems) {
        await db.update(foodItems).set({ stockQuantity: sql3`GREATEST(0, ${foodItems.stockQuantity} - ${li.quantity})` }).where(eq4(foodItems.id, li.foodItemId));
      }
      const historyInserts = [
        {
          orderId: createdOrder.id,
          status: "order_placed",
          note: orderType === "dine_in" ? `Order submitted from Table ${verifiedTable?.tableNumber}` : `${orderType === "delivery" ? "Delivery" : "Takeaway"} order submitted online`,
          updatedBy: customerName.trim()
        }
      ];
      if (initialStatus === "order_confirmed") {
        historyInserts.push({
          orderId: createdOrder.id,
          status: "order_confirmed",
          note: paymentCheck.paymentStatus === "paid" ? `Payment verified (${paymentMethod.toUpperCase()} \xB7 ${paymentCheck.transactionRef})` : "Auto-confirmed by restaurant settings",
          updatedBy: "System"
        });
      }
      await db.insert(orderStatusHistory).values(historyInserts);
      if (paymentCheck.paymentStatus === "paid") {
        await db.insert(payments).values({
          orderId: createdOrder.id,
          transactionRef: paymentCheck.transactionRef,
          method: paymentMethod,
          amount: totals.totalAmount.toFixed(2),
          status: "verified",
          verifiedByServer: true,
          metadata: paymentCheck.metadata
        });
      }
      await db.insert(invoices).values({
        orderId: createdOrder.id,
        invoiceNumber: `INV-${(/* @__PURE__ */ new Date()).getFullYear()}-${createdOrder.orderNumber.replace("SE-", "")}`,
        subtotal: totals.subtotal.toFixed(2),
        taxAmount: totals.taxAmount.toFixed(2),
        serviceCharge: totals.serviceCharge.toFixed(2),
        deliveryFee: totals.deliveryFee.toFixed(2),
        discountAmount: (totals.discountAmount + totals.loyaltyDiscount).toFixed(2),
        tipAmount: totals.tipAmount.toFixed(2),
        totalAmount: totals.totalAmount.toFixed(2)
      });
      const netPointDelta = pointsEarned - pointsRedeemed;
      const newPointsTotal = Math.max(0, customerRecord.totalPoints + netPointDelta);
      await db.update(customers).set({
        totalPoints: newPointsTotal,
        membershipTier: computeLoyaltyTier(newPointsTotal),
        lifetimeSpend: (Number(customerRecord.lifetimeSpend) + totals.totalAmount).toFixed(2),
        totalOrders: customerRecord.totalOrders + 1
      }).where(eq4(customers.id, customerRecord.id));
      if (pointsRedeemed > 0) {
        await db.insert(loyaltyPoints).values({
          customerId: customerRecord.id,
          orderId: createdOrder.id,
          pointsDelta: -pointsRedeemed,
          type: "redeemed",
          description: `Redeemed on Order ${createdOrder.orderNumber}`
        });
      }
      if (pointsEarned > 0) {
        await db.insert(loyaltyPoints).values({
          customerId: customerRecord.id,
          orderId: createdOrder.id,
          pointsDelta: pointsEarned,
          type: "earned",
          description: `Earned from Order ${createdOrder.orderNumber}`
        });
      }
      if (verifiedTable) {
        const [updatedTbl] = await db.update(restaurantTables).set({
          status: "ordering",
          currentGuestName: customerName.trim(),
          activeOrderId: createdOrder.id,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(restaurantTables.id, verifiedTable.id)).returning();
        broadcast("table:updated", updatedTbl);
      }
      if (orderType === "delivery") {
        await db.insert(deliveryAssignments).values({
          orderId: createdOrder.id,
          deliveryStatus: "unassigned",
          estimatedDeliveryMinutes: zoneMatch?.etaMinutes ?? 35
        });
      }
      await db.insert(notifications).values({
        targetRole: "kitchen",
        orderId: createdOrder.id,
        title: `New Order \xB7 ${createdOrder.orderNumber}`,
        message: `${orderType === "dine_in" ? `Table ${verifiedTable?.tableNumber}` : orderType.toUpperCase()} \u2014 ${verifiedLineItems.length} items (${resolveCurrencySymbol(restaurant.currencySymbol)}${totals.totalAmount.toFixed(2)})`,
        channel: "in_app"
      });
      const hydratedOrder = await getHydratedOrderById(createdOrder.id);
      broadcast("order:created", hydratedOrder);
      broadcast("notification:created", {
        title: `New Order ${createdOrder.orderNumber}`,
        orderId: createdOrder.id
      });
      res.status(201).json({ order: hydratedOrder });
    } catch (err) {
      console.error("Create order error:", err);
      res.status(500).json({ error: "Failed to submit order. Please try again." });
    }
  });
  app.get("/api/orders/track", async (req, res) => {
    try {
      const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
      const orderNumber = typeof req.query.orderNumber === "string" ? req.query.orderNumber.trim().toUpperCase() : "";
      const phone = typeof req.query.phone === "string" ? req.query.phone.replace(/\D/g, "") : "";
      let rows = [];
      if (token) {
        rows = await db.select().from(orders).where(eq4(orders.trackingToken, token)).limit(1);
      } else if (orderNumber && phone.length >= 4) {
        const candidate = await db.select().from(orders).where(eq4(orders.orderNumber, orderNumber)).limit(1);
        if (candidate.length > 0) {
          const dbPhoneDigits = candidate[0].customerPhone.replace(/\D/g, "");
          if (dbPhoneDigits.endsWith(phone.slice(-4)) || dbPhoneDigits === phone) {
            rows = candidate;
          } else {
            return res.status(403).json({ error: "Phone verification did not match this order." });
          }
        }
      } else {
        return res.status(400).json({ error: "Provide either a secure tracking link token or Order ID + last 4 digits of phone." });
      }
      if (rows.length === 0) {
        return res.status(404).json({ error: "Order not found." });
      }
      const hydrated = await hydrateOrders(rows);
      res.json({ order: hydrated[0] });
    } catch (err) {
      console.error("Track order error:", err);
      res.status(500).json({ error: "Failed to retrieve order tracking details." });
    }
  });
  app.patch(
    "/api/orders/:id/status",
    requireAuth,
    requireRole(OPS_ROLES),
    async (req, res) => {
      try {
        const orderId = Number(req.params.id);
        const { status, note, rejectionReason } = req.body;
        const [existing] = await db.select().from(orders).where(eq4(orders.id, orderId)).limit(1);
        if (!existing) return res.status(404).json({ error: "Order not found" });
        if (status === "rejected" && !rejectionReason?.trim()) {
          return res.status(400).json({ error: "Please specify a rejection reason." });
        }
        const updates = {
          status,
          updatedAt: /* @__PURE__ */ new Date()
        };
        if (status === "rejected") updates.rejectionReason = rejectionReason?.trim();
        if (status === "prep_started" && !existing.kitchenStartedAt) updates.kitchenStartedAt = /* @__PURE__ */ new Date();
        if (status === "food_ready" && !existing.readyAt) updates.readyAt = /* @__PURE__ */ new Date();
        if (status === "completed" && !existing.completedAt) updates.completedAt = /* @__PURE__ */ new Date();
        await db.update(orders).set(updates).where(eq4(orders.id, orderId));
        await db.insert(orderStatusHistory).values({
          orderId,
          status,
          note: note || (status === "rejected" ? `Rejected: ${rejectionReason}` : `Updated to ${status.replace(/_/g, " ")}`),
          updatedBy: req.authUser?.name || "Staff"
        });
        if (existing.tableId) {
          let nextTableStatus = null;
          if (status === "accepted_by_kitchen" || status === "prep_started" || status === "being_prepared") {
            nextTableStatus = "preparing";
          } else if (status === "delivered_served") {
            nextTableStatus = "food_served";
          } else if (status === "completed") {
            nextTableStatus = existing.paymentStatus === "paid" ? "available" : "payment_pending";
          }
          if (nextTableStatus) {
            const [updatedTbl] = await db.update(restaurantTables).set({
              status: nextTableStatus,
              currentGuestName: nextTableStatus === "available" ? null : void 0,
              activeOrderId: nextTableStatus === "available" ? null : existing.id,
              updatedAt: /* @__PURE__ */ new Date()
            }).where(eq4(restaurantTables.id, existing.tableId)).returning();
            if (updatedTbl) broadcast("table:updated", updatedTbl);
          }
        }
        if (existing.orderType === "delivery") {
          if (status === "ready_for_handoff") {
            await db.update(deliveryAssignments).set({ deliveryStatus: "out_for_delivery", dispatchedAt: /* @__PURE__ */ new Date() }).where(eq4(deliveryAssignments.orderId, orderId));
          } else if (status === "delivered_served" || status === "completed") {
            await db.update(deliveryAssignments).set({ deliveryStatus: "delivered", deliveredAt: /* @__PURE__ */ new Date() }).where(eq4(deliveryAssignments.orderId, orderId));
          }
        }
        await db.insert(notifications).values({
          targetRole: "customer",
          orderId,
          title: `Order ${existing.orderNumber} Update`,
          message: `Your order status is now: ${status.replace(/_/g, " ")}`,
          channel: "in_app"
        });
        await writeAuditLog(
          req.authUser?.email || "staff",
          req.authUser?.roleName || "staff",
          "UPDATE_ORDER_STATUS",
          "order",
          orderId,
          { from: existing.status, to: status }
        );
        const hydrated = await getHydratedOrderById(orderId);
        if (existing.status !== status) {
          broadcast("order:stage_changed", {
            order: hydrated,
            previousStatus: existing.status,
            newStatus: status,
            updatedBy: req.authUser?.name || "Kitchen",
            note: note || null
          });
        } else {
          broadcast("order:updated", hydrated);
        }
        res.json({ order: hydrated });
      } catch (err) {
        console.error("Update order status error:", err);
        res.status(500).json({ error: "Failed to update order status" });
      }
    }
  );
  app.patch(
    "/api/orders/:id/discount",
    requireAuth,
    requireRole(OPS_ROLES),
    async (req, res) => {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
          return res.status(400).json({ error: "Invalid order id" });
        }
        const { discountPercent, label } = req.body;
        const rawPct = Number(discountPercent);
        if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 90) {
          return res.status(400).json({ error: "Discount percentage must be between 0 and 90." });
        }
        const [order] = await db.select().from(orders).where(eq4(orders.id, orderId)).limit(1);
        if (!order) return res.status(404).json({ error: "Order not found" });
        if (order.status === "rejected" || order.status === "cancelled") {
          return res.status(400).json({ error: "Cannot adjust discount on a cancelled or rejected order." });
        }
        const [settings] = await db.select().from(restaurantSettings).where(eq4(restaurantSettings.restaurantId, order.restaurantId)).limit(1);
        const existingPayments = await db.select().from(payments).where(eq4(payments.orderId, orderId));
        const alreadyPaid = existingPayments.filter((p) => p.status === "verified").reduce((sum, p) => sum + Number(p.amount), 0);
        const recalc = recalculateOrderBillingDiscount({
          subtotal: Number(order.subtotal),
          currentDiscountAmount: Number(order.discountAmount),
          currentManualDiscountPercent: order.manualDiscountPercent ?? 0,
          loyaltyDiscount: Number(order.loyaltyDiscount),
          orderType: order.orderType,
          deliveryFee: Number(order.deliveryFee),
          tipAmount: Number(order.tipAmount),
          taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
          serviceChargePercent: Number(settings?.serviceChargePercent ?? 5),
          nextManualDiscountPercent: rawPct
        });
        if (recalc.totalAmount < alreadyPaid - 0.01) {
          const [rest] = await db.select({ currencySymbol: restaurants.currencySymbol }).from(restaurants).where(eq4(restaurants.id, order.restaurantId)).limit(1);
          const sym = rest?.currencySymbol || DEFAULT_CURRENCY_SYMBOL;
          return res.status(400).json({
            error: `Discount reduces total (${sym}${recalc.totalAmount.toFixed(2)}) below already paid amount (${sym}${alreadyPaid.toFixed(2)}).`
          });
        }
        const nextLabel = recalc.nextManualDiscountPercent > 0 ? label?.trim().slice(0, 60) || null : null;
        const nextPaymentStatus = alreadyPaid >= recalc.totalAmount - 0.01 && recalc.totalAmount > 0 ? "paid" : alreadyPaid > 0 ? "partially_paid" : order.paymentStatus === "paid" && recalc.totalAmount === 0 ? "paid" : "pending";
        await db.update(orders).set({
          discountAmount: recalc.discountAmount.toFixed(2),
          manualDiscountPercent: recalc.nextManualDiscountPercent,
          manualDiscountLabel: nextLabel,
          taxAmount: recalc.taxAmount.toFixed(2),
          serviceCharge: recalc.serviceCharge.toFixed(2),
          totalAmount: recalc.totalAmount.toFixed(2),
          paymentStatus: nextPaymentStatus,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(orders.id, orderId));
        await db.update(invoices).set({
          discountAmount: (recalc.discountAmount + recalc.loyaltyDiscount).toFixed(2),
          taxAmount: recalc.taxAmount.toFixed(2),
          serviceCharge: recalc.serviceCharge.toFixed(2),
          totalAmount: recalc.totalAmount.toFixed(2)
        }).where(eq4(invoices.orderId, orderId));
        await writeAuditLog(
          req.authUser.email,
          req.authUser.roleName,
          "APPLY_BILLING_DISCOUNT",
          "order",
          orderId,
          {
            orderNumber: order.orderNumber,
            manualDiscountPercent: recalc.nextManualDiscountPercent,
            label: nextLabel,
            newTotal: recalc.totalAmount
          }
        );
        const hydrated = await getHydratedOrderById(orderId);
        broadcast("order:updated", hydrated);
        res.json({ order: hydrated });
      } catch (err) {
        console.error("Billing discount error:", err);
        res.status(500).json({ error: "Failed to apply billing discount" });
      }
    }
  );
  app.post("/api/orders/:id/pay", optionalAuth, async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const { method, amount, splitIndex, tipAmount, paymentPayload, manualDiscountPercent, manualDiscountLabel } = req.body;
      const [order] = await db.select().from(orders).where(eq4(orders.id, orderId)).limit(1);
      if (!order) return res.status(404).json({ error: "Order not found" });
      const existingPayments = await db.select().from(payments).where(eq4(payments.orderId, orderId));
      const alreadyPaid = existingPayments.filter((p) => p.status === "verified").reduce((sum, p) => sum + Number(p.amount), 0);
      const newTip = tipAmount !== void 0 ? Number(tipAmount) : Number(order.tipAmount);
      const isOpsPayer = Boolean(req.authUser && OPS_ROLES.includes(req.authUser.roleName));
      let nextDiscountAmount = Number(order.discountAmount);
      let nextManualPercent = order.manualDiscountPercent ?? 0;
      let nextManualLabel = order.manualDiscountLabel ?? null;
      let nextTaxAmount = Number(order.taxAmount);
      let nextServiceCharge = Number(order.serviceCharge);
      let currentTotal = Number(order.totalAmount) - Number(order.tipAmount) + newTip;
      if (isOpsPayer && manualDiscountPercent !== void 0) {
        const rawPct = Number(manualDiscountPercent);
        if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 90) {
          return res.status(400).json({ error: "Discount percentage must be between 0 and 90." });
        }
        const [settings] = await db.select().from(restaurantSettings).where(eq4(restaurantSettings.restaurantId, order.restaurantId)).limit(1);
        const recalc = recalculateOrderBillingDiscount({
          subtotal: Number(order.subtotal),
          currentDiscountAmount: Number(order.discountAmount),
          currentManualDiscountPercent: order.manualDiscountPercent ?? 0,
          loyaltyDiscount: Number(order.loyaltyDiscount),
          orderType: order.orderType,
          deliveryFee: Number(order.deliveryFee),
          tipAmount: newTip,
          taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
          serviceChargePercent: Number(settings?.serviceChargePercent ?? 5),
          nextManualDiscountPercent: rawPct
        });
        nextDiscountAmount = recalc.discountAmount;
        nextManualPercent = recalc.nextManualDiscountPercent;
        nextManualLabel = recalc.nextManualDiscountPercent > 0 ? manualDiscountLabel?.trim().slice(0, 60) || null : null;
        nextTaxAmount = recalc.taxAmount;
        nextServiceCharge = recalc.serviceCharge;
        currentTotal = recalc.totalAmount;
      }
      const remainingDue = Math.max(0, Math.round((currentTotal - alreadyPaid) * 100) / 100);
      const payAmount = amount ? Math.min(remainingDue, Number(amount)) : remainingDue;
      if (payAmount <= 0) {
        return res.status(400).json({ error: "This order is already paid in full." });
      }
      const verification = verifyServerPaymentGateway(method, paymentPayload);
      if (!verification.verified) {
        return res.status(400).json({ error: "Payment gateway verification failed." });
      }
      await db.insert(payments).values({
        orderId,
        transactionRef: verification.transactionRef,
        method,
        amount: payAmount.toFixed(2),
        splitIndex: splitIndex || existingPayments.length + 1,
        status: "verified",
        verifiedByServer: true,
        metadata: verification.metadata
      });
      const totalPaidNow = alreadyPaid + payAmount;
      const isFullyPaid = totalPaidNow >= currentTotal - 0.01;
      await db.update(orders).set({
        discountAmount: nextDiscountAmount.toFixed(2),
        manualDiscountPercent: nextManualPercent,
        manualDiscountLabel: nextManualLabel,
        taxAmount: nextTaxAmount.toFixed(2),
        serviceCharge: nextServiceCharge.toFixed(2),
        tipAmount: newTip.toFixed(2),
        totalAmount: currentTotal.toFixed(2),
        paymentMethod: method,
        paymentStatus: isFullyPaid ? "paid" : "partially_paid",
        status: order.status === "order_placed" && isFullyPaid ? "order_confirmed" : order.status,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(orders.id, orderId));
      await db.update(invoices).set({
        discountAmount: (nextDiscountAmount + Number(order.loyaltyDiscount)).toFixed(2),
        taxAmount: nextTaxAmount.toFixed(2),
        serviceCharge: nextServiceCharge.toFixed(2),
        tipAmount: newTip.toFixed(2),
        totalAmount: currentTotal.toFixed(2)
      }).where(eq4(invoices.orderId, orderId));
      if (isFullyPaid && order.tableId) {
        const [tbl] = await db.update(restaurantTables).set({
          status: order.status === "completed" || order.status === "delivered_served" ? "completed" : "food_served",
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq4(restaurantTables.id, order.tableId)).returning();
        if (tbl) broadcast("table:updated", tbl);
      }
      const hydrated = await getHydratedOrderById(orderId);
      broadcast("order:updated", hydrated);
      res.json({ order: hydrated });
    } catch (err) {
      console.error("Order payment error:", err);
      res.status(500).json({ error: "Payment processing failed" });
    }
  });
  app.post("/api/orders/:id/review", optionalAuth, async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const { foodItemId, customerName, rating, comment } = req.body;
      const [order] = await db.select().from(orders).where(eq4(orders.id, orderId)).limit(1);
      if (!order) return res.status(404).json({ error: "Order not found" });
      const numericRating = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));
      if (!comment?.trim()) {
        return res.status(400).json({ error: "Please write a brief review comment." });
      }
      const [created] = await db.insert(reviews).values({
        foodItemId: foodItemId || null,
        orderId,
        customerId: order.customerId,
        customerName: customerName?.trim() || order.customerName,
        rating: numericRating,
        comment: comment.trim()
      }).returning();
      if (foodItemId) {
        const itemReviews = await db.select().from(reviews).where(eq4(reviews.foodItemId, foodItemId));
        const avg = itemReviews.reduce((s, r) => s + r.rating, 0) / Math.max(1, itemReviews.length);
        await db.update(foodItems).set({ ratingAvg: avg.toFixed(2), ratingCount: itemReviews.length }).where(eq4(foodItems.id, foodItemId));
      }
      res.status(201).json({ review: created });
    } catch (err) {
      console.error("Review error:", err);
      res.status(500).json({ error: "Failed to submit review" });
    }
  });
  app.get("/api/customer/profile", requireAuth, async (req, res) => {
    try {
      const userId = req.authUser.id;
      let [customer] = await db.select().from(customers).where(eq4(customers.userId, userId)).limit(1);
      if (!customer) {
        [customer] = await db.insert(customers).values({
          userId,
          name: req.authUser.name,
          email: req.authUser.email,
          phone: req.authUser.phone || "+10000000000",
          referralCode: `SE-${userId}${Math.floor(100 + Math.random() * 900)}`
        }).returning();
      }
      const addresses = await db.select().from(customerAddresses).where(eq4(customerAddresses.customerId, customer.id));
      const ledger = await db.select().from(loyaltyPoints).where(eq4(loyaltyPoints.customerId, customer.id)).orderBy(desc2(loyaltyPoints.createdAt), desc2(loyaltyPoints.id));
      const customerOrders = await db.select().from(orders).where(eq4(orders.customerId, customer.id)).orderBy(desc2(orders.createdAt));
      const hydratedOrders = await hydrateOrders(customerOrders);
      res.json({
        profile: {
          ...customer,
          lifetimeSpend: Number(customer.lifetimeSpend),
          addresses,
          pointsLedger: ledger.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))
        },
        orders: hydratedOrders
      });
    } catch (err) {
      console.error("Customer profile error:", err);
      res.status(500).json({ error: "Failed to load profile" });
    }
  });
  app.patch("/api/customer/profile", requireAuth, async (req, res) => {
    try {
      const { name, phone, birthday } = req.body;
      const userId = req.authUser.id;
      if (name?.trim()) {
        await db.update(users).set({ name: name.trim(), phone: phone?.trim() || null }).where(eq4(users.id, userId));
      }
      const [updated] = await db.update(customers).set({
        name: name?.trim() || void 0,
        phone: phone?.trim() || void 0,
        birthday: birthday || void 0
      }).where(eq4(customers.userId, userId)).returning();
      res.json({ profile: updated });
    } catch (err) {
      console.error("Update profile error:", err);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });
  app.post("/api/customer/addresses", requireAuth, async (req, res) => {
    try {
      const { label, street, apartment, city, zone, instructions } = req.body;
      if (!label?.trim() || !street?.trim() || !city?.trim()) {
        return res.status(400).json({ error: "Label, street, and city are required." });
      }
      const [customer] = await db.select().from(customers).where(eq4(customers.userId, req.authUser.id)).limit(1);
      if (!customer) return res.status(404).json({ error: "Customer profile not found" });
      const [addr] = await db.insert(customerAddresses).values({
        customerId: customer.id,
        label: label.trim(),
        street: street.trim(),
        apartment: apartment?.trim() || null,
        city: city.trim(),
        zone: zone || "Central District",
        instructions: instructions?.trim() || null
      }).returning();
      res.status(201).json({ address: addr });
    } catch (err) {
      console.error("Add address error:", err);
      res.status(500).json({ error: "Failed to save address" });
    }
  });
  app.post("/api/customer/rewards/redeem", requireAuth, async (req, res) => {
    try {
      const { rewardId } = req.body;
      const [reward] = await db.select().from(rewards).where(eq4(rewards.id, rewardId)).limit(1);
      if (!reward || !reward.isActive) return res.status(404).json({ error: "Reward not found" });
      const [customer] = await db.select().from(customers).where(eq4(customers.userId, req.authUser.id)).limit(1);
      if (!customer) return res.status(404).json({ error: "Customer profile not found" });
      if (customer.totalPoints < reward.pointsCost) {
        return res.status(400).json({ error: `You need ${reward.pointsCost - customer.totalPoints} more points to unlock this reward.` });
      }
      const newPoints = customer.totalPoints - reward.pointsCost;
      await db.update(customers).set({ totalPoints: newPoints, membershipTier: computeLoyaltyTier(newPoints) }).where(eq4(customers.id, customer.id));
      await db.insert(loyaltyPoints).values({
        customerId: customer.id,
        pointsDelta: -reward.pointsCost,
        type: "redeemed",
        description: `Unlocked voucher ${reward.voucherCode} (${reward.title})`
      });
      res.json({ voucherCode: reward.voucherCode, remainingPoints: newPoints });
    } catch (err) {
      console.error("Redeem reward error:", err);
      res.status(500).json({ error: "Failed to redeem reward" });
    }
  });
  app.post("/api/waiter-requests", rateLimit(20, 6e4), async (req, res) => {
    try {
      const { tableNumber, requestType, note } = req.body;
      if (!tableNumber?.trim() || !requestType?.trim()) {
        return res.status(400).json({ error: "Table number and request type are required." });
      }
      const normTable = tableNumber.trim().toUpperCase();
      const [table] = await db.select().from(restaurantTables).where(eq4(restaurantTables.tableNumber, normTable)).limit(1);
      const [created] = await db.insert(waiterRequests).values({
        tableId: table?.id || null,
        tableNumber: normTable,
        requestType: requestType.trim(),
        note: note?.trim() || null,
        status: "pending",
        assignedStaffId: table?.assignedStaffId || null
      }).returning();
      if (table && requestType === "bill") {
        const [updatedTbl] = await db.update(restaurantTables).set({ status: "bill_requested", updatedAt: /* @__PURE__ */ new Date() }).where(eq4(restaurantTables.id, table.id)).returning();
        broadcast("table:updated", updatedTbl);
      }
      const payload = serializeWaiterRequest(created);
      broadcast("waiter:requested", payload);
      res.status(201).json({ request: payload });
    } catch (err) {
      console.error("Waiter request error:", err);
      res.status(500).json({ error: "Failed to send request to floor staff" });
    }
  });
  app.get("/api/waiter-requests", requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const list = await db.select().from(waiterRequests).orderBy(desc2(waiterRequests.createdAt)).limit(50);
      res.json({
        requests: list.map(serializeWaiterRequest)
      });
    } catch (err) {
      console.error("List waiter requests error:", err);
      res.status(500).json({ error: "Failed to load waiter requests" });
    }
  });
  app.patch("/api/waiter-requests/:id", requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const [updated] = await db.update(waiterRequests).set({
        status,
        resolvedAt: status === "resolved" ? /* @__PURE__ */ new Date() : null
      }).where(eq4(waiterRequests.id, id)).returning();
      if (!updated) return res.status(404).json({ error: "Request not found" });
      const payload = serializeWaiterRequest(updated);
      broadcast("waiter:updated", payload);
      res.json({ request: payload });
    } catch (err) {
      console.error("Update waiter request error:", err);
      res.status(500).json({ error: "Failed to update waiter request" });
    }
  });
  app.get("/api/tables", async (_req, res) => {
    try {
      res.json({ tables: await getHydratedTables() });
    } catch (err) {
      console.error("Tables error:", err);
      res.status(500).json({ error: "Failed to load tables" });
    }
  });
  app.post("/api/tables", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const { tableNumber, label, capacity, zone, shape } = req.body;
      if (!tableNumber?.trim() || !label?.trim()) {
        return res.status(400).json({ error: "Table number and label are required." });
      }
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const normNum = tableNumber.trim().toUpperCase();
      const [created] = await db.insert(restaurantTables).values({
        restaurantId: restaurant.id,
        tableNumber: normNum,
        label: label.trim(),
        capacity: Math.max(1, Math.min(20, Number(capacity || 4))),
        zone: zone || "Main Dining",
        shape: shape || "square",
        status: "available"
      }).returning();
      const [qr] = await db.insert(qrCodes).values({
        restaurantId: restaurant.id,
        tableId: created.id,
        codeToken: `qr-${normNum.toLowerCase()}-${restaurant.slug}`,
        targetPath: `/?table=${normNum}`
      }).returning();
      const payload = { ...created, qrToken: qr.codeToken, qrPath: qr.targetPath, scansCount: 0 };
      broadcast("table:updated", payload);
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "CREATE_TABLE", "table", created.id, { tableNumber: normNum });
      res.status(201).json({ table: payload });
    } catch (err) {
      console.error("Create table error:", err);
      res.status(500).json({ error: "Failed to create table (ensure table number is unique)." });
    }
  });
  app.patch("/api/tables/:id", requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { label, capacity, zone, status, currentGuestName, assignedStaffId } = req.body;
      const [updated] = await db.update(restaurantTables).set({
        label: label ?? void 0,
        capacity: capacity ?? void 0,
        zone: zone ?? void 0,
        status: status ?? void 0,
        currentGuestName: status === "available" ? null : currentGuestName !== void 0 ? currentGuestName : void 0,
        activeOrderId: status === "available" ? null : void 0,
        assignedStaffId: assignedStaffId !== void 0 ? assignedStaffId : void 0,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(restaurantTables.id, id)).returning();
      if (!updated) return res.status(404).json({ error: "Table not found" });
      broadcast("table:updated", updated);
      res.json({ table: updated });
    } catch (err) {
      console.error("Update table error:", err);
      res.status(500).json({ error: "Failed to update table" });
    }
  });
  app.delete("/api/tables/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(restaurantTables).where(eq4(restaurantTables.id, id));
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "DELETE_TABLE", "table", id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("Delete table error:", err);
      res.status(500).json({ error: "Failed to delete table" });
    }
  });
  app.post("/api/tables/transfer", requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const { fromTableId, toTableId } = req.body;
      const [fromTbl] = await db.select().from(restaurantTables).where(eq4(restaurantTables.id, fromTableId)).limit(1);
      const [toTbl] = await db.select().from(restaurantTables).where(eq4(restaurantTables.id, toTableId)).limit(1);
      if (!fromTbl || !toTbl) return res.status(404).json({ error: "Source or destination table not found" });
      if (fromTbl.activeOrderId) {
        await db.update(orders).set({ tableId: toTbl.id, tableNumber: toTbl.tableNumber, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(orders.id, fromTbl.activeOrderId));
      }
      const [updatedTo] = await db.update(restaurantTables).set({
        status: fromTbl.status === "available" ? "occupied" : fromTbl.status,
        currentGuestName: fromTbl.currentGuestName,
        activeOrderId: fromTbl.activeOrderId,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(restaurantTables.id, toTbl.id)).returning();
      const [updatedFrom] = await db.update(restaurantTables).set({ status: "available", currentGuestName: null, activeOrderId: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(restaurantTables.id, fromTbl.id)).returning();
      broadcast("table:updated", updatedFrom);
      broadcast("table:updated", updatedTo);
      if (fromTbl.activeOrderId) {
        const hydrated = await getHydratedOrderById(fromTbl.activeOrderId);
        broadcast("order:updated", hydrated);
      }
      res.json({ from: updatedFrom, to: updatedTo });
    } catch (err) {
      console.error("Transfer table error:", err);
      res.status(500).json({ error: "Failed to transfer table order" });
    }
  });
  app.get("/api/ops/orders", requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const rows = await db.select().from(orders).orderBy(desc2(orders.createdAt)).limit(100);
      const hydrated = await hydrateOrders(rows);
      res.json({ orders: hydrated });
    } catch (err) {
      console.error("Ops orders error:", err);
      res.status(500).json({ error: "Failed to load orders" });
    }
  });
  app.post("/api/delivery/:orderId/assign", requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const orderId = Number(req.params.orderId);
      const { staffId, deliveryStatus } = req.body;
      let driverName = null;
      let driverPhone = null;
      if (staffId) {
        const [member] = await db.select().from(staff).where(eq4(staff.id, staffId)).limit(1);
        if (member) {
          driverName = member.name;
          driverPhone = member.phone;
        }
      }
      const [existing] = await db.select().from(deliveryAssignments).where(eq4(deliveryAssignments.orderId, orderId)).limit(1);
      if (existing) {
        await db.update(deliveryAssignments).set({
          driverStaffId: staffId || existing.driverStaffId,
          driverName: driverName || existing.driverName,
          driverPhone: driverPhone || existing.driverPhone,
          deliveryStatus: deliveryStatus || "assigned",
          dispatchedAt: deliveryStatus === "out_for_delivery" ? /* @__PURE__ */ new Date() : existing.dispatchedAt,
          deliveredAt: deliveryStatus === "delivered" ? /* @__PURE__ */ new Date() : existing.deliveredAt
        }).where(eq4(deliveryAssignments.id, existing.id));
      } else {
        await db.insert(deliveryAssignments).values({
          orderId,
          driverStaffId: staffId || null,
          driverName,
          driverPhone,
          deliveryStatus: deliveryStatus || "assigned"
        });
      }
      const hydrated = await getHydratedOrderById(orderId);
      broadcast("order:updated", hydrated);
      res.json({ order: hydrated });
    } catch (err) {
      console.error("Delivery assign error:", err);
      res.status(500).json({ error: "Failed to update delivery assignment" });
    }
  });
  app.post("/api/admin/menu", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const { name, categoryId, description, price, discountPercent, offerLabel, imageUrl, isVegetarian, prepTimeMinutes, stockQuantity, ingredients, allergens } = req.body;
      if (!name?.trim() || !categoryId || !price) {
        return res.status(400).json({ error: "Item name, category, and price are required." });
      }
      if (imageUrl?.trim() && !sanitizeDishImageUrl(imageUrl)) {
        return res.status(400).json({ error: "Please provide a valid image URL (http/https) or uploaded image." });
      }
      const safeImageUrl = sanitizeDishImageUrl(imageUrl) ?? "/src/assets/images/dish_butter_masala_1795067719023.jpg";
      const safeDiscount = clampDiscountPercent(Number(discountPercent || 0));
      const safeOfferLabel = offerLabel?.trim().slice(0, 48) || null;
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
      const [created] = await db.insert(foodItems).values({
        restaurantId: restaurant.id,
        categoryId: Number(categoryId),
        slug,
        name: name.trim(),
        description: description?.trim() || "Freshly prepared signature dish.",
        price: Number(price).toFixed(2),
        discountPercent: safeDiscount,
        offerLabel: safeOfferLabel,
        imageUrl: safeImageUrl,
        isAvailable: true,
        isVegetarian: Boolean(isVegetarian),
        prepTimeMinutes: Number(prepTimeMinutes || 15),
        stockQuantity: Number(stockQuantity ?? 40),
        ingredients: ingredients || ["Fresh Chef Ingredients"],
        allergens: allergens || []
      }).returning();
      await db.insert(foodCustomizations).values([
        { foodItemId: created.id, groupName: "Portion", optionName: "Half", priceDelta: "0.00", isDefault: true, isRequired: true },
        { foodItemId: created.id, groupName: "Portion", optionName: "Full", priceDelta: "5.50", isDefault: false, isRequired: true }
      ]);
      await db.insert(addons).values([
        { foodItemId: created.id, name: "Add Cheese", price: "2.00", isAvailable: true },
        { foodItemId: created.id, name: "Add Extra Sauce", price: "1.50", isAvailable: true }
      ]);
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "CREATE_MENU_ITEM", "food_item", created.id, {
        name: created.name,
        discountPercent: created.discountPercent,
        offerLabel: created.offerLabel
      });
      res.status(201).json({ item: created });
    } catch (err) {
      console.error("Create menu item error:", err);
      res.status(500).json({ error: "Failed to create menu item" });
    }
  });
  app.patch("/api/admin/menu/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { name, price, discountPercent, offerLabel, isAvailable, stockQuantity, description, imageUrl } = req.body;
      let nextImageUrl;
      if (imageUrl !== void 0) {
        const sanitized = sanitizeDishImageUrl(imageUrl);
        if (!sanitized) {
          return res.status(400).json({ error: "Please provide a valid image URL (http/https) or uploaded image." });
        }
        nextImageUrl = sanitized;
      }
      const nextOfferLabel = offerLabel !== void 0 ? offerLabel?.trim().slice(0, 48) || null : void 0;
      const [updated] = await db.update(foodItems).set({
        name: name ?? void 0,
        price: price !== void 0 ? Number(price).toFixed(2) : void 0,
        discountPercent: discountPercent !== void 0 ? clampDiscountPercent(Number(discountPercent)) : void 0,
        offerLabel: nextOfferLabel,
        isAvailable: isAvailable !== void 0 ? Boolean(isAvailable) : void 0,
        stockQuantity: stockQuantity !== void 0 ? Number(stockQuantity) : void 0,
        description: description ?? void 0,
        imageUrl: nextImageUrl
      }).where(eq4(foodItems.id, id)).returning();
      if (!updated) return res.status(404).json({ error: "Menu item not found" });
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "UPDATE_MENU_ITEM", "food_item", id, {
        name: updated.name,
        isAvailable: updated.isAvailable,
        discountPercent: updated.discountPercent,
        offerLabel: updated.offerLabel
      });
      res.json({ item: updated });
    } catch (err) {
      console.error("Update menu item error:", err);
      res.status(500).json({ error: "Failed to update menu item" });
    }
  });
  app.delete("/api/admin/menu/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(foodItems).where(eq4(foodItems.id, id));
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "DELETE_MENU_ITEM", "food_item", id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("Delete menu item error:", err);
      res.status(500).json({ error: "Failed to delete menu item" });
    }
  });
  app.get("/api/admin/staff", requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const members = await db.select().from(staff).orderBy(staff.id);
      res.json({ staff: members });
    } catch (err) {
      console.error("List staff error:", err);
      res.status(500).json({ error: "Failed to load staff" });
    }
  });
  app.post("/api/admin/staff", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const { name, email, phone, role, assignedZone, password } = req.body;
      if (!name?.trim() || !email?.trim() || !role) {
        return res.status(400).json({ error: "Name, email, and role are required." });
      }
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const normEmail = email.trim().toLowerCase();
      const passHash = await bcrypt2.hash(password || "SaffronDemo2026!", 10);
      let [user] = await db.select().from(users).where(eq4(users.email, normEmail)).limit(1);
      if (!user) {
        [user] = await db.insert(users).values({
          uid: `staff-${crypto2.randomUUID()}`,
          email: normEmail,
          name: name.trim(),
          phone: phone?.trim() || null,
          passwordHash: passHash,
          roleName: role
        }).returning();
      } else {
        await db.update(users).set({ roleName: role }).where(eq4(users.id, user.id));
      }
      const [created] = await db.insert(staff).values({
        userId: user.id,
        restaurantId: restaurant.id,
        name: name.trim(),
        email: normEmail,
        phone: phone?.trim() || null,
        role,
        assignedZone: assignedZone || "Main Dining"
      }).returning();
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "ADD_STAFF", "staff", created.id, { email: normEmail, role });
      res.status(201).json({ member: created });
    } catch (err) {
      console.error("Add staff error:", err);
      res.status(500).json({ error: "Failed to add staff member" });
    }
  });
  app.patch("/api/admin/staff/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { role, shiftStatus, assignedZone } = req.body;
      const [updated] = await db.update(staff).set({
        role: role ?? void 0,
        shiftStatus: shiftStatus ?? void 0,
        assignedZone: assignedZone ?? void 0
      }).where(eq4(staff.id, id)).returning();
      if (!updated) return res.status(404).json({ error: "Staff member not found" });
      if (role && updated.userId) {
        await db.update(users).set({ roleName: role }).where(eq4(users.id, updated.userId));
      }
      res.json({ member: updated });
    } catch (err) {
      console.error("Update staff error:", err);
      res.status(500).json({ error: "Failed to update staff" });
    }
  });
  app.delete("/api/admin/staff/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(staff).where(eq4(staff.id, id));
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "DELETE_STAFF", "staff", id);
      res.json({ deleted: true });
    } catch (err) {
      console.error("Delete staff error:", err);
      res.status(500).json({ error: "Failed to delete staff" });
    }
  });
  app.get("/api/admin/customers", requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
    try {
      const rows = await db.select().from(customers).orderBy(desc2(customers.totalPoints));
      res.json({
        customers: rows.map((c) => ({ ...c, lifetimeSpend: Number(c.lifetimeSpend) }))
      });
    } catch (err) {
      console.error("Admin customers error:", err);
      res.status(500).json({ error: "Failed to load customers" });
    }
  });
  app.post("/api/admin/promotions", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const { code, title, description, discountType, discountValue, minOrderAmount } = req.body;
      const normalizedCode = code?.trim().toUpperCase();
      if (!normalizedCode || !title?.trim() || !discountValue || Number(discountValue) <= 0) {
        return res.status(400).json({ error: "Promo code, title, and a positive discount value are required." });
      }
      const [existing] = await db.select().from(promotions).where(eq4(promotions.code, normalizedCode)).limit(1);
      if (existing) {
        return res.status(400).json({ error: `Promo code ${normalizedCode} already exists.` });
      }
      const [created] = await db.insert(promotions).values({
        code: normalizedCode,
        title: title.trim(),
        description: description?.trim() || title.trim(),
        discountType: discountType || "percent",
        discountValue: Number(discountValue).toFixed(2),
        minOrderAmount: Number(minOrderAmount || 0).toFixed(2),
        isActive: true
      }).returning();
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "CREATE_PROMOTION", "promotion", created.id, {
        code: created.code
      });
      res.status(201).json({ promotion: created });
    } catch (err) {
      console.error("Create promo error:", err);
      res.status(500).json({ error: "Failed to create promotion" });
    }
  });
  app.delete("/api/admin/promotions/:id", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid promotion id" });
      }
      const [removed] = await db.delete(promotions).where(eq4(promotions.id, id)).returning();
      if (!removed) {
        return res.status(404).json({ error: "Promotion not found" });
      }
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "DELETE_PROMOTION", "promotion", id, {
        code: removed.code
      });
      res.json({ deleted: true, id: removed.id });
    } catch (err) {
      console.error("Delete promo error:", err);
      res.status(500).json({ error: "Failed to delete promotion" });
    }
  });
  app.patch("/api/admin/settings", requireAuth, requireRole(ADMIN_ROLES), async (req, res) => {
    try {
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const {
        name,
        address,
        phone,
        email,
        openingHours,
        currency,
        currencySymbol,
        taxRatePercent,
        serviceChargePercent,
        baseDeliveryFee,
        freeDeliveryThreshold,
        pointsPerDollar,
        pointValueInCents,
        minRedeemPoints,
        maxRedeemPercent,
        announcementText,
        autoAcceptOrders,
        heroSlides
      } = req.body;
      const validationError = validateBoundedNumber(pointsPerDollar, 0, 1e4, "Points per \u09F31 must be between 0 and 10,000.") ?? validateBoundedNumber(pointValueInCents, 1, 1e3, "Point value (poisha) must be between 1 and 1,000.") ?? validateBoundedNumber(minRedeemPoints, 1, 1e5, "Minimum redeem points must be at least 1.") ?? validateBoundedNumber(maxRedeemPercent, 0, 100, "Max redeem percent must be between 0 and 100.");
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }
      let nextHeroSlides;
      if (heroSlides !== void 0) {
        const allItems = await db.select({ id: foodItems.id }).from(foodItems);
        const validFoodIds = new Set(allItems.map((i) => i.id));
        const cleanedSlides = sanitizeHeroSlides(heroSlides, validFoodIds);
        if (Array.isArray(heroSlides) && heroSlides.length > 0 && cleanedSlides.length === 0) {
          return res.status(400).json({ error: "Each showcase slide needs a headline." });
        }
        nextHeroSlides = cleanedSlides;
      }
      const restaurantUpdates = {};
      if (typeof name === "string" && name.trim()) restaurantUpdates.name = name.trim();
      if (typeof address === "string" && address.trim()) restaurantUpdates.address = address.trim();
      if (typeof phone === "string" && phone.trim()) restaurantUpdates.phone = phone.trim();
      if (typeof email === "string" && email.trim()) restaurantUpdates.email = email.trim();
      if (typeof openingHours === "string" && openingHours.trim()) restaurantUpdates.openingHours = openingHours.trim();
      if (typeof currency === "string" && currency.trim()) {
        restaurantUpdates.currency = resolveCurrencyCode(currency);
      }
      if (typeof currencySymbol === "string" && currencySymbol.trim()) {
        restaurantUpdates.currencySymbol = resolveCurrencySymbol(currencySymbol);
      }
      if (Object.keys(restaurantUpdates).length > 0) {
        await db.update(restaurants).set(restaurantUpdates).where(eq4(restaurants.id, restaurant.id));
      }
      const [updatedSettings] = await db.update(restaurantSettings).set({
        taxRatePercent: taxRatePercent !== void 0 ? Number(taxRatePercent).toFixed(2) : void 0,
        serviceChargePercent: serviceChargePercent !== void 0 ? Number(serviceChargePercent).toFixed(2) : void 0,
        baseDeliveryFee: baseDeliveryFee !== void 0 ? Number(baseDeliveryFee).toFixed(2) : void 0,
        freeDeliveryThreshold: freeDeliveryThreshold !== void 0 ? Number(freeDeliveryThreshold).toFixed(2) : void 0,
        heroSlides: nextHeroSlides,
        pointsPerDollar: pointsPerDollar !== void 0 ? Math.round(Number(pointsPerDollar)) : void 0,
        pointValueInCents: pointValueInCents !== void 0 ? Math.round(Number(pointValueInCents)) : void 0,
        minRedeemPoints: minRedeemPoints !== void 0 ? Math.round(Number(minRedeemPoints)) : void 0,
        maxRedeemPercent: maxRedeemPercent !== void 0 ? Math.round(Number(maxRedeemPercent)) : void 0,
        announcementText: typeof announcementText === "string" ? announcementText : void 0,
        autoAcceptOrders: typeof autoAcceptOrders === "boolean" ? autoAcceptOrders : void 0,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq4(restaurantSettings.restaurantId, restaurant.id)).returning();
      await writeAuditLog(req.authUser.email, req.authUser.roleName, "UPDATE_SETTINGS", "restaurant_settings", restaurant.id, {
        pointsPerDollar: updatedSettings.pointsPerDollar,
        pointValueInCents: updatedSettings.pointValueInCents,
        minRedeemPoints: updatedSettings.minRedeemPoints,
        maxRedeemPercent: updatedSettings.maxRedeemPercent,
        heroSlidesCount: nextHeroSlides?.length
      });
      res.json({ settings: updatedSettings });
    } catch (err) {
      console.error("Update settings error:", err);
      res.status(500).json({ error: "Failed to update restaurant settings" });
    }
  });
  app.get("/api/admin/analytics", requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
    try {
      const [allOrders, allItems, allTables, allCustomers, allStaff, allOrderItems, allPayments, recentLogs] = await Promise.all([
        db.select().from(orders).orderBy(desc2(orders.createdAt)).limit(500),
        db.select().from(foodItems),
        db.select().from(restaurantTables),
        db.select().from(customers),
        db.select().from(staff),
        db.select().from(orderItems),
        db.select().from(payments),
        db.select().from(auditLogs).orderBy(desc2(auditLogs.createdAt)).limit(25)
      ]);
      const hydratedOrders = await hydrateOrders(allOrders);
      const validOrders = allOrders.filter((o) => o.status !== "rejected" && o.status !== "cancelled");
      const totalSales = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
      const startOfToday = /* @__PURE__ */ new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const todaySales = validOrders.filter((o) => o.createdAt >= startOfToday).reduce((s, o) => s + Number(o.totalAmount), 0);
      const activeStatuses = /* @__PURE__ */ new Set([
        "order_placed",
        "order_confirmed",
        "accepted_by_kitchen",
        "prep_started",
        "being_prepared",
        "food_ready",
        "ready_for_handoff"
      ]);
      const activeOrders = allOrders.filter((o) => activeStatuses.has(o.status)).length;
      const completedOrders = allOrders.filter((o) => o.status === "completed" || o.status === "delivered_served").length;
      const pendingOrders = allOrders.filter((o) => o.status === "order_placed").length;
      const itemSalesMap = /* @__PURE__ */ new Map();
      for (const fi of allItems) {
        itemSalesMap.set(fi.name, { name: fi.name, quantity: 0, revenue: 0 });
      }
      for (const oi of allOrderItems) {
        const entry = itemSalesMap.get(oi.foodName) || { name: oi.foodName, quantity: 0, revenue: 0 };
        entry.quantity += oi.quantity;
        entry.revenue += Number(oi.totalPrice);
        itemSalesMap.set(oi.foodName, entry);
      }
      const sortedItemSales = Array.from(itemSalesMap.values()).sort((a, b) => b.quantity - a.quantity);
      const dailyMap = /* @__PURE__ */ new Map();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 864e5);
        const key = d.toISOString().slice(0, 10);
        dailyMap.set(key, { date: key, revenue: 0, orders: 0 });
      }
      for (const o of validOrders) {
        const key = o.createdAt.toISOString().slice(0, 10);
        const bucket = dailyMap.get(key);
        if (bucket) {
          bucket.revenue += Number(o.totalAmount);
          bucket.orders += 1;
        }
      }
      const payMap = /* @__PURE__ */ new Map();
      for (const p of allPayments) {
        const entry = payMap.get(p.method) || { method: p.method, count: 0, amount: 0 };
        entry.count += 1;
        entry.amount += Number(p.amount);
        payMap.set(p.method, entry);
      }
      const prepTimes = allOrders.filter((o) => o.kitchenStartedAt && o.readyAt).map((o) => (o.readyAt.getTime() - o.kitchenStartedAt.getTime()) / 6e4);
      const avgPrepMinutes = prepTimes.length > 0 ? Math.round(prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length) : 14;
      const completionTimes = allOrders.filter((o) => o.completedAt).map((o) => (o.completedAt.getTime() - o.createdAt.getTime()) / 6e4);
      const avgCompletionMinutes = completionTimes.length > 0 ? Math.round(completionTimes.reduce((a, b) => a + b, 0) / completionTimes.length) : 22;
      res.json({
        summary: {
          totalSales: Math.round(totalSales * 100) / 100,
          todaySales: Math.round(todaySales * 100) / 100,
          totalOrders: allOrders.length,
          activeOrders,
          completedOrders,
          pendingOrders,
          totalCustomers: allCustomers.length,
          totalTables: allTables.length,
          availableTables: allTables.filter((t) => t.status === "available").length,
          occupiedTables: allTables.filter((t) => t.status !== "available").length,
          avgPrepMinutes,
          avgCompletionMinutes,
          bestSellingItems: sortedItemSales.slice(0, 5),
          leastSellingItems: [...sortedItemSales].reverse().slice(0, 5),
          lowStockItems: allItems.filter((i) => i.stockQuantity <= 15).map((i) => ({ id: i.id, name: i.name, stockQuantity: i.stockQuantity })),
          dailySales: Array.from(dailyMap.values()),
          paymentBreakdown: Array.from(payMap.values()),
          staffPerformance: allStaff.map((s) => ({
            name: s.name,
            role: s.role,
            ordersHandled: s.ordersHandled,
            avgServeMinutes: s.avgServeMinutes
          }))
        },
        orders: hydratedOrders,
        auditLogs: recentLogs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))
      });
    } catch (err) {
      console.error("Analytics error:", err);
      res.status(500).json({ error: "Failed to generate analytics report" });
    }
  });
  app.get("/api/notifications", optionalAuth, async (_req, res) => {
    try {
      const list = await db.select().from(notifications).orderBy(desc2(notifications.createdAt)).limit(20);
      res.json({ notifications: list });
    } catch (err) {
      console.error("Notifications error:", err);
      res.status(500).json({ error: "Failed to load notifications" });
    }
  });
  app.post("/api/contact", rateLimit(10, 6e4), async (req, res) => {
    try {
      const { name, email, subject, message } = req.body;
      if (!name?.trim() || !email?.trim() || !message?.trim()) {
        return res.status(400).json({ error: "Name, email, and message are required." });
      }
      await db.insert(notifications).values({
        targetRole: "admin",
        title: `Contact Inquiry \xB7 ${subject || "General"}`,
        message: `${name.trim()} (${email.trim()}): ${message.trim()}`,
        channel: "in_app"
      });
      res.status(201).json({ received: true });
    } catch (err) {
      console.error("Contact error:", err);
      res.status(500).json({ error: "Failed to send message" });
    }
  });
  app.use((err, _req, res, _next) => {
    console.error("Unhandled API error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Internal server error"
      });
    }
  });
  return app;
}
export {
  createApiApp
};
