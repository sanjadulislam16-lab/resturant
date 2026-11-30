import type { OrderStageKey, OrderType } from './utils/orderMath';

export interface UserSession {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone?: string | null;
  roleName: string;
  avatarUrl?: string | null;
}

export interface RestaurantInfo {
  id: number;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  address: string;
  phone: string;
  email: string;
  openingHours: string;
  currency: string;
  currencySymbol: string;
}

export interface DeliveryZone {
  name: string;
  fee: number;
  etaMinutes: number;
}

export interface HeroOfferSlide {
  id: string;
  eyebrow: string;
  headline: string;
  subcopy: string;
  promoLabel: string;
  imageUrl: string;
  foodItemId?: number | null;
  dishMatchName?: string | null;
  isActive: boolean;
}

export interface RestaurantSettingsData {
  id: number;
  restaurantId: number;
  taxRatePercent: number;
  serviceChargePercent: number;
  baseDeliveryFee: number;
  freeDeliveryThreshold: number;
  deliveryZones: DeliveryZone[];
  heroSlides?: HeroOfferSlide[];
  pointsPerDollar: number;
  pointValueInCents: number;
  minRedeemPoints: number;
  maxRedeemPercent: number;
  paymentMethods: string[];
  announcementText?: string | null;
  autoAcceptOrders: boolean;
}

export interface FoodCategory {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface FoodCustomization {
  id: number;
  foodItemId: number;
  groupName: string;
  optionName: string;
  priceDelta: number;
  isDefault: boolean;
  isRequired: boolean;
}

export interface FoodAddon {
  id: number;
  foodItemId: number;
  name: string;
  price: number;
  isAvailable: boolean;
}

export interface FoodReview {
  id: number;
  foodItemId: number | null;
  orderId?: number | null;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface FoodItem {
  id: number;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  discountPercent: number;
  offerLabel?: string | null;
  imageUrl: string;
  isAvailable: boolean;
  isFeatured: boolean;
  isVegetarian: boolean;
  stockQuantity: number;
  prepTimeMinutes: number;
  calories?: number | null;
  ingredients: string[];
  allergens: string[];
  spiceLevels: string[];
  ratingAvg: number;
  ratingCount: number;
  customizations: FoodCustomization[];
  addons: FoodAddon[];
  reviews?: FoodReview[];
}

export interface CartItem {
  cartKey: string;
  foodItem: FoodItem;
  quantity: number;
  selectedCustomizations: Array<{ group: string; option: string; priceDelta: number }>;
  selectedAddons: Array<{ name: string; price: number }>;
  spiceLevel: string;
  specialInstructions: string;
  unitPrice: number;
}

export interface RestaurantTable {
  id: number;
  tableNumber: string;
  label: string;
  capacity: number;
  zone: string;
  status: string;
  posX: number;
  posY: number;
  shape: string;
  assignedStaffId?: number | null;
  currentGuestName?: string | null;
  activeOrderId?: number | null;
  qrToken?: string;
  qrPath?: string;
  scansCount?: number;
}

export interface OrderItemData {
  id: number;
  foodItemId?: number | null;
  foodName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  selectedCustomizations: Array<{ group: string; option: string; priceDelta: number }>;
  selectedAddons: Array<{ name: string; price: number }>;
  spiceLevel?: string | null;
  specialInstructions?: string | null;
}

export interface OrderStatusHistoryEntry {
  id: number;
  status: OrderStageKey;
  note?: string | null;
  updatedBy: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  transactionRef: string;
  method: string;
  amount: number;
  splitIndex: number;
  status: string;
  verifiedByServer: boolean;
  createdAt: string;
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  deliveryFee: number;
  discountAmount: number;
  tipAmount: number;
  totalAmount: number;
  issuedAt: string;
}

export interface DeliveryAssignmentData {
  id: number;
  driverStaffId?: number | null;
  driverName?: string | null;
  driverPhone?: string | null;
  deliveryStatus: string;
  estimatedDeliveryMinutes: number;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
}

export interface OrderData {
  id: number;
  orderNumber: string;
  trackingToken: string;
  tableId?: number | null;
  tableNumber?: string | null;
  orderType: OrderType;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  deliveryAddress?: string | null;
  deliveryZone?: string | null;
  deliveryNotes?: string | null;
  status: OrderStageKey;
  rejectionReason?: string | null;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  manualDiscountPercent?: number;
  manualDiscountLabel?: string | null;
  loyaltyDiscount: number;
  pointsRedeemed: number;
  pointsEarned: number;
  taxAmount: number;
  serviceCharge: number;
  deliveryFee: number;
  tipAmount: number;
  totalAmount: number;
  promoCode?: string | null;
  estimatedPrepMinutes: number;
  splitCount: number;
  specialInstructions?: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItemData[];
  statusHistory: OrderStatusHistoryEntry[];
  payments?: PaymentRecord[];
  invoice?: InvoiceRecord | null;
  deliveryAssignment?: DeliveryAssignmentData | null;
}

export interface WaiterRequestData {
  id: number;
  tableId?: number | null;
  tableNumber: string;
  requestType: string;
  note?: string | null;
  status: 'pending' | 'acknowledged' | 'resolved';
  assignedStaffId?: number | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  shiftStatus: string;
  assignedZone?: string | null;
  ordersHandled: number;
  avgServeMinutes: number;
}

export interface CustomerProfile {
  id: number;
  name: string;
  email?: string | null;
  phone: string;
  birthday?: string | null;
  referralCode?: string | null;
  membershipTier: string;
  totalPoints: number;
  lifetimeSpend: number;
  totalOrders: number;
  addresses: Array<{
    id: number;
    label: string;
    street: string;
    apartment?: string | null;
    city: string;
    zone: string;
    instructions?: string | null;
    isDefault: boolean;
  }>;
  pointsLedger: Array<{
    id: number;
    pointsDelta: number;
    type: string;
    description: string;
    createdAt: string;
  }>;
}

export interface PromotionData {
  id: number;
  code: string;
  title: string;
  description: string;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  isActive: boolean;
}

export interface RewardData {
  id: number;
  title: string;
  description: string;
  pointsCost: number;
  discountType: string;
  discountValue: number;
  minOrderAmount: number;
  voucherCode: string;
  isActive: boolean;
}

export interface AnalyticsSummary {
  totalSales: number;
  todaySales: number;
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  pendingOrders: number;
  totalCustomers: number;
  totalTables: number;
  availableTables: number;
  occupiedTables: number;
  avgPrepMinutes: number;
  avgCompletionMinutes: number;
  bestSellingItems: Array<{ name: string; quantity: number; revenue: number }>;
  leastSellingItems: Array<{ name: string; quantity: number; revenue: number }>;
  lowStockItems: Array<{ id: number; name: string; stockQuantity: number }>;
  dailySales: Array<{ date: string; revenue: number; orders: number }>;
  paymentBreakdown: Array<{ method: string; count: number; amount: number }>;
  staffPerformance: Array<{ name: string; role: string; ordersHandled: number; avgServeMinutes: number }>;
}
