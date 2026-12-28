import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Banknote,
  BarChart3,
  Bell,
  Bot,
  Building2,
  Check,
  CreditCard,
  Edit3,
  FileText,
  Gift,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  Package,
  Percent,
  Plug,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AdminSystemConfig,
  AuditLog,
  CashTransaction,
  CashTxType,
  Coupon,
  NotificationLinkTarget,
  NotificationType,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductReview,
  ResellerOrder,
  ResellerPackageRequest,
  ResellerPackageTier,
  ResellerProductRequest,
  ResellerProductRequestStatus,
  ResellerWalletEntry,
  ResellerWithdrawal,
  ResellerWithdrawalMethod,
  ResellerWithdrawalStatus,
  RestockAlert,
  SellerApplication,
  SellerApplicationStatus,
  SellerProfile,
  StoreNotification,
  StoreSettings,
  SupportMessage,
  SupportStatus,
  UserProfile,
  UserRole,
  UserStatus,
  WhatsAppContact,
} from '../../types';
import {
  formatMoney,
  getAllProductImages,
  getPrimaryProductImage,
  resolveDisplayImageUrl,
  uploadImageAsset,
} from '../../lib/media';
import {
  calculateOrderCashback,
  calculateOrderLoyaltyReward,
  getLoyaltyRates,
} from '../../lib/loyalty';
import { getOrderProductCashback } from '../../lib/commerce';
import {
  DEFAULT_RESELLER_PACKAGE_TIERS,
  PackageTierSpec,
  parseResellerPackages,
  serializeResellerPackages,
} from '../../lib/resellerPackages';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { ProductMediaArtwork } from '../ProductMediaArtwork';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { ProductEditorModal } from './ProductEditorModal';
import { BulkProductEditor } from './BulkProductEditor';
import { ProfitAnalyticsCard } from '../ProfitAnalyticsCard';
import { computeResellerOrderRisk } from '../../lib/orderRisk';
import { WhatsAppTab } from './WhatsAppTab';
import {
  AiToolsTab,
  AnalyticsTab,
  AutomationNotificationsTab,
  IntegrationsBusinessTab,
  MarketingTab,
  MediaLibraryTab,
  SalesSevenDayChart,
  SecurityBackupTab,
  SupportTab,
} from './AdminModules';

type AdminTab =
  | 'overview'
  | 'whatsapp'
  | 'media'
  | 'products'
  | 'orders'
  | 'cash'
  | 'marketing'
  | 'analytics'
  | 'support'
  | 'automation'
  | 'ai'
  | 'integrations'
  | 'security'
  | 'users'
  | 'sellers'
  | 'settings';

const ORDER_STATUS_BN: Record<OrderStatus, string> = {
  pending: 'অপেক্ষমাণ',
  confirmed: 'নিশ্চিত',
  shipped: 'পাঠানো হয়েছে',
  delivered: 'ডেলিভারি সম্পন্ন',
  cancelled: 'বাতিল',
};

const PAYMENT_STATUS_BN: Record<PaymentStatus, string> = {
  unpaid: 'অপরিশোধিত',
  cash_collected: 'ক্যাশ সংগৃহীত',
  paid: 'পরিশোধিত',
  refunded: 'ফেরত',
};

const PRODUCT_STATUS_BN: Record<string, string> = {
  in_stock: 'স্টকে আছে',
  low_stock: 'সীমিত',
  out_of_stock: 'শেষ',
};

const ROLE_BN: Record<UserRole, string> = {
  customer: 'ক্রেতা',
  manager: 'ম্যানেজার',
  admin: 'অ্যাডমিন',
};

const USER_STATUS_BN: Record<UserStatus, string> = {
  active: 'সক্রিয়',
  suspended: 'স্থগিত',
};

const CASH_TX_BN: Record<CashTxType, string> = {
  cash_in: 'ক্যাশ জমা (+)',
  cash_out: 'ক্যাশ খরচ (-)',
  cod_settlement: 'সিওডি ক্যাশ (+)',
  wallet_credit: 'ওয়ালেট জমা (+)',
  wallet_debit: 'ওয়ালেট কর্তন (-)',
  refund: 'ফেরত (-)',
};

const PAYMENT_METHOD_BN: Record<string, string> = {
  cod: 'ক্যাশ অন ডেলিভারি',
  cash_counter: 'দোকান থেকে পিকআপ',
  wallet: 'ক্যাশ ওয়ালেট',
  mobile_banking: 'মোবাইল ব্যাংকিং',
};

const ORDER_STATUS_EN: Record<OrderStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const PAYMENT_STATUS_EN: Record<PaymentStatus, string> = {
  unpaid: 'Unpaid',
  cash_collected: 'Cash Collected',
  paid: 'Paid',
  refunded: 'Refunded',
};

const PAYMENT_METHOD_EN: Record<string, string> = {
  cod: 'Cash on Delivery',
  cash_counter: 'Store Pickup',
  wallet: 'Cash Wallet',
  mobile_banking: 'Mobile Banking',
};

function computeOrderRisk(
  order: Order,
  allOrders: Order[],
  fraudProtectionEnabled: boolean
): { level: 'low' | 'medium' | 'high'; label: string; reasons: string[] } {
  if (!fraudProtectionEnabled) {
    return { level: 'low', label: 'স্বাভাবিক', reasons: [] };
  }
  let score = 0;
  const reasons: string[] = [];

  const sameCustomerOrders = allOrders.filter(
    (o) =>
      o.userId === order.userId ||
      (o.customerPhone && order.customerPhone && o.customerPhone === order.customerPhone)
  );
  const getMs = (ts: unknown): number => {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (typeof ts === 'string') return Date.parse(ts) || 0;
    if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
      return (ts as { toMillis: () => number }).toMillis();
    }
    return 0;
  };
  const currentMs = getMs(order.createdAt);
  const isDuplicate24h = sameCustomerOrders.some((o) => {
    if (o.id === order.id) return false;
    const otherMs = getMs(o.createdAt);
    return !currentMs || !otherMs ? false : Math.abs(currentMs - otherMs) <= 24 * 60 * 60 * 1000;
  });
  const cancelledCount = sameCustomerOrders.filter((o) => o.orderStatus === 'cancelled').length;
  const deliveredCount = sameCustomerOrders.filter((o) => o.orderStatus === 'delivered').length;

  if (isDuplicate24h) {
    score += 25;
    reasons.push('২৪ ঘণ্টায় ডুপ্লিকেট অর্ডার');
  }
  if (cancelledCount >= 2) {
    score += 45;
    reasons.push(`${cancelledCount}টি পূর্বের অর্ডার বাতিল`);
  } else if (cancelledCount === 1 && deliveredCount === 0) {
    score += 20;
    reasons.push('আগের ১টি অর্ডার বাতিল');
  }

  if (order.paymentMethod === 'cod' && order.totalAmount >= 5000 && deliveredCount === 0) {
    score += 25;
    reasons.push('প্রথম বড় অঙ্কের COD অর্ডার');
  }

  const addrLen = (order.shippingAddress || '').trim().length;
  if (addrLen < 12) {
    score += 25;
    reasons.push('অসম্পূর্ণ/সংক্ষিপ্ত ঠিকানা');
  }

  const digits = (order.customerPhone || '').replace(/\D/g, '');
  if (digits.length < 10 || /^(\d)\1{5,}$/.test(digits)) {
    score += 35;
    reasons.push('সন্দেহজনক ফোন নম্বর');
  }

  if (score >= 45) return { level: 'high', label: 'উচ্চ ঝুঁকি', reasons };
  if (score >= 20) return { level: 'medium', label: 'মাঝারি ঝুঁকি', reasons };
  return { level: 'low', label: 'নিরাপদ', reasons };
}

interface AdminPanelProps {
  products: Product[];
  users: UserProfile[];
  orders: Order[];
  cashTransactions: CashTransaction[];
  coupons: Coupon[];
  supportMessages: SupportMessage[];
  notifications: StoreNotification[];
  whatsappContacts: WhatsAppContact[];
  auditLogs: AuditLog[];
  productReviews?: ProductReview[];
  restockAlerts?: RestockAlert[];
  sellerApplications?: SellerApplication[];
  resellers?: SellerProfile[];
  resellerOrders?: ResellerOrder[];
  resellerWithdrawals?: ResellerWithdrawal[];
  resellerProductRequests?: ResellerProductRequest[];
  resellerWalletEntries?: ResellerWalletEntry[];
  resellerPackageRequests?: ResellerPackageRequest[];
  settings: StoreSettings;
  systemConfig: AdminSystemConfig;
  currentAdmin: UserProfile;
  onExitAdmin: () => void;
  onSignOut: () => Promise<void>;
  onSaveProduct: (product: Product) => Promise<void>;
  onUpdateProductPrice: (product: Product, newPrice: number) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSyncSupplierProducts?: () => Promise<{
    count: number;
    created: number;
    updated: number;
    deliveryCharges?: { insideDhaka?: number; outsideDhaka?: number };
  }>;
  onCheckSupplierOrderStatus?: (
    orderId: string,
    byExternal?: boolean
  ) => Promise<Record<string, unknown>>;
  onUpdateUser: (
    userId: string,
    updates: {
      displayName: string;
      phone: string;
      address: string;
      role: UserRole;
      status: UserStatus;
      cashBalance: number;
      loyaltyPoints?: number;
    },
    cashDeltaNote?: string
  ) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    updates: {
      orderStatus: OrderStatus;
      paymentStatus: PaymentStatus;
      cashCollectedAmount: number;
      deliveryFee: number;
      totalAmount: number;
      shippingAddress: string;
      adminNote: string;
    },
    logCashSettlement?: boolean
  ) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onAddCashTx: (tx: {
    type: CashTxType;
    amount: number;
    category: string;
    note: string;
    referenceId: string;
  }) => Promise<void>;
  onDeleteCashTx: (txId: string) => Promise<void>;
  onSaveSettings: (nextSettings: StoreSettings) => Promise<void>;
  onSaveCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
  onUpdateSupport: (
    messageId: string,
    updates: { adminReply: string; status: SupportStatus }
  ) => Promise<void>;
  onDeleteSupport: (messageId: string) => Promise<void>;
  onSaveSystemConfig: (nextConfig: AdminSystemConfig) => Promise<void>;
  onSendNotification: (payload: {
    title: string;
    message: string;
    type: NotificationType;
    linkTarget: NotificationLinkTarget;
  }) => Promise<void>;
  onToggleNotification: (id: string, isActive: boolean) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onSaveWhatsAppContact: (payload: {
    id?: string;
    name: string;
    rawPhone: string;
    whatsappNumber: string;
    tag: WhatsAppContact['tag'];
    note: string;
  }) => Promise<void>;
  onImportWhatsAppContacts: (
    items: Array<{
      name: string;
      rawPhone: string;
      whatsappNumber: string;
      tag: WhatsAppContact['tag'];
      note: string;
    }>
  ) => Promise<void>;
  onMarkWhatsAppNotified: (contactIds: string[], label?: string) => Promise<void>;
  onDeleteWhatsAppContact: (contactId: string) => Promise<void>;
  onBookOrderCourier: (
    order: Order
  ) => Promise<{ courierName: string; trackingId: string; mode: string }>;
  onGrantOrderReward: (
    order: Order
  ) => Promise<{ cashReward: number; pointsEarned: number }>;
  onUpdateProductReview?: (
    reviewId: string,
    updates: {
      reviewerName: string;
      rating: number;
      comment: string;
      approved: boolean;
    }
  ) => Promise<void>;
  onDeleteProductReview?: (reviewId: string) => Promise<void>;
  onDeleteRestockAlert?: (alertId: string) => Promise<void>;
  onUpdateSellerApplicationStatus?: (
    appId: string,
    status: SellerApplicationStatus
  ) => Promise<void>;
  onDeleteSellerApplication?: (appId: string) => Promise<void>;
  onUpdateResellerOrder?: (
    orderId: string,
    updates: {
      orderStatus: OrderStatus;
      courierName?: string;
      courierTrackingId?: string;
      baseUnitPrice?: number;
      resellerUnitPrice?: number;
      deliveryFee?: number;
      packagingCharge?: number;
      profitAmount?: number;
      advancePaymentStatus?: 'pending' | 'verified' | 'rejected';
      customerName?: string;
      customerPhone?: string;
      shippingAddress?: string;
      note?: string;
    }
  ) => Promise<void>;
  onDeleteResellerOrder?: (orderId: string) => Promise<void>;
  onUpdateResellerWithdrawal?: (
    withdrawId: string,
    updates: {
      status: ResellerWithdrawalStatus;
      amount?: number;
      method?: ResellerWithdrawalMethod;
      accountNumber?: string;
      trxId?: string;
      adminNote?: string;
    }
  ) => Promise<void>;
  onDeleteResellerWithdrawal?: (withdrawId: string) => Promise<void>;
  onUpdateResellerProductRequest?: (
    requestId: string,
    updates: {
      status: ResellerProductRequestStatus;
      adminNote?: string;
    }
  ) => Promise<void>;
  onDeleteResellerProductRequest?: (requestId: string) => Promise<void>;
  onUpdateResellerWalletEntry?: (
    entryId: string,
    updates: { status: 'pending' | 'approved' | 'rejected'; adminNote?: string }
  ) => Promise<void>;
  onDeleteResellerWalletEntry?: (entryId: string) => Promise<void>;
  onUpdateResellerPackageRequest?: (
    requestId: string,
    updates: { status: 'pending' | 'approved' | 'rejected'; adminNote?: string }
  ) => Promise<void>;
  onDeleteResellerPackageRequest?: (requestId: string) => Promise<void>;
  onUpdateSellerProfile?: (
    sellerUid: string,
    updates: {
      ownerName: string;
      shopName: string;
      phone: string;
      city: string;
      category: string;
      status: 'active' | 'suspended';
      packageTier?: ResellerPackageTier;
      accessDays?: number;
      expiresAt?: string;
    }
  ) => Promise<void>;
  onResetAllBusinessData: () => Promise<{ deletedCount: number; failedCollections: string[] } | void>;
}

