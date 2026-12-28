import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCheck,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Phone,
  Search,
  ShoppingCart,
  Store,
  Tag,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
} from './lib/firebase';
import { createCleanId, formatMoney, resolveDisplayImageUrl } from './lib/media';
import {
  buildTrackingDocId,
  getActiveVariantStock,
  getDeliveryFeeForZone,
  getDeliveryFees,
  getEffectiveProductPrice,
  getOrderProductCashback,
  loadRecentlyViewedIds,
  loadRecentGuestOrders,
  loadWishlistIds,
  maskCustomerName,
  SavedGuestOrderRef,
  saveRecentlyViewedIds,
  saveRecentGuestOrder,
  saveWishlistIds,
} from './lib/commerce';
import { resolveDeliveryZoneForLocation } from './lib/bdLocations';
import { calculateOrderLoyaltyReward } from './lib/loyalty';
import {
  DEFAULT_ADMIN_SYSTEM_CONFIG,
  DEFAULT_STORE_SETTINGS,
} from './data/seedCatalog';
import {
  AdminSystemConfig,
  AuditLog,
  AuditTargetType,
  CartItem,
  CashTransaction,
  CashTxType,
  Coupon,
  DeliveryZone,
  MobilePaymentProvider,
  NotificationLinkTarget,
  NotificationType,
  Order,
  OrderStatus,
  OrderTrackingDoc,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductReview,
  ResellerDeliveryChargeRule,
  ResellerModerator,
  ResellerOrder,
  ResellerOrderItem,
  ResellerPackageRequest,
  ResellerPackageTier,
  ResellerProductRequest,
  ResellerProductRequestStatus,
  ResellerWalletEntry,
  ResellerWalletEntryType,
  ResellerWithdrawal,
  ResellerWithdrawalMethod,
  ResellerWithdrawalStatus,
  RestockAlert,
  SellerApplication,
  SellerApplicationStatus,
  SellerProfile,
  SellerStatusDoc,
  StoreNotification,
  StoreSettings,
  SupportMessage,
  SupportStatus,
  SupportType,
  UserProfile,
  UserRole,
  UserStatus,
  WhatsAppContact,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StorefrontView } from './components/StorefrontView';
import { MediaShowcaseModal } from './components/MediaShowcaseModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { AccountModal } from './components/AccountModal';
import { ComparisonModal } from './components/ComparisonModal';
import { OrderTrackingModal } from './components/OrderTrackingModal';
import { SellerApplicationModal } from './components/SellerApplicationModal';
import { SellerPanel } from './components/SellerPanel';
import { AdminPanel } from './components/admin/AdminPanel';
import { SalesmanAction, SalesmanWidget } from './components/SalesmanWidget';

function StoreApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [shopLang, setShopLang] = useState<'bn' | 'en'>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('gb_shop_lang') === 'en'
        ? 'en'
        : 'bn';
    } catch {
      return 'bn';
    }
  });
  const isShopEn = shopLang === 'en';
  const st = (bn: string, en: string) => (isShopEn ? en : bn);
  const handleSetShopLang = (next: 'bn' | 'en') => {
    setShopLang(next);
    try {
      window.localStorage.setItem('gb_shop_lang', next);
    } catch {
      // ignore storage errors
    }
  };

  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [adminConfig, setAdminConfig] = useState<AdminSystemConfig>(DEFAULT_ADMIN_SYSTEM_CONFIG);
  const [cloudProducts, setCloudProducts] = useState<Product[]>([]);
  const [activeCoupons, setActiveCoupons] = useState<Coupon[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [mySupportMessages, setMySupportMessages] = useState<SupportMessage[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [allCoupons, setAllCoupons] = useState<Coupon[]>([]);
  const [allSupportMessages, setAllSupportMessages] = useState<SupportMessage[]>([]);
  const [storeNotifications, setStoreNotifications] = useState<StoreNotification[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<StoreNotification[]>([]);
  const [whatsappContacts, setWhatsappContacts] = useState<WhatsAppContact[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [restockAlerts, setRestockAlerts] = useState<RestockAlert[]>([]);
  const [sellerApplications, setSellerApplications] = useState<SellerApplication[]>([]);
  const [sellerProfile, setSellerProfile] = useState<SellerProfile | null>(null);
  const [isModeratorSession, setIsModeratorSession] = useState(false);
  const [activeModerator, setActiveModerator] = useState<ResellerModerator | null>(null);
  const [mySellerApplications, setMySellerApplications] = useState<SellerApplication[]>([]);
  const [myResellerOrders, setMyResellerOrders] = useState<ResellerOrder[]>([]);
  const [adminResellerOrders, setAdminResellerOrders] = useState<ResellerOrder[]>([]);
  const [myResellerWithdrawals, setMyResellerWithdrawals] = useState<ResellerWithdrawal[]>([]);
  const [adminResellerWithdrawals, setAdminResellerWithdrawals] = useState<ResellerWithdrawal[]>([]);
  const [myResellerProductRequests, setMyResellerProductRequests] = useState<ResellerProductRequest[]>([]);
  const [adminResellerProductRequests, setAdminResellerProductRequests] = useState<ResellerProductRequest[]>([]);
  const [myResellerWalletEntries, setMyResellerWalletEntries] = useState<ResellerWalletEntry[]>([]);
  const [adminResellerWalletEntries, setAdminResellerWalletEntries] = useState<ResellerWalletEntry[]>([]);
  const [myResellerPackageRequests, setMyResellerPackageRequests] = useState<ResellerPackageRequest[]>([]);
  const [adminResellerPackageRequests, setAdminResellerPackageRequests] = useState<ResellerPackageRequest[]>([]);
  const [myResellerModerators, setMyResellerModerators] = useState<ResellerModerator[]>([]);
  const [adminSellers, setAdminSellers] = useState<SellerProfile[]>([]);

  const [viewMode, setViewMode] = useState<'store' | 'admin' | 'seller'>('store');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);
  const [trackingInitialLookup, setTrackingInitialLookup] = useState<{
    orderNumber: string;
    phone: string;
  } | null>(null);
  const [recentGuestOrders, setRecentGuestOrders] = useState<SavedGuestOrderRef[]>(() =>
    loadRecentGuestOrders()
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => loadWishlistIds());
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    loadRecentlyViewedIds()
  );
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('gb_read_notifications');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [mediaTarget, setMediaTarget] = useState<{
    product: Product;
    tab: 'photos' | 'video';
  } | null>(null);
  const [compareProductIds, setCompareProductIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [bargainPrices, setBargainPrices] = useState<Record<string, number>>({});

  // Shareable product link (?product=<id>) deep-link support
  useEffect(() => {
    if (cloudProducts.length === 0) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const pid = params.get('product');
      if (pid) {
        const match = cloudProducts.find((p) => p.id === pid);
        if (match) {
          setDetailProduct(match);
          setRecentlyViewedIds((prev) => {
            const next = [match.id, ...prev.filter((id) => id !== match.id)].slice(0, 12);
            saveRecentlyViewedIds(next);
            return next;
          });
        }
      }
    } catch {
      // ignore URL parsing errors
    }
  }, [cloudProducts]);

  const handleToggleWishlist = useCallback((productId: string) => {
    setWishlistIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [productId, ...prev];
      saveWishlistIds(next);
      return next;
    });
  }, []);

  const handleOpenProductDetail = useCallback((product: Product) => {
    setDetailProduct(product);
    setRecentlyViewedIds((prev) => {
      const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 12);
      saveRecentlyViewedIds(next);
      return next;
    });
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('product', product.id);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
  }, []);

  const handleCloseProductDetail = useCallback(() => {
    setDetailProduct(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('product')) {
        url.searchParams.delete('product');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore history errors
    }
  }, []);

  const handleOpenTracking = useCallback((orderNumber?: string, phone?: string) => {
    if (orderNumber && phone) {
      setTrackingInitialLookup({ orderNumber, phone });
    } else {
      setTrackingInitialLookup(null);
    }
    setTrackingOpen(true);
  }, []);

  const comparedProducts = useMemo(
    () =>
      compareProductIds
        .map((id) => cloudProducts.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [cloudProducts, compareProductIds]
  );

  const handleToggleCompare = useCallback((product: Product) => {
    setCompareProductIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), product.id];
      }
      return [...prev, product.id];
    });
  }, []);

  const isAdmin = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    return firebaseUser.email === PRIMARY_ADMIN_EMAIL || hasAdminDoc;
  }, [firebaseUser, hasAdminDoc]);

  const activeCatalog = cloudProducts;

  // 1. Load public storefront settings and catalog
  const loadPublicCatalog = useCallback(async (adminMode: boolean) => {
    setLoadingProducts(true);
    try {
      const settingsRef = doc(db, 'storeSettings', 'public');
      const settingsSnap = await getDoc(settingsRef);
      if (settingsSnap.exists()) {
        const data = settingsSnap.data() as StoreSettings;
        setStoreSettings({ ...DEFAULT_STORE_SETTINGS, ...data });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'storeSettings/public');
    }

    try {
      const productsRef = collection(db, 'products');
      const canQueryAll =
        adminMode &&
        Boolean(auth.currentUser) &&
        auth.currentUser?.emailVerified === true;
      let snap;
      if (canQueryAll) {
        try {
          snap = await getDocs(query(productsRef, orderBy('sortOrder', 'asc'), limit(100)));
        } catch (adminErr) {
          const code =
            typeof adminErr === 'object' && adminErr !== null && 'code' in adminErr
              ? String((adminErr as { code?: unknown }).code)
              : '';
          if (code === 'permission-denied') {
            snap = await getDocs(query(productsRef, where('isActive', '==', true), limit(100)));
          } else {
            throw adminErr;
          }
        }
      } else {
        snap = await getDocs(query(productsRef, where('isActive', '==', true), limit(100)));
      }
      const list: Product[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<Product, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      setCloudProducts(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'products');
    } finally {
      setLoadingProducts(false);
    }

    try {
      const couponSnap = await getDocs(
        query(collection(db, 'coupons'), where('isActive', '==', true), limit(50))
      );
      setActiveCoupons(
        couponSnap.docs.map((d) => ({
          ...(d.data() as Omit<Coupon, 'id'>),
          id: d.id,
        }))
      );
    } catch {
      setActiveCoupons([]);
    }

    try {
      const reviewSnap = await getDocs(
        query(collection(db, 'productReviews'), where('approved', '==', true), limit(100))
      );
      const revList: ProductReview[] = reviewSnap.docs.map((d) => ({
        ...(d.data() as Omit<ProductReview, 'id'>),
        id: d.id,
      }));
      revList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setProductReviews(revList);
    } catch {
      setProductReviews([]);
    }
  }, []);

  // 2. Load customer orders & support messages
  const loadMyOrders = useCallback(async (uid: string) => {
    if (!auth.currentUser || auth.currentUser.uid !== uid) return;
    try {
      const [orderSnap, supportSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'supportMessages'), where('userId', '==', uid), limit(50))),
      ]);
      setMyOrders(
        orderSnap.docs.map((d) => ({
          ...(d.data() as Omit<Order, 'id'>),
          id: d.id,
        }))
      );
      setMySupportMessages(
        supportSnap.docs.map((d) => ({
          ...(d.data() as Omit<SupportMessage, 'id'>),
          id: d.id,
        }))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    }
  }, []);

  // 3. Load Admin datasets
  const loadAdminData = useCallback(async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    try {
      const [
        usersSnap,
        ordersSnap,
        cashSnap,
        couponsSnap,
        supportSnap,
        notificationsSnap,
        whatsappSnap,
        logsSnap,
        cfgSnap,
        restockSnap,
        allReviewsSnap,
        sellerAppsSnap,
        resellerOrdersSnap,
        resellerWithdrawalsSnap,
        resellerRequestsSnap,
        resellerWalletSnap,
        resellerPackageSnap,
        sellersSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'orders'), limit(100))),
        getDocs(query(collection(db, 'cashTransactions'), limit(100))),
        getDocs(query(collection(db, 'coupons'), limit(100))),
        getDocs(query(collection(db, 'supportMessages'), limit(100))),
        getDocs(query(collection(db, 'notifications'), limit(100))),
        getDocs(query(collection(db, 'whatsappContacts'), limit(200))),
        getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))),
        getDoc(doc(db, 'adminConfig', 'system')),
        getDocs(query(collection(db, 'restockAlerts'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'productReviews'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'sellerApplications'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'resellerOrders'), limit(500))).catch(() => null),
        getDocs(query(collection(db, 'resellerWithdrawals'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'resellerProductRequests'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'resellerWalletEntries'), limit(500))).catch(() => null),
        getDocs(query(collection(db, 'resellerPackageRequests'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'sellers'), limit(100))).catch(() => null),
      ]);

      setAllUsers(
        usersSnap.docs.map((d) => ({
          ...(d.data() as Omit<UserProfile, 'uid'>),
          uid: d.id,
        }))
      );
      setAllOrders(
        ordersSnap.docs.map((d) => ({
          ...(d.data() as Omit<Order, 'id'>),
          id: d.id,
        }))
      );
      setCashTransactions(
        cashSnap.docs.map((d) => ({
          ...(d.data() as Omit<CashTransaction, 'id'>),
          id: d.id,
        }))
      );
      setAllCoupons(
        couponsSnap.docs.map((d) => ({
          ...(d.data() as Omit<Coupon, 'id'>),
          id: d.id,
        }))
      );
      setAllSupportMessages(
        supportSnap.docs.map((d) => ({
          ...(d.data() as Omit<SupportMessage, 'id'>),
          id: d.id,
        }))
      );
      const adminNtfList: StoreNotification[] = notificationsSnap.docs.map((d) => ({
        ...(d.data() as Omit<StoreNotification, 'id'>),
        id: d.id,
      }));
      adminNtfList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setAdminNotifications(adminNtfList);
      const waList: WhatsAppContact[] = whatsappSnap.docs.map((d) => ({
        ...(d.data() as Omit<WhatsAppContact, 'id'>),
        id: d.id,
      }));
      waList.sort(
        (a, b) =>
          getNotificationTsMs(b.updatedAt || b.createdAt) -
          getNotificationTsMs(a.updatedAt || a.createdAt)
      );
      setWhatsappContacts(waList);
      setAuditLogs(
        logsSnap.docs.map((d) => ({
          ...(d.data() as Omit<AuditLog, 'id'>),
          id: d.id,
        }))
      );
      if (restockSnap) {
        const alertList: RestockAlert[] = restockSnap.docs.map((d) => ({
          ...(d.data() as Omit<RestockAlert, 'id'>),
          id: d.id,
        }));
        alertList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setRestockAlerts(alertList);
      }
      if (allReviewsSnap) {
        const revList: ProductReview[] = allReviewsSnap.docs.map((d) => ({
          ...(d.data() as Omit<ProductReview, 'id'>),
          id: d.id,
        }));
        revList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setProductReviews(revList);
      }
      if (sellerAppsSnap) {
        const appList: SellerApplication[] = sellerAppsSnap.docs.map((d) => ({
          ...(d.data() as Omit<SellerApplication, 'id'>),
          id: d.id,
        }));
        appList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setSellerApplications(appList);
      }
      if (resellerOrdersSnap) {
        const rsoList: ResellerOrder[] = resellerOrdersSnap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerOrder, 'id'>),
          id: d.id,
        }));
        rsoList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminResellerOrders(rsoList);
      }
      if (resellerWithdrawalsSnap) {
        const wList: ResellerWithdrawal[] = resellerWithdrawalsSnap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerWithdrawal, 'id'>),
          id: d.id,
        }));
        wList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminResellerWithdrawals(wList);
      }
      if (resellerRequestsSnap) {
        const reqList: ResellerProductRequest[] = resellerRequestsSnap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerProductRequest, 'id'>),
          id: d.id,
        }));
        reqList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminResellerProductRequests(reqList);
      }
      if (resellerWalletSnap) {
        const wEntries: ResellerWalletEntry[] = resellerWalletSnap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerWalletEntry, 'id'>),
          id: d.id,
        }));
        wEntries.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminResellerWalletEntries(wEntries);
      }
      if (resellerPackageSnap) {
        const pkgReqs: ResellerPackageRequest[] = resellerPackageSnap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerPackageRequest, 'id'>),
          id: d.id,
        }));
        pkgReqs.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminResellerPackageRequests(pkgReqs);
      }
      if (sellersSnap) {
        const sList: SellerProfile[] = sellersSnap.docs.map((d) => ({
          ...(d.data() as SellerProfile),
          uid: d.id,
        }));
        sList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setAdminSellers(sList);
      }
      if (cfgSnap.exists()) {
        setAdminConfig({
          ...DEFAULT_ADMIN_SYSTEM_CONFIG,
          ...(cfgSnap.data() as AdminSystemConfig),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_collections');
    }
  }, []);

  // Auth listener & user profile sync
  useEffect(() => {
    let unmounted = false;
    let latestRunId = 0;

    const unsub = onAuthStateChanged(auth, async (user) => {
      const runId = ++latestRunId;
      const isStale = () => unmounted || runId !== latestRunId;

      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setHasAdminDoc(false);
        setSellerProfile(null);
        setIsModeratorSession(false);
        setActiveModerator(null);
        setMySellerApplications([]);
        setMyResellerOrders([]);
        setAdminResellerOrders([]);
        setMyResellerWithdrawals([]);
        setAdminResellerWithdrawals([]);
        setMyResellerProductRequests([]);
        setAdminResellerProductRequests([]);
        setMyResellerWalletEntries([]);
        setAdminResellerWalletEntries([]);
        setMyResellerPackageRequests([]);
        setAdminResellerPackageRequests([]);
        setMyResellerModerators([]);
        setAdminSellers([]);
        setMyOrders([]);
        setMySupportMessages([]);
        setAllUsers([]);
        setAllOrders([]);
        setAllCoupons([]);
        setAllSupportMessages([]);
        setAdminNotifications([]);
        setWhatsappContacts([]);
        setAuditLogs([]);
        setCashTransactions([]);
        setViewMode('store');
        setAuthReady(true);
        return;
      }

      let profile: UserProfile | null = null;
      let effectiveAdmin = false;

      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (isStale()) return;

        const isPrimaryAdmin =
          user.email === PRIMARY_ADMIN_EMAIL && user.emailVerified === true;

        let adminRecordExists = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          adminRecordExists = adminSnap.exists();
        } catch {
          adminRecordExists = false;
        }
        if (isStale()) return;
        setHasAdminDoc(adminRecordExists);

        if (!userSnap.exists()) {
          profile = {
            uid: user.uid,
            displayName: (user.displayName || user.email?.split('@')[0] || 'ক্রেতা').slice(0, 100),
            email: (user.email || '').slice(0, 150),
            phone: '',
            address: '',
            role: isPrimaryAdmin ? 'admin' : 'customer',
            status: 'active',
            cashBalance: 0,
            loyaltyPoints: 0,
            photoURL: (user.photoURL || '').slice(0, 500),
          };
          await setDoc(userRef, {
            ...profile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          profile = userSnap.data() as UserProfile;
        }

        if (isStale()) return;
        setUserProfile(profile);
        effectiveAdmin = isPrimaryAdmin || adminRecordExists;
      } catch (error) {
        if (!isStale() && auth.currentUser?.uid === user.uid) {
          try {
            handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          } catch {
            // Already logged with structured context; prevent unhandled rejection in auth callback.
          }
        }
        if (!isStale()) {
          setAuthReady(true);
        }
        return;
      }

      try {
        if (!isStale()) {
          await loadPublicCatalog(effectiveAdmin && auth.currentUser?.uid === user.uid);
        }
      } catch {
        // loadPublicCatalog already reports structured Firestore errors.
      }

      try {
        if (!isStale() && auth.currentUser?.uid === user.uid) {
          await loadMyOrders(user.uid);
        }
      } catch {
        // loadMyOrders already reports structured Firestore errors.
      }

      if (isStale()) return;

      // Load approved seller profile OR assigned moderator parent profile & applicant's own applications
      try {
          const [sSnap, myAppsSnap] = await Promise.all([
            getDoc(doc(db, 'sellers', user.uid)).catch(() => null),
            getDocs(
              query(collection(db, 'sellerApplications'), where('userId', '==', user.uid), limit(20))
            ).catch(() => null),
          ]);
          let activeSeller: SellerProfile | null =
            sSnap && sSnap.exists() ? (sSnap.data() as SellerProfile) : null;
          let modSession = false;
          let modDoc: ResellerModerator | null = null;

          if ((!activeSeller || activeSeller.status !== 'active') && user.email && user.emailVerified) {
            const modSnap = await getDocs(
              query(
                collection(db, 'resellerModerators'),
                where('moderatorEmail', '==', user.email.toLowerCase()),
                limit(5)
              )
            ).catch(() => null);
            const activeMods = modSnap
              ? modSnap.docs
                  .map((d) => ({ ...(d.data() as Omit<ResellerModerator, 'id'>), id: d.id }))
                  .filter((m) => m.isActive)
              : [];
            for (const cand of activeMods) {
              const parentSnap = await getDoc(doc(db, 'sellers', cand.resellerUid)).catch(() => null);
              if (parentSnap && parentSnap.exists()) {
                const parentSeller = parentSnap.data() as SellerProfile;
                if (parentSeller.status === 'active') {
                  activeSeller = parentSeller;
                  modSession = true;
                  modDoc = cand;
                  break;
                }
              }
            }
          }

          setSellerProfile(activeSeller);
          setIsModeratorSession(modSession);
          setActiveModerator(modDoc);

          if (myAppsSnap) {
            const mine: SellerApplication[] = myAppsSnap.docs.map((d) => ({
              ...(d.data() as Omit<SellerApplication, 'id'>),
              id: d.id,
            }));
            mine.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
            setMySellerApplications(mine);
          }
          if (activeSeller && activeSeller.status === 'active') {
            const targetSellerUid = activeSeller.uid;
            const [myRsoSnap, myWSnap, myReqSnap, myWalletSnap, myPkgSnap, myModsSnap] = await Promise.all([
              getDocs(
                query(collection(db, 'resellerOrders'), where('resellerUid', '==', targetSellerUid), limit(500))
              ).catch(() => null),
              !modSession
                ? getDocs(
                    query(collection(db, 'resellerWithdrawals'), where('resellerUid', '==', targetSellerUid), limit(100))
                  ).catch(() => null)
                : Promise.resolve(null),
              getDocs(
                query(collection(db, 'resellerProductRequests'), where('resellerUid', '==', targetSellerUid), limit(100))
              ).catch(() => null),
              getDocs(
                query(collection(db, 'resellerWalletEntries'), where('resellerUid', '==', targetSellerUid), limit(500))
              ).catch(() => null),
              !modSession
                ? getDocs(
                    query(collection(db, 'resellerPackageRequests'), where('resellerUid', '==', targetSellerUid), limit(100))
                  ).catch(() => null)
                : Promise.resolve(null),
              !modSession
                ? getDocs(
                    query(collection(db, 'resellerModerators'), where('resellerUid', '==', targetSellerUid), limit(10))
                  ).catch(() => null)
                : Promise.resolve(null),
            ]);
            if (myRsoSnap) {
              const rsoList: ResellerOrder[] = myRsoSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerOrder, 'id'>),
                id: d.id,
              }));
              rsoList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerOrders(rsoList);
            }
            if (myWSnap) {
              const wList: ResellerWithdrawal[] = myWSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerWithdrawal, 'id'>),
                id: d.id,
              }));
              wList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerWithdrawals(wList);
            } else {
              setMyResellerWithdrawals([]);
            }
            if (myReqSnap) {
              const reqList: ResellerProductRequest[] = myReqSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerProductRequest, 'id'>),
                id: d.id,
              }));
              reqList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerProductRequests(reqList);
            }
            if (myWalletSnap) {
              const wEntries: ResellerWalletEntry[] = myWalletSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerWalletEntry, 'id'>),
                id: d.id,
              }));
              wEntries.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerWalletEntries(wEntries);
            } else {
              setMyResellerWalletEntries([]);
            }
            if (myPkgSnap) {
              const pkgList: ResellerPackageRequest[] = myPkgSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerPackageRequest, 'id'>),
                id: d.id,
              }));
              pkgList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerPackageRequests(pkgList);
            } else {
              setMyResellerPackageRequests([]);
            }
            if (myModsSnap) {
              const mList: ResellerModerator[] = myModsSnap.docs.map((d) => ({
                ...(d.data() as Omit<ResellerModerator, 'id'>),
                id: d.id,
              }));
              mList.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
              setMyResellerModerators(mList);
            } else {
              setMyResellerModerators([]);
            }
          } else {
            setMyResellerOrders([]);
            setMyResellerWithdrawals([]);
            setMyResellerProductRequests([]);
            setMyResellerWalletEntries([]);
            setMyResellerPackageRequests([]);
            setMyResellerModerators([]);
          }
      } catch {
        if (!isStale()) {
          setSellerProfile(null);
          setIsModeratorSession(false);
          setActiveModerator(null);
          setMyResellerOrders([]);
          setMyResellerWithdrawals([]);
          setMyResellerProductRequests([]);
          setMyResellerWalletEntries([]);
          setMyResellerPackageRequests([]);
          setMyResellerModerators([]);
        }
      }

      if (isStale()) return;

      if (effectiveAdmin && auth.currentUser?.uid === user.uid) {
        try {
          await loadAdminData();
        } catch {
          // loadAdminData already reports structured Firestore errors.
        }
      } else {
        setViewMode('store');
      }

      if (!isStale()) {
        setAuthReady(true);
      }
    });

    return () => {
      unmounted = true;
      unsub();
    };
  }, [loadAdminData, loadMyOrders, loadPublicCatalog]);

  // Initial public catalog load when not signed in
  useEffect(() => {
    if (authReady && !firebaseUser) {
      void loadPublicCatalog(false);
    }
  }, [authReady, firebaseUser, loadPublicCatalog]);

  // Real-time active broadcast notifications for all storefront visitors
  useEffect(() => {
    const q = query(
      collection(db, 'notifications'),
      where('isActive', '==', true),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: StoreNotification[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<StoreNotification, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setStoreNotifications(list);
      },
      () => {
        setStoreNotifications([]);
      }
    );
    return () => unsub();
  }, []);

  // Real-time wallet sync for active reseller/moderator so admin-approved top-ups reflect immediately
  const activeResellerUid =
    firebaseUser && sellerProfile?.status === 'active' ? sellerProfile.uid : '';
  useEffect(() => {
    if (!activeResellerUid) return;
    const q = query(
      collection(db, 'resellerWalletEntries'),
      where('resellerUid', '==', activeResellerUid),
      limit(500)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ResellerWalletEntry[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<ResellerWalletEntry, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
        setMyResellerWalletEntries(list);
      },
      (err) => {
        console.warn('Wallet listener error:', err);
      }
    );
    return () => unsub();
  }, [activeResellerUid]);

  // Sync SEO title & description with StoreSettings
  useEffect(() => {
    const title = storeSettings.seoTitle?.trim() || `${storeSettings.storeName} — গ্যাজেটস স্টোর`;
    document.title = title;
    const desc = storeSettings.seoDescription?.trim() || storeSettings.tagline;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && desc) {
      metaDesc.setAttribute('content', desc);
    }
  }, [storeSettings]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.error('লগইন ব্যর্থ হয়েছে:', error);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAccountOpen(false);
    setMobileNavOpen(false);
    setViewMode('store');
  };

  const handleAddToCart = (product: Product, qty = 1, selectedColor?: string) => {
    const resolvedColor =
      (selectedColor ?? product.colors?.[0]?.name ?? '').trim().slice(0, 40) || undefined;
    const matchedColor = resolvedColor
      ? product.colors?.find((c) => c.name === resolvedColor)
      : undefined;
    const maxStock = getActiveVariantStock(product, matchedColor);
    if (maxStock <= 0) return;
    setCart((prev) => {
      const existing = prev.find(
        (i) => i.product.id === product.id && (i.selectedColor || '') === (resolvedColor || '')
      );
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id && (i.selectedColor || '') === (resolvedColor || '')
            ? { ...i, quantity: Math.min(Math.max(1, maxStock), i.quantity + qty) }
            : i
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: Math.min(Math.max(1, maxStock), Math.max(1, qty)),
          ...(resolvedColor ? { selectedColor: resolvedColor } : {}),
        },
      ];
    });
    setCartOpen(true);
  };

  const handleUpdateCartQty = (productId: string, delta: number, selectedColor?: string) => {
    const colorKey = (selectedColor || '').trim();
    setCart((prev) =>
      prev
        .map((item) => {
          if (!(item.product.id === productId && (item.selectedColor || '') === colorKey)) {
            return item;
          }
          const matchedColor = item.selectedColor
            ? item.product.colors?.find((c) => c.name === item.selectedColor)
            : undefined;
          const maxStock = Math.max(1, getActiveVariantStock(item.product, matchedColor));
          const nextQty = delta > 0 ? Math.min(maxStock, item.quantity + delta) : item.quantity + delta;
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, selectedColor?: string) => {
    const colorKey = (selectedColor || '').trim();
    setCart((prev) =>
      prev.filter(
        (item) => !(item.product.id === productId && (item.selectedColor || '') === colorKey)
      )
    );
  };

  const handlePlaceOrder = useCallback(
    async (payload: {
      customerName: string;
      customerPhone: string;
      shippingAddress: string;
      deliveryZone?: DeliveryZone;
      paymentMethod: PaymentMethod;
      mobilePaymentProvider?: MobilePaymentProvider;
      senderNumber?: string;
      transactionId?: string;
      couponCode?: string;
      discountAmount?: number;
      walletUsedAmount?: number;
      itemsOverride?: CartItem[];
    }): Promise<string> => {
      const orderItems = payload.itemsOverride ?? cart;
      if (orderItems.length === 0) {
        throw new Error('অর্ডার করার জন্য অন্তত একটি পণ্য নির্বাচন করুন।');
      }

      const resolvedItems = orderItems.slice(0, 25).map((item) => {
        const matchedColor = item.selectedColor
          ? item.product.colors?.find((c) => c.name === item.selectedColor)
          : undefined;
        const priceInfo = getEffectiveProductPrice(item.product, matchedColor);
        const bp = bargainPrices[item.product.id];
        const unitPrice =
          typeof bp === 'number' && bp > 0 && bp < priceInfo.effectivePrice
            ? bp
            : priceInfo.effectivePrice;
        return {
          productId: item.product.id,
          title: item.product.title.slice(0, 120),
          price: unitPrice,
          quantity: item.quantity,
          ...(item.selectedColor ? { selectedColor: item.selectedColor.slice(0, 40) } : {}),
        };
      });

      const subtotal = resolvedItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );
      const deliveryZone: DeliveryZone =
        payload.deliveryZone === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
      const deliveryFee = getDeliveryFeeForZone(storeSettings, deliveryZone, subtotal);
      const rawDiscount = payload.discountAmount ?? 0;
      const discountAmount = Math.min(subtotal, Math.max(0, Math.round(rawDiscount || 0)));
      const totalBeforeWallet = Math.max(0, subtotal + deliveryFee - discountAmount);

      const isGuest = !firebaseUser;
      const requestedWallet = isGuest ? 0 : Math.max(0, Math.floor(payload.walletUsedAmount || 0));
      let walletUsedAmount = 0;
      let liveCashBalance = Math.max(0, Number(userProfile?.cashBalance || 0));

      if (!isGuest && firebaseUser && requestedWallet > 0) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const freshUserSnap = await getDoc(userRef);
        liveCashBalance = Math.max(0, Number(freshUserSnap.data()?.cashBalance || 0));
        walletUsedAmount = Math.min(
          Math.floor(totalBeforeWallet),
          Math.floor(liveCashBalance),
          requestedWallet
        );
      }

      const totalAmount = Math.max(0, totalBeforeWallet - walletUsedAmount);
      const requestedMethod: PaymentMethod =
        isGuest && payload.paymentMethod === 'wallet' ? 'cod' : payload.paymentMethod;
      const effectivePaymentMethod: PaymentMethod =
        !isGuest && walletUsedAmount > 0 && totalAmount === 0 ? 'wallet' : requestedMethod;

      const cleanProvider: MobilePaymentProvider | undefined =
        effectivePaymentMethod === 'mobile_banking' && payload.mobilePaymentProvider
          ? payload.mobilePaymentProvider
          : undefined;
      const cleanSender =
        effectivePaymentMethod === 'mobile_banking'
          ? (payload.senderNumber || '').trim().slice(0, 30)
          : '';
      const cleanTrxId =
        effectivePaymentMethod === 'mobile_banking'
          ? (payload.transactionId || '').trim().toUpperCase().slice(0, 60)
          : '';

      const orderId = createCleanId('ord');
      const orderNumber = `GB-${Date.now().toString().slice(-6)}`;
      const cleanPhone = payload.customerPhone.trim().slice(0, 30);
      const cleanName = payload.customerName.trim().slice(0, 100);
      const trackId = buildTrackingDocId(orderNumber, cleanPhone);

      const orderData = {
        orderNumber,
        userId: firebaseUser ? firebaseUser.uid : 'guest',
        customerName: cleanName,
        customerEmail: firebaseUser ? (firebaseUser.email || '').slice(0, 150) : '',
        customerPhone: cleanPhone,
        shippingAddress: payload.shippingAddress.trim().slice(0, 300),
        deliveryZone,
        items: resolvedItems,
        subtotal,
        deliveryFee,
        ...(discountAmount > 0 ? { discountAmount } : {}),
        ...(payload.couponCode ? { couponCode: payload.couponCode.slice(0, 32) } : {}),
        ...(walletUsedAmount > 0 ? { walletUsedAmount } : {}),
        totalAmount,
        paymentMethod: effectivePaymentMethod,
        ...(cleanProvider ? { mobilePaymentProvider: cleanProvider } : {}),
        ...(cleanSender ? { senderNumber: cleanSender } : {}),
        ...(cleanTrxId ? { transactionId: cleanTrxId } : {}),
        paymentStatus: 'unpaid' as PaymentStatus,
        orderStatus: 'pending' as OrderStatus,
        cashCollectedAmount: 0,
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const itemCount = resolvedItems.reduce((sum, i) => sum + i.quantity, 0);
      const itemsSummary = resolvedItems
        .map((i) => `${i.title}${i.selectedColor ? ` (${i.selectedColor})` : ''} x${i.quantity}`)
        .join(', ')
        .slice(0, 300);

      const trackingData = {
        orderId,
        orderNumber,
        customerLabel: maskCustomerName(cleanName),
        deliveryZone,
        itemsSummary,
        itemCount: Math.max(1, itemCount),
        totalAmount,
        paymentMethod: effectivePaymentMethod,
        ...(cleanProvider ? { mobilePaymentProvider: cleanProvider } : {}),
        ...(cleanTrxId ? { transactionId: cleanTrxId } : {}),
        paymentStatus: 'unpaid' as PaymentStatus,
        orderStatus: 'pending' as OrderStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'orders', orderId), orderData);
        batch.set(doc(db, 'orderTracking', trackId), trackingData);

        if (!isGuest && firebaseUser && walletUsedAmount > 0) {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const nextCashBalance = Number((liveCashBalance - walletUsedAmount).toFixed(2));
          batch.update(userRef, {
            cashBalance: nextCashBalance,
            lastWalletOrderId: orderId,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          setUserProfile((prev) =>
            prev
              ? { ...prev, cashBalance: nextCashBalance, lastWalletOrderId: orderId }
              : prev
          );
        } else {
          await batch.commit();
        }

        const nextGuestOrders = saveRecentGuestOrder(orderNumber, cleanPhone);
        setRecentGuestOrders(nextGuestOrders);

        const orderedIds = new Set(orderItems.map((i) => i.product.id));
        setBargainPrices((prev) => {
          const next = { ...prev };
          for (const id of orderedIds) delete next[id];
          return next;
        });
        setCart([]);
        if (firebaseUser) {
          await loadMyOrders(firebaseUser.uid);
        }
        if (isAdmin) {
          await loadAdminData();
        }
        return orderNumber;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
      }
    },
    [
      bargainPrices,
      cart,
      firebaseUser,
      isAdmin,
      loadAdminData,
      loadMyOrders,
      storeSettings,
      userProfile?.cashBalance,
    ]
  );

  const handleSaveOwnProfile = async (updates: {
    displayName: string;
    phone: string;
    address: string;
  }) => {
    if (!firebaseUser || !userProfile) return;
    const path = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        displayName: updates.displayName.slice(0, 100),
        phone: updates.phone.slice(0, 30),
        address: updates.address.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setUserProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleCancelOwnOrder = async (orderId: string) => {
    if (!firebaseUser) return;
    const path = `orders/${orderId}`;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        orderStatus: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      await loadMyOrders(firebaseUser.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Customer support & review submission
  const handleSubmitSupport = async (payload: {
    type: SupportType;
    productId: string;
    productTitle: string;
    rating: number;
    subject: string;
    message: string;
    senderPhone: string;
  }) => {
    if (!firebaseUser) return;
    const msgId = createCleanId('sup');
    const path = `supportMessages/${msgId}`;
    try {
      await setDoc(doc(db, 'supportMessages', msgId), {
        userId: firebaseUser.uid,
        senderName: (userProfile?.displayName || firebaseUser.displayName || 'ক্রেতা').slice(0, 100),
        senderEmail: (firebaseUser.email || '').slice(0, 150),
        senderPhone: (payload.senderPhone || userProfile?.phone || '').slice(0, 30),
        productId: payload.productId.slice(0, 128),
        productTitle: payload.productTitle.slice(0, 120),
        type: payload.type,
        rating: payload.rating,
        subject: payload.subject.slice(0, 140),
        message: payload.message.slice(0, 1200),
        adminReply: '',
        status: 'open' as SupportStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await loadMyOrders(firebaseUser.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  // Verify a guest order via PII-free orderTracking/{trackId} before allowing review
  const handleVerifyGuestOrderForReview = async (
    orderNumber: string,
    phone: string
  ): Promise<{
    orderId: string;
    orderTrackingId: string;
    orderNumber: string;
    itemsSummary: string;
    orderStatus: OrderStatus;
  }> => {
    const trackId = buildTrackingDocId(orderNumber, phone);
    if (!trackId) {
      throw new Error('সঠিক অর্ডার নম্বর ও মোবাইল নম্বর দিন।');
    }
    const snap = await getDoc(doc(db, 'orderTracking', trackId));
    if (!snap.exists()) {
      throw new Error('এই অর্ডার নম্বর ও ফোনে কোনো অর্ডার পাওয়া যায়নি।');
    }
    const data = snap.data() as OrderTrackingDoc;
    if (data.orderStatus === 'cancelled') {
      throw new Error('বাতিল হওয়া অর্ডারে রিভিউ দেওয়া যায় না।');
    }
    return {
      orderId: data.orderId,
      orderTrackingId: trackId,
      orderNumber: data.orderNumber,
      itemsSummary: data.itemsSummary,
      orderStatus: data.orderStatus,
    };
  };

  // Order-gated product photo review submission (works for signed-in buyers or guest-verified buyers)
  const handleSubmitProductReview = async (payload: {
    productId: string;
    productTitle: string;
    reviewerName: string;
    rating: number;
    comment: string;
    photoDataUrl?: string;
    orderId?: string;
    orderTrackingId?: string;
  }) => {
    const revId = createCleanId('rev');
    const path = `productReviews/${revId}`;

    let resolvedUserId = 'guest';
    let resolvedOrderId = payload.orderId?.trim() || '';
    const resolvedTrackingId = payload.orderTrackingId?.trim() || '';
    let verifiedPurchase = false;

    if (resolvedOrderId && resolvedTrackingId) {
      resolvedUserId = 'guest';
      verifiedPurchase = true;
    } else if (firebaseUser) {
      const matchedSpecific = myOrders.find(
        (o) =>
          o.orderStatus !== 'cancelled' &&
          o.items.some((i) => i.productId === payload.productId)
      );
      const matchedAny =
        matchedSpecific || myOrders.find((o) => o.orderStatus !== 'cancelled');
      if (matchedAny) {
        resolvedUserId = firebaseUser.uid;
        resolvedOrderId = matchedAny.id;
        verifiedPurchase = Boolean(matchedSpecific);
      } else if (isAdmin) {
        resolvedUserId = firebaseUser.uid;
      } else {
        throw new Error('রিভিউ দিতে হলে আগে কমপক্ষে একটি অর্ডার করতে হবে।');
      }
    } else {
      throw new Error('শুধুমাত্র অর্ডার করা ক্রেতারা রিভিউ দিতে পারবেন।');
    }

    try {
      await setDoc(doc(db, 'productReviews', revId), {
        productId: payload.productId.slice(0, 128),
        productTitle: payload.productTitle.slice(0, 120),
        userId: resolvedUserId,
        reviewerName: payload.reviewerName.trim().slice(0, 80) || 'ক্রেতা',
        rating: Math.max(1, Math.min(5, Math.round(payload.rating))),
        comment: payload.comment.trim().slice(0, 800),
        ...(payload.photoDataUrl ? { photoDataUrl: payload.photoDataUrl } : {}),
        ...(resolvedOrderId ? { orderId: resolvedOrderId.slice(0, 128) } : {}),
        ...(resolvedTrackingId ? { orderTrackingId: resolvedTrackingId.slice(0, 128) } : {}),
        verifiedPurchase,
        approved: true,
        createdAt: serverTimestamp(),
      });
      await loadPublicCatalog(isAdmin);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  // Public out-of-stock Restock Alert phone submission
  const handleSubmitRestockAlert = async (payload: {
    productId: string;
    productTitle: string;
    colorName?: string;
    contactPhone: string;
  }) => {
    const alertId = createCleanId('rst');
    const path = `restockAlerts/${alertId}`;
    try {
      await setDoc(doc(db, 'restockAlerts', alertId), {
        productId: payload.productId.slice(0, 128),
        productTitle: payload.productTitle.slice(0, 120),
        ...(payload.colorName ? { colorName: payload.colorName.slice(0, 40) } : {}),
        contactPhone: payload.contactPhone.trim().slice(0, 30),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  // --- ADMIN OPERATIONS (Strictly require Admin login) ---

  const requireAdmin = () => {
    if (!isAdmin) {
      throw new Error('এই কাজটি করার জন্য অ্যাডমিন লগইন প্রয়োজন।');
    }
  };

  const recordAuditLog = async (
    action: string,
    targetType: AuditTargetType,
    targetId: string,
    details: string
  ) => {
    if (!firebaseUser || !isAdmin) return;
    const logId = createCleanId('log');
    try {
      await setDoc(doc(db, 'auditLogs', logId), {
        actorUid: firebaseUser.uid,
        actorEmail: (firebaseUser.email || '').slice(0, 150),
        action: action.slice(0, 120),
        targetType,
        targetId: targetId.slice(0, 128),
        details: details.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit log write
    }
  };

  const handleSaveProduct = async (product: Product) => {
    requireAdmin();
    const path = `products/${product.id}`;
    try {
      const existingRef = doc(db, 'products', product.id);
      const existingSnap = await getDoc(existingRef);
      const { id: _id, ...cleanFields } = product;

      if (existingSnap.exists()) {
        await updateDoc(existingRef, {
          ...cleanFields,
          createdAt: existingSnap.data().createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog('পণ্য আপডেট', 'product', product.id, product.title);
      } else {
        await setDoc(existingRef, {
          ...cleanFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog('নতুন পণ্য যোগ', 'product', product.id, product.title);
      }
      await loadPublicCatalog(true);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleUpdateProductPrice = async (product: Product, newPrice: number) => {
    await handleSaveProduct({ ...product, price: newPrice });
  };

  const handleDeleteProduct = async (productId: string) => {
    requireAdmin();
    const path = `products/${productId}`;
    try {
      await deleteDoc(doc(db, 'products', productId));
      await recordAuditLog('পণ্য মুছে ফেলা', 'product', productId, `Product ${productId} deleted`);
      await loadPublicCatalog(true);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSyncSupplierProducts = async (): Promise<{
    count: number;
    created: number;
    updated: number;
    deliveryCharges?: { insideDhaka?: number; outsideDhaka?: number };
  }> => {
    requireAdmin();
    if (!auth.currentUser) {
      throw new Error('অ্যাডমিন লগইন প্রয়োজন।');
    }
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/supplier/sync-products', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      count?: number;
      products?: Product[];
      deliveryCharges?: { insideDhaka?: number; outsideDhaka?: number };
    };
    if (!res.ok) {
      throw new Error(data.error || 'সাপ্লায়ার API থেকে প্রোডাক্ট সিঙ্ক করা যায়নি।');
    }

    const incomingProducts = Array.isArray(data.products) ? data.products : [];
    const existingById = new Map(cloudProducts.map((p) => [p.id, p]));
    let created = 0;
    let updated = 0;

    try {
      for (let i = 0; i < incomingProducts.length; i += 20) {
        const chunk = incomingProducts.slice(i, i + 20);
        const batch = writeBatch(db);
        for (const prod of chunk) {
          const { id, ...cleanFields } = prod;
          const ref = doc(db, 'products', id);
          const existing = existingById.get(id);
          if (existing) {
            batch.update(ref, {
              ...cleanFields,
              featured: existing.featured,
              sortOrder: existing.sortOrder ?? cleanFields.sortOrder,
              updatedAt: serverTimestamp(),
            });
            updated += 1;
          } else {
            batch.set(ref, {
              ...cleanFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            created += 1;
          }
        }
        await batch.commit();
      }
      await recordAuditLog(
        'সাপ্লায়ার API প্রোডাক্ট সিঙ্ক',
        'product',
        'supplier_sync',
        `মোট: ${incomingProducts.length}, নতুন: ${created}, আপডেট: ${updated}`
      );
      await loadPublicCatalog(true);
      await loadAdminData();
      return {
        count: incomingProducts.length,
        created,
        updated,
        deliveryCharges: data.deliveryCharges,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products/supplier_sync');
      throw error;
    }
  };

  const handleCheckSupplierOrderStatus = async (
    orderId: string,
    byExternal = false
  ): Promise<Record<string, unknown>> => {
    requireAdmin();
    if (!auth.currentUser) {
      throw new Error('অ্যাডমিন লগইন প্রয়োজন।');
    }
    const cleanId = orderId.trim();
    if (!cleanId) {
      throw new Error('অর্ডার আইডি লিখুন।');
    }
    const token = await auth.currentUser.getIdToken();
    const endpoint = byExternal
      ? `/api/supplier/orders/external/${encodeURIComponent(cleanId)}`
      : `/api/supplier/orders/${encodeURIComponent(cleanId)}`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errMsg =
        typeof data.error === 'string'
          ? data.error
          : typeof data.message === 'string'
            ? data.message
            : `অর্ডার স্ট্যাটাস পাওয়া যায়নি (HTTP ${res.status})`;
      throw new Error(errMsg);
    }
    return data;
  };

  const handleAdminUpdateUser = async (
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
  ) => {
    requireAdmin();
    const path = `users/${userId}`;
    try {
      const targetUser = allUsers.find((u) => u.uid === userId);
      const prevCash = targetUser?.cashBalance ?? 0;
      const cashDelta = updates.cashBalance - prevCash;
      const nextPoints = Math.max(
        0,
        Math.round(
          typeof updates.loyaltyPoints === 'number'
            ? updates.loyaltyPoints
            : (targetUser?.loyaltyPoints ?? 0)
        )
      );

      await updateDoc(doc(db, 'users', userId), {
        displayName: updates.displayName.slice(0, 100),
        phone: updates.phone.slice(0, 30),
        address: updates.address.slice(0, 300),
        role: updates.role,
        status: updates.status,
        cashBalance: updates.cashBalance,
        loyaltyPoints: nextPoints,
        updatedAt: serverTimestamp(),
      });

      if (updates.role === 'admin' && targetUser) {
        await setDoc(doc(db, 'admins', userId), {
          uid: userId,
          email: targetUser.email,
          grantedBy: firebaseUser?.uid || 'admin',
          createdAt: serverTimestamp(),
        });
      } else if (targetUser && targetUser.email !== PRIMARY_ADMIN_EMAIL) {
        await deleteDoc(doc(db, 'admins', userId));
      }

      if (cashDelta !== 0 && firebaseUser) {
        const txId = createCleanId('tx');
        await setDoc(doc(db, 'cashTransactions', txId), {
          type: cashDelta > 0 ? 'wallet_credit' : 'wallet_debit',
          amount: Math.abs(cashDelta),
          category: 'ব্যবহারকারী ক্যাশ ওয়ালেট',
          note: `${cashDeltaNote || 'অ্যাডমিন ওয়ালেট সমন্বয়'} (${targetUser?.email || userId})`.slice(
            0,
            300
          ),
          referenceId: userId,
          recordedByUid: firebaseUser.uid,
          recordedByEmail: (firebaseUser.email || '').slice(0, 150),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await recordAuditLog(
        'ব্যবহারকারী তথ্য/রোল পরিবর্তন',
        'user',
        userId,
        `${targetUser?.email || userId} (${updates.role}, ${updates.status}, ${nextPoints} পয়েন্ট)`
      );

      if (userId === firebaseUser?.uid) {
        setUserProfile((prev) =>
          prev ? { ...prev, ...updates, loyaltyPoints: nextPoints } : prev
        );
      }
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminUpdateOrder = async (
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
    logCashSettlement = false
  ) => {
    requireAdmin();
    const path = `orders/${orderId}`;
    try {
      const targetOrder = allOrders.find((o) => o.id === orderId);
      await updateDoc(doc(db, 'orders', orderId), {
        ...updates,
        updatedAt: serverTimestamp(),
      });

      if (targetOrder) {
        const trackId = buildTrackingDocId(targetOrder.orderNumber, targetOrder.customerPhone);
        try {
          const trackRef = doc(db, 'orderTracking', trackId);
          const trackSnap = await getDoc(trackRef);
          if (trackSnap.exists()) {
            await updateDoc(trackRef, {
              orderStatus: updates.orderStatus,
              paymentStatus: updates.paymentStatus,
              totalAmount: updates.totalAmount,
              updatedAt: serverTimestamp(),
            });
          } else {
            const itemCount = targetOrder.items.reduce((sum, i) => sum + i.quantity, 0);
            const itemsSummary = targetOrder.items
              .map((i) => `${i.title}${i.selectedColor ? ` (${i.selectedColor})` : ''} x${i.quantity}`)
              .join(', ')
              .slice(0, 300);
            await setDoc(trackRef, {
              orderId: targetOrder.id,
              orderNumber: targetOrder.orderNumber,
              customerLabel: maskCustomerName(targetOrder.customerName),
              deliveryZone:
                targetOrder.deliveryZone === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka',
              itemsSummary,
              itemCount: Math.max(1, itemCount),
              totalAmount: updates.totalAmount,
              paymentMethod: targetOrder.paymentMethod,
              ...(targetOrder.mobilePaymentProvider
                ? { mobilePaymentProvider: targetOrder.mobilePaymentProvider }
                : {}),
              ...(targetOrder.transactionId ? { transactionId: targetOrder.transactionId } : {}),
              paymentStatus: updates.paymentStatus,
              orderStatus: updates.orderStatus,
              ...(targetOrder.courierName ? { courierName: targetOrder.courierName } : {}),
              ...(targetOrder.courierTrackingId
                ? { courierTrackingId: targetOrder.courierTrackingId }
                : {}),
              createdAt: targetOrder.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-blocking tracking sync
        }
      }

      if (logCashSettlement && updates.cashCollectedAmount > 0 && firebaseUser) {
        const txId = createCleanId('tx');
        await setDoc(doc(db, 'cashTransactions', txId), {
          type: 'cod_settlement',
          amount: updates.cashCollectedAmount,
          category: 'অর্ডার ক্যাশ সংগ্রহ',
          note: `#${targetOrder?.orderNumber || orderId} অর্ডার থেকে ক্যাশ সংগ্রহ`.slice(0, 300),
          referenceId: targetOrder?.orderNumber || orderId,
          recordedByUid: firebaseUser.uid,
          recordedByEmail: (firebaseUser.email || '').slice(0, 150),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await recordAuditLog(
        'অর্ডার আপডেট',
        'order',
        orderId,
        `#${targetOrder?.orderNumber || orderId}: ${updates.orderStatus} / ${updates.paymentStatus}`
      );

      await loadAdminData();
      if (firebaseUser) {
        await loadMyOrders(firebaseUser.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminUpdateProductReview = async (
    reviewId: string,
    updates: {
      reviewerName: string;
      rating: number;
      comment: string;
      approved: boolean;
    }
  ) => {
    requireAdmin();
    const path = `productReviews/${reviewId}`;
    try {
      await updateDoc(doc(db, 'productReviews', reviewId), {
        reviewerName: updates.reviewerName.trim().slice(0, 80) || 'ক্রেতা',
        rating: Math.max(1, Math.min(5, Math.round(updates.rating))),
        comment: updates.comment.trim().slice(0, 800),
        approved: Boolean(updates.approved),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'পণ্য রিভিউ এডিট',
        'support',
        reviewId,
        `${updates.reviewerName} (${updates.rating}★, ${updates.approved ? 'approved' : 'hidden'})`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminDeleteProductReview = async (reviewId: string) => {
    requireAdmin();
    const path = `productReviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, 'productReviews', reviewId));
      await recordAuditLog('পণ্য রিভিউ মুছে ফেলা', 'support', reviewId, `Review ${reviewId} deleted`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleAdminDeleteRestockAlert = async (alertId: string) => {
    requireAdmin();
    const path = `restockAlerts/${alertId}`;
    try {
      await deleteDoc(doc(db, 'restockAlerts', alertId));
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  // Public "Become a Seller" application submission (works for guests & signed-in users)
  // Atomically writes PII-free sellerStatus/{appId} mirror so guests can track status by code.
  const handleSubmitSellerApplication = async (payload: {
    applicantName: string;
    shopName: string;
    phone: string;
    email?: string;
    city: string;
    category: string;
    message?: string;
  }): Promise<string> => {
    const appId = createCleanId('slr');
    const path = `sellerApplications/${appId}`;
    const cleanShop = payload.shopName.trim().slice(0, 120);
    const cleanCity = payload.city.trim().slice(0, 80);
    const cleanCategory = payload.category.trim().slice(0, 80);
    const ownerUid = firebaseUser ? firebaseUser.uid : 'guest';
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'sellerApplications', appId), {
        applicantName: payload.applicantName.trim().slice(0, 100),
        shopName: cleanShop,
        phone: payload.phone.trim().slice(0, 30),
        ...(payload.email ? { email: payload.email.trim().slice(0, 150) } : {}),
        city: cleanCity,
        category: cleanCategory,
        ...(payload.message ? { message: payload.message.trim().slice(0, 600) } : {}),
        userId: ownerUid,
        status: 'pending' as SellerApplicationStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'sellerStatus', appId), {
        appId,
        shopName: cleanShop,
        city: cleanCity,
        category: cleanCategory,
        status: 'pending' as SellerApplicationStatus,
        hasSellerAccount: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (firebaseUser) {
        const myAppsSnap = await getDocs(
          query(
            collection(db, 'sellerApplications'),
            where('userId', '==', firebaseUser.uid),
            limit(20)
          )
        ).catch(() => null);
        if (myAppsSnap) {
          const mine: SellerApplication[] = myAppsSnap.docs.map((d) => ({
            ...(d.data() as Omit<SellerApplication, 'id'>),
            id: d.id,
          }));
          mine.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
          setMySellerApplications(mine);
        }
      }
      if (isAdmin) {
        await loadAdminData();
      }
      return appId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  // Public PII-free status lookup by exact Application ID
  const handleLookupSellerStatus = async (appId: string): Promise<SellerStatusDoc | null> => {
    const cleanId = appId.trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) return null;
    const snap = await getDoc(doc(db, 'sellerStatus', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as SellerStatusDoc;
  };

  const handleAdminUpdateSellerApplicationStatus = async (
    appId: string,
    status: SellerApplicationStatus
  ) => {
    requireAdmin();
    const path = `sellerApplications/${appId}`;
    const app = sellerApplications.find((a) => a.id === appId);
    const matchedUserUid = app
      ? app.sellerUid ||
        (app.userId && app.userId !== 'guest' ? app.userId : '') ||
        (app.email
          ? allUsers.find((u) => u.email.toLowerCase() === app.email?.toLowerCase())?.uid || ''
          : '')
      : '';
    try {
      const batch = writeBatch(db);
      const appUpdates: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'approved' && matchedUserUid) {
        appUpdates.sellerUid = matchedUserUid;
      }
      batch.update(doc(db, 'sellerApplications', appId), appUpdates);

      if (app) {
        batch.set(
          doc(db, 'sellerStatus', appId),
          {
            appId,
            shopName: app.shopName.slice(0, 120),
            city: app.city.slice(0, 80),
            category: app.category.slice(0, 80),
            status,
            hasSellerAccount: status === 'approved' && Boolean(matchedUserUid),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      if (app && matchedUserUid) {
        const sellerRef = doc(db, 'sellers', matchedUserUid);
        const existingSeller = await getDoc(sellerRef).catch(() => null);
        const existingData = existingSeller && existingSeller.exists() ? (existingSeller.data() as Partial<SellerProfile>) : null;
        const defaultDays = Math.min(3650, Math.max(1, Math.round(Number(existingData?.accessDays) || 160)));
        const existingExpiryMs = existingData?.expiresAt ? Date.parse(existingData.expiresAt) : NaN;
        const keepExpiry = Number.isFinite(existingExpiryMs) && existingExpiryMs > Date.now();
        const resolvedExpiresAt =
          status === 'approved'
            ? keepExpiry && existingData?.expiresAt
              ? existingData.expiresAt
              : new Date(Date.now() + defaultDays * 86400000).toISOString()
            : existingData?.expiresAt;
        const sellerPayload = {
          uid: matchedUserUid,
          appId,
          shopName: app.shopName.slice(0, 120),
          ownerName: app.applicantName.slice(0, 100),
          phone: app.phone.slice(0, 30),
          ...(app.email ? { email: app.email.slice(0, 150) } : {}),
          city: app.city.slice(0, 80),
          category: app.category.slice(0, 80),
          status: status === 'approved' ? 'active' : 'suspended',
          accessDays: defaultDays,
          ...(resolvedExpiresAt ? { expiresAt: resolvedExpiresAt.slice(0, 40) } : {}),
          approvedBy: (firebaseUser?.uid || 'admin').slice(0, 128),
          updatedAt: serverTimestamp(),
        };
        if (existingSeller && existingSeller.exists()) {
          batch.update(sellerRef, sellerPayload);
        } else {
          batch.set(sellerRef, {
            ...sellerPayload,
            createdAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      await recordAuditLog('রিসেলার আবেদন আপডেট', 'user', appId, `Status -> ${status}`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminDeleteSellerApplication = async (appId: string) => {
    requireAdmin();
    const path = `sellerApplications/${appId}`;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'sellerApplications', appId));
      batch.delete(doc(db, 'sellerStatus', appId));
      await batch.commit();
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  // Approved Reseller customer orders (strictly scoped to own resellerUid)
  const refreshMyResellerOrders = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerOrders'), where('resellerUid', '==', uid), limit(500))
    ).catch(() => null);
    if (snap) {
      const list: ResellerOrder[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerOrder, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerOrders(list);
    }
  };

  const refreshMyResellerWithdrawals = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerWithdrawals'), where('resellerUid', '==', uid), limit(100))
    ).catch(() => null);
    if (snap) {
      const list: ResellerWithdrawal[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerWithdrawal, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerWithdrawals(list);
    }
  };

  const refreshMyResellerProductRequests = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerProductRequests'), where('resellerUid', '==', uid), limit(100))
    ).catch(() => null);
    if (snap) {
      const list: ResellerProductRequest[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerProductRequest, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerProductRequests(list);
    }
  };

  const refreshMyResellerWalletEntries = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerWalletEntries'), where('resellerUid', '==', uid), limit(500))
    ).catch(() => null);
    if (snap) {
      const list: ResellerWalletEntry[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerWalletEntry, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerWalletEntries(list);
    }
  };

  const refreshMyResellerPackageRequests = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerPackageRequests'), where('resellerUid', '==', uid), limit(100))
    ).catch(() => null);
    if (snap) {
      const list: ResellerPackageRequest[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerPackageRequest, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerPackageRequests(list);
    }
  };

  const refreshMyResellerModerators = async (uid: string) => {
    const snap = await getDocs(
      query(collection(db, 'resellerModerators'), where('resellerUid', '==', uid), limit(10))
    ).catch(() => null);
    if (snap) {
      const list: ResellerModerator[] = snap.docs.map((d) => ({
        ...(d.data() as Omit<ResellerModerator, 'id'>),
        id: d.id,
      }));
      list.sort((a, b) => getNotificationTsMs(b.createdAt) - getNotificationTsMs(a.createdAt));
      setMyResellerModerators(list);
    }
  };

  const handleCreateResellerOrder = async (payload: {
    product: Product;
    selectedColor?: string;
    quantity: number;
    items?: ResellerOrderItem[];
    baseUnitPrice: number;
    resellerUnitPrice: number;
    profitAmount?: number;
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
    division?: string;
    district?: string;
    thana?: string;
    customerNote?: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    note?: string;
  }): Promise<string> => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active') {
      throw new Error('আপনার রিসেলার অ্যাকাউন্ট সক্রিয় নয়।');
    }
    const cleanQty = Math.min(500, Math.max(1, Math.round(payload.quantity)));
    const basePrice = Math.max(0, Math.round(payload.baseUnitPrice));
    const sellPrice = Math.max(0, Math.round(payload.resellerUnitPrice));
    const cleanDivision = (payload.division || '').trim().slice(0, 60);
    const cleanDistrict = (payload.district || '').trim().slice(0, 60);
    const cleanThana = (payload.thana || '').trim().slice(0, 80);

    // Strictly enforce Dhaka City vs Outside Dhaka (default ৳130) delivery fee
    const effectiveDeliveryZone: DeliveryZone =
      resolveDeliveryZoneForLocation(cleanDivision, cleanDistrict) ?? payload.deliveryZone;
    const { insideDhaka: insideFee, outsideDhaka: outsideFee } = getDeliveryFees(storeSettings);
    const expectedDeliveryFee =
      effectiveDeliveryZone === 'outside_dhaka' ? outsideFee : insideFee;
    const deliveryFee = Math.max(expectedDeliveryFee, Math.round(payload.deliveryFee));

    // Recompute packaging charge from catalog products so it can never be bypassed
    const defaultPkg = Math.max(0, Math.round(storeSettings.resellerPackagingCharge ?? 0));
    const getUnitPkg = (prod?: Product) =>
      prod && typeof prod.packagingCost === 'number' && Number.isFinite(prod.packagingCost) && prod.packagingCost >= 0
        ? Math.round(prod.packagingCost)
        : defaultPkg;
    const expectedPackaging =
      payload.items && payload.items.length > 0
        ? payload.items.reduce((sum, it) => {
            const matched = cloudProducts.find((p) => p.id === it.productId) ||
              (it.productId === payload.product.id ? payload.product : undefined);
            return sum + getUnitPkg(matched) * Math.max(1, Math.round(it.quantity));
          }, 0)
        : getUnitPkg(cloudProducts.find((p) => p.id === payload.product.id) || payload.product) * cleanQty;
    const packagingCharge = Math.max(expectedPackaging, Math.round(payload.packagingCharge || 0));

    const profitAmount =
      typeof payload.profitAmount === 'number' && Number.isFinite(payload.profitAmount)
        ? Math.round(payload.profitAmount)
        : (sellPrice - basePrice) * cleanQty - packagingCharge;
    const customerTotal =
      typeof payload.courierCodAmount === 'number' && Number.isFinite(payload.courierCodAmount)
        ? Math.max(0, Math.round(payload.courierCodAmount))
        : sellPrice + deliveryFee;
    const orderId = createCleanId('rso');
    const orderNumber = `R-${Date.now().toString().slice(-6)}`;
    const path = `resellerOrders/${orderId}`;
    const cleanColor = (payload.selectedColor || '').trim().slice(0, 40);
    const cleanNote = (payload.note || '').trim().slice(0, 400);
    const cleanCustomerNote = (payload.customerNote || '').trim().slice(0, 120);
    const cleanItems = payload.items && payload.items.length > 0
      ? payload.items.slice(0, 20).map((it) => ({
          productId: it.productId,
          title: it.title.slice(0, 120),
          ...(it.selectedColor ? { selectedColor: it.selectedColor.slice(0, 40) } : {}),
          quantity: Math.max(1, Math.round(it.quantity)),
          baseUnitPrice: Math.max(0, Math.round(it.baseUnitPrice)),
          ...(it.imageUrl ? { imageUrl: it.imageUrl.slice(0, 500) } : {}),
        }))
      : undefined;

    const mandatoryAdvance = deliveryFee + packagingCharge;
    const cleanAdvanceCharge =
      typeof payload.advanceOrderCharge === 'number' && Number.isFinite(payload.advanceOrderCharge)
        ? Math.max(mandatoryAdvance, Math.round(payload.advanceOrderCharge))
        : mandatoryAdvance;

    if (cleanAdvanceCharge <= 0) {
      throw new Error('অগ্রিম চার্জ ছাড়া রিসেলার অর্ডার সাবমিট করা যাবে না। অনুগ্রহ করে ডেলিভারি এলাকা নির্বাচন করুন বা অ্যাডমিনের সাথে যোগাযোগ করুন।');
    }
    if (payload.advancePaymentMethod !== 'order_balance') {
      throw new Error('রিসেলার অর্ডার করতে প্রথমে আপনার ওয়ালেট (অর্ডার ব্যালেন্স) থেকে ডেলিভারি ও প্যাকেজিং চার্জ পরিশোধ করতে হবে।');
    }

    // Fetch fresh wallet entries & orders from Firestore to prevent stale-tab overdraft
    const [freshWalletSnap, freshOrdersSnap] = await Promise.all([
      getDocs(query(collection(db, 'resellerWalletEntries'), where('resellerUid', '==', sellerProfile.uid), limit(500))),
      getDocs(query(collection(db, 'resellerOrders'), where('resellerUid', '==', sellerProfile.uid), limit(500))),
    ]);
    const freshWalletEntries = freshWalletSnap.docs.map((d) => d.data() as ResellerWalletEntry);
    const freshOrders = freshOrdersSnap.docs.map((d) => d.data() as ResellerOrder);

    const orderBalCredits = freshWalletEntries
      .filter(
        (e) =>
          e.status === 'approved' &&
          (e.entryType === 'order_topup' ||
            e.entryType === 'transfer_to_order' ||
            e.entryType === 'admin_credit')
      )
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const orderBalDebits = freshWalletEntries
      .filter(
        (e) =>
          e.status === 'approved' &&
          (e.entryType === 'admin_debit' || e.entryType === 'transfer_to_earning')
      )
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const spentOrderCharges = freshOrders
      .filter(
        (o) =>
          o.orderStatus !== 'cancelled' &&
          o.advancePaymentMethod === 'order_balance'
      )
      .reduce((s, o) => s + Number(o.advanceOrderCharge || 0), 0);
    const liveOrderBal = Math.max(0, Math.round(orderBalCredits - orderBalDebits - spentOrderCharges));

    if (liveOrderBal < cleanAdvanceCharge) {
      const sym = storeSettings.currencySymbol || '৳';
      throw new Error(
        `অর্ডার প্লেস হয়নি! ওয়ালেটে ডেলিভারি + প্যাকেজিং চার্জ (${sym}${cleanAdvanceCharge}) নেই। আপনার ওয়ালেটে আছে ${sym}${liveOrderBal}। আগে ওয়ালেটে টাকা যোগ করুন।`
      );
    }

    try {
      await setDoc(doc(db, 'resellerOrders', orderId), {
        orderNumber,
        resellerUid: sellerProfile.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        resellerName: sellerProfile.ownerName.slice(0, 100),
        productId: payload.product.id,
        productTitle: payload.product.title.slice(0, 120),
        ...(cleanColor ? { selectedColor: cleanColor } : {}),
        quantity: cleanQty,
        ...(cleanItems ? { items: cleanItems } : {}),
        baseUnitPrice: basePrice,
        resellerUnitPrice: sellPrice,
        profitAmount,
        deliveryZone: effectiveDeliveryZone,
        deliveryFee,
        packagingCharge,
        ...(payload.deliveryChargeRule ? { deliveryChargeRule: payload.deliveryChargeRule } : {}),
        ...(typeof payload.fullAdvancePaid === 'boolean' ? { fullAdvancePaid: payload.fullAdvancePaid } : {}),
        ...(typeof payload.courierCodAmount === 'number' ? { courierCodAmount: Math.max(0, Math.round(payload.courierCodAmount)) } : {}),
        advanceOrderCharge: cleanAdvanceCharge,
        advancePaymentMethod: 'order_balance',
        advancePaymentStatus: 'verified',
        ...(cleanDivision ? { division: cleanDivision } : {}),
        ...(cleanDistrict ? { district: cleanDistrict } : {}),
        ...(cleanThana ? { thana: cleanThana } : {}),
        ...(cleanCustomerNote ? { customerNote: cleanCustomerNote } : {}),
        customerTotal,
        customerName: payload.customerName.trim().slice(0, 100),
        customerPhone: payload.customerPhone.trim().slice(0, 30),
        shippingAddress: payload.shippingAddress.trim().slice(0, 300),
        ...(cleanNote ? { note: cleanNote } : {}),
        orderStatus: 'confirmed' as OrderStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await Promise.all([
        refreshMyResellerOrders(sellerProfile.uid),
        refreshMyResellerWalletEntries(sellerProfile.uid),
      ]);
      if (isAdmin) {
        await loadAdminData();
      }
      return orderNumber;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  const handleCreateResellerWithdrawal = async (payload: {
    method: ResellerWithdrawalMethod;
    accountNumber: string;
    amount: number;
    note?: string;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active') {
      throw new Error('আপনার রিসেলার অ্যাকাউন্ট সক্রিয় নয়।');
    }
    const cleanAmount = Math.round(payload.amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount < 1) {
      throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
    }
    const cleanAccount = payload.accountNumber.trim().slice(0, 60);
    if (cleanAccount.length < 4) {
      throw new Error('সঠিক অ্যাকাউন্ট নম্বর লিখুন।');
    }
    const withdrawId = createCleanId('rwd');
    const path = `resellerWithdrawals/${withdrawId}`;
    const cleanNote = (payload.note || '').trim().slice(0, 300);
    try {
      await setDoc(doc(db, 'resellerWithdrawals', withdrawId), {
        resellerUid: sellerProfile.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        resellerName: sellerProfile.ownerName.slice(0, 100),
        resellerPhone: sellerProfile.phone.slice(0, 30),
        method: payload.method,
        accountNumber: cleanAccount,
        amount: cleanAmount,
        ...(cleanNote ? { note: cleanNote } : {}),
        status: 'pending' as ResellerWithdrawalStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshMyResellerWithdrawals(sellerProfile.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  const handleCreateResellerProductRequest = async (payload: {
    name: string;
    imageUrl?: string;
    details: string;
    buyPrice?: string;
    sellPrice?: string;
    supplierLink?: string;
    note?: string;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active') {
      throw new Error('আপনার রিসেলার অ্যাকাউন্ট সক্রিয় নয়।');
    }
    const requestId = createCleanId('rpr');
    const path = `resellerProductRequests/${requestId}`;
    try {
      await setDoc(doc(db, 'resellerProductRequests', requestId), {
        resellerUid: sellerProfile.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        resellerName: sellerProfile.ownerName.slice(0, 100),
        resellerPhone: sellerProfile.phone.slice(0, 30),
        name: payload.name.trim().slice(0, 140),
        ...(payload.imageUrl?.trim() ? { imageUrl: payload.imageUrl.trim().slice(0, 500) } : {}),
        details: payload.details.trim().slice(0, 1000),
        ...(payload.buyPrice?.trim() ? { buyPrice: payload.buyPrice.trim().slice(0, 40) } : {}),
        ...(payload.sellPrice?.trim() ? { sellPrice: payload.sellPrice.trim().slice(0, 40) } : {}),
        ...(payload.supplierLink?.trim() ? { supplierLink: payload.supplierLink.trim().slice(0, 500) } : {}),
        ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 400) } : {}),
        status: 'pending' as ResellerProductRequestStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshMyResellerProductRequests(sellerProfile.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  const handleCancelResellerOrder = async (orderId: string) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active') return;
    const path = `resellerOrders/${orderId}`;
    try {
      await updateDoc(doc(db, 'resellerOrders', orderId), {
        orderStatus: 'cancelled' as OrderStatus,
        updatedAt: serverTimestamp(),
      });
      await refreshMyResellerOrders(sellerProfile.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminUpdateResellerOrder = async (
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
  ) => {
    requireAdmin();
    const path = `resellerOrders/${orderId}`;
    const cleanCourier = (updates.courierName || '').trim().slice(0, 40);
    const cleanTrack = (updates.courierTrackingId || '').trim().slice(0, 80);
    try {
      const payload: Record<string, unknown> = {
        orderStatus: updates.orderStatus,
        courierName: cleanCourier ? cleanCourier : deleteField(),
        courierTrackingId: cleanTrack ? cleanTrack : deleteField(),
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.baseUnitPrice === 'number') payload.baseUnitPrice = Math.max(0, Math.round(updates.baseUnitPrice));
      if (typeof updates.resellerUnitPrice === 'number') payload.resellerUnitPrice = Math.max(0, Math.round(updates.resellerUnitPrice));
      if (typeof updates.deliveryFee === 'number') payload.deliveryFee = Math.max(0, Math.round(updates.deliveryFee));
      if (typeof updates.packagingCharge === 'number') payload.packagingCharge = Math.max(0, Math.round(updates.packagingCharge));
      if (typeof updates.profitAmount === 'number') payload.profitAmount = Math.round(updates.profitAmount);
      if (updates.advancePaymentStatus) payload.advancePaymentStatus = updates.advancePaymentStatus;
      if (typeof updates.customerName === 'string' && updates.customerName.trim()) payload.customerName = updates.customerName.trim().slice(0, 100);
      if (typeof updates.customerPhone === 'string' && updates.customerPhone.trim()) payload.customerPhone = updates.customerPhone.trim().slice(0, 30);
      if (typeof updates.shippingAddress === 'string' && updates.shippingAddress.trim()) payload.shippingAddress = updates.shippingAddress.trim().slice(0, 300);
      if (typeof updates.note === 'string') payload.note = updates.note.trim() ? updates.note.trim().slice(0, 400) : deleteField();

      await updateDoc(doc(db, 'resellerOrders', orderId), payload);
      await recordAuditLog(
        'রিসেলার অর্ডার আপডেট',
        'order',
        orderId,
        `Status -> ${updates.orderStatus}${cleanTrack ? `, Tracking: ${cleanTrack}` : ''}`
      );
      await loadAdminData();
      if (firebaseUser && sellerProfile?.status === 'active') {
        await refreshMyResellerOrders(firebaseUser.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminDeleteResellerOrder = async (orderId: string) => {
    requireAdmin();
    const path = `resellerOrders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'resellerOrders', orderId));
      await recordAuditLog('রিসেলার অর্ডার মুছে ফেলা', 'order', orderId, `Deleted ${orderId}`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleAdminUpdateResellerWithdrawal = async (
    withdrawId: string,
    updates: {
      status: ResellerWithdrawalStatus;
      amount?: number;
      method?: ResellerWithdrawalMethod;
      accountNumber?: string;
      trxId?: string;
      adminNote?: string;
    }
  ) => {
    requireAdmin();
    const path = `resellerWithdrawals/${withdrawId}`;
    try {
      const payload: Record<string, unknown> = {
        status: updates.status,
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.amount === 'number' && updates.amount >= 1) payload.amount = Math.round(updates.amount);
      if (updates.method) payload.method = updates.method;
      if (typeof updates.accountNumber === 'string' && updates.accountNumber.trim().length >= 4) {
        payload.accountNumber = updates.accountNumber.trim().slice(0, 60);
      }
      if (typeof updates.trxId === 'string') {
        payload.trxId = updates.trxId.trim() ? updates.trxId.trim().slice(0, 80) : deleteField();
      }
      if (typeof updates.adminNote === 'string') {
        payload.adminNote = updates.adminNote.trim() ? updates.adminNote.trim().slice(0, 300) : deleteField();
      }
      await updateDoc(doc(db, 'resellerWithdrawals', withdrawId), payload);
      await recordAuditLog('রিসেলার উইথড্র আপডেট', 'cash', withdrawId, `Status -> ${updates.status}`);
      await loadAdminData();
      if (firebaseUser && sellerProfile?.status === 'active') {
        await refreshMyResellerWithdrawals(firebaseUser.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminDeleteResellerWithdrawal = async (withdrawId: string) => {
    requireAdmin();
    const path = `resellerWithdrawals/${withdrawId}`;
    try {
      await deleteDoc(doc(db, 'resellerWithdrawals', withdrawId));
      await recordAuditLog('রিসেলার উইথড্র মুছে ফেলা', 'cash', withdrawId, `Deleted ${withdrawId}`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleAdminUpdateResellerProductRequest = async (
    requestId: string,
    updates: {
      status: ResellerProductRequestStatus;
      adminNote?: string;
    }
  ) => {
    requireAdmin();
    const path = `resellerProductRequests/${requestId}`;
    try {
      await updateDoc(doc(db, 'resellerProductRequests', requestId), {
        status: updates.status,
        adminNote: updates.adminNote?.trim() ? updates.adminNote.trim().slice(0, 400) : deleteField(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('প্রোডাক্ট রিকোয়েস্ট আপডেট', 'product', requestId, `Status -> ${updates.status}`);
      await loadAdminData();
      if (firebaseUser && sellerProfile?.status === 'active') {
        await refreshMyResellerProductRequests(firebaseUser.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAdminDeleteResellerProductRequest = async (requestId: string) => {
    requireAdmin();
    const path = `resellerProductRequests/${requestId}`;
    try {
      await deleteDoc(doc(db, 'resellerProductRequests', requestId));
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleAdminUpdateSellerProfile = async (
    sellerUid: string,
    updates: {
      ownerName: string;
      shopName: string;
      phone: string;
      city: string;
      category: string;
      status: 'active' | 'suspended';
      accessDays?: number;
      expiresAt?: string;
      packageTier?: ResellerPackageTier;
    }
  ) => {
    requireAdmin();
    const path = `sellers/${sellerUid}`;
    try {
      const payload: Record<string, unknown> = {
        ownerName: updates.ownerName.trim().slice(0, 100),
        shopName: updates.shopName.trim().slice(0, 120),
        phone: updates.phone.trim().slice(0, 30),
        city: updates.city.trim().slice(0, 80),
        category: updates.category.trim().slice(0, 80),
        status: updates.status,
        updatedAt: serverTimestamp(),
      };
      if (updates.packageTier) {
        payload.packageTier = updates.packageTier;
      }
      if (typeof updates.accessDays === 'number' && Number.isFinite(updates.accessDays) && updates.accessDays >= 1) {
        const clampedDays = Math.min(3650, Math.max(1, Math.round(updates.accessDays)));
        payload.accessDays = clampedDays;
        payload.expiresAt = updates.expiresAt
          ? updates.expiresAt.slice(0, 40)
          : new Date(Date.now() + clampedDays * 86400000).toISOString();
      } else if (updates.expiresAt) {
        payload.expiresAt = updates.expiresAt.slice(0, 40);
      }
      await updateDoc(doc(db, 'sellers', sellerUid), payload);
      await recordAuditLog(
        'রিসেলার প্রোফাইল আপডেট',
        'user',
        sellerUid,
        `${updates.shopName} (${updates.status}${payload.accessDays ? `, ${payload.accessDays}d` : ''})`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleUpdateOwnSellerProfile = async (updates: {
    ownerName: string;
    shopName: string;
    phone: string;
    city: string;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active' || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার অ্যাকাউন্ট থেকে প্রোফাইল এডিট করা যাবে।');
    }
    const cleanPhone = updates.phone.trim().slice(0, 30);
    const cleanOwner = updates.ownerName.trim().slice(0, 100);
    const cleanShop = updates.shopName.trim().slice(0, 120);
    const cleanCity = updates.city.trim().slice(0, 80);
    if (!cleanOwner || !cleanShop || cleanPhone.length < 6 || !cleanCity) {
      throw new Error('অনুগ্রহ করে নাম, শপের নাম, সঠিক মোবাইল নম্বর ও শহর পূরণ করুন।');
    }
    const path = `sellers/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'sellers', firebaseUser.uid), {
        ownerName: cleanOwner,
        shopName: cleanShop,
        phone: cleanPhone,
        city: cleanCity,
        updatedAt: serverTimestamp(),
      });
      setSellerProfile((prev) =>
        prev
          ? {
              ...prev,
              ownerName: cleanOwner,
              shopName: cleanShop,
              phone: cleanPhone,
              city: cleanCity,
            }
          : prev
      );
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Reseller Wallet Entries (Order Balance Top-up & Two-Way Earning <-> Order Balance Transfer)
  const handleCreateResellerWalletEntry = async (payload: {
    entryType: 'order_topup' | 'transfer_to_order' | 'transfer_to_earning';
    amount: number;
    provider?: 'bkash' | 'nagad' | 'rocket';
    senderNumber?: string;
    trxId?: string;
    note?: string;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active') {
      throw new Error('আপনার রিসেলার অ্যাকাউন্ট সক্রিয় নয়।');
    }
    const cleanAmount = Math.round(payload.amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount < 1) {
      throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
    }
    const isTransfer =
      payload.entryType === 'transfer_to_order' || payload.entryType === 'transfer_to_earning';
    if (isTransfer) {
      if (isModeratorSession || firebaseUser.uid !== sellerProfile.uid) {
        throw new Error('মডারেটর ওয়ালেট ব্যালেন্স ট্রান্সফার করতে পারবেন না।');
      }
      const [freshOrdersSnap, freshWithdrawSnap, freshWalletSnap] = await Promise.all([
        getDocs(query(collection(db, 'resellerOrders'), where('resellerUid', '==', sellerProfile.uid), limit(500))),
        getDocs(query(collection(db, 'resellerWithdrawals'), where('resellerUid', '==', sellerProfile.uid), limit(100))),
        getDocs(query(collection(db, 'resellerWalletEntries'), where('resellerUid', '==', sellerProfile.uid), limit(500))),
      ]);
      const freshOrders = freshOrdersSnap.docs.map((d) => d.data() as ResellerOrder);
      const freshWithdrawals = freshWithdrawSnap.docs.map((d) => d.data() as ResellerWithdrawal);
      const freshWalletEntries = freshWalletSnap.docs.map((d) => d.data() as ResellerWalletEntry);

      if (payload.entryType === 'transfer_to_order') {
        const totalDeliveredProfit = freshOrders
          .filter((o) => o.orderStatus === 'delivered')
          .reduce((s, o) => s + Number(o.profitAmount || 0), 0);
        const lockedWithdrawals = freshWithdrawals
          .filter((w) => w.status !== 'rejected')
          .reduce((s, w) => s + Number(w.amount || 0), 0);
        const transferredOut = freshWalletEntries
          .filter((e) => e.entryType === 'transfer_to_order' && e.status === 'approved')
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const transferredIn = freshWalletEntries
          .filter((e) => e.entryType === 'transfer_to_earning' && e.status === 'approved')
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const availableEarning = Math.max(
          0,
          Math.round(totalDeliveredProfit - lockedWithdrawals - transferredOut + transferredIn)
        );
        if (cleanAmount > availableEarning) {
          throw new Error('উপার্জন ব্যালেন্সে পর্যাপ্ত টাকা নেই।');
        }
      } else {
        const orderCredits = freshWalletEntries
          .filter(
            (e) =>
              e.status === 'approved' &&
              (e.entryType === 'order_topup' ||
                e.entryType === 'transfer_to_order' ||
                e.entryType === 'admin_credit')
          )
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const orderDebits = freshWalletEntries
          .filter(
            (e) =>
              e.status === 'approved' &&
              (e.entryType === 'admin_debit' || e.entryType === 'transfer_to_earning')
          )
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const spentOrderCharges = freshOrders
          .filter(
            (o) =>
              o.orderStatus !== 'cancelled' &&
              o.advancePaymentMethod === 'order_balance'
          )
          .reduce((s, o) => s + Number(o.advanceOrderCharge || 0), 0);
        const availableOrder = Math.max(0, Math.round(orderCredits - orderDebits - spentOrderCharges));
        if (cleanAmount > availableOrder) {
          throw new Error('অর্ডার ব্যালেন্সে পর্যাপ্ত টাকা নেই।');
        }
      }
    } else {
      const cleanSender = (payload.senderNumber || '').trim();
      const cleanTrx = (payload.trxId || '').trim();
      if (!payload.provider || cleanSender.length < 6 || cleanTrx.length < 4) {
        throw new Error('পেমেন্ট মাধ্যম, সেন্ডার নম্বর ও TrxID দিন।');
      }
    }

    const entryId = createCleanId('rwe');
    const path = `resellerWalletEntries/${entryId}`;
    try {
      await setDoc(doc(db, 'resellerWalletEntries', entryId), {
        resellerUid: sellerProfile.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        resellerName: sellerProfile.ownerName.slice(0, 100),
        ...(sellerProfile.phone ? { resellerPhone: sellerProfile.phone.slice(0, 30) } : {}),
        entryType: payload.entryType,
        amount: cleanAmount,
        ...(payload.provider ? { provider: payload.provider } : {}),
        ...(payload.senderNumber?.trim() ? { senderNumber: payload.senderNumber.trim().slice(0, 30) } : {}),
        ...(payload.trxId?.trim() ? { trxId: payload.trxId.trim().toUpperCase().slice(0, 60) } : {}),
        ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 300) } : {}),
        status: isTransfer ? 'approved' : 'pending',
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshMyResellerWalletEntries(sellerProfile.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  // Reseller Package Renewal & Upgrade Request
  const handleCreateResellerPackageRequest = async (payload: {
    targetTier: ResellerPackageTier;
    actionType: 'renew' | 'upgrade';
    amount: number;
    durationDays: number;
    provider: 'bkash' | 'nagad' | 'rocket';
    senderNumber: string;
    trxId: string;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active' || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার প্যাকেজ রিনিউ বা আপগ্রেড করতে পারবেন।');
    }
    const cleanSender = payload.senderNumber.trim();
    const cleanTrx = payload.trxId.trim().toUpperCase();
    if (cleanSender.length < 6 || cleanTrx.length < 4) {
      throw new Error('সঠিক পেমেন্ট নম্বর ও TrxID দিন।');
    }
    const reqId = createCleanId('rpk');
    const path = `resellerPackageRequests/${reqId}`;
    try {
      await setDoc(doc(db, 'resellerPackageRequests', reqId), {
        resellerUid: sellerProfile.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        resellerName: sellerProfile.ownerName.slice(0, 100),
        ...(sellerProfile.phone ? { resellerPhone: sellerProfile.phone.slice(0, 30) } : {}),
        targetTier: payload.targetTier,
        actionType: payload.actionType,
        amount: Math.max(1, Math.round(payload.amount)),
        durationDays: Math.min(3650, Math.max(1, Math.round(payload.durationDays))),
        provider: payload.provider,
        senderNumber: cleanSender.slice(0, 30),
        trxId: cleanTrx.slice(0, 60),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await refreshMyResellerPackageRequests(sellerProfile.uid);
      if (isAdmin) {
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      throw error;
    }
  };

  // Reseller Moderators (Max 2 per reseller, owner only)
  const handleAddResellerModerator = async (payload: {
    moderatorEmail: string;
    moderatorName: string;
    isActive?: boolean;
  }) => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active' || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার মডারেটর যোগ করতে পারবেন।');
    }
    const cleanEmail = payload.moderatorEmail.trim().toLowerCase().slice(0, 150);
    const cleanName = payload.moderatorName.trim().slice(0, 100);
    const activeState = payload.isActive !== false;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('সঠিক গুগল ইমেইল ঠিকানা লিখুন।');
    }
    if (!cleanName) {
      throw new Error('মডারেটরের নাম লিখুন।');
    }
    if (firebaseUser.email && cleanEmail === firebaseUser.email.toLowerCase()) {
      throw new Error('নিজের ইমেইল মডারেটর হিসেবে যোগ করা যাবে না।');
    }
    if (myResellerModerators.length >= 2) {
      throw new Error('সর্বোচ্চ ২ জন মডারেটর যোগ করা যাবে।');
    }
    if (myResellerModerators.some((m) => m.moderatorEmail.toLowerCase() === cleanEmail)) {
      throw new Error('এই ইমেইলটি ইতিমধ্যেই মডারেটর হিসেবে যোগ করা আছে।');
    }

    const modId = createCleanId('rmd');
    const nextEmails = Array.from(
      new Set([
        ...myResellerModerators.filter((m) => m.isActive).map((m) => m.moderatorEmail.toLowerCase()),
        ...(activeState ? [cleanEmail] : []),
      ])
    ).slice(0, 2);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'resellerModerators', modId), {
        resellerUid: firebaseUser.uid,
        resellerShopName: sellerProfile.shopName.slice(0, 120),
        moderatorEmail: cleanEmail,
        moderatorName: cleanName,
        isActive: activeState,
        addedByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'sellers', firebaseUser.uid), {
        moderatorEmails: nextEmails,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSellerProfile((prev) => (prev ? { ...prev, moderatorEmails: nextEmails } : prev));
      await refreshMyResellerModerators(firebaseUser.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `resellerModerators/${modId}`);
      throw error;
    }
  };

  const handleToggleResellerModerator = async (modId: string, isActive: boolean) => {
    if (!firebaseUser || !sellerProfile || isModeratorSession) return;
    const nextEmails = myResellerModerators
      .map((m) => (m.id === modId ? { ...m, isActive } : m))
      .filter((m) => m.isActive)
      .map((m) => m.moderatorEmail.toLowerCase())
      .slice(0, 2);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'resellerModerators', modId), {
        isActive,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'sellers', firebaseUser.uid), {
        moderatorEmails: nextEmails,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSellerProfile((prev) => (prev ? { ...prev, moderatorEmails: nextEmails } : prev));
      await refreshMyResellerModerators(firebaseUser.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `resellerModerators/${modId}`);
    }
  };

  const handleDeleteResellerModerator = async (modId: string) => {
    if (!firebaseUser || !sellerProfile || isModeratorSession) return;
    const nextEmails = myResellerModerators
      .filter((m) => m.id !== modId && m.isActive)
      .map((m) => m.moderatorEmail.toLowerCase())
      .slice(0, 2);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'resellerModerators', modId));
      batch.update(doc(db, 'sellers', firebaseUser.uid), {
        moderatorEmails: nextEmails,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSellerProfile((prev) => (prev ? { ...prev, moderatorEmails: nextEmails } : prev));
      await refreshMyResellerModerators(firebaseUser.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `resellerModerators/${modId}`);
    }
  };

  const handleRegenerateSellerApiKey = async (): Promise<string> => {
    if (!firebaseUser || !sellerProfile || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার API Key তৈরি করতে পারবেন।');
    }
    const newKey = `gb_live_${createCleanId('key').replace(/^key_/, '')}`.slice(0, 64);
    try {
      await updateDoc(doc(db, 'sellers', firebaseUser.uid), {
        apiKey: newKey,
        updatedAt: serverTimestamp(),
      });
      setSellerProfile((prev) => (prev ? { ...prev, apiKey: newKey } : prev));
      return newKey;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sellers/${firebaseUser.uid}`);
      throw error;
    }
  };

  const handleDeleteSellerApiKey = async (): Promise<void> => {
    if (!firebaseUser || !sellerProfile || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার API Key মুছতে পারবেন।');
    }
    try {
      await updateDoc(doc(db, 'sellers', firebaseUser.uid), {
        apiKey: deleteField(),
        updatedAt: serverTimestamp(),
      });
      setSellerProfile((prev) => (prev ? { ...prev, apiKey: undefined } : prev));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sellers/${firebaseUser.uid}`);
      throw error;
    }
  };

  const handleUpdateSellerApiSettings = async (updates: {
    apiDomains?: string[];
    apiAutoOrderPlace?: boolean;
    apiDeliveryChargePayer?: 'customer' | 'reseller';
  }): Promise<void> => {
    if (!firebaseUser || !sellerProfile || sellerProfile.status !== 'active' || isModeratorSession) {
      throw new Error('শুধুমাত্র মূল রিসেলার API সেটিংস পরিবর্তন করতে পারবেন।');
    }
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const localPatch: Partial<SellerProfile> = {};

    if (updates.apiDomains !== undefined) {
      const cleaned = Array.from(
        new Set(
          updates.apiDomains
            .map((d) =>
              d
                .trim()
                .toLowerCase()
                .replace(/^https?:\/\//, '')
                .replace(/^www\./, '')
                .split('/')[0]
                .replace(/:\d+$/, '')
                .trim()
            )
            .filter((d) => d.length >= 3 && d.length <= 120)
        )
      ).slice(0, 10);
      payload.apiDomains = cleaned;
      localPatch.apiDomains = cleaned;
    }
    if (updates.apiAutoOrderPlace !== undefined) {
      payload.apiAutoOrderPlace = Boolean(updates.apiAutoOrderPlace);
      localPatch.apiAutoOrderPlace = Boolean(updates.apiAutoOrderPlace);
    }
    if (updates.apiDeliveryChargePayer !== undefined) {
      const payer: 'customer' | 'reseller' =
        updates.apiDeliveryChargePayer === 'reseller' ? 'reseller' : 'customer';
      payload.apiDeliveryChargePayer = payer;
      localPatch.apiDeliveryChargePayer = payer;
    }

    try {
      await updateDoc(doc(db, 'sellers', firebaseUser.uid), payload);
      setSellerProfile((prev) => (prev ? { ...prev, ...localPatch } : prev));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sellers/${firebaseUser.uid}`);
      throw error;
    }
  };

  // Admin management of Reseller Wallet Top-ups & Package Upgrade/Renewal Requests
  const handleAdminUpdateResellerWalletEntry = async (
    entryId: string,
    updates: {
      status: 'pending' | 'approved' | 'rejected';
      adminNote?: string;
    }
  ) => {
    requireAdmin();
    try {
      await updateDoc(doc(db, 'resellerWalletEntries', entryId), {
        status: updates.status,
        adminNote: updates.adminNote?.trim() ? updates.adminNote.trim().slice(0, 300) : deleteField(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('রিসেলার ওয়ালেট টপ-আপ আপডেট', 'cash', entryId, `Status -> ${updates.status}`);
      await loadAdminData();
      if (sellerProfile?.status === 'active') {
        await refreshMyResellerWalletEntries(sellerProfile.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `resellerWalletEntries/${entryId}`);
      throw error;
    }
  };

  const handleAdminDeleteResellerWalletEntry = async (entryId: string) => {
    requireAdmin();
    try {
      await deleteDoc(doc(db, 'resellerWalletEntries', entryId));
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `resellerWalletEntries/${entryId}`);
    }
  };

  const handleAdminUpdateResellerPackageRequest = async (
    requestId: string,
    updates: {
      status: 'pending' | 'approved' | 'rejected';
      adminNote?: string;
    }
  ) => {
    requireAdmin();
    const targetReq = adminResellerPackageRequests.find((r) => r.id === requestId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'resellerPackageRequests', requestId), {
        status: updates.status,
        adminNote: updates.adminNote?.trim() ? updates.adminNote.trim().slice(0, 300) : deleteField(),
        updatedAt: serverTimestamp(),
      });

      if (targetReq && updates.status === 'approved' && targetReq.status !== 'approved') {
        const sRef = doc(db, 'sellers', targetReq.resellerUid);
        const sSnap = await getDoc(sRef).catch(() => null);
        if (sSnap && sSnap.exists()) {
          const sData = sSnap.data() as SellerProfile;
          const nowMs = Date.now();
          const currentExpMs = sData.expiresAt ? Date.parse(sData.expiresAt) : NaN;
          const remainingMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs - nowMs : 0;
          const addedMs = Math.max(1, targetReq.durationDays) * 86400000;
          const nextExpDate = new Date(nowMs + remainingMs + addedMs);
          const totalDays = Math.min(3650, Math.max(1, Math.ceil((remainingMs + addedMs) / 86400000)));
          batch.update(sRef, {
            packageTier: targetReq.targetTier,
            accessDays: totalDays,
            expiresAt: nextExpDate.toISOString().slice(0, 40),
            status: 'active',
            updatedAt: serverTimestamp(),
          });
          if (sellerProfile && sellerProfile.uid === targetReq.resellerUid) {
            setSellerProfile((prev) =>
              prev
                ? {
                    ...prev,
                    packageTier: targetReq.targetTier,
                    accessDays: totalDays,
                    expiresAt: nextExpDate.toISOString().slice(0, 40),
                  }
                : prev
            );
          }
        }
      }

      await batch.commit();
      await recordAuditLog(
        'রিসেলার প্যাকেজ রিকোয়েস্ট আপডেট',
        'user',
        requestId,
        `${targetReq?.targetTier || ''} -> ${updates.status}`
      );
      await loadAdminData();
      if (sellerProfile?.status === 'active' && !isModeratorSession) {
        await refreshMyResellerPackageRequests(sellerProfile.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `resellerPackageRequests/${requestId}`);
    }
  };

  const handleAdminDeleteResellerPackageRequest = async (requestId: string) => {
    requireAdmin();
    try {
      await deleteDoc(doc(db, 'resellerPackageRequests', requestId));
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `resellerPackageRequests/${requestId}`);
    }
  };

  const handleAdminDeleteOrder = async (orderId: string) => {
    requireAdmin();
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      await recordAuditLog('অর্ডার মুছে ফেলা', 'order', orderId, `Order ${orderId} deleted`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleBookOrderCourier = async (
    order: Order
  ): Promise<{ courierName: string; trackingId: string; mode: string }> => {
    requireAdmin();
    if (!firebaseUser) throw new Error('অ্যাডমিন লগইন প্রয়োজন।');
    const token = await firebaseUser.getIdToken();
    const res = await fetch('/api/admin/courier-book', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        codAmount: order.paymentStatus === 'unpaid' ? order.totalAmount : 0,
        courierProvider: adminConfig.courierProvider,
        note: order.adminNote,
        webhookUrl: adminConfig.webhookUrl,
      }),
    });
    const raw = await res.text();
    let data: {
      courierName?: string;
      courierTrackingId?: string;
      courierBookedAt?: string;
      liveApiBooked?: boolean;
      error?: string;
    } = {};
    try {
      data = JSON.parse(raw) as typeof data;
    } catch {
      throw new Error('কুরিয়ার সার্ভার থেকে সঠিক উত্তর পাওয়া যায়নি।');
    }
    if (!res.ok || !data.courierTrackingId || !data.courierName) {
      throw new Error(data.error || 'কুরিয়ার বুকিং সম্পন্ন করা যায়নি।');
    }

    const path = `orders/${order.id}`;
    try {
      const nextStatus =
        order.orderStatus === 'pending' || order.orderStatus === 'confirmed'
          ? 'shipped'
          : order.orderStatus;
      await updateDoc(doc(db, 'orders', order.id), {
        courierName: data.courierName.slice(0, 40),
        courierTrackingId: data.courierTrackingId.slice(0, 80),
        courierBookedAt: (data.courierBookedAt || new Date().toISOString()).slice(0, 40),
        orderStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      try {
        const trackId = buildTrackingDocId(order.orderNumber, order.customerPhone);
        const trackRef = doc(db, 'orderTracking', trackId);
        const trackSnap = await getDoc(trackRef);
        if (trackSnap.exists()) {
          await updateDoc(trackRef, {
            courierName: data.courierName.slice(0, 40),
            courierTrackingId: data.courierTrackingId.slice(0, 80),
            orderStatus: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking tracking sync
      }
      await recordAuditLog(
        'কুরিয়ার পার্সেল বুকিং',
        'order',
        order.id,
        `#${order.orderNumber} -> ${data.courierName} (${data.courierTrackingId})`
      );
      await loadAdminData();
      await loadMyOrders(firebaseUser.uid);
      return {
        courierName: data.courierName,
        trackingId: data.courierTrackingId,
        mode: data.liveApiBooked ? 'live' : 'generated',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleGrantOrderReward = async (
    order: Order
  ): Promise<{ cashReward: number; pointsEarned: number }> => {
    requireAdmin();
    if (!firebaseUser) throw new Error('অ্যাডমিন লগইন প্রয়োজন।');
    const alreadyRewarded =
      cashTransactions.some(
        (tx) => tx.type === 'wallet_credit' && tx.referenceId === order.id
      ) ||
      auditLogs.some(
        (l) =>
          l.targetType === 'order' &&
          l.targetId === order.id &&
          l.action === 'লয়্যালটি রিওয়ার্ড প্রদান'
      );
    if (alreadyRewarded) {
      throw new Error('এই অর্ডারের ক্যাশব্যাক রিওয়ার্ড আগেই দেওয়া হয়েছে।');
    }

    const userRef = doc(db, 'users', order.userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      throw new Error('এই ক্রেতার অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।');
    }

    const userData = userSnap.data() as Partial<UserProfile>;
    const productCashback = getOrderProductCashback(order.items || [], activeCatalog);
    const cashReward =
      productCashback > 0
        ? productCashback
        : calculateOrderLoyaltyReward(order.totalAmount || 0, storeSettings).cashReward;
    const nextCash = Math.round((Number(userData.cashBalance || 0) + cashReward) * 100) / 100;

    try {
      await updateDoc(userRef, {
        cashBalance: nextCash,
        updatedAt: serverTimestamp(),
      });
      if (cashReward > 0) {
        const txId = createCleanId('tx');
        await setDoc(doc(db, 'cashTransactions', txId), {
          type: 'wallet_credit',
          amount: cashReward,
          category: 'ক্রেতা ক্যাশব্যাক রিওয়ার্ড',
          note: `#${order.orderNumber} অর্ডারের ${cashReward}${storeSettings.currencySymbol} ওয়ালেট ক্যাশব্যাক রিওয়ার্ড`.slice(
            0,
            300
          ),
          referenceId: order.id,
          recordedByUid: firebaseUser.uid,
          recordedByEmail: (firebaseUser.email || '').slice(0, 150),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog(
        'লয়্যালটি রিওয়ার্ড প্রদান',
        'order',
        order.id,
        `#${order.orderNumber} -> +${cashReward} ক্যাশব্যাক`
      );
      if (order.userId === firebaseUser.uid) {
        setUserProfile((prev) =>
          prev ? { ...prev, cashBalance: nextCash } : prev
        );
      }
      await loadAdminData();
      return { cashReward, pointsEarned: 0 };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${order.userId}`);
    }
  };

  const handleAddCashTx = async (tx: {
    type: CashTxType;
    amount: number;
    category: string;
    note: string;
    referenceId: string;
  }) => {
    requireAdmin();
    if (!firebaseUser) return;
    const txId = createCleanId('tx');
    const path = `cashTransactions/${txId}`;
    try {
      await setDoc(doc(db, 'cashTransactions', txId), {
        ...tx,
        recordedByUid: firebaseUser.uid,
        recordedByEmail: (firebaseUser.email || '').slice(0, 150),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('ক্যাশ লেনদেন এন্ট্রি', 'cash', txId, `${tx.type}: ${tx.amount}`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleDeleteCashTx = async (txId: string) => {
    requireAdmin();
    const path = `cashTransactions/${txId}`;
    try {
      await deleteDoc(doc(db, 'cashTransactions', txId));
      await recordAuditLog('ক্যাশ এন্ট্রি মুছে ফেলা', 'cash', txId, `Cash tx ${txId} deleted`);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    requireAdmin();
    const path = 'storeSettings/public';
    const ALLOWED_KEYS = new Set([
      'storeName',
      'tagline',
      'announcement',
      'heroTitle',
      'heroSubtitle',
      'heroImageUrl',
      'logoUrl',
      'seoTitle',
      'seoDescription',
      'seoKeywords',
      'currencySymbol',
      'deliveryFee',
      'deliveryFeeInsideDhaka',
      'deliveryFeeOutsideDhaka',
      'freeDeliveryThreshold',
      'bkashNumber',
      'nagadNumber',
      'rocketNumber',
      'flashSaleTitle',
      'flashSaleEndsAt',
      'contactPhone',
      'contactEmail',
      'cashDrawerOpeningBalance',
      'loyaltyCashbackPercent',
      'loyaltyMinCashback',
      'loyaltyTakaPerPoint',
      'loyaltyPointValueTaka',
      'resellerPackagingCharge',
      'resellerWholesaleMinQty',
      'resellerMinWithdraw',
      'resellerTrendingTitle',
      'resellerTrendingSubtitle',
      'resellerTrendingEndsAt',
      'resellerCommunityTelegram',
      'resellerCommunityFacebook',
      'resellerGuideVideoUrl',
      'resellerGuideText',
      'resellerPackagePlansJson',
    ]);
    const cleanPayload: Record<string, unknown> = {};
    const merged: Record<string, unknown> = {
      ...DEFAULT_STORE_SETTINGS,
      ...storeSettings,
      ...nextSettings,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (ALLOWED_KEYS.has(k) && v !== undefined) {
        cleanPayload[k] = v;
      }
    }
    try {
      await setDoc(doc(db, 'storeSettings', 'public'), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
      setStoreSettings(cleanPayload as unknown as StoreSettings);
      await recordAuditLog(
        'স্টোর ও এসইও সেটিংস আপডেট',
        'settings',
        'public',
        String(cleanPayload.storeName || nextSettings.storeName)
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleSaveCoupon = async (coupon: Coupon) => {
    requireAdmin();
    const path = `coupons/${coupon.id}`;
    try {
      const ref = doc(db, 'coupons', coupon.id);
      const snap = await getDoc(ref);
      const { id: _id, ...fields } = coupon;
      if (snap.exists()) {
        await updateDoc(ref, {
          ...fields,
          createdAt: snap.data().createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog('কুপন আপডেট', 'coupon', coupon.id, coupon.code);
      } else {
        await setDoc(ref, {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog('নতুন কুপন তৈরি', 'coupon', coupon.id, coupon.code);
      }
      await loadPublicCatalog(true);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    requireAdmin();
    const path = `coupons/${couponId}`;
    try {
      await deleteDoc(doc(db, 'coupons', couponId));
      await recordAuditLog('কুপন মুছে ফেলা', 'coupon', couponId, `Coupon ${couponId} deleted`);
      await loadPublicCatalog(true);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleUpdateSupport = async (
    messageId: string,
    updates: { adminReply: string; status: SupportStatus }
  ) => {
    requireAdmin();
    const path = `supportMessages/${messageId}`;
    try {
      await updateDoc(doc(db, 'supportMessages', messageId), {
        adminReply: updates.adminReply.slice(0, 1200),
        status: updates.status,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('সাপোর্ট উত্তর/স্ট্যাটাস আপডেট', 'support', messageId, updates.status);
      await loadAdminData();
      if (firebaseUser) {
        await loadMyOrders(firebaseUser.uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteSupport = async (messageId: string) => {
    requireAdmin();
    const path = `supportMessages/${messageId}`;
    try {
      await deleteDoc(doc(db, 'supportMessages', messageId));
      await recordAuditLog('সাপোর্ট মেসেজ মুছে ফেলা', 'support', messageId, messageId);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveAdminSystemConfig = async (nextConfig: AdminSystemConfig) => {
    requireAdmin();
    const path = 'adminConfig/system';
    try {
      await setDoc(doc(db, 'adminConfig', 'system'), {
        ...nextConfig,
        updatedAt: serverTimestamp(),
      });
      setAdminConfig(nextConfig);
      await recordAuditLog(
        'সিস্টেম/ইন্টিগ্রেশন কনফিগ আপডেট',
        'security',
        'system',
        `Courier: ${nextConfig.courierProvider}, Branch: ${nextConfig.branchName}`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleSendNotification = async (payload: {
    title: string;
    message: string;
    type: NotificationType;
    linkTarget: NotificationLinkTarget;
  }) => {
    requireAdmin();
    if (!firebaseUser) return;
    const ntfId = createCleanId('ntf');
    const path = `notifications/${ntfId}`;
    try {
      await setDoc(doc(db, 'notifications', ntfId), {
        title: payload.title.trim().slice(0, 120),
        message: payload.message.trim().slice(0, 600),
        type: payload.type,
        linkTarget: payload.linkTarget,
        isActive: true,
        sentByUid: firebaseUser.uid,
        sentByEmail: (firebaseUser.email || '').slice(0, 150),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'সবাইকে নোটিফিকেশন পাঠানো হয়েছে',
        'notification',
        ntfId,
        `${payload.type}: ${payload.title.trim()}`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleToggleNotification = async (notificationId: string, isActive: boolean) => {
    requireAdmin();
    const path = `notifications/${notificationId}`;
    try {
      await updateDoc(doc(db, 'notifications', notificationId), {
        isActive,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        isActive ? 'নোটিফিকেশন চালু' : 'নোটিফিকেশন বন্ধ',
        'notification',
        notificationId,
        `isActive: ${String(isActive)}`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    requireAdmin();
    const path = `notifications/${notificationId}`;
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
      await recordAuditLog('নোটিফিকেশন মুছে ফেলা', 'notification', notificationId, notificationId);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveWhatsAppContact = async (payload: {
    id?: string;
    name: string;
    rawPhone: string;
    whatsappNumber: string;
    tag: WhatsAppContact['tag'];
    note: string;
  }) => {
    requireAdmin();
    if (!firebaseUser) return;
    const contactId = payload.id || createCleanId('wa');
    const path = `whatsappContacts/${contactId}`;
    const cleanName = payload.name.trim().slice(0, 100) || 'ক্রেতা';
    const cleanRaw = payload.rawPhone.trim().slice(0, 30) || payload.whatsappNumber;
    const cleanWa = payload.whatsappNumber.replace(/\D/g, '').slice(0, 15);
    const cleanNote = payload.note.trim().slice(0, 300);

    try {
      const ref = doc(db, 'whatsappContacts', contactId);
      if (payload.id) {
        await updateDoc(ref, {
          name: cleanName,
          rawPhone: cleanRaw,
          whatsappNumber: cleanWa,
          tag: payload.tag,
          note: cleanNote,
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog(
          'ক্রেতার WhatsApp নম্বর আপডেট',
          'whatsapp',
          contactId,
          `${cleanName} (+${cleanWa})`
        );
      } else {
        await setDoc(ref, {
          name: cleanName,
          rawPhone: cleanRaw,
          whatsappNumber: cleanWa,
          tag: payload.tag,
          note: cleanNote,
          lastNotifiedText: '',
          addedByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await recordAuditLog(
          'নতুন ক্রেতার WhatsApp নম্বর যোগ',
          'whatsapp',
          contactId,
          `${cleanName} (+${cleanWa})`
        );
      }
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleImportWhatsAppContacts = async (
    items: Array<{
      name: string;
      rawPhone: string;
      whatsappNumber: string;
      tag: WhatsAppContact['tag'];
      note: string;
    }>
  ) => {
    requireAdmin();
    if (!firebaseUser || items.length === 0) return;
    try {
      const existingNums = new Set(whatsappContacts.map((c) => c.whatsappNumber));
      let addedCount = 0;

      for (const item of items) {
        const cleanWa = item.whatsappNumber.replace(/\D/g, '').slice(0, 15);
        if (!/^\d{8,15}$/.test(cleanWa) || existingNums.has(cleanWa)) continue;
        existingNums.add(cleanWa);

        const contactId = createCleanId('wa');
        await setDoc(doc(db, 'whatsappContacts', contactId), {
          name: item.name.trim().slice(0, 100) || 'ক্রেতা',
          rawPhone: (item.rawPhone || cleanWa).trim().slice(0, 30),
          whatsappNumber: cleanWa,
          tag: item.tag,
          note: item.note.trim().slice(0, 300),
          lastNotifiedText: '',
          addedByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedCount++;
      }

      if (addedCount > 0) {
        await recordAuditLog(
          'ক্রেতার WhatsApp নম্বর ইমপোর্ট',
          'whatsapp',
          'import_batch',
          `${addedCount}টি নতুন WhatsApp নম্বর ডিরেক্টরিতে যোগ হয়েছে`
        );
        await loadAdminData();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'whatsappContacts/import');
    }
  };

  const handleMarkWhatsAppNotified = async (contactIds: string[], label?: string) => {
    requireAdmin();
    if (!firebaseUser || contactIds.length === 0) return;
    const stamp = new Date().toLocaleDateString('bn-BD');
    const summary = `${(label || 'WhatsApp নোটিফিকেশন').trim()} · ${stamp}`.slice(0, 60);
    try {
      for (const id of contactIds) {
        await updateDoc(doc(db, 'whatsappContacts', id), {
          lastNotifiedText: summary,
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog(
        'WhatsApp নোটিফিকেশন পাঠানো হয়েছে',
        'whatsapp',
        contactIds.length === 1 ? contactIds[0] : 'bulk_send',
        `${contactIds.length} জন ক্রেতাকে পাঠানো হয়েছে`
      );
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'whatsappContacts/notify');
    }
  };

  const handleDeleteWhatsAppContact = async (contactId: string) => {
    requireAdmin();
    const path = `whatsappContacts/${contactId}`;
    try {
      await deleteDoc(doc(db, 'whatsappContacts', contactId));
      await recordAuditLog('WhatsApp নম্বর মুছে ফেলা', 'whatsapp', contactId, contactId);
      await loadAdminData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleResetAllBusinessData = async (): Promise<{
    deletedCount: number;
    failedCollections: string[];
  }> => {
    requireAdmin();
    if (!firebaseUser) return { deletedCount: 0, failedCollections: [] };

    let deletedCount = 0;
    const failedCollections: string[] = [];

    const deleteRefsInBatches = async (refs: Array<ReturnType<typeof doc>>) => {
      const CHUNK = 400;
      for (let i = 0; i < refs.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = refs.slice(i, i + CHUNK);
        for (const r of slice) {
          batch.delete(r);
        }
        await batch.commit();
        deletedCount += slice.length;
      }
    };

    const collectionNames = [
      'orders',
      'orderTracking',
      'cashTransactions',
      'coupons',
      'supportMessages',
      'notifications',
      'whatsappContacts',
      'productReviews',
      'restockAlerts',
      'sellerApplications',
      'sellers',
      'sellerStatus',
      'resellerOrders',
      'resellerWithdrawals',
      'resellerProductRequests',
      'resellerWalletEntries',
      'resellerPackageRequests',
      'resellerModerators',
    ] as const;

    for (const colName of collectionNames) {
      try {
        const snap = await getDocs(collection(db, colName));
        if (!snap.empty) {
          await deleteRefsInBatches(snap.docs.map((d) => d.ref));
        }
      } catch (err) {
        console.warn(`Failed clearing ${colName}:`, err);
        failedCollections.push(colName);
      }
    }

    try {
      const adminsSnap = await getDocs(collection(db, 'admins'));
      const adminUidSet = new Set<string>([firebaseUser.uid]);
      for (const d of adminsSnap.docs) {
        adminUidSet.add(d.id);
      }

      const usersSnap = await getDocs(collection(db, 'users'));
      const userRefsToDelete: Array<ReturnType<typeof doc>> = [];
      for (const d of usersSnap.docs) {
        const data = d.data() as Partial<UserProfile>;
        if (adminUidSet.has(d.id) || data.email === PRIMARY_ADMIN_EMAIL) {
          await updateDoc(d.ref, {
            cashBalance: 0,
            loyaltyPoints: 0,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        } else {
          userRefsToDelete.push(d.ref);
        }
      }
      if (userRefsToDelete.length > 0) {
        await deleteRefsInBatches(userRefsToDelete);
      }
    } catch (err) {
      console.warn('Failed clearing users:', err);
      failedCollections.push('users');
    }

    // Reset only cash drawer opening balance while keeping store settings & products intact
    await updateDoc(doc(db, 'storeSettings', 'public'), {
      cashDrawerOpeningBalance: 0,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
    setStoreSettings((prev) => ({ ...prev, cashDrawerOpeningBalance: 0 }));

    // Clear stale browser caches (keep language preference & product translation cache)
    try {
      window.localStorage.removeItem('gb_recent_guest_orders');
      window.localStorage.removeItem('gb_read_notifications');
      window.localStorage.removeItem('gb_wishlist_ids');
      window.localStorage.removeItem('gb_recently_viewed_ids');
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith('reseller_requests_')) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors
    }

    // Clear local state for all wiped collections (products remain untouched!)
    setCart([]);
    setMyOrders([]);
    setMySupportMessages([]);
    setActiveCoupons([]);
    setStoreNotifications([]);
    setAdminNotifications([]);
    setWhatsappContacts([]);
    setProductReviews([]);
    setRestockAlerts([]);
    setSellerApplications([]);
    setMySellerApplications([]);
    setSellerProfile(null);
    setAdminSellers([]);
    setAdminResellerOrders([]);
    setMyResellerOrders([]);
    setAdminResellerWithdrawals([]);
    setMyResellerWithdrawals([]);
    setAdminResellerProductRequests([]);
    setMyResellerProductRequests([]);
    setAdminResellerWalletEntries([]);
    setMyResellerWalletEntries([]);
    setAdminResellerPackageRequests([]);
    setMyResellerPackageRequests([]);
    setMyResellerModerators([]);
    setUserProfile((prev) => (prev ? { ...prev, cashBalance: 0, loyaltyPoints: 0 } : prev));

    await recordAuditLog(
      'প্রোডাক্ট ছাড়া সব ডেটা রিসেট',
      'security',
      'reset_except_products',
      `মোট ${deletedCount}টি রেকর্ড মুছে ফেলা হয়েছে। শুধু প্রোডাক্ট, সেটিংস ও অ্যাডমিন অ্যাকাউন্ট রাখা হয়েছে।`
    ).catch(() => undefined);

    await loadPublicCatalog(true);
    await loadMyOrders(firebaseUser.uid);
    await loadAdminData();

    return { deletedCount, failedCollections };
  };

  const handleExecuteSalesmanActions = useCallback(
    async (actions: SalesmanAction[]): Promise<string[]> => {
      const labels: string[] = [];
      const activeList = activeCatalog.filter((p) => p.isActive);
      let workingCart = [...cart];

      for (const action of actions) {
        switch (action.type) {
          case 'filter_category': {
            const requested = (action.category || 'All').trim();
            const match = activeList.find(
              (p) => p.category.toLowerCase() === requested.toLowerCase()
            );
            const targetCat =
              requested.toLowerCase() === 'all' || requested === 'সবগুলো'
                ? 'All'
                : match?.category || requested;
            setSelectedCategory(targetCat);
            setSearchQuery('');
            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            labels.push(`বিভাগ: ${targetCat === 'All' ? 'সবগুলো' : targetCat}`);
            break;
          }
          case 'search_products': {
            const q = (action.query || '').trim();
            setSelectedCategory('All');
            setSearchQuery(q);
            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            if (q) labels.push(`অনুসন্ধান: ${q}`);
            break;
          }
          case 'open_product': {
            const prod = activeList.find((p) => p.id === action.productId);
            if (prod) {
              setDetailProduct(prod);
              labels.push(`বিস্তারিত খোলা হয়েছে: ${prod.title}`);
            }
            break;
          }
          case 'open_media': {
            const prod = activeList.find((p) => p.id === action.productId);
            if (prod) {
              const tab = action.mediaTab === 'video' ? 'video' : 'photos';
              setMediaTarget({ product: prod, tab });
              labels.push(
                `${tab === 'video' ? 'ভিডিও' : 'ছবি'} খোলা হয়েছে: ${prod.title}`
              );
            }
            break;
          }
          case 'add_to_cart': {
            const prod = activeList.find((p) => p.id === action.productId);
            if (prod && prod.status !== 'out_of_stock' && prod.stock > 0) {
              const qty = Math.min(Math.max(1, action.quantity ?? 1), prod.stock);
              const existing = workingCart.find((i) => i.product.id === prod.id);
              workingCart = existing
                ? workingCart.map((i) =>
                    i.product.id === prod.id
                      ? { ...i, quantity: Math.min(prod.stock, i.quantity + qty) }
                      : i
                  )
                : [...workingCart, { product: prod, quantity: qty }];
              setCart(workingCart);
              labels.push(`ব্যাগে যোগ হয়েছে: ${qty}টি ${prod.title}`);
            }
            break;
          }
          case 'remove_from_cart': {
            if (action.productId) {
              const removed = activeList.find((p) => p.id === action.productId);
              workingCart = workingCart.filter((i) => i.product.id !== action.productId);
              setCart(workingCart);
              if (removed) labels.push(`সরিয়ে ফেলা হয়েছে: ${removed.title}`);
            }
            break;
          }
          case 'update_cart_qty': {
            const prod = activeList.find((p) => p.id === action.productId);
            if (prod && typeof action.quantity === 'number') {
              if (action.quantity <= 0) {
                workingCart = workingCart.filter((i) => i.product.id !== prod.id);
                setCart(workingCart);
                labels.push(`সরিয়ে ফেলা হয়েছে: ${prod.title}`);
              } else {
                const nextQty = Math.min(prod.stock, Math.max(1, action.quantity));
                workingCart = workingCart.map((i) =>
                  i.product.id === prod.id ? { ...i, quantity: nextQty } : i
                );
                setCart(workingCart);
                labels.push(`পরিমাণ আপডেট: ${prod.title} (${nextQty}টি)`);
              }
            }
            break;
          }
          case 'confirm_order': {
            if (!firebaseUser) {
              setCartOpen(true);
              labels.push('অর্ডার নিশ্চিত করতে আগে লগইন করুন');
              break;
            }
            if (action.productId) {
              const prod = activeList.find((p) => p.id === action.productId);
              if (prod && prod.status !== 'out_of_stock' && prod.stock > 0) {
                const qty = Math.min(Math.max(1, action.quantity ?? 1), prod.stock);
                const exists = workingCart.some((i) => i.product.id === prod.id);
                if (!exists) {
                  workingCart = [...workingCart, { product: prod, quantity: qty }];
                  setCart(workingCart);
                }
              }
            }
            if (workingCart.length === 0) {
              labels.push('অর্ডার করার জন্য অন্তত একটি পণ্য নির্বাচন করুন');
              break;
            }
            const name = (
              action.customerName ||
              userProfile?.displayName ||
              firebaseUser.displayName ||
              'ক্রেতা'
            ).trim();
            const phone = (action.customerPhone || userProfile?.phone || '').trim();
            const address = (action.shippingAddress || userProfile?.address || '').trim();
            if (name.length < 1 || phone.length < 3 || address.length < 3) {
              setCartOpen(true);
              labels.push('অর্ডার নিশ্চিত করতে পূর্ণ নাম, মোবাইল নম্বর ও ঠিকানা প্রয়োজন');
              break;
            }
            const method: PaymentMethod =
              action.paymentMethod === 'cash_counter' || action.paymentMethod === 'mobile_banking'
                ? action.paymentMethod
                : 'cod';
            try {
              const orderNumber = await handlePlaceOrder({
                customerName: name,
                customerPhone: phone,
                shippingAddress: address,
                paymentMethod: method,
                itemsOverride: workingCart,
              });
              workingCart = [];
              labels.push(`অর্ডার নিশ্চিত হয়েছে: #${orderNumber}`);
            } catch (err) {
              labels.push(
                err instanceof Error ? err.message : 'অর্ডার নিশ্চিত করা যায়নি'
              );
            }
            break;
          }
          case 'open_cart': {
            setCartOpen(true);
            labels.push('শপিং ব্যাগ খোলা হয়েছে');
            break;
          }
          case 'open_account': {
            if (firebaseUser) {
              setAccountOpen(true);
              labels.push('অ্যাকাউন্ট ও অর্ডার খোলা হয়েছে');
            } else {
              void handleSignIn();
              labels.push('লগইন অপশন খোলা হয়েছে');
            }
            break;
          }
          case 'compare_products': {
            const ids = Array.isArray(action.productIds)
              ? action.productIds
                  .filter((id) => activeList.some((p) => p.id === id))
                  .slice(0, 3)
              : [];
            if (ids.length > 0) {
              setCompareProductIds(ids);
              setCompareOpen(true);
              labels.push(`${ids.length}টি পণ্যের তুলনা খোলা হয়েছে`);
            }
            break;
          }
          case 'apply_bargain': {
            const prod = activeList.find((p) => p.id === action.productId);
            if (
              prod &&
              typeof prod.minBargainPrice === 'number' &&
              prod.minBargainPrice > 0 &&
              prod.minBargainPrice < prod.price &&
              typeof action.negotiatedPrice === 'number'
            ) {
              const clampedPrice = Math.max(
                Math.ceil(prod.minBargainPrice),
                Math.min(prod.price, Math.round(action.negotiatedPrice))
              );
              setBargainPrices((prev) => ({ ...prev, [prod.id]: clampedPrice }));
              const alreadyInCart = workingCart.some((i) => i.product.id === prod.id);
              if (!alreadyInCart && prod.status !== 'out_of_stock' && prod.stock > 0) {
                workingCart = [...workingCart, { product: prod, quantity: 1 }];
                setCart(workingCart);
              }
              labels.push(
                `বিশেষ বার্গেইন ডিল: ${prod.title} (${clampedPrice}${storeSettings.currencySymbol})`
              );
            }
            break;
          }
          case 'scroll_to_section': {
            if (action.sectionId) {
              document.getElementById(action.sectionId)?.scrollIntoView({ behavior: 'smooth' });
            }
            break;
          }
        }
      }
      return labels;
    },
    [activeCatalog, cart, firebaseUser, handlePlaceOrder, userProfile]
  );

  const markNotificationsRead = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setReadNotificationIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids])).slice(-80);
      try {
        localStorage.setItem('gb_read_notifications', JSON.stringify(merged));
      } catch {
        // Ignore storage errors
      }
      return merged;
    });
  }, []);

  const unreadNotifications = useMemo(
    () => storeNotifications.filter((n) => !readNotificationIds.includes(n.id)),
    [storeNotifications, readNotificationIds]
  );

  const handleNotificationTargetClick = (ntf: StoreNotification) => {
    markNotificationsRead([ntf.id]);
    setNotificationsOpen(false);
    switch (ntf.linkTarget) {
      case 'catalog':
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'media-hub':
        document.getElementById('media-hub')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'cart':
        setCartOpen(true);
        break;
      case 'account':
        if (firebaseUser) {
          setAccountOpen(true);
        } else {
          void handleSignIn();
        }
        break;
      default:
        break;
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => {
    const matchedColor = item.selectedColor
      ? item.product.colors?.find((c) => c.name === item.selectedColor)
      : undefined;
    const priceInfo = getEffectiveProductPrice(item.product, matchedColor);
    const bp = bargainPrices[item.product.id];
    const unitPrice =
      typeof bp === 'number' && bp > 0 && bp < priceInfo.effectivePrice
        ? bp
        : priceInfo.effectivePrice;
    return sum + unitPrice * item.quantity;
  }, 0);

  const headerCategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of activeCatalog) {
      if (!p.isActive || !p.category) continue;
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeCatalog]);

  const headerCategories = useMemo(
    () => headerCategoryCounts.map(([cat]) => cat),
    [headerCategoryCounts]
  );

  if (viewMode === 'seller' && sellerProfile?.status === 'active') {
    return (
      <SellerPanel
        seller={sellerProfile}
        isModerator={isModeratorSession}
        activeModerator={activeModerator}
        products={activeCatalog}
        resellerOrders={myResellerOrders}
        withdrawals={myResellerWithdrawals}
        productRequests={myResellerProductRequests}
        walletEntries={myResellerWalletEntries}
        packageRequests={myResellerPackageRequests}
        moderators={myResellerModerators}
        notifications={storeNotifications}
        settings={storeSettings}
        categories={headerCategories}
        onExit={() => {
          setViewMode('store');
          void loadPublicCatalog(isAdmin);
        }}
        onSignOut={handleSignOut}
        onCreateResellerOrder={handleCreateResellerOrder}
        onCancelResellerOrder={handleCancelResellerOrder}
        onCreateWithdrawal={handleCreateResellerWithdrawal}
        onCreateProductRequest={handleCreateResellerProductRequest}
        onUpdateOwnProfile={handleUpdateOwnSellerProfile}
        onCreateWalletEntry={handleCreateResellerWalletEntry}
        onCreatePackageRequest={handleCreateResellerPackageRequest}
        onAddModerator={handleAddResellerModerator}
        onToggleModerator={handleToggleResellerModerator}
        onDeleteModerator={handleDeleteResellerModerator}
        onRegenerateApiKey={handleRegenerateSellerApiKey}
        onDeleteApiKey={handleDeleteSellerApiKey}
        onUpdateApiSettings={handleUpdateSellerApiSettings}
      />
    );
  }

  if (viewMode === 'admin' && isAdmin && userProfile) {
    return (
      <AdminPanel
        products={activeCatalog}
        users={allUsers}
        orders={allOrders}
        cashTransactions={cashTransactions}
        coupons={allCoupons}
        supportMessages={allSupportMessages}
        notifications={adminNotifications}
        whatsappContacts={whatsappContacts}
        auditLogs={auditLogs}
        productReviews={productReviews}
        restockAlerts={restockAlerts}
        sellerApplications={sellerApplications}
        resellers={adminSellers}
        resellerOrders={adminResellerOrders}
        resellerWithdrawals={adminResellerWithdrawals}
        resellerProductRequests={adminResellerProductRequests}
        resellerWalletEntries={adminResellerWalletEntries}
        resellerPackageRequests={adminResellerPackageRequests}
        settings={storeSettings}
        systemConfig={adminConfig}
        currentAdmin={userProfile}
        onExitAdmin={() => {
          setViewMode('store');
          void loadPublicCatalog(isAdmin);
        }}
        onSignOut={handleSignOut}
        onSaveProduct={handleSaveProduct}
        onUpdateProductPrice={handleUpdateProductPrice}
        onDeleteProduct={handleDeleteProduct}
        onSyncSupplierProducts={handleSyncSupplierProducts}
        onCheckSupplierOrderStatus={handleCheckSupplierOrderStatus}
        onUpdateUser={handleAdminUpdateUser}
        onUpdateOrder={handleAdminUpdateOrder}
        onDeleteOrder={handleAdminDeleteOrder}
        onAddCashTx={handleAddCashTx}
        onDeleteCashTx={handleDeleteCashTx}
        onSaveSettings={handleSaveSettings}
        onSaveCoupon={handleSaveCoupon}
        onDeleteCoupon={handleDeleteCoupon}
        onUpdateSupport={handleUpdateSupport}
        onDeleteSupport={handleDeleteSupport}
        onSaveSystemConfig={handleSaveAdminSystemConfig}
        onSendNotification={handleSendNotification}
        onToggleNotification={handleToggleNotification}
        onDeleteNotification={handleDeleteNotification}
        onSaveWhatsAppContact={handleSaveWhatsAppContact}
        onImportWhatsAppContacts={handleImportWhatsAppContacts}
        onMarkWhatsAppNotified={handleMarkWhatsAppNotified}
        onDeleteWhatsAppContact={handleDeleteWhatsAppContact}
        onBookOrderCourier={handleBookOrderCourier}
        onGrantOrderReward={handleGrantOrderReward}
        onUpdateProductReview={handleAdminUpdateProductReview}
        onDeleteProductReview={handleAdminDeleteProductReview}
        onDeleteRestockAlert={handleAdminDeleteRestockAlert}
        onUpdateSellerApplicationStatus={handleAdminUpdateSellerApplicationStatus}
        onDeleteSellerApplication={handleAdminDeleteSellerApplication}
        onUpdateResellerOrder={handleAdminUpdateResellerOrder}
        onDeleteResellerOrder={handleAdminDeleteResellerOrder}
        onUpdateResellerWithdrawal={handleAdminUpdateResellerWithdrawal}
        onDeleteResellerWithdrawal={handleAdminDeleteResellerWithdrawal}
        onUpdateResellerProductRequest={handleAdminUpdateResellerProductRequest}
        onDeleteResellerProductRequest={handleAdminDeleteResellerProductRequest}
        onUpdateResellerWalletEntry={handleAdminUpdateResellerWalletEntry}
        onDeleteResellerWalletEntry={handleAdminDeleteResellerWalletEntry}
        onUpdateResellerPackageRequest={handleAdminUpdateResellerPackageRequest}
        onDeleteResellerPackageRequest={handleAdminDeleteResellerPackageRequest}
        onUpdateSellerProfile={handleAdminUpdateSellerProfile}
        onResetAllBusinessData={handleResetAllBusinessData}
      />
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8F2E4] text-[#0B1623] flex flex-col">
      {/* 3-Tier Header (compact on mobile, sticky on md+) */}
      <header className="md:sticky md:top-0 z-40 shadow-xs">
        {/* Tier 1: Slim Dark Navy Utility Bar (desktop only for contact & admin access) */}
        {(storeSettings.contactPhone || isAdmin) && (
          <div className="hidden sm:block bg-[#0B1623] text-[#E2E8F0] text-xs">
            <div className="max-w-7xl mx-auto px-6 lg:px-8 h-9 flex items-center justify-end gap-4">
              {storeSettings.contactPhone && (
                <a
                  href={`tel:${storeSettings.contactPhone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-white hover:text-[#FACC15] transition-colors whitespace-nowrap"
                >
                  <Phone className="w-3 h-3" />
                  {storeSettings.contactPhone}
                </a>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    void loadAdminData();
                    setViewMode('admin');
                  }}
                  className="inline-flex items-center px-2.5 py-0.5 rounded border border-[#FACC15]/50 text-[#FACC15] hover:bg-[#FACC15] hover:text-[#0B1623] font-semibold transition-colors whitespace-nowrap"
                >
                  অ্যাডমিন প্যানেল
                </button>
              )}
            </div>
          </div>
        )}

        {/* Tier 2: Main Brand + Search Bar + Account & Cart Total */}
        <div className="bg-[#FFFDF7] border-b border-[#EADFC9]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap md:flex-nowrap items-center justify-between gap-3 md:gap-6">
            {/* Brand */}
            <a
              href="#"
              className="inline-flex items-center gap-2.5 text-lg sm:text-xl font-extrabold tracking-tight text-[#0B1623] whitespace-nowrap shrink-0"
            >
              {storeSettings.logoUrl && resolveDisplayImageUrl(storeSettings.logoUrl) && (
                <img
                  src={resolveDisplayImageUrl(storeSettings.logoUrl) || ''}
                  alt={storeSettings.storeName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-8 h-8 rounded-lg object-cover border border-[#EADFC9]"
                />
              )}
              <span>{storeSettings.storeName}</span>
            </a>

            {/* Prominent Search Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="order-3 md:order-2 w-full md:flex-1 md:max-w-2xl flex items-stretch border-2 border-[#0B1623] rounded-xl overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#FF6F00]/25"
            >
              <div className="flex-1 flex items-center gap-2 px-3">
                <Search className="w-4 h-4 text-[#64748B] shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={st('গ্যাজেট, ব্র্যান্ড বা পণ্যের নাম লিখুন...', 'Search gadgets, brands or products...')}
                  aria-label={st('পণ্য অনুসন্ধান করুন', 'Search products')}
                  className="w-full py-2 text-base md:text-sm text-[#0B1623] placeholder:text-[#64748B] focus:outline-none bg-transparent"
                />
              </div>
              <button
                type="submit"
                className="px-4 sm:px-5 py-2 bg-[#0B1623] text-white text-xs sm:text-sm font-semibold hover:bg-[#16273B] transition-colors shrink-0"
              >
                {st('খুঁজুন', 'Search')}
              </button>
            </form>

            {/* Right Controls */}
            <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label="নোটিফিকেশন দেখুন"
                className="relative w-9 h-9 flex items-center justify-center border border-[#EADFC9] bg-white rounded-lg text-[#0B1623] hover:bg-[#FBF6EB] transition-colors shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6F00] text-[10px] font-mono font-bold text-[#0B1623] flex items-center justify-center shadow-xs">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {/* Shop Language Toggle (বাংলা / EN) */}
              <div
                role="group"
                aria-label="Language"
                className="inline-flex items-center p-0.5 rounded-lg border border-[#EADFC9] bg-[#FBF6EB] shrink-0"
              >
                <button
                  type="button"
                  onClick={() => handleSetShopLang('en')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    isShopEn
                      ? 'bg-[#0B1623] text-white'
                      : 'text-[#475569] hover:text-[#0B1623]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleSetShopLang('bn')}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                    !isShopEn
                      ? 'bg-[#0B1623] text-white'
                      : 'text-[#475569] hover:text-[#0B1623]'
                  }`}
                >
                  বাংলা
                </button>
              </div>

              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1623] hover:bg-[#FBF6EB] rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserIcon className="w-4 h-4" />
                  {st('অ্যাকাউন্ট', 'Account')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1623] hover:bg-[#FBF6EB] rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserIcon className="w-4 h-4" />
                  {st('লগইন', 'Sign In')}
                </button>
              )}

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label={`শপিং ব্যাগ (${cartCount}টি পণ্য)`}
                className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold bg-[#0B1623] text-white rounded-xl hover:bg-[#16273B] transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="font-mono tabular-nums">
                  {formatMoney(cartSubtotal, storeSettings.currencySymbol)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-label="নেভিগেশন মেনু"
                className="md:hidden w-9 h-9 flex items-center justify-center border border-[#EADFC9] bg-white rounded-lg text-[#0B1623] hover:bg-[#FBF6EB]"
              >
                {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Tier 3: Quick Strip + Become a Seller */}
        <div className="bg-[#FFFDF7] border-b border-[#EADFC9]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setOffersOnly((v) => !v);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  offersOnly
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#0B1623] text-white hover:bg-[#16273B]'
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-[#FACC15]" />
                {st('অফার', 'Offers')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setOffersOnly(false);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === 'All' && !offersOnly
                    ? 'bg-[#FACC15] text-[#0B1623]'
                    : 'bg-[#FEF08A] text-[#0B1623] hover:bg-[#FACC15]'
                }`}
              >
                {st('সব পণ্য', 'All Products')}
              </button>

              <button
                type="button"
                onClick={() =>
                  sellerProfile?.status === 'active'
                    ? setViewMode('seller')
                    : setSellerModalOpen(true)
                }
                className={`md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                  sellerProfile?.status === 'active'
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'border-[#0B1623]/25 bg-[#FFFDF7] text-[#0B1623] hover:bg-[#0B1623] hover:text-white'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                {sellerProfile?.status === 'active'
                  ? st('রিসেলার ড্যাশবোর্ড', 'Reseller Dashboard')
                  : st('রিসেলার হোন', 'Become Reseller')}
              </button>
            </div>

            <div className="hidden md:flex items-center gap-4 text-xs font-semibold text-[#334155] shrink-0">
              <a
                href="#media-hub"
                className="hover:text-[#0B1623] transition-colors whitespace-nowrap"
              >
                {st('ছবি ও ভিডিও', 'Photos & Videos')}
              </a>
              <button
                type="button"
                onClick={() =>
                  sellerProfile?.status === 'active'
                    ? setViewMode('seller')
                    : setSellerModalOpen(true)
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${
                  sellerProfile?.status === 'active'
                    ? 'bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800'
                    : 'border-[#0B1623]/20 bg-[#FFFDF7] text-[#0B1623] hover:bg-[#0B1623] hover:text-white'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                {sellerProfile?.status === 'active'
                  ? st('রিসেলার ড্যাশবোর্ড', 'Reseller Dashboard')
                  : st('রিসেলার হোন', 'Become Reseller')}
              </button>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1 text-[#574F6E] hover:text-red-600 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {st('লগআউট', 'Logout')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Device-Friendly Menu */}
        {mobileNavOpen && (
          <div className="md:hidden border-b border-[#EADFC9] bg-[#FFFDF7] px-4 py-3 flex flex-col gap-1">
            <a
              href="#catalog"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 text-sm font-medium text-[#1E2D3D] hover:text-[#0B1623]"
            >
              {st('ক্যাটালগ', 'Catalog')}
            </a>
            <a
              href="#media-hub"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 text-sm font-medium text-[#1E2D3D] hover:text-[#0B1623]"
            >
              {st('ছবি ও ভিডিও', 'Photos & Videos')}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                handleOpenTracking();
              }}
              className="py-2.5 px-2 text-left text-sm font-medium text-[#1E2D3D] hover:text-[#0B1623]"
            >
              {st('অর্ডার ট্র্যাক করুন', 'Track Order')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setSellerModalOpen(true);
              }}
              className="py-2.5 px-2 text-left text-sm font-semibold text-[#0B1623] inline-flex items-center gap-2"
            >
              <Store className="w-4 h-4" />
              {st('রিসেলার হোন', 'Become Reseller')}
            </button>
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setAccountOpen(true);
                }}
                className="py-2.5 px-2 text-left text-sm font-medium text-[#1E2D3D] hover:text-[#0B1623]"
              >
                {st('অ্যাকাউন্ট ও অর্ডার', 'Account & Orders')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void handleSignIn();
                }}
                className="py-2.5 px-2 text-left text-sm font-medium text-[#1E2D3D] hover:text-[#0B1623]"
              >
                {st('গুগল দিয়ে লগইন করুন', 'Sign in with Google')}
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  void loadAdminData();
                  setViewMode('admin');
                }}
                className="py-2.5 px-2 text-left text-sm font-semibold text-[#FF6F00]"
              >
                {st('অ্যাডমিন প্যানেল', 'Admin Panel')}
              </button>
            )}
            {firebaseUser && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="py-2.5 px-2 text-left text-sm font-medium text-red-600 inline-flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                {st('লগআউট', 'Logout')}
              </button>
            )}
          </div>
        )}
      </header>

      {/* Live Unread Broadcast Notification Bar */}
      {unreadNotifications.length > 0 && !notificationsOpen && (
        <div className="bg-[#0B1623] text-white border-b border-[#16273B]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className="flex items-center gap-2.5 text-left min-w-0 flex-1 hover:opacity-95"
            >
              <Bell className="w-4 h-4 text-[#FFD600] shrink-0" />
              <p className="truncate">
                <span className="font-semibold">{unreadNotifications[0].title}:</span>{' '}
                <span className="text-white/90">{unreadNotifications[0].message}</span>
              </p>
              {unreadNotifications.length > 1 && (
                <span className="hidden sm:inline-block shrink-0 font-mono text-[11px] bg-white/15 px-2 py-0.5 rounded">
                  +{unreadNotifications.length - 1} আরও
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="px-2.5 py-1 text-[11px] font-bold bg-[#FF6F00] text-[#0B1623] rounded-md hover:bg-[#E56200]"
              >
                বিস্তারিত
              </button>
              <button
                type="button"
                onClick={() => markNotificationsRead([unreadNotifications[0].id])}
                aria-label="নোটিফিকেশন বন্ধ করুন"
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <StorefrontView
        products={activeCatalog}
        reviews={productReviews}
        settings={storeSettings}
        loadingProducts={loadingProducts}
        searchQuery={searchQuery}
        selectedCategory={selectedCategory}
        onSearchChange={setSearchQuery}
        onCategoryChange={setSelectedCategory}
        onAddToCart={handleAddToCart}
        onOpenProductDetail={handleOpenProductDetail}
        onOpenMediaModal={(product, tab) => setMediaTarget({ product, tab })}
        compareProductIds={compareProductIds}
        onToggleCompare={handleToggleCompare}
        onOpenCompareModal={() => setCompareOpen(true)}
        wishlistIds={wishlistIds}
        onToggleWishlist={handleToggleWishlist}
        showWishlistOnly={showWishlistOnly}
        onToggleWishlistOnly={() => setShowWishlistOnly((v) => !v)}
        offersOnly={offersOnly}
        onToggleOffersOnly={() => setOffersOnly((v) => !v)}
        recentlyViewedIds={recentlyViewedIds}
        onOpenTracking={() => handleOpenTracking()}
        onOpenBecomeSeller={() => setSellerModalOpen(true)}
        lang={shopLang}
      />

      <ProductDetailModal
        product={detailProduct}
        allProducts={activeCatalog}
        settings={storeSettings}
        lang={shopLang}
        userProfile={userProfile}
        reviews={
          detailProduct
            ? productReviews.filter((r) => r.productId === detailProduct.id)
            : []
        }
        isSignedIn={Boolean(firebaseUser)}
        isAdmin={isAdmin}
        myOrders={myOrders}
        recentGuestOrders={recentGuestOrders}
        defaultReviewerName={userProfile?.displayName || firebaseUser?.displayName || ''}
        isInCompare={detailProduct ? compareProductIds.includes(detailProduct.id) : false}
        isWishlisted={detailProduct ? wishlistIds.includes(detailProduct.id) : false}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onClose={handleCloseProductDetail}
        onAddToCart={handleAddToCart}
        onSelectProduct={handleOpenProductDetail}
        onOpenTracking={(orderNumber, phone) => handleOpenTracking(orderNumber, phone)}
        onPlaceOrder={handlePlaceOrder}
        onOpenMedia={(product, tab) => {
          handleCloseProductDetail();
          setMediaTarget({ product, tab });
        }}
        onVerifyGuestOrder={handleVerifyGuestOrderForReview}
        onSubmitReview={handleSubmitProductReview}
        onUpdateReview={handleAdminUpdateProductReview}
        onDeleteReview={handleAdminDeleteProductReview}
        onSubmitRestockAlert={handleSubmitRestockAlert}
      />

      <ComparisonModal
        open={compareOpen}
        products={comparedProducts}
        allProducts={activeCatalog}
        bargainPrices={bargainPrices}
        settings={storeSettings}
        onClose={() => setCompareOpen(false)}
        onRemoveProduct={(id) =>
          setCompareProductIds((prev) => prev.filter((item) => item !== id))
        }
        onClearAll={() => setCompareProductIds([])}
        onAddProductToCompare={handleToggleCompare}
        onAddToCart={handleAddToCart}
        onOpenMedia={(product, tab) => {
          setCompareOpen(false);
          setMediaTarget({ product, tab });
        }}
      />

      <MediaShowcaseModal
        product={mediaTarget?.product ?? null}
        initialTab={mediaTarget?.tab ?? 'photos'}
        onClose={() => setMediaTarget(null)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        bargainPrices={bargainPrices}
        settings={storeSettings}
        lang={shopLang}
        activeCoupons={activeCoupons}
        userProfile={userProfile}
        isSignedIn={Boolean(firebaseUser)}
        onSignIn={handleSignIn}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onOpenTracking={(orderNumber, phone) => handleOpenTracking(orderNumber, phone)}
        onPlaceOrder={handlePlaceOrder}
      />

      <OrderTrackingModal
        open={trackingOpen}
        onClose={() => setTrackingOpen(false)}
        settings={storeSettings}
        recentOrders={recentGuestOrders}
        initialLookup={trackingInitialLookup}
      />

      <SellerApplicationModal
        open={sellerModalOpen}
        onClose={() => setSellerModalOpen(false)}
        settings={storeSettings}
        categories={headerCategories}
        isSignedIn={Boolean(firebaseUser)}
        onSignIn={handleSignIn}
        defaultName={userProfile?.displayName || firebaseUser?.displayName || ''}
        defaultEmail={firebaseUser?.email || ''}
        defaultPhone={userProfile?.phone || ''}
        myApplications={mySellerApplications}
        sellerProfile={sellerProfile}
        onOpenSellerPanel={() => setViewMode('seller')}
        onLookupStatus={handleLookupSellerStatus}
        onSubmitApplication={handleSubmitSellerApplication}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        userProfile={userProfile}
        orders={myOrders}
        products={activeCatalog}
        supportMessages={mySupportMessages}
        settings={storeSettings}
        onSaveProfile={handleSaveOwnProfile}
        onCancelOrder={handleCancelOwnOrder}
        onSubmitSupport={handleSubmitSupport}
        sellerProfile={sellerProfile}
        mySellerApplications={mySellerApplications}
        onOpenSellerPanel={() => setViewMode('seller')}
        onOpenBecomeSeller={() => {
          setAccountOpen(false);
          setSellerModalOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      <SalesmanWidget
        products={activeCatalog}
        cart={cart}
        settings={storeSettings}
        userProfile={userProfile}
        recentOrderNumbers={myOrders
          .slice(0, 5)
          .map((o) => `${o.orderNumber} (${o.orderStatus})`)}
        onExecuteActions={handleExecuteSalesmanActions}
      />

      {/* Storefront Notification Center Drawer */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1623]/55 backdrop-blur-xs"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#FFFDF7] border-l border-[#EADFC9] h-full flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#EADFC9] flex items-center justify-between gap-3 bg-[#FFFDF7]">
              <div>
                <h2 className="text-base font-semibold text-[#0B1623] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#FF6F00]" />
                  নোটিফিকেশন ও ঘোষণা
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  স্টোরের সর্বশেষ অফার, অর্ডার আপডেট ও জরুরি ঘোষণা
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="নোটিফিকেশন বন্ধ করুন"
                className="p-2 text-[#526071] hover:text-[#0B1623] rounded-lg hover:bg-[#F5EFE0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#FBF6EB]">
              {storeNotifications.length === 0 ? (
                <div className="bg-[#FFFDF7] border border-[#EADFC9] rounded-xl p-8 text-center space-y-2">
                  <Bell className="w-7 h-7 text-[#94A3B8] mx-auto" />
                  <p className="text-sm font-medium text-[#0B1623]">
                    এই মুহূর্তে কোনো নতুন নোটিফিকেশন নেই
                  </p>
                  <p className="text-xs text-[#64748B]">
                    অ্যাডমিন নতুন ঘোষণা বা অফার পাঠালে সাথে সাথে এখানে দেখতে পাবেন।
                  </p>
                </div>
              ) : (
                storeNotifications.map((ntf) => {
                  const isUnread = !readNotificationIds.includes(ntf.id);
                  const ms = getNotificationTsMs(ntf.createdAt);
                  const TypeIcon =
                    ntf.type === 'offer'
                      ? Tag
                      : ntf.type === 'alert'
                      ? AlertTriangle
                      : ntf.type === 'order_update'
                      ? Package
                      : Megaphone;
                  const typeLabel =
                    ntf.type === 'offer'
                      ? 'বিশেষ অফার'
                      : ntf.type === 'alert'
                      ? 'জরুরি অ্যালার্ট'
                      : ntf.type === 'order_update'
                      ? 'অর্ডার আপডেট'
                      : 'সাধারণ ঘোষণা';
                  const actionLabel =
                    ntf.linkTarget === 'catalog'
                      ? 'ক্যাটালগ দেখুন'
                      : ntf.linkTarget === 'media-hub'
                      ? 'ছবি ও ভিডিও দেখুন'
                      : ntf.linkTarget === 'cart'
                      ? 'শপিং ব্যাগ খুলুন'
                      : ntf.linkTarget === 'account'
                      ? 'অ্যাকাউন্ট দেখুন'
                      : '';

                  return (
                    <div
                      key={ntf.id}
                      onClick={() => markNotificationsRead([ntf.id])}
                      className={`bg-[#FFFDF7] border rounded-xl p-4 space-y-2.5 transition-colors cursor-pointer ${
                        isUnread
                          ? 'border-[#FF6F00] shadow-xs'
                          : 'border-[#EADFC9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
                            <TypeIcon className="w-3.5 h-3.5 text-[#FF6F00]" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#FF6F00]">{typeLabel}</p>
                            <h3 className="text-sm font-semibold text-[#0B1623] leading-snug">
                              {ntf.title}
                            </h3>
                          </div>
                        </div>
                        {isUnread && (
                          <span className="shrink-0 w-2 h-2 rounded-full bg-[#FF6F00] mt-1.5" />
                        )}
                      </div>

                      <p className="text-xs text-[#1E2D3D] leading-relaxed whitespace-pre-line">
                        {ntf.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#64748B]">
                        <span>{ms ? new Date(ms).toLocaleString('bn-BD') : 'এইমাত্র'}</span>
                        {actionLabel && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNotificationTargetClick(ntf);
                            }}
                            className="inline-flex items-center gap-1 font-medium text-[#FF6F00] hover:text-[#E56200]"
                          >
                            {actionLabel}
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {storeNotifications.length > 0 && (
              <div className="p-4 border-t border-[#EADFC9] bg-[#FFFDF7] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => markNotificationsRead(storeNotifications.map((n) => n.id))}
                  disabled={unreadNotifications.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#DFD2B8] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#F5EFE0] disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  সব পড়া হয়েছে চিহ্নিত করুন
                </button>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="px-4 py-2 text-xs font-bold bg-[#FF6F00] text-[#0B1623] rounded-lg hover:bg-[#E56200]"
                >
                  বন্ধ করুন
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Quick Navigation Bar */}
      <nav
        aria-label="মোবাইল দ্রুত নেভিগেশন"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFDF7]/95 backdrop-blur-md border-t border-[#EADFC9] shadow-[0_-4px_16px_rgba(11,22,35,0.06)]"
      >
        <div className="grid grid-cols-5 h-16">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#334155] active:bg-[#F5EFE0]"
          >
            <Home className="w-4 h-4 text-[#0B1623]" />
            <span>হোম</span>
          </button>
          <button
            type="button"
            onClick={() => {
              document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#334155] active:bg-[#F5EFE0]"
          >
            <Tag className="w-4 h-4 text-[#0B1623]" />
            <span>পণ্য</span>
          </button>
          <button
            type="button"
            onClick={() =>
              sellerProfile?.status === 'active'
                ? setViewMode('seller')
                : setSellerModalOpen(true)
            }
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:bg-[#F5EFE0] ${
              sellerProfile?.status === 'active' ? 'text-emerald-700' : 'text-[#0B1623]'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>{sellerProfile?.status === 'active' ? 'ড্যাশবোর্ড' : 'রিসেলার'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenTracking()}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#334155] active:bg-[#F5EFE0]"
          >
            <Package className="w-4 h-4 text-[#0B1623]" />
            <span>ট্র্যাক</span>
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#334155] active:bg-[#F5EFE0]"
          >
            <ShoppingCart className="w-4 h-4 text-[#0B1623]" />
            <span>কার্ট</span>
            {cartCount > 0 && (
              <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#FF6F00] text-[#0B1623] text-[9px] font-mono font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}

function getNotificationTsMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreApp />
    </ErrorBoundary>
  );
}
