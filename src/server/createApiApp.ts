import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { and, desc, eq, sql } from 'drizzle-orm';
import express from 'express';
import { createPool, db } from '../db/index.ts';
import { resolveDbTarget } from '../utils/dbUrl.ts';
import {
  addons,
  auditLogs,
  customerAddresses,
  customers,
  deliveryAssignments,
  foodCustomizations,
  foodItems,
  invoices,
  loyaltyPoints,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  promotions,
  qrCodes,
  restaurantSettings,
  restaurantTables,
  restaurants,
  reviews,
  rewards,
  staff,
  users,
  waiterRequests,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import {
  getOrCreateFirebaseUser,
  optionalAuth,
  rateLimit,
  requireAuth,
  requireRole,
  signSessionToken,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  getFullMenuPayload,
  getHydratedOrderById,
  getHydratedTables,
  hydrateOrders,
  verifyServerPaymentGateway,
  writeAuditLog,
} from './orderHelpers.ts';
import {
  calculateItemLineTotal,
  calculateItemUnitPrice,
  calculateOrderTotals,
  calculatePromoDiscount,
  clampDiscountPercent,
  computeLoyaltyTier,
  recalculateOrderBillingDiscount,
  type OrderStageKey,
  type OrderType,
} from '../utils/orderMath.ts';
import { calculateMilestoneDiscountAmount } from '../utils/loyaltyMath.ts';
import { normalizeServerlessApiUrl } from '../utils/apiUrl.ts';
import { sanitizeDishImageUrl } from '../utils/imageUpload.ts';
import { sanitizeHeroSlides } from '../utils/heroSlides.ts';
import { resolvePublicAppOrigin } from '../utils/qrUrl.ts';
import { DEFAULT_CURRENCY_SYMBOL, resolveCurrencyCode, resolveCurrencySymbol } from '../utils/currency.ts';

const OPS_ROLES = ['super_admin', 'owner', 'manager', 'kitchen', 'waiter', 'delivery'];
const ADMIN_ROLES = ['super_admin', 'owner', 'manager'];

function buildAuthSessionResponse(user: {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  roleName: string;
}) {
  const token = signSessionToken({
    id: user.id,
    uid: user.uid,
    email: user.email,
    name: user.name,
    roleName: user.roleName,
    phone: user.phone,
  });
  return {
    token,
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      name: user.name,
      phone: user.phone,
      roleName: user.roleName,
    },
  };
}

function serializeWaiterRequest(r: typeof waiterRequests.$inferSelect) {
  return {
    ...r,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
  };
}

function validateBoundedNumber(value: unknown, min: number, max: number, errorMessage: string): string | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return errorMessage;
  }
  return null;
}

export interface ApiAppOptions {
  onBroadcast?: (event: string, payload: unknown) => void;
}

