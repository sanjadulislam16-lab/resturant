import { sql } from 'drizzle-orm';
import { db } from './index.ts';

export const EXPECTED_PUBLIC_TABLES = [
  'roles',
  'permissions',
  'users',
  'restaurants',
  'restaurant_settings',
  'restaurant_tables',
  'qr_codes',
  'food_categories',
  'food_items',
  'food_customizations',
  'addons',
  'customers',
  'customer_addresses',
  'staff',
  'orders',
  'order_items',
  'order_status_history',
  'payments',
  'invoices',
  'loyalty_points',
  'rewards',
  'reviews',
  'waiter_requests',
  'delivery_assignments',
  'notifications',
  'promotions',
  'audit_logs',
] as const;

export async function ensurePostgresSchemaTables(): Promise<void> {
  const existing = await db.execute(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `);

  const existingSet = new Set(
    (existing.rows as Array<{ table_name: string }>).map((r) => r.table_name)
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
      "currency" text DEFAULT 'USD' NOT NULL,
      "currency_symbol" text DEFAULT '$' NOT NULL,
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
