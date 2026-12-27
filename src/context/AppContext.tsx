import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react';
import { signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { useWebSocket, type WsMessage } from '../hooks/useWebSocket';
import { parseJsonSafe } from '../utils/apiUrl';
import { LIQUID_TOAST_VARIANTS } from '../utils/motionPresets';
import {
  buildKdsStageNotification,
  extractOrderFromWsEvent,
  isOpsViewer,
  isOrderRelevantToViewer,
  markOrderAlertsRead,
  mergeWatchedOrders,
  upsertUniqueAlert,
  type KdsStageNotification,
  type WatchedOrderRef,
} from '../utils/orderNotifications';
import {
  playSoundEffect,
  readSoundEnabled,
  writeSoundEnabled,
  type SoundEffectId,
} from '../utils/soundFx';
import type {
  CartItem,
  FoodCategory,
  FoodItem,
  OrderData,
  PromotionData,
  RestaurantInfo,
  RestaurantSettingsData,
  RestaurantTable,
  FoodReview,
  RewardData,
  UserSession,
  WaiterRequestData,
} from '../types';
import type { OrderStageKey, OrderType } from '../utils/orderMath';

export type AppRoute =
  | 'home'
  | 'about'
  | 'menu'
  | 'cart'
  | 'checkout'
  | 'confirmation'
  | 'track'
  | 'login'
  | 'profile'
  | 'history'
  | 'rewards'
  | 'contact'
  | 'ops-login'
  | 'admin'
  | 'kitchen'
  | 'staff'
  | 'floor'
  | 'analytics'
  | 'settings';

export interface ToastOptions {
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  groupKey?: string;
}

interface ToastMessage {
  id: string;
  title: string;
  tone: 'info' | 'success' | 'error';
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  groupKey?: string;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (next: AppRoute, options?: { trackToken?: string; orderNumber?: string }) => void;
  loading: boolean;
  bootstrapError: string | null;
  publicOrigin: string | null;
  restaurant: RestaurantInfo | null;
  settings: RestaurantSettingsData | null;
  categories: FoodCategory[];
  menuItems: FoodItem[];
  tables: RestaurantTable[];
  promotions: PromotionData[];
  rewards: RewardData[];
  reviews: FoodReview[];
  activeTableLock: RestaurantTable | null;
  setManualTable: (tableNum: string | null) => void;
  preferredOrderType: OrderType;
  setPreferredOrderType: (t: OrderType) => void;
  cart: CartItem[];
  cartPulseKey: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: CartItem) => void;
  updateCartQuantity: (cartKey: string, delta: number) => void;
  removeFromCart: (cartKey: string) => void;
  clearCart: () => void;
  selectedDish: FoodItem | null;
  setSelectedDish: (dish: FoodItem | null) => void;
  menuFocusDishId: number | null;
  setMenuFocusDishId: (id: number | null) => void;
  openDishInMenu: (dish: FoodItem) => void;
  callWaiterOpen: boolean;
  setCallWaiterOpen: (open: boolean) => void;
  user: UserSession | null;
  authToken: string | null;
  loginWithEmail: (email: string, password: string) => Promise<UserSession>;
  registerWithEmail: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    referralCode?: string;
  }) => Promise<UserSession>;
  loginWithGoogle: () => Promise<UserSession>;
  logout: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  lastConfirmedOrder: OrderData | null;
  setLastConfirmedOrder: (order: OrderData | null) => void;
  trackingQuery: { token?: string; orderNumber?: string };
  setTrackingQuery: (q: { token?: string; orderNumber?: string }) => void;
  wsConnected: boolean;
  lastWsEvent: WsMessage | null;
  liveWaiterAlerts: WaiterRequestData[];
  orderStageAlerts: KdsStageNotification[];
  unreadOrderAlertCount: number;
  unreadOpsReadyCount: number;
  watchedOrders: WatchedOrderRef[];
  trackingBarDismissed: boolean;
  dismissTrackingBar: () => void;
  selectTrackedOrder: (trackingToken: string, orderNumber: string) => void;
  watchOrders: (ordersToAdd: Array<Pick<OrderData, 'id' | 'orderNumber' | 'trackingToken'>>) => void;
  markOrderAlertsAsRead: (target?: { orderId?: number; orderNumber?: string }) => void;
  markLocalOrderMutation: (orderId: number, status: OrderStageKey) => void;
  refreshBootstrap: () => Promise<void>;
  notify: (title: string, tone?: 'info' | 'success' | 'error', options?: ToastOptions) => void;
  autoApplyMilestoneDiscount: boolean;
  setAutoApplyMilestoneDiscount: (enabled: boolean) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  playSound: (id: SoundEffectId) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const OPS_ROUTES = new Set<AppRoute>(['admin', 'kitchen', 'staff', 'floor', 'analytics', 'settings']);