export function createApiApp(options?: ApiAppOptions) {
  const app = express();

  // Normalize serverless proxy paths (Netlify /.netlify/functions/api/* & Vercel /api/index?__path=*)
  app.use((req, _res, next) => {
    req.url = normalizeServerlessApiUrl(req.url);
    const preParsedReq = req as { body?: unknown; _body?: boolean; readableEnded?: boolean };
    if (preParsedReq.body !== undefined && preParsedReq.readableEnded && !preParsedReq._body) {
      preParsedReq._body = true;
    }
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: options?.onBroadcast ? 'realtime-ws' : 'serverless',
      publicOrigin: resolvePublicAppOrigin(process.env),
    });
  });

  app.get('/api/supabase-status', async (_req, res) => {
    const target = resolveDbTarget(process.env);
    const detectedEnvKeys = [
      'DATABASE_URL',
      'SUPABASE_DB_URL',
      'POSTGRES_URL',
      'POSTGRESQL_URL',
      'SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SQL_HOST',
    ].filter((key) => Boolean(process.env[key]?.trim()));

    try {
      const pool = createPool();
      const info = await pool.query<{ database: string; version: string }>(
        'select current_database() as database, version() as version'
      );
      const tablesResult = await pool.query<{ table_name: string }>(
        "select table_name from information_schema.tables where table_schema = 'public' order by table_name"
      );
      return res.json({
        connected: true,
        mode: target.mode === 'connection_string' ? 'supabase' : 'cloudsql',
        detectedEnvKeys,
        database: info.rows[0]?.database ?? null,
        serverVersion: info.rows[0]?.version?.split(' ').slice(0, 2).join(' ') ?? null,
        tables: tablesResult.rows.map((r) => r.table_name),
      });
    } catch (error) {
      return res.status(503).json({
        connected: false,
        mode: target.mode === 'connection_string' ? 'supabase' : 'params',
        detectedEnvKeys,
        warning: target.warning || target.error || null,
        error: error instanceof Error ? error.message : String(error),
        database: null,
        tables: [],
      });
    }
  });

  const broadcast = options?.onBroadcast ?? (() => {});

  // Ensure DB has seed data on API requests without startup probes
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureDatabaseSeeded();
      next();
    } catch (err) {
      console.error('Database initialization failed:', err);
      const target = resolveDbTarget(process.env);
      const hasAnyDbConfig =
        Boolean(target.connectionString) || Boolean(process.env.SQL_HOST?.trim());
      const message = !hasAnyDbConfig
        ? 'Database connection is not configured. Add DATABASE_URL in Vercel Environment Variables and redeploy.'
        : target.error || (err instanceof Error ? err.message : 'Database service temporarily unavailable');
      res.status(503).json({ error: message });
    }
  });

  // =========================================================================
  // PUBLIC BOOTSTRAP & MENU & QR ROUTES
  // =========================================================================

  app.get('/api/bootstrap', async (_req, res) => {
    try {
      const payload = await getFullMenuPayload();
      if (!payload) return res.status(404).json({ error: 'Restaurant not configured' });
      const activePromos = await db.select().from(promotions).where(eq(promotions.isActive, true));
      const activeRewards = await db.select().from(rewards).where(eq(rewards.isActive, true));
      res.json({
        ...payload,
        publicOrigin: resolvePublicAppOrigin(process.env),
        promotions: activePromos.map((p) => ({
          ...p,
          discountValue: Number(p.discountValue),
          minOrderAmount: Number(p.minOrderAmount),
        })),
        rewards: activeRewards.map((r) => ({
          ...r,
          discountValue: Number(r.discountValue),
          minOrderAmount: Number(r.minOrderAmount),
        })),
      });
    } catch (err) {
      console.error('Bootstrap error:', err);
      res.status(500).json({ error: 'Failed to load restaurant catalog' });
    }
  });

  app.get('/api/qr/:tableNumber', async (req, res) => {
    try {
      const tableNum = String(req.params.tableNumber).trim().toUpperCase();
      const [table] = await db
        .select()
        .from(restaurantTables)
        .where(eq(restaurantTables.tableNumber, tableNum))
        .limit(1);

      if (!table) {
        return res.status(404).json({ error: `Table ${tableNum} was not found in this restaurant.` });
      }

      await db
        .update(qrCodes)
        .set({ scansCount: sql`${qrCodes.scansCount} + 1` })
        .where(eq(qrCodes.tableId, table.id));

      res.json({ table });
    } catch (err) {
      console.error('QR scan error:', err);
      res.status(500).json({ error: 'Failed to verify table QR code' });
    }
  });

  // =========================================================================
  // AUTHENTICATION ROUTES (Email/Password + Firebase Google Sign-In Sync)
  // =========================================================================

  app.post('/api/auth/register', rateLimit(20, 60000), async (req, res) => {
    try {
      const { name, email, phone, password, referralCode } = req.body as {
        name?: string;
        email?: string;
        phone?: string;
        password?: string;
        referralCode?: string;
      };
      if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
        return res.status(400).json({ error: 'Name, valid email, and password (min 6 characters) are required.' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const uid = `local-${crypto.randomUUID()}`;
      const [user] = await db
        .insert(users)
        .values({
          uid,
          email: normalizedEmail,
          name: name.trim(),
          phone: phone?.trim() || null,
          passwordHash,
          roleName: 'customer',
        })
        .returning();

      let welcomePoints = 150;
      if (referralCode?.trim()) {
        const [referrer] = await db
          .select()
          .from(customers)
          .where(eq(customers.referralCode, referralCode.trim().toUpperCase()))
          .limit(1);
        if (referrer) {
          welcomePoints += 200;
          await db
            .update(customers)
            .set({ totalPoints: referrer.totalPoints + 250 })
            .where(eq(customers.id, referrer.id));
          await db.insert(loyaltyPoints).values({
            customerId: referrer.id,
            pointsDelta: 250,
            type: 'referral_bonus',
            description: `Referral bonus for inviting ${name.trim()}`,
          });
        }
      }

      const [customer] = await db
        .insert(customers)
        .values({
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || '+10000000000',
          referralCode: `SE-${user.id}${Math.floor(100 + Math.random() * 900)}`,
          referredBy: referralCode?.trim().toUpperCase() || null,
          membershipTier: 'Bronze',
          totalPoints: welcomePoints,
        })
        .returning();

      await db.insert(loyaltyPoints).values({
        customerId: customer.id,
        pointsDelta: welcomePoints,
        type: 'earned',
        description: referralCode ? 'Welcome + Referral Bonus' : 'Welcome Loyalty Bonus',
      });

      res.status(201).json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed' });
    }
  });

  app.post('/api/auth/login', rateLimit(30, 60000), async (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email?.trim() || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const normalizedEmail = email.trim().toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
      if (!user || !user.passwordHash) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const match = await bcrypt.compare(password, user.passwordHash);
      if (!match) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (!user.isActive) {
        return res.status(403).json({ error: 'This account has been deactivated.' });
      }
      res.json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.authUser) return res.status(401).json({ error: 'Unauthorized' });
      const user = await getOrCreateFirebaseUser(req.authUser.uid, req.authUser.email, req.authUser.name);
      res.json(buildAuthSessionResponse(user));
    } catch (err) {
      console.error('Firebase sync error:', err);
      res.status(500).json({ error: 'Failed to sync user profile' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.authUser });
  });

  // =========================================================================
  // ORDER CREATION, TRACKING, PAYMENT, & REVIEW ROUTES
  // =========================================================================

  app.post('/api/orders', rateLimit(25, 60000), optionalAuth, async (req: AuthRequest, res) => {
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
        items,
      } = req.body as {
        orderType: OrderType;
        tableNumber?: string;
        customerName: string;
        customerPhone: string;
        customerEmail?: string;
        deliveryAddress?: string;
        deliveryZone?: string;
        deliveryNotes?: string;
        paymentMethod: string;
        paymentPayload?: { reference?: string; cardLast4?: string; walletNumber?: string };
        promoCode?: string;
        redeemPoints?: number;
        applyMilestoneDiscount?: boolean;
        manualDiscountPercent?: number;
        manualDiscountLabel?: string;
        tipAmount?: number;
        splitCount?: number;
        specialInstructions?: string;
        items: Array<{
          foodItemId: number;
          quantity: number;
          selectedCustomizations: Array<{ group: string; option: string }>;
          selectedAddons: Array<{ name: string }>;
          spiceLevel?: string;
          specialInstructions?: string;
        }>;
      };

      if (!customerName?.trim() || !customerPhone?.trim() || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Customer name, phone number, and at least one menu item are required.' });
      }
      if (!['dine_in', 'takeaway', 'delivery'].includes(orderType)) {
        return res.status(400).json({ error: 'Invalid order type.' });
      }
      if (orderType === 'delivery' && !deliveryAddress?.trim()) {
        return res.status(400).json({ error: 'Delivery address is required for delivery orders.' });
      }

      const [restaurant] = await db.select().from(restaurants).limit(1);
      const [settings] = await db
        .select()
        .from(restaurantSettings)
        .where(eq(restaurantSettings.restaurantId, restaurant.id))
        .limit(1);

      // Verify table if dine_in
      let verifiedTable: typeof restaurantTables.$inferSelect | null = null;
      if (orderType === 'dine_in') {
        if (!tableNumber?.trim()) {
          return res.status(400).json({ error: 'Please select or scan a valid table number for dine-in orders.' });
        }
        const [tbl] = await db
          .select()
          .from(restaurantTables)
          .where(eq(restaurantTables.tableNumber, tableNumber.trim().toUpperCase()))
          .limit(1);
        if (!tbl) {
          return res.status(404).json({ error: `Table ${tableNumber} does not exist.` });
        }
        verifiedTable = tbl;
      }

      // Compute authoritative server-side item prices from DB
      const allMenuItems = await db.select().from(foodItems);
      const allCustomizations = await db.select().from(foodCustomizations);
      const allAddons = await db.select().from(addons);
      const itemMap = new Map(allMenuItems.map((m) => [m.id, m]));

      let itemsSubtotal = 0;
      let maxPrepMinutes = 12;
      const verifiedLineItems: Array<{
        foodItemId: number;
        foodName: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
        selectedCustomizations: Array<{ group: string; option: string; priceDelta: number }>;
        selectedAddons: Array<{ name: string; price: number }>;
        spiceLevel: string;
        specialInstructions?: string;
      }> = [];

      for (const reqItem of items) {
        const dbItem = itemMap.get(reqItem.foodItemId);
        if (!dbItem || !dbItem.isAvailable) {
          return res.status(400).json({ error: `Item #${reqItem.foodItemId} is currently unavailable.` });
        }
        const qty = Math.max(1, Math.min(25, Math.floor(reqItem.quantity || 1)));

        const itemCustomizations = allCustomizations.filter((c) => c.foodItemId === dbItem.id);
        const resolvedCustomizations: Array<{ group: string; option: string; priceDelta: number }> = [];
        for (const sc of reqItem.selectedCustomizations || []) {
          const match = itemCustomizations.find(
            (c) => c.groupName === sc.group && c.optionName === sc.option
          );
          if (match) {
            resolvedCustomizations.push({
              group: match.groupName,
              option: match.optionName,
              priceDelta: Number(match.priceDelta),
            });
          }
        }

        const itemAddons = allAddons.filter((a) => a.foodItemId === dbItem.id && a.isAvailable);
        const resolvedAddons: Array<{ name: string; price: number }> = [];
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
          spiceLevel: reqItem.spiceLevel || 'Medium',
          specialInstructions: reqItem.specialInstructions?.trim() || undefined,
        });
      }

      // Promo validation
      let promoDiscount = 0;
      let appliedPromoCode: string | null = null;
      if (promoCode?.trim()) {
        const normalizedCode = promoCode.trim().toUpperCase();
        const [promo] = await db
          .select()
          .from(promotions)
          .where(and(eq(promotions.code, normalizedCode), eq(promotions.isActive, true)))
          .limit(1);
        if (promo && itemsSubtotal >= Number(promo.minOrderAmount)) {
          appliedPromoCode = promo.code;
          promoDiscount = calculatePromoDiscount(itemsSubtotal, {
            discountType: promo.discountType,
            discountValue: Number(promo.discountValue),
            minOrderAmount: Number(promo.minOrderAmount),
          });
        } else {
          // Check rewards vouchers
          const [voucher] = await db
            .select()
            .from(rewards)
            .where(and(eq(rewards.voucherCode, normalizedCode), eq(rewards.isActive, true)))
            .limit(1);
          if (voucher && itemsSubtotal >= Number(voucher.minOrderAmount)) {
            appliedPromoCode = voucher.voucherCode;
            promoDiscount = calculatePromoDiscount(itemsSubtotal, {
              discountType: voucher.discountType,
              discountValue: Number(voucher.discountValue),
              minOrderAmount: Number(voucher.minOrderAmount),
            });
          }
        }
      }

      // Resolve or create customer profile (prioritize signed-in userId/email so Gmail & email purchases always accrue points)
      let customerRecord: typeof customers.$inferSelect | null = null;
      const normalizedOrderEmail = (customerEmail?.trim() || req.authUser?.email || '').toLowerCase();

      if (req.authUser) {
        const [foundByUser] = await db
          .select()
          .from(customers)
          .where(eq(customers.userId, req.authUser.id))
          .limit(1);
        if (foundByUser) {
          customerRecord = foundByUser;
        } else if (req.authUser.email) {
          const [foundByAuthEmail] = await db
            .select()
            .from(customers)
            .where(eq(customers.email, req.authUser.email.toLowerCase()))
            .limit(1);
          if (foundByAuthEmail) {
            const [linked] = await db
              .update(customers)
              .set({ userId: req.authUser.id })
              .where(eq(customers.id, foundByAuthEmail.id))
              .returning();
            customerRecord = linked;
          }
        }
      }

      if (!customerRecord && normalizedOrderEmail) {
        const [byEmail] = await db
          .select()
          .from(customers)
          .where(eq(customers.email, normalizedOrderEmail))
          .limit(1);
        if (byEmail) {
          customerRecord = byEmail;
        }
      }

      if (!customerRecord) {
        const [byPhone] = await db
          .select()
          .from(customers)
          .where(eq(customers.phone, customerPhone.trim()))
          .limit(1);
        if (byPhone) {
          customerRecord = byPhone;
        } else {
          const [createdCust] = await db
            .insert(customers)
            .values({
              userId: req.authUser?.id || null,
              name: customerName.trim(),
              email: normalizedOrderEmail || null,
              phone: customerPhone.trim(),
              referralCode: `SE-${Math.floor(100000 + Math.random() * 900000)}`,
              membershipTier: 'Bronze',
              totalPoints: 0,
            })
            .returning();
          customerRecord = createdCust;
        }
      }

      if (req.authUser && customerRecord && !customerRecord.userId) {
        const [linked] = await db
          .update(customers)
          .set({ userId: req.authUser.id, email: customerRecord.email || req.authUser.email })
          .where(eq(customers.id, customerRecord.id))
          .returning();
        customerRecord = linked;
      }

      // Loyalty milestone threshold discount + points redemption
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
        const rawDollarValue = (reqPoints * (settings?.pointValueInCents ?? 1)) / 100;
        pointsCreditDiscount = Math.min(maxDiscount, rawDollarValue);
        pointsRedeemed = Math.floor((pointsCreditDiscount * 100) / (settings?.pointValueInCents ?? 1));
      }

      const loyaltyDiscount = Math.min(itemsSubtotal, milestoneDiscount + pointsCreditDiscount);

      const isOpsCreator = Boolean(req.authUser && OPS_ROLES.includes(req.authUser.roleName));
      const appliedManualDiscountPercent = isOpsCreator
        ? clampDiscountPercent(Number(manualDiscountPercent || 0))
        : 0;
      const appliedManualDiscountLabel =
        isOpsCreator && appliedManualDiscountPercent > 0
          ? manualDiscountLabel?.trim().slice(0, 60) || null
          : null;

      // Delivery zone fee
      const zones = settings?.deliveryZones || [];
      const zoneMatch = zones.find((z) => z.name === deliveryZone);

      const totals = calculateOrderTotals({
        itemsSubtotal,
        orderType,
        taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
        serviceChargePercent: Number(settings?.serviceChargePercent ?? 5.0),
        baseDeliveryFee: Number(settings?.baseDeliveryFee ?? 4.5),
        freeDeliveryThreshold: Number(settings?.freeDeliveryThreshold ?? 45),
        deliveryZoneFee: zoneMatch?.fee,
        promoDiscount,
        manualDiscountPercent: appliedManualDiscountPercent,
        loyaltyDiscount,
        tipAmount: tipAmount || 0,
      });

      // Server-side Payment Verification
      const paymentCheck = verifyServerPaymentGateway(paymentMethod || 'cash', paymentPayload);
      if (!paymentCheck.verified) {
        return res.status(400).json({ error: 'Payment verification failed. Please choose a valid payment method.' });
      }

      const initialStatus: OrderStageKey =
        settings?.autoAcceptOrders || paymentCheck.paymentStatus === 'paid' ? 'order_confirmed' : 'order_placed';

      const orderNumber = `SE-${Math.floor(100000 + Math.random() * 899999)}`;
      const trackingToken = `trk-${crypto.randomBytes(8).toString('hex')}`;
      const pointsEarned = Math.floor(totals.taxableAmount * (settings?.pointsPerDollar ?? 10));

      const [createdOrder] = await db
        .insert(orders)
        .values({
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
          deliveryAddress: orderType === 'delivery' ? deliveryAddress?.trim() || null : null,
          deliveryZone: orderType === 'delivery' ? deliveryZone || 'Central District' : null,
          deliveryNotes: orderType === 'delivery' ? deliveryNotes?.trim() || null : null,
          status: initialStatus,
          paymentStatus: paymentCheck.paymentStatus,
          paymentMethod: paymentMethod || 'cash',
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
          estimatedPrepMinutes: maxPrepMinutes + (orderType === 'delivery' ? zoneMatch?.etaMinutes ?? 15 : 5),
          splitCount: Math.max(1, Math.min(12, Math.floor(splitCount || 1))),
          specialInstructions: specialInstructions?.trim() || null,
        })
        .returning();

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
          specialInstructions: li.specialInstructions || null,
        }))
      );

      // Decrement item stock quantities cleanly
      for (const li of verifiedLineItems) {
        await db
          .update(foodItems)
          .set({ stockQuantity: sql`GREATEST(0, ${foodItems.stockQuantity} - ${li.quantity})` })
          .where(eq(foodItems.id, li.foodItemId));
      }

      const historyInserts = [
        {
          orderId: createdOrder.id,
          status: 'order_placed',
          note:
            orderType === 'dine_in'
              ? `Order submitted from Table ${verifiedTable?.tableNumber}`
              : `${orderType === 'delivery' ? 'Delivery' : 'Takeaway'} order submitted online`,
          updatedBy: customerName.trim(),
        },
      ];
      if (initialStatus === 'order_confirmed') {
        historyInserts.push({
          orderId: createdOrder.id,
          status: 'order_confirmed',
          note:
            paymentCheck.paymentStatus === 'paid'
              ? `Payment verified (${paymentMethod.toUpperCase()} · ${paymentCheck.transactionRef})`
              : 'Auto-confirmed by restaurant settings',
          updatedBy: 'System',
        });
      }
      await db.insert(orderStatusHistory).values(historyInserts);

      // Record verified payment & invoice
      if (paymentCheck.paymentStatus === 'paid') {
        await db.insert(payments).values({
          orderId: createdOrder.id,
          transactionRef: paymentCheck.transactionRef,
          method: paymentMethod,
          amount: totals.totalAmount.toFixed(2),
          status: 'verified',
          verifiedByServer: true,
          metadata: paymentCheck.metadata,
        });
      }

      await db.insert(invoices).values({
        orderId: createdOrder.id,
        invoiceNumber: `INV-${new Date().getFullYear()}-${createdOrder.orderNumber.replace('SE-', '')}`,
        subtotal: totals.subtotal.toFixed(2),
        taxAmount: totals.taxAmount.toFixed(2),
        serviceCharge: totals.serviceCharge.toFixed(2),
        deliveryFee: totals.deliveryFee.toFixed(2),
        discountAmount: (totals.discountAmount + totals.loyaltyDiscount).toFixed(2),
        tipAmount: totals.tipAmount.toFixed(2),
        totalAmount: totals.totalAmount.toFixed(2),
      });

      // Update customer loyalty balance
      const netPointDelta = pointsEarned - pointsRedeemed;
      const newPointsTotal = Math.max(0, customerRecord.totalPoints + netPointDelta);
      await db
        .update(customers)
        .set({
          totalPoints: newPointsTotal,
          membershipTier: computeLoyaltyTier(newPointsTotal),
          lifetimeSpend: (Number(customerRecord.lifetimeSpend) + totals.totalAmount).toFixed(2),
          totalOrders: customerRecord.totalOrders + 1,
        })
        .where(eq(customers.id, customerRecord.id));

      if (pointsRedeemed > 0) {
        await db.insert(loyaltyPoints).values({
          customerId: customerRecord.id,
          orderId: createdOrder.id,
          pointsDelta: -pointsRedeemed,
          type: 'redeemed',
          description: `Redeemed on Order ${createdOrder.orderNumber}`,
        });
      }
      if (pointsEarned > 0) {
        await db.insert(loyaltyPoints).values({
          customerId: customerRecord.id,
          orderId: createdOrder.id,
          pointsDelta: pointsEarned,
          type: 'earned',
          description: `Earned from Order ${createdOrder.orderNumber}`,
        });
      }

      // Sync table status for dine-in
      if (verifiedTable) {
        const [updatedTbl] = await db
          .update(restaurantTables)
          .set({
            status: 'ordering',
            currentGuestName: customerName.trim(),
            activeOrderId: createdOrder.id,
            updatedAt: new Date(),
          })
          .where(eq(restaurantTables.id, verifiedTable.id))
          .returning();
        broadcast('table:updated', updatedTbl);
      }

      // Create delivery assignment record
      if (orderType === 'delivery') {
        await db.insert(deliveryAssignments).values({
          orderId: createdOrder.id,
          deliveryStatus: 'unassigned',
          estimatedDeliveryMinutes: zoneMatch?.etaMinutes ?? 35,
        });
      }

      await db.insert(notifications).values({
        targetRole: 'kitchen',
        orderId: createdOrder.id,
        title: `New Order · ${createdOrder.orderNumber}`,
        message: `${orderType === 'dine_in' ? `Table ${verifiedTable?.tableNumber}` : orderType.toUpperCase()} — ${verifiedLineItems.length} items (${resolveCurrencySymbol(restaurant.currencySymbol)}${totals.totalAmount.toFixed(2)})`,
        channel: 'in_app',
      });

      const hydratedOrder = await getHydratedOrderById(createdOrder.id);
      broadcast('order:created', hydratedOrder);
      broadcast('notification:created', {
        title: `New Order ${createdOrder.orderNumber}`,
        orderId: createdOrder.id,
      });

      res.status(201).json({ order: hydratedOrder });
    } catch (err) {
      console.error('Create order error:', err);
      res.status(500).json({ error: 'Failed to submit order. Please try again.' });
    }
  });

  // Secure Customer Live Order Tracking (Token OR OrderNumber + Phone verification)
  app.get('/api/orders/track', async (req, res) => {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.trim().toUpperCase() : '';
      const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';

      let rows: Array<typeof orders.$inferSelect> = [];
      if (token) {
        rows = await db.select().from(orders).where(eq(orders.trackingToken, token)).limit(1);
      } else if (orderNumber && phone.length >= 4) {
        const candidate = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
        if (candidate.length > 0) {
          const dbPhoneDigits = candidate[0].customerPhone.replace(/\D/g, '');
          if (dbPhoneDigits.endsWith(phone.slice(-4)) || dbPhoneDigits === phone) {
            rows = candidate;
          } else {
            return res.status(403).json({ error: 'Phone verification did not match this order.' });
          }
        }
      } else {
        return res.status(400).json({ error: 'Provide either a secure tracking link token or Order ID + last 4 digits of phone.' });
      }

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }

      const hydrated = await hydrateOrders(rows);
      res.json({ order: hydrated[0] });
    } catch (err) {
      console.error('Track order error:', err);
      res.status(500).json({ error: 'Failed to retrieve order tracking details.' });
    }
  });

  // Update Order Status (Kitchen / Staff / Admin)
  app.patch(
    '/api/orders/:id/status',
    requireAuth,
    requireRole(OPS_ROLES),
    async (req: AuthRequest, res) => {
      try {
        const orderId = Number(req.params.id);
        const { status, note, rejectionReason } = req.body as {
          status: OrderStageKey;
          note?: string;
          rejectionReason?: string;
        };

        const [existing] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
        if (!existing) return res.status(404).json({ error: 'Order not found' });

        if (status === 'rejected' && !rejectionReason?.trim()) {
          return res.status(400).json({ error: 'Please specify a rejection reason.' });
        }

        const updates: Partial<typeof orders.$inferInsert> = {
          status,
          updatedAt: new Date(),
        };
        if (status === 'rejected') updates.rejectionReason = rejectionReason?.trim();
        if (status === 'prep_started' && !existing.kitchenStartedAt) updates.kitchenStartedAt = new Date();
        if (status === 'food_ready' && !existing.readyAt) updates.readyAt = new Date();
        if (status === 'completed' && !existing.completedAt) updates.completedAt = new Date();

        await db.update(orders).set(updates).where(eq(orders.id, orderId));

        await db.insert(orderStatusHistory).values({
          orderId,
          status,
          note: note || (status === 'rejected' ? `Rejected: ${rejectionReason}` : `Updated to ${status.replace(/_/g, ' ')}`),
          updatedBy: req.authUser?.name || 'Staff',
        });

        // Sync table status if dine-in
        if (existing.tableId) {
          let nextTableStatus: string | null = null;
          if (status === 'accepted_by_kitchen' || status === 'prep_started' || status === 'being_prepared') {
            nextTableStatus = 'preparing';
          } else if (status === 'delivered_served') {
            nextTableStatus = 'food_served';
          } else if (status === 'completed') {
            nextTableStatus = existing.paymentStatus === 'paid' ? 'available' : 'payment_pending';
          }

          if (nextTableStatus) {
            const [updatedTbl] = await db
              .update(restaurantTables)
              .set({
                status: nextTableStatus,
                currentGuestName: nextTableStatus === 'available' ? null : undefined,
                activeOrderId: nextTableStatus === 'available' ? null : existing.id,
                updatedAt: new Date(),
              })
              .where(eq(restaurantTables.id, existing.tableId))
              .returning();
            if (updatedTbl) broadcast('table:updated', updatedTbl);
          }
        }

        // Sync delivery assignment if delivery
        if (existing.orderType === 'delivery') {
          if (status === 'ready_for_handoff') {
            await db
              .update(deliveryAssignments)
              .set({ deliveryStatus: 'out_for_delivery', dispatchedAt: new Date() })
              .where(eq(deliveryAssignments.orderId, orderId));
          } else if (status === 'delivered_served' || status === 'completed') {
            await db
              .update(deliveryAssignments)
              .set({ deliveryStatus: 'delivered', deliveredAt: new Date() })
              .where(eq(deliveryAssignments.orderId, orderId));
          }
        }

        await db.insert(notifications).values({
          targetRole: 'customer',
          orderId,
          title: `Order ${existing.orderNumber} Update`,
          message: `Your order status is now: ${status.replace(/_/g, ' ')}`,
          channel: 'in_app',
        });

        await writeAuditLog(
          req.authUser?.email || 'staff',
          req.authUser?.roleName || 'staff',
          'UPDATE_ORDER_STATUS',
          'order',
          orderId,
          { from: existing.status, to: status }
        );

        const hydrated = await getHydratedOrderById(orderId);
        if (existing.status !== status) {
          broadcast('order:stage_changed', {
            order: hydrated,
            previousStatus: existing.status,
            newStatus: status,
            updatedBy: req.authUser?.name || 'Kitchen',
            note: note || null,
          });
        } else {
          broadcast('order:updated', hydrated);
        }
        res.json({ order: hydrated });
      } catch (err) {
        console.error('Update order status error:', err);
        res.status(500).json({ error: 'Failed to update order status' });
      }
    }
  );

  // Apply Billing-Time % Discount to an Order (Staff / Admin)
  app.patch(
    '/api/orders/:id/discount',
    requireAuth,
    requireRole(OPS_ROLES),
    async (req: AuthRequest, res) => {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isInteger(orderId) || orderId <= 0) {
          return res.status(400).json({ error: 'Invalid order id' });
        }
        const { discountPercent, label } = req.body as {
          discountPercent?: number;
          label?: string | null;
        };
        const rawPct = Number(discountPercent);
        if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 90) {
          return res.status(400).json({ error: 'Discount percentage must be between 0 and 90.' });
        }

        const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
        if (!order) return res.status(404).json({ error: 'Order not found' });
        if (order.status === 'rejected' || order.status === 'cancelled') {
          return res.status(400).json({ error: 'Cannot adjust discount on a cancelled or rejected order.' });
        }

        const [settings] = await db
          .select()
          .from(restaurantSettings)
          .where(eq(restaurantSettings.restaurantId, order.restaurantId))
          .limit(1);

        const existingPayments = await db.select().from(payments).where(eq(payments.orderId, orderId));
        const alreadyPaid = existingPayments
          .filter((p) => p.status === 'verified')
          .reduce((sum, p) => sum + Number(p.amount), 0);

        const recalc = recalculateOrderBillingDiscount({
          subtotal: Number(order.subtotal),
          currentDiscountAmount: Number(order.discountAmount),
          currentManualDiscountPercent: order.manualDiscountPercent ?? 0,
          loyaltyDiscount: Number(order.loyaltyDiscount),
          orderType: order.orderType as OrderType,
          deliveryFee: Number(order.deliveryFee),
          tipAmount: Number(order.tipAmount),
          taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
          serviceChargePercent: Number(settings?.serviceChargePercent ?? 5.0),
          nextManualDiscountPercent: rawPct,
        });

        if (recalc.totalAmount < alreadyPaid - 0.01) {
          const [rest] = await db
            .select({ currencySymbol: restaurants.currencySymbol })
            .from(restaurants)
            .where(eq(restaurants.id, order.restaurantId))
            .limit(1);
          const sym = rest?.currencySymbol || DEFAULT_CURRENCY_SYMBOL;
          return res.status(400).json({
            error: `Discount reduces total (${sym}${recalc.totalAmount.toFixed(2)}) below already paid amount (${sym}${alreadyPaid.toFixed(2)}).`,
          });
        }

        const nextLabel =
          recalc.nextManualDiscountPercent > 0
            ? (label?.trim().slice(0, 60) || null)
            : null;
        const nextPaymentStatus =
          alreadyPaid >= recalc.totalAmount - 0.01 && recalc.totalAmount > 0
            ? 'paid'
            : alreadyPaid > 0
              ? 'partially_paid'
              : order.paymentStatus === 'paid' && recalc.totalAmount === 0
                ? 'paid'
                : 'pending';

        await db
          .update(orders)
          .set({
            discountAmount: recalc.discountAmount.toFixed(2),
            manualDiscountPercent: recalc.nextManualDiscountPercent,
            manualDiscountLabel: nextLabel,
            taxAmount: recalc.taxAmount.toFixed(2),
            serviceCharge: recalc.serviceCharge.toFixed(2),
            totalAmount: recalc.totalAmount.toFixed(2),
            paymentStatus: nextPaymentStatus,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, orderId));

        await db
          .update(invoices)
          .set({
            discountAmount: (recalc.discountAmount + recalc.loyaltyDiscount).toFixed(2),
            taxAmount: recalc.taxAmount.toFixed(2),
            serviceCharge: recalc.serviceCharge.toFixed(2),
            totalAmount: recalc.totalAmount.toFixed(2),
          })
          .where(eq(invoices.orderId, orderId));

        await writeAuditLog(
          req.authUser!.email,
          req.authUser!.roleName,
          'APPLY_BILLING_DISCOUNT',
          'order',
          orderId,
          {
            orderNumber: order.orderNumber,
            manualDiscountPercent: recalc.nextManualDiscountPercent,
            label: nextLabel,
            newTotal: recalc.totalAmount,
          }
        );

        const hydrated = await getHydratedOrderById(orderId);
        broadcast('order:updated', hydrated);
        res.json({ order: hydrated });
      } catch (err) {
        console.error('Billing discount error:', err);
        res.status(500).json({ error: 'Failed to apply billing discount' });
      }
    }
  );

  // Process Payment (including Split Bill payments & optional Ops billing discount)
  app.post('/api/orders/:id/pay', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);
      const { method, amount, splitIndex, tipAmount, paymentPayload, manualDiscountPercent, manualDiscountLabel } = req.body as {
        method: string;
        amount?: number;
        splitIndex?: number;
        tipAmount?: number;
        paymentPayload?: { reference?: string; cardLast4?: string; walletNumber?: string };
        manualDiscountPercent?: number;
        manualDiscountLabel?: string | null;
      };

      const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!order) return res.status(404).json({ error: 'Order not found' });

      const existingPayments = await db.select().from(payments).where(eq(payments.orderId, orderId));
      const alreadyPaid = existingPayments
        .filter((p) => p.status === 'verified')
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const newTip = tipAmount !== undefined ? Number(tipAmount) : Number(order.tipAmount);
      const isOpsPayer = Boolean(req.authUser && OPS_ROLES.includes(req.authUser.roleName));
      let nextDiscountAmount = Number(order.discountAmount);
      let nextManualPercent = order.manualDiscountPercent ?? 0;
      let nextManualLabel = order.manualDiscountLabel ?? null;
      let nextTaxAmount = Number(order.taxAmount);
      let nextServiceCharge = Number(order.serviceCharge);
      let currentTotal = Number(order.totalAmount) - Number(order.tipAmount) + newTip;

      if (isOpsPayer && manualDiscountPercent !== undefined) {
        const rawPct = Number(manualDiscountPercent);
        if (!Number.isFinite(rawPct) || rawPct < 0 || rawPct > 90) {
          return res.status(400).json({ error: 'Discount percentage must be between 0 and 90.' });
        }
        const [settings] = await db
          .select()
          .from(restaurantSettings)
          .where(eq(restaurantSettings.restaurantId, order.restaurantId))
          .limit(1);
        const recalc = recalculateOrderBillingDiscount({
          subtotal: Number(order.subtotal),
          currentDiscountAmount: Number(order.discountAmount),
          currentManualDiscountPercent: order.manualDiscountPercent ?? 0,
          loyaltyDiscount: Number(order.loyaltyDiscount),
          orderType: order.orderType as OrderType,
          deliveryFee: Number(order.deliveryFee),
          tipAmount: newTip,
          taxRatePercent: Number(settings?.taxRatePercent ?? 8.5),
          serviceChargePercent: Number(settings?.serviceChargePercent ?? 5.0),
          nextManualDiscountPercent: rawPct,
        });
        nextDiscountAmount = recalc.discountAmount;
        nextManualPercent = recalc.nextManualDiscountPercent;
        nextManualLabel =
          recalc.nextManualDiscountPercent > 0
            ? (manualDiscountLabel?.trim().slice(0, 60) || null)
            : null;
        nextTaxAmount = recalc.taxAmount;
        nextServiceCharge = recalc.serviceCharge;
        currentTotal = recalc.totalAmount;
      }

      const remainingDue = Math.max(0, Math.round((currentTotal - alreadyPaid) * 100) / 100);
      const payAmount = amount ? Math.min(remainingDue, Number(amount)) : remainingDue;

      if (payAmount <= 0) {
        return res.status(400).json({ error: 'This order is already paid in full.' });
      }

      const verification = verifyServerPaymentGateway(method, paymentPayload);
      if (!verification.verified) {
        return res.status(400).json({ error: 'Payment gateway verification failed.' });
      }

      await db.insert(payments).values({
        orderId,
        transactionRef: verification.transactionRef,
        method,
        amount: payAmount.toFixed(2),
        splitIndex: splitIndex || existingPayments.length + 1,
        status: 'verified',
        verifiedByServer: true,
        metadata: verification.metadata,
      });

      const totalPaidNow = alreadyPaid + payAmount;
      const isFullyPaid = totalPaidNow >= currentTotal - 0.01;

      await db
        .update(orders)
        .set({
          discountAmount: nextDiscountAmount.toFixed(2),
          manualDiscountPercent: nextManualPercent,
          manualDiscountLabel: nextManualLabel,
          taxAmount: nextTaxAmount.toFixed(2),
          serviceCharge: nextServiceCharge.toFixed(2),
          tipAmount: newTip.toFixed(2),
          totalAmount: currentTotal.toFixed(2),
          paymentMethod: method,
          paymentStatus: isFullyPaid ? 'paid' : 'partially_paid',
          status:
            order.status === 'order_placed' && isFullyPaid ? 'order_confirmed' : order.status,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));

      await db
        .update(invoices)
        .set({
          discountAmount: (nextDiscountAmount + Number(order.loyaltyDiscount)).toFixed(2),
          taxAmount: nextTaxAmount.toFixed(2),
          serviceCharge: nextServiceCharge.toFixed(2),
          tipAmount: newTip.toFixed(2),
          totalAmount: currentTotal.toFixed(2),
        })
        .where(eq(invoices.orderId, orderId));

      if (isFullyPaid && order.tableId) {
        const [tbl] = await db
          .update(restaurantTables)
          .set({
            status: order.status === 'completed' || order.status === 'delivered_served' ? 'completed' : 'food_served',
            updatedAt: new Date(),
          })
          .where(eq(restaurantTables.id, order.tableId))
          .returning();
        if (tbl) broadcast('table:updated', tbl);
      }

      const hydrated = await getHydratedOrderById(orderId);
      broadcast('order:updated', hydrated);
      res.json({ order: hydrated });
    } catch (err) {
      console.error('Order payment error:', err);
      res.status(500).json({ error: 'Payment processing failed' });
    }
  });

  // Submit Review
  app.post('/api/orders/:id/review', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const orderId = Number(req.params.id);
      const { foodItemId, customerName, rating, comment } = req.body as {
        foodItemId?: number;
        customerName?: string;
        rating: number;
        comment: string;
      };

      const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!order) return res.status(404).json({ error: 'Order not found' });

      const numericRating = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));
      if (!comment?.trim()) {
        return res.status(400).json({ error: 'Please write a brief review comment.' });
      }

      const [created] = await db
        .insert(reviews)
        .values({
          foodItemId: foodItemId || null,
          orderId,
          customerId: order.customerId,
          customerName: customerName?.trim() || order.customerName,
          rating: numericRating,
          comment: comment.trim(),
        })
        .returning();

      if (foodItemId) {
        const itemReviews = await db.select().from(reviews).where(eq(reviews.foodItemId, foodItemId));
        const avg = itemReviews.reduce((s, r) => s + r.rating, 0) / Math.max(1, itemReviews.length);
        await db
          .update(foodItems)
          .set({ ratingAvg: avg.toFixed(2), ratingCount: itemReviews.length })
          .where(eq(foodItems.id, foodItemId));
      }

      res.status(201).json({ review: created });
    } catch (err) {
      console.error('Review error:', err);
      res.status(500).json({ error: 'Failed to submit review' });
    }
  });

  // =========================================================================
  // CUSTOMER PROFILE, ADDRESSES, HISTORY & REWARDS
  // =========================================================================

  app.get('/api/customer/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      let [customer] = await db.select().from(customers).where(eq(customers.userId, userId)).limit(1);
      if (!customer) {
        [customer] = await db
          .insert(customers)
          .values({
            userId,
            name: req.authUser!.name,
            email: req.authUser!.email,
            phone: req.authUser!.phone || '+10000000000',
            referralCode: `SE-${userId}${Math.floor(100 + Math.random() * 900)}`,
          })
          .returning();
      }
      const addresses = await db.select().from(customerAddresses).where(eq(customerAddresses.customerId, customer.id));
      const ledger = await db
        .select()
        .from(loyaltyPoints)
        .where(eq(loyaltyPoints.customerId, customer.id))
        .orderBy(desc(loyaltyPoints.createdAt), desc(loyaltyPoints.id));

      const customerOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.customerId, customer.id))
        .orderBy(desc(orders.createdAt));
      const hydratedOrders = await hydrateOrders(customerOrders);

      res.json({
        profile: {
          ...customer,
          lifetimeSpend: Number(customer.lifetimeSpend),
          addresses,
          pointsLedger: ledger.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
        },
        orders: hydratedOrders,
      });
    } catch (err) {
      console.error('Customer profile error:', err);
      res.status(500).json({ error: 'Failed to load profile' });
    }
  });

  app.patch('/api/customer/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, phone, birthday } = req.body as { name?: string; phone?: string; birthday?: string };
      const userId = req.authUser!.id;
      if (name?.trim()) {
        await db.update(users).set({ name: name.trim(), phone: phone?.trim() || null }).where(eq(users.id, userId));
      }
      const [updated] = await db
        .update(customers)
        .set({
          name: name?.trim() || undefined,
          phone: phone?.trim() || undefined,
          birthday: birthday || undefined,
        })
        .where(eq(customers.userId, userId))
        .returning();
      res.json({ profile: updated });
    } catch (err) {
      console.error('Update profile error:', err);
      res.status(500).json({ error: 'Failed to update profile' });
    }
  });

  app.post('/api/customer/addresses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { label, street, apartment, city, zone, instructions } = req.body as {
        label: string;
        street: string;
        apartment?: string;
        city: string;
        zone: string;
        instructions?: string;
      };
      if (!label?.trim() || !street?.trim() || !city?.trim()) {
        return res.status(400).json({ error: 'Label, street, and city are required.' });
      }
      const [customer] = await db.select().from(customers).where(eq(customers.userId, req.authUser!.id)).limit(1);
      if (!customer) return res.status(404).json({ error: 'Customer profile not found' });

      const [addr] = await db
        .insert(customerAddresses)
        .values({
          customerId: customer.id,
          label: label.trim(),
          street: street.trim(),
          apartment: apartment?.trim() || null,
          city: city.trim(),
          zone: zone || 'Central District',
          instructions: instructions?.trim() || null,
        })
        .returning();
      res.status(201).json({ address: addr });
    } catch (err) {
      console.error('Add address error:', err);
      res.status(500).json({ error: 'Failed to save address' });
    }
  });

  app.post('/api/customer/rewards/redeem', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { rewardId } = req.body as { rewardId: number };
      const [reward] = await db.select().from(rewards).where(eq(rewards.id, rewardId)).limit(1);
      if (!reward || !reward.isActive) return res.status(404).json({ error: 'Reward not found' });

      const [customer] = await db.select().from(customers).where(eq(customers.userId, req.authUser!.id)).limit(1);
      if (!customer) return res.status(404).json({ error: 'Customer profile not found' });

      if (customer.totalPoints < reward.pointsCost) {
        return res.status(400).json({ error: `You need ${reward.pointsCost - customer.totalPoints} more points to unlock this reward.` });
      }

      const newPoints = customer.totalPoints - reward.pointsCost;
      await db
        .update(customers)
        .set({ totalPoints: newPoints, membershipTier: computeLoyaltyTier(newPoints) })
        .where(eq(customers.id, customer.id));

      await db.insert(loyaltyPoints).values({
        customerId: customer.id,
        pointsDelta: -reward.pointsCost,
        type: 'redeemed',
        description: `Unlocked voucher ${reward.voucherCode} (${reward.title})`,
      });

      res.json({ voucherCode: reward.voucherCode, remainingPoints: newPoints });
    } catch (err) {
      console.error('Redeem reward error:', err);
      res.status(500).json({ error: 'Failed to redeem reward' });
    }
  });

  // =========================================================================
  // WAITER CALLS & FLOOR / TABLE MANAGEMENT
  // =========================================================================

  app.post('/api/waiter-requests', rateLimit(20, 60000), async (req, res) => {
    try {
      const { tableNumber, requestType, note } = req.body as {
        tableNumber: string;
        requestType: string;
        note?: string;
      };
      if (!tableNumber?.trim() || !requestType?.trim()) {
        return res.status(400).json({ error: 'Table number and request type are required.' });
      }
      const normTable = tableNumber.trim().toUpperCase();
      const [table] = await db
        .select()
        .from(restaurantTables)
        .where(eq(restaurantTables.tableNumber, normTable))
        .limit(1);

      const [created] = await db
        .insert(waiterRequests)
        .values({
          tableId: table?.id || null,
          tableNumber: normTable,
          requestType: requestType.trim(),
          note: note?.trim() || null,
          status: 'pending',
          assignedStaffId: table?.assignedStaffId || null,
        })
        .returning();

      if (table && requestType === 'bill') {
        const [updatedTbl] = await db
          .update(restaurantTables)
          .set({ status: 'bill_requested', updatedAt: new Date() })
          .where(eq(restaurantTables.id, table.id))
          .returning();
        broadcast('table:updated', updatedTbl);
      }

      const payload = serializeWaiterRequest(created);
      broadcast('waiter:requested', payload);
      res.status(201).json({ request: payload });
    } catch (err) {
      console.error('Waiter request error:', err);
      res.status(500).json({ error: 'Failed to send request to floor staff' });
    }
  });

  app.get('/api/waiter-requests', requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const list = await db.select().from(waiterRequests).orderBy(desc(waiterRequests.createdAt)).limit(50);
      res.json({
        requests: list.map(serializeWaiterRequest),
      });
    } catch (err) {
      console.error('List waiter requests error:', err);
      res.status(500).json({ error: 'Failed to load waiter requests' });
    }
  });

  app.patch('/api/waiter-requests/:id', requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body as { status: 'acknowledged' | 'resolved' };
      const [updated] = await db
        .update(waiterRequests)
        .set({
          status,
          resolvedAt: status === 'resolved' ? new Date() : null,
        })
        .where(eq(waiterRequests.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Request not found' });

      const payload = serializeWaiterRequest(updated);
      broadcast('waiter:updated', payload);
      res.json({ request: payload });
    } catch (err) {
      console.error('Update waiter request error:', err);
      res.status(500).json({ error: 'Failed to update waiter request' });
    }
  });

  app.get('/api/tables', async (_req, res) => {
    try {
      res.json({ tables: await getHydratedTables() });
    } catch (err) {
      console.error('Tables error:', err);
      res.status(500).json({ error: 'Failed to load tables' });
    }
  });

  app.post('/api/tables', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const { tableNumber, label, capacity, zone, shape } = req.body as {
        tableNumber: string;
        label: string;
        capacity: number;
        zone: string;
        shape?: string;
      };
      if (!tableNumber?.trim() || !label?.trim()) {
        return res.status(400).json({ error: 'Table number and label are required.' });
      }
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const normNum = tableNumber.trim().toUpperCase();
      const [created] = await db
        .insert(restaurantTables)
        .values({
          restaurantId: restaurant.id,
          tableNumber: normNum,
          label: label.trim(),
          capacity: Math.max(1, Math.min(20, Number(capacity || 4))),
          zone: zone || 'Main Dining',
          shape: shape || 'square',
          status: 'available',
        })
        .returning();

      const [qr] = await db
        .insert(qrCodes)
        .values({
          restaurantId: restaurant.id,
          tableId: created.id,
          codeToken: `qr-${normNum.toLowerCase()}-${restaurant.slug}`,
          targetPath: `/?table=${normNum}`,
        })
        .returning();

      const payload = { ...created, qrToken: qr.codeToken, qrPath: qr.targetPath, scansCount: 0 };
      broadcast('table:updated', payload);
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'CREATE_TABLE', 'table', created.id, { tableNumber: normNum });
      res.status(201).json({ table: payload });
    } catch (err) {
      console.error('Create table error:', err);
      res.status(500).json({ error: 'Failed to create table (ensure table number is unique).' });
    }
  });

  app.patch('/api/tables/:id', requireAuth, requireRole(OPS_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { label, capacity, zone, status, currentGuestName, assignedStaffId } = req.body as {
        label?: string;
        capacity?: number;
        zone?: string;
        status?: string;
        currentGuestName?: string | null;
        assignedStaffId?: number | null;
      };

      const [updated] = await db
        .update(restaurantTables)
        .set({
          label: label ?? undefined,
          capacity: capacity ?? undefined,
          zone: zone ?? undefined,
          status: status ?? undefined,
          currentGuestName:
            status === 'available' ? null : currentGuestName !== undefined ? currentGuestName : undefined,
          activeOrderId: status === 'available' ? null : undefined,
          assignedStaffId: assignedStaffId !== undefined ? assignedStaffId : undefined,
          updatedAt: new Date(),
        })
        .where(eq(restaurantTables.id, id))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Table not found' });
      broadcast('table:updated', updated);
      res.json({ table: updated });
    } catch (err) {
      console.error('Update table error:', err);
      res.status(500).json({ error: 'Failed to update table' });
    }
  });

  app.delete('/api/tables/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(restaurantTables).where(eq(restaurantTables.id, id));
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'DELETE_TABLE', 'table', id);
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete table error:', err);
      res.status(500).json({ error: 'Failed to delete table' });
    }
  });

  app.post('/api/tables/transfer', requireAuth, requireRole(OPS_ROLES), async (req: AuthRequest, res) => {
    try {
      const { fromTableId, toTableId } = req.body as { fromTableId: number; toTableId: number };
      const [fromTbl] = await db.select().from(restaurantTables).where(eq(restaurantTables.id, fromTableId)).limit(1);
      const [toTbl] = await db.select().from(restaurantTables).where(eq(restaurantTables.id, toTableId)).limit(1);
      if (!fromTbl || !toTbl) return res.status(404).json({ error: 'Source or destination table not found' });

      if (fromTbl.activeOrderId) {
        await db
          .update(orders)
          .set({ tableId: toTbl.id, tableNumber: toTbl.tableNumber, updatedAt: new Date() })
          .where(eq(orders.id, fromTbl.activeOrderId));
      }

      const [updatedTo] = await db
        .update(restaurantTables)
        .set({
          status: fromTbl.status === 'available' ? 'occupied' : fromTbl.status,
          currentGuestName: fromTbl.currentGuestName,
          activeOrderId: fromTbl.activeOrderId,
          updatedAt: new Date(),
        })
        .where(eq(restaurantTables.id, toTbl.id))
        .returning();

      const [updatedFrom] = await db
        .update(restaurantTables)
        .set({ status: 'available', currentGuestName: null, activeOrderId: null, updatedAt: new Date() })
        .where(eq(restaurantTables.id, fromTbl.id))
        .returning();

      broadcast('table:updated', updatedFrom);
      broadcast('table:updated', updatedTo);
      if (fromTbl.activeOrderId) {
        const hydrated = await getHydratedOrderById(fromTbl.activeOrderId);
        broadcast('order:updated', hydrated);
      }
      res.json({ from: updatedFrom, to: updatedTo });
    } catch (err) {
      console.error('Transfer table error:', err);
      res.status(500).json({ error: 'Failed to transfer table order' });
    }
  });

  // =========================================================================
  // OPERATIONS CONSOLE (KDS, STAFF, DELIVERY, ADMIN, ANALYTICS, SETTINGS)
  // =========================================================================

  app.get('/api/ops/orders', requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
      const hydrated = await hydrateOrders(rows);
      res.json({ orders: hydrated });
    } catch (err) {
      console.error('Ops orders error:', err);
      res.status(500).json({ error: 'Failed to load orders' });
    }
  });

  app.post('/api/delivery/:orderId/assign', requireAuth, requireRole(OPS_ROLES), async (req, res) => {
    try {
      const orderId = Number(req.params.orderId);
      const { staffId, deliveryStatus } = req.body as { staffId?: number; deliveryStatus?: string };

      let driverName: string | null = null;
      let driverPhone: string | null = null;
      if (staffId) {
        const [member] = await db.select().from(staff).where(eq(staff.id, staffId)).limit(1);
        if (member) {
          driverName = member.name;
          driverPhone = member.phone;
        }
      }

      const [existing] = await db
        .select()
        .from(deliveryAssignments)
        .where(eq(deliveryAssignments.orderId, orderId))
        .limit(1);

      if (existing) {
        await db
          .update(deliveryAssignments)
          .set({
            driverStaffId: staffId || existing.driverStaffId,
            driverName: driverName || existing.driverName,
            driverPhone: driverPhone || existing.driverPhone,
            deliveryStatus: deliveryStatus || 'assigned',
            dispatchedAt: deliveryStatus === 'out_for_delivery' ? new Date() : existing.dispatchedAt,
            deliveredAt: deliveryStatus === 'delivered' ? new Date() : existing.deliveredAt,
          })
          .where(eq(deliveryAssignments.id, existing.id));
      } else {
        await db.insert(deliveryAssignments).values({
          orderId,
          driverStaffId: staffId || null,
          driverName,
          driverPhone,
          deliveryStatus: deliveryStatus || 'assigned',
        });
      }

      const hydrated = await getHydratedOrderById(orderId);
      broadcast('order:updated', hydrated);
      res.json({ order: hydrated });
    } catch (err) {
      console.error('Delivery assign error:', err);
      res.status(500).json({ error: 'Failed to update delivery assignment' });
    }
  });

  // Food Menu CRUD
  app.post('/api/admin/menu', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const { name, categoryId, description, price, discountPercent, offerLabel, imageUrl, isVegetarian, prepTimeMinutes, stockQuantity, ingredients, allergens } =
        req.body as {
          name: string;
          categoryId: number;
          description: string;
          price: number;
          discountPercent?: number;
          offerLabel?: string | null;
          imageUrl?: string;
          isVegetarian?: boolean;
          prepTimeMinutes?: number;
          stockQuantity?: number;
          ingredients?: string[];
          allergens?: string[];
        };

      if (!name?.trim() || !categoryId || !price) {
        return res.status(400).json({ error: 'Item name, category, and price are required.' });
      }
      if (imageUrl?.trim() && !sanitizeDishImageUrl(imageUrl)) {
        return res.status(400).json({ error: 'Please provide a valid image URL (http/https) or uploaded image.' });
      }
      const safeImageUrl = sanitizeDishImageUrl(imageUrl) ?? '/src/assets/images/dish_butter_masala_1795067719023.jpg';
      const safeDiscount = clampDiscountPercent(Number(discountPercent || 0));
      const safeOfferLabel = offerLabel?.trim().slice(0, 48) || null;
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;

      const [created] = await db
        .insert(foodItems)
        .values({
          restaurantId: restaurant.id,
          categoryId: Number(categoryId),
          slug,
          name: name.trim(),
          description: description?.trim() || 'Freshly prepared signature dish.',
          price: Number(price).toFixed(2),
          discountPercent: safeDiscount,
          offerLabel: safeOfferLabel,
          imageUrl: safeImageUrl,
          isAvailable: true,
          isVegetarian: Boolean(isVegetarian),
          prepTimeMinutes: Number(prepTimeMinutes || 15),
          stockQuantity: Number(stockQuantity ?? 40),
          ingredients: ingredients || ['Fresh Chef Ingredients'],
          allergens: allergens || [],
        })
        .returning();

      await db.insert(foodCustomizations).values([
        { foodItemId: created.id, groupName: 'Portion', optionName: 'Half', priceDelta: '0.00', isDefault: true, isRequired: true },
        { foodItemId: created.id, groupName: 'Portion', optionName: 'Full', priceDelta: '5.50', isDefault: false, isRequired: true },
      ]);
      await db.insert(addons).values([
        { foodItemId: created.id, name: 'Add Cheese', price: '2.00', isAvailable: true },
        { foodItemId: created.id, name: 'Add Extra Sauce', price: '1.50', isAvailable: true },
      ]);

      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'CREATE_MENU_ITEM', 'food_item', created.id, {
        name: created.name,
        discountPercent: created.discountPercent,
        offerLabel: created.offerLabel,
      });
      res.status(201).json({ item: created });
    } catch (err) {
      console.error('Create menu item error:', err);
      res.status(500).json({ error: 'Failed to create menu item' });
    }
  });

  app.patch('/api/admin/menu/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { name, price, discountPercent, offerLabel, isAvailable, stockQuantity, description, imageUrl } = req.body as {
        name?: string;
        price?: number;
        discountPercent?: number;
        offerLabel?: string | null;
        isAvailable?: boolean;
        stockQuantity?: number;
        description?: string;
        imageUrl?: string;
      };
      let nextImageUrl: string | undefined;
      if (imageUrl !== undefined) {
        const sanitized = sanitizeDishImageUrl(imageUrl);
        if (!sanitized) {
          return res.status(400).json({ error: 'Please provide a valid image URL (http/https) or uploaded image.' });
        }
        nextImageUrl = sanitized;
      }
      const nextOfferLabel =
        offerLabel !== undefined
          ? offerLabel?.trim().slice(0, 48) || null
          : undefined;
      const [updated] = await db
        .update(foodItems)
        .set({
          name: name ?? undefined,
          price: price !== undefined ? Number(price).toFixed(2) : undefined,
          discountPercent: discountPercent !== undefined ? clampDiscountPercent(Number(discountPercent)) : undefined,
          offerLabel: nextOfferLabel,
          isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : undefined,
          stockQuantity: stockQuantity !== undefined ? Number(stockQuantity) : undefined,
          description: description ?? undefined,
          imageUrl: nextImageUrl,
        })
        .where(eq(foodItems.id, id))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Menu item not found' });
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'UPDATE_MENU_ITEM', 'food_item', id, {
        name: updated.name,
        isAvailable: updated.isAvailable,
        discountPercent: updated.discountPercent,
        offerLabel: updated.offerLabel,
      });
      res.json({ item: updated });
    } catch (err) {
      console.error('Update menu item error:', err);
      res.status(500).json({ error: 'Failed to update menu item' });
    }
  });

  app.delete('/api/admin/menu/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(foodItems).where(eq(foodItems.id, id));
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'DELETE_MENU_ITEM', 'food_item', id);
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete menu item error:', err);
      res.status(500).json({ error: 'Failed to delete menu item' });
    }
  });

  // Staff CRUD
  app.get('/api/admin/staff', requireAuth, requireRole(OPS_ROLES), async (_req, res) => {
    try {
      const members = await db.select().from(staff).orderBy(staff.id);
      res.json({ staff: members });
    } catch (err) {
      console.error('List staff error:', err);
      res.status(500).json({ error: 'Failed to load staff' });
    }
  });

  app.post('/api/admin/staff', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const { name, email, phone, role, assignedZone, password } = req.body as {
        name: string;
        email: string;
        phone?: string;
        role: string;
        assignedZone?: string;
        password?: string;
      };
      if (!name?.trim() || !email?.trim() || !role) {
        return res.status(400).json({ error: 'Name, email, and role are required.' });
      }
      const [restaurant] = await db.select().from(restaurants).limit(1);
      const normEmail = email.trim().toLowerCase();
      const passHash = await bcrypt.hash(password || 'SaffronDemo2026!', 10);

      let [user] = await db.select().from(users).where(eq(users.email, normEmail)).limit(1);
      if (!user) {
        [user] = await db
          .insert(users)
          .values({
            uid: `staff-${crypto.randomUUID()}`,
            email: normEmail,
            name: name.trim(),
            phone: phone?.trim() || null,
            passwordHash: passHash,
            roleName: role,
          })
          .returning();
      } else {
        await db.update(users).set({ roleName: role }).where(eq(users.id, user.id));
      }

      const [created] = await db
        .insert(staff)
        .values({
          userId: user.id,
          restaurantId: restaurant.id,
          name: name.trim(),
          email: normEmail,
          phone: phone?.trim() || null,
          role,
          assignedZone: assignedZone || 'Main Dining',
        })
        .returning();

      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'ADD_STAFF', 'staff', created.id, { email: normEmail, role });
      res.status(201).json({ member: created });
    } catch (err) {
      console.error('Add staff error:', err);
      res.status(500).json({ error: 'Failed to add staff member' });
    }
  });

  app.patch('/api/admin/staff/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { role, shiftStatus, assignedZone } = req.body as {
        role?: string;
        shiftStatus?: string;
        assignedZone?: string;
      };
      const [updated] = await db
        .update(staff)
        .set({
          role: role ?? undefined,
          shiftStatus: shiftStatus ?? undefined,
          assignedZone: assignedZone ?? undefined,
        })
        .where(eq(staff.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Staff member not found' });
      if (role && updated.userId) {
        await db.update(users).set({ roleName: role }).where(eq(users.id, updated.userId));
      }
      res.json({ member: updated });
    } catch (err) {
      console.error('Update staff error:', err);
      res.status(500).json({ error: 'Failed to update staff' });
    }
  });

  app.delete('/api/admin/staff/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(staff).where(eq(staff.id, id));
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'DELETE_STAFF', 'staff', id);
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete staff error:', err);
      res.status(500).json({ error: 'Failed to delete staff' });
    }
  });

  // Customers & Promotions & Settings & Audit Logs
  app.get('/api/admin/customers', requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
    try {
      const rows = await db.select().from(customers).orderBy(desc(customers.totalPoints));
      res.json({
        customers: rows.map((c) => ({ ...c, lifetimeSpend: Number(c.lifetimeSpend) })),
      });
    } catch (err) {
      console.error('Admin customers error:', err);
      res.status(500).json({ error: 'Failed to load customers' });
    }
  });

  app.post('/api/admin/promotions', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const { code, title, description, discountType, discountValue, minOrderAmount } = req.body as {
        code: string;
        title: string;
        description: string;
        discountType: string;
        discountValue: number;
        minOrderAmount?: number;
      };
      const normalizedCode = code?.trim().toUpperCase();
      if (!normalizedCode || !title?.trim() || !discountValue || Number(discountValue) <= 0) {
        return res.status(400).json({ error: 'Promo code, title, and a positive discount value are required.' });
      }
      const [existing] = await db
        .select()
        .from(promotions)
        .where(eq(promotions.code, normalizedCode))
        .limit(1);
      if (existing) {
        return res.status(400).json({ error: `Promo code ${normalizedCode} already exists.` });
      }
      const [created] = await db
        .insert(promotions)
        .values({
          code: normalizedCode,
          title: title.trim(),
          description: description?.trim() || title.trim(),
          discountType: discountType || 'percent',
          discountValue: Number(discountValue).toFixed(2),
          minOrderAmount: Number(minOrderAmount || 0).toFixed(2),
          isActive: true,
        })
        .returning();
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'CREATE_PROMOTION', 'promotion', created.id, {
        code: created.code,
      });
      res.status(201).json({ promotion: created });
    } catch (err) {
      console.error('Create promo error:', err);
      res.status(500).json({ error: 'Failed to create promotion' });
    }
  });

  app.delete('/api/admin/promotions/:id', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid promotion id' });
      }
      const [removed] = await db.delete(promotions).where(eq(promotions.id, id)).returning();
      if (!removed) {
        return res.status(404).json({ error: 'Promotion not found' });
      }
      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'DELETE_PROMOTION', 'promotion', id, {
        code: removed.code,
      });
      res.json({ deleted: true, id: removed.id });
    } catch (err) {
      console.error('Delete promo error:', err);
      res.status(500).json({ error: 'Failed to delete promotion' });
    }
  });

  app.patch('/api/admin/settings', requireAuth, requireRole(ADMIN_ROLES), async (req: AuthRequest, res) => {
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
        heroSlides,
      } = req.body as Record<string, unknown>;

      const validationError =
        validateBoundedNumber(pointsPerDollar, 0, 10000, 'Points per ৳1 must be between 0 and 10,000.') ??
        validateBoundedNumber(pointValueInCents, 1, 1000, 'Point value (poisha) must be between 1 and 1,000.') ??
        validateBoundedNumber(minRedeemPoints, 1, 100000, 'Minimum redeem points must be at least 1.') ??
        validateBoundedNumber(maxRedeemPercent, 0, 100, 'Max redeem percent must be between 0 and 100.');
      if (validationError) {
        return res.status(400).json({ error: validationError });
      }

      let nextHeroSlides: ReturnType<typeof sanitizeHeroSlides> | undefined;
      if (heroSlides !== undefined) {
        const allItems = await db.select({ id: foodItems.id }).from(foodItems);
        const validFoodIds = new Set(allItems.map((i) => i.id));
        const cleanedSlides = sanitizeHeroSlides(heroSlides, validFoodIds);
        if (Array.isArray(heroSlides) && heroSlides.length > 0 && cleanedSlides.length === 0) {
          return res.status(400).json({ error: 'Each showcase slide needs a headline.' });
        }
        nextHeroSlides = cleanedSlides;
      }

      const restaurantUpdates: Partial<typeof restaurants.$inferInsert> = {};
      if (typeof name === 'string' && name.trim()) restaurantUpdates.name = name.trim();
      if (typeof address === 'string' && address.trim()) restaurantUpdates.address = address.trim();
      if (typeof phone === 'string' && phone.trim()) restaurantUpdates.phone = phone.trim();
      if (typeof email === 'string' && email.trim()) restaurantUpdates.email = email.trim();
      if (typeof openingHours === 'string' && openingHours.trim()) restaurantUpdates.openingHours = openingHours.trim();
      if (typeof currency === 'string' && currency.trim()) {
        restaurantUpdates.currency = resolveCurrencyCode(currency);
      }
      if (typeof currencySymbol === 'string' && currencySymbol.trim()) {
        restaurantUpdates.currencySymbol = resolveCurrencySymbol(currencySymbol);
      }

      if (Object.keys(restaurantUpdates).length > 0) {
        await db.update(restaurants).set(restaurantUpdates).where(eq(restaurants.id, restaurant.id));
      }

      const [updatedSettings] = await db
        .update(restaurantSettings)
        .set({
          taxRatePercent: taxRatePercent !== undefined ? Number(taxRatePercent).toFixed(2) : undefined,
          serviceChargePercent: serviceChargePercent !== undefined ? Number(serviceChargePercent).toFixed(2) : undefined,
          baseDeliveryFee: baseDeliveryFee !== undefined ? Number(baseDeliveryFee).toFixed(2) : undefined,
          freeDeliveryThreshold: freeDeliveryThreshold !== undefined ? Number(freeDeliveryThreshold).toFixed(2) : undefined,
          heroSlides: nextHeroSlides,
          pointsPerDollar: pointsPerDollar !== undefined ? Math.round(Number(pointsPerDollar)) : undefined,
          pointValueInCents: pointValueInCents !== undefined ? Math.round(Number(pointValueInCents)) : undefined,
          minRedeemPoints: minRedeemPoints !== undefined ? Math.round(Number(minRedeemPoints)) : undefined,
          maxRedeemPercent: maxRedeemPercent !== undefined ? Math.round(Number(maxRedeemPercent)) : undefined,
          announcementText: typeof announcementText === 'string' ? announcementText : undefined,
          autoAcceptOrders: typeof autoAcceptOrders === 'boolean' ? autoAcceptOrders : undefined,
          updatedAt: new Date(),
        })
        .where(eq(restaurantSettings.restaurantId, restaurant.id))
        .returning();

      await writeAuditLog(req.authUser!.email, req.authUser!.roleName, 'UPDATE_SETTINGS', 'restaurant_settings', restaurant.id, {
        pointsPerDollar: updatedSettings.pointsPerDollar,
        pointValueInCents: updatedSettings.pointValueInCents,
        minRedeemPoints: updatedSettings.minRedeemPoints,
        maxRedeemPercent: updatedSettings.maxRedeemPercent,
        heroSlidesCount: nextHeroSlides?.length,
      });
      res.json({ settings: updatedSettings });
    } catch (err) {
      console.error('Update settings error:', err);
      res.status(500).json({ error: 'Failed to update restaurant settings' });
    }
  });

  app.get('/api/admin/analytics', requireAuth, requireRole(ADMIN_ROLES), async (_req, res) => {
    try {
      const [allOrders, allItems, allTables, allCustomers, allStaff, allOrderItems, allPayments, recentLogs] =
        await Promise.all([
          db.select().from(orders).orderBy(desc(orders.createdAt)).limit(500),
          db.select().from(foodItems),
          db.select().from(restaurantTables),
          db.select().from(customers),
          db.select().from(staff),
          db.select().from(orderItems),
          db.select().from(payments),
          db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(25),
        ]);

      const hydratedOrders = await hydrateOrders(allOrders);

      const validOrders = allOrders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled');
      const totalSales = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const todaySales = validOrders
        .filter((o) => o.createdAt >= startOfToday)
        .reduce((s, o) => s + Number(o.totalAmount), 0);

      const activeStatuses = new Set([
        'order_placed',
        'order_confirmed',
        'accepted_by_kitchen',
        'prep_started',
        'being_prepared',
        'food_ready',
        'ready_for_handoff',
      ]);
      const activeOrders = allOrders.filter((o) => activeStatuses.has(o.status)).length;
      const completedOrders = allOrders.filter((o) => o.status === 'completed' || o.status === 'delivered_served').length;
      const pendingOrders = allOrders.filter((o) => o.status === 'order_placed').length;

      // Best & least selling food items
      const itemSalesMap = new Map<string, { name: string; quantity: number; revenue: number }>();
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

      // Daily sales breakdown (last 7 days + real orders)
      const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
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

      // Payment method breakdown
      const payMap = new Map<string, { method: string; count: number; amount: number }>();
      for (const p of allPayments) {
        const entry = payMap.get(p.method) || { method: p.method, count: 0, amount: 0 };
        entry.count += 1;
        entry.amount += Number(p.amount);
        payMap.set(p.method, entry);
      }

      const prepTimes = allOrders
        .filter((o) => o.kitchenStartedAt && o.readyAt)
        .map((o) => (o.readyAt!.getTime() - o.kitchenStartedAt!.getTime()) / 60000);
      const avgPrepMinutes =
        prepTimes.length > 0 ? Math.round(prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length) : 14;

      const completionTimes = allOrders
        .filter((o) => o.completedAt)
        .map((o) => (o.completedAt!.getTime() - o.createdAt.getTime()) / 60000);
      const avgCompletionMinutes =
        completionTimes.length > 0
          ? Math.round(completionTimes.reduce((a, b) => a + b, 0) / completionTimes.length)
          : 22;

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
          availableTables: allTables.filter((t) => t.status === 'available').length,
          occupiedTables: allTables.filter((t) => t.status !== 'available').length,
          avgPrepMinutes,
          avgCompletionMinutes,
          bestSellingItems: sortedItemSales.slice(0, 5),
          leastSellingItems: [...sortedItemSales].reverse().slice(0, 5),
          lowStockItems: allItems
            .filter((i) => i.stockQuantity <= 15)
            .map((i) => ({ id: i.id, name: i.name, stockQuantity: i.stockQuantity })),
          dailySales: Array.from(dailyMap.values()),
          paymentBreakdown: Array.from(payMap.values()),
          staffPerformance: allStaff.map((s) => ({
            name: s.name,
            role: s.role,
            ordersHandled: s.ordersHandled,
            avgServeMinutes: s.avgServeMinutes,
          })),
        },
        orders: hydratedOrders,
        auditLogs: recentLogs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
      });
    } catch (err) {
      console.error('Analytics error:', err);
      res.status(500).json({ error: 'Failed to generate analytics report' });
    }
  });

  app.get('/api/notifications', optionalAuth, async (_req, res) => {
    try {
      const list = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(20);
      res.json({ notifications: list });
    } catch (err) {
      console.error('Notifications error:', err);
      res.status(500).json({ error: 'Failed to load notifications' });
    }
  });

  // Contact form inquiry endpoint
  app.post('/api/contact', rateLimit(10, 60000), async (req, res) => {
    try {
      const { name, email, subject, message } = req.body as {
        name?: string;
        email?: string;
        subject?: string;
        message?: string;
      };
      if (!name?.trim() || !email?.trim() || !message?.trim()) {
        return res.status(400).json({ error: 'Name, email, and message are required.' });
      }
      await db.insert(notifications).values({
        targetRole: 'admin',
        title: `Contact Inquiry · ${subject || 'General'}`,
        message: `${name.trim()} (${email.trim()}): ${message.trim()}`,
        channel: 'in_app',
      });
      res.status(201).json({ received: true });
    } catch (err) {
      console.error('Contact error:', err);
      res.status(500).json({ error: 'Failed to send message' });
    }
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
  });

  return app;
}
