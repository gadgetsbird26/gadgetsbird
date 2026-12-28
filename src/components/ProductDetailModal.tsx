import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Hand,
  Heart,
  Loader2,
  Lock,
  Mail,
  Minus,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  Upload,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {
  CartItem,
  DeliveryZone,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductReview,
  StoreSettings,
  UserProfile,
} from '../types';
import {
  formatMoney,
  getAllProductImages,
  getPrimaryProductImage,
  resolveDisplayImageUrl,
} from '../lib/media';
import {
  compressReviewPhoto,
  getActiveVariantStock,
  getCountdownParts,
  getEffectiveProductPrice,
  getFirstInStockColorIndex,
  SavedGuestOrderRef,
} from '../lib/commerce';
import {
  localizeCategory,
  localizeColorName,
  useLocalizedProduct,
  useLocalizedProducts,
} from '../lib/i18n';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { ProductMediaArtwork } from './ProductMediaArtwork';
import { WhatsAppIcon } from './WhatsAppIcon';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  settings: StoreSettings;
  lang?: 'bn' | 'en';
  userProfile?: UserProfile | null;
  reviews?: ProductReview[];
  isSignedIn?: boolean;
  isAdmin?: boolean;
  myOrders?: Order[];
  recentGuestOrders?: SavedGuestOrderRef[];
  defaultReviewerName?: string;
  isInCompare?: boolean;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  onToggleCompare?: (product: Product) => void;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number, selectedColor?: string) => void;
  onOpenMedia: (product: Product, tab: 'photos' | 'video') => void;
  onSelectProduct?: (product: Product) => void;
  onOpenTracking?: (orderNumber?: string, phone?: string) => void;
  onPlaceOrder?: (payload: {
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    deliveryZone?: DeliveryZone;
    paymentMethod: PaymentMethod;
    itemsOverride?: CartItem[];
  }) => Promise<string>;
  onVerifyGuestOrder?: (
    orderNumber: string,
    phone: string
  ) => Promise<{
    orderId: string;
    orderTrackingId: string;
    orderNumber: string;
    itemsSummary: string;
    orderStatus: OrderStatus;
  }>;
  onSubmitReview?: (payload: {
    productId: string;
    productTitle: string;
    reviewerName: string;
    rating: number;
    comment: string;
    photoDataUrl?: string;
    orderId?: string;
    orderTrackingId?: string;
  }) => Promise<void>;
  onUpdateReview?: (
    reviewId: string,
    updates: {
      reviewerName: string;
      rating: number;
      comment: string;
      approved: boolean;
    }
  ) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onSubmitRestockAlert?: (payload: {
    productId: string;
    productTitle: string;
    colorName?: string;
    contactPhone: string;
  }) => Promise<void>;
}

const BD_DISTRICTS = [
  'Dhaka',
  'Gazipur',
  'Narayanganj',
  'Chattogram',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Cumilla',
  'Bogura',
  'Noakhali',
  'Feni',
  'Brahmanbaria',
  'Cox\'s Bazar',
  'Jashore',
  'Kushtia',
  'Tangail',
  'Narsingdi',
  'Savar',
  'Dinajpur',
  'Pabna',
  'Sirajganj',
  'Faridpur',
  'Manikganj',
  'Munshiganj',
  'Madaripur',
  'Gopalganj',
  'Kishoreganj',
  'Jamalpur',
  'Sherpur',
  'Netrokona',
  'Habiganj',
  'Moulvibazar',
  'Sunamganj',
  'Lakshmipur',
  'Chandpur',
  'Rangamati',
  'Bandarban',
  'Khagrachhari',
  'Natore',
  'Naogaon',
  'Chapainawabganj',
  'Joypurhat',
  'Satkhira',
  'Bagerhat',
  'Jhenaidah',
  'Magura',
  'Narail',
  'Chuadanga',
  'Meherpur',
  'Patuakhali',
  'Bhola',
  'Pirojpur',
  'Jhalokathi',
  'Barguna',
  'Kurigram',
  'Gaibandha',
  'Lalmonirhat',
  'Nilphamari',
  'Thakurgaon',
  'Panchagarh',
  'Shariatpur',
  'Rajbari',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getShortExcerpt(text: string, maxLen = 185): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
}

function parseDescriptionLines(text: string): { headlineLines: string[]; bodyText: string } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bullets = lines
    .filter((l) => /^[-•*✅✔]/.test(l))
    .map((l) => l.replace(/^[-•*✅✔]\s*/, '').trim())
    .filter(Boolean);
  return {
    headlineLines: bullets.slice(0, 8),
    bodyText: text.trim(),
  };
}