function readInitialRoute(): { route: AppRoute; table?: string; token?: string; orderNumber?: string } {
  const params = new URLSearchParams(window.location.search);
  const table = params.get('table')?.toUpperCase() || undefined;
  const token = params.get('token') || undefined;
  const orderNumber = params.get('order') || undefined;
  const view = params.get('view') as AppRoute | null;

  if (token || orderNumber) {
    return { route: 'track', table, token, orderNumber };
  }
  if (table) {
    return { route: 'menu', table };
  }
  if (view) {
    return { route: view };
  }
  return { route: 'home' };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const initial = readInitialRoute();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [loading, setLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [publicOrigin, setPublicOrigin] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [settings, setSettings] = useState<RestaurantSettingsData | null>(null);
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [menuItems, setMenuItems] = useState<FoodItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [promotions, setPromotions] = useState<PromotionData[]>([]);
  const [rewards, setRewards] = useState<RewardData[]>([]);
  const [reviews, setReviews] = useState<FoodReview[]>([]);

  const [activeTableLock, setActiveTableLock] = useState<RestaurantTable | null>(null);
  const [preferredOrderType, setPreferredOrderType] = useState<OrderType>(initial.table ? 'dine_in' : 'delivery');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('se_cart_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [cartPulseKey, setCartPulseKey] = useState(0);
  const [selectedDish, setSelectedDish] = useState<FoodItem | null>(null);
  const [menuFocusDishId, setMenuFocusDishId] = useState<number | null>(null);
  const [callWaiterOpen, setCallWaiterOpen] = useState(false);

  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem('se_token_v1'));
  const [user, setUser] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('se_user_v1');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [lastConfirmedOrder, setLastConfirmedOrderState] = useState<OrderData | null>(null);
  const [trackingQuery, setTrackingQuery] = useState<{ token?: string; orderNumber?: string }>({
    token: initial.token,
    orderNumber: initial.orderNumber,
  });
  const [watchedOrders, setWatchedOrders] = useState<WatchedOrderRef[]>(() => {
    try {
      const saved = localStorage.getItem('se_watched_orders_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [trackingBarDismissed, setTrackingBarDismissed] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [lastWsEvent, setLastWsEvent] = useState<WsMessage | null>(null);
  const [liveWaiterAlerts, setLiveWaiterAlerts] = useState<WaiterRequestData[]>([]);
  const [orderStageAlerts, setOrderStageAlerts] = useState<KdsStageNotification[]>([]);
  const [autoApplyMilestoneDiscount, setAutoApplyMilestoneDiscountState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('se_auto_milestone_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const knownOrderStatusesRef = useRef<Map<number, OrderStageKey>>(new Map());
  const localMutationsRef = useRef<Map<string, number>>(new Map());
  const seenAlertIdsRef = useRef<Set<string>>(new Set());

  const routeRef = useRef(route);
  routeRef.current = route;
  const userRef = useRef(user);
  userRef.current = user;
  const lastConfirmedOrderRef = useRef(lastConfirmedOrder);
  lastConfirmedOrderRef.current = lastConfirmedOrder;
  const trackingQueryRef = useRef(trackingQuery);
  trackingQueryRef.current = trackingQuery;
  const watchedOrdersRef = useRef(watchedOrders);
  watchedOrdersRef.current = watchedOrders;

  const setAutoApplyMilestoneDiscount = useCallback((enabled: boolean) => {
    setAutoApplyMilestoneDiscountState(enabled);
    try {
      localStorage.setItem('se_auto_milestone_v1', String(enabled));
    } catch {
      // ignore storage errors
    }
  }, []);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readSoundEnabled());
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const playSound = useCallback((id: SoundEffectId) => {
    playSoundEffect(id, { enabled: soundEnabledRef.current });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      writeSoundEnabled(next);
      if (next) {
        playSoundEffect('addToCart', { force: true });
      }
      return next;
    });
  }, []);

  const watchOrders = useCallback(
    (ordersToAdd: Array<Pick<OrderData, 'id' | 'orderNumber' | 'trackingToken'>>) => {
      if (!ordersToAdd.length) return;
      setWatchedOrders((prev) => {
        const next = mergeWatchedOrders(prev, ordersToAdd);
        try {
          localStorage.setItem('se_watched_orders_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    },
    []
  );

  const setLastConfirmedOrder = useCallback(
    (order: OrderData | null) => {
      setLastConfirmedOrderState(order);
      if (order) {
        knownOrderStatusesRef.current.set(order.id, order.status);
        setTrackingBarDismissed(false);
        watchOrders([order]);
      }
    },
    [watchOrders]
  );

  const dismissTrackingBar = useCallback(() => {
    setTrackingBarDismissed(true);
  }, []);

  const selectTrackedOrder = useCallback(
    (trackingToken: string, orderNumber: string) => {
      setTrackingBarDismissed(false);
      setTrackingQuery({ token: trackingToken, orderNumber });
      fetch(`/api/orders/track?token=${encodeURIComponent(trackingToken)}`)
        .then((res) => (res.ok ? parseJsonSafe<{ order?: OrderData }>(res) : null))
        .then((data) => {
          if (data?.order) {
            knownOrderStatusesRef.current.set(data.order.id, data.order.status);
            setLastConfirmedOrderState(data.order);
          }
        })
        .catch(() => {});
    },
    []
  );

  const markOrderAlertsAsRead = useCallback((target?: { orderId?: number; orderNumber?: string }) => {
    setOrderStageAlerts((prev) => markOrderAlertsRead(prev, target));
  }, []);

  const markLocalOrderMutation = useCallback((orderId: number, status: OrderStageKey) => {
    localMutationsRef.current.set(`${orderId}:${status}`, Date.now());
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((title: string, tone: 'info' | 'success' | 'error' = 'info', options?: ToastOptions) => {
    if (tone === 'error') {
      playSoundEffect('error', { enabled: soundEnabledRef.current });
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const filtered = options?.groupKey
        ? prev.filter((t) => t.groupKey !== options.groupKey)
        : prev;
      return [
        ...filtered.slice(-2),
        {
          id,
          title,
          tone,
          subtitle: options?.subtitle,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
          groupKey: options?.groupKey,
        },
      ];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('se_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers || {});
      if (!headers.has('Content-Type') && init?.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (authToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const res = await fetch(url, { ...init, headers });
      const data = await parseJsonSafe<T & { error?: string }>(res);
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [authToken]
  );

  const refreshBootstrap = useCallback(async () => {
    setBootstrapError(null);
    try {
      const res = await fetch('/api/bootstrap');
      const data = await parseJsonSafe<{
        publicOrigin?: string | null;
        restaurant?: RestaurantInfo;
        settings?: RestaurantSettingsData;
        categories?: FoodCategory[];
        items?: FoodItem[];
        tables?: RestaurantTable[];
        promotions?: PromotionData[];
        rewards?: RewardData[];
        reviews?: FoodReview[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data?.error || `Failed to load catalog (${res.status})`);
      }
      setPublicOrigin(data.publicOrigin || null);
      setRestaurant(data.restaurant || null);
      setSettings(data.settings || null);
      setCategories(data.categories || []);
      setMenuItems(data.items || []);
      setTables(data.tables || []);
      setPromotions(data.promotions || []);
      setRewards(data.rewards || []);
      setReviews(data.reviews || []);

      if (initial.table && Array.isArray(data.tables)) {
        const matched = data.tables.find(
          (t) => t.tableNumber.toUpperCase() === initial.table
        );
        if (matched) {
          setActiveTableLock(matched);
          setPreferredOrderType('dine_in');
          fetch(`/api/qr/${matched.tableNumber}`).catch(() => {});
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach server';
      console.error('Failed to load bootstrap:', err);
      setBootstrapError(msg);
    } finally {
      setLoading(false);
    }
  }, [initial.table]);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  // Verify token validity on load
  useEffect(() => {
    if (!authToken) return;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${authToken}` } })
      .then(async (r) => {
        if (!r.ok) return null;
        return parseJsonSafe<{ user?: UserSession }>(r);
      })
      .then((d) => {
        if (d?.user) {
          setUser(d.user);
          localStorage.setItem('se_user_v1', JSON.stringify(d.user));
        } else {
          setAuthToken(null);
          setUser(null);
          localStorage.removeItem('se_token_v1');
          localStorage.removeItem('se_user_v1');
        }
      })
      .catch(() => {});
  }, [authToken]);

  const navigate = useCallback(
    (next: AppRoute, options?: { trackToken?: string; orderNumber?: string }) => {
      if (options?.trackToken || options?.orderNumber) {
        setTrackingQuery({ token: options.trackToken, orderNumber: options.orderNumber });
      }
      if (next === 'track') {
        markOrderAlertsAsRead(
          options?.orderNumber ? { orderNumber: options.orderNumber } : undefined
        );
      }
      setRoute(next);
      window.scrollTo(0, 0);
    },
    [markOrderAlertsAsRead]
  );

  const openDishInMenu = useCallback(
    (dish: FoodItem) => {
      setMenuFocusDishId(dish.id);
      navigate('menu');
      setSelectedDish(dish);
    },
    [navigate]
  );

  const handleWsEvent = useCallback(
    (msg: WsMessage) => {
      setLastWsEvent(msg);
      if (msg.event === 'table:updated' && msg.payload) {
        const updatedTbl = msg.payload as RestaurantTable;
        setTables((prev) => {
          const exists = prev.some((t) => t.id === updatedTbl.id);
          return exists ? prev.map((t) => (t.id === updatedTbl.id ? { ...t, ...updatedTbl } : t)) : [...prev, updatedTbl];
        });
      }
      if (msg.event === 'waiter:requested' && msg.payload) {
        const req = msg.payload as WaiterRequestData;
        setLiveWaiterAlerts((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
        if (isOpsViewer(routeRef.current, userRef.current?.roleName)) {
          playSoundEffect('waiterCall', { enabled: soundEnabledRef.current });
        }
      }
      if (msg.event === 'waiter:updated' && msg.payload) {
        const req = msg.payload as WaiterRequestData;
        setLiveWaiterAlerts((prev) => prev.map((r) => (r.id === req.id ? req : r)));
      }

      const stagePayload = extractOrderFromWsEvent(msg);
      if (stagePayload) {
        const ord = stagePayload.order;
        const previousKnown = knownOrderStatusesRef.current.get(ord.id);
        knownOrderStatusesRef.current.set(ord.id, ord.status);

        if (lastConfirmedOrderRef.current && ord.id === lastConfirmedOrderRef.current.id) {
          setLastConfirmedOrderState(ord);
        }

        const isExplicitStageMove = msg.event === 'order:stage_changed';
        const isDetectedStageMove =
          msg.event === 'order:updated' &&
          previousKnown !== undefined &&
          previousKnown !== ord.status;

        if (isExplicitStageMove || isDetectedStageMove) {
          const currentRoute = routeRef.current;
          const currentUser = userRef.current;
          const relevant = isOrderRelevantToViewer({
            order: ord,
            route: currentRoute,
            userEmail: currentUser?.email,
            userRoleName: currentUser?.roleName,
            lastConfirmedOrderId: lastConfirmedOrderRef.current?.id,
            trackingQuery: trackingQueryRef.current,
            watchedOrders: watchedOrdersRef.current,
          });

          if (relevant) {
            const forOps = isOpsViewer(currentRoute, currentUser?.roleName);
            const alert = buildKdsStageNotification(
              {
                ...stagePayload,
                previousStatus: stagePayload.previousStatus ?? previousKnown ?? null,
              },
              { forOps, timestamp: msg.timestamp }
            );

            if (!seenAlertIdsRef.current.has(alert.id)) {
              seenAlertIdsRef.current.add(alert.id);
              if (seenAlertIdsRef.current.size > 200) {
                const firstKey = seenAlertIdsRef.current.values().next().value;
                if (firstKey) seenAlertIdsRef.current.delete(firstKey);
              }

              setOrderStageAlerts((prev) => upsertUniqueAlert(prev, alert).alerts);
              setTrackingBarDismissed(false);

              const mutationKey = `${ord.id}:${alert.newStatus}`;
              const mutatedAt = localMutationsRef.current.get(mutationKey);
              const isSelfMutation = mutatedAt !== undefined && Date.now() - mutatedAt < 6000;
              if (isSelfMutation) {
                localMutationsRef.current.delete(mutationKey);
              } else {
                playSoundEffect('orderAlert', { enabled: soundEnabledRef.current });
                notify(alert.title, alert.tone, {
                  subtitle: alert.subtitle,
                  groupKey: `order-${ord.id}`,
                  actionLabel: forOps
                    ? alert.newStatus === 'food_ready' || alert.newStatus === 'ready_for_handoff'
                      ? 'Dispatch'
                      : 'KDS'
                    : 'Track',
                  onAction: () => {
                    if (forOps) {
                      navigate(
                        alert.newStatus === 'food_ready' || alert.newStatus === 'ready_for_handoff'
                          ? 'staff'
                          : 'kitchen'
                      );
                    } else {
                      navigate('track', {
                        trackToken: ord.trackingToken,
                        orderNumber: ord.orderNumber,
                      });
                    }
                  },
                });
              }
            }
          }
        }
      }
    },
    [notify, navigate]
  );

  const { connected: wsConnected } = useWebSocket(handleWsEvent);

  // Auto-hydrate the most recent order from localStorage so customers see live step-by-step tracking immediately without searching
  useEffect(() => {
    if (lastConfirmedOrder || watchedOrders.length === 0) return;
    const targetToken = trackingQuery.token || watchedOrders[0]?.trackingToken;
    if (!targetToken) return;
    let cancelled = false;
    fetch(`/api/orders/track?token=${encodeURIComponent(targetToken)}`)
      .then((res) => (res.ok ? parseJsonSafe<{ order?: OrderData }>(res) : null))
      .then((data) => {
        if (cancelled || !data?.order) return;
        knownOrderStatusesRef.current.set(data.order.id, data.order.status);
        setLastConfirmedOrderState(data.order);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lastConfirmedOrder, watchedOrders, trackingQuery.token]);

  // Global background polling fallback for serverless hosts (e.g. Vercel) so notifications & top step bar update on ANY page
  useEffect(() => {
    if (wsConnected || !lastConfirmedOrder) return;
    if (
      lastConfirmedOrder.status === 'completed' ||
      lastConfirmedOrder.status === 'rejected' ||
      lastConfirmedOrder.status === 'cancelled'
    ) {
      return;
    }

    const token = lastConfirmedOrder.trackingToken;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/track?token=${encodeURIComponent(token)}`);
        if (!res.ok) return;
        const data = await parseJsonSafe<{ order?: OrderData }>(res);
        const ord = data.order;
        if (!ord) return;

        const prevStatus = knownOrderStatusesRef.current.get(ord.id);
        if (prevStatus && prevStatus !== ord.status) {
          knownOrderStatusesRef.current.set(ord.id, ord.status);
          setLastConfirmedOrderState(ord);
          setTrackingBarDismissed(false);

          const alert = buildKdsStageNotification(
            { order: ord, previousStatus: prevStatus, newStatus: ord.status },
            { forOps: isOpsViewer(routeRef.current, userRef.current?.roleName) }
          );
          if (!seenAlertIdsRef.current.has(alert.id)) {
            seenAlertIdsRef.current.add(alert.id);
            setOrderStageAlerts((prev) => upsertUniqueAlert(prev, alert).alerts);
            playSoundEffect('orderAlert', { enabled: soundEnabledRef.current });
            notify(alert.title, alert.tone, {
              subtitle: alert.subtitle,
              groupKey: `order-${ord.id}`,
              actionLabel: 'Track',
              onAction: () =>
                navigate('track', {
                  trackToken: ord.trackingToken,
                  orderNumber: ord.orderNumber,
                }),
            });
          }
        } else {
          knownOrderStatusesRef.current.set(ord.id, ord.status);
          if (ord.paymentStatus !== lastConfirmedOrder.paymentStatus) {
            setLastConfirmedOrderState(ord);
          }
        }
      } catch {
        // silent retry
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [wsConnected, lastConfirmedOrder, notify, navigate]);

  const unreadOrderAlertCount = useMemo(
    () => orderStageAlerts.filter((a) => !a.read).length,
    [orderStageAlerts]
  );

  const unreadOpsReadyCount = useMemo(
    () =>
      orderStageAlerts.filter(
        (a) => !a.read && (a.newStatus === 'food_ready' || a.newStatus === 'ready_for_handoff')
      ).length,
    [orderStageAlerts]
  );

  // Sync dark mode class cleanly on html for Ops Console routes vs light storefront
  useEffect(() => {
    const isOps = OPS_ROUTES.has(route) || route === 'ops-login';
    if (isOps) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [route]);

  const setManualTable = useCallback(
    (tableNum: string | null) => {
      if (!tableNum) {
        setActiveTableLock(null);
        return;
      }
      const found = tables.find((t) => t.tableNumber.toUpperCase() === tableNum.toUpperCase());
      if (found) {
        setActiveTableLock(found);
        setPreferredOrderType('dine_in');
        notify(`Table ${found.tableNumber} selected for dine-in ordering`, 'info');
      }
    },
    [tables, notify]
  );

  const addToCart = useCallback(
    (item: CartItem) => {
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.cartKey === item.cartKey);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + item.quantity };
          return next;
        }
        return [...prev, item];
      });
      setCartPulseKey((k) => k + 1);
      playSound('addToCart');
      notify(`Added ${item.foodItem.name} to cart`, 'success');
    },
    [notify, playSound]
  );

  const updateCartQuantity = useCallback(
    (cartKey: string, delta: number) => {
      setCart((prev) =>
        prev
          .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
          .filter((c) => c.quantity > 0)
      );
      playSound(delta >= 0 ? 'cartIncrement' : 'cartRemove');
    },
    [playSound]
  );

  const removeFromCart = useCallback(
    (cartKey: string) => {
      setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
      playSound('cartRemove');
    },
    [playSound]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const saveSession = (token: string, u: UserSession) => {
    setAuthToken(token);
    setUser(u);
    localStorage.setItem('se_token_v1', token);
    localStorage.setItem('se_user_v1', JSON.stringify(u));
  };

  const loginWithEmail = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonSafe<{ token: string; user: UserSession; error?: string }>(res);
    if (!res.ok) throw new Error(data.error || 'Login failed');
    saveSession(data.token, data.user);
    return data.user as UserSession;
  };

  const registerWithEmail = async (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    referralCode?: string;
  }) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonSafe<{ token: string; user: UserSession; error?: string }>(res);
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    saveSession(data.token, data.user);
    return data.user as UserSession;
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    const res = await fetch('/api/auth/firebase-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
    const data = await parseJsonSafe<{ token?: string; user: UserSession; error?: string }>(res);
    if (!res.ok) throw new Error(data.error || 'Google sign-in sync failed');
    saveSession(data.token || idToken, data.user);
    return data.user as UserSession;
  };

  const logout = async () => {
    try {
      await firebaseSignOut(auth);
    } catch {
      // ignore if local session
    }
    setAuthToken(null);
    setUser(null);
    localStorage.removeItem('se_token_v1');
    localStorage.removeItem('se_user_v1');
  };

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        loading,
        bootstrapError,
        publicOrigin,
        restaurant,
        settings,
        categories,
        menuItems,
        tables,
        promotions,
        rewards,
        reviews,
        activeTableLock,
        setManualTable,
        preferredOrderType,
        setPreferredOrderType,
        cart,
        cartPulseKey,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        selectedDish,
        setSelectedDish,
        menuFocusDishId,
        setMenuFocusDishId,
        openDishInMenu,
        callWaiterOpen,
        setCallWaiterOpen,
        user,
        authToken,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        apiFetch,
        lastConfirmedOrder,
        setLastConfirmedOrder,
        trackingQuery,
        setTrackingQuery,
        wsConnected,
        lastWsEvent,
        liveWaiterAlerts,
        orderStageAlerts,
        unreadOrderAlertCount,
        unreadOpsReadyCount,
        watchedOrders,
        trackingBarDismissed,
        dismissTrackingBar,
        selectTrackedOrder,
        watchOrders,
        markOrderAlertsAsRead,
        markLocalOrderMutation,
        refreshBootstrap,
        notify,
        autoApplyMilestoneDiscount,
        setAutoApplyMilestoneDiscount,
        soundEnabled,
        toggleSound,
        playSound,
      }}
    >
      {children}
      {/* Animated iOS Liquid Glass Notification Toasts */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] sm:w-auto pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              role="status"
              variants={LIQUID_TOAST_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className={`pointer-events-auto px-4 py-3.5 rounded-2xl backdrop-blur-2xl backdrop-saturate-180 shadow-[0_18px_40px_-14px_rgba(13,27,22,0.38),inset_0_1px_0_rgba(255,255,255,0.4)] border text-sm flex items-start gap-3 ${
                t.tone === 'error'
                  ? 'bg-[#9E2A2B]/88 text-white border-white/25'
                  : t.tone === 'success'
                    ? 'bg-[#143326]/86 text-[#F8F7F3] border-white/22 dark:bg-[#193329]/88 dark:border-[#D4A34F]/45'
                    : 'bg-white/82 text-[#143326] border-white/85 dark:bg-[#142620]/88 dark:text-[#EDF2EE] dark:border-white/15'
              }`}
            >
              <span className="mt-0.5 shrink-0">
                {t.tone === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-200" />
                ) : t.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#D4A34F]" />
                ) : (
                  <Bell className="w-4 h-4 text-[#9E2A2B] dark:text-[#D4A34F]" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold leading-snug">{t.title}</p>
                {t.subtitle && (
                  <p className="text-xs opacity-80 mt-0.5 leading-snug">{t.subtitle}</p>
                )}
              </div>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    dismissToast(t.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition-colors ${
                    t.tone === 'error'
                      ? 'bg-white/20 hover:bg-white/30 text-white'
                      : t.tone === 'success'
                        ? 'bg-[#D4A34F] hover:bg-[#E0B463] text-[#0D1B16]'
                        : 'bg-[#143326] hover:bg-[#9E2A2B] text-white dark:bg-[#D4A34F] dark:text-[#0D1B16]'
                  }`}
                >
                  {t.actionLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
                className="opacity-65 hover:opacity-100 p-0.5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
