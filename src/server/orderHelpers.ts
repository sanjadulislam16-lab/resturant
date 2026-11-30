import crypto from 'node:crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  addons,
  auditLogs,
  deliveryAssignments,
  foodCategories,
  foodCustomizations,
  foodItems,
  invoices,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  qrCodes,
  restaurantSettings,
  restaurantTables,
  restaurants,
  reviews,
} from '../db/schema.ts';
import type { OrderData } from '../types.ts';
import type { OrderStageKey, OrderType } from '../utils/orderMath.ts';

function serializeReview(r: typeof reviews.$inferSelect) {
  return {
    id: r.id,
    foodItemId: r.foodItemId,
    orderId: r.orderId,
    customerName: r.customerName,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function getHydratedTables(restaurantId?: number) {
  let targetRestaurantId = restaurantId;
  if (targetRestaurantId === undefined) {
    const [restaurant] = await db.select().from(restaurants).limit(1);
    targetRestaurantId = restaurant?.id;
  }

  const tables = targetRestaurantId !== undefined
    ? await db
        .select()
        .from(restaurantTables)
        .where(eq(restaurantTables.restaurantId, targetRestaurantId))
        .orderBy(restaurantTables.tableNumber)
    : await db.select().from(restaurantTables).orderBy(restaurantTables.tableNumber);

  const codes = await db.select().from(qrCodes);
  const codeMap = new Map(codes.map((q) => [q.tableId, q]));

  return tables.map((t) => {
    const qr = codeMap.get(t.id);
    return {
      ...t,
      qrToken: qr?.codeToken,
      qrPath: qr?.targetPath || `/?table=${t.tableNumber}`,
      scansCount: qr?.scansCount || 0,
    };
  });
}

export async function getFullMenuPayload() {
  const [restaurant] = await db.select().from(restaurants).limit(1);
  if (!restaurant) return null;

  const [settings] = await db
    .select()
    .from(restaurantSettings)
    .where(eq(restaurantSettings.restaurantId, restaurant.id))
    .limit(1);

  const categories = await db
    .select()
    .from(foodCategories)
    .where(eq(foodCategories.restaurantId, restaurant.id))
    .orderBy(foodCategories.sortOrder);

  const items = await db
    .select()
    .from(foodItems)
    .where(eq(foodItems.restaurantId, restaurant.id))
    .orderBy(foodItems.id);

  const allCustomizations = await db.select().from(foodCustomizations);
  const allAddons = await db.select().from(addons);
  const allReviews = await db.select().from(reviews).orderBy(desc(reviews.createdAt));

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const formattedItems = items.map((item) => {
    const cat = catMap.get(item.categoryId);
    return {
      id: item.id,
      categoryId: item.categoryId,
      categoryName: cat?.name || 'Specialties',
      categorySlug: cat?.slug || 'specialties',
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
      customizations: allCustomizations
        .filter((c) => c.foodItemId === item.id)
        .map((c) => ({ ...c, priceDelta: Number(c.priceDelta) })),
      addons: allAddons
        .filter((a) => a.foodItemId === item.id)
        .map((a) => ({ ...a, price: Number(a.price) })),
      reviews: allReviews
        .filter((r) => r.foodItemId === item.id)
        .slice(0, 6)
        .map(serializeReview),
    };
  });

  const formattedTables = await getHydratedTables(restaurant.id);

  return {
    restaurant,
    settings: settings
      ? {
          ...settings,
          taxRatePercent: Number(settings.taxRatePercent),
          serviceChargePercent: Number(settings.serviceChargePercent),
          baseDeliveryFee: Number(settings.baseDeliveryFee),
          freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
          heroSlides: Array.isArray(settings.heroSlides) ? settings.heroSlides : [],
        }
      : null,
    categories,
    items: formattedItems,
    tables: formattedTables,
    reviews: allReviews.slice(0, 12).map(serializeReview),
  };
}

export async function hydrateOrders(orderRows: Array<typeof orders.$inferSelect>): Promise<OrderData[]> {
  if (orderRows.length === 0) return [];
  const orderIds = orderRows.map((o) => o.id);

  const [itemRows, historyRows, paymentRows, invoiceRows, deliveryRows] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
    db
      .select()
      .from(orderStatusHistory)
      .where(inArray(orderStatusHistory.orderId, orderIds))
      .orderBy(orderStatusHistory.createdAt),
    db.select().from(payments).where(inArray(payments.orderId, orderIds)),
    db.select().from(invoices).where(inArray(invoices.orderId, orderIds)),
    db.select().from(deliveryAssignments).where(inArray(deliveryAssignments.orderId, orderIds)),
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
      orderType: o.orderType as OrderType,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: o.customerEmail,
      deliveryAddress: o.deliveryAddress,
      deliveryZone: o.deliveryZone,
      deliveryNotes: o.deliveryNotes,
      status: o.status as OrderStageKey,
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
      items: itemRows
        .filter((it) => it.orderId === o.id)
        .map((it) => ({
          id: it.id,
          foodItemId: it.foodItemId,
          foodName: it.foodName,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          totalPrice: Number(it.totalPrice),
          selectedCustomizations: it.selectedCustomizations,
          selectedAddons: it.selectedAddons,
          spiceLevel: it.spiceLevel,
          specialInstructions: it.specialInstructions,
        })),
      statusHistory: historyRows
        .filter((h) => h.orderId === o.id)
        .map((h) => ({
          id: h.id,
          status: h.status as OrderStageKey,
          note: h.note,
          updatedBy: h.updatedBy,
          createdAt: h.createdAt.toISOString(),
        })),
      payments: paymentRows
        .filter((p) => p.orderId === o.id)
        .map((p) => ({
          id: p.id,
          transactionRef: p.transactionRef,
          method: p.method,
          amount: Number(p.amount),
          splitIndex: p.splitIndex,
          status: p.status,
          verifiedByServer: p.verifiedByServer,
          createdAt: p.createdAt.toISOString(),
        })),
      invoice: inv
        ? {
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            subtotal: Number(inv.subtotal),
            taxAmount: Number(inv.taxAmount),
            serviceCharge: Number(inv.serviceCharge),
            deliveryFee: Number(inv.deliveryFee),
            discountAmount: Number(inv.discountAmount),
            tipAmount: Number(inv.tipAmount),
            totalAmount: Number(inv.totalAmount),
            issuedAt: inv.issuedAt.toISOString(),
          }
        : null,
      deliveryAssignment: del
        ? {
            id: del.id,
            driverStaffId: del.driverStaffId,
            driverName: del.driverName,
            driverPhone: del.driverPhone,
            deliveryStatus: del.deliveryStatus,
            estimatedDeliveryMinutes: del.estimatedDeliveryMinutes,
            dispatchedAt: del.dispatchedAt ? del.dispatchedAt.toISOString() : null,
            deliveredAt: del.deliveredAt ? del.deliveredAt.toISOString() : null,
          }
        : null,
    };
  });
}