export function ProductDetailModal({
  product,
  allProducts = [],
  settings,
  lang = 'bn',
  userProfile = null,
  reviews = [],
  isAdmin = false,
  myOrders = [],
  recentGuestOrders = [],
  defaultReviewerName = '',
  isWishlisted = false,
  onToggleWishlist,
  onClose,
  onAddToCart,
  onOpenMedia,
  onSelectProduct,
  onOpenTracking,
  onPlaceOrder,
  onVerifyGuestOrder,
  onSubmitReview,
  onUpdateReview,
  onDeleteReview,
  onSubmitRestockAlert,
}: ProductDetailModalProps) {
  const isEn = lang === 'en';
  const t = (bn: string, en: string) => (isEn ? en : bn);
  const [qty, setQty] = useState(1);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [view3D, setView3D] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartXRef = useRef<number | null>(null);
  const dragStartRotRef = useRef<number>(0);

  const pageScrollRef = useRef<HTMLDivElement | null>(null);
  const codFormRef = useRef<HTMLDivElement | null>(null);
  const codNameInputRef = useRef<HTMLInputElement | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  // Inline Cash on Delivery Form State
  const [codName, setCodName] = useState('');
  const [codPhone, setCodPhone] = useState('');
  const [codDistrict, setCodDistrict] = useState('Dhaka');
  const [codThana, setCodThana] = useState('');
  const [codAddress, setCodAddress] = useState('');
  const [codEmail, setCodEmail] = useState('');
  const [codNote, setCodNote] = useState('');
  const [codZone, setCodZone] = useState<DeliveryZone>('inside_dhaka');
  const [codSubmitting, setCodSubmitting] = useState(false);
  const [codError, setCodError] = useState('');
  const [codSuccess, setCodSuccess] = useState<{ orderNumber: string; phone: string } | null>(null);

  // Restock Alert State
  const [restockPhone, setRestockPhone] = useState('');
  const [restockSaving, setRestockSaving] = useState(false);
  const [restockDone, setRestockDone] = useState(false);
  const [restockError, setRestockError] = useState('');

  // Customer Photo Review State
  const [reviewerName, setReviewerName] = useState(defaultReviewerName);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotoDataUrl, setReviewPhotoDataUrl] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [verifyOrderNumber, setVerifyOrderNumber] = useState('');
  const [verifyPhone, setVerifyPhone] = useState('');
  const [verifyingOrder, setVerifyingOrder] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifiedGuestOrder, setVerifiedGuestOrder] = useState<{
    orderId: string;
    orderTrackingId: string;
    orderNumber: string;
    itemsSummary: string;
  } | null>(null);

  // Admin inline review edit state
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editReviewDraft, setEditReviewDraft] = useState<{
    reviewerName: string;
    rating: number;
    comment: string;
    approved: boolean;
  }>({ reviewerName: '', rating: 5, comment: '', approved: true });
  const [reviewActionBusyId, setReviewActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    setQty(1);
    setSelectedPhotoIdx(0);
    setSelectedColorIdx(product ? getFirstInStockColorIndex(product) : 0);
    setView3D(false);
    setRotationDeg(0);
    setZoomScale(1);
    setRestockDone(false);
    setRestockError('');
    setReviewError('');
    setReviewSuccess('');
    setVerifyError('');
    setReviewPhotoDataUrl('');
    setReviewerName(defaultReviewerName);
    setCodError('');
    setCodSuccess(null);
    setCodNote('');
    setEditingReviewId(null);
    if (pageScrollRef.current) {
      pageScrollRef.current.scrollTop = 0;
    }
  }, [product?.id, defaultReviewerName]);

  useEffect(() => {
    if (!product) return;
    setCodName((prev) => prev || userProfile?.displayName || defaultReviewerName || '');
    setCodPhone((prev) => prev || userProfile?.phone || '');
    setCodEmail((prev) => prev || userProfile?.email || '');
    setCodAddress((prev) => prev || userProfile?.address || '');
  }, [product?.id, userProfile, defaultReviewerName]);

  useEffect(() => {
    if (!product?.flashSaleEndsAt) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [product?.flashSaleEndsAt]);

  // Escape closes overlay (or exits 3D view first)
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) {
          setLightboxPhoto(null);
        } else if (view3D) {
          setView3D(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, view3D, lightboxPhoto, onClose]);

  const relatedProducts = useMemo(() => {
    if (!product || allProducts.length === 0) return [];
    const activeOthers = allProducts.filter((p) => p.isActive && p.id !== product.id);
    const sameCat = activeOthers.filter(
      (p) => (p.category || '').trim().toLowerCase() === (product.category || '').trim().toLowerCase()
    );
    const otherCat = activeOthers.filter(
      (p) => (p.category || '').trim().toLowerCase() !== (product.category || '').trim().toLowerCase()
    );
    return [...sameCat, ...otherCat].slice(0, 8);
  }, [product, allProducts]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allProducts) {
      if (!p.isActive) continue;
      const cat = (p.category || '').trim() || 'Other';
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [allProducts]);

  const localizedProduct = useLocalizedProduct(product, lang);
  const localizedRelatedProducts = useLocalizedProducts(relatedProducts, lang);
  const localizedRelatedMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const lp of localizedRelatedProducts) map.set(lp.id, lp);
    return map;
  }, [localizedRelatedProducts]);

  if (!product) return null;
  const displayProduct = localizedProduct || product;

  const allPhotos = getAllProductImages(product);
  const safePhotoIdx = allPhotos.length > 0 ? selectedPhotoIdx % allPhotos.length : 0;
  const activeImage = allPhotos[safePhotoIdx] || getPrimaryProductImage(product);

  const productColors = Array.isArray(product.colors) ? product.colors : [];
  const safeColorIdx =
    productColors.length > 0 ? selectedColorIdx % productColors.length : 0;
  const activeColor = productColors[safeColorIdx];

  const priceInfo = getEffectiveProductPrice(product, activeColor, nowMs);
  const cashbackAmount = priceInfo.cashbackAmount;
  const activeStock = getActiveVariantStock(product, activeColor);
  const isOutOfStock = product.status === 'out_of_stock' || activeStock <= 0;
  const isLowStock = !isOutOfStock && (activeStock <= 5 || product.status === 'low_stock');
  const flashCountdown = priceInfo.isFlashSale
    ? getCountdownParts(priceInfo.flashSaleEndsAt, nowMs)
    : null;

  const feeInsideDhaka = settings.deliveryFeeInsideDhaka ?? settings.deliveryFee ?? 70;
  const feeOutsideDhaka = settings.deliveryFeeOutsideDhaka ?? 130;
  const activeDeliveryFee = codZone === 'inside_dhaka' ? feeInsideDhaka : feeOutsideDhaka;
  const productsSubtotal = priceInfo.effectivePrice * qty;
  const totalOrderCashback = cashbackAmount * qty;
  const isFreeDelivery =
    settings.freeDeliveryThreshold > 0 && productsSubtotal >= settings.freeDeliveryThreshold;
  const finalDeliveryFee = isFreeDelivery ? 0 : activeDeliveryFee;
  const codTotal = productsSubtotal + finalDeliveryFee;

  const productReviews = reviews.filter((r) =>
    isAdmin ? r.productId === product.id : r.approved && r.productId === product.id
  );
  const approvedReviews = productReviews.filter((r) => r.approved);
  const avgRating =
    approvedReviews.length > 0
      ? approvedReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) /
        approvedReviews.length
      : 0;

  const storeLogo = settings.logoUrl ? resolveDisplayImageUrl(settings.logoUrl) : null;
  const photoCount = Math.max(1, allPhotos.length);
  const stepAngle = 360 / photoCount;

  const cleanPhoneHref = settings.contactPhone
    ? `tel:${settings.contactPhone.replace(/[^\d+]/g, '')}`
    : '';
  const waOrderUrl = settings.contactPhone
    ? buildWhatsAppUrl(
        settings.contactPhone,
        t(
          `আসসালামু আলাইকুম, আমি "${displayProduct.title}" (${formatMoney(priceInfo.effectivePrice, settings.currencySymbol)}${activeColor ? `, রঙ: ${localizeColorName(activeColor.name, lang)}` : ''}) অর্ডার করতে চাই।`,
          `Hello, I would like to order "${displayProduct.title}" (${formatMoney(priceInfo.effectivePrice, settings.currencySymbol)}${activeColor ? `, Color: ${activeColor.name}` : ''}).`
        )
      )
    : '';

  const parsedDesc = parseDescriptionLines(displayProduct.description || '');
  const shortExcerpt = getShortExcerpt(displayProduct.description || '');

  const detailBullets = [
    t('ক্যাশ অন ডেলিভারি: পণ্য হাতে পেয়ে টাকা দিন', 'Cash on delivery: pay when it arrives'),
    t('ঢাকা সিটিতে ১-২ দিন, বাইরে ৩-৪ দিন', 'Dhaka City 1-2 days, outside 3-4 days'),
    displayProduct.warrantyText?.trim() || t('৭ দিনের মধ্যে সহজ এক্সচেঞ্জ', 'Exchange within 7 days'),
  ];

  const specRows: Array<{ label: string; value: string }> = [
    ...(product.brand ? [{ label: t('ব্র্যান্ড', 'Brand'), value: product.brand }] : []),
    ...(displayProduct.category
      ? [{ label: t('ক্যাটাগরি', 'Category'), value: localizeCategory(displayProduct.category, lang) }]
      : []),
    {
      label: t('স্টক অবস্থা', 'Availability'),
      value: isOutOfStock
        ? t('স্টক শেষ', 'Out of stock')
        : isLowStock
          ? t(`স্টক সীমিত (${activeStock})`, `Low stock (${activeStock})`)
          : t(`স্টকে আছে (${activeStock})`, `In stock (${activeStock})`),
    },
    ...(productColors.length > 0
      ? [
          {
            label: t('উপলব্ধ রঙ', 'Available colors'),
            value: productColors
              .map((c) => {
                const label = localizeColorName(c.name, lang);
                if (typeof c.stock === 'number') {
                  return c.stock <= 0
                    ? `${label} (${t('শেষ', 'out')})`
                    : `${label} (${c.stock})`;
                }
                return label;
              })
              .join(', '),
          },
        ]
      : []),
    {
      label: t('ওয়ারেন্টি / এক্সচেঞ্জ', 'Warranty / Exchange'),
      value: displayProduct.warrantyText?.trim() || t('৭ দিনের মধ্যে এক্সচেঞ্জ', 'Exchange within 7 days'),
    },
    {
      label: t('ডেলিভারি চার্জ', 'Delivery charge'),
      value: t(
        `ঢাকার ভেতরে ${formatMoney(feeInsideDhaka, settings.currencySymbol)}, বাইরে ${formatMoney(feeOutsideDhaka, settings.currencySymbol)}`,
        `Inside Dhaka ${formatMoney(feeInsideDhaka, settings.currencySymbol)}, Outside ${formatMoney(feeOutsideDhaka, settings.currencySymbol)}`
      ),
    },
    {
      label: t('ডেলিভারি সময়', 'Delivery time'),
      value: t('ঢাকা সিটিতে ১-২ দিন, বাইরে ৩-৪ দিন', 'Dhaka City 1-2 days, outside 3-4 days'),
    },
    {
      label: t('পেমেন্ট', 'Payment'),
      value: t('ক্যাশ অন ডেলিভারি (পণ্য পেয়ে পেমেন্ট)', 'Cash on delivery (pay when it arrives)'),
    },
  ];

  const scrollToCodForm = () => {
    codFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      codNameInputRef.current?.focus({ preventScroll: true });
    }, 350);
  };

  const focusPhotoIn3D = (idx: number) => {
    setSelectedPhotoIdx(idx);
    setRotationDeg(-idx * stepAngle);
  };

  const handlePointerDown3D = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartXRef.current = e.clientX;
    dragStartRotRef.current = rotationDeg;
    setIsDragging(true);
  };

  const handlePointerMove3D = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    const nextRot = dragStartRotRef.current + dx * 0.6;
    setRotationDeg(nextRot);
    if (allPhotos.length > 1) {
      const normalized =
        ((-nextRot / stepAngle) % allPhotos.length + allPhotos.length) % allPhotos.length;
      setSelectedPhotoIdx(Math.round(normalized) % allPhotos.length);
    }
  };

  const handlePointerUp3D = () => {
    dragStartXRef.current = null;
    setIsDragging(false);
  };

  const handleCodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPlaceOrder) {
      onAddToCart(product, qty, activeColor?.name);
      onClose();
      return;
    }
    setCodError('');
    setCodSuccess(null);

    const trimmedName = codName.trim();
    const cleanDigits = codPhone.replace(/\D/g, '');
    const trimmedAddress = codAddress.trim();

    if (trimmedName.length < 2) {
      setCodError('অনুগ্রহ করে আপনার পুরো নাম লিখুন।');
      return;
    }
    if (cleanDigits.length < 8) {
      setCodError('সঠিক মোবাইল নম্বর লিখুন (যেমন: 01XXXXXXXXX)।');
      return;
    }
    if (trimmedAddress.length < 5) {
      setCodError('সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন।');
      return;
    }

    const composedAddress = [
      trimmedAddress,
      codThana.trim(),
      codDistrict.trim(),
      codNote.trim() ? `Note: ${codNote.trim()}` : '',
      codEmail.trim() ? `Email: ${codEmail.trim()}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    setCodSubmitting(true);
    try {
      const orderNumber = await onPlaceOrder({
        customerName: trimmedName,
        customerPhone: codPhone.trim(),
        shippingAddress: composedAddress,
        deliveryZone: codZone,
        paymentMethod: 'cod',
        itemsOverride: [
          {
            product,
            quantity: qty,
            ...(activeColor?.name ? { selectedColor: activeColor.name } : {}),
          },
        ],
      });
      setCodSuccess({ orderNumber, phone: codPhone.trim() });
      setCodNote('');
    } catch (err) {
      setCodError(
        err instanceof Error ? err.message : 'অর্ডার জমা দেওয়া যায়নি। আবার চেষ্টা করুন।'
      );
    } finally {
      setCodSubmitting(false);
    }
  };

  const handleReviewPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReviewError('');
    try {
      const compressed = await compressReviewPhoto(file);
      setReviewPhotoDataUrl(compressed);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'ছবি যুক্ত করা যায়নি।');
    }
  };

  const matchingSignedInOrder =
    myOrders.find(
      (o) => o.orderStatus !== 'cancelled' && o.items.some((i) => i.productId === product.id)
    ) || myOrders.find((o) => o.orderStatus !== 'cancelled');

  const canSubmitReview = Boolean(matchingSignedInOrder || verifiedGuestOrder || isAdmin);

  const handleVerifyOrderClick = async (ordNo?: string, ph?: string) => {
    if (!onVerifyGuestOrder) return;
    const targetOrder = (ordNo ?? verifyOrderNumber).trim();
    const targetPhone = (ph ?? verifyPhone).trim();
    if (!targetOrder || targetPhone.replace(/\D/g, '').length < 6) {
      setVerifyError('সঠিক অর্ডার নম্বর এবং মোবাইল নম্বর লিখুন।');
      return;
    }
    setVerifyError('');
    setVerifyingOrder(true);
    try {
      const res = await onVerifyGuestOrder(targetOrder, targetPhone);
      setVerifiedGuestOrder({
        orderId: res.orderId,
        orderTrackingId: res.orderTrackingId,
        orderNumber: res.orderNumber,
        itemsSummary: res.itemsSummary,
      });
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'অর্ডার যাচাই করা যায়নি। তথ্যগুলো আবার দেখুন।'
      );
    } finally {
      setVerifyingOrder(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitReview) return;
    setReviewError('');
    setReviewSuccess('');
    if (!canSubmitReview) {
      setReviewError('শুধুমাত্র অর্ডার করা ক্রেতারা রিভিউ দিতে পারবেন।');
      return;
    }
    if (!reviewerName.trim() || reviewComment.trim().length < 2) {
      setReviewError('আপনার নাম ও মতামত লিখুন।');
      return;
    }
    setReviewSubmitting(true);
    try {
      await onSubmitReview({
        productId: product.id,
        productTitle: product.title,
        reviewerName: reviewerName.trim(),
        rating: reviewRating,
        comment: reviewComment.trim(),
        ...(reviewPhotoDataUrl ? { photoDataUrl: reviewPhotoDataUrl } : {}),
        ...(verifiedGuestOrder
          ? {
              orderId: verifiedGuestOrder.orderId,
              orderTrackingId: verifiedGuestOrder.orderTrackingId,
            }
          : matchingSignedInOrder
            ? { orderId: matchingSignedInOrder.id }
            : {}),
      });
      setReviewComment('');
      setReviewPhotoDataUrl('');
      setReviewRating(5);
      setReviewSuccess('ধন্যবাদ! আপনার রিভিউ যুক্ত হয়েছে।');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'রিভিউ পাঠানো যায়নি।');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleSaveReviewEdit = async (reviewId: string) => {
    if (!onUpdateReview) return;
    setReviewActionBusyId(reviewId);
    try {
      await onUpdateReview(reviewId, editReviewDraft);
      setEditingReviewId(null);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'রিভিউ আপডেট করা যায়নি।');
    } finally {
      setReviewActionBusyId(null);
    }
  };

  const handleDeleteReviewClick = async (reviewId: string) => {
    if (!onDeleteReview) return;
    setReviewActionBusyId(reviewId);
    try {
      await onDeleteReview(reviewId);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'রিভিউ মুছে ফেলা যায়নি।');
    } finally {
      setReviewActionBusyId(null);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitRestockAlert) return;
    setRestockError('');
    if (restockPhone.replace(/\D/g, '').length < 6) {
      setRestockError('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    setRestockSaving(true);
    try {
      await onSubmitRestockAlert({
        productId: product.id,
        productTitle: product.title,
        colorName: activeColor?.name,
        contactPhone: restockPhone.trim(),
      });
      setRestockDone(true);
      setRestockPhone('');
    } catch (err) {
      setRestockError(err instanceof Error ? err.message : 'রিস্টক অনুরোধ সংরক্ষণ করা যায়নি।');
    } finally {
      setRestockSaving(false);
    }
  };

  // Preserved Interactive 3D Carousel View
  if (view3D) {
    const photos3D = allPhotos.length > 0 ? allPhotos : [activeImage];
    const ringRadius = photos3D.length <= 2 ? 150 : photos3D.length <= 4 ? 195 : 225;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1623]/65 backdrop-blur-xs p-2.5 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdp-3d-title"
        onClick={() => setView3D(false)}
      >
        <div
          className="w-full max-w-5xl bg-white border border-[#EADFC9] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col lg:flex-row"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Left 3D Turntable Stage */}
          <div className="relative lg:w-[58%] bg-[#F7EFE0] border-b lg:border-b-0 lg:border-r border-[#EADFC9] flex flex-col justify-between min-h-[360px] sm:min-h-[470px] overflow-hidden select-none">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] opacity-45"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(180,160,120,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(180,160,120,0.22) 1px, transparent 1px)',
                backgroundSize: '36px 28px',
                transform: 'perspective(360px) rotateX(62deg)',
                transformOrigin: 'bottom center',
              }}
            />

            <div className="relative z-10 p-3 sm:p-4 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-[#EADFC9] shadow-2xs text-[11px] font-semibold text-[#334155]">
                <Hand className="w-3.5 h-3.5 text-[#0B1623]" />
                {t('ঘোরাতে ড্র্যাগ করুন', 'Drag to rotate')}
              </span>
              <button
                type="button"
                onClick={() => setView3D(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/95 border border-[#EADFC9] text-[11px] font-bold text-[#0B1623] hover:bg-[#FFF9EC]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t('পেছনে যান', 'Back')}
              </button>
            </div>

            <div
              onPointerDown={handlePointerDown3D}
              onPointerMove={handlePointerMove3D}
              onPointerUp={handlePointerUp3D}
              onPointerCancel={handlePointerUp3D}
              className={`relative z-10 flex-1 flex items-center justify-center touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{ minHeight: '260px' }}
            >
              <div
                className="relative flex flex-col items-center justify-center transition-transform duration-150"
                style={{ transform: `scale(${zoomScale})` }}
              >
                <div
                  className="relative w-[200px] h-[200px] sm:w-[230px] sm:h-[230px] mb-[-28px] z-20"
                  style={{ perspective: '1050px' }}
                >
                  <div
                    className={`w-full h-full relative ${
                      isDragging ? '' : 'transition-transform duration-500 ease-out'
                    }`}
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: `rotateY(${rotationDeg}deg)`,
                    }}
                  >
                    {photos3D.map((url, idx) => {
                      const angle = idx * stepAngle;
                      const rel = (((angle + rotationDeg) % 360) + 540) % 360 - 180;
                      const isFront = Math.abs(rel) < stepAngle / 2 + 8;
                      const cardOpacity = Math.max(0.28, 1 - Math.abs(rel) / 195);
                      return (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            focusPhotoIn3D(idx);
                          }}
                          style={{
                            transform: `rotateY(${angle}deg) translateZ(${ringRadius}px)`,
                            opacity: cardOpacity,
                          }}
                          className={`absolute inset-0 m-auto w-[160px] h-[160px] sm:w-[195px] sm:h-[195px] p-2 rounded-2xl bg-white shadow-xl overflow-hidden transition-colors ${
                            isFront
                              ? 'border-[3px] border-[#FF6F00] ring-2 ring-[#FF6F00]/20'
                              : 'border border-[#EADFC9]'
                          }`}
                        >
                          <div className="w-full h-full rounded-xl overflow-hidden bg-[#FBF6EB]">
                            <ProductMediaArtwork src={url} alt={`${product.title} ${idx + 1}`} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="relative z-10 flex flex-col items-center pointer-events-none">
                  <div
                    className="w-[270px] sm:w-[340px] h-[54px] sm:h-[64px] rounded-[50%] border-2 border-[#FF6F00] shadow-[0_8px_24px_rgba(11,22,35,0.28)]"
                    style={{
                      background:
                        'repeating-conic-gradient(from 0deg, #0B1623 0deg 10deg, #16263A 10deg 20deg)',
                    }}
                  />
                  <div className="w-[270px] sm:w-[340px] -mt-[27px] sm:-mt-[32px] pt-[30px] sm:pt-[34px] pb-3.5 rounded-b-[50%] bg-gradient-to-b from-[#0B1623] to-[#060D16] border-b border-x border-[#1E334D] shadow-2xl flex items-center justify-center gap-2">
                    {storeLogo && (
                      <img
                        src={storeLogo}
                        alt={settings.storeName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-5 h-5 rounded object-cover"
                      />
                    )}
                    <span className="text-[11px] sm:text-xs font-extrabold tracking-[0.14em] uppercase">
                      <span className="text-white">{settings.storeName.split(' ')[0]}</span>{' '}
                      <span className="text-[#FF6F00]">
                        {settings.storeName.split(' ').slice(1).join(' ') || ''}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 px-3 sm:px-4 pb-3 pt-2 flex flex-wrap items-center justify-between gap-2 bg-[#FFFDF7]/90 border-t border-[#EADFC9]">
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-[68%]">
                {photos3D.map((url, idx) => (
                  <button
                    key={`3d-thumb-${idx}`}
                    type="button"
                    onClick={() => focusPhotoIn3D(idx)}
                    aria-label={`Photo ${idx + 1}`}
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all bg-white p-0.5 ${
                      safePhotoIdx === idx
                        ? 'border-[#FF6F00] shadow-xs'
                        : 'border-[#EADFC9] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ProductMediaArtwork src={url} alt={`${product.title} thumb ${idx + 1}`} />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex items-center rounded-xl bg-white border border-[#EADFC9] shadow-2xs overflow-hidden h-9">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomScale((z) => Math.max(0.75, Math.round((z - 0.12) * 100) / 100))
                    }
                    aria-label="Zoom out"
                    className="w-8 h-full flex items-center justify-center text-[#0B1623] hover:bg-[#FBF6EB]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoomScale(1);
                      focusPhotoIn3D(0);
                    }}
                    className="px-2.5 h-full text-[11px] font-extrabold text-[#0B1623] border-x border-[#EADFC9] hover:bg-[#FBF6EB]"
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomScale((z) => Math.min(1.35, Math.round((z + 0.12) * 100) / 100))
                    }
                    aria-label="Zoom in"
                    className="w-8 h-full flex items-center justify-center text-[#0B1623] hover:bg-[#FBF6EB]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="hidden sm:inline text-[11px] font-medium text-[#64748B] tabular-nums">
                  Photo {safePhotoIdx + 1} of {photos3D.length}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:w-[42%] p-5 sm:p-7 flex flex-col justify-between gap-5 overflow-y-auto bg-white">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[11px] font-extrabold tracking-wide uppercase text-[#0284C7]">
                  {displayProduct.category || product.brand}
                </p>
                <button
                  type="button"
                  onClick={() => setView3D(false)}
                  aria-label="Close 3D view"
                  className="w-8 h-8 rounded-lg text-[#334155] hover:bg-[#FBF6EB] flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <h2
                id="pdp-3d-title"
                className="text-xl sm:text-2xl font-extrabold text-[#0B1623] leading-snug"
              >
                {displayProduct.title}
              </h2>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#FFD600] text-[#0B1623] font-extrabold text-xl sm:text-2xl leading-none tabular-nums -rotate-2 shadow-[0_2px_0_rgba(11,22,35,0.14)]">
                  {formatMoney(priceInfo.effectivePrice, settings.currencySymbol)}
                </span>
                {cashbackAmount > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums">
                    +{formatMoney(cashbackAmount, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                  </span>
                )}
              </div>

              <ul className="space-y-1.5 text-sm text-[#475569] pt-2">
                {detailBullets.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="text-[#0B1623] font-bold">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              {productColors.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-semibold text-[#64748B]">
                    {t('রঙ', 'Color')}:{' '}
                    <span className="text-[#0B1623]">
                      {activeColor ? localizeColorName(activeColor.name, lang) : ''}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {productColors.map((color, idx) => {
                      const cStock = getActiveVariantStock(product, color);
                      const cOut = cStock <= 0;
                      const cLabel = localizeColorName(color.name, lang);
                      return (
                        <button
                          key={`${color.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedColorIdx(idx);
                            if (color.imageUrl) {
                              const i = photos3D.indexOf(color.imageUrl.trim());
                              if (i >= 0) focusPhotoIn3D(i);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${
                            cOut ? 'opacity-55' : ''
                          } ${
                            safeColorIdx === idx
                              ? 'border-[#0B1623] bg-[#FBF6EB] text-[#0B1623]'
                              : 'border-[#EADFC9] text-[#475569]'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/25"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span>{cLabel}</span>
                          <span className={`text-[10px] font-mono ${cOut ? 'text-rose-600' : 'text-[#64748B]'}`}>
                            {cOut ? t('(স্টক শেষ)', '(out)') : `(${cStock})`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#EADFC9]">
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => {
                  onAddToCart(product, qty, activeColor?.name);
                  onClose();
                }}
                className="h-11 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#0B1623] bg-white hover:bg-[#FBF6EB] text-[#0B1623] font-extrabold text-sm transition-colors disabled:opacity-45"
              >
                <ShoppingCart className="w-4 h-4" />
                {t('কার্টে যোগ করুন', 'Add to cart')}
              </button>
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => {
                  setView3D(false);
                  window.setTimeout(scrollToCodForm, 120);
                }}
                className="h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FF6F00] hover:bg-[#E65C00] text-[#0B1623] font-extrabold text-sm transition-colors disabled:opacity-45"
              >
                <Zap className="w-4 h-4" />
                {isOutOfStock ? t('স্টক শেষ', 'Out of stock') : t('এখনই কিনুন', 'Buy now')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={pageScrollRef}
      className="fixed inset-0 z-50 bg-[#FAF5EC] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      {/* Sticky Minimal Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#FFFDF7]/95 backdrop-blur-xs border-b border-[#EADFC9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#F3E9D4] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('পেছনে যান', 'Back')}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex items-center gap-2 min-w-0"
            >
              {storeLogo && (
                <img
                  src={storeLogo}
                  alt={settings.storeName}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-7 h-7 rounded-lg object-cover border border-[#EADFC9] shrink-0"
                />
              )}
              <span className="text-sm font-extrabold tracking-tight text-[#0B1623] truncate">
                {settings.storeName}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenTracking && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTracking();
                }}
                className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#EADFC9] bg-white text-xs font-bold text-[#0B1623] hover:bg-[#FBF6EB]"
              >
                <Truck className="w-3.5 h-3.5 text-[#FF6F00]" />
                {t('অর্ডার ট্র্যাক', 'Track order')}
              </button>
            )}
            {onToggleWishlist && (
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={t('পছন্দ', 'Wishlist')}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#EADFC9] bg-white hover:bg-[#FBF6EB]"
              >
                <Heart
                  className={`w-4 h-4 ${
                    isWishlisted ? 'text-rose-500 fill-rose-500' : 'text-[#475569]'
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('বন্ধ করুন', 'Close product page')}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#EADFC9] bg-white text-[#0B1623] hover:bg-[#FBF6EB]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 space-y-12">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
          <button
            type="button"
            onClick={onClose}
            className="hover:text-[#0B1623] font-medium"
          >
            {t('হোম', 'Home')}
          </button>
          {displayProduct.category && (
            <>
              <span>/</span>
              <span className="font-semibold text-[#0284C7]">{localizeCategory(displayProduct.category, lang)}</span>
            </>
          )}
          <span>/</span>
          <span className="text-[#0B1623] font-medium truncate max-w-[260px] sm:max-w-md">
            {displayProduct.title}
          </span>
        </nav>

        {/* Top 2-Column Hero: Gallery Left | Purchase Card + Inline COD Order Form Right */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT: Gallery + Thumbnail Strip (Sticky on Desktop) */}
          <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-3">
            <div className="relative bg-[#FBF6EB] border border-[#EADFC9] rounded-2xl p-3 sm:p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 mb-2 pr-14">
                <p className="text-[11px] font-extrabold tracking-wide uppercase text-[#0284C7] truncate">
                  {product.brand || localizeCategory(displayProduct.category, lang) || settings.storeName}
                </p>
              </div>

              <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-white border border-[#EADFC9]/70">
                <ProductMediaArtwork src={activeImage} alt={displayProduct.title} />

                {priceInfo.isFlashSale && (
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white text-xs font-semibold shadow-sm">
                    <Flame className="w-3.5 h-3.5" />
                    {t('ফ্ল্যাশ সেল', 'Flash Sale')}
                    {flashCountdown && (
                      <span className="font-mono ml-1 tabular-nums">
                        {pad2(flashCountdown.hours)}:{pad2(flashCountdown.minutes)}:
                        {pad2(flashCountdown.seconds)}
                      </span>
                    )}
                  </span>
                )}

                {allPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPhotoIdx((i) => (i - 1 + allPhotos.length) % allPhotos.length)
                      }
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-[#EADFC9] text-[#0B1623] shadow-sm flex items-center justify-center hover:bg-white"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPhotoIdx((i) => (i + 1) % allPhotos.length)}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-[#EADFC9] text-[#0B1623] shadow-sm flex items-center justify-center hover:bg-white"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Top-right Cashback Badge */}
              {cashbackAmount > 0 && (
                <div className="pointer-events-none absolute top-3 right-3 px-2.5 sm:px-3 py-1.5 rounded-full bg-emerald-600 text-white shadow-md">
                  <span className="text-[11px] sm:text-xs font-extrabold leading-none tabular-nums whitespace-nowrap">
                    +{formatMoney(cashbackAmount, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                  </span>
                </div>
              )}

              {/* Bottom Controls Bar: Counter + Video + View in 3D */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#334155] text-white text-[11px] font-bold font-mono tabular-nums">
                  {safePhotoIdx + 1}/{Math.max(1, allPhotos.length)}
                </span>

                <div className="flex items-center gap-2">
                  {product.videoLink && (
                    <button
                      type="button"
                      onClick={() => onOpenMedia(product, 'video')}
                      className="h-9 px-3 rounded-lg bg-white border border-[#EADFC9] text-[#0B1623] hover:bg-[#FFF8EB] inline-flex items-center gap-1.5 text-xs font-bold shadow-2xs"
                    >
                      <Video className="w-3.5 h-3.5" />
                      {t('ভিডিও', 'Video')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRotationDeg(-safePhotoIdx * stepAngle);
                      setView3D(true);
                    }}
                    className="h-9 px-3.5 rounded-lg bg-white border-[1.5px] border-[#0B1623] text-[#0B1623] hover:bg-[#0B1623] hover:text-white inline-flex items-center gap-1.5 text-xs font-extrabold transition-colors shadow-2xs"
                  >
                    <Box className="w-4 h-4" />
                    {t('৩ডি-তে দেখুন', 'View in 3D')}
                  </button>
                </div>
              </div>
            </div>

            {/* Thumbnail Strip */}
            {allPhotos.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {allPhotos.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setSelectedPhotoIdx(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl p-1 bg-[#FBF6EB] overflow-hidden border-2 shrink-0 transition-all ${
                      safePhotoIdx === idx
                        ? 'border-[#0B1623] shadow-xs'
                        : 'border-[#EADFC9] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="w-full h-full rounded-lg overflow-hidden bg-white">
                      <ProductMediaArtwork src={url} alt={`${displayProduct.title} ${idx + 1}`} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Purchase Summary Card + Inline Cash on Delivery Form */}
          <div className="lg:col-span-6 space-y-5">
            {/* 1. Primary Purchase Card */}
            <div className="bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold tracking-wide uppercase">
                  {displayProduct.category && (
                    <span className="text-[#0284C7]">{localizeCategory(displayProduct.category, lang)}</span>
                  )}
                  {product.brand && (
                    <>
                      <span className="text-[#CBD5E1]">·</span>
                      <span className="text-[#64748B]">{product.brand}</span>
                    </>
                  )}
                </div>

                <h1
                  id="pdp-title"
                  className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#0B1623] leading-tight"
                >
                  {displayProduct.title}
                </h1>

                {shortExcerpt && (
                  <p className="text-sm text-[#475569] leading-relaxed">{shortExcerpt}</p>
                )}

                {approvedReviews.length > 0 && (
                  <a
                    href="#pdp-reviews"
                    className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0B1623]"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-mono font-bold text-[#0B1623]">
                      {avgRating.toFixed(1)}
                    </span>
                    <span>({approvedReviews.length} reviews)</span>
                  </a>
                )}
              </div>

              {/* Price Sticker Row */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <span className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#FFD600] text-[#0B1623] font-extrabold text-2xl sm:text-[28px] leading-none tabular-nums -rotate-2 shadow-[0_2px_0_rgba(11,22,35,0.16)]">
                  {formatMoney(priceInfo.effectivePrice, settings.currencySymbol)}
                </span>
                {cashbackAmount > 0 && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums">
                    +{formatMoney(cashbackAmount, settings.currencySymbol)} {t('ক্যাশব্যাক ওয়ালেটে পাবেন', 'wallet cashback')}
                  </span>
                )}
              </div>

              {/* Stock Status Line */}
              <div className="flex items-center gap-2 text-xs font-bold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOutOfStock
                      ? 'bg-rose-500'
                      : isLowStock
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
                <span
                  className={
                    isOutOfStock
                      ? 'text-rose-700'
                      : isLowStock
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }
                >
                  {isOutOfStock
                    ? t('স্টক শেষ', 'Out of stock')
                    : isLowStock
                      ? t(`স্টক সীমিত · মাত্র ${activeStock}টি বাকি`, `Low stock · Only ${activeStock} left`)
                      : t(`স্টকে আছে (${activeStock}টি)`, `In stock (${activeStock} available)`)}
                </span>
              </div>

              {/* Color Variant Picker */}
              {productColors.length > 0 && (
                <div className="border-t border-[#EADFC9] pt-4 space-y-2.5">
                  <p className="text-xs font-semibold text-[#64748B]">
                    {t('রঙ', 'Color')}:{' '}
                    <span className="font-bold text-[#0B1623]">
                      {activeColor ? localizeColorName(activeColor.name, lang) : ''}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {productColors.map((color, idx) => {
                      const cStock = getActiveVariantStock(product, color);
                      const cOut = cStock <= 0;
                      const cLabel = localizeColorName(color.name, lang);
                      return (
                        <button
                          key={`${color.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedColorIdx(idx);
                            setQty(1);
                            setRestockDone(false);
                            if (color.imageUrl) {
                              const imgIdx = allPhotos.indexOf(color.imageUrl.trim());
                              if (imgIdx >= 0) setSelectedPhotoIdx(imgIdx);
                            }
                          }}
                          aria-pressed={safeColorIdx === idx}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            cOut ? 'opacity-60' : ''
                          } ${
                            safeColorIdx === idx
                              ? 'border-[#0B1623] bg-[#FBF6EB] text-[#0B1623]'
                              : 'border-[#EADFC9] bg-white text-[#475569] hover:border-[#0B1623]/40'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-black/25 shrink-0"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span>{cLabel}</span>
                          {typeof color.stock === 'number' && (
                            <span
                              className={`text-[10px] font-mono ${
                                cOut ? 'text-rose-600 font-bold' : 'text-[#64748B]'
                              }`}
                            >
                              {cOut ? t('(স্টক শেষ)', '(out)') : `(${cStock})`}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Actions OR Restock Alert */}
              {isOutOfStock ? (
                <div className="border-t border-[#EADFC9] pt-4">
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                    <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                      <BellRing className="w-4 h-4" />
                      এই পণ্য/রঙের স্টক শেষ — আসলে জানতে চান?
                    </p>
                    {restockDone ? (
                      <p className="text-xs text-emerald-700 font-medium">
                        ধন্যবাদ! স্টকে আসলেই আপনার নম্বরে যোগাযোগ করা হবে।
                      </p>
                    ) : (
                      <form onSubmit={handleRestockSubmit} className="flex gap-2">
                        <input
                          type="tel"
                          required
                          maxLength={30}
                          value={restockPhone}
                          onChange={(e) => setRestockPhone(e.target.value)}
                          placeholder="আপনার মোবাইল নম্বর"
                          className="flex-1 px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg text-[#0B1623]"
                        />
                        <button
                          type="submit"
                          disabled={restockSaving}
                          className="px-3.5 py-2 text-xs font-bold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] disabled:opacity-60 shrink-0"
                        >
                          {restockSaving ? 'পাঠাচ্ছে...' : 'আমাকে জানান'}
                        </button>
                      </form>
                    )}
                    {restockError && <p className="text-xs text-red-700">{restockError}</p>}
                  </div>
                </div>
              ) : (
                <div className="border-t border-[#EADFC9] pt-4 space-y-2.5">
                  {/* Qty + Add to Cart Side-by-Side */}
                  <div className="flex items-stretch gap-2.5">
                    <div className="inline-flex items-center border border-[#EADFC9] bg-white rounded-xl h-11 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="w-10 h-full flex items-center justify-center text-[#0B1623] hover:bg-[#FBF6EB] rounded-l-xl"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-sm font-mono font-bold tabular-nums text-[#0B1623]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(Math.max(1, activeStock), q + 1))}
                        aria-label="Increase quantity"
                        className="w-10 h-full flex items-center justify-center text-[#0B1623] hover:bg-[#FBF6EB] rounded-r-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAddToCart(product, qty, activeColor?.name)}
                      className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-extrabold bg-[#0B1623] hover:bg-[#16273B] text-white rounded-xl transition-colors whitespace-nowrap"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      {t('কার্টে যোগ করুন', 'Add to cart')}
                    </button>
                  </div>

                  {/* Full-width Orange Buy Now Button */}
                  <button
                    type="button"
                    onClick={scrollToCodForm}
                    className="w-full h-11 inline-flex items-center justify-center gap-1.5 px-4 text-sm font-extrabold bg-[#FF6F00] hover:bg-[#E65C00] text-[#0B1623] rounded-xl transition-colors shadow-2xs"
                  >
                    <Zap className="w-4 h-4" />
                    {t('এখনই অর্ডার করুন', 'Buy now')}
                  </button>

                  {/* 2-Column Call & WhatsApp Row */}
                  {(cleanPhoneHref || waOrderUrl) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                      {cleanPhoneHref && (
                        <a
                          href={cleanPhoneHref}
                          className="h-10 inline-flex items-center justify-center gap-2 px-3 rounded-xl border border-[#EADFC9] bg-white hover:bg-[#FBF6EB] text-xs font-bold text-[#0B1623] transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#0B1623]" />
                          {t('কল করে অর্ডার', 'Call to order')}
                        </a>
                      )}
                      {waOrderUrl && (
                        <a
                          href={waOrderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-10 inline-flex items-center justify-center gap-2 px-3 rounded-xl border border-[#EADFC9] bg-white hover:bg-[#FBF6EB] text-xs font-bold text-[#0B1623] transition-colors"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5 text-[#16A34A]" />
                          {t('হোয়াটসঅ্যাপে অর্ডার', 'Order on WhatsApp')}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Bullet Highlights Box */}
              <ul className="bg-[#FBF6EB] border border-[#EADFC9] rounded-xl p-3.5 space-y-1.5 text-xs text-[#334155]">
                {detailBullets.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#FF6F00] shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 2. Inline "Order with cash on delivery" Form */}
            {!isOutOfStock && (
              <div
                ref={codFormRef}
                id="cod-order-form"
                className="bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[#0B1623]">
                    {t('ক্যাশ অন ডেলিভারিতে অর্ডার করুন', 'Order with cash on delivery')}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {t('আপনার তথ্য দিন। পাঠানোর আগে আমরা কল করে কনফার্ম করবো।', 'Fill in your details. We call to confirm before sending.')}
                  </p>
                </div>

                {codSuccess ? (
                  <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-emerald-900">
                          {t('অর্ডার নিশ্চিত হয়েছে! ধন্যবাদ।', 'Order confirmed! Thank you for ordering.')}
                        </p>
                        <p className="text-xs text-emerald-800">
                          {t('অর্ডার নম্বর:', 'Order number:')}{' '}
                          <span className="font-mono font-extrabold text-[#0B1623]">
                            #{codSuccess.orderNumber}
                          </span>
                        </p>
                        <p className="text-xs text-emerald-700">
                          {t(
                            `শীঘ্রই ${codSuccess.phone} নম্বরে কল করে অর্ডারটি কনফার্ম করা হবে।`,
                            `We will call ${codSuccess.phone} shortly to confirm delivery.`
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onOpenTracking && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenTracking(codSuccess.orderNumber, codSuccess.phone);
                          }}
                          className="h-9 px-4 rounded-lg bg-[#0B1623] text-white text-xs font-extrabold hover:bg-[#16273B]"
                        >
                          {t('অর্ডার ট্র্যাক করুন', 'Track order')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCodSuccess(null)}
                        className="h-9 px-4 rounded-lg border border-emerald-300 bg-white text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                      >
                        {t('আরেকটি অর্ডার করুন', 'Place another order')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCodSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#334155]">{t('আপনার নাম *', 'Your name *')}</span>
                        <input
                          ref={codNameInputRef}
                          type="text"
                          required
                          maxLength={80}
                          value={codName}
                          onChange={(e) => setCodName(e.target.value)}
                          placeholder={t('পূর্ণ নাম', 'Full name')}
                          className="w-full h-10 px-3 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#334155]">{t('মোবাইল নম্বর *', 'Mobile number *')}</span>
                        <input
                          type="tel"
                          required
                          maxLength={20}
                          value={codPhone}
                          onChange={(e) => setCodPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full h-10 px-3 text-xs font-mono bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#334155]">{t('জেলা', 'District')}</span>
                        <select
                          value={codDistrict}
                          onChange={(e) => {
                            const dist = e.target.value;
                            setCodDistrict(dist);
                            setCodZone(dist === 'Dhaka' ? 'inside_dhaka' : 'outside_dhaka');
                          }}
                          className="w-full h-10 px-3 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                        >
                          {BD_DISTRICTS.map((dist) => (
                            <option key={dist} value={dist}>
                              {dist}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-bold text-[#334155]">{t('থানা / এলাকা', 'Thana / Area')}</span>
                        <input
                          type="text"
                          maxLength={60}
                          value={codThana}
                          onChange={(e) => setCodThana(e.target.value)}
                          placeholder={t('যেমন: মিরপুর, ধানমন্ডি', 'e.g. Mirpur, Dhanmondi')}
                          className="w-full h-10 px-3 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#334155]">{t('সম্পূর্ণ ঠিকানা *', 'Full address *')}</span>
                      <input
                        type="text"
                        required
                        maxLength={240}
                        value={codAddress}
                        onChange={(e) => setCodAddress(e.target.value)}
                        placeholder={t('বাসা, রোড, ব্লক বা গ্রাম', 'House, road, block or village')}
                        className="w-full h-10 px-3 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#334155]">{t('ইমেইল (ঐচ্ছিক)', 'Email (optional)')}</span>
                      <input
                        type="email"
                        maxLength={120}
                        value={codEmail}
                        onChange={(e) => setCodEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-10 px-3 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                      />
                    </label>

                    {/* 2 Delivery Zone Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCodZone('inside_dhaka')}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                          codZone === 'inside_dhaka'
                            ? 'border-[#0B1623] bg-[#FBF6EB] ring-1 ring-[#0B1623]'
                            : 'border-[#EADFC9] bg-white hover:border-[#0B1623]/40'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-extrabold text-[#0B1623]">{t('ঢাকা সিটির ভেতরে', 'Inside Dhaka City')}</p>
                          <p className="text-[11px] text-[#64748B]">{t('১-২ দিন', '1-2 days')}</p>
                        </div>
                        <span className="text-xs font-extrabold font-mono text-[#0B1623] tabular-nums">
                          {isFreeDelivery
                            ? t('ফ্রি', 'Free')
                            : formatMoney(feeInsideDhaka, settings.currencySymbol)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCodZone('outside_dhaka')}
                        className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                          codZone === 'outside_dhaka'
                            ? 'border-[#0B1623] bg-[#FBF6EB] ring-1 ring-[#0B1623]'
                            : 'border-[#EADFC9] bg-white hover:border-[#0B1623]/40'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-extrabold text-[#0B1623]">{t('ঢাকার বাইরে', 'Outside Dhaka City')}</p>
                          <p className="text-[11px] text-[#64748B]">{t('৩-৪ দিন', '3-4 days')}</p>
                        </div>
                        <span className="text-xs font-extrabold font-mono text-[#0B1623] tabular-nums">
                          {isFreeDelivery
                            ? t('ফ্রি', 'Free')
                            : formatMoney(feeOutsideDhaka, settings.currencySymbol)}
                        </span>
                      </button>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-[#334155]">{t('নোট (ঐচ্ছিক)', 'Note (optional)')}</span>
                      <textarea
                        rows={2}
                        maxLength={240}
                        value={codNote}
                        onChange={(e) => setCodNote(e.target.value)}
                        placeholder={t('ডেলিভারি সময় বা লোকেশন নোট...', 'Delivery timing or landmark note...')}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623] focus:outline-none focus:border-[#0B1623]"
                      />
                    </label>

                    {/* Order Summary Box */}
                    <div className="bg-[#FBF6EB] border border-[#EADFC9] rounded-xl p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between text-[#475569]">
                        <span>
                          {t('পণ্য', 'Products')} ({qty}× {formatMoney(priceInfo.effectivePrice, settings.currencySymbol)})
                        </span>
                        <span className="font-mono font-bold text-[#0B1623] tabular-nums">
                          {formatMoney(productsSubtotal, settings.currencySymbol)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#475569]">
                        <span>
                          {t('ডেলিভারি', 'Delivery')} (
                          {codZone === 'inside_dhaka'
                            ? t('ঢাকার ভেতরে', 'Inside Dhaka')
                            : t('ঢাকার বাইরে', 'Outside Dhaka')}
                          )
                        </span>
                        <span className="font-mono font-bold text-[#0B1623] tabular-nums">
                          {finalDeliveryFee === 0
                            ? t('ফ্রি', 'Free')
                            : formatMoney(finalDeliveryFee, settings.currencySymbol)}
                        </span>
                      </div>
                      <div className="pt-2.5 border-t border-[#EADFC9] flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#0B1623]">
                          {t('মোট, ডেলিভারির সময় পরিশোধ', 'Total, pay on delivery')}
                        </span>
                        <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FFD600] text-[#0B1623] font-extrabold text-lg font-mono tabular-nums -rotate-1 shadow-[0_2px_0_rgba(11,22,35,0.14)]">
                          {formatMoney(codTotal, settings.currencySymbol)}
                        </span>
                      </div>
                      {totalOrderCashback > 0 && (
                        <div className="flex items-center justify-between text-emerald-700 font-bold pt-1">
                          <span>{t('ক্যাশব্যাক (ওয়ালেট)', 'Cashback (wallet)')}</span>
                          <span className="font-mono tabular-nums">
                            +{formatMoney(totalOrderCashback, settings.currencySymbol)}
                          </span>
                        </div>
                      )}
                    </div>

                    {codError && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {codError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={codSubmitting}
                      className="w-full h-12 rounded-xl bg-[#FF6F00] hover:bg-[#E65C00] text-[#0B1623] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-60"
                    >
                      {codSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {t('অর্ডার নিশ্চিত করুন', 'Confirm order')} · {formatMoney(codTotal, settings.currencySymbol)}
                    </button>

                    <p className="text-[11px] text-center text-[#64748B]">
                      {t('কোনো অগ্রিম পেমেন্ট নেই। পণ্য চেক করে তারপর টাকা দিন।', 'No advance payment. Check the product, then pay.')}
                    </p>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 2-Column Product Details + Specs Table Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 pt-6 border-t border-[#EADFC9]">
          {/* Left: Full Description + Good For + How to Use */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#0B1623]">{t('পণ্যের বিবরণ', 'Product details')}</h2>
              <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {parsedDesc.bodyText || displayProduct.title}
              </p>

              {parsedDesc.headlineLines.length > 0 && (
                <div className="pt-3 border-t border-[#EADFC9] space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0284C7]">
                    {t('মূল বৈশিষ্ট্য', 'Key highlights')}
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#334155]">
                    {parsedDesc.headlineLines.map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#FF6F00] font-bold">•</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#FBF6EB] border border-[#EADFC9] rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-extrabold text-[#0B1623]">{t('কাদের জন্য উপযোগী', 'Good for')}</h3>
                <ul className="space-y-1.5 text-xs text-[#475569] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
                    <span>{t('বাসা, অফিস বা ভ্রমণে প্রতিদিনের ব্যবহারের জন্য', 'Everyday use at home, office, or travel')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
                    <span>{t('সারা বাংলাদেশে দ্রুত ক্যাশ অন ডেলিভারিতে উপহারের জন্য', 'Gifting with fast cash-on-delivery across Bangladesh')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
                    <span>{t('পণ্য দেখে তারপর পেমেন্ট করতে চান এমন ক্রেতাদের জন্য', 'Buyers who want to inspect before paying')}</span>
                  </li>
                </ul>
              </div>

              <div className="bg-[#FBF6EB] border border-[#EADFC9] rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-extrabold text-[#0B1623]">{t('কীভাবে অর্ডার ও রিসিভ করবেন', 'How to order & receive')}</h3>
                <ol className="space-y-1.5 text-xs text-[#475569] leading-relaxed list-decimal list-inside">
                  <li>{t('উপরের ক্যাশ অন ডেলিভারি ফর্মটি পূরণ করুন', 'Fill in the cash-on-delivery form above')}</li>
                  <li>{t('অর্ডার ও ঠিকানা কনফার্ম করতে আমরা কল করবো', 'We call you to confirm your order & address')}</li>
                  <li>{t('ঢাকায় ১-২ দিন ও বাইরে ৩-৪ দিনে পণ্য পৌঁছাবে', 'Receive in 1-2 days (Dhaka) or 3-4 days (outside)')}</li>
                  <li>{t('পণ্য হাতে পেয়ে যাচাই করে টাকা পরিশোধ করুন', 'Check the product on arrival, then pay')}</li>
                </ol>
              </div>
            </div>
          </div>

          {/* Right: Specs Table + In the Box */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#FBF6EB] border-b border-[#EADFC9]">
                <h2 className="text-base font-extrabold text-[#0B1623]">{t('স্পেসিফিকেশন', 'Specifications')}</h2>
              </div>
              <dl className="divide-y divide-[#EADFC9]">
                {specRows.map((row) => (
                  <div
                    key={row.label}
                    className="px-5 py-3 grid grid-cols-12 gap-3 text-xs items-start"
                  >
                    <dt className="col-span-5 font-semibold text-[#64748B]">{row.label}</dt>
                    <dd className="col-span-7 font-bold text-[#0B1623] text-right">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="bg-[#FBF6EB] border border-[#EADFC9] rounded-2xl p-5 space-y-2.5">
              <h3 className="text-sm font-extrabold text-[#0B1623] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#FF6F00]" />
                {t('বক্সে যা থাকছে', 'In the box')}
              </h3>
              <ul className="space-y-1.5 text-xs text-[#334155]">
                <li className="flex items-start gap-2">
                  <span className="text-[#0B1623] font-bold">•</span>
                  <span>
                    {qty} × {displayProduct.title}
                    {activeColor ? ` (${localizeColorName(activeColor.name, lang)})` : ''}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#0B1623] font-bold">•</span>
                  <span>{t('সুরক্ষিত প্যাকেজিং', 'Safe protective packaging')}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#0B1623] font-bold">•</span>
                  <span>{t('অর্ডার ইনভয়েস ও এক্সচেঞ্জ সাপোর্ট তথ্য', 'Order invoice & exchange support info')}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Customer Reviews Section (preserves verified-buyer gate + admin edit/delete) */}
        <section id="pdp-reviews" className="pt-8 border-t border-[#EADFC9] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-[#0B1623]">
                {t('ক্রেতাদের রিভিউ', 'Customer reviews')} ({approvedReviews.length})
              </h2>
              {approvedReviews.length > 0 && (
                <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1">
                  {t('গড় রেটিং:', 'Average rating:')}{' '}
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-mono font-bold text-[#0B1623]">
                    {avgRating.toFixed(1)}/5
                  </span>
                </p>
              )}
            </div>
          </div>

          {onSubmitReview &&
            (canSubmitReview ? (
              <form
                onSubmit={handleReviewSubmit}
                className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF7] border border-[#EADFC9] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#0B1623]">আপনার রিভিউ লিখুন</p>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    {verifiedGuestOrder
                      ? `যাচাইকৃত অর্ডার #${verifiedGuestOrder.orderNumber}`
                      : matchingSignedInOrder
                        ? `যাচাইকৃত অর্ডার #${matchingSignedInOrder.orderNumber}`
                        : 'অ্যাডমিন রিভিউ'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="আপনার নাম"
                    className="px-3 py-2 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623]"
                  />
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-[#475569] mr-1">রেটিং:</span>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        aria-label={`${star} স্টার`}
                        className="p-0.5"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= reviewRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-[#D6C9B0]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  required
                  maxLength={800}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="পণ্যটি কেমন লেগেছে লিখুন..."
                  className="w-full px-3 py-2 text-xs bg-white border border-[#EADFC9] rounded-lg text-[#0B1623]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#EADFC9] bg-white text-[#0B1623] rounded-lg cursor-pointer hover:bg-[#FBF6EB]">
                      <Upload className="w-3.5 h-3.5" />
                      ছবি যুক্ত করুন
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleReviewPhotoPick}
                        className="hidden"
                      />
                    </label>
                    {reviewPhotoDataUrl && (
                      <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[#EADFC9]">
                        <img
                          src={reviewPhotoDataUrl}
                          alt="প্রিভিউ"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setReviewPhotoDataUrl('')}
                          className="absolute top-0 right-0 bg-black/70 text-white p-0.5"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={reviewSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] disabled:opacity-60"
                  >
                    {reviewSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    রিভিউ জমা দিন
                  </button>
                </div>
                {reviewError && <p className="text-xs text-red-700">{reviewError}</p>}
                {reviewSuccess && <p className="text-xs text-emerald-700">{reviewSuccess}</p>}
              </form>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FFFDF7] border border-[#EADFC9] space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-[#FF6F00]" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-[#0B1623]">
                      শুধুমাত্র অর্ডার করা ক্রেতারা রিভিউ দিতে পারবেন
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      আপনি যদি এই স্টোর থেকে অর্ডার করে থাকেন, অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে যাচাই করুন:
                    </p>
                  </div>
                </div>

                {recentGuestOrders.length > 0 && onVerifyGuestOrder && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#64748B]">আপনার সাম্প্রতিক অর্ডার:</span>
                    {recentGuestOrders.slice(0, 3).map((ref) => (
                      <button
                        key={`${ref.orderNumber}-${ref.phone}`}
                        type="button"
                        disabled={verifyingOrder}
                        onClick={() => {
                          setVerifyOrderNumber(ref.orderNumber);
                          setVerifyPhone(ref.phone);
                          void handleVerifyOrderClick(ref.orderNumber, ref.phone);
                        }}
                        className="px-2.5 py-1 rounded-full border border-[#EADFC9] bg-white text-[11px] font-mono font-bold text-[#0B1623] hover:border-[#FF6F00] disabled:opacity-50"
                      >
                        #{ref.orderNumber} যাচাই করুন
                      </button>
                    ))}
                  </div>
                )}

                {onVerifyGuestOrder && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={verifyOrderNumber}
                      onChange={(e) => setVerifyOrderNumber(e.target.value)}
                      placeholder="অর্ডার নম্বর (যেমন: ORD-...)"
                      className="px-3 py-2 text-xs font-mono bg-white border border-[#EADFC9] rounded-lg text-[#0B1623]"
                    />
                    <input
                      type="tel"
                      value={verifyPhone}
                      onChange={(e) => setVerifyPhone(e.target.value)}
                      placeholder="অর্ডারের মোবাইল নম্বর"
                      className="px-3 py-2 text-xs font-mono bg-white border border-[#EADFC9] rounded-lg text-[#0B1623]"
                    />
                    <button
                      type="button"
                      disabled={verifyingOrder}
                      onClick={() => void handleVerifyOrderClick()}
                      className="px-4 py-2 text-xs font-extrabold bg-[#FF6F00] text-[#0B1623] rounded-lg hover:bg-[#E56200] inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {verifyingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      অর্ডার যাচাই করুন
                    </button>
                  </div>
                )}
                {verifyError && <p className="text-xs text-red-700">{verifyError}</p>}
              </div>
            ))}

          {productReviews.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              {t('এখনো কোনো রিভিউ নেই — প্রথম রিভিউটি আপনিই দিন।', 'No reviews yet — be the first to write one.')}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {productReviews.map((rev) => {
                const pic = rev.photoDataUrl || rev.photoUrl || '';
                const isEditing = editingReviewId === rev.id;
                return (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl bg-[#FFFDF7] border border-[#EADFC9] space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editReviewDraft.reviewerName}
                          onChange={(e) =>
                            setEditReviewDraft((d) => ({ ...d, reviewerName: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#EADFC9] rounded-lg"
                        />
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setEditReviewDraft((d) => ({ ...d, rating: n }))}
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  n <= editReviewDraft.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-[#D6C9B0]'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={editReviewDraft.comment}
                          onChange={(e) =>
                            setEditReviewDraft((d) => ({ ...d, comment: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#EADFC9] rounded-lg"
                        />
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#334155]">
                          <input
                            type="checkbox"
                            checked={editReviewDraft.approved}
                            onChange={(e) =>
                              setEditReviewDraft((d) => ({ ...d, approved: e.target.checked }))
                            }
                          />
                          {t('প্রকাশিত', 'Published')}
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewActionBusyId === rev.id}
                            onClick={() => void handleSaveReviewEdit(rev.id)}
                            className="px-3 py-1.5 text-xs font-bold bg-[#0B1623] text-white rounded-lg"
                          >
                            {t('সেভ করুন', 'Save')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReviewId(null)}
                            className="px-3 py-1.5 text-xs font-bold border border-[#EADFC9] bg-white rounded-lg"
                          >
                            {t('বাতিল', 'Cancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-bold text-[#0B1623] truncate">
                              {rev.reviewerName}
                            </p>
                            {rev.verifiedPurchase && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold shrink-0">
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                {t('ক্রেতা', 'Buyer')}
                              </span>
                            )}
                            {!rev.approved && isAdmin && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                                {t('লুকানো', 'Hidden')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3 h-3 ${
                                  n <= rev.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-[#E5D9C3]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-[#334155] leading-relaxed">{rev.comment}</p>
                        {pic && (
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(pic)}
                            className="w-16 h-16 rounded-lg overflow-hidden border border-[#EADFC9]"
                          >
                            <img src={pic} alt="Review photo" className="w-full h-full object-cover" />
                          </button>
                        )}
                        {isAdmin && (onUpdateReview || onDeleteReview) && (
                          <div className="pt-2 border-t border-[#EADFC9] flex items-center gap-2">
                            {onUpdateReview && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReviewId(rev.id);
                                  setEditReviewDraft({
                                    reviewerName: rev.reviewerName,
                                    rating: rev.rating,
                                    comment: rev.comment,
                                    approved: rev.approved,
                                  });
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B1623] hover:text-[#FF6F00]"
                              >
                                <Pencil className="w-3 h-3" />
                                {t('এডিট', 'Edit')}
                              </button>
                            )}
                            {onDeleteReview && (
                              <button
                                type="button"
                                disabled={reviewActionBusyId === rev.id}
                                onClick={() => void handleDeleteReviewClick(rev.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700"
                              >
                                <Trash2 className="w-3 h-3" />
                                {t('ডিলিট', 'Delete')}
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* More from {Category} Grid */}
        {relatedProducts.length > 0 && (
          <section className="pt-8 border-t border-[#EADFC9] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B1623]">
                {t(
                  `আরও ${localizeCategory(displayProduct.category || '', lang) || 'জনপ্রিয় পণ্য'}`,
                  `More from ${product.category || 'our store'}`
                )}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-extrabold text-[#0284C7] hover:underline shrink-0"
              >
                {t('সব পণ্য দেখুন', 'View all products')}
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 border-t border-l border-[#EADFC9] rounded-xl overflow-hidden bg-[#FBF6EB]">
              {relatedProducts.map((item) => {
                const displayItem = localizedRelatedMap.get(item.id) || item;
                const img = getPrimaryProductImage(item);
                const info = getEffectiveProductPrice(item, undefined, nowMs);
                const itemCashback = info.cashbackAmount;
                const itemStock = getActiveVariantStock(item, undefined);
                const itemOos = item.status === 'out_of_stock' || itemStock <= 0;

                return (
                  <article
                    key={item.id}
                    className="group bg-[#FBF6EB] border-r border-b border-[#EADFC9] flex flex-col transition-colors hover:bg-[#FFFDF7]"
                  >
                    <div className="relative p-2.5 sm:p-3.5 border-b border-[#EADFC9]">
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectProduct) {
                            onSelectProduct(item);
                          }
                        }}
                        className="block relative aspect-square w-full overflow-hidden rounded-lg bg-white text-left"
                      >
                        <ProductMediaArtwork
                          src={img}
                          alt={displayItem.title}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      {itemCashback > 0 && (
                        <div className="pointer-events-none absolute top-3.5 right-3.5 px-2 py-1 rounded-full bg-emerald-600 text-white shadow-sm">
                          <span className="text-[10px] font-extrabold leading-none tabular-nums whitespace-nowrap">
                            +{formatMoney(itemCashback, settings.currencySymbol)}
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectProduct) {
                            onSelectProduct(item);
                          }
                        }}
                        className="absolute bottom-4 right-4 h-7 px-2 rounded-md bg-white/95 border border-[#EADFC9] text-[10px] font-extrabold text-[#0B1623] inline-flex items-center gap-1 shadow-2xs hover:bg-[#0B1623] hover:text-white transition-colors"
                      >
                        <Box className="w-3 h-3" />
                        3D
                      </button>
                    </div>

                    <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#0284C7] truncate">
                          {item.brand || localizeCategory(displayItem.category, lang)}
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectProduct?.(item)}
                          className="text-left text-xs sm:text-[13px] font-extrabold text-[#0B1623] line-clamp-2 leading-snug hover:text-[#FF6F00] transition-colors"
                        >
                          {displayItem.title}
                        </button>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FFD600] text-[#0B1623] font-extrabold text-sm tabular-nums -rotate-2 shadow-[0_1px_0_rgba(11,22,35,0.14)]">
                            {formatMoney(info.effectivePrice, settings.currencySymbol)}
                          </span>
                          {itemCashback > 0 && (
                            <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                              +{formatMoney(itemCashback, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={itemOos}
                          onClick={() => onAddToCart(item, 1)}
                          aria-label={`Add ${item.title} to cart`}
                          className="w-9 h-9 rounded-lg bg-[#0B1623] hover:bg-[#16273B] text-white flex items-center justify-center shrink-0 disabled:opacity-45"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectProduct?.(item)}
                          className="flex-1 h-9 rounded-lg bg-[#FF6F00] hover:bg-[#E65C00] text-[#0B1623] text-xs font-extrabold transition-colors"
                        >
                          {itemOos ? t('দেখুন', 'View') : t('অর্ডার করুন', 'Order now')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* 4-Item Trust Bar */}
      <section className="bg-[#FFFDF7] border-t border-[#EADFC9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#FF6F00]" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#0B1623]">{t('পেমেন্ট', 'Payment')}</p>
              <p className="text-[11px] text-[#64748B]">
                {t('ক্যাশ অন ডেলিভারি। পণ্য হাতে পেয়ে টাকা দিন।', 'Cash on delivery. Pay when the product arrives.')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4 text-[#FF6F00]" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#0B1623]">{t('ডেলিভারি চার্জ', 'Delivery charge')}</p>
              <p className="text-[11px] text-[#64748B]">
                {t('ঢাকা সিটির ভেতরে', 'Inside Dhaka City')} {formatMoney(feeInsideDhaka, settings.currencySymbol)},{' '}
                {t('বাইরে', 'outside')} {formatMoney(feeOutsideDhaka, settings.currencySymbol)}.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4 text-[#FF6F00]" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#0B1623]">{t('ডেলিভারি সময়', 'Delivery time')}</p>
              <p className="text-[11px] text-[#64748B]">
                {t('ঢাকা সিটিতে ১-২ দিন, ঢাকার বাইরে ৩-৪ দিন।', '1-2 days in Dhaka City, 3-4 days outside.')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FBF6EB] border border-[#EADFC9] flex items-center justify-center shrink-0">
              <RefreshCw className="w-4 h-4 text-[#FF6F00]" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#0B1623]">{t('এক্সচেঞ্জ', 'Exchange')}</p>
              <p className="text-[11px] text-[#64748B]">
                {t('৭ দিনের মধ্যে সহজ এক্সচেঞ্জ সুবিধা।', 'Easy exchange within 7 days.')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Navy Footer (#0A1628) using dynamic store settings */}
      <footer className="bg-[#0A1628] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-3">
              <div className="inline-flex items-center gap-2.5">
                {storeLogo && (
                  <img
                    src={storeLogo}
                    alt={settings.storeName}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-8 h-8 rounded-lg object-cover border border-white/15"
                  />
                )}
                <span className="text-lg font-extrabold tracking-tight text-white">
                  {settings.storeName}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#94A3B8] max-w-xs">
                {settings.tagline || settings.heroSubtitle}
              </p>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-white">
                {t('ক্যাটালগ', 'Catalogue')}
              </h3>
              <ul className="space-y-2 text-xs">
                {categoryCounts.slice(0, 5).map(([cat, count]) => (
                  <li key={cat} className="flex items-baseline gap-2 text-[#CBD5E1]">
                    <span className="shrink-0">{cat}</span>
                    <span className="flex-1 border-b border-dotted border-[#2A3D52]" />
                    <span className="font-mono font-bold text-white tabular-nums">{count}</span>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-bold text-[#FFD600] hover:underline"
                  >
                    {t('সব পণ্য', 'All products')}
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-white">{t('সাহায্য', 'Help')}</h3>
              <ul className="space-y-2 text-xs text-[#CBD5E1]">
                <li>
                  <button type="button" onClick={onClose} className="hover:text-white">
                    {t('স্টোরে ফিরে যান', 'Back to store')}
                  </button>
                </li>
                {onOpenTracking && (
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTracking();
                      }}
                      className="hover:text-white"
                    >
                      {t('অর্ডার ট্র্যাক করুন', 'Track your order')}
                    </button>
                  </li>
                )}
                <li>
                  <a href="#cod-order-form" className="hover:text-white">
                    {t('ক্যাশ অন ডেলিভারি', 'Cash on delivery')}
                  </a>
                </li>
                <li>
                  <a href="#pdp-reviews" className="hover:text-white">
                    {t('রিভিউ', 'Reviews')}
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-white">{t('যোগাযোগ', 'Contact')}</h3>
              <ul className="space-y-2 text-xs text-[#CBD5E1]">
                {cleanPhoneHref && (
                  <li>
                    <a
                      href={cleanPhoneHref}
                      className="inline-flex items-center gap-2 text-white font-mono font-semibold hover:text-[#FFD600]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#94A3B8]" />
                      {settings.contactPhone}
                    </a>
                  </li>
                )}
                {waOrderUrl && (
                  <li>
                    <a
                      href={waOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-white font-mono font-semibold hover:text-[#4ADE80]"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-[#22C55E]" />
                      {settings.contactPhone}
                    </a>
                  </li>
                )}
                {settings.contactEmail && (
                  <li>
                    <a
                      href={`mailto:${settings.contactEmail}`}
                      className="inline-flex items-center gap-2 text-[#CBD5E1] hover:text-white break-all"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                      {settings.contactEmail}
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-[#1E2F42] text-[11px] text-[#64748B]">
            © {new Date().getFullYear()} {settings.storeName} · All rights reserved.
          </div>
        </div>
      </footer>

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <img
            src={lightboxPhoto}
            alt="Review photo enlarged"
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