export function AdminPanel({
  products,
  users,
  orders,
  cashTransactions,
  coupons,
  supportMessages,
  notifications,
  whatsappContacts,
  auditLogs,
  productReviews = [],
  restockAlerts = [],
  sellerApplications = [],
  resellers = [],
  resellerOrders = [],
  resellerWithdrawals = [],
  resellerProductRequests = [],
  resellerWalletEntries = [],
  resellerPackageRequests = [],
  settings,
  systemConfig,
  currentAdmin,
  onExitAdmin,
  onSignOut,
  onSaveProduct,
  onUpdateProductPrice,
  onDeleteProduct,
  onSyncSupplierProducts,
  onCheckSupplierOrderStatus,
  onUpdateUser,
  onUpdateOrder,
  onDeleteOrder,
  onAddCashTx,
  onDeleteCashTx,
  onSaveSettings,
  onSaveCoupon,
  onDeleteCoupon,
  onUpdateSupport,
  onDeleteSupport,
  onSaveSystemConfig,
  onSendNotification,
  onToggleNotification,
  onDeleteNotification,
  onSaveWhatsAppContact,
  onImportWhatsAppContacts,
  onMarkWhatsAppNotified,
  onDeleteWhatsAppContact,
  onBookOrderCourier,
  onGrantOrderReward,
  onUpdateProductReview,
  onDeleteProductReview,
  onDeleteRestockAlert,
  onUpdateSellerApplicationStatus,
  onDeleteSellerApplication,
  onUpdateResellerOrder,
  onDeleteResellerOrder,
  onUpdateResellerWithdrawal,
  onDeleteResellerWithdrawal,
  onUpdateResellerProductRequest,
  onDeleteResellerProductRequest,
  onUpdateResellerWalletEntry,
  onDeleteResellerWalletEntry,
  onUpdateResellerPackageRequest,
  onDeleteResellerPackageRequest,
  onUpdateSellerProfile,
  onResetAllBusinessData,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sellerStatusFilter, setSellerStatusFilter] = useState<'all' | SellerApplicationStatus>('all');
  const [resellerSubTab, setResellerSubTab] = useState<
    | 'applications'
    | 'resellers'
    | 'orders'
    | 'withdrawals'
    | 'wallet'
    | 'packages'
    | 'requests'
    | 'settings'
  >('applications');
  const [resellerOrderFilter, setResellerOrderFilter] = useState<'all' | OrderStatus>('all');
  const [withdrawFilter, setWithdrawFilter] = useState<'all' | ResellerWithdrawalStatus>('all');
  const [courierDrafts, setCourierDrafts] = useState<
    Record<string, { courierName: string; courierTrackingId: string }>
  >({});
  const [editingResellerOrderId, setEditingResellerOrderId] = useState<string | null>(null);
  const [resellerOrderDraft, setResellerOrderDraft] = useState<{
    orderStatus: OrderStatus;
    courierName: string;
    courierTrackingId: string;
    baseUnitPrice: string;
    resellerUnitPrice: string;
    deliveryFee: string;
    packagingCharge: string;
    profitAmount: string;
    advancePaymentStatus: 'pending' | 'verified' | 'rejected';
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    note: string;
  } | null>(null);
  const [editingSellerUid, setEditingSellerUid] = useState<string | null>(null);
  const [sellerProfileDraft, setSellerProfileDraft] = useState<{
    ownerName: string;
    shopName: string;
    phone: string;
    city: string;
    category: string;
    status: 'active' | 'suspended';
    packageTier: ResellerPackageTier;
    accessDays: string;
  } | null>(null);
  const [withdrawDrafts, setWithdrawDrafts] = useState<
    Record<string, { status: ResellerWithdrawalStatus; amount: string; method: ResellerWithdrawalMethod; accountNumber: string; trxId: string; adminNote: string }>
  >({});
  const [requestDrafts, setRequestDrafts] = useState<
    Record<string, { status: ResellerProductRequestStatus; adminNote: string }>
  >({});
  const [walletEntryDrafts, setWalletEntryDrafts] = useState<
    Record<string, { status: 'pending' | 'approved' | 'rejected'; adminNote: string }>
  >({});
  const [pkgRequestDrafts, setPkgRequestDrafts] = useState<
    Record<string, { status: 'pending' | 'approved' | 'rejected'; adminNote: string }>
  >({});
  const [savingResellerSettings, setSavingResellerSettings] = useState(false);
  const [savingResellerOrderId, setSavingResellerOrderId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [overviewResetStep, setOverviewResetStep] = useState<'idle' | 'confirm' | 'working'>('idle');

  // Product state
  const [productSearch, setProductSearch] = useState('');
  const [productViewMode, setProductViewMode] = useState<'list' | 'bulk'>('list');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [syncingSupplier, setSyncingSupplier] = useState(false);
  const [supplierSyncNote, setSupplierSyncNote] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [supplierOrderQueryId, setSupplierOrderQueryId] = useState('');
  const [supplierLookupByExternal, setSupplierLookupByExternal] = useState(false);
  const [supplierOrderChecking, setSupplierOrderChecking] = useState(false);
  const [supplierOrderResult, setSupplierOrderResult] = useState<Record<string, unknown> | null>(null);
  const [supplierOrderError, setSupplierOrderError] = useState('');

  // User state
  const [userSearch, setUserSearch] = useState('');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [userForm, setUserForm] = useState({
    displayName: '',
    phone: '',
    address: '',
    role: 'customer' as UserRole,
    status: 'active' as UserStatus,
    cashBalance: '0',
    loyaltyPoints: '0',
    cashAdjustNote: 'অ্যাডমিন ওয়ালেট সমন্বয়',
  });

  // Order & Invoice state
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [invoiceLang, setInvoiceLang] = useState<'bn' | 'en'>(
    systemConfig.defaultLanguage === 'en' ? 'en' : 'bn'
  );
  const [bookingOrderId, setBookingOrderId] = useState<string | null>(null);
  const [rewardingOrderId, setRewardingOrderId] = useState<string | null>(null);
  const [orderForm, setOrderForm] = useState({
    orderStatus: 'pending' as OrderStatus,
    paymentStatus: 'unpaid' as PaymentStatus,
    cashCollectedAmount: '0',
    deliveryFee: '0',
    totalAmount: '0',
    shippingAddress: '',
    adminNote: '',
    logCashSettlement: false,
  });

  // Cash state
  const [cashForm, setCashForm] = useState({
    type: 'cash_in' as CashTxType,
    amount: '',
    category: 'কাউন্টার বিক্রয়',
    note: '',
    referenceId: '',
  });

  // Settings & SEO state
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const heroFileRef = useRef<HTMLInputElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  // Reseller Membership Package Plans editor state
  const [pkgPlansDraft, setPkgPlansDraft] = useState<PackageTierSpec[]>(() =>
    parseResellerPackages(settings)
  );
  const [savingPkgPlans, setSavingPkgPlans] = useState(false);
  const [pkgSaveFeedback, setPkgSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setPkgPlansDraft(parseResellerPackages(settings));
  }, [settings.resellerPackagePlansJson]);

  const handleSavePackagePlans = async () => {
    setSavingPkgPlans(true);
    setPkgSaveFeedback(null);
    try {
      const json = serializeResellerPackages(pkgPlansDraft);
      const nextSettings: StoreSettings = {
        ...settingsForm,
        resellerPackagePlansJson: json,
      };
      await onSaveSettings(nextSettings);
      setSettingsForm(nextSettings);
      setPkgSaveFeedback({
        type: 'ok',
        text: 'মেম্বারশিপ প্যাকেজগুলো সফলভাবে সেভ হয়েছে — রিসেলার প্যানেলে সাথে সাথে আপডেট দেখাবে।',
      });
      showToast('মেম্বারশিপ প্যাকেজগুলো সফলভাবে সেভ হয়েছে');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'মেম্বারশিপ প্যাকেজ সেভ করা যায়নি';
      setPkgSaveFeedback({ type: 'err', text: msg });
      showToast(msg);
    } finally {
      setSavingPkgPlans(false);
    }
  };

  // Product Review Edit state
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [reviewDraft, setReviewDraft] = useState<{
    reviewerName: string;
    rating: number;
    comment: string;
    approved: boolean;
  } | null>(null);
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3500);
  };

  const handleSettingsImageUpload = async (
    file: File | undefined,
    target: 'heroImageUrl' | 'logoUrl'
  ) => {
    if (!file) return;
    if (target === 'heroImageUrl') setUploadingHero(true);
    else setUploadingLogo(true);
    try {
      const url = await uploadImageAsset(file);
      setSettingsForm((s) => ({ ...s, [target]: url }));
      showToast('ছবি আপলোড হয়েছে — এখন "সেটিংস সংরক্ষণ" বাটনে ক্লিক করুন');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি');
    } finally {
      if (target === 'heroImageUrl') setUploadingHero(false);
      else setUploadingLogo(false);
    }
  };

  // Financial & Live Metrics
  const financials = useMemo(() => {
    const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
    const orderRevenue = validOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);
    const collectedFromOrders = orders.reduce((sum, o) => sum + (o.cashCollectedAmount || 0), 0);
    const cashInflows = cashTransactions
      .filter(
        (t) => t.type === 'cash_in' || t.type === 'cod_settlement' || t.type === 'wallet_credit'
      )
      .reduce((sum, t) => sum + t.amount, 0);
    const cashOutflows = cashTransactions
      .filter((t) => t.type === 'cash_out' || t.type === 'wallet_debit' || t.type === 'refund')
      .reduce((sum, t) => sum + t.amount, 0);
    const netDrawerCash = (settings.cashDrawerOpeningBalance || 0) + cashInflows - cashOutflows;
    const totalCustomerWallets = users.reduce((sum, u) => sum + (u.cashBalance || 0), 0);
    const inventoryValuation = products.reduce(
      (sum, p) => sum + (p.price || 0) * (p.stock || 0),
      0
    );
    const deliveredOrders = orders.filter((o) => o.orderStatus === 'delivered').length;
    const deliveryRate =
      validOrders.length > 0 ? Math.round((deliveredOrders / validOrders.length) * 100) : 0;

    return {
      orderRevenue,
      collectedFromOrders,
      cashInflows,
      cashOutflows,
      netDrawerCash,
      totalCustomerWallets,
      inventoryValuation,
      deliveryRate,
      validOrdersCount: validOrders.length,
    };
  }, [orders, cashTransactions, settings.cashDrawerOpeningBalance, users, products]);

  const alertCount = useMemo(() => {
    const pendingOrders = orders.filter((o) => o.orderStatus === 'pending').length;
    const lowStock = products.filter((p) => p.stock <= systemConfig.lowStockThreshold).length;
    const openSupport = supportMessages.filter((m) => m.status === 'open').length;
    return pendingOrders + lowStock + openSupport;
  }, [orders, products, supportMessages, systemConfig.lowStockThreshold]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => orderFilter === 'all' || o.orderStatus === orderFilter);
  }, [orders, orderFilter]);

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
    { id: 'whatsapp', label: 'হোয়াটসঅ্যাপ নোটিফিকেশন', icon: MessageCircle },
    { id: 'media', label: 'মিডিয়া লাইব্রেরি', icon: ImageIcon },
    { id: 'products', label: 'প্রোডাক্ট ও দাম', icon: Package },
    { id: 'orders', label: 'অর্ডার ও ইনভয়েস', icon: ShoppingCart },
    { id: 'cash', label: 'পেমেন্ট ও ক্যাশ', icon: Banknote },
    { id: 'marketing', label: 'মার্কেটিং ও কুপন', icon: Percent },
    { id: 'analytics', label: 'রিপোর্ট ও অ্যানালিটিক্স', icon: BarChart3 },
    { id: 'support', label: 'সাপোর্ট ও রিভিউ', icon: MessageSquare },
    { id: 'automation', label: 'নোটিফিকেশন ও অটো', icon: Bell },
    { id: 'ai', label: 'এআই টুলস', icon: Sparkles },
    { id: 'integrations', label: 'ইন্টিগ্রেশন ও বিজনেস', icon: Plug },
    { id: 'security', label: 'সিকিউরিটি ও ব্যাকআপ', icon: Shield },
    { id: 'users', label: 'ব্যবহারকারী ও CRM', icon: Users },
    { id: 'sellers', label: 'রিসেলার অ্যাকাউন্ট', icon: Store },
    { id: 'settings', label: 'সেটিংস ও SEO', icon: Settings },
  ];

  // Core Modules Grid
  const coreModuleGrid: {
    tab: AdminTab;
    title: string;
    subtitle: string;
    icon: typeof ImageIcon;
  }[] = [
    {
      tab: 'whatsapp',
      title: 'হোয়াটসঅ্যাপ নোটিফিকেশন',
      subtitle: 'ক্রেতার নম্বর যোগ ও WhatsApp মেসেজ',
      icon: MessageCircle,
    },
    {
      tab: 'media',
      title: 'মিডিয়া লাইব্রেরি',
      subtitle: 'ছবি, ড্রাইভ ভিডিও ও ফাইল আপলোড',
      icon: ImageIcon,
    },
    {
      tab: 'products',
      title: 'প্রোডাক্ট',
      subtitle: 'ক্যাটাগরি, দাম, স্টক পরিচালনা',
      icon: Package,
    },
    {
      tab: 'orders',
      title: 'অর্ডার',
      subtitle: 'অর্ডার স্ট্যাটাস, ডেলিভারি, রিটার্ন',
      icon: ShoppingCart,
    },
    {
      tab: 'cash',
      title: 'পেমেন্ট ও ক্যাশ',
      subtitle: 'ট্রানজেকশন, ক্যাশ রেজিস্টার, রিফান্ড',
      icon: CreditCard,
    },
    {
      tab: 'marketing',
      title: 'মার্কেটিং',
      subtitle: 'কুপন, অফার, ঘোষণা ক্যাম্পেইন',
      icon: Percent,
    },
    {
      tab: 'analytics',
      title: 'রিপোর্ট ও অ্যানালিটিক্স',
      subtitle: 'সেলস ও অর্ডার রিপোর্ট',
      icon: BarChart3,
    },
    {
      tab: 'support',
      title: 'সাপোর্ট',
      subtitle: 'ক্রেতা মেসেজ, রিভিউ ও কমেন্ট',
      icon: MessageSquare,
    },
    {
      tab: 'automation',
      title: 'নোটিফিকেশন',
      subtitle: 'সবাইকে নোটিফিকেশন পাঠান ও অ্যালার্ট',
      icon: Bell,
    },
    {
      tab: 'settings',
      title: 'সেটিংস ও SEO',
      subtitle: 'লোগো, সাইট ইনফো, মেটা ট্যাগ',
      icon: Settings,
    },
    {
      tab: 'security',
      title: 'সিকিউরিটি ও ব্যাকআপ',
      subtitle: 'অ্যাক্টিভিটি লগ, ডাটা ব্যাকআপ',
      icon: Lock,
    },
  ];

  // Screenshot 1: 6 Advanced Modules
  const advancedModuleList: {
    tab: AdminTab;
    title: string;
    subtitle: string;
    icon: typeof Sparkles;
  }[] = [
    {
      tab: 'ai',
      title: 'AI Tools',
      subtitle: 'সেলস ফোরকাস্ট, অটো কনটেন্ট, চ্যাটবট ও প্রোডাক্ট রিকমেন্ডেশন',
      icon: Sparkles,
    },
    {
      tab: 'analytics',
      title: 'Advanced Analytics',
      subtitle: 'রিয়েল-টাইম ডেটা, অর্ডার ফানেল, কাস্টম রিপোর্ট ও CSV/PDF এক্সপোর্ট',
      icon: BarChart3,
    },
    {
      tab: 'security',
      title: 'Advanced Security',
      subtitle: 'ভেরিফায়েড অথেনটিকেশন, ফ্রড ডিটেকশন, অডিট লগ ও সেশন কন্ট্রোল',
      icon: Shield,
    },
    {
      tab: 'automation',
      title: 'Automation',
      subtitle: 'অটো ইনভয়েস, স্টক অ্যালার্ট ও ব্যাকআপ অটোমেশন',
      icon: Bot,
    },
    {
      tab: 'integrations',
      title: 'Integration',
      subtitle: 'bKash, Nagad, কার্ড গেটওয়ে, কুরিয়ার API ও ওয়েবহুক',
      icon: Plug,
    },
    {
      tab: 'integrations',
      title: 'Business Control',
      subtitle: 'শাখা নিয়ন্ত্রণ, ভাষা, মুদ্রা ও ক্রেতা CRM',
      icon: Building2,
    },
  ];

  const openUserEdit = (user: UserProfile) => {
    setEditingUser(user);
    setUserForm({
      displayName: user.displayName,
      phone: user.phone,
      address: user.address,
      role: user.role,
      status: user.status,
      cashBalance: String(user.cashBalance ?? 0),
      loyaltyPoints: String(user.loyaltyPoints ?? 0),
      cashAdjustNote: 'অ্যাডমিন ওয়ালেট সমন্বয়',
    });
  };

  const openOrderEdit = (order: Order) => {
    setEditingOrder(order);
    setOrderForm({
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      cashCollectedAmount: String(order.cashCollectedAmount ?? 0),
      deliveryFee: String(order.deliveryFee ?? 0),
      totalAmount: String(order.totalAmount ?? 0),
      shippingAddress: order.shippingAddress,
      adminNote: order.adminNote || '',
      logCashSettlement: false,
    });
  };

  const searchSuggestions = useMemo<
    Array<{ label: string; tab: AdminTab; query?: string }>
  >(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const matchedTabs: Array<{ label: string; tab: AdminTab; query?: string }> = navItems
      .filter((n) => n.label.toLowerCase().includes(q) || n.id.includes(q))
      .map((n) => ({ label: `মডিউল: ${n.label}`, tab: n.id }));
    const matchedProds: Array<{ label: string; tab: AdminTab; query?: string }> = products
      .filter((p) => p.title.toLowerCase().includes(q))
      .slice(0, 3)
      .map((p) => ({
        label: `পণ্য: ${p.title}`,
        tab: 'products' as AdminTab,
        query: p.title,
      }));
    const matchedOrders: Array<{ label: string; tab: AdminTab; query?: string }> = orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((o) => ({
        label: `অর্ডার #${o.orderNumber} (${o.customerName})`,
        tab: 'orders' as AdminTab,
      }));
    return [...matchedTabs, ...matchedProds, ...matchedOrders].slice(0, 6);
  }, [globalSearch, orders, products]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#E5DFF4] via-[#EFEBF9] to-[#E6E0F5] text-[#1D1829] flex print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-[#DDD5F0] flex-col justify-between shrink-0 print:hidden">
        <div>
          <div className="px-6 py-5 border-b border-[#DDD5F0]">
            <p className="text-xs text-[#6E6687]">অ্যাডমিন প্যানেল</p>
            <h1 className="text-lg font-semibold tracking-tight text-[#1D1829] mt-0.5">
              {settings.storeName}
            </h1>
          </div>

          <nav className="p-3 space-y-1 max-h-[calc(100vh-210px)] overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const pendingSellersCount =
                item.id === 'sellers'
                  ? sellerApplications.filter((a) => a.status === 'pending').length +
                    resellerOrders.filter((o) => o.orderStatus === 'pending').length +
                    resellerWithdrawals.filter((w) => w.status === 'pending').length +
                    resellerProductRequests.filter((r) => r.status === 'pending').length +
                    resellerWalletEntries.filter((w) => w.status === 'pending').length +
                    resellerPackageRequests.filter((p) => p.status === 'pending').length
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#7C3AED] text-white shadow-xs'
                      : 'text-[#574F6E] hover:text-[#1D1829] hover:bg-[#F5F2FC]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'sellers' &&
                    (sellerApplications.length > 0 ||
                      resellerOrders.length > 0 ||
                      resellerWithdrawals.length > 0 ||
                      resellerProductRequests.length > 0 ||
                      resellerWalletEntries.length > 0 ||
                      resellerPackageRequests.length > 0) && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                          pendingSellersCount > 0
                            ? active
                              ? 'bg-amber-300 text-[#1D1829]'
                              : 'bg-amber-100 text-amber-800'
                            : active
                              ? 'bg-white/20 text-white'
                              : 'bg-[#EEEAF8] text-[#574F6E]'
                        }`}
                      >
                        {pendingSellersCount > 0
                          ? pendingSellersCount
                          : sellerApplications.length +
                            resellerOrders.length +
                            resellerWithdrawals.length +
                            resellerProductRequests.length +
                            resellerWalletEntries.length +
                            resellerPackageRequests.length}
                      </span>
                    )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#DDD5F0] space-y-2.5">
          <div className="text-xs">
            <p className="font-medium text-[#1D1829] truncate">{currentAdmin.displayName}</p>
            <p className="text-[#6E6687] truncate">{currentAdmin.email}</p>
          </div>
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg hover:bg-[#EDE7FA] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            স্টোরফ্রন্টে ফিরে যান
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-red-200 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#1D1829]/45 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-68 bg-white border-r border-[#DDD5F0] h-full flex flex-col justify-between p-4 overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#DDD5F0]">
                <span className="font-semibold text-base text-[#1D1829]">
                  {settings.storeName} অ্যাডমিন
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="মেনু বন্ধ করুন"
                  className="p-2 text-[#574F6E] hover:text-[#1D1829]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const pendingSellersCount =
                    item.id === 'sellers'
                      ? sellerApplications.filter((a) => a.status === 'pending').length +
                        resellerOrders.filter((o) => o.orderStatus === 'pending').length +
                        resellerWithdrawals.filter((w) => w.status === 'pending').length +
                        resellerProductRequests.filter((r) => r.status === 'pending').length +
                        resellerWalletEntries.filter((w) => w.status === 'pending').length +
                        resellerPackageRequests.filter((p) => p.status === 'pending').length
                      : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2 text-xs font-medium rounded-lg ${
                        activeTab === item.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'text-[#574F6E] hover:text-[#1D1829] hover:bg-[#F5F2FC]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.id === 'sellers' &&
                        (sellerApplications.length > 0 ||
                          resellerOrders.length > 0 ||
                          resellerWithdrawals.length > 0 ||
                          resellerProductRequests.length > 0 ||
                          resellerWalletEntries.length > 0 ||
                          resellerPackageRequests.length > 0) && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                              pendingSellersCount > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-[#EEEAF8] text-[#574F6E]'
                            }`}
                          >
                            {pendingSellersCount > 0
                              ? pendingSellersCount
                              : sellerApplications.length +
                                resellerOrders.length +
                                resellerWithdrawals.length +
                                resellerProductRequests.length +
                                resellerWalletEntries.length +
                                resellerPackageRequests.length}
                          </span>
                        )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-2 pt-4 border-t border-[#DDD5F0] mt-4">
              <button
                type="button"
                onClick={onExitAdmin}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                স্টোরফ্রন্টে ফিরে যান
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void onSignOut();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium border border-red-200 text-red-600 bg-red-50 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className={`flex-1 min-w-0 flex flex-col ${invoiceOrder ? 'print:hidden' : ''}`}>
        {/* Top Bar with Search + Notification Bell */}
        <header className="bg-white/90 backdrop-blur-md border-b border-[#DDD5F0] px-4 sm:px-8 h-16 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="অ্যাডমিন মেনু খুলুন"
              className="lg:hidden p-2 rounded-lg border border-[#DDD5F0] bg-[#F8F6FD] text-[#3D3554] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative w-full max-w-xs hidden sm:block">
              <Search className="w-3.5 h-3.5 text-[#847B9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="পণ্য, অর্ডার বা মডিউল খুঁজুন..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#DDD5F0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
              {searchSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-10 bg-white border border-[#DDD5F0] rounded-xl shadow-2xl overflow-hidden z-40">
                  {searchSuggestions.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.tab);
                        if ('query' in item && item.query) setProductSearch(item.query);
                        setGlobalSearch('');
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-[#1D1829] hover:bg-[#F5F2FC] border-b border-[#EEEAF8] last:border-b-0"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p className="sm:hidden text-xs font-medium text-[#1D1829] truncate">
              {navItems.find((n) => n.id === activeTab)?.label}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {feedbackMsg && (
              <span className="hidden md:inline-block text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                {feedbackMsg}
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('automation')}
              aria-label="নোটিফিকেশন ও অ্যালার্ট দেখুন"
              className="relative w-9 h-9 flex items-center justify-center rounded-lg border border-[#DDD5F0] bg-[#F8F6FD] text-[#574F6E] hover:text-[#1D1829] hover:bg-[#EDE7FA]"
            >
              <Bell className="w-4 h-4" />
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#7C3AED] text-[10px] font-mono text-white flex items-center justify-center">
                  {alertCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] whitespace-nowrap shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন পণ্য
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'মোট বিক্রি (Revenue)',
                    value: formatMoney(financials.orderRevenue, settings.currencySymbol),
                    sub: `ক্যাশ ড্রয়ার: ${formatMoney(financials.netDrawerCash, settings.currencySymbol)}`,
                  },
                  {
                    label: 'মোট অর্ডার',
                    value: String(orders.length),
                    sub: `অপেক্ষমাণ: ${orders.filter((o) => o.orderStatus === 'pending').length}টি`,
                  },
                  {
                    label: 'ক্রেতা ও হোয়াটসঅ্যাপ',
                    value: `${users.length} / ${whatsappContacts.length}`,
                    sub: `পণ্য: ${products.length}টি · মূল্য: ${formatMoney(financials.inventoryValuation, settings.currencySymbol)}`,
                  },
                  {
                    label: 'ডেলিভারি সফলতা',
                    value: `${financials.deliveryRate}%`,
                    sub: `সফল অর্ডার হার (${financials.validOrdersCount}টি সক্রিয়)`,
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white border border-[#DDD5F0] rounded-xl p-4 sm:p-5 space-y-1 shadow-xs"
                  >
                    <p className="text-xs text-[#6E6687]">{kpi.label}</p>
                    <p className="text-xl sm:text-2xl font-mono font-semibold tabular-nums text-[#1D1829]">
                      {kpi.value}
                    </p>
                    <p className="text-[11px] text-[#6E6687] truncate">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* WhatsApp Contacts & Notification Quick Summary Card */}
              <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-emerald-600" />
                      ক্রেতা হোয়াটসঅ্যাপ নম্বর ও নোটিফিকেশন
                    </h2>
                    <p className="text-xs text-[#6E6687] mt-0.5">
                      সংরক্ষিত ক্রেতা: {whatsappContacts.length} জন — সরাসরি WhatsApp-এ অফার ও অর্ডার আপডেট পাঠান
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('whatsapp')}
                    className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] whitespace-nowrap self-start sm:self-auto"
                  >
                    হোয়াটসঅ্যাপ নম্বর যোগ ও মেসেজ পাঠান
                  </button>
                </div>

                {whatsappContacts.length > 0 && (
                  <div className="divide-y divide-[#EEEAF8] text-xs">
                    {whatsappContacts.slice(0, 3).map((c) => (
                      <div key={c.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-medium text-[#1D1829]">{c.name}</span>
                          {c.note && <span className="text-[#6E6687]"> · {c.note}</span>}
                        </div>
                        <span className="font-mono text-emerald-700 shrink-0">
                          +{c.whatsappNumber}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Last 7 Days Sales Bar Chart */}
              <SalesSevenDayChart orders={orders} currencySymbol={settings.currencySymbol} />

              {/* 10 Core Admin Modules Grid */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#1D1829]">ম্যানেজমেন্ট মডিউলস</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  {coreModuleGrid.map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <button
                        key={mod.tab + mod.title}
                        type="button"
                        onClick={() => setActiveTab(mod.tab)}
                        className="text-left bg-white border border-[#DDD5F0] hover:border-[#B9A7EA] hover:bg-[#FAF8FE] rounded-xl p-4 space-y-2 transition-colors shadow-2xs"
                      >
                        <Icon className="w-5 h-5 text-[#7C3AED]" />
                        <div>
                          <p className="text-sm font-semibold text-[#1D1829]">{mod.title}</p>
                          <p className="text-xs text-[#574F6E] mt-0.5 leading-snug">
                            {mod.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 Advanced Control Modules */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#1D1829]">অ্যাডভান্সড কন্ট্রোল ও অটোমেশন</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {advancedModuleList.map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <button
                        key={mod.title}
                        type="button"
                        onClick={() => setActiveTab(mod.tab)}
                        className="text-left bg-white border border-[#DDD5F0] hover:border-[#B9A7EA] hover:bg-[#FAF8FE] rounded-xl p-4 flex items-start gap-3.5 transition-colors shadow-2xs"
                      >
                        <div className="w-9 h-9 rounded-lg bg-[#F4F0FC] border border-[#DDD5F0] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-[#7C3AED]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1D1829]">{mod.title}</p>
                          <p className="text-xs text-[#574F6E] mt-0.5 leading-relaxed">
                            {mod.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent Orders & Cash Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#1D1829]">সাম্প্রতিক অর্ডারসমূহ</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-medium text-[#7C3AED] hover:underline"
                    >
                      সবগুলো পরিচালনা করুন
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#6E6687] py-6 text-center">
                      এখনো কোনো কাস্টমার অর্ডার নেই।
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EEEAF8]">
                      {orders.slice(0, 5).map((o) => (
                        <div key={o.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-[#1D1829]">#{o.orderNumber}</p>
                            <p className="text-[#6E6687] truncate">
                              {o.customerName} · {ORDER_STATUS_BN[o.orderStatus]}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono font-medium tabular-nums text-[#1D1829]">
                              {formatMoney(o.totalAmount, settings.currencySymbol)}
                            </p>
                            <p className="text-[#6E6687]">{PAYMENT_STATUS_BN[o.paymentStatus]}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#1D1829]">সাম্প্রতিক ক্যাশ লেনদেন</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('cash')}
                      className="text-xs font-medium text-[#7C3AED] hover:underline"
                    >
                      ক্যাশ রেজিস্টার খুলুন
                    </button>
                  </div>
                  {cashTransactions.length === 0 ? (
                    <p className="text-xs text-[#6E6687] py-6 text-center">
                      এখনো কোনো ক্যাশ লেনদেন যুক্ত হয়নি।
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EEEAF8]">
                      {cashTransactions.slice(0, 5).map((tx) => {
                        const isOut =
                          tx.type === 'cash_out' ||
                          tx.type === 'wallet_debit' ||
                          tx.type === 'refund';
                        return (
                          <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="font-medium text-[#1D1829] truncate">{tx.category}</p>
                              <p className="text-[#6E6687] truncate">
                                {tx.note || CASH_TX_BN[tx.type]}
                              </p>
                            </div>
                            <span
                              className={`font-mono font-semibold tabular-nums shrink-0 ${
                                isOut ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              {isOut ? '-' : '+'}
                              {formatMoney(tx.amount, settings.currencySymbol)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {(orders.length > 0 ||
                cashTransactions.length > 0 ||
                coupons.length > 0 ||
                supportMessages.length > 0 ||
                notifications.length > 0 ||
                whatsappContacts.length > 0 ||
                sellerApplications.length > 0 ||
                resellers.length > 0 ||
                resellerOrders.length > 0 ||
                resellerWalletEntries.length > 0 ||
                resellerWithdrawals.length > 0 ||
                resellerProductRequests.length > 0 ||
                resellerPackageRequests.length > 0 ||
                users.length > 1) && (
                <div className="bg-white border border-red-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1D1829]">
                      প্রোডাক্ট ছাড়া সব ডেটা মুছে ফেলুন
                    </h3>
                    <p className="text-xs text-[#574F6E] mt-0.5">
                      আপনার সব প্রোডাক্ট ({products.length}টি), স্টোর সেটিংস ও অ্যাডমিন অ্যাকাউন্ট
                      অক্ষত রেখে বাকি সব অর্ডার, রিসেলার, ওয়ালেট, কাস্টমার, রিভিউ, কুপন ও মেসেজ এক ক্লিকেই মুছে ফেলুন।
                    </p>
                  </div>
                  {overviewResetStep === 'idle' ? (
                    <button
                      type="button"
                      onClick={() => setOverviewResetStep('confirm')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      প্রোডাক্ট ছাড়া সব মুছুন
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={overviewResetStep === 'working'}
                        onClick={() => setOverviewResetStep('idle')}
                        className="px-3 py-2 text-xs font-medium border border-[#D8CFF0] text-[#3D3554] bg-[#F8F6FD] rounded-lg hover:bg-[#EDE7FA]"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        disabled={overviewResetStep === 'working'}
                        onClick={async () => {
                          setOverviewResetStep('working');
                          try {
                            const res = await onResetAllBusinessData();
                            setOverviewResetStep('idle');
                            if (res && res.failedCollections.length > 0) {
                              showToast(
                                `${res.deletedCount}টি রেকর্ড মুছেছে; বাকি: ${res.failedCollections.join(', ')}`
                              );
                            } else {
                              showToast(
                                res
                                  ? `মোট ${res.deletedCount}টি রেকর্ড (অর্ডারসহ) মুছে ফেলা হয়েছে! শুধু প্রোডাক্টগুলো রাখা হয়েছে।`
                                  : 'প্রোডাক্ট ও সেটিংস রেখে বাকি সব ডেটা মুছে ফেলা হয়েছে'
                              );
                            }
                          } catch (err) {
                            setOverviewResetStep('idle');
                            showToast(
                              err instanceof Error ? err.message : 'ডেটা মুছতে সমস্যা হয়েছে'
                            );
                          }
                        }}
                        className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {overviewResetStep === 'working'
                          ? 'মুছে ফেলা হচ্ছে...'
                          : 'হ্যাঁ, প্রোডাক্ট ছাড়া সব মুছুন'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* WHATSAPP CONTACTS & NOTIFICATIONS TAB */}
          {activeTab === 'whatsapp' && (
            <WhatsAppTab
              contacts={whatsappContacts}
              orders={orders}
              users={users}
              settings={settings}
              onSaveContact={onSaveWhatsAppContact}
              onImportContacts={onImportWhatsAppContacts}
              onMarkNotified={onMarkWhatsAppNotified}
              onDeleteContact={onDeleteWhatsAppContact}
              onToast={showToast}
            />
          )}

          {/* MEDIA LIBRARY TAB */}
          {activeTab === 'media' && <MediaLibraryTab products={products} onToast={showToast} />}

          {/* PRODUCTS & PRICING TAB */}
          {activeTab === 'products' && (
            <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
              <div className="p-5 border-b border-[#DDD5F0] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1D1829]">
                      পণ্য তালিকা, দ্রুত মূল্য পরিবর্তন ও মিডিয়া লিংক
                    </h2>
                    <p className="text-xs text-[#574F6E] mt-0.5">
                      সরাসরি দাম পরিবর্তন করুন, এডিট করুন অথবা সাপ্লায়ার অ্যাপ API থেকে সব প্রোডাক্ট এক ক্লিকে আপডেট করুন।
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="inline-flex p-0.5 rounded-lg border border-[#DDD5F0] bg-[#F8F6FD] shrink-0">
                      <button
                        type="button"
                        onClick={() => setProductViewMode('list')}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                          productViewMode === 'list' ? 'bg-[#7C3AED] text-white' : 'text-[#574F6E]'
                        }`}
                      >
                        তালিকা ভিউ
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductViewMode('bulk')}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                          productViewMode === 'bulk' ? 'bg-[#4F46E5] text-white' : 'text-[#574F6E]'
                        }`}
                      >
                        বাল্ক এডিটর
                      </button>
                    </div>
                    {onSyncSupplierProducts && (
                      <button
                        type="button"
                        disabled={syncingSupplier}
                        onClick={async () => {
                          setSyncingSupplier(true);
                          setSupplierSyncNote(null);
                          try {
                            const res = await onSyncSupplierProducts();
                            const delNote =
                              res.deliveryCharges?.insideDhaka !== undefined
                                ? ` · ডেলিভারি: ঢাকা ৳${res.deliveryCharges.insideDhaka} / বাইরে ৳${res.deliveryCharges.outsideDhaka ?? '-'}`
                                : '';
                            setSupplierSyncNote({
                              type: 'ok',
                              text: `সাপ্লায়ার API থেকে ${res.count}টি প্রোডাক্ট সিঙ্ক হয়েছে (নতুন: ${res.created}, আপডেট: ${res.updated})${delNote}`,
                            });
                          } catch (err) {
                            setSupplierSyncNote({
                              type: 'err',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'সাপ্লায়ার API সিঙ্ক ব্যর্থ হয়েছে।',
                            });
                          } finally {
                            setSyncingSupplier(false);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold disabled:opacity-60 shrink-0"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingSupplier ? 'animate-spin' : ''}`} />
                        {syncingSupplier ? 'সিঙ্ক হচ্ছে...' : 'অ্যাপ API সিঙ্ক'}
                      </button>
                    )}
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-[#847B9D] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="পণ্য খুঁজুন..."
                        className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>
                </div>
                {supplierSyncNote && (
                  <div
                    className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium ${
                      supplierSyncNote.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {supplierSyncNote.text}
                  </div>
                )}
              </div>

              {productViewMode === 'bulk' ? (
                <BulkProductEditor
                  products={filteredProducts}
                  currencySymbol={settings.currencySymbol}
                  onSaveProduct={onSaveProduct}
                  onToast={showToast}
                />
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                      <th className="py-3 px-4">পণ্য</th>
                      <th className="py-3 px-4">ক্যাটাগরি</th>
                      <th className="py-3 px-4">দ্রুত দাম ({settings.currencySymbol})</th>
                      <th className="py-3 px-4">স্টক</th>
                      <th className="py-3 px-4">মিডিয়া লিংক</th>
                      <th className="py-3 px-4 text-right">কার্যক্রম</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEAF8] text-sm">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 px-4 text-center text-xs text-[#6E6687]">
                          এখনো কোনো পণ্য যোগ করা হয়নি। উপরের &quot;নতুন পণ্য&quot; বাটনে ক্লিক করে আপনার পণ্য যোগ করুন।
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((product) => {
                        const draftPrice = inlinePrices[product.id] ?? String(product.price);
                        const priceChanged = Number(draftPrice) !== product.price;
                        return (
                          <tr key={product.id} className="hover:bg-[#F8F6FD]">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <div className="w-12 h-10 rounded-md overflow-hidden bg-[#F4F0FC] border border-[#DDD5F0] shrink-0">
                                  <ProductMediaArtwork src={getPrimaryProductImage(product)} alt={product.title} />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-medium text-[#1D1829] truncate max-w-[220px]">
                                    {product.title}
                                  </p>
                                  <p className="text-xs text-[#6E6687] truncate max-w-[220px]">
                                    {product.brand} · {product.isActive ? 'দৃশ্যমান' : 'লুকানো'}
                                    {typeof product.minBargainPrice === 'number' && product.minBargainPrice > 0
                                      ? ` · সর্বনিম্ন বার্গেইন: ${formatMoney(product.minBargainPrice, settings.currencySymbol)}`
                                      : ''}
                                  </p>
                                  {product.imageUrl.startsWith('/uploads/') && (
                                    <p className="text-[11px] text-amber-700 font-medium">
                                      পুরনো ছবি — সম্পাদনা করে পুনরায় আপলোড করুন
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#3D3554] whitespace-nowrap">
                              {product.category}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  aria-label={`${product.title}-এর দাম`}
                                  value={draftPrice}
                                  onChange={(e) =>
                                    setInlinePrices((prev) => ({
                                      ...prev,
                                      [product.id]: e.target.value,
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#1D1829]"
                                />
                                <button
                                  type="button"
                                  disabled={!priceChanged}
                                  onClick={async () => {
                                    const next = Number(draftPrice);
                                    if (!Number.isFinite(next) || next < 0) return;
                                    await onUpdateProductPrice(product, next);
                                    showToast(`${product.title}-এর দাম আপডেট হয়েছে`);
                                  }}
                                  title="দাম সেভ করুন"
                                  className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#7C3AED] text-white disabled:opacity-30 whitespace-nowrap"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-[#3D3554]">
                              <div>{product.stock} ({PRODUCT_STATUS_BN[product.status] || product.status})</div>
                              {product.colors && product.colors.some((c) => typeof c.stock === 'number') && (
                                <div className="mt-1 flex flex-wrap gap-1 max-w-[200px]">
                                  {product.colors
                                    .filter((c) => typeof c.stock === 'number')
                                    .map((c) => (
                                      <span
                                        key={c.name}
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                          (c.stock || 0) <= 0
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : 'bg-[#F7F4FD] text-[#4C1D95] border-[#DDD5F0]'
                                        }`}
                                      >
                                        <span
                                          className="w-2 h-2 rounded-full border border-black/20"
                                          style={{ backgroundColor: c.hex }}
                                        />
                                        {c.name}: {c.stock}
                                      </span>
                                    ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#6E6687] whitespace-nowrap">
                              {(() => {
                                const photoCount = getAllProductImages(product).length;
                                const colorCount = product.colors?.length || 0;
                                return (
                                  <>
                                    {photoCount > 0 ? `${photoCount}টি ছবি` : 'ছবি নেই'}
                                    {colorCount > 0 ? ` · ${colorCount}টি রঙ` : ''} ·{' '}
                                    {product.videoLink ? 'ভিডিও আছে' : 'ভিডিও নেই'}
                                  </>
                                );
                              })()}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setProductModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  সম্পাদনা
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteProduct(product.id);
                                    showToast('পণ্য মুছে ফেলা হয়েছে');
                                  }}
                                  aria-label={`${product.title} মুছুন`}
                                  className="p-1.5 text-[#6E6687] hover:text-red-600 border border-[#DDD5F0] bg-white rounded-md"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              )}

              {/* Out-of-stock Restock Alerts */}
              {restockAlerts.length > 0 && (
                <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                  <div className="px-4 py-3 border-b border-[#EEEAF8] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#7C3AED]" />
                      <h3 className="text-sm font-semibold text-[#1D1829]">
                        রিস্টক অ্যালার্ট অনুরোধ ({restockAlerts.length})
                      </h3>
                    </div>
                    <p className="text-xs text-[#6E6687]">
                      স্টক শেষ থাকা পণ্যে ক্রেতাদের ফোন নম্বর
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF8FE] text-[#6E6687] border-b border-[#EEEAF8]">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">পণ্য</th>
                          <th className="py-2.5 px-4 font-medium">কালার</th>
                          <th className="py-2.5 px-4 font-medium">ফোন</th>
                          <th className="py-2.5 px-4 font-medium text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3EFFB]">
                        {restockAlerts.map((alert) => {
                          const waDigits = alert.contactPhone.replace(/\D/g, '');
                          const normalizedWa = waDigits.startsWith('88')
                            ? waDigits
                            : waDigits.startsWith('01')
                              ? `88${waDigits}`
                              : waDigits;
                          const waMsg = `আসসালামু আলাইকুম! আপনার অনুরোধ করা "${alert.productTitle}"${
                            alert.colorName ? ` (${alert.colorName})` : ''
                          } পণ্যটি আবার স্টকে এসেছে। অর্ডার করতে জানান!`;
                          return (
                            <tr key={alert.id}>
                              <td className="py-2.5 px-4 font-medium text-[#1D1829]">
                                {alert.productTitle}
                              </td>
                              <td className="py-2.5 px-4 text-[#574F6E]">
                                {alert.colorName || '—'}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[#1D1829]">
                                {alert.contactPhone}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {normalizedWa && (
                                    <a
                                      href={buildWhatsAppUrl(normalizedWa, waMsg)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      জানান
                                    </a>
                                  )}
                                  {onDeleteRestockAlert && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await onDeleteRestockAlert(alert.id);
                                        showToast('রিস্টক অ্যালার্ট মুছে ফেলা হয়েছে');
                                      }}
                                      aria-label="অ্যালার্ট মুছে ফেলুন"
                                      className="p-1.5 border border-red-200 text-red-600 rounded-md hover:bg-red-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MARKETING & COUPONS TAB */}
          {activeTab === 'marketing' && (
            <MarketingTab
              coupons={coupons}
              settings={settings}
              onSaveCoupon={onSaveCoupon}
              onDeleteCoupon={onDeleteCoupon}
              onSaveSettings={onSaveSettings}
              onToast={showToast}
            />
          )}

          {/* ANALYTICS & REPORT TAB */}
          {activeTab === 'analytics' && (
            <AnalyticsTab
              products={products}
              orders={orders}
              users={users}
              settings={settings}
              onToast={showToast}
            />
          )}

          {/* SUPPORT & REVIEWS TAB */}
          {activeTab === 'support' && (
            <div className="space-y-6">
              <SupportTab
                messages={supportMessages}
                onUpdateSupport={onUpdateSupport}
                onDeleteSupport={onDeleteSupport}
                onToast={showToast}
              />

              {/* Public Product Photo Reviews Moderation */}
              <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-[#EEEAF8] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#7C3AED]" />
                    <h3 className="text-sm font-semibold text-[#1D1829]">
                      ক্রেতাদের ছবিসহ রিভিউ ({productReviews.length})
                    </h3>
                  </div>
                  <p className="text-xs text-[#6E6687]">
                    পণ্যের পেজে প্রকাশিত রিভিউ মডারেশন
                  </p>
                </div>
                {productReviews.length === 0 ? (
                  <p className="p-6 text-xs text-[#6E6687] text-center">
                    এখনো কোনো পাবলিক পণ্য রিভিউ জমা হয়নি।
                  </p>
                ) : (
                  <div className="divide-y divide-[#F3EFFB]">
                    {productReviews.map((rev) => {
                      const isEditing = editingReviewId === rev.id && reviewDraft !== null;
                      const thumbSrc = resolveDisplayImageUrl(rev.photoDataUrl || rev.photoUrl || '');
                      return (
                        <div key={rev.id} className="p-4 space-y-3">
                          {isEditing ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!onUpdateProductReview || !reviewDraft) return;
                                setSavingReviewId(rev.id);
                                try {
                                  await onUpdateProductReview(rev.id, reviewDraft);
                                  setEditingReviewId(null);
                                  setReviewDraft(null);
                                  showToast('রিভিউ আপডেট হয়েছে');
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'রিভিউ আপডেট করা যায়নি');
                                } finally {
                                  setSavingReviewId(null);
                                }
                              }}
                              className="space-y-3 bg-[#FBF9FF] border border-[#DDD5F0] rounded-xl p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#1D1829]">
                                  রিভিউ এডিট — {rev.productTitle}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingReviewId(null);
                                    setReviewDraft(null);
                                  }}
                                  className="p-1 text-[#6E6687] hover:text-[#1D1829]"
                                  aria-label="এডিট বন্ধ করুন"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#6E6687] mb-1">
                                    ক্রেতার নাম
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    maxLength={80}
                                    value={reviewDraft.reviewerName}
                                    onChange={(e) =>
                                      setReviewDraft((d) =>
                                        d ? { ...d, reviewerName: e.target.value } : d
                                      )
                                    }
                                    className="w-full px-3 py-1.5 text-xs border border-[#DDD5F0] rounded-lg bg-white text-[#1D1829]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#6E6687] mb-1">
                                    রেটিং (১–৫)
                                  </label>
                                  <select
                                    value={reviewDraft.rating}
                                    onChange={(e) =>
                                      setReviewDraft((d) =>
                                        d ? { ...d, rating: Number(e.target.value) } : d
                                      )
                                    }
                                    className="w-full px-3 py-1.5 text-xs border border-[#DDD5F0] rounded-lg bg-white text-[#1D1829]"
                                  >
                                    {[5, 4, 3, 2, 1].map((n) => (
                                      <option key={n} value={n}>
                                        {n} ★
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#6E6687] mb-1">
                                  রিভিউ মন্তব্য
                                </label>
                                <textarea
                                  rows={2}
                                  required
                                  maxLength={800}
                                  value={reviewDraft.comment}
                                  onChange={(e) =>
                                    setReviewDraft((d) =>
                                      d ? { ...d, comment: e.target.value } : d
                                    )
                                  }
                                  className="w-full px-3 py-2 text-xs border border-[#DDD5F0] rounded-lg bg-white text-[#1D1829] resize-none"
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3D3554] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={reviewDraft.approved}
                                    onChange={(e) =>
                                      setReviewDraft((d) =>
                                        d ? { ...d, approved: e.target.checked } : d
                                      )
                                    }
                                    className="w-4 h-4 accent-[#7C3AED] rounded"
                                  />
                                  <span>পণ্যের পেজে প্রকাশিত রাখুন</span>
                                </label>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingReviewId(null);
                                      setReviewDraft(null);
                                    }}
                                    className="px-3 py-1.5 text-xs border border-[#DDD5F0] rounded-lg text-[#6E6687] hover:bg-white"
                                  >
                                    বাতিল
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={savingReviewId === rev.id}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-50"
                                  >
                                    {savingReviewId === rev.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5" />
                                    )}
                                    সংরক্ষণ করুন
                                  </button>
                                </div>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                {thumbSrc && (
                                  <img
                                    src={thumbSrc}
                                    alt={rev.productTitle}
                                    className="w-14 h-14 rounded-lg object-cover border border-[#DDD5F0] shrink-0"
                                  />
                                )}
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="font-semibold text-[#1D1829]">
                                      {rev.reviewerName}
                                    </span>
                                    <span className="text-amber-500 font-mono">
                                      {'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}
                                    </span>
                                    <span className="text-[#6E6687]">· {rev.productTitle}</span>
                                    {rev.verifiedPurchase && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                                        যাচাইকৃত অর্ডার
                                      </span>
                                    )}
                                    {!rev.approved && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                        লুকানো
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#3D3554] leading-relaxed">
                                    {rev.comment}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 self-start">
                                {onUpdateProductReview && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingReviewId(rev.id);
                                      setReviewDraft({
                                        reviewerName: rev.reviewerName,
                                        rating: rev.rating,
                                        comment: rev.comment,
                                        approved: rev.approved,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#DDD5F0] text-[#5B21B6] bg-[#F5F3FF] rounded-md hover:bg-[#EDE9FE]"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    এডিট
                                  </button>
                                )}
                                {onDeleteProductReview && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteProductReview(rev.id);
                                      showToast('রিভিউ মুছে ফেলা হয়েছে');
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-red-200 text-red-600 rounded-md hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    মুছুন
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AUTOMATION & NOTIFICATIONS TAB */}
          {activeTab === 'automation' && (
            <AutomationNotificationsTab
              products={products}
              orders={orders}
              supportMessages={supportMessages}
              notifications={notifications}
              systemConfig={systemConfig}
              settings={settings}
              onSaveSystemConfig={onSaveSystemConfig}
              onSendNotification={onSendNotification}
              onToggleNotification={onToggleNotification}
              onDeleteNotification={onDeleteNotification}
              onOpenInvoice={(o) => setInvoiceOrder(o)}
              onToast={showToast}
            />
          )}

          {/* AI TOOLS TAB */}
          {activeTab === 'ai' && (
            <AiToolsTab
              products={products}
              orders={orders}
              cashTransactions={cashTransactions}
              settings={settings}
              systemConfig={systemConfig}
              onSaveSystemConfig={onSaveSystemConfig}
              onSaveSettings={onSaveSettings}
              onSaveProduct={onSaveProduct}
              onDeleteProduct={onDeleteProduct}
              onUpdateOrder={onUpdateOrder}
              onSaveCoupon={onSaveCoupon}
              onSendNotification={onSendNotification}
              onUseGeneratedProduct={(draft) => {
                setEditingProduct({
                  id: '',
                  title: draft.title,
                  brand: draft.brand,
                  category: draft.category,
                  price: Math.max(0, Number(draft.price) || 0),
                  stock: 10,
                  status: 'in_stock',
                  description: draft.description,
                  imageUrl: '',
                  photoLink: '',
                  videoLink: '',
                  galleryImages: [],
                  featured: true,
                  isActive: true,
                  sortOrder: 10,
                });
                setProductModalOpen(true);
              }}
              onToast={showToast}
            />
          )}

          {/* INTEGRATIONS & BUSINESS CONTROL TAB */}
          {activeTab === 'integrations' && (
            <IntegrationsBusinessTab
              systemConfig={systemConfig}
              users={users}
              orders={orders}
              settings={settings}
              onSaveSystemConfig={onSaveSystemConfig}
              onToast={showToast}
            />
          )}

          {/* SECURITY & BACKUP TAB */}
          {activeTab === 'security' && (
            <SecurityBackupTab
              auditLogs={auditLogs}
              products={products}
              orders={orders}
              users={users}
              cashTransactions={cashTransactions}
              coupons={coupons}
              supportMessages={supportMessages}
              notifications={notifications}
              whatsappContacts={whatsappContacts}
              settings={settings}
              systemConfig={systemConfig}
              onSaveSystemConfig={onSaveSystemConfig}
              onResetAllBusinessData={onResetAllBusinessData}
              onToast={showToast}
            />
          )}

          {/* USERS & CRM TAB */}
          {activeTab === 'users' && (() => {
            const activeRates = getLoyaltyRates(settingsForm);
            const sampleCashback = calculateOrderCashback(1000, settingsForm);
            return (
            <div className="space-y-6">
              {/* Cashback Rules Editor */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onSaveSettings(settingsForm);
                  showToast('ক্যাশব্যাক নিয়ম সংরক্ষিত হয়েছে');
                }}
                className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEEAF8] pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#7C3AED]" />
                      ক্যাশব্যাক কনফিগারেশন
                    </h2>
                    <p className="text-xs text-[#574F6E] mt-0.5">
                      প্রতিটি পণ্য ও অর্ডারে কত % ক্যাশব্যাক এবং সর্বনিম্ন কত টাকা ক্যাশব্যাক দেওয়া হবে তা এখান থেকে দেখুন ও পরিবর্তন করুন।
                    </p>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] whitespace-nowrap self-start sm:self-auto"
                  >
                    ক্যাশব্যাক নিয়ম সংরক্ষণ করুন
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-medium text-[#3D3554] mb-1">
                      ক্যাশব্যাক হার (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.1"
                      value={settingsForm.loyaltyCashbackPercent ?? 2}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          loyaltyCashbackPercent: Math.min(
                            50,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className="w-full px-3 py-2 font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                    <p className="text-[11px] text-[#6E6687] mt-1">
                      অর্ডার বিলের ওপর কত % ক্যাশব্যাক
                    </p>
                  </div>

                  <div>
                    <label className="block font-medium text-[#3D3554] mb-1">
                      সর্বনিম্ন ক্যাশব্যাক ({settingsForm.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      step="1"
                      value={settingsForm.loyaltyMinCashback ?? 10}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          loyaltyMinCashback: Math.min(
                            10000,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className="w-full px-3 py-2 font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                    <p className="text-[11px] text-[#6E6687] mt-1">
                      কম অঙ্কের অর্ডারে সর্বনিম্ন ক্যাশব্যাক
                    </p>
                  </div>

                </div>

                <div className="p-3 rounded-lg bg-[#FAF8FE] border border-[#E5DFF3] flex flex-wrap items-center justify-between gap-2 text-xs text-[#3D3554]">
                  <span>
                    <strong className="text-[#1D1829]">লাইভ প্রিভিউ (১,০০০{settingsForm.currencySymbol} অর্ডারে):</strong>{' '}
                    ক্যাশব্যাক{' '}
                    <span className="font-mono font-semibold text-emerald-700">
                      {formatMoney(sampleCashback, settingsForm.currencySymbol)}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-[#5B21B6]">
                    {activeRates.cashbackPercent}% ক্যাশব্যাক · সর্বনিম্ন{' '}
                    {formatMoney(activeRates.minCashback, settingsForm.currencySymbol)}
                  </span>
                </div>
              </form>

              <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                <div className="p-5 border-b border-[#DDD5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1D1829]">
                      ব্যবহারকারী অ্যাকাউন্ট, ভূমিকা ও ওয়ালেট
                    </h2>
                    <p className="text-xs text-[#574F6E] mt-0.5">
                      ব্যবহারকারীর তথ্য, রোল এবং ক্যাশব্যাক ওয়ালেট ব্যালেন্স দেখুন ও পরিবর্তন করুন।
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#847B9D] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="ব্যবহারকারী খুঁজুন..."
                      className="w-full h-9 pl-9 pr-3 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                </div>

                {filteredUsers.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#6E6687]">
                    কোনো ব্যবহারকারী পাওয়া যায়নি।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                          <th className="py-3 px-4">ব্যবহারকারী</th>
                          <th className="py-3 px-4">ফোন ও ঠিকানা</th>
                          <th className="py-3 px-4">ভূমিকা ও অবস্থা</th>
                          <th className="py-3 px-4 text-right">ক্যাশব্যাক ওয়ালেট</th>
                          <th className="py-3 px-4 text-right">কার্যক্রম</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEEAF8] text-sm">
                        {filteredUsers.map((u) => {
                          const userOrders = orders.filter((o) => o.userId === u.uid);
                          const cancelledOrders = userOrders.filter(
                            (o) => o.orderStatus === 'cancelled'
                          ).length;
                          return (
                          <tr key={u.uid} className="hover:bg-[#F8F6FD]">
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#1D1829]">
                                {u.displayName || 'নামহীন'}
                              </p>
                              <p className="text-xs text-[#6E6687]">{u.email}</p>
                            </td>
                            <td className="py-3 px-4 text-xs text-[#3D3554] max-w-[240px]">
                              <p>{u.phone || 'ফোন নম্বর নেই'}</p>
                              <p className="truncate text-[#6E6687]">{u.address || 'ঠিকানা নেই'}</p>
                            </td>
                            <td className="py-3 px-4 text-xs whitespace-nowrap">
                              <span className="font-medium text-[#1D1829]">{ROLE_BN[u.role]}</span>
                              {' · '}
                              <span
                                className={
                                  u.status === 'suspended' ? 'text-red-600' : 'text-emerald-700'
                                }
                              >
                                {USER_STATUS_BN[u.status]}
                              </span>
                              <p className="text-[11px] text-[#6E6687] mt-0.5">
                                অর্ডার: {userOrders.length}টি · বাতিল: {cancelledOrders}টি
                              </p>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-[#1D1829]">
                              <p>{formatMoney(u.cashBalance || 0, settings.currencySymbol)}</p>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {u.phone && buildWhatsAppUrl(u.phone, `আসসালামু আলাইকুম ${u.displayName || 'স্যার'}, ${settings.storeName} থেকে বলছি।`) && (
                                  <a
                                    href={buildWhatsAppUrl(
                                      u.phone,
                                      `আসসালামু আলাইকুম ${u.displayName || 'স্যার'}, ${settings.storeName} থেকে বলছি।`
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-100"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    WhatsApp
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openUserEdit(u)}
                                  className="px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                                >
                                  ইউজার এডিট
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {editingUser && (
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-[#DDD5F0] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#1D1829]">
                        ব্যবহারকারী সম্পাদনা: {editingUser.email}
                      </h3>
                      <p className="text-xs text-[#6E6687]">আইডি: {editingUser.uid}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="p-2 text-[#574F6E] hover:text-[#1D1829]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">নাম</label>
                      <input
                        type="text"
                        maxLength={100}
                        value={userForm.displayName}
                        onChange={(e) =>
                          setUserForm((f) => ({ ...f, displayName: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        মোবাইল নম্বর
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={userForm.phone}
                        onChange={(e) => setUserForm((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">ভূমিকা</label>
                      <select
                        value={userForm.role}
                        onChange={(e) =>
                          setUserForm((f) => ({ ...f, role: e.target.value as UserRole }))
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829]"
                      >
                        <option value="customer">ক্রেতা</option>
                        <option value="manager">ম্যানেজার</option>
                        <option value="admin">অ্যাডমিন</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        অ্যাকাউন্ট অবস্থা
                      </label>
                      <select
                        value={userForm.status}
                        onChange={(e) =>
                          setUserForm((f) => ({ ...f, status: e.target.value as UserStatus }))
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829]"
                      >
                        <option value="active">সক্রিয়</option>
                        <option value="suspended">স্থগিত</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        ক্যাশ ওয়ালেট ব্যালেন্স ({settings.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={userForm.cashBalance}
                        onChange={(e) =>
                          setUserForm((f) => ({ ...f, cashBalance: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        ক্যাশ সমন্বয় নোট
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={userForm.cashAdjustNote}
                        onChange={(e) =>
                          setUserForm((f) => ({ ...f, cashAdjustNote: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">ঠিকানা</label>
                      <input
                        type="text"
                        maxLength={300}
                        value={userForm.address}
                        onChange={(e) => setUserForm((f) => ({ ...f, address: e.target.value }))}
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="px-4 py-2 text-xs font-medium border border-[#D8CFF0] text-[#3D3554] rounded-lg hover:bg-[#F6F3FC]"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextCash = Math.max(0, Number(userForm.cashBalance) || 0);
                        await onUpdateUser(
                          editingUser.uid,
                          {
                            displayName: userForm.displayName.trim(),
                            phone: userForm.phone.trim(),
                            address: userForm.address.trim(),
                            role: userForm.role,
                            status: userForm.status,
                            cashBalance: nextCash,
                          },
                          userForm.cashAdjustNote.trim()
                        );
                        setEditingUser(null);
                        showToast('ব্যবহারকারীর তথ্য আপডেট হয়েছে');
                      }}
                      className="px-5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
                    >
                      পরিবর্তন সংরক্ষণ করুন
                    </button>
                  </div>
                </div>
              )}

              {/* Shortcut to Dedicated Reseller Accounts Tab */}
              <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#0B1623] text-[#FACC15] flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#1D1829]">
                      রিসেলার অ্যাকাউন্ট ও অর্ডার ({sellerApplications.length} আবেদন · {resellerOrders.length} অর্ডার)
                    </h3>
                    <p className="text-xs text-[#6E6687] mt-0.5">
                      অপেক্ষমাণ আবেদন:{' '}
                      {sellerApplications.filter((a) => a.status === 'pending').length} · অপেক্ষমাণ অর্ডার:{' '}
                      {resellerOrders.filter((o) => o.orderStatus === 'pending').length}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('sellers')}
                  className="px-4 py-2 text-xs font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B]"
                >
                  রিসেলার অ্যাকাউন্ট খুলুন
                </button>
              </div>
            </div>
            );
          })()}

          {/* DEDICATED RESELLER ACCOUNTS & ORDERS TAB */}
          {activeTab === 'sellers' && (() => {
            const pendingCount = sellerApplications.filter((a) => a.status === 'pending').length;
            const approvedCount = sellerApplications.filter((a) => a.status === 'approved').length;
            const rejectedCount = sellerApplications.filter((a) => a.status === 'rejected').length;
            const visibleApps = sellerApplications.filter(
              (a) => sellerStatusFilter === 'all' || a.status === sellerStatusFilter
            );
            const pendingOrdersCount = resellerOrders.filter((o) => o.orderStatus === 'pending').length;
            const deliveredOrdersCount = resellerOrders.filter((o) => o.orderStatus === 'delivered').length;
            const totalResellerProfit = resellerOrders
              .filter((o) => o.orderStatus === 'delivered')
              .reduce((sum, o) => sum + (o.profitAmount || 0), 0);
            const visibleResellerOrders = resellerOrders.filter(
              (o) => resellerOrderFilter === 'all' || o.orderStatus === resellerOrderFilter
            );
            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#1D1829]">রিসেলার অ্যাকাউন্ট ও অর্ডার</h2>
                    <p className="text-xs text-[#6E6687] mt-0.5">
                      স্টোরফ্রন্টের &quot;রিসেলার হোন&quot; আবেদন ও রিসেলারদের পাঠানো কাস্টমার অর্ডার এখান থেকে পরিচালনা করুন
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DDD5F0] bg-white p-1 shadow-xs">
                    {[
                      { id: 'applications' as const, label: `আবেদন (${sellerApplications.length})`, alert: pendingCount },
                      { id: 'resellers' as const, label: `রিসেলার (${resellers.length})`, alert: 0 },
                      { id: 'orders' as const, label: `অর্ডার (${resellerOrders.length})`, alert: pendingOrdersCount },
                      {
                        id: 'withdrawals' as const,
                        label: `উইথড্র (${resellerWithdrawals.length})`,
                        alert: resellerWithdrawals.filter((w) => w.status === 'pending').length,
                      },
                      {
                        id: 'wallet' as const,
                        label: `ওয়ালেট (${resellerWalletEntries.length})`,
                        alert: resellerWalletEntries.filter((w) => w.status === 'pending').length,
                      },
                      {
                        id: 'packages' as const,
                        label:
                          resellerPackageRequests.length > 0
                            ? `প্যাকেজ এডিট (${resellerPackageRequests.length})`
                            : 'প্যাকেজ এডিট',
                        alert: resellerPackageRequests.filter((p) => p.status === 'pending').length,
                      },
                      {
                        id: 'requests' as const,
                        label: `প্রোডাক্ট রিকোয়েস্ট (${resellerProductRequests.length})`,
                        alert: resellerProductRequests.filter((r) => r.status === 'pending').length,
                      },
                      { id: 'settings' as const, label: 'A-to-Z সেটিংস', alert: 0 },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setResellerSubTab(st.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                          resellerSubTab === st.id
                            ? 'bg-[#0B1623] text-white'
                            : 'text-[#574F6E] hover:text-[#0B1623] hover:bg-[#F5F2FC]'
                        }`}
                      >
                        <span>{st.label}</span>
                        {st.alert > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-full bg-amber-400 text-[#0B1623] font-bold">
                            {st.alert}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {resellerSubTab === 'applications' ? (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: 'মোট আবেদন', value: sellerApplications.length, tone: 'text-[#1D1829]' },
                        { label: 'অপেক্ষমাণ', value: pendingCount, tone: 'text-amber-700' },
                        { label: 'অনুমোদিত রিসেলার', value: approvedCount, tone: 'text-emerald-700' },
                        { label: 'বাতিল', value: rejectedCount, tone: 'text-red-600' },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs"
                        >
                          <p className="text-xs text-[#6E6687]">{stat.label}</p>
                          <p className={`text-2xl font-bold font-mono mt-1 ${stat.tone}`}>
                            {stat.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                      <div className="px-5 py-4 border-b border-[#EEEAF8] flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-[#1D1829]">
                          আবেদনের তালিকা ({visibleApps.length})
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: `সব (${sellerApplications.length})` },
                              { id: 'pending', label: `অপেক্ষমাণ (${pendingCount})` },
                              { id: 'approved', label: `অনুমোদিত (${approvedCount})` },
                              { id: 'rejected', label: `বাতিল (${rejectedCount})` },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setSellerStatusFilter(f.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                sellerStatusFilter === f.id
                                  ? 'bg-[#0B1623] border-[#0B1623] text-white'
                                  : 'bg-[#FAF8FE] border-[#DDD5F0] text-[#574F6E] hover:border-[#0B1623]/40'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {visibleApps.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                          <Store className="w-8 h-8 text-[#B5A8D6] mx-auto" />
                          <p className="text-sm font-medium text-[#1D1829]">
                            এই ফিল্টারে কোনো রিসেলার আবেদন নেই
                          </p>
                          <p className="text-xs text-[#6E6687]">
                            গ্রাহকরা স্টোরফ্রন্টের &quot;রিসেলার হোন&quot; বাটন থেকে আবেদন করলে এখানে সাথে সাথে দেখা যাবে।
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Mobile Cards View */}
                          <div className="md:hidden divide-y divide-[#EEEAF8]">
                            {visibleApps.map((app) => {
                              const origin =
                                typeof window !== 'undefined' ? window.location.origin : '';
                              const linkedUser =
                                app.sellerUid ||
                                (app.userId && app.userId !== 'guest' ? app.userId : '') ||
                                (app.email
                                  ? users.find(
                                      (u) => u.email.toLowerCase() === app.email?.toLowerCase()
                                    )?.uid || ''
                                  : '');
                              const waMessage =
                                app.status === 'approved'
                                  ? `অভিনন্দন ${app.applicantName}! ${settings.storeName}-এ আপনার রিসেলার শপ "${app.shopName}" অনুমোদিত হয়েছে (কোড: ${app.id})। ${origin ? `${origin} এ গিয়ে ` : ''}Google দিয়ে লগইন করলেই আপনার রিসেলার ড্যাশবোর্ড খুলে যাবে।`
                                  : app.status === 'rejected'
                                    ? `আসসালামু আলাইকুম ${app.applicantName}, ${settings.storeName}-এ আপনার "${app.shopName}" আবেদনটি (কোড: ${app.id}) এই মুহূর্তে অনুমোদিত হয়নি। বিস্তারিত জানতে রিপ্লাই করুন।`
                                    : `আসসালামু আলাইকুম ${app.applicantName}, ${settings.storeName}-এ আপনার "${app.shopName}" রিসেলার আবেদন (কোড: ${app.id}) সম্পর্কে যোগাযোগ করছি।`;
                              const waUrl = buildWhatsAppUrl(app.phone, waMessage);
                              const statusBadge =
                                app.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : app.status === 'rejected'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200';
                              const statusLabel =
                                app.status === 'approved'
                                  ? 'অনুমোদিত'
                                  : app.status === 'rejected'
                                    ? 'বাতিল'
                                    : 'অপেক্ষমাণ';
                              return (
                                <div key={app.id} className="p-4 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-[#1D1829] truncate">
                                        {app.shopName}
                                      </p>
                                      <p className="text-xs text-[#574F6E]">{app.applicantName}</p>
                                      <p className="text-[10px] font-mono text-[#6E6687]">
                                        কোড: {app.id}
                                      </p>
                                    </div>
                                    <span
                                      className={`px-2 py-0.5 rounded border text-[11px] font-medium shrink-0 ${statusBadge}`}
                                    >
                                      {statusLabel}
                                    </span>
                                  </div>
                                  <div className="text-xs text-[#574F6E] space-y-0.5">
                                    <p className="font-mono text-[#1D1829]">{app.phone}</p>
                                    <p>
                                      {app.city} · {app.category}
                                    </p>
                                    {app.email && <p className="text-[11px] break-all">{app.email}</p>}
                                    {app.status === 'approved' && (
                                      <p
                                        className={`text-[11px] font-medium ${
                                          app.sellerUid
                                            ? 'text-emerald-700'
                                            : linkedUser
                                              ? 'text-blue-700'
                                              : 'text-amber-700'
                                        }`}
                                      >
                                        {app.sellerUid
                                          ? 'ড্যাশবোর্ড চালু'
                                          : linkedUser
                                            ? 'লগইন লিংক পাওয়া গেছে'
                                            : 'গেস্ট — লগইন করে জানালে চালু হবে'}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`${app.shopName} হোয়াটসঅ্যাপে যোগাযোগ`}
                                        className="p-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                                      >
                                        <WhatsAppIcon className="w-4 h-4" />
                                      </a>
                                    )}
                                    {onUpdateSellerApplicationStatus &&
                                      (app.status !== 'approved' ||
                                        (!app.sellerUid && Boolean(linkedUser))) && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await onUpdateSellerApplicationStatus(app.id, 'approved');
                                            showToast(
                                              linkedUser
                                                ? `${app.shopName} অনুমোদিত ও রিসেলার ড্যাশবোর্ড চালু হয়েছে`
                                                : `${app.shopName} অনুমোদিত হয়েছে (হোয়াটসঅ্যাপে লগইন লিংক পাঠান)`
                                            );
                                          }}
                                          className="flex-1 py-2 px-3 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                                        >
                                          {app.status === 'approved' ? 'ড্যাশবোর্ড চালু' : 'অনুমোদন'}
                                        </button>
                                      )}
                                    {onUpdateSellerApplicationStatus && app.status !== 'rejected' && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onUpdateSellerApplicationStatus(app.id, 'rejected');
                                          showToast(`${app.shopName} বাতিল করা হয়েছে`);
                                        }}
                                        className="py-2 px-3 text-xs font-medium border border-[#DDD5F0] text-[#574F6E] rounded-lg hover:bg-[#F5F2FC]"
                                      >
                                        বাতিল
                                      </button>
                                    )}
                                    {onDeleteSellerApplication && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onDeleteSellerApplication(app.id);
                                          showToast('রিসেলার আবেদন মুছে ফেলা হয়েছে');
                                        }}
                                        aria-label="আবেদন মুছে ফেলুন"
                                        className="p-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Table */}
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-[#FAF8FE] text-[#6E6687] border-b border-[#EEEAF8]">
                                <tr>
                                  <th className="py-2.5 px-4 font-medium">শপ ও আবেদনকারী</th>
                                  <th className="py-2.5 px-4 font-medium">যোগাযোগ</th>
                                  <th className="py-2.5 px-4 font-medium">শহর / ক্যাটাগরি</th>
                                  <th className="py-2.5 px-4 font-medium">অবস্থা</th>
                                  <th className="py-2.5 px-4 font-medium text-right">অ্যাকশন</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#F3EFFB]">
                                {visibleApps.map((app) => {
                                  const origin =
                                    typeof window !== 'undefined' ? window.location.origin : '';
                                  const linkedUser =
                                    app.sellerUid ||
                                    (app.userId && app.userId !== 'guest' ? app.userId : '') ||
                                    (app.email
                                      ? users.find(
                                          (u) => u.email.toLowerCase() === app.email?.toLowerCase()
                                        )?.uid || ''
                                      : '');
                                  const waMessage =
                                    app.status === 'approved'
                                      ? `অভিনন্দন ${app.applicantName}! ${settings.storeName}-এ আপনার রিসেলার শপ "${app.shopName}" অনুমোদিত হয়েছে (কোড: ${app.id})। ${origin ? `${origin} এ গিয়ে ` : ''}Google দিয়ে লগইন করলেই আপনার রিসেলার ড্যাশবোর্ড খুলে যাবে।`
                                      : app.status === 'rejected'
                                        ? `আসসালামু আলাইকুম ${app.applicantName}, ${settings.storeName}-এ আপনার "${app.shopName}" আবেদনটি (কোড: ${app.id}) এই মুহূর্তে অনুমোদিত হয়নি। বিস্তারিত জানতে রিপ্লাই করুন।`
                                        : `আসসালামু আলাইকুম ${app.applicantName}, ${settings.storeName}-এ আপনার "${app.shopName}" রিসেলার আবেদন (কোড: ${app.id}) সম্পর্কে যোগাযোগ করছি।`;
                                  const waUrl = buildWhatsAppUrl(app.phone, waMessage);
                                  const statusBadge =
                                    app.status === 'approved'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : app.status === 'rejected'
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200';
                                  const statusLabel =
                                    app.status === 'approved'
                                      ? 'অনুমোদিত'
                                      : app.status === 'rejected'
                                        ? 'বাতিল'
                                        : 'অপেক্ষমাণ';
                                  return (
                                    <tr key={app.id}>
                                      <td className="py-3 px-4">
                                        <p className="font-semibold text-[#1D1829]">{app.shopName}</p>
                                        <p className="text-[#574F6E]">{app.applicantName}</p>
                                        <p className="text-[10px] font-mono text-[#6E6687] mt-0.5">
                                          কোড: {app.id}
                                        </p>
                                        {app.message && (
                                          <p className="text-[11px] text-[#6E6687] mt-1 max-w-xs line-clamp-2">
                                            {app.message}
                                          </p>
                                        )}
                                      </td>
                                      <td className="py-3 px-4">
                                        <p className="font-mono text-[#1D1829]">{app.phone}</p>
                                        {app.email && (
                                          <p className="text-[11px] text-[#6E6687]">{app.email}</p>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 text-[#574F6E]">
                                        <p>{app.city}</p>
                                        <p className="text-[11px] text-[#6E6687]">{app.category}</p>
                                      </td>
                                      <td className="py-3 px-4 space-y-1">
                                        <span
                                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${statusBadge}`}
                                        >
                                          {statusLabel}
                                        </span>
                                        {app.status === 'approved' && (
                                          <p
                                            className={`text-[10px] font-medium ${
                                              app.sellerUid
                                                ? 'text-emerald-700'
                                                : linkedUser
                                                  ? 'text-blue-700'
                                                  : 'text-amber-700'
                                            }`}
                                          >
                                            {app.sellerUid
                                              ? 'ড্যাশবোর্ড চালু'
                                              : linkedUser
                                                ? 'লগইন লিংক পাওয়া গেছে'
                                                : 'গেস্ট — লগইন করে জানালে চালু হবে'}
                                          </p>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1.5">
                                          {waUrl && (
                                            <a
                                              href={waUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              title={
                                                app.status === 'approved'
                                                  ? 'অনুমোদনের বার্তা ও লিংক পাঠান'
                                                  : 'হোয়াটসঅ্যাপে যোগাযোগ'
                                              }
                                              aria-label={`${app.shopName} হোয়াটসঅ্যাপে যোগাযোগ`}
                                              className="p-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-100"
                                            >
                                              <WhatsAppIcon className="w-3.5 h-3.5" />
                                            </a>
                                          )}
                                          {onUpdateSellerApplicationStatus &&
                                            (app.status !== 'approved' ||
                                              (!app.sellerUid && Boolean(linkedUser))) && (
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  await onUpdateSellerApplicationStatus(app.id, 'approved');
                                                  showToast(
                                                    linkedUser
                                                      ? `${app.shopName} অনুমোদিত ও রিসেলার ড্যাশবোর্ড চালু হয়েছে`
                                                      : `${app.shopName} অনুমোদিত হয়েছে (হোয়াটসঅ্যাপে লগইন লিংক পাঠান)`
                                                  );
                                                }}
                                                className="px-2.5 py-1 text-[11px] font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                                              >
                                                {app.status === 'approved' ? 'ড্যাশবোর্ড চালু' : 'অনুমোদন'}
                                              </button>
                                            )}
                                          {onUpdateSellerApplicationStatus && app.status !== 'rejected' && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                await onUpdateSellerApplicationStatus(app.id, 'rejected');
                                                showToast(`${app.shopName} বাতিল করা হয়েছে`);
                                              }}
                                              className="px-2.5 py-1 text-[11px] font-medium border border-[#DDD5F0] text-[#574F6E] rounded-md hover:bg-[#F5F2FC]"
                                            >
                                              বাতিল
                                            </button>
                                          )}
                                          {onDeleteSellerApplication && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                await onDeleteSellerApplication(app.id);
                                                showToast('রিসেলার আবেদন মুছে ফেলা হয়েছে');
                                              }}
                                              aria-label="আবেদন মুছে ফেলুন"
                                              className="p-1.5 border border-red-200 text-red-600 rounded-md hover:bg-red-50"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  </>
                ) : resellerSubTab === 'orders' ? (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: 'মোট রিসেলার অর্ডার', value: resellerOrders.length, tone: 'text-[#1D1829]' },
                        { label: 'অপেক্ষমাণ', value: pendingOrdersCount, tone: 'text-amber-700' },
                        { label: 'ডেলিভারি সম্পন্ন', value: deliveredOrdersCount, tone: 'text-emerald-700' },
                        {
                          label: 'রিসেলারের অর্জিত লাভ',
                          value: formatMoney(totalResellerProfit, settings.currencySymbol),
                          tone: 'text-[#7C3AED]',
                        },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs"
                        >
                          <p className="text-xs text-[#6E6687]">{stat.label}</p>
                          <p className={`text-xl sm:text-2xl font-bold font-mono mt-1 ${stat.tone}`}>
                            {stat.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <ProfitAnalyticsCard
                      orders={resellerOrders}
                      currencySymbol={settings.currencySymbol}
                      title="রিসেলার প্যাকেজিং খরচ ও নিট লাভের রিপোর্ট"
                    />

                    <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                      <div className="px-5 py-4 border-b border-[#EEEAF8] flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-[#1D1829]">
                          রিসেলার অর্ডারের তালিকা ({visibleResellerOrders.length})
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'all', label: `সব (${resellerOrders.length})` },
                              { id: 'pending', label: `অপেক্ষমাণ` },
                              { id: 'confirmed', label: `নিশ্চিত` },
                              { id: 'shipped', label: `পাঠানো` },
                              { id: 'delivered', label: `সম্পন্ন` },
                              { id: 'cancelled', label: `বাতিল` },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setResellerOrderFilter(f.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                resellerOrderFilter === f.id
                                  ? 'bg-[#0B1623] border-[#0B1623] text-white'
                                  : 'bg-[#FAF8FE] border-[#DDD5F0] text-[#574F6E] hover:border-[#0B1623]/40'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {visibleResellerOrders.length === 0 ? (
                        <div className="p-10 text-center space-y-2">
                          <Package className="w-8 h-8 text-[#B5A8D6] mx-auto" />
                          <p className="text-sm font-medium text-[#1D1829]">
                            এই ফিল্টারে কোনো রিসেলার অর্ডার নেই
                          </p>
                          <p className="text-xs text-[#6E6687]">
                            অনুমোদিত রিসেলাররা ড্যাশবোর্ড থেকে অর্ডার সাবমিট করলে এখানে সাথে সাথে চলে আসবে।
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Mobile Cards View */}
                          <div className="md:hidden divide-y divide-[#EEEAF8]">
                            {visibleResellerOrders.map((order) => {
                              const draft = courierDrafts[order.id] ?? {
                                courierName: order.courierName || '',
                                courierTrackingId: order.courierTrackingId || '',
                              };
                              const badge =
                                order.orderStatus === 'delivered'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : order.orderStatus === 'cancelled'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : order.orderStatus === 'shipped'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : order.orderStatus === 'confirmed'
                                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200';
                              const rRisk = computeResellerOrderRisk(order, resellerOrders);
                              const rRiskCls =
                                rRisk.level === 'high'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : rRisk.isDuplicate24h || rRisk.level === 'medium'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                              const waMsg = `আসসালামু আলাইকুম ${order.customerName}, ${order.resellerShopName || settings.storeName} থেকে আপনার অর্ডার #${order.orderNumber} এর বর্তমান অবস্থা: ${ORDER_STATUS_BN[order.orderStatus]}। মোট বিল: ${formatMoney(order.customerTotal, settings.currencySymbol)}${order.courierTrackingId ? ` | ${order.courierName || 'কুরিয়ার'} ট্র্যাকিং: ${order.courierTrackingId}` : ''}। ধন্যবাদ!`;
                              const waUrl = buildWhatsAppUrl(order.customerPhone, waMsg);
                              return (
                                <div key={order.id} className="p-4 space-y-3 text-xs">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="font-mono font-bold text-sm text-[#1D1829]">
                                          #{order.orderNumber}
                                        </p>
                                        <span
                                          title={rRisk.reasons.join(', ') || 'যাচাই পাস'}
                                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${rRiskCls}`}
                                        >
                                          {rRisk.label}
                                        </span>
                                      </div>
                                      <p className="text-[#574F6E] font-medium">
                                        {order.resellerShopName} ({order.resellerName})
                                      </p>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded border text-[11px] font-medium shrink-0 ${badge}`}>
                                      {ORDER_STATUS_BN[order.orderStatus]}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold"
                                      >
                                        <WhatsAppIcon className="w-3 h-3" />
                                        WhatsApp আপডেট
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInvoiceLang('bn');
                                        setInvoiceOrder({
                                          id: order.id,
                                          orderNumber: order.orderNumber,
                                          userId: order.resellerUid,
                                          customerName: order.customerName,
                                          customerEmail: '',
                                          customerPhone: order.customerPhone,
                                          shippingAddress: order.shippingAddress,
                                          deliveryZone: order.deliveryZone,
                                          items: [
                                            {
                                              productId: order.productId,
                                              title:
                                                order.items && order.items.length > 1
                                                  ? order.items.map((it) => `${it.title} ×${it.quantity}`).join(', ')
                                                  : order.productTitle,
                                              price: order.resellerUnitPrice,
                                              quantity: 1,
                                              selectedColor: order.selectedColor,
                                            },
                                          ],
                                          subtotal: order.resellerUnitPrice,
                                          deliveryFee: order.deliveryFee,
                                          totalAmount: order.customerTotal,
                                          paymentMethod: 'cod',
                                          paymentStatus: order.advancePaymentStatus === 'verified' ? 'paid' : 'unpaid',
                                          orderStatus: order.orderStatus,
                                          cashCollectedAmount: 0,
                                          courierName: order.courierName,
                                          courierTrackingId: order.courierTrackingId,
                                          adminNote: order.note || '',
                                          createdAt: order.createdAt,
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] text-[11px] font-semibold"
                                    >
                                      <FileText className="w-3 h-3" />
                                      ইনভয়েস
                                    </button>
                                  </div>

                                  <div className="p-2.5 rounded-lg bg-[#FAF8FE] border border-[#EEEAF8] space-y-1">
                                    <p className="font-semibold text-[#1D1829]">
                                      {order.productTitle} × {order.quantity}
                                      {order.selectedColor ? ` (${order.selectedColor})` : ''}
                                    </p>
                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#574F6E]">
                                      <span>স্টোর: {formatMoney(order.baseUnitPrice, settings.currencySymbol)}</span>
                                      <span>বিক্রি: {formatMoney(order.resellerUnitPrice, settings.currencySymbol)}</span>
                                      <span className="text-emerald-700 font-bold">
                                        লাভ: {formatMoney(order.profitAmount, settings.currencySymbol)}
                                      </span>
                                    </div>
                                    <p className="font-mono font-bold text-[#0B1623]">
                                      ক্রেতার মোট বিল: {formatMoney(order.customerTotal, settings.currencySymbol)} (
                                      {order.deliveryZone === 'inside_dhaka' ? 'ঢাকা' : 'ঢাকার বাইরে'})
                                    </p>
                                    {typeof order.advanceOrderCharge === 'number' && order.advanceOrderCharge > 0 && (
                                      order.advancePaymentMethod === 'order_balance' ? (
                                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg border bg-indigo-50 border-indigo-200 text-indigo-800 text-[11px] font-semibold">
                                          অর্ডার ব্যালেন্স থেকে পরিশোধিত: {formatMoney(order.advanceOrderCharge, settings.currencySymbol)} ✓
                                        </div>
                                      ) : (
                                        <div className={`mt-1.5 p-2 rounded-lg border text-[11px] space-y-1 ${
                                          order.advancePaymentStatus === 'verified'
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                            : order.advancePaymentStatus === 'rejected'
                                              ? 'bg-red-50 border-red-200 text-red-700'
                                              : 'bg-amber-50 border-amber-200 text-amber-900'
                                        }`}>
                                          <p className="font-bold">
                                            অগ্রিম: {formatMoney(order.advanceOrderCharge, settings.currencySymbol)}{' '}
                                            {order.advancePaymentProvider ? `(${order.advancePaymentProvider.toUpperCase()})` : ''}
                                          </p>
                                          <p className="font-mono">
                                            নম্বর: {order.advanceSenderNumber || '-'} · TrxID: {order.advanceTransactionId || '-'}
                                          </p>
                                          {onUpdateResellerOrder && (
                                            <select
                                              value={order.advancePaymentStatus || 'pending'}
                                              disabled={savingResellerOrderId === order.id}
                                              onChange={async (e) => {
                                                setSavingResellerOrderId(order.id);
                                                try {
                                                  await onUpdateResellerOrder(order.id, {
                                                    orderStatus: order.orderStatus,
                                                    courierName: draft.courierName,
                                                    courierTrackingId: draft.courierTrackingId,
                                                    advancePaymentStatus: e.target.value as 'pending' | 'verified' | 'rejected',
                                                  });
                                                  showToast(`#${order.orderNumber} অগ্রিম পেমেন্ট আপডেট হয়েছে`);
                                                } finally {
                                                  setSavingResellerOrderId(null);
                                                }
                                              }}
                                              className="w-full px-2 py-1 text-[11px] font-semibold bg-white border border-current/25 rounded"
                                            >
                                              <option value="pending">পেমেন্ট যাচাই বাকি</option>
                                              <option value="verified">পেমেন্ট যাচাইকৃত ✓</option>
                                              <option value="rejected">পেমেন্ট বাতিল</option>
                                            </select>
                                          )}
                                        </div>
                                      )
                                    )}
                                  </div>

                                  <div className="space-y-0.5 text-[#574F6E]">
                                    <p className="font-medium text-[#1D1829]">
                                      ক্রেতা: {order.customerName} · <span className="font-mono">{order.customerPhone}</span>
                                    </p>
                                    <p>{order.shippingAddress}</p>
                                    {order.note && <p className="text-[#7C3AED]">নোট: {order.note}</p>}
                                  </div>

                                  {onUpdateResellerOrder && (
                                    <div className="space-y-2 pt-1">
                                      <div className="grid grid-cols-2 gap-2">
                                        <input
                                          type="text"
                                          value={draft.courierName}
                                          onChange={(e) =>
                                            setCourierDrafts((prev) => ({
                                              ...prev,
                                              [order.id]: { ...draft, courierName: e.target.value },
                                            }))
                                          }
                                          placeholder="কুরিয়ার (Steadfast...)"
                                          className="px-2.5 py-1.5 text-xs bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                        />
                                        <input
                                          type="text"
                                          value={draft.courierTrackingId}
                                          onChange={(e) =>
                                            setCourierDrafts((prev) => ({
                                              ...prev,
                                              [order.id]: {
                                                ...draft,
                                                courierTrackingId: e.target.value,
                                              },
                                            }))
                                          }
                                          placeholder="ট্র্যাকিং আইডি"
                                          className="px-2.5 py-1.5 text-xs font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                        />
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <select
                                          value={order.orderStatus}
                                          onChange={async (e) => {
                                            setSavingResellerOrderId(order.id);
                                            try {
                                              await onUpdateResellerOrder(order.id, {
                                                orderStatus: e.target.value as OrderStatus,
                                                courierName: draft.courierName,
                                                courierTrackingId: draft.courierTrackingId,
                                              });
                                              showToast(`#${order.orderNumber} স্ট্যাটাস আপডেট হয়েছে`);
                                            } finally {
                                              setSavingResellerOrderId(null);
                                            }
                                          }}
                                          disabled={savingResellerOrderId === order.id}
                                          className="flex-1 px-2.5 py-2 text-xs bg-white border border-[#D8CFF0] rounded-lg font-medium"
                                        >
                                          {(
                                            ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]
                                          ).map((st) => (
                                            <option key={st} value={st}>
                                              {ORDER_STATUS_BN[st]}
                                            </option>
                                          ))}
                                        </select>
                                        <button
                                          type="button"
                                          disabled={savingResellerOrderId === order.id}
                                          onClick={async () => {
                                            setSavingResellerOrderId(order.id);
                                            try {
                                              await onUpdateResellerOrder(order.id, {
                                                orderStatus: order.orderStatus,
                                                courierName: draft.courierName,
                                                courierTrackingId: draft.courierTrackingId,
                                              });
                                              showToast(`#${order.orderNumber} ট্র্যাকিং সেভ হয়েছে`);
                                            } finally {
                                              setSavingResellerOrderId(null);
                                            }
                                          }}
                                          className="px-3 py-2 text-xs font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] disabled:opacity-60"
                                        >
                                          সেভ
                                        </button>
                                        {onDeleteResellerOrder && (
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              await onDeleteResellerOrder(order.id);
                                              showToast('রিসেলার অর্ডার মুছে ফেলা হয়েছে');
                                            }}
                                            aria-label="অর্ডার মুছে ফেলুন"
                                            className="p-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Table */}
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-[#FAF8FE] text-[#6E6687] border-b border-[#EEEAF8]">
                                <tr>
                                  <th className="py-2.5 px-4 font-medium">অর্ডার ও রিসেলার</th>
                                  <th className="py-2.5 px-4 font-medium">পণ্য ও লাভ</th>
                                  <th className="py-2.5 px-4 font-medium">ক্রেতার তথ্য</th>
                                  <th className="py-2.5 px-4 font-medium">কুরিয়ার ট্র্যাকিং</th>
                                  <th className="py-2.5 px-4 font-medium text-right">স্ট্যাটাস ও অ্যাকশন</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#F3EFFB]">
                                {visibleResellerOrders.map((order) => {
                                  const draft = courierDrafts[order.id] ?? {
                                    courierName: order.courierName || '',
                                    courierTrackingId: order.courierTrackingId || '',
                                  };
                                  const rRisk = computeResellerOrderRisk(order, resellerOrders);
                                  const rRiskCls =
                                    rRisk.level === 'high'
                                      ? 'bg-red-50 text-red-700 border-red-200'
                                      : rRisk.isDuplicate24h || rRisk.level === 'medium'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                  const waMsg = `আসসালামু আলাইকুম ${order.customerName}, ${order.resellerShopName || settings.storeName} থেকে আপনার অর্ডার #${order.orderNumber} এর বর্তমান অবস্থা: ${ORDER_STATUS_BN[order.orderStatus]}। মোট বিল: ${formatMoney(order.customerTotal, settings.currencySymbol)}${order.courierTrackingId ? ` | ${order.courierName || 'কুরিয়ার'} ট্র্যাকিং: ${order.courierTrackingId}` : ''}। ধন্যবাদ!`;
                                  const waUrl = buildWhatsAppUrl(order.customerPhone, waMsg);
                                  return (
                                    <tr key={order.id} className="align-top">
                                      <td className="py-3 px-4">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <p className="font-mono font-bold text-[#1D1829]">
                                            #{order.orderNumber}
                                          </p>
                                          <span
                                            title={rRisk.reasons.join(', ') || 'যাচাই পাস'}
                                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${rRiskCls}`}
                                          >
                                            {rRisk.label}
                                          </span>
                                        </div>
                                        <p className="font-medium text-[#3D3554]">
                                          {order.resellerShopName}
                                        </p>
                                        <p className="text-[11px] text-[#6E6687]">
                                          {order.resellerName}
                                        </p>
                                      </td>
                                      <td className="py-3 px-4 space-y-0.5">
                                        <p className="font-semibold text-[#1D1829]">
                                          {order.productTitle} × {order.quantity}
                                          {order.selectedColor ? ` (${order.selectedColor})` : ''}
                                        </p>
                                        <p className="font-mono text-[11px] text-[#574F6E]">
                                          স্টোর: {formatMoney(order.baseUnitPrice, settings.currencySymbol)} → বিক্রি:{' '}
                                          {formatMoney(order.resellerUnitPrice, settings.currencySymbol)}
                                        </p>
                                        <p className="font-mono text-[11px] font-bold text-emerald-700">
                                          লাভ: {formatMoney(order.profitAmount, settings.currencySymbol)} · বিল:{' '}
                                          {formatMoney(order.customerTotal, settings.currencySymbol)}
                                        </p>
                                        {typeof order.advanceOrderCharge === 'number' && order.advanceOrderCharge > 0 && (
                                          order.advancePaymentMethod === 'order_balance' ? (
                                            <div className="mt-1.5 px-2.5 py-1 rounded-lg border bg-indigo-50 border-indigo-200 text-indigo-800 text-[10px] font-semibold">
                                              অর্ডার ব্যালেন্স থেকে পরিশোধিত: {formatMoney(order.advanceOrderCharge, settings.currencySymbol)} ✓
                                            </div>
                                          ) : (
                                            <div className={`mt-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] space-y-1 ${
                                              order.advancePaymentStatus === 'verified'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : order.advancePaymentStatus === 'rejected'
                                                  ? 'bg-red-50 border-red-200 text-red-700'
                                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                                            }`}>
                                              <p className="font-bold">
                                                অগ্রিম {formatMoney(order.advanceOrderCharge, settings.currencySymbol)}{' '}
                                                {order.advancePaymentProvider ? `· ${order.advancePaymentProvider.toUpperCase()}` : ''}
                                              </p>
                                              <p className="font-mono">
                                                {order.advanceSenderNumber || '-'} · {order.advanceTransactionId || '-'}
                                              </p>
                                              {onUpdateResellerOrder && (
                                                <select
                                                  value={order.advancePaymentStatus || 'pending'}
                                                  disabled={savingResellerOrderId === order.id}
                                                  onChange={async (e) => {
                                                    setSavingResellerOrderId(order.id);
                                                    try {
                                                      await onUpdateResellerOrder(order.id, {
                                                        orderStatus: order.orderStatus,
                                                        courierName: draft.courierName,
                                                        courierTrackingId: draft.courierTrackingId,
                                                        advancePaymentStatus: e.target.value as 'pending' | 'verified' | 'rejected',
                                                      });
                                                      showToast(`#${order.orderNumber} অগ্রিম পেমেন্ট আপডেট হয়েছে`);
                                                    } finally {
                                                      setSavingResellerOrderId(null);
                                                    }
                                                  }}
                                                  className="w-full px-1.5 py-0.5 text-[10px] font-semibold bg-white border border-current/25 rounded"
                                                >
                                                  <option value="pending">যাচাই বাকি</option>
                                                  <option value="verified">যাচাইকৃত ✓</option>
                                                  <option value="rejected">বাতিল</option>
                                                </select>
                                              )}
                                            </div>
                                          )
                                        )}
                                      </td>
                                      <td className="py-3 px-4 space-y-0.5 text-[#574F6E] max-w-[220px]">
                                        <p className="font-medium text-[#1D1829]">{order.customerName}</p>
                                        <p className="font-mono text-[11px]">{order.customerPhone}</p>
                                        <p className="text-[11px] line-clamp-2">{order.shippingAddress}</p>
                                        <p className="text-[10px] text-[#6E6687]">
                                          {order.deliveryZone === 'inside_dhaka' ? 'ঢাকা সিটি' : 'ঢাকার বাইরে'}
                                        </p>
                                      </td>
                                      <td className="py-3 px-4">
                                        {onUpdateResellerOrder ? (
                                          <div className="space-y-1.5 min-w-[170px]">
                                            <input
                                              type="text"
                                              value={draft.courierName}
                                              onChange={(e) =>
                                                setCourierDrafts((prev) => ({
                                                  ...prev,
                                                  [order.id]: {
                                                    ...draft,
                                                    courierName: e.target.value,
                                                  },
                                                }))
                                              }
                                              placeholder="কুরিয়ার নাম"
                                              className="w-full px-2 py-1 text-[11px] bg-[#F8F6FD] border border-[#D8CFF0] rounded"
                                            />
                                            <div className="flex gap-1">
                                              <input
                                                type="text"
                                                value={draft.courierTrackingId}
                                                onChange={(e) =>
                                                  setCourierDrafts((prev) => ({
                                                    ...prev,
                                                    [order.id]: {
                                                      ...draft,
                                                      courierTrackingId: e.target.value,
                                                    },
                                                  }))
                                                }
                                                placeholder="ট্র্যাকিং আইডি"
                                                className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded"
                                              />
                                              <button
                                                type="button"
                                                disabled={savingResellerOrderId === order.id}
                                                onClick={async () => {
                                                  setSavingResellerOrderId(order.id);
                                                  try {
                                                    await onUpdateResellerOrder(order.id, {
                                                      orderStatus: order.orderStatus,
                                                      courierName: draft.courierName,
                                                      courierTrackingId: draft.courierTrackingId,
                                                    });
                                                    showToast(`#${order.orderNumber} ট্র্যাকিং সেভ হয়েছে`);
                                                  } finally {
                                                    setSavingResellerOrderId(null);
                                                  }
                                                }}
                                                className="px-2 py-1 text-[10px] font-semibold bg-[#0B1623] text-white rounded hover:bg-[#16273B]"
                                              >
                                                সেভ
                                              </button>
                                            </div>
                                          </div>
                                        ) : (
                                          <span className="font-mono text-[11px]">
                                            {order.courierName} {order.courierTrackingId}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1.5">
                                          {onUpdateResellerOrder && (
                                            <select
                                              value={order.orderStatus}
                                              disabled={savingResellerOrderId === order.id}
                                              onChange={async (e) => {
                                                setSavingResellerOrderId(order.id);
                                                try {
                                                  await onUpdateResellerOrder(order.id, {
                                                    orderStatus: e.target.value as OrderStatus,
                                                    courierName: draft.courierName,
                                                    courierTrackingId: draft.courierTrackingId,
                                                  });
                                                  showToast(`#${order.orderNumber} স্ট্যাটাস আপডেট হয়েছে`);
                                                } finally {
                                                  setSavingResellerOrderId(null);
                                                }
                                              }}
                                              className="px-2 py-1 text-[11px] bg-white border border-[#D8CFF0] rounded font-medium"
                                            >
                                              {(
                                                ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]
                                              ).map((st) => (
                                                <option key={st} value={st}>
                                                  {ORDER_STATUS_BN[st]}
                                                </option>
                                              ))}
                                            </select>
                                          )}
                                          {waUrl && (
                                            <a
                                              href={waUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              title="ক্রেতাকে WhatsApp স্ট্যাটাস পাঠান"
                                              className="p-1.5 border border-emerald-200 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100"
                                            >
                                              <WhatsAppIcon className="w-3.5 h-3.5" />
                                            </a>
                                          )}
                                          <button
                                            type="button"
                                            title="ইনভয়েস প্রিন্ট করুন"
                                            onClick={() => {
                                              setInvoiceLang('bn');
                                              setInvoiceOrder({
                                                id: order.id,
                                                orderNumber: order.orderNumber,
                                                userId: order.resellerUid,
                                                customerName: order.customerName,
                                                customerEmail: '',
                                                customerPhone: order.customerPhone,
                                                shippingAddress: order.shippingAddress,
                                                deliveryZone: order.deliveryZone,
                                                items: [
                                                  {
                                                    productId: order.productId,
                                                    title:
                                                      order.items && order.items.length > 1
                                                        ? order.items.map((it) => `${it.title} ×${it.quantity}`).join(', ')
                                                        : order.productTitle,
                                                    price: order.resellerUnitPrice,
                                                    quantity: 1,
                                                    selectedColor: order.selectedColor,
                                                  },
                                                ],
                                                subtotal: order.resellerUnitPrice,
                                                deliveryFee: order.deliveryFee,
                                                totalAmount: order.customerTotal,
                                                paymentMethod: 'cod',
                                                paymentStatus: order.advancePaymentStatus === 'verified' ? 'paid' : 'unpaid',
                                                orderStatus: order.orderStatus,
                                                cashCollectedAmount: 0,
                                                courierName: order.courierName,
                                                courierTrackingId: order.courierTrackingId,
                                                adminNote: order.note || '',
                                                createdAt: order.createdAt,
                                              });
                                            }}
                                            className="p-1.5 border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded hover:bg-[#EDE7FA]"
                                          >
                                            <FileText className="w-3.5 h-3.5" />
                                          </button>
                                          {onDeleteResellerOrder && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                await onDeleteResellerOrder(order.id);
                                                showToast('রিসেলার অর্ডার মুছে ফেলা হয়েছে');
                                              }}
                                              aria-label="অর্ডার মুছে ফেলুন"
                                              className="p-1.5 border border-red-200 text-red-600 rounded hover:bg-red-50"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Full A-to-Z Reseller Order Edit Panel */}
                    {resellerOrders.length > 0 && (
                      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[#1D1829]">
                              অর্ডার সম্পূর্ণ সম্পাদনা (দাম, লাভ, ডেলিভারি, প্যাকেজিং ও ঠিকানা)
                            </h3>
                            <p className="text-xs text-[#6E6687]">
                              যেকোনো অর্ডারে ক্লিক করে A-to-Z সব তথ্য পরিবর্তন করুন।
                            </p>
                          </div>
                          <select
                            value={editingResellerOrderId || ''}
                            onChange={(e) => {
                              const picked = resellerOrders.find((o) => o.id === e.target.value);
                              if (!picked) {
                                setEditingResellerOrderId(null);
                                setResellerOrderDraft(null);
                                return;
                              }
                              setEditingResellerOrderId(picked.id);
                              setResellerOrderDraft({
                                orderStatus: picked.orderStatus,
                                courierName: picked.courierName || '',
                                courierTrackingId: picked.courierTrackingId || '',
                                baseUnitPrice: String(picked.baseUnitPrice ?? 0),
                                resellerUnitPrice: String(picked.resellerUnitPrice ?? 0),
                                deliveryFee: String(picked.deliveryFee ?? 0),
                                packagingCharge: String(picked.packagingCharge ?? 0),
                                profitAmount: String(picked.profitAmount ?? 0),
                                advancePaymentStatus: picked.advancePaymentStatus || 'pending',
                                customerName: picked.customerName || '',
                                customerPhone: picked.customerPhone || '',
                                shippingAddress: picked.shippingAddress || '',
                                note: picked.note || '',
                              });
                            }}
                            className="px-3 py-2 text-xs bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                          >
                            <option value="">অর্ডার বেছে নিন...</option>
                            {resellerOrders.map((o) => (
                              <option key={o.id} value={o.id}>
                                #{o.orderNumber} — {o.customerName} ({o.productTitle.slice(0, 24)})
                              </option>
                            ))}
                          </select>
                        </div>

                        {editingResellerOrderId && resellerOrderDraft && onUpdateResellerOrder && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#EEEAF8] text-xs">
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">কাস্টমারের নাম</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.customerName}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, customerName: e.target.value })
                                }
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">কাস্টমারের ফোন</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.customerPhone}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, customerPhone: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-medium text-[#3D3554] mb-1">সম্পূর্ণ ঠিকানা</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.shippingAddress}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, shippingAddress: e.target.value })
                                }
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">ক্রয়মূল্য ({settings.currencySymbol})</label>
                              <input
                                type="number"
                                value={resellerOrderDraft.baseUnitPrice}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, baseUnitPrice: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">বিক্রয়মূল্য ({settings.currencySymbol})</label>
                              <input
                                type="number"
                                value={resellerOrderDraft.resellerUnitPrice}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, resellerUnitPrice: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">ডেলিভারি চার্জ</label>
                              <input
                                type="number"
                                value={resellerOrderDraft.deliveryFee}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, deliveryFee: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">প্যাকেজিং চার্জ</label>
                              <input
                                type="number"
                                value={resellerOrderDraft.packagingCharge}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, packagingCharge: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">লাভ ({settings.currencySymbol})</label>
                              <input
                                type="number"
                                value={resellerOrderDraft.profitAmount}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, profitAmount: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg font-bold"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">স্ট্যাটাস</label>
                              <select
                                value={resellerOrderDraft.orderStatus}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, orderStatus: e.target.value as OrderStatus })
                                }
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              >
                                {(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
                                  <option key={st} value={st}>{ORDER_STATUS_BN[st]}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">অগ্রিম পেমেন্ট স্ট্যাটাস</label>
                              <select
                                value={resellerOrderDraft.advancePaymentStatus}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) =>
                                    d && { ...d, advancePaymentStatus: e.target.value as 'pending' | 'verified' | 'rejected' }
                                  )
                                }
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              >
                                <option value="pending">যাচাই বাকি</option>
                                <option value="verified">যাচাইকৃত ✓</option>
                                <option value="rejected">বাতিল</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">কুরিয়ার</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.courierName}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, courierName: e.target.value })
                                }
                                placeholder="Steadfast / Pathao"
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-[#3D3554] mb-1">ট্র্যাকিং আইডি</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.courierTrackingId}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, courierTrackingId: e.target.value })
                                }
                                className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-3">
                              <label className="block font-medium text-[#3D3554] mb-1">অ্যাডমিন / অর্ডার নোট</label>
                              <input
                                type="text"
                                value={resellerOrderDraft.note}
                                onChange={(e) =>
                                  setResellerOrderDraft((d) => d && { ...d, note: e.target.value })
                                }
                                className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                              />
                            </div>
                            <div className="flex items-end gap-2">
                              <button
                                type="button"
                                disabled={savingResellerOrderId === editingResellerOrderId}
                                onClick={async () => {
                                  if (!editingResellerOrderId || !resellerOrderDraft) return;
                                  setSavingResellerOrderId(editingResellerOrderId);
                                  try {
                                    await onUpdateResellerOrder(editingResellerOrderId, {
                                      orderStatus: resellerOrderDraft.orderStatus,
                                      courierName: resellerOrderDraft.courierName,
                                      courierTrackingId: resellerOrderDraft.courierTrackingId,
                                      baseUnitPrice: Number(resellerOrderDraft.baseUnitPrice) || 0,
                                      resellerUnitPrice: Number(resellerOrderDraft.resellerUnitPrice) || 0,
                                      deliveryFee: Number(resellerOrderDraft.deliveryFee) || 0,
                                      packagingCharge: Number(resellerOrderDraft.packagingCharge) || 0,
                                      profitAmount: Number(resellerOrderDraft.profitAmount) || 0,
                                      advancePaymentStatus: resellerOrderDraft.advancePaymentStatus,
                                      customerName: resellerOrderDraft.customerName,
                                      customerPhone: resellerOrderDraft.customerPhone,
                                      shippingAddress: resellerOrderDraft.shippingAddress,
                                      note: resellerOrderDraft.note,
                                    });
                                    showToast('রিসেলার অর্ডারের সব তথ্য আপডেট হয়েছে');
                                    setEditingResellerOrderId(null);
                                    setResellerOrderDraft(null);
                                  } finally {
                                    setSavingResellerOrderId(null);
                                  }
                                }}
                                className="w-full py-2 px-4 bg-[#7C3AED] text-white font-semibold rounded-lg hover:bg-[#6D28D9]"
                              >
                                পরিবর্তন সেভ করুন
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : null}

                {/* RESELLER PROFILES TAB */}
                {resellerSubTab === 'resellers' && (
                  <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                    <div className="px-5 py-4 border-b border-[#EEEAF8]">
                      <h3 className="text-sm font-semibold text-[#1D1829]">
                        সকল অনুমোদিত রিসেলার ({resellers.length})
                      </h3>
                      <p className="text-xs text-[#6E6687] mt-0.5">
                        রিসেলারের নাম, শপের নাম, ফোন নম্বর, শহর ও অ্যাকাউন্ট স্ট্যাটাস এখান থেকে এডিট করুন।
                      </p>
                    </div>
                    {resellers.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#6E6687]">
                        এখনও কোনো অনুমোদিত রিসেলার নেই।
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EEEAF8]">
                        {resellers.map((r) => {
                          const isEditing = editingSellerUid === r.uid && sellerProfileDraft;
                          const expMs = r.expiresAt ? Date.parse(r.expiresAt) : NaN;
                          const hasExpiry = Number.isFinite(expMs);
                          const daysLeft = hasExpiry
                            ? Math.ceil((expMs - Date.now()) / 86400000)
                            : null;
                          const expDateStr = hasExpiry
                            ? new Date(expMs).toLocaleDateString('bn-BD', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '';
                          return (
                            <div key={r.uid} className="p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <p className="font-bold text-sm text-[#1D1829]">
                                    {r.ownerName} <span className="text-[#6E6687] font-normal">· {r.shopName}</span>
                                  </p>
                                  <p className="text-xs text-[#574F6E] font-mono mt-0.5">
                                    {r.phone} · {r.city} · {r.category}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                                    <span className="px-2 py-0.5 rounded-full font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                      {r.packageTier === 'business_launch'
                                        ? 'Business Launch Package'
                                        : r.packageTier === 'full_access'
                                          ? 'Full Access'
                                          : 'Starting Package'}
                                    </span>
                                    {daysLeft === null ? (
                                      <span className="text-[#6E6687]">মেয়াদ সেট করা হয়নি</span>
                                    ) : daysLeft > 0 ? (
                                      <span className={`font-semibold ${daysLeft <= 15 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                        বাকি মেয়াদ: {daysLeft} দিন ({expDateStr} পর্যন্ত)
                                      </span>
                                    ) : (
                                      <span className="font-semibold text-red-600">
                                        মেয়াদ শেষ ({expDateStr})
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      r.status === 'active'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                    }`}
                                  >
                                    {r.status === 'active' ? 'সক্রিয়' : 'স্থগিত'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isEditing) {
                                        setEditingSellerUid(null);
                                        setSellerProfileDraft(null);
                                      } else {
                                        setEditingSellerUid(r.uid);
                                        setSellerProfileDraft({
                                          ownerName: r.ownerName,
                                          shopName: r.shopName,
                                          phone: r.phone,
                                          city: r.city,
                                          category: r.category,
                                          status: r.status,
                                          packageTier: r.packageTier || 'starting',
                                          accessDays: String(
                                            daysLeft !== null && daysLeft > 0
                                              ? daysLeft
                                              : r.accessDays || 180
                                          ),
                                        });
                                      }
                                    }}
                                    className="px-3 py-1.5 text-xs font-semibold border border-[#D8CFF0] rounded-lg hover:bg-[#F5F2FC]"
                                  >
                                    {isEditing ? 'বন্ধ' : 'সম্পাদনা'}
                                  </button>
                                </div>
                              </div>
                              {isEditing && sellerProfileDraft && onUpdateSellerProfile && (
                                <div className="space-y-3 pt-2 border-t border-[#F0ECFA] text-xs">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <input
                                      type="text"
                                      value={sellerProfileDraft.ownerName}
                                      onChange={(e) => setSellerProfileDraft((d) => d && { ...d, ownerName: e.target.value })}
                                      placeholder="মালিকের নাম"
                                      className="px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={sellerProfileDraft.shopName}
                                      onChange={(e) => setSellerProfileDraft((d) => d && { ...d, shopName: e.target.value })}
                                      placeholder="শপের নাম"
                                      className="px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={sellerProfileDraft.phone}
                                      onChange={(e) => setSellerProfileDraft((d) => d && { ...d, phone: e.target.value })}
                                      placeholder="ফোন নম্বর"
                                      className="px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={sellerProfileDraft.city}
                                      onChange={(e) => setSellerProfileDraft((d) => d && { ...d, city: e.target.value })}
                                      placeholder="শহর"
                                      className="px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <select
                                      value={sellerProfileDraft.status}
                                      onChange={(e) =>
                                        setSellerProfileDraft((d) => d && { ...d, status: e.target.value as 'active' | 'suspended' })
                                      }
                                      className="px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    >
                                      <option value="active">সক্রিয় (Active)</option>
                                      <option value="suspended">স্থগিত (Suspended)</option>
                                    </select>
                                    <select
                                      value={sellerProfileDraft.packageTier}
                                      onChange={(e) =>
                                        setSellerProfileDraft((d) => d && { ...d, packageTier: e.target.value as ResellerPackageTier })
                                      }
                                      className="px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg font-medium"
                                    >
                                      {pkgPlansDraft.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.name} ({settings.currencySymbol}{p.price} · {p.days} দিন)
                                        </option>
                                      ))}
                                    </select>
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="number"
                                        min={1}
                                        max={3650}
                                        value={sellerProfileDraft.accessDays}
                                        onChange={(e) => setSellerProfileDraft((d) => d && { ...d, accessDays: e.target.value })}
                                        placeholder="মেয়াদ (দিন)"
                                        className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                      />
                                      <span className="text-[#574F6E] font-semibold shrink-0">দিন</span>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] text-[#6E6687]">দ্রুত মেয়াদ:</span>
                                      {[30, 180, 270, 585].map((preset) => (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() =>
                                            setSellerProfileDraft((d) => d && { ...d, accessDays: String(preset) })
                                          }
                                          className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold ${
                                            sellerProfileDraft.accessDays === String(preset)
                                              ? 'bg-[#0B1623] border-[#0B1623] text-white'
                                              : 'bg-white border-[#D8CFF0] text-[#3D3554] hover:border-[#0B1623]/40'
                                          }`}
                                        >
                                          {preset} দিন
                                        </button>
                                      ))}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const parsedDays = Math.min(3650, Math.max(1, Math.round(Number(sellerProfileDraft.accessDays) || 180)));
                                        const nextExpiresAt = new Date(Date.now() + parsedDays * 86400000).toISOString();
                                        await onUpdateSellerProfile(r.uid, {
                                          ownerName: sellerProfileDraft.ownerName,
                                          shopName: sellerProfileDraft.shopName,
                                          phone: sellerProfileDraft.phone,
                                          city: sellerProfileDraft.city,
                                          category: sellerProfileDraft.category,
                                          status: sellerProfileDraft.status,
                                          packageTier: sellerProfileDraft.packageTier,
                                          accessDays: parsedDays,
                                          expiresAt: nextExpiresAt,
                                        });
                                        showToast(`রিসেলার তথ্য ও ${parsedDays} দিনের মেয়াদ সেভ হয়েছে`);
                                        setEditingSellerUid(null);
                                        setSellerProfileDraft(null);
                                      }}
                                      className="px-4 py-2 bg-[#7C3AED] text-white font-semibold rounded-lg hover:bg-[#6D28D9]"
                                    >
                                      সেভ করুন
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* IN-APP WITHDRAW REQUESTS TAB */}
                {resellerSubTab === 'withdrawals' && (() => {
                  const visibleW = resellerWithdrawals.filter(
                    (w) => withdrawFilter === 'all' || w.status === withdrawFilter
                  );
                  const pendingSum = resellerWithdrawals
                    .filter((w) => w.status === 'pending')
                    .reduce((s, w) => s + (w.amount || 0), 0);
                  const paidSum = resellerWithdrawals
                    .filter((w) => w.status === 'paid')
                    .reduce((s, w) => s + (w.amount || 0), 0);
                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                          { label: 'মোট রিকোয়েস্ট', value: resellerWithdrawals.length, tone: 'text-[#1D1829]' },
                          { label: 'অপেক্ষমাণ (Pending)', value: resellerWithdrawals.filter((w) => w.status === 'pending').length, tone: 'text-amber-700' },
                          { label: 'অপেক্ষমাণ টাকা', value: formatMoney(pendingSum, settings.currencySymbol), tone: 'text-indigo-700' },
                          { label: 'মোট পরিশোধিত', value: formatMoney(paidSum, settings.currencySymbol), tone: 'text-emerald-700' },
                        ].map((k) => (
                          <div key={k.label} className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs">
                            <p className="text-xs text-[#6E6687]">{k.label}</p>
                            <p className={`text-xl font-bold font-mono mt-1 ${k.tone}`}>{k.value}</p>
                          </div>
                        ))}
                      </div>

                      <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-5 py-4 border-b border-[#EEEAF8] flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#1D1829]">
                            উইথড্র রিকোয়েস্ট সমূহ ({visibleW.length})
                          </h3>
                          <div className="flex flex-wrap gap-1.5">
                            {(['all', 'pending', 'approved', 'paid', 'rejected'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setWithdrawFilter(st)}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border ${
                                  withdrawFilter === st
                                    ? 'bg-[#0B1623] text-white border-[#0B1623]'
                                    : 'bg-white text-[#574F6E] border-[#DDD5F0]'
                                }`}
                              >
                                {st === 'all'
                                  ? 'সব'
                                  : st === 'pending'
                                    ? 'পেন্ডিং'
                                    : st === 'approved'
                                      ? 'অনুমোদিত'
                                      : st === 'paid'
                                        ? 'পরিশোধিত'
                                        : 'বাতিল'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {visibleW.length === 0 ? (
                          <div className="p-10 text-center text-sm text-[#6E6687]">
                            কোনো উইথড্র রিকোয়েস্ট পাওয়া যায়নি।
                          </div>
                        ) : (
                          <div className="divide-y divide-[#EEEAF8]">
                            {visibleW.map((w) => {
                              const draft = withdrawDrafts[w.id] || {
                                status: w.status,
                                amount: String(w.amount),
                                method: w.method,
                                accountNumber: w.accountNumber,
                                trxId: w.trxId || '',
                                adminNote: w.adminNote || '',
                              };
                              return (
                                <div key={w.id} className="p-4 space-y-3">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <p className="font-bold text-sm text-[#1D1829]">
                                        {w.resellerName} <span className="text-[#6E6687] font-normal">({w.resellerShopName})</span>
                                      </p>
                                      <p className="text-xs text-[#574F6E] font-mono mt-0.5">
                                        {w.resellerPhone} · মাধ্যম: {w.method.toUpperCase()} · অ্যাকাউন্ট: {w.accountNumber}
                                      </p>
                                      {w.note && <p className="text-xs text-[#6E6687] mt-1">নোট: {w.note}</p>}
                                    </div>
                                    <div className="text-right">
                                      <p className="text-lg font-extrabold font-mono text-[#4F46E5]">
                                        {formatMoney(w.amount, settings.currencySymbol)}
                                      </p>
                                      <span
                                        className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                          w.status === 'paid'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : w.status === 'approved'
                                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                                              : w.status === 'rejected'
                                                ? 'bg-red-50 text-red-700 border-red-200'
                                                : 'bg-amber-50 text-amber-800 border-amber-200'
                                        }`}
                                      >
                                        {w.status === 'paid'
                                          ? 'পরিশোধিত'
                                          : w.status === 'approved'
                                            ? 'অনুমোদিত'
                                            : w.status === 'rejected'
                                              ? 'বাতিল'
                                              : 'পেন্ডিং'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-xs">
                                    <select
                                      value={draft.status}
                                      onChange={(e) =>
                                        setWithdrawDrafts((prev) => ({
                                          ...prev,
                                          [w.id]: { ...draft, status: e.target.value as ResellerWithdrawalStatus },
                                        }))
                                      }
                                      className="px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    >
                                      <option value="pending">পেন্ডিং</option>
                                      <option value="approved">অনুমোদিত</option>
                                      <option value="paid">পরিশোধিত (Paid)</option>
                                      <option value="rejected">বাতিল</option>
                                    </select>
                                    <input
                                      type="number"
                                      value={draft.amount}
                                      onChange={(e) =>
                                        setWithdrawDrafts((prev) => ({
                                          ...prev,
                                          [w.id]: { ...draft, amount: e.target.value },
                                        }))
                                      }
                                      placeholder="পরিমাণ"
                                      className="px-2.5 py-1.5 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={draft.accountNumber}
                                      onChange={(e) =>
                                        setWithdrawDrafts((prev) => ({
                                          ...prev,
                                          [w.id]: { ...draft, accountNumber: e.target.value },
                                        }))
                                      }
                                      placeholder="অ্যাকাউন্ট নম্বর"
                                      className="px-2.5 py-1.5 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={draft.trxId}
                                      onChange={(e) =>
                                        setWithdrawDrafts((prev) => ({
                                          ...prev,
                                          [w.id]: { ...draft, trxId: e.target.value },
                                        }))
                                      }
                                      placeholder="TrxID (ঐচ্ছিক)"
                                      className="px-2.5 py-1.5 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      value={draft.adminNote}
                                      onChange={(e) =>
                                        setWithdrawDrafts((prev) => ({
                                          ...prev,
                                          [w.id]: { ...draft, adminNote: e.target.value },
                                        }))
                                      }
                                      placeholder="অ্যাডমিন নোট"
                                      className="px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                    />
                                    <div className="flex gap-1.5">
                                      {onUpdateResellerWithdrawal && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await onUpdateResellerWithdrawal(w.id, {
                                              status: draft.status,
                                              amount: Number(draft.amount) || w.amount,
                                              method: draft.method,
                                              accountNumber: draft.accountNumber,
                                              trxId: draft.trxId,
                                              adminNote: draft.adminNote,
                                            });
                                            showToast('উইথড্র রিকোয়েস্ট আপডেট হয়েছে');
                                          }}
                                          className="flex-1 px-3 py-1.5 bg-[#0B1623] text-white font-semibold rounded-lg hover:bg-[#16273B]"
                                        >
                                          সেভ
                                        </button>
                                      )}
                                      {onDeleteResellerWithdrawal && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await onDeleteResellerWithdrawal(w.id);
                                            showToast('উইথড্র রিকোয়েস্ট মুছে ফেলা হয়েছে');
                                          }}
                                          aria-label="মুছে ফেলুন"
                                          className="p-1.5 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* RESELLER WALLET ENTRIES (TOP-UPS & TRANSFERS) */}
                {resellerSubTab === 'wallet' && (
                  <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                    <div className="px-5 py-4 border-b border-[#EEEAF8] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#1D1829]">
                          রিসেলার অর্ডার ব্যালেন্স টপ-আপ ও ট্রান্সফার ({resellerWalletEntries.length})
                        </h3>
                        <p className="text-xs text-[#6E6687] mt-0.5">
                          রিসেলারদের পাঠানো টপ-আপ ও অর্ডার ব্যালেন্স ট্রান্সফার রিকোয়েস্ট যাচাই করে অনুমোদন দিন।
                        </p>
                      </div>
                    </div>
                    {resellerWalletEntries.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#6E6687]">
                        কোনো ওয়ালেট লেনদেন পাওয়া যায়নি।
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EEEAF8]">
                        {[...resellerWalletEntries]
                          .sort((a, b) => {
                            const pa = a.status === 'pending' ? 0 : 1;
                            const pb = b.status === 'pending' ? 0 : 1;
                            return pa - pb;
                          })
                          .map((entry) => {
                          const draft = walletEntryDrafts[entry.id] || {
                            status: entry.status,
                            adminNote: entry.adminNote || '',
                          };
                          const entryLabel =
                            entry.entryType === 'order_topup'
                              ? 'অর্ডার ব্যালেন্স টপ-আপ'
                              : entry.entryType === 'transfer_to_order'
                                ? 'আয় → অর্ডার ব্যালেন্স ট্রান্সফার'
                                : entry.entryType === 'transfer_to_earning'
                                  ? 'অর্ডার → আয় ব্যালেন্স ট্রান্সফার'
                                  : entry.entryType === 'admin_credit'
                                    ? 'অ্যাডমিন ক্রেডিট'
                                    : 'অ্যাডমিন ডেবিট';
                          const clearDraft = () =>
                            setWalletEntryDrafts((prev) => {
                              const next = { ...prev };
                              delete next[entry.id];
                              return next;
                            });
                          return (
                            <div
                              key={entry.id}
                              className={`p-4 space-y-2.5 ${entry.status === 'pending' ? 'bg-amber-50/40' : ''}`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-bold text-sm text-[#1D1829]">
                                      {entry.resellerName} ({entry.resellerShopName})
                                    </p>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                      {entryLabel}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#574F6E] font-mono mt-1">
                                    {entry.resellerPhone ? `${entry.resellerPhone} · ` : ''}
                                    {entry.provider ? `মাধ্যম: ${entry.provider.toUpperCase()} · ` : ''}
                                    {entry.senderNumber ? `নম্বর: ${entry.senderNumber} · ` : ''}
                                    {entry.trxId ? `TrxID: ${entry.trxId}` : ''}
                                  </p>
                                  {entry.note && <p className="text-xs text-[#6E6687] mt-1">নোট: {entry.note}</p>}
                                  {entry.status === 'pending' && (
                                    <p className="text-[11px] text-amber-800 font-medium mt-1">
                                      অনুমোদন না করা পর্যন্ত এই টাকা রিসেলারের ওয়ালেটে যোগ হবে না।
                                    </p>
                                  )}
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-extrabold font-mono text-[#4F46E5]">
                                    {formatMoney(entry.amount, settings.currencySymbol)}
                                  </p>
                                  <span
                                    className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      entry.status === 'approved'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : entry.status === 'rejected'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                  >
                                    {entry.status === 'approved'
                                      ? 'অনুমোদিত (ওয়ালেটে যোগ হয়েছে)'
                                      : entry.status === 'rejected'
                                        ? 'বাতিল'
                                        : 'পেন্ডিং'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {entry.status === 'pending' && onUpdateResellerWalletEntry && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await onUpdateResellerWalletEntry(entry.id, {
                                            status: 'approved',
                                            adminNote: draft.adminNote,
                                          });
                                          clearDraft();
                                          showToast(
                                            `${formatMoney(entry.amount, settings.currencySymbol)} অনুমোদিত হয়েছে এবং রিসেলারের ওয়ালেটে যোগ হয়েছে!`
                                          );
                                        } catch (err) {
                                          showToast(
                                            err instanceof Error ? err.message : 'অনুমোদন করা যায়নি'
                                          );
                                        }
                                      }}
                                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg"
                                    >
                                      অনুমোদন করুন ও ওয়ালেটে যোগ করুন
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await onUpdateResellerWalletEntry(entry.id, {
                                            status: 'rejected',
                                            adminNote: draft.adminNote,
                                          });
                                          clearDraft();
                                          showToast('টপ-আপ রিকোয়েস্ট বাতিল করা হয়েছে');
                                        } catch (err) {
                                          showToast(
                                            err instanceof Error ? err.message : 'বাতিল করা যায়নি'
                                          );
                                        }
                                      }}
                                      className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold rounded-lg"
                                    >
                                      বাতিল করুন
                                    </button>
                                  </>
                                )}
                                <select
                                  value={draft.status}
                                  onChange={(e) =>
                                    setWalletEntryDrafts((prev) => ({
                                      ...prev,
                                      [entry.id]: {
                                        ...draft,
                                        status: e.target.value as 'pending' | 'approved' | 'rejected',
                                      },
                                    }))
                                  }
                                  className="px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                >
                                  <option value="pending">পেন্ডিং</option>
                                  <option value="approved">অনুমোদন করুন</option>
                                  <option value="rejected">বাতিল করুন</option>
                                </select>
                                <input
                                  type="text"
                                  value={draft.adminNote}
                                  onChange={(e) =>
                                    setWalletEntryDrafts((prev) => ({
                                      ...prev,
                                      [entry.id]: { ...draft, adminNote: e.target.value },
                                    }))
                                  }
                                  placeholder="অ্যাডমিন নোট"
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                />
                                {onUpdateResellerWalletEntry && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await onUpdateResellerWalletEntry(entry.id, draft);
                                        clearDraft();
                                        showToast(
                                          draft.status === 'approved'
                                            ? `${formatMoney(entry.amount, settings.currencySymbol)} অনুমোদিত হয়েছে এবং রিসেলারের ওয়ালেটে যোগ হয়েছে!`
                                            : 'ওয়ালেট এন্ট্রি আপডেট হয়েছে'
                                        );
                                      } catch (err) {
                                        showToast(
                                          err instanceof Error ? err.message : 'আপডেট করা যায়নি'
                                        );
                                      }
                                    }}
                                    className="px-3 py-1.5 bg-[#0B1623] text-white font-semibold rounded-lg"
                                  >
                                    সেভ
                                  </button>
                                )}
                                {onDeleteResellerWalletEntry && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteResellerWalletEntry(entry.id);
                                      clearDraft();
                                      showToast('ওয়ালেট এন্ট্রি মুছে ফেলা হয়েছে');
                                    }}
                                    aria-label="মুছে ফেলুন"
                                    className="p-1.5 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* RESELLER PACKAGE EDITOR + UPGRADE / RENEW REQUESTS */}
                {resellerSubTab === 'packages' && (
                  <div className="space-y-5">
                    <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEEAF8] pb-3">
                        <div>
                          <h3 className="text-base font-bold text-[#1D1829]">
                            রিসেলার মেম্বারশিপ প্যাকেজ এডিটর (Membership Packages)
                          </h3>
                          <p className="text-xs text-[#6B6184] mt-0.5">
                            প্রতিটি প্যাকেজের নাম, দাম, পূর্বের দাম, মেয়াদ (দিন), ব্যাজ, বিবরণ এবং সুবিধাসমূহ এখান থেকে সরাসরি এডিট করে সেভ করুন।
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPkgPlansDraft(DEFAULT_RESELLER_PACKAGE_TIERS);
                              setPkgSaveFeedback(null);
                            }}
                            className="px-3 py-2 text-xs font-semibold border border-[#D8CFF0] text-[#3D3554] bg-[#F8F6FD] rounded-lg hover:bg-[#EDE9FE]"
                          >
                            ডিফল্ট রিসেট
                          </button>
                          <button
                            type="button"
                            disabled={savingPkgPlans}
                            onClick={() => void handleSavePackagePlans()}
                            className="px-4 py-2 text-xs font-bold bg-[#5B21B6] text-white rounded-lg hover:bg-[#4C1D95] disabled:opacity-60"
                          >
                            {savingPkgPlans ? 'সেভ হচ্ছে...' : 'প্যাকেজ সেভ করুন'}
                          </button>
                        </div>
                      </div>

                      {pkgSaveFeedback && (
                        <div
                          className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold border ${
                            pkgSaveFeedback.type === 'ok'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          {pkgSaveFeedback.text}
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {pkgPlansDraft.map((pkg, idx) => {
                          const updatePlan = (patch: Partial<PackageTierSpec>) => {
                            setPkgSaveFeedback(null);
                            setPkgPlansDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
                            );
                          };
                          return (
                            <div
                              key={pkg.id}
                              className="border border-[#DDD5F0] rounded-xl p-4 bg-[#FAF8FF] space-y-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E5DDF5]">
                                <span className="font-extrabold text-[#1D1829]">{pkg.name}</span>
                                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-[10px] font-bold">
                                  {pkg.id}
                                </span>
                              </div>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">প্যাকেজের নাম</span>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={pkg.name}
                                  onChange={(e) => updatePlan({ name: e.target.value })}
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>

                              <div className="grid grid-cols-2 gap-2">
                                <label className="block space-y-1">
                                  <span className="font-semibold text-[#3D3554]">ব্যাজ (বাংলা)</span>
                                  <input
                                    type="text"
                                    maxLength={60}
                                    value={pkg.badgeBn}
                                    onChange={(e) => updatePlan({ badgeBn: e.target.value })}
                                    className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold text-[#3D3554]">Badge (English)</span>
                                  <input
                                    type="text"
                                    maxLength={60}
                                    value={pkg.badgeEn}
                                    onChange={(e) => updatePlan({ badgeEn: e.target.value })}
                                    className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                <label className="block space-y-1">
                                  <span className="font-semibold text-[#3D3554]">দাম ({settings.currencySymbol})</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={pkg.price}
                                    onChange={(e) =>
                                      updatePlan({ price: Math.max(0, Number(e.target.value) || 0) })
                                    }
                                    className="w-full px-2 py-1.5 font-mono bg-white border border-[#D8CFF0] rounded-lg"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold text-[#3D3554]">পূর্বের দাম</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={pkg.compareAtPrice ?? ''}
                                    onChange={(e) =>
                                      updatePlan({
                                        compareAtPrice:
                                          e.target.value === ''
                                            ? undefined
                                            : Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    placeholder="ঐচ্ছিক"
                                    className="w-full px-2 py-1.5 font-mono bg-white border border-[#D8CFF0] rounded-lg"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold text-[#3D3554]">মেয়াদ (দিন)</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={pkg.days}
                                    onChange={(e) =>
                                      updatePlan({
                                        days: Math.max(1, Math.round(Number(e.target.value) || 1)),
                                      })
                                    }
                                    className="w-full px-2 py-1.5 font-mono bg-white border border-[#D8CFF0] rounded-lg"
                                  />
                                </label>
                              </div>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">অফার ট্যাগ (ঐচ্ছিক)</span>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={pkg.discountBadge ?? ''}
                                  onChange={(e) => updatePlan({ discountBadge: e.target.value })}
                                  placeholder="যেমন: 20% upgrade discount"
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">বিবরণ (বাংলা)</span>
                                <textarea
                                  rows={2}
                                  maxLength={240}
                                  value={pkg.subtitleBn}
                                  onChange={(e) => updatePlan({ subtitleBn: e.target.value })}
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">Subtitle (English)</span>
                                <textarea
                                  rows={2}
                                  maxLength={240}
                                  value={pkg.subtitleEn}
                                  onChange={(e) => updatePlan({ subtitleEn: e.target.value })}
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">সুবিধাসমূহ বাংলা (প্রতি লাইনে ১টি)</span>
                                <textarea
                                  rows={4}
                                  value={pkg.perksBn.join('\n')}
                                  onChange={(e) =>
                                    updatePlan({
                                      perksBn: e.target.value.split('\n'),
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="font-semibold text-[#3D3554]">Features English (1 per line)</span>
                                <textarea
                                  rows={4}
                                  value={pkg.perksEn.join('\n')}
                                  onChange={(e) =>
                                    updatePlan({
                                      perksEn: e.target.value.split('\n'),
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-[#D8CFF0] rounded-lg"
                                />
                              </label>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#EEEAF8]">
                        <button
                          type="button"
                          disabled={savingPkgPlans}
                          onClick={() => void handleSavePackagePlans()}
                          className="px-5 py-2.5 text-xs font-bold bg-[#5B21B6] text-white rounded-lg hover:bg-[#4C1D95] disabled:opacity-60"
                        >
                          {savingPkgPlans ? 'সেভ হচ্ছে...' : 'সব প্যাকেজ সেভ করুন'}
                        </button>
                      </div>
                    </div>

                    <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                      <div className="px-5 py-4 border-b border-[#EEEAF8]">
                        <h3 className="text-sm font-semibold text-[#1D1829]">
                          প্যাকেজ রিনিউ ও আপগ্রেড রিকোয়েস্ট ({resellerPackageRequests.length})
                        </h3>
                        <p className="text-xs text-[#6E6687] mt-0.5">
                          অনুমোদন করলে রিসেলারের বর্তমান বাকি মেয়াদের সাথে নতুন প্যাকেজের মেয়াদ স্বয়ংক্রিয়ভাবে যোগ হয়ে যাবে।
                        </p>
                      </div>
                      {resellerPackageRequests.length === 0 ? (
                        <div className="p-10 text-center text-sm text-[#6E6687]">
                          কোনো প্যাকেজ রিকোয়েস্ট পাওয়া যায়নি।
                        </div>
                      ) : (
                        <div className="divide-y divide-[#EEEAF8]">
                          {resellerPackageRequests.map((req) => {
                            const draft = pkgRequestDrafts[req.id] || {
                              status: req.status,
                              adminNote: req.adminNote || '',
                            };
                            const matchedPlan = pkgPlansDraft.find((p) => p.id === req.targetTier);
                            const tierTitle =
                              matchedPlan?.name ||
                              (req.targetTier === 'business_launch'
                                ? 'Business Launch Package'
                                : req.targetTier === 'full_access'
                                  ? 'Full Access'
                                  : 'Starting Package');
                            return (
                              <div key={req.id} className="p-4 space-y-2.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-bold text-sm text-[#1D1829]">
                                      {req.resellerName} ({req.resellerShopName})
                                    </p>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      {tierTitle} · {req.actionType === 'upgrade' ? 'আপগ্রেড' : 'রিনিউ'} ({req.durationDays} দিন)
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#574F6E] font-mono mt-1">
                                    {req.resellerPhone ? `${req.resellerPhone} · ` : ''}
                                    মাধ্যম: {req.provider.toUpperCase()} · নম্বর: {req.senderNumber} · TrxID: {req.trxId}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-extrabold font-mono text-[#4F46E5]">
                                    {formatMoney(req.amount, settings.currencySymbol)}
                                  </p>
                                  <span
                                    className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      req.status === 'approved'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : req.status === 'rejected'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                  >
                                    {req.status === 'approved'
                                      ? 'অনুমোদিত'
                                      : req.status === 'rejected'
                                        ? 'বাতিল'
                                        : 'পেন্ডিং'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <select
                                  value={draft.status}
                                  onChange={(e) =>
                                    setPkgRequestDrafts((prev) => ({
                                      ...prev,
                                      [req.id]: {
                                        ...draft,
                                        status: e.target.value as 'pending' | 'approved' | 'rejected',
                                      },
                                    }))
                                  }
                                  className="px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                >
                                  <option value="pending">পেন্ডিং</option>
                                  <option value="approved">অনুমোদন করুন (+{req.durationDays} দিন)</option>
                                  <option value="rejected">বাতিল করুন</option>
                                </select>
                                <input
                                  type="text"
                                  value={draft.adminNote}
                                  onChange={(e) =>
                                    setPkgRequestDrafts((prev) => ({
                                      ...prev,
                                      [req.id]: { ...draft, adminNote: e.target.value },
                                    }))
                                  }
                                  placeholder="অ্যাডমিন নোট"
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                />
                                {onUpdateResellerPackageRequest && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateResellerPackageRequest(req.id, draft);
                                      showToast('প্যাকেজ রিকোয়েস্ট আপডেট হয়েছে');
                                    }}
                                    className="px-3 py-1.5 bg-[#0B1623] text-white font-semibold rounded-lg"
                                  >
                                    সেভ
                                  </button>
                                )}
                                {onDeleteResellerPackageRequest && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteResellerPackageRequest(req.id);
                                      showToast('প্যাকেজ রিকোয়েস্ট মুছে ফেলা হয়েছে');
                                    }}
                                    aria-label="মুছে ফেলুন"
                                    className="p-1.5 border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    </div>
                  </div>
                )}

                {/* PRODUCT SOURCING REQUESTS TAB */}
                {resellerSubTab === 'requests' && (
                  <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                    <div className="px-5 py-4 border-b border-[#EEEAF8]">
                      <h3 className="text-sm font-semibold text-[#1D1829]">
                        প্রোডাক্ট রিকোয়েস্ট সমূহ ({resellerProductRequests.length})
                      </h3>
                    </div>
                    {resellerProductRequests.length === 0 ? (
                      <div className="p-10 text-center text-sm text-[#6E6687]">
                        কোনো প্রোডাক্ট রিকোয়েস্ট পাওয়া যায়নি।
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EEEAF8]">
                        {resellerProductRequests.map((req) => {
                          const draft = requestDrafts[req.id] || {
                            status: req.status,
                            adminNote: req.adminNote || '',
                          };
                          return (
                            <div key={req.id} className="p-4 space-y-2.5">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-sm text-[#1D1829]">{req.name}</p>
                                  <p className="text-xs text-[#574F6E] mt-0.5">
                                    {req.resellerName} ({req.resellerShopName}) · {req.resellerPhone}
                                  </p>
                                  <p className="text-xs text-[#3D3554] mt-1">{req.details}</p>
                                  <p className="text-[11px] text-[#6E6687] mt-1">
                                    ক্রয়: {req.buyPrice || '-'} · বিক্রয়: {req.sellPrice || '-'}{' '}
                                    {req.supplierLink && (
                                      <a
                                        href={req.supplierLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#4F46E5] underline ml-1"
                                      >
                                        সাপ্লায়ার লিংক
                                      </a>
                                    )}
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <select
                                  value={draft.status}
                                  onChange={(e) =>
                                    setRequestDrafts((prev) => ({
                                      ...prev,
                                      [req.id]: { ...draft, status: e.target.value as ResellerProductRequestStatus },
                                    }))
                                  }
                                  className="px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                >
                                  <option value="pending">পেন্ডিং</option>
                                  <option value="reviewing">যাচাই চলছে</option>
                                  <option value="approved">অনুমোদিত</option>
                                  <option value="rejected">বাতিল</option>
                                </select>
                                <input
                                  type="text"
                                  value={draft.adminNote}
                                  onChange={(e) =>
                                    setRequestDrafts((prev) => ({
                                      ...prev,
                                      [req.id]: { ...draft, adminNote: e.target.value },
                                    }))
                                  }
                                  placeholder="অ্যাডমিন উত্তর / নোট"
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                                />
                                {onUpdateResellerProductRequest && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateResellerProductRequest(req.id, draft);
                                      showToast('প্রোডাক্ট রিকোয়েস্ট আপডেট হয়েছে');
                                    }}
                                    className="px-3 py-1.5 bg-[#0B1623] text-white font-semibold rounded-lg"
                                  >
                                    সেভ
                                  </button>
                                )}
                                {onDeleteResellerProductRequest && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteResellerProductRequest(req.id);
                                      showToast('রিকোয়েস্ট মুছে ফেলা হয়েছে');
                                    }}
                                    className="p-1.5 border border-red-200 text-red-600 rounded-lg"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* A-TO-Z RESELLER SETTINGS TAB */}
                {resellerSubTab === 'settings' && (
                  <div className="space-y-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingResellerSettings(true);
                      try {
                        await onSaveSettings({
                          ...settingsForm,
                          resellerPackagePlansJson: serializeResellerPackages(pkgPlansDraft),
                        });
                        showToast('রিসেলার প্যানেলের A-to-Z সেটিংস সংরক্ষিত হয়েছে');
                      } finally {
                        setSavingResellerSettings(false);
                      }
                    }}
                    className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEEAF8] pb-3">
                      <div>
                        <h3 className="text-base font-bold text-[#1D1829]">
                          রিসেলার প্যানেল A-to-Z সেটিংস
                        </h3>
                        <p className="text-xs text-[#6E6687] mt-0.5">
                          ডেলিভারি চার্জ, প্যাকেজিং খরচ, ন্যূনতম উইথড্র, পাইকারি পিস, ট্রেন্ডিং ব্যানার ও সব নিয়ম এখান থেকে এডিট করুন।
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={savingResellerSettings}
                        className="px-4 py-2 text-xs font-semibold bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
                      >
                        {savingResellerSettings ? 'সংরক্ষণ হচ্ছে...' : 'সব সেটিংস সংরক্ষণ করুন'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ঢাকা সিটির ভিতরে ডেলিভারি চার্জ ({settingsForm.currencySymbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={settingsForm.deliveryFeeInsideDhaka ?? 70}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, deliveryFeeInsideDhaka: Number(e.target.value) || 0 }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ঢাকা সিটির বাইরে ডেলিভারি চার্জ ({settingsForm.currencySymbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={settingsForm.deliveryFeeOutsideDhaka ?? 130}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, deliveryFeeOutsideDhaka: Number(e.target.value) || 0 }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          প্যাকেজিং খরচ ({settingsForm.currencySymbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={settingsForm.resellerPackagingCharge ?? 0}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerPackagingCharge: Number(e.target.value) || 0 }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ডিফল্ট পাইকারি সর্বনিম্ন পিস
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={settingsForm.resellerWholesaleMinQty ?? 12}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerWholesaleMinQty: Math.max(1, Number(e.target.value) || 12) }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          সর্বনিম্ন উইথড্র ({settingsForm.currencySymbol})
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={settingsForm.resellerMinWithdraw ?? 100}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerMinWithdraw: Math.max(1, Number(e.target.value) || 100) }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ট্রেন্ডিং কাউন্টডাউন শেষের সময়
                        </label>
                        <input
                          type="datetime-local"
                          value={(settingsForm.resellerTrendingEndsAt || '').slice(0, 16)}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerTrendingEndsAt: e.target.value }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-1">
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ট্রেন্ডিং ব্যানার শিরোনাম
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={settingsForm.resellerTrendingTitle ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerTrendingTitle: e.target.value }))
                          }
                          placeholder="Trending & Winning Products"
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          ট্রেন্ডিং ব্যানার বিবরণ
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={settingsForm.resellerTrendingSubtitle ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerTrendingSubtitle: e.target.value }))
                          }
                          placeholder="এই প্রোডাক্টগুলো এখন বাজারে বেশি চলছে..."
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          অগ্রিম পেমেন্ট bKash নম্বর
                        </label>
                        <input
                          type="tel"
                          maxLength={30}
                          value={settingsForm.bkashNumber ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, bkashNumber: e.target.value }))
                          }
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          অগ্রিম পেমেন্ট Nagad নম্বর
                        </label>
                        <input
                          type="tel"
                          maxLength={30}
                          value={settingsForm.nagadNumber ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, nagadNumber: e.target.value }))
                          }
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          অগ্রিম পেমেন্ট Rocket নম্বর
                        </label>
                        <input
                          type="tel"
                          maxLength={30}
                          value={settingsForm.rocketNumber ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, rocketNumber: e.target.value }))
                          }
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2 font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          কমিউনিটি টেলিগ্রাম গ্রুপ লিংক
                        </label>
                        <input
                          type="url"
                          maxLength={300}
                          value={settingsForm.resellerCommunityTelegram ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerCommunityTelegram: e.target.value }))
                          }
                          placeholder="https://t.me/..."
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          কমিউনিটি ফেসবুক গ্রুপ লিংক
                        </label>
                        <input
                          type="url"
                          maxLength={300}
                          value={settingsForm.resellerCommunityFacebook ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerCommunityFacebook: e.target.value }))
                          }
                          placeholder="https://facebook.com/groups/..."
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          কিভাবে ব্যবহার করবেন ভিডিও লিংক
                        </label>
                        <input
                          type="url"
                          maxLength={300}
                          value={settingsForm.resellerGuideVideoUrl ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerGuideVideoUrl: e.target.value }))
                          }
                          placeholder="https://youtube.com/..."
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block font-semibold text-[#3D3554] mb-1">
                          রিসেলার গাইড ও নির্দেশনা (কিভাবে ব্যবহার করবেন)
                        </label>
                        <textarea
                          rows={3}
                          maxLength={1200}
                          value={settingsForm.resellerGuideText ?? ''}
                          onChange={(e) =>
                            setSettingsForm((s) => ({ ...s, resellerGuideText: e.target.value }))
                          }
                          placeholder="১. প্রোডাক্ট বাছাই করুন... ২. কাস্টমারের অর্ডার দিন..."
                          className="w-full px-3 py-2 bg-[#F8F6FD] border border-[#D8CFF0] rounded-lg"
                        />
                      </div>
                    </div>
                  </form>

                  <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#1D1829]">
                        রিসেলার মেম্বারশিপ প্যাকেজ এডিটর
                      </h3>
                      <p className="text-xs text-[#6B6184] mt-0.5">
                        সবগুলো প্যাকেজের নাম, দাম, মেয়াদ ও সুবিধাসমূহ এডিট করতে উপরের &quot;প্যাকেজ এডিট&quot; ট্যাবে যান।
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setResellerSubTab('packages')}
                      className="px-4 py-2 text-xs font-bold bg-[#5B21B6] text-white rounded-lg hover:bg-[#4C1D95]"
                    >
                      প্যাকেজ এডিটরে যান →
                    </button>
                  </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ORDERS & INVOICE TAB */}
          {activeTab === 'orders' && (() => {
            const activeRates = getLoyaltyRates(settings);
            return (
            <div className="space-y-6">
              {onCheckSupplierOrderStatus && (
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#1D1829]">
                        সাপ্লায়ার API অর্ডার স্ট্যাটাস যাচাই
                      </h3>
                      <p className="text-[11px] text-[#574F6E] font-mono mt-0.5">
                        {supplierLookupByExternal
                          ? 'GET /api/v1/storefront/orders/external/{externalOrderId}'
                          : 'GET /api/v1/storefront/orders/{orderId}'}
                      </p>
                    </div>
                    <div className="inline-flex p-0.5 rounded-lg border border-[#DDD5F0] bg-[#F8F6FD] self-start">
                      <button
                        type="button"
                        onClick={() => setSupplierLookupByExternal(false)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                          !supplierLookupByExternal ? 'bg-[#4F46E5] text-white' : 'text-[#574F6E]'
                        }`}
                      >
                        Order ID
                      </button>
                      <button
                        type="button"
                        onClick={() => setSupplierLookupByExternal(true)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                          supplierLookupByExternal ? 'bg-[#4F46E5] text-white' : 'text-[#574F6E]'
                        }`}
                      >
                        External ID
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={supplierOrderQueryId}
                      onChange={(e) => {
                        setSupplierOrderQueryId(e.target.value);
                        if (supplierOrderError) setSupplierOrderError('');
                      }}
                      placeholder={
                        supplierLookupByExternal
                          ? 'যেমন: WEB-123'
                          : 'সাপ্লায়ার অর্ডার আইডি লিখুন...'
                      }
                      className="flex-1 h-9 px-3 text-xs bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={supplierOrderChecking || !supplierOrderQueryId.trim()}
                      onClick={async () => {
                        setSupplierOrderChecking(true);
                        setSupplierOrderError('');
                        setSupplierOrderResult(null);
                        try {
                          const data = await onCheckSupplierOrderStatus(
                            supplierOrderQueryId,
                            supplierLookupByExternal
                          );
                          setSupplierOrderResult(data);
                        } catch (err) {
                          setSupplierOrderError(
                            err instanceof Error ? err.message : 'অর্ডার স্ট্যাটাস পাওয়া যায়নি।'
                          );
                        } finally {
                          setSupplierOrderChecking(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold disabled:opacity-60 shrink-0"
                    >
                      {supplierOrderChecking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      স্ট্যাটাস দেখুন
                    </button>
                  </div>
                  {supplierOrderError && (
                    <div className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-medium text-rose-700">
                      {supplierOrderError}
                    </div>
                  )}
                  {supplierOrderResult && (
                    <pre className="p-3.5 rounded-xl bg-[#0F172A] text-slate-100 text-[11px] font-mono overflow-x-auto max-h-60">
                      {JSON.stringify(supplierOrderResult, null, 2)}
                    </pre>
                  )}
                </div>
              )}
              <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                <div className="p-5 border-b border-[#DDD5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1D1829]">
                      অর্ডার, ইনভয়েস ও ক্যাশ-অন-ডেলিভারি সংগ্রহ
                    </h2>
                    <p className="text-xs text-[#574F6E] mt-0.5">
                      অর্ডারের অবস্থা পরিবর্তন করুন, ইনভয়েস প্রিন্ট করুন অথবা সংগৃহীত ক্যাশ ও ক্যাশব্যাক রিওয়ার্ড যুক্ত করুন।
                    </p>
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 text-[11px] bg-[#FAF8FE] border border-[#E5DFF3] rounded-lg px-2.5 py-1 text-[#3D3554]">
                      <span>
                        ক্যাশব্যাক রেট: <strong>{activeRates.cashbackPercent}%</strong> (ন্যূনতম{' '}
                        {formatMoney(activeRates.minCashback, settings.currencySymbol)})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('users')}
                        className="font-semibold text-[#7C3AED] hover:underline"
                      >
                        রেট পরিবর্তন করুন
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 bg-[#F8F6FD] border border-[#DDD5F0] rounded-lg overflow-x-auto">
                    {(['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderFilter(st)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                            orderFilter === st
                              ? 'bg-[#7C3AED] text-white'
                              : 'text-[#574F6E] hover:text-[#1D1829]'
                          }`}
                        >
                          {st === 'all' ? 'সবগুলো' : ORDER_STATUS_BN[st]}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredOrders.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#6E6687]">
                    এই ফিল্টারে কোনো অর্ডার নেই।
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                          <th className="py-3 px-4">অর্ডার ও ঝুঁকি</th>
                          <th className="py-3 px-4">ক্রেতা ও কুরিয়ার</th>
                          <th className="py-3 px-4">অবস্থা</th>
                          <th className="py-3 px-4 text-right">মোট বিল</th>
                          <th className="py-3 px-4 text-right">সংগৃহীত ক্যাশ</th>
                          <th className="py-3 px-4 text-right">কার্যক্রম</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEEAF8] text-sm">
                        {filteredOrders.map((order) => {
                          const risk = computeOrderRisk(
                            order,
                            orders,
                            systemConfig.fraudCheckEnabled
                          );
                          const rewarded =
                            cashTransactions.some(
                              (tx) => tx.type === 'wallet_credit' && tx.referenceId === order.id
                            ) ||
                            auditLogs.some(
                              (l) =>
                                l.targetType === 'order' &&
                                l.targetId === order.id &&
                                l.action === 'লয়্যালটি রিওয়ার্ড প্রদান'
                            );
                          const orderProductCashback = getOrderProductCashback(
                            order.items || [],
                            products
                          );
                          const previewReward =
                            orderProductCashback > 0
                              ? { cashReward: orderProductCashback, pointsEarned: 0 }
                              : calculateOrderLoyaltyReward(
                                  order.totalAmount || 0,
                                  settings
                                );
                          const riskColors =
                            risk.level === 'high'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : risk.level === 'medium'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                          return (
                          <tr key={order.id} className="hover:bg-[#F8F6FD]">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <p className="font-mono font-semibold text-[#1D1829]">
                                  #{order.orderNumber}
                                </p>
                                <span
                                  title={risk.reasons.join(', ') || 'COD যাচাই পাস'}
                                  className={`px-1.5 py-0.5 text-[10px] font-medium border rounded ${riskColors}`}
                                >
                                  {risk.label}
                                </span>
                              </div>
                              <p className="text-xs text-[#6E6687]">
                                {PAYMENT_METHOD_BN[order.paymentMethod] || order.paymentMethod}
                                {order.mobilePaymentProvider
                                  ? ` (${
                                      order.mobilePaymentProvider === 'bkash'
                                        ? 'বিকাশ'
                                        : order.mobilePaymentProvider === 'nagad'
                                          ? 'নগদ'
                                          : 'রকেট'
                                    })`
                                  : ''}
                                {order.deliveryZone === 'inside_dhaka'
                                  ? ' · ঢাকা'
                                  : order.deliveryZone === 'outside_dhaka'
                                    ? ' · ঢাকার বাইরে'
                                    : ''}
                                {order.couponCode ? ` · ${order.couponCode}` : ''}
                                {order.walletUsedAmount && order.walletUsedAmount > 0
                                  ? ` · ওয়ালেট: -${formatMoney(order.walletUsedAmount, settings.currencySymbol)}`
                                  : ''}
                              </p>
                              {(order.transactionId || order.senderNumber) && (
                                <p className="text-[11px] font-mono text-[#5B21B6] mt-0.5">
                                  {order.transactionId ? `TrxID: ${order.transactionId}` : ''}
                                  {order.transactionId && order.senderNumber ? ' · ' : ''}
                                  {order.senderNumber ? `From: ${order.senderNumber}` : ''}
                                </p>
                              )}
                              {order.userId === 'guest' && (
                                <p className="text-[10px] font-medium text-[#6E6687] mt-0.5">
                                  গেস্ট অর্ডার (লগইন ছাড়া)
                                </p>
                              )}
                              {order.items.some((i) => i.selectedColor) && (
                                <p className="text-[11px] text-[#5B21B6] mt-0.5 max-w-[260px] truncate">
                                  রঙ:{' '}
                                  {order.items
                                    .filter((i) => i.selectedColor)
                                    .map((i) => `${i.title} (${i.selectedColor})`)
                                    .join(', ')}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-medium text-[#1D1829]">{order.customerName}</p>
                              <p className="text-[#6E6687]">{order.customerPhone}</p>
                              {order.courierTrackingId && (
                                <p className="text-[11px] font-mono text-[#7C3AED] mt-0.5">
                                  {order.courierName || 'কুরিয়ার'}: {order.courierTrackingId}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs whitespace-nowrap">
                              <span className="font-medium text-[#1D1829]">
                                {ORDER_STATUS_BN[order.orderStatus]}
                              </span>
                              {' · '}
                              <span className="text-[#6E6687]">
                                {PAYMENT_STATUS_BN[order.paymentStatus]}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[#1D1829]">
                              {formatMoney(order.totalAmount, settings.currencySymbol)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-emerald-700">
                              {formatMoney(order.cashCollectedAmount, settings.currencySymbol)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {order.paymentStatus === 'unpaid' && order.transactionId && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateOrder(
                                        order.id,
                                        {
                                          orderStatus:
                                            order.orderStatus === 'pending'
                                              ? 'confirmed'
                                              : order.orderStatus,
                                          paymentStatus: 'paid',
                                          cashCollectedAmount: order.totalAmount,
                                          deliveryFee: order.deliveryFee,
                                          totalAmount: order.totalAmount,
                                          shippingAddress: order.shippingAddress,
                                          adminNote: order.adminNote,
                                        },
                                        true
                                      );
                                      showToast(`#${order.orderNumber} TrxID পেমেন্ট যাচাই সম্পন্ন`);
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-[#7C3AED] text-white rounded-md hover:bg-[#6D28D9]"
                                  >
                                    TrxID যাচাই
                                  </button>
                                )}
                                {order.paymentStatus === 'unpaid' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onUpdateOrder(
                                        order.id,
                                        {
                                          orderStatus:
                                            order.orderStatus === 'pending'
                                              ? 'confirmed'
                                              : order.orderStatus,
                                          paymentStatus: 'cash_collected',
                                          cashCollectedAmount: order.totalAmount,
                                          deliveryFee: order.deliveryFee,
                                          totalAmount: order.totalAmount,
                                          shippingAddress: order.shippingAddress,
                                          adminNote: order.adminNote,
                                        },
                                        true
                                      );
                                      showToast(`#${order.orderNumber} অর্ডারের ক্যাশ সংগ্রহ হয়েছে`);
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                                  >
                                    ক্যাশ নিন
                                  </button>
                                )}
                                {!order.courierTrackingId && order.orderStatus !== 'cancelled' && (
                                  <button
                                    type="button"
                                    disabled={bookingOrderId === order.id}
                                    onClick={async () => {
                                      setBookingOrderId(order.id);
                                      try {
                                        const res = await onBookOrderCourier(order);
                                        showToast(
                                          `${res.courierName} বুক হয়েছে · ট্র্যাকিং: ${res.trackingId}`
                                        );
                                      } catch (err) {
                                        showToast(
                                          err instanceof Error
                                            ? err.message
                                            : 'কুরিয়ার বুক করা যায়নি'
                                        );
                                      } finally {
                                        setBookingOrderId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-white text-[#7C3AED] rounded-md hover:bg-[#F5F2FC] disabled:opacity-50"
                                  >
                                    {bookingOrderId === order.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Truck className="w-3 h-3" />
                                    )}
                                    কুরিয়ার
                                  </button>
                                )}
                                {(order.orderStatus === 'delivered' ||
                                  order.paymentStatus === 'paid' ||
                                  order.paymentStatus === 'cash_collected') &&
                                  !rewarded &&
                                  previewReward.cashReward > 0 && (
                                    <button
                                      type="button"
                                      disabled={rewardingOrderId === order.id}
                                      title={`+${previewReward.cashReward}${settings.currencySymbol} ক্যাশব্যাক`}
                                      onClick={async () => {
                                        setRewardingOrderId(order.id);
                                        try {
                                          const rw = await onGrantOrderReward(order);
                                          showToast(
                                            `+${rw.cashReward}${settings.currencySymbol} ওয়ালেট ক্যাশব্যাক দেওয়া হয়েছে`
                                          );
                                        } catch (err) {
                                          showToast(
                                            err instanceof Error
                                              ? err.message
                                              : 'ক্যাশব্যাক দেওয়া যায়নি'
                                          );
                                        } finally {
                                          setRewardingOrderId(null);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-50"
                                    >
                                      <Gift className="w-3 h-3" />
                                      ক্যাশব্যাক (+{previewReward.cashReward}
                                      {settings.currencySymbol})
                                    </button>
                                  )}
                                {rewarded && (
                                  <span className="px-2 py-1 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                    ক্যাশব্যাক প্রদত্ত
                                  </span>
                                )}
                                {(() => {
                                  const waUrl = buildWhatsAppUrl(
                                    order.customerPhone,
                                    `আসসালামু আলাইকুম ${order.customerName}, ${settings.storeName} থেকে আপনার অর্ডার #${order.orderNumber}-এর অবস্থা: ${ORDER_STATUS_BN[order.orderStatus]}। মোট বিল: ${formatMoney(order.totalAmount, settings.currencySymbol)}${order.courierTrackingId ? ` | ${order.courierName || 'কুরিয়ার'} ট্র্যাকিং: ${order.courierTrackingId}` : ''}। ধন্যবাদ!`
                                  );
                                  return waUrl ? (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="ক্রেতাকে WhatsApp আপডেট পাঠান"
                                      className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-md hover:bg-emerald-100"
                                    >
                                      <WhatsAppIcon className="w-3 h-3" />
                                      WhatsApp
                                    </a>
                                  ) : null;
                                })()}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInvoiceLang(
                                      systemConfig.defaultLanguage === 'en' ? 'en' : 'bn'
                                    );
                                    setInvoiceOrder(order);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                                >
                                  <FileText className="w-3 h-3" />
                                  ইনভয়েস
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openOrderEdit(order)}
                                  className="px-2.5 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                                >
                                  সম্পাদনা
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteOrder(order.id);
                                    showToast('অর্ডার মুছে ফেলা হয়েছে');
                                  }}
                                  aria-label={`অর্ডার ${order.orderNumber} মুছুন`}
                                  className="p-1.5 text-[#6E6687] hover:text-red-600 border border-[#DDD5F0] bg-white rounded-md"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {editingOrder && (
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-[#DDD5F0] pb-3">
                    <h3 className="text-base font-semibold text-[#1D1829]">
                      অর্ডার সম্পাদনা #{editingOrder.orderNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingOrder(null)}
                      className="p-2 text-[#574F6E] hover:text-[#1D1829]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        অর্ডার অবস্থা
                      </label>
                      <select
                        value={orderForm.orderStatus}
                        onChange={(e) =>
                          setOrderForm((f) => ({
                            ...f,
                            orderStatus: e.target.value as OrderStatus,
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829]"
                      >
                        <option value="pending">অপেক্ষমাণ</option>
                        <option value="confirmed">নিশ্চিত</option>
                        <option value="shipped">পাঠানো হয়েছে</option>
                        <option value="delivered">ডেলিভারি সম্পন্ন</option>
                        <option value="cancelled">বাতিল</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        পেমেন্ট অবস্থা
                      </label>
                      <select
                        value={orderForm.paymentStatus}
                        onChange={(e) =>
                          setOrderForm((f) => ({
                            ...f,
                            paymentStatus: e.target.value as PaymentStatus,
                          }))
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829]"
                      >
                        <option value="unpaid">অপরিশোধিত</option>
                        <option value="cash_collected">ক্যাশ সংগৃহীত</option>
                        <option value="paid">পরিশোধিত</option>
                        <option value="refunded">ফেরত দেওয়া হয়েছে</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        সংগৃহীত ক্যাশ ({settings.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={orderForm.cashCollectedAmount}
                        onChange={(e) =>
                          setOrderForm((f) => ({ ...f, cashCollectedAmount: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        ডেলিভারি চার্জ ({settings.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={orderForm.deliveryFee}
                        onChange={(e) =>
                          setOrderForm((f) => ({ ...f, deliveryFee: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        সর্বমোট বিল ({settings.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={orderForm.totalAmount}
                        onChange={(e) =>
                          setOrderForm((f) => ({ ...f, totalAmount: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        ডেলিভারি ঠিকানা
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={orderForm.shippingAddress}
                        onChange={(e) =>
                          setOrderForm((f) => ({ ...f, shippingAddress: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-medium text-[#3D3554] mb-1">
                        অ্যাডমিন নোট
                      </label>
                      <input
                        type="text"
                        maxLength={400}
                        value={orderForm.adminNote}
                        onChange={(e) =>
                          setOrderForm((f) => ({ ...f, adminNote: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-[#3D3554]">
                    <input
                      type="checkbox"
                      checked={orderForm.logCashSettlement}
                      onChange={(e) =>
                        setOrderForm((f) => ({ ...f, logCashSettlement: e.target.checked }))
                      }
                      className="rounded border-[#D8CFF0] accent-[#7C3AED]"
                    />
                    সংগৃহীত ক্যাশ সরাসরি ক্যাশ রেজিস্টারে যুক্ত করুন
                  </label>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingOrder(null)}
                      className="px-4 py-2 text-xs font-medium border border-[#D8CFF0] text-[#3D3554] rounded-lg hover:bg-[#F6F3FC]"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onUpdateOrder(
                          editingOrder.id,
                          {
                            orderStatus: orderForm.orderStatus,
                            paymentStatus: orderForm.paymentStatus,
                            cashCollectedAmount: Math.max(
                              0,
                              Number(orderForm.cashCollectedAmount) || 0
                            ),
                            deliveryFee: Math.max(0, Number(orderForm.deliveryFee) || 0),
                            totalAmount: Math.max(0, Number(orderForm.totalAmount) || 0),
                            shippingAddress: orderForm.shippingAddress.trim(),
                            adminNote: orderForm.adminNote.trim(),
                          },
                          orderForm.logCashSettlement
                        );
                        setEditingOrder(null);
                        showToast('অর্ডার আপডেট হয়েছে');
                      }}
                      className="px-5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
                    >
                      অর্ডার সংরক্ষণ করুন
                    </button>
                  </div>
                </div>
              )}
            </div>
            );
          })()}

          {/* CASH REGISTER TAB */}
          {activeTab === 'cash' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs">
                  <p className="text-xs text-[#6E6687]">শুরুর ক্যাশ + মোট জমা</p>
                  <p className="text-xl font-mono font-semibold tabular-nums text-emerald-700 mt-1">
                    {formatMoney(
                      (settings.cashDrawerOpeningBalance || 0) + financials.cashInflows,
                      settings.currencySymbol
                    )}
                  </p>
                </div>
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs">
                  <p className="text-xs text-[#6E6687]">মোট খরচ ও ফেরত</p>
                  <p className="text-xl font-mono font-semibold tabular-nums text-red-600 mt-1">
                    -{formatMoney(financials.cashOutflows, settings.currencySymbol)}
                  </p>
                </div>
                <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 shadow-xs">
                  <p className="text-xs text-[#6E6687]">রেজিস্টারে নিট ক্যাশ</p>
                  <p className="text-xl font-mono font-semibold tabular-nums text-[#1D1829] mt-1">
                    {formatMoney(financials.netDrawerCash, settings.currencySymbol)}
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const amt = Number(cashForm.amount);
                  if (!Number.isFinite(amt) || amt <= 0) return;
                  await onAddCashTx({
                    type: cashForm.type,
                    amount: amt,
                    category: cashForm.category.trim() || 'সাধারণ',
                    note: cashForm.note.trim(),
                    referenceId: cashForm.referenceId.trim(),
                  });
                  setCashForm((f) => ({ ...f, amount: '', note: '', referenceId: '' }));
                  showToast('ক্যাশ লেনদেন যুক্ত হয়েছে');
                }}
                className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
              >
                <h2 className="text-base font-semibold text-[#1D1829]">
                  নতুন ক্যাশ লেনদেন যোগ করুন
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs text-[#574F6E] mb-1">ধরন</label>
                    <select
                      value={cashForm.type}
                      onChange={(e) =>
                        setCashForm((f) => ({ ...f, type: e.target.value as CashTxType }))
                      }
                      className="w-full px-3 py-2 text-xs border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829]"
                    >
                      <option value="cash_in">ক্যাশ জমা (+)</option>
                      <option value="cod_settlement">সিওডি ক্যাশ (+)</option>
                      <option value="wallet_credit">ওয়ালেট জমা (+)</option>
                      <option value="cash_out">ক্যাশ খরচ (-)</option>
                      <option value="wallet_debit">ওয়ালেট কর্তন (-)</option>
                      <option value="refund">ফেরত (-)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#574F6E] mb-1">
                      পরিমাণ ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={cashForm.amount}
                      onChange={(e) => setCashForm((f) => ({ ...f, amount: e.target.value }))}
                      placeholder="0"
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#574F6E] mb-1">বিভাগ</label>
                    <input
                      type="text"
                      maxLength={60}
                      required
                      value={cashForm.category}
                      onChange={(e) => setCashForm((f) => ({ ...f, category: e.target.value }))}
                      className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#574F6E] mb-1">রেফারেন্স (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      maxLength={128}
                      value={cashForm.referenceId}
                      onChange={(e) => setCashForm((f) => ({ ...f, referenceId: e.target.value }))}
                      placeholder="অর্ডার বা রসিদ নম্বর"
                      className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#574F6E] mb-1">বিবরণ</label>
                    <input
                      type="text"
                      maxLength={300}
                      value={cashForm.note}
                      onChange={(e) => setCashForm((f) => ({ ...f, note: e.target.value }))}
                      placeholder="মন্তব্য লিখুন"
                      className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
                  >
                    ক্যাশ এন্ট্রি যোগ করুন
                  </button>
                </div>
              </form>

              <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                        <th className="py-3 px-4">ধরন</th>
                        <th className="py-3 px-4">বিভাগ ও বিবরণ</th>
                        <th className="py-3 px-4">রেফারেন্স</th>
                        <th className="py-3 px-4">এন্ট্রি দিয়েছেন</th>
                        <th className="py-3 px-4 text-right">পরিমাণ</th>
                        <th className="py-3 px-4 text-right">মুছুন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEEAF8] text-xs">
                      {cashTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#6E6687]">
                            এখনো কোনো ক্যাশ লেনদেন নেই।
                          </td>
                        </tr>
                      ) : (
                        cashTransactions.map((tx) => {
                          const isOut =
                            tx.type === 'cash_out' ||
                            tx.type === 'wallet_debit' ||
                            tx.type === 'refund';
                          return (
                            <tr key={tx.id} className="hover:bg-[#F8F6FD]">
                              <td className="py-3 px-4 font-medium whitespace-nowrap text-[#3D3554]">
                                {CASH_TX_BN[tx.type]}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-[#1D1829]">{tx.category}</p>
                                {tx.note && <p className="text-[#6E6687]">{tx.note}</p>}
                              </td>
                              <td className="py-3 px-4 font-mono text-[#6E6687]">
                                {tx.referenceId || '—'}
                              </td>
                              <td className="py-3 px-4 text-[#6E6687]">{tx.recordedByEmail}</td>
                              <td
                                className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                  isOut ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                {isOut ? '-' : '+'}
                                {formatMoney(tx.amount, settings.currencySymbol)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteCashTx(tx.id);
                                    showToast('ক্যাশ এন্ট্রি মুছে ফেলা হয়েছে');
                                  }}
                                  aria-label="ক্যাশ এন্ট্রি মুছুন"
                                  className="p-1.5 text-[#6E6687] hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SETTINGS & SEO TAB */}
          {activeTab === 'settings' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveSettings(settingsForm);
                showToast('স্টোর ও SEO সেটিংস সংরক্ষিত হয়েছে');
              }}
              className="bg-white border border-[#DDD5F0] rounded-xl p-6 space-y-5 shadow-xs"
            >
              <div>
                <h2 className="text-base font-semibold text-[#1D1829]">
                  স্টোর, লোগো, ডেলিভারি ও SEO মেটা সেটিংস
                </h2>
                <p className="text-xs text-[#574F6E] mt-0.5">
                  দোকানের নাম, লোগো, হিরো শিরোনাম, ডেলিভারি চার্জ এবং সার্চ ইঞ্জিন SEO মেটা ট্যাগ আপডেট করুন।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">দোকানের নাম</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={settingsForm.storeName}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, storeName: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    মুদ্রা চিহ্ন (Currency)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    value={settingsForm.currencySymbol}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, currencySymbol: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    দোকানের ট্যাগলাইন
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, tagline: e.target.value }))}
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    শীর্ষ ঘোষণা বার্তা
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={settingsForm.announcement}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, announcement: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    হিরো শিরোনাম
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={settingsForm.heroTitle}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, heroTitle: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    হিরো উপ-শিরোনাম
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={settingsForm.heroSubtitle}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, heroSubtitle: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-[#3D3554]">
                      হিরো ছবির লিংক (URL)
                    </label>
                    <input
                      ref={heroFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleSettingsImageUpload(f, 'heroImageUrl');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingHero}
                      onClick={() => heroFileRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#D8CFF0] bg-white text-[#7C3AED] rounded-md hover:bg-[#EDE7FA] disabled:opacity-60"
                    >
                      {uploadingHero ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {uploadingHero ? 'আপলোড হচ্ছে...' : 'গ্যালারি থেকে দিন'}
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={500}
                    value={settingsForm.heroImageUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, heroImageUrl: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-[#3D3554]">
                      স্টোর লোগো লিংক (Logo URL, ঐচ্ছিক)
                    </label>
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleSettingsImageUpload(f, 'logoUrl');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoFileRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#D8CFF0] bg-white text-[#7C3AED] rounded-md hover:bg-[#EDE7FA] disabled:opacity-60"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {uploadingLogo ? 'আপলোড হচ্ছে...' : 'গ্যালারি থেকে দিন'}
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={500}
                    value={settingsForm.logoUrl || ''}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, logoUrl: e.target.value }))
                    }
                    placeholder="/api/media/... বা https://..."
                    className="w-full px-3.5 py-2 text-xs font-mono bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    সাধারণ ডেলিভারি চার্জ ({settingsForm.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={settingsForm.deliveryFee}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        deliveryFee: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    ফ্রি ডেলিভারি সীমা ({settingsForm.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={settingsForm.freeDeliveryThreshold}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        freeDeliveryThreshold: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    ক্যাশ ড্রয়ার প্রারম্ভিক ব্যালেন্স ({settingsForm.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={settingsForm.cashDrawerOpeningBalance}
                    onChange={(e) =>
                      setSettingsForm((s) => ({
                        ...s,
                        cashDrawerOpeningBalance: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    যোগাযোগ নম্বর
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={settingsForm.contactPhone}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, contactPhone: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3D3554] mb-1">
                    যোগাযোগ ইমেইল
                  </label>
                  <input
                    type="email"
                    maxLength={150}
                    value={settingsForm.contactEmail}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, contactEmail: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                  />
                </div>

                {/* Delivery Zones (Dhaka vs Outside Dhaka) */}
                <div className="sm:col-span-2 pt-3 border-t border-[#EEEAF8] space-y-3">
                  <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#7C3AED]" />
                    ডেলিভারি জোন চার্জ
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[#3D3554] mb-1">
                        ঢাকার ভিতরে ডেলিভারি চার্জ ({settingsForm.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={settingsForm.deliveryFeeInsideDhaka ?? settingsForm.deliveryFee}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            deliveryFeeInsideDhaka: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#3D3554] mb-1">
                        ঢাকার বাইরে ডেলিভারি চার্জ ({settingsForm.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={settingsForm.deliveryFeeOutsideDhaka ?? 130}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            deliveryFeeOutsideDhaka: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Mobile Banking Merchant Numbers */}
                <div className="sm:col-span-2 pt-3 border-t border-[#EEEAF8] space-y-3">
                  <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#7C3AED]" />
                    মোবাইল ব্যাংকিং নম্বর (বিকাশ / নগদ / রকেট)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[#3D3554] mb-1">বিকাশ নম্বর</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={settingsForm.bkashNumber || ''}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, bkashNumber: e.target.value }))
                        }
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#3D3554] mb-1">নগদ নম্বর</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={settingsForm.nagadNumber || ''}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, nagadNumber: e.target.value }))
                        }
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#3D3554] mb-1">রকেট নম্বর</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={settingsForm.rocketNumber || ''}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, rocketNumber: e.target.value }))
                        }
                        placeholder="01XXXXXXXXX-X"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Global Flash Sale Banner & Countdown */}
                <div className="sm:col-span-2 pt-3 border-t border-[#EEEAF8] space-y-3">
                  <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#7C3AED]" />
                    গ্লোবাল ফ্ল্যাশ সেল ব্যানার ও কাউন্টডাউন
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[#3D3554] mb-1">অফার শিরোনাম</label>
                      <input
                        type="text"
                        maxLength={100}
                        value={settingsForm.flashSaleTitle || ''}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, flashSaleTitle: e.target.value }))
                        }
                        placeholder="যেমন: আজকের ফ্ল্যাশ সেল — ২৫% পর্যন্ত ছাড়!"
                        className="w-full px-3 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[#3D3554] mb-1">শেষ হওয়ার সময়</label>
                      <input
                        type="datetime-local"
                        value={
                          settingsForm.flashSaleEndsAt
                            ? settingsForm.flashSaleEndsAt.slice(0, 16)
                            : ''
                        }
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            flashSaleEndsAt: e.target.value
                              ? new Date(e.target.value).toISOString()
                              : '',
                          }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Cashback Rates */}
                <div className="sm:col-span-2 pt-3 border-t border-[#EEEAF8] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#7C3AED]" />
                      ক্যাশব্যাক নিয়ম
                    </h3>
                    <span className="text-xs font-mono text-[#5B21B6]">
                      {getLoyaltyRates(settingsForm).cashbackPercent}% ক্যাশব্যাক
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-medium text-[#3D3554] mb-1">
                        ক্যাশব্যাক হার (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        step="0.1"
                        value={settingsForm.loyaltyCashbackPercent ?? 2}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            loyaltyCashbackPercent: Math.min(
                              50,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#3D3554] mb-1">
                        সর্বনিম্ন ক্যাশব্যাক ({settingsForm.currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="10000"
                        step="1"
                        value={settingsForm.loyaltyMinCashback ?? 10}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            loyaltyMinCashback: Math.min(
                              10000,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* SEO Meta Tags */}
                <div className="sm:col-span-2 pt-3 border-t border-[#EEEAF8] space-y-3">
                  <h3 className="text-sm font-semibold text-[#1D1829]">SEO ও মেটা ট্যাগ</h3>
                  <div>
                    <label className="block text-xs font-medium text-[#3D3554] mb-1">
                      SEO পেজ শিরোনাম (Meta Title)
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={settingsForm.seoTitle || ''}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, seoTitle: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3D3554] mb-1">
                      SEO মেটা বিবরণ (Meta Description)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={320}
                      value={settingsForm.seoDescription || ''}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, seoDescription: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3D3554] mb-1">
                      SEO কীওয়ার্ড (Meta Keywords)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={settingsForm.seoKeywords || ''}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, seoKeywords: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[#EEEAF8]">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
                >
                  সেটিংস সংরক্ষণ করুন
                </button>
              </div>
            </form>
          )}
        </main>
      </div>

      {/* Bilingual Auto-Invoice Print / PDF Modal */}
      {invoiceOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1829]/45 backdrop-blur-xs p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block"
          onClick={() => setInvoiceOrder(null)}
        >
          <div
            className="w-full max-w-xl bg-white border border-[#DDD5F0] rounded-2xl p-6 space-y-4 shadow-2xl print:shadow-none print:border-0 print:max-w-none print:rounded-none print:p-2"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header + Bilingual Toggle */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DDD5F0] pb-4">
              <div className="flex items-start gap-3">
                {settings.logoUrl && resolveDisplayImageUrl(settings.logoUrl) && (
                  <img
                    src={resolveDisplayImageUrl(settings.logoUrl) || ''}
                    alt={settings.storeName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border border-[#DDD5F0] shrink-0"
                  />
                )}
                <div>
                  <p className="text-xs text-[#7C3AED] font-semibold">
                    {settings.storeName}{' '}
                    {invoiceLang === 'bn' ? 'অফিসিয়াল ইনভয়েস' : 'Official Invoice'}
                  </p>
                  <h3 className="text-lg font-mono font-bold text-[#1D1829]">
                    #{invoiceOrder.orderNumber}
                  </h3>
                  <p className="text-[11px] text-[#6E6687]">
                    {systemConfig.branchName || settings.storeName}
                    {systemConfig.branchAddress ? ` · ${systemConfig.branchAddress}` : ''}
                    {settings.contactPhone ? ` · ${settings.contactPhone}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <div className="inline-flex rounded-lg border border-[#D8CFF0] bg-[#F8F6FD] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setInvoiceLang('bn')}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      invoiceLang === 'bn'
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-[#574F6E] hover:text-[#1D1829]'
                    }`}
                  >
                    বাংলা
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoiceLang('en')}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      invoiceLang === 'en'
                        ? 'bg-[#7C3AED] text-white'
                        : 'text-[#574F6E] hover:text-[#1D1829]'
                    }`}
                  >
                    English
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="ইনভয়েস বন্ধ করুন"
                  className="p-2 text-[#574F6E] hover:text-[#1D1829]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Customer & Courier Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#3D3554] bg-[#FAF8FE] border border-[#EEEAF8] rounded-xl p-3.5">
              <div className="space-y-1">
                <p className="font-semibold text-[#1D1829]">
                  {invoiceLang === 'bn' ? 'ক্রেতার তথ্য' : 'Customer Details'}
                </p>
                <p>
                  {invoiceLang === 'bn' ? 'নাম' : 'Name'}: {invoiceOrder.customerName}
                </p>
                <p>
                  {invoiceLang === 'bn' ? 'ফোন' : 'Phone'}: {invoiceOrder.customerPhone}
                </p>
                <p>
                  {invoiceLang === 'bn' ? 'ঠিকানা' : 'Address'}: {invoiceOrder.shippingAddress}
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#1D1829]">
                  {invoiceLang === 'bn' ? 'অর্ডার ও কুরিয়ার' : 'Order & Courier'}
                </p>
                <p>
                  {invoiceLang === 'bn' ? 'অবস্থা' : 'Status'}:{' '}
                  {invoiceLang === 'bn'
                    ? ORDER_STATUS_BN[invoiceOrder.orderStatus]
                    : ORDER_STATUS_EN[invoiceOrder.orderStatus]}{' '}
                  ·{' '}
                  {invoiceLang === 'bn'
                    ? PAYMENT_STATUS_BN[invoiceOrder.paymentStatus]
                    : PAYMENT_STATUS_EN[invoiceOrder.paymentStatus]}
                </p>
                <p>
                  {invoiceLang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Method'}:{' '}
                  {invoiceLang === 'bn'
                    ? PAYMENT_METHOD_BN[invoiceOrder.paymentMethod] || invoiceOrder.paymentMethod
                    : PAYMENT_METHOD_EN[invoiceOrder.paymentMethod] || invoiceOrder.paymentMethod}
                  {invoiceOrder.mobilePaymentProvider
                    ? ` (${invoiceOrder.mobilePaymentProvider.toUpperCase()})`
                    : ''}
                </p>
                {invoiceOrder.deliveryZone && (
                  <p>
                    {invoiceLang === 'bn' ? 'ডেলিভারি জোন' : 'Zone'}:{' '}
                    {invoiceOrder.deliveryZone === 'inside_dhaka'
                      ? invoiceLang === 'bn'
                        ? 'ঢাকার ভিতরে'
                        : 'Inside Dhaka'
                      : invoiceLang === 'bn'
                        ? 'ঢাকার বাইরে'
                        : 'Outside Dhaka'}
                  </p>
                )}
                {invoiceOrder.transactionId && (
                  <p className="font-mono text-[#5B21B6]">
                    TrxID: {invoiceOrder.transactionId}
                    {invoiceOrder.senderNumber ? ` (${invoiceOrder.senderNumber})` : ''}
                  </p>
                )}
                {invoiceOrder.courierTrackingId ? (
                  <p className="font-mono text-[#7C3AED]">
                    {invoiceOrder.courierName || 'Courier'}: {invoiceOrder.courierTrackingId}
                  </p>
                ) : (
                  <p className="text-[#6E6687]">
                    {invoiceLang === 'bn' ? 'কুরিয়ার: এখনো বুক হয়নি' : 'Courier: Not booked yet'}
                  </p>
                )}
              </div>
            </div>

            {/* Line Items */}
            <div className="border-y border-[#EEEAF8] py-3 space-y-2 text-xs">
              <div className="flex justify-between font-semibold text-[#574F6E] pb-1 border-b border-[#F3EFFB]">
                <span>{invoiceLang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}</span>
                <span>{invoiceLang === 'bn' ? 'মূল্য' : 'Amount'}</span>
              </div>
              {invoiceOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2 text-[#1D1829]">
                  <span>
                    {item.quantity} × {item.title}
                    {item.selectedColor ? ` (${item.selectedColor})` : ''}{' '}
                    <span className="text-[#6E6687] font-mono">
                      (@{formatMoney(item.price, settings.currencySymbol)})
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatMoney(item.price * item.quantity, settings.currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1.5 text-xs text-[#574F6E]">
              <div className="flex justify-between">
                <span>{invoiceLang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span className="font-mono text-[#1D1829]">
                  {formatMoney(invoiceOrder.subtotal, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{invoiceLang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Fee'}</span>
                <span className="font-mono text-[#1D1829]">
                  {formatMoney(invoiceOrder.deliveryFee, settings.currencySymbol)}
                </span>
              </div>
              {invoiceOrder.discountAmount && invoiceOrder.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    {invoiceLang === 'bn'
                      ? `ছাড় (${invoiceOrder.couponCode === 'BARGAIN' ? 'এআই দরদাম ডিল' : invoiceOrder.couponCode || 'কুপন'})`
                      : `Discount (${invoiceOrder.couponCode || 'Promo'})`}
                  </span>
                  <span className="font-mono">
                    -{formatMoney(invoiceOrder.discountAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              {invoiceOrder.walletUsedAmount && invoiceOrder.walletUsedAmount > 0 && (
                <div className="flex justify-between text-[#7C3AED]">
                  <span>
                    {invoiceLang === 'bn' ? 'ক্যাশ ওয়ালেট থেকে পরিশোধ' : 'Wallet Cash Applied'}
                  </span>
                  <span className="font-mono">
                    -{formatMoney(invoiceOrder.walletUsedAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#1D1829] pt-2 border-t border-[#DDD5F0]">
                <span>{invoiceLang === 'bn' ? 'প্রদেয় মোট বিল' : 'Net Payable Total'}</span>
                <span className="font-mono">
                  {formatMoney(invoiceOrder.totalAmount, settings.currencySymbol)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-center text-[#6E6687] pt-1">
              {invoiceLang === 'bn'
                ? `${settings.storeName}-এর সাথে থাকার জন্য ধন্যবাদ!`
                : `Thank you for shopping with ${settings.storeName}!`}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 print:hidden">
              {!invoiceOrder.courierTrackingId && invoiceOrder.orderStatus !== 'cancelled' ? (
                <button
                  type="button"
                  disabled={bookingOrderId === invoiceOrder.id}
                  onClick={async () => {
                    setBookingOrderId(invoiceOrder.id);
                    try {
                      const res = await onBookOrderCourier(invoiceOrder);
                      setInvoiceOrder((prev) =>
                        prev
                          ? {
                              ...prev,
                              courierName: res.courierName,
                              courierTrackingId: res.trackingId,
                              orderStatus:
                                prev.orderStatus === 'pending' || prev.orderStatus === 'confirmed'
                                  ? 'shipped'
                                  : prev.orderStatus,
                            }
                          : prev
                      );
                      showToast(`${res.courierName} বুক হয়েছে: ${res.trackingId}`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'কুরিয়ার বুক করা যায়নি');
                    } finally {
                      setBookingOrderId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D8CFF0] text-[#7C3AED] bg-[#FAF8FE] rounded-lg hover:bg-[#EDE7FA] disabled:opacity-50"
                >
                  <Truck className="w-3.5 h-3.5" />
                  {bookingOrderId === invoiceOrder.id ? 'বুকিং হচ্ছে...' : 'কুরিয়ার বুক করুন'}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#D8CFF0] text-[#3D3554] rounded-lg hover:bg-[#F6F3FC]"
                >
                  {invoiceLang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {invoiceLang === 'bn' ? 'ইনভয়েস প্রিন্ট / PDF' : 'Print / Save PDF'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProductEditorModal
        open={productModalOpen}
        initialProduct={editingProduct}
        currencySymbol={settings.currencySymbol}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={async (prod) => {
          await onSaveProduct(prod);
          showToast(`${prod.title} সংরক্ষিত হয়েছে`);
        }}
      />
    </div>
  );
}
