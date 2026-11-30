import type { OrderData } from '../types';
import { getStageLabel, type OrderStageKey, type OrderType } from './orderMath';

export interface WsEventLike {
  event: string;
  payload: unknown;
  timestamp?: string;
}

export interface OrderStageChangePayload {
  order: OrderData;
  previousStatus?: OrderStageKey | null;
  newStatus?: OrderStageKey;
  updatedBy?: string;
  note?: string | null;
}

export interface KdsStageNotification {
  id: string;
  orderId: number;
  orderNumber: string;
  trackingToken: string;
  orderType: OrderType;
  tableNumber?: string | null;
  previousStatus?: OrderStageKey | null;
  newStatus: OrderStageKey;
  stageLabel: string;
  tone: 'info' | 'success' | 'error';
  title: string;
  subtitle: string;
  updatedBy?: string;
  createdAt: string;
  read: boolean;
}

export interface WatchedOrderRef {
  id: number;
  orderNumber: string;
  trackingToken?: string;
}

const OPS_ROLES = new Set(['super_admin', 'owner', 'manager', 'kitchen', 'waiter', 'delivery']);
const OPS_ROUTES = new Set(['admin', 'kitchen', 'staff', 'floor', 'analytics', 'settings', 'ops-login']);

export function isOpsViewer(route: string, roleName?: string | null): boolean {
  return OPS_ROUTES.has(route) || Boolean(roleName && OPS_ROLES.has(roleName));
}

export function extractOrderFromWsEvent(msg: WsEventLike | null | undefined): OrderStageChangePayload | null {
  if (!msg || !msg.payload || typeof msg.payload !== 'object') return null;

  if (msg.event === 'order:stage_changed') {
    const data = msg.payload as Partial<OrderStageChangePayload>;
    if (!data.order || typeof data.order !== 'object' || typeof data.order.id !== 'number') {
      return null;
    }
    return {
      order: data.order,
      previousStatus: data.previousStatus ?? null,
      newStatus: data.newStatus ?? data.order.status,
      updatedBy: data.updatedBy,
      note: data.note ?? null,
    };
  }

  if (msg.event === 'order:updated' || msg.event === 'order:created') {
    const ord = msg.payload as Partial<OrderData>;
    if (typeof ord.id !== 'number' || typeof ord.orderNumber !== 'string' || typeof ord.status !== 'string') {
      return null;
    }
    return {
      order: ord as OrderData,
      newStatus: ord.status as OrderStageKey,
    };
  }

  return null;
}

export function getStageNotificationTone(status: OrderStageKey): 'info' | 'success' | 'error' {
  if (status === 'rejected' || status === 'cancelled') return 'error';
  if (status === 'food_ready' || status === 'ready_for_handoff' || status === 'delivered_served' || status === 'completed') {
    return 'success';
  }
  return 'info';
}

export function buildKdsStageNotification(
  payload: OrderStageChangePayload,
  context: { forOps: boolean; timestamp?: string }
): KdsStageNotification {
  const { order, previousStatus, updatedBy } = payload;
  const newStatus = payload.newStatus ?? order.status;
  const stageLabel = getStageLabel(newStatus, order.orderType);
  const tone = getStageNotificationTone(newStatus);
  const createdAt = context.timestamp || order.updatedAt || new Date().toISOString();
  const contextTag = order.tableNumber
    ? `Table ${order.tableNumber}`
    : order.orderType === 'delivery'
      ? 'Delivery'
      : order.orderType === 'takeaway'
        ? 'Takeaway'
        : 'Dine-In';

  const title = context.forOps
    ? `KDS · ${order.orderNumber} → ${stageLabel}`
    : `Order ${order.orderNumber} · ${stageLabel}`;

  const subtitle = context.forOps
    ? `${contextTag}${updatedBy ? ` · Updated by ${updatedBy}` : ''}`
    : `${contextTag} · Live Kitchen Update`;

  // Idempotency key combines orderId + status + updatedAt (falls back cleanly if missing)
  const versionStamp = order.updatedAt || createdAt;
  const id = `${order.id}:${newStatus}:${versionStamp}`;

  return {
    id,
    orderId: order.id,
    orderNumber: order.orderNumber,
    trackingToken: order.trackingToken,
    orderType: order.orderType,
    tableNumber: order.tableNumber,
    previousStatus: previousStatus ?? null,
    newStatus,
    stageLabel,
    tone,
    title,
    subtitle,
    updatedBy,
    createdAt,
    read: false,
  };
}