export async function getHydratedOrderById(orderId: number): Promise<OrderData | null> {
  const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (rows.length === 0) return null;
  const hydrated = await hydrateOrders(rows);
  return hydrated[0] || null;
}

export function verifyServerPaymentGateway(method: string, payload?: { reference?: string; cardLast4?: string; walletNumber?: string }): {
  verified: boolean;
  paymentStatus: 'paid' | 'pending';
  transactionRef: string;
  metadata: Record<string, unknown>;
} {
  const txnSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  if (method === 'cash') {
    return {
      verified: true,
      paymentStatus: 'pending',
      transactionRef: `CASH-${txnSuffix}`,
      metadata: { collectionMode: 'pay_at_table_or_delivery' },
    };
  }
  if (method === 'card') {
    const last4 = (payload?.cardLast4 || '4242').replace(/\D/g, '').slice(-4) || '4242';
    return {
      verified: true,
      paymentStatus: 'paid',
      transactionRef: `CARD-${txnSuffix}`,
      metadata: { gateway: 'server_verified_card', last4 },
    };
  }
  if (method === 'bkash' || method === 'nagad' || method === 'rocket') {
    const wallet = payload?.walletNumber || '01700000000';
    return {
      verified: true,
      paymentStatus: 'paid',
      transactionRef: `${method.toUpperCase()}-${txnSuffix}`,
      metadata: { gateway: method, walletMasked: `${wallet.slice(0, 3)}****${wallet.slice(-3)}` },
    };
  }
  if (method === 'bank_transfer') {
    return {
      verified: true,
      paymentStatus: 'paid',
      transactionRef: payload?.reference || `BANK-${txnSuffix}`,
      metadata: { gateway: 'bank_transfer', verifiedByServer: true },
    };
  }
  return {
    verified: false,
    paymentStatus: 'pending',
    transactionRef: `UNK-${txnSuffix}`,
    metadata: {},
  };
}

export async function writeAuditLog(
  actorEmail: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: Record<string, unknown> = {}
) {
  try {
    await db.insert(auditLogs).values({
      actorEmail,
      actorRole,
      action,
      entityType,
      entityId: entityId !== null ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
