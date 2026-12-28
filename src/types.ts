export type ProductStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type UserRole = 'customer' | 'manager' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type PaymentMethod = 'cod' | 'cash_counter' | 'wallet' | 'mobile_banking';
export type PaymentStatus = 'unpaid' | 'cash_collected' | 'paid' | 'refunded';
export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
export type DeliveryZone = 'inside_dhaka' | 'outside_dhaka';
export type MobilePaymentProvider = 'bkash' | 'nagad' | 'rocket';
export type CashTxType =
  | 'cash_in'
  | 'cash_out'
  | 'cod_settlement'
  | 'wallet_credit'
  | 'wallet_debit'
  | 'refund';

export type CouponDiscountType = 'percent' | 'fixed';
export type SupportType = 'message' | 'review';
export type SupportStatus = 'open' | 'replied' | 'resolved';
export type AuditTargetType =
  | 'product'
  | 'order'
  | 'user'
  | 'cash'
  | 'coupon'
  | 'support'
  | 'settings'
  | 'security'
  | 'media'
  | 'notification'
  | 'whatsapp';

export interface ProductColor {
  name: string;
  hex: string;
  imageUrl?: string;
  price?: number;
  stock?: number;
}

export interface Product {
  id: string;
  title: string;
  titleBn?: string;
  category: string;
  brand: string;
  price: number;
  compareAtPrice?: number;
  flashSalePrice?: number;
  flashSaleEndsAt?: string;
  bundleLabel?: string;
  warrantyText?: string;
  minBargainPrice?: number;
  stock: number;
  status: ProductStatus;
  description: string;
  descriptionBn?: string;
  imageUrl: string;
  photoLink: string;
  videoLink: string;
  galleryImages: string[];
  colors?: ProductColor[];
  featured: boolean;
  isActive: boolean;
  sortOrder: number;
  sellerId?: string;
  sellerShopName?: string;
  resellerPrice?: number;
  suggestedSellMin?: number;
  suggestedSellMax?: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  packagingCost?: number;
  resellerBadge?: 'trending' | 'winning' | 'none';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  status: UserStatus;
  cashBalance: number;
  loyaltyPoints?: number;
  lastWalletOrderId?: string;
  photoURL: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  selectedColor?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  deliveryZone?: DeliveryZone;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  couponCode?: string;
  walletUsedAmount?: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  mobilePaymentProvider?: MobilePaymentProvider;
  senderNumber?: string;
  transactionId?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  cashCollectedAmount: number;
  courierName?: string;
  courierTrackingId?: string;
  courierBookedAt?: string;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingDoc {
  id?: string;
  orderId: string;
  orderNumber: string;
  customerLabel: string;
  deliveryZone: DeliveryZone;
  itemsSummary: string;
  itemCount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  mobilePaymentProvider?: MobilePaymentProvider;
  transactionId?: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  courierName?: string;
  courierTrackingId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  productTitle: string;
  userId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  photoUrl?: string;
  photoDataUrl?: string;
  orderId?: string;
  orderTrackingId?: string;
  verifiedPurchase?: boolean;
  approved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RestockAlert {
  id: string;
  productId: string;
  productTitle: string;
  colorName?: string;
  contactPhone: string;
  status: 'pending' | 'notified';
  createdAt?: unknown;
}

export interface CashTransaction {
  id: string;
  type: CashTxType;
  amount: number;
  category: string;
  note: string;
  referenceId: string;
  recordedByUid: string;
  recordedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  announcement: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  logoUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  currencySymbol: string;
  deliveryFee: number;
  deliveryFeeInsideDhaka?: number;
  deliveryFeeOutsideDhaka?: number;
  freeDeliveryThreshold: number;
  bkashNumber?: string;
  nagadNumber?: string;
  rocketNumber?: string;
  flashSaleTitle?: string;
  flashSaleEndsAt?: string;
  contactPhone: string;
  contactEmail: string;
  cashDrawerOpeningBalance: number;
  loyaltyCashbackPercent?: number;
  loyaltyMinCashback?: number;
  loyaltyTakaPerPoint?: number;
  loyaltyPointValueTaka?: number;
  resellerPackagingCharge?: number;
  resellerWholesaleMinQty?: number;
  resellerMinWithdraw?: number;
  resellerTrendingTitle?: string;
  resellerTrendingSubtitle?: string;
  resellerTrendingEndsAt?: string;
  resellerCommunityTelegram?: string;
  resellerCommunityFacebook?: string;
  resellerGuideVideoUrl?: string;
  resellerGuideText?: string;
  resellerPackagePlansJson?: string;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number;
  usageCount: number;
  isActive: boolean;
  expiresAtText: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportMessage {
  id: string;
  userId: string;
  senderName: string;
  senderEmail: string;
  senderPhone: string;
  productId: string;
  productTitle: string;
  type: SupportType;
  rating: number;
  subject: string;
  message: string;
  adminReply: string;
  status: SupportStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface AdminSystemConfig {
  bkashEnabled: boolean;
  bkashNumber: string;
  nagadEnabled: boolean;
  nagadNumber: string;
  cardGatewayEnabled: boolean;
  cardGatewayName: string;
  courierEnabled: boolean;
  courierProvider: 'steadfast' | 'pathao' | 'redx' | 'custom';
  courierStoreId: string;
  webhookUrl: string;
  lowStockThreshold: number;
  autoInvoiceEnabled: boolean;
  smsAlertEnabled: boolean;
  emailAlertEnabled: boolean;
  pushAlertEnabled: boolean;
  alertEmail: string;
  branchName: string;
  branchAddress: string;
  defaultLanguage: 'bn' | 'en';
  aiChatbotEnabled: boolean;
  aiAutoRecommend: boolean;
  fraudCheckEnabled: boolean;
  requireVerifiedOrder: boolean;
  updatedAt?: unknown;
}

export interface WhatsAppContact {
  id: string;
  name: string;
  whatsappNumber: string;
  rawPhone: string;
  tag: 'regular' | 'vip' | 'order_customer' | 'lead';
  note: string;
  lastNotifiedText: string;
  addedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NotificationType = 'offer' | 'order_update' | 'alert' | 'general';
export type NotificationLinkTarget = 'none' | 'catalog' | 'media-hub' | 'cart' | 'account';

export interface StoreNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  linkTarget: NotificationLinkTarget;
  isActive: boolean;
  sentByUid: string;
  sentByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
  unitPriceOverride?: number;
}

export type SellerApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface SellerApplication {
  id: string;
  applicantName: string;
  shopName: string;
  phone: string;
  email?: string;
  city: string;
  category: string;
  message?: string;
  userId: string;
  status: SellerApplicationStatus;
  sellerUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ResellerPackageTier = 'starting' | 'full_access' | 'business_launch';

export interface SellerProfile {
  uid: string;
  appId?: string;
  shopName: string;
  ownerName: string;
  phone: string;
  email?: string;
  city: string;
  category: string;
  status: 'active' | 'suspended';
  packageTier?: ResellerPackageTier;
  accessDays?: number;
  expiresAt?: string;
  moderatorEmails?: string[];
  apiKey?: string;
  apiDomains?: string[];
  apiAutoOrderPlace?: boolean;
  apiDeliveryChargePayer?: 'customer' | 'reseller';
  apiLastUsedAt?: string;
  apiTotalOrders?: number;
  apiFailedOrders?: number;
  approvedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SellerStatusDoc {
  appId: string;
  shopName: string;
  city: string;
  category: string;
  status: SellerApplicationStatus;
  hasSellerAccount: boolean;
  updatedAt?: unknown;
}

export type ResellerDeliveryChargeRule = 'customer_cod' | 'customer_upfront' | 'reseller_bears';
export type ResellerWithdrawalMethod = 'bkash' | 'nagad' | 'rocket' | 'bank';
export type ResellerWithdrawalStatus = 'pending' | 'approved' | 'paid' | 'rejected';
export type ResellerProductRequestStatus = 'pending' | 'reviewing' | 'approved' | 'rejected';
export type ResellerAdvancePaymentStatus = 'pending' | 'verified' | 'rejected';

export interface ResellerOrderItem {
  productId: string;
  title: string;
  selectedColor?: string;
  quantity: number;
  baseUnitPrice: number;
  imageUrl?: string;
}

export interface ResellerOrder {
  id: string;
  orderNumber: string;
  resellerUid: string;
  resellerShopName: string;
  resellerName: string;
  productId: string;
  productTitle: string;
  selectedColor?: string;
  quantity: number;
  items?: ResellerOrderItem[];
  baseUnitPrice: number;
  resellerUnitPrice: number;
  profitAmount: number;
  deliveryZone: DeliveryZone;
  deliveryFee: number;
  packagingCharge?: number;
  deliveryChargeRule?: ResellerDeliveryChargeRule;
  fullAdvancePaid?: boolean;
  courierCodAmount?: number;
  advanceOrderCharge?: number;
  advancePaymentMethod?: 'mobile_banking' | 'order_balance';
  advancePaymentProvider?: MobilePaymentProvider;
  advanceSenderNumber?: string;
  advanceTransactionId?: string;
  advancePaymentStatus?: ResellerAdvancePaymentStatus;
  division?: string;
  district?: string;
  thana?: string;
  customerNote?: string;
  customerTotal: number;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  note?: string;
  orderStatus: OrderStatus;
  courierName?: string;
  courierTrackingId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResellerWithdrawal {
  id: string;
  resellerUid: string;
  resellerShopName: string;
  resellerName: string;
  resellerPhone: string;
  method: ResellerWithdrawalMethod;
  accountNumber: string;
  amount: number;
  note?: string;
  status: ResellerWithdrawalStatus;
  trxId?: string;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResellerProductRequest {
  id: string;
  resellerUid: string;
  resellerShopName: string;
  resellerName: string;
  resellerPhone: string;
  name: string;
  imageUrl?: string;
  details: string;
  buyPrice?: string;
  sellPrice?: string;
  supplierLink?: string;
  note?: string;
  status: ResellerProductRequestStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ResellerWalletEntryType =
  | 'order_topup'
  | 'transfer_to_order'
  | 'transfer_to_earning'
  | 'admin_credit'
  | 'admin_debit';

export interface ResellerWalletEntry {
  id: string;
  resellerUid: string;
  resellerShopName: string;
  resellerName: string;
  resellerPhone?: string;
  entryType: ResellerWalletEntryType;
  amount: number;
  provider?: 'bkash' | 'nagad' | 'rocket';
  senderNumber?: string;
  trxId?: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResellerPackageRequest {
  id: string;
  resellerUid: string;
  resellerShopName: string;
  resellerName: string;
  resellerPhone?: string;
  targetTier: ResellerPackageTier;
  actionType: 'renew' | 'upgrade';
  amount: number;
  durationDays: number;
  provider: 'bkash' | 'nagad' | 'rocket';
  senderNumber: string;
  trxId: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResellerModerator {
  id: string;
  resellerUid: string;
  resellerShopName: string;
  moderatorEmail: string;
  moderatorName: string;
  isActive: boolean;
  addedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