export function isOrderRelevantToViewer(params: {
  order: OrderData;
  route: string;
  userEmail?: string | null;
  userRoleName?: string | null;
  lastConfirmedOrderId?: number | null;
  trackingQuery?: { token?: string; orderNumber?: string };
  watchedOrders?: WatchedOrderRef[];
}): boolean {
  if (isOpsViewer(params.route, params.userRoleName)) {
    return true;
  }

  const { order } = params;
  if (params.lastConfirmedOrderId && order.id === params.lastConfirmedOrderId) {
    return true;
  }
  if (params.trackingQuery?.token && order.trackingToken === params.trackingQuery.token) {
    return true;
  }
  if (
    params.trackingQuery?.orderNumber &&
    order.orderNumber.toUpperCase() === params.trackingQuery.orderNumber.toUpperCase()
  ) {
    return true;
  }
  if (
    params.userEmail &&
    order.customerEmail &&
    order.customerEmail.toLowerCase() === params.userEmail.toLowerCase()
  ) {
    return true;
  }
  if (
    params.watchedOrders?.some(
      (w) =>
        w.id === order.id ||
        w.orderNumber.toUpperCase() === order.orderNumber.toUpperCase() ||
        (w.trackingToken && w.trackingToken === order.trackingToken)
    )
  ) {
    return true;
  }

  return false;
}

export function upsertUniqueAlert(
  existing: KdsStageNotification[],
  incoming: KdsStageNotification,
  maxItems = 25
): { alerts: KdsStageNotification[]; inserted: boolean } {
  const sameId = existing.some((a) => a.id === incoming.id);
  if (sameId) {
    return { alerts: existing, inserted: false };
  }
  // Also guard rapid duplicate stage events for same order+status within 3 seconds
  const incomingMs = new Date(incoming.createdAt).getTime();
  const nearDuplicate = existing.some(
    (a) =>
      a.orderId === incoming.orderId &&
      a.newStatus === incoming.newStatus &&
      Math.abs(new Date(a.createdAt).getTime() - incomingMs) < 3000
  );
  if (nearDuplicate) {
    return { alerts: existing, inserted: false };
  }

  return {
    alerts: [incoming, ...existing].slice(0, maxItems),
    inserted: true,
  };
}

export function markOrderAlertsRead(
  alerts: KdsStageNotification[],
  target?: { orderId?: number; orderNumber?: string }
): KdsStageNotification[] {
  if (!target) {
    return alerts.map((a) => (a.read ? a : { ...a, read: true }));
  }
  return alerts.map((a) => {
    const matchesId = target.orderId !== undefined && a.orderId === target.orderId;
    const matchesNumber =
      target.orderNumber !== undefined &&
      a.orderNumber.toUpperCase() === target.orderNumber.toUpperCase();
    return matchesId || matchesNumber ? { ...a, read: true } : a;
  });
}

export function mergeWatchedOrders(
  current: WatchedOrderRef[],
  ordersToAdd: Array<Pick<OrderData, 'id' | 'orderNumber' | 'trackingToken'>>,
  maxItems = 20
): WatchedOrderRef[] {
  const map = new Map<number, WatchedOrderRef>();
  for (const item of current) {
    map.set(item.id, item);
  }
  for (const ord of ordersToAdd) {
    if (typeof ord.id === 'number' && ord.orderNumber) {
      map.set(ord.id, {
        id: ord.id,
        orderNumber: ord.orderNumber,
        trackingToken: ord.trackingToken,
      });
    }
  }
  return Array.from(map.values()).slice(-maxItems);
}

export function applyOrderWsEvent(
  currentOrders: OrderData[],
  msg: WsEventLike | null | undefined,
  options?: { insertMissingOnUpdate?: boolean; allowCreatedInsert?: boolean }
): { orders: OrderData[]; createdOrder?: OrderData; changed: boolean } {
  const extracted = extractOrderFromWsEvent(msg);
  if (!extracted) {
    return { orders: currentOrders, changed: false };
  }

  const incoming = extracted.order;
  const allowCreatedInsert = options?.allowCreatedInsert ?? true;
  const insertMissingOnUpdate = options?.insertMissingOnUpdate ?? false;

  if (msg?.event === 'order:created') {
    if (!allowCreatedInsert) {
      return { orders: currentOrders, changed: false };
    }
    return {
      orders: [incoming, ...currentOrders.filter((o) => o.id !== incoming.id)],
      createdOrder: incoming,
      changed: true,
    };
  }

  const exists = currentOrders.some((o) => o.id === incoming.id);
  if (!exists) {
    if (insertMissingOnUpdate) {
      return { orders: [incoming, ...currentOrders], changed: true };
    }
    return { orders: currentOrders, changed: false };
  }

  return {
    orders: currentOrders.map((o) => (o.id === incoming.id ? incoming : o)),
    changed: true,
  };
}
