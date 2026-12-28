import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  ExternalLink,
  Film,
  Flame,
  Gift,
  Globe,
  Image as ImageIcon,
  Info,
  Key,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Minus,
  Moon,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Sun,
  Trash2,
  TrendingUp,
  Trophy,
  Truck,
  UserPlus,
  Users,
  Video,
  Wallet,
  Warehouse,
  X,
  Zap,
} from 'lucide-react';
import {
  DeliveryZone,
  MobilePaymentProvider,
  OrderStatus,
  Product,
  ResellerDeliveryChargeRule,
  ResellerModerator,
  ResellerOrder,
  ResellerOrderItem,
  ResellerPackageRequest,
  ResellerPackageTier,
  ResellerProductRequest,
  ResellerProductRequestStatus,
  ResellerWalletEntry,
  ResellerWithdrawal,
  ResellerWithdrawalMethod,
  ResellerWithdrawalStatus,
  SellerProfile,
  StoreNotification,
  StoreSettings,
} from '../types';
import { formatMoney, resolveDisplayImageUrl } from '../lib/media';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { getCountdownParts, getDeliveryFees, getEffectiveProductPrice } from '../lib/commerce';
import { PackageTierSpec, parseResellerPackages } from '../lib/resellerPackages';
import { WhatsAppIcon } from './WhatsAppIcon';
import { ResellerOrderBuilder, getResellerBasePrice } from './ResellerOrderBuilder';
import { ProfitAnalyticsCard } from './ProfitAnalyticsCard';

type ResellerTab =
  | 'overview'
  | 'products'
  | 'wholesale'
  | 'media'
  | 'request'
  | 'orders'
  | 'wallet'
  | 'withdraw'
  | 'membership'
  | 'perks'
  | 'marketing'
  | 'videos'
  | 'notifications'
  | 'community'
  | 'guide'
  | 'api'
  | 'moderators';

interface SavedProductRequest {
  id: string;
  name: string;
  imageUrl?: string;
  details: string;
  buyPrice?: string;
  sellPrice?: string;
  supplierLink?: string;
  note?: string;
  createdAt: string;
}

interface SellerPanelProps {
  seller: SellerProfile;
  isModerator?: boolean;
  activeModerator?: ResellerModerator | null;
  products: Product[];
  resellerOrders: ResellerOrder[];
  withdrawals?: ResellerWithdrawal[];
  productRequests?: ResellerProductRequest[];
  walletEntries?: ResellerWalletEntry[];
  packageRequests?: ResellerPackageRequest[];
  moderators?: ResellerModerator[];
  notifications?: StoreNotification[];
  settings: StoreSettings;
  categories: string[];
  onExit: () => void;
  onSignOut: () => Promise<void>;
  onCreateResellerOrder: (payload: {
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
  }) => Promise<string>;
  onCancelResellerOrder: (orderId: string) => Promise<void>;
  onCreateWithdrawal?: (payload: {
    method: ResellerWithdrawalMethod;
    accountNumber: string;
    amount: number;
    note?: string;
  }) => Promise<void>;
  onCreateProductRequest?: (payload: {
    name: string;
    imageUrl?: string;
    details: string;
    buyPrice?: string;
    sellPrice?: string;
    supplierLink?: string;
    note?: string;
  }) => Promise<void>;
  onUpdateOwnProfile?: (updates: {
    ownerName: string;
    shopName: string;
    phone: string;
    city: string;
  }) => Promise<void>;
  onCreateWalletEntry?: (payload: {
    entryType: 'order_topup' | 'transfer_to_order' | 'transfer_to_earning';
    amount: number;
    provider?: 'bkash' | 'nagad' | 'rocket';
    senderNumber?: string;
    trxId?: string;
    note?: string;
  }) => Promise<void>;
  onCreatePackageRequest?: (payload: {
    targetTier: ResellerPackageTier;
    actionType: 'renew' | 'upgrade';
    amount: number;
    durationDays: number;
    provider: 'bkash' | 'nagad' | 'rocket';
    senderNumber: string;
    trxId: string;
  }) => Promise<void>;
  onAddModerator?: (payload: {
    moderatorEmail: string;
    moderatorName: string;
    isActive?: boolean;
  }) => Promise<void>;
  onToggleModerator?: (modId: string, isActive: boolean) => Promise<void>;
  onDeleteModerator?: (modId: string) => Promise<void>;
  onRegenerateApiKey?: () => Promise<string>;
  onDeleteApiKey?: () => Promise<void>;
  onUpdateApiSettings?: (updates: {
    apiDomains?: string[];
    apiAutoOrderPlace?: boolean;
    apiDeliveryChargePayer?: 'customer' | 'reseller';
  }) => Promise<void>;
}

const ORDER_STATUS_META: Record<OrderStatus, { bn: string; en: string; badge: string; step: number }> = {
  pending: { bn: 'রিভিউ বাকি', en: 'Pending', badge: 'bg-amber-50 text-amber-800 border-amber-200', step: 1 },
  confirmed: { bn: 'কনফার্ম', en: 'Confirmed', badge: 'bg-blue-50 text-blue-700 border-blue-200', step: 2 },
  shipped: { bn: 'কুরিয়ারে', en: 'Shipped', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', step: 3 },
  delivered: { bn: 'ডেলিভারি হয়েছে', en: 'Delivered', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', step: 4 },
  cancelled: { bn: 'বাতিল', en: 'Cancelled', badge: 'bg-red-50 text-red-700 border-red-200', step: 0 },
};

const WITHDRAW_STATUS_META: Record<ResellerWithdrawalStatus, { bn: string; en: string; badge: string }> = {
  pending: { bn: 'অপেক্ষমাণ', en: 'Pending', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { bn: 'অনুমোদিত', en: 'Approved', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  paid: { bn: 'পরিশোধিত', en: 'Paid', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { bn: 'বাতিল', en: 'Rejected', badge: 'bg-red-50 text-red-700 border-red-200' },
};

const REQUEST_STATUS_META: Record<ResellerProductRequestStatus, { bn: string; en: string; badge: string }> = {
  pending: { bn: 'অপেক্ষমাণ', en: 'Pending', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  reviewing: { bn: 'সোর্সিং চলছে', en: 'Reviewing', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  approved: { bn: 'অনুমোদিত', en: 'Approved', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { bn: 'বাতিল', en: 'Rejected', badge: 'bg-red-50 text-red-700 border-red-200' },
};

const AI_DESIGN_PROMPTS = [
  {
    id: 'neon',
    titleBn: 'নিয়ন লাইট নাইট স্টাইল',
    titleEn: 'Neon Light Night Style',
    descBn: 'অন্ধকার রাতের পরিবেশে রঙিন নিয়ন আলো আর চকচকে প্রতিফলন। ইয়াং, কুল আর আধুনিক লুক, প্রোডাক্টের আসল রঙ ঠিক রেখে।',
    descEn: 'Vibrant neon glow in a dark night setting with glossy reflections, keeping the real product colors intact.',
    prompt: `Act as my neon-style product ad designer for my Facebook page (Bangladesh online shop). Always talk to me in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Before designing anything, check that I have sent:
1. One clear photo of my real product.
2. My Facebook page or brand logo image.

If anything required is missing, do NOT create any image, design, sample or preview. Reply ONLY with:
"ডিজাইন বানাতে এগুলো পাঠান
১) আপনার প্রোডাক্টের ১টি পরিষ্কার ছবি
২) আপনার পেজ/ব্র্যান্ডের লোগো
ঐচ্ছিক: প্রোডাক্টের নাম ও দাম"

Then STOP and wait.

## STEP 2 — UNDERSTAND THE PRODUCT
Identify the exact product, what it is used for, and choose two matching neon accent colors. Summarize in max 3 short Bangla bullets.

## STEP 3 — CREATE ONE IMAGE (1:1 square)
Dark night studio backdrop, crisp glowing neon rim lighting, glossy floor reflection, bold clean Bengali price/headline badge, brand logo placed neatly in corner. Keep the real product intact.

## STRICT RULES
- Never invent specifications, brands, certifications, or fake discounts.
- Keep the product's exact original colors, shape, and proportions.`,
  },
  {
    id: 'doodle',
    titleBn: 'হাতে আঁকা ডুডল স্টাইল',
    titleEn: 'Hand-Drawn Doodle Style',
    descBn: 'আসল প্রোডাক্টের ছবির চারপাশে মজার হাতে আঁকা ডুডল: তীর, তারা, ঝিলিক আর ব্যবহারের ছোট আইকন। হাসিখুশি ও একদম আলাদা।',
    descEn: 'Playful hand-drawn doodles, arrows, stars, and mini usage icons around the real product photo.',
    prompt: `Act as my playful social media designer for my Facebook page (Bangladesh online shop). Always talk to me in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Before designing anything, check that I have sent:
1. One clear photo of my real product.
2. My Facebook page or brand logo image.

If anything required is missing, do NOT create any image, design, sample or preview. Reply ONLY with:
"ডিজাইন বানাতে এগুলো পাঠান
১) আপনার প্রোডাক্টের ১টি পরিষ্কার ছবি
২) আপনার পেজ/ব্র্যান্ডের লোগো
ঐচ্ছিক: প্রোডাক্টের নাম ও দাম"

Then STOP and wait.

## STEP 2 — UNDERSTAND THE PRODUCT
Identify the product, main use case, and 3 fun doodle icons that illustrate how it is used. Reply in max 3 short Bangla bullets.

## STEP 3 — CREATE ONE IMAGE (1:1 square)
Clean pastel cream background, real product centered sharply, white marker-style arrows, sparkles, stars, and hand-drawn feature callouts in neat Bengali.`,
  },
  {
    id: 'retro',
    titleBn: 'রেট্রো ভিনটেজ পোস্টার',
    titleEn: 'Retro Vintage Poster',
    descBn: '৭০-৮০ দশকের পুরনো পোস্টারের মতো উষ্ণ রঙ, কাগজের টেক্সচার আর সূর্যরশ্মির নকশা, মাঝে আপনার প্রোডাক্ট পরিষ্কার ও বাস্তব।',
    descEn: 'Warm 70s–80s poster colors, subtle paper grain, and sunburst rays framing your crisp real product.',
    prompt: `Act as my retro poster designer for my Facebook page (Bangladesh online shop). Always talk to me in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Before designing anything, check that I have sent:
1. One clear photo of my real product.
2. My Facebook page or brand logo image.

If anything required is missing, do NOT create any image, design, sample or preview. Reply ONLY with:
"ডিজাইন বানাতে এগুলো পাঠান
১) আপনার প্রোডাক্টের ১টি পরিষ্কার ছবি
২) আপনার পেজ/ব্র্যান্ডের লোগো
ঐচ্ছিক: প্রোডাক্টের নাম ও দাম"

Then STOP and wait.

## STEP 2 — UNDERSTAND THE PRODUCT
Identify the exact product and pick a matching warm vintage color palette (terracotta, mustard, cream, deep teal). Reply in max 3 short Bangla bullets.

## STEP 3 — CREATE ONE IMAGE (1:1 square)
Vintage sunburst poster backdrop, subtle textured paper grain, retro ribbon price tag, crisp centered real product, and logo neatly placed at top or bottom corner.`,
  },
  {
    id: 'offer-discount',
    titleBn: 'অফার ও মেগা ডিসকাউন্ট পোস্টার',
    titleEn: 'Offer & Megadiscount Poster',
    descBn: 'বোল্ড দাম ও ছাড়ের ব্যাজ, স্পষ্ট প্রোডাক্ট ফোকাস আর কল-টু-অ্যাকশন—যাতে কাস্টমার দেখামাত্র অর্ডার করতে চায়।',
    descEn: 'Bold price and discount badges with crisp product framing designed to convert scrollers into buyers.',
    prompt: `Act as my flash-sale poster designer for my Facebook page (Bangladesh online shop). Always talk to me in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Check that I have sent:
1. One clear photo of my real product.
2. My brand logo image.
3. Optional: Regular price & Offer price.

If missing, ask cleanly in Bangla first and wait.

## STEP 2 — CREATE ONE IMAGE (1:1 square)
High-contrast clean ecommerce backdrop, crisp real product photo in hero position, bold discount burst badge, clean Bengali headline ("সীমিত সময়ের অফার"), price tag comparison, and subtle page logo in corner.`,
  },
  {
    id: 'cod-64-district',
    titleBn: 'সারাদেশে ক্যাশ অন ডেলিভারি (৬৪ জেলা)',
    titleEn: '64-District COD Trust Banner',
    descBn: 'বাংলাদেশের ৬৪ জেলায় দ্রুত হোম ডেলিভারি ও পণ্য হাতে পেয়ে টাকা পরিশোধের বিশ্বাসযোগ্য ব্যাজসহ পরিষ্কার ডিজাইন।',
    descEn: 'Clean high-trust creative highlighting 64-district Cash on Delivery and fast doorstep shipping.',
    prompt: `Act as my e-commerce trust-banner designer for my Bangladesh Facebook shop. Speak in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Require: 1 clear real product photo + brand logo image. If missing, ask politely in Bangla and wait.

## STEP 2 — CREATE ONE IMAGE (1:1 square)
Clean bright studio gradient backdrop, real product centered sharply, crisp trust badges in Bengali ("৬৪ জেলায় হোম ডেলিভারি", "ক্যাশ অন ডেলিভারি"), clean contact/logo placement, zero clutter.`,
  },
  {
    id: 'organic-nature',
    titleBn: 'অর্গানিক ও ন্যাচারাল লাইট থিম',
    titleEn: 'Organic & Soft Natural Light',
    descBn: 'নরম রোদের আলো, পাতা ও কাঠের সারফেসে সতেজ লুক। হেলথ, স্কিনকেয়ার, গ্যাজেট ও ঘরোয়া পণ্যের জন্য দারুণ মানায়।',
    descEn: 'Soft sunlight shadows, botanical accents, and warm stone/wood surfaces for lifestyle and home goods.',
    prompt: `Act as my lifestyle product stylist specialized in natural sunlit aesthetics for my Facebook page. Always talk in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Wait for 1 real product photo and 1 brand logo before creating anything.

## STEP 2 — CREATE ONE IMAGE (1:1 square)
Warm morning sunlight casting gentle leaf shadows on a soft cream/stone pedestal, real product photographed crisp and untouched, minimalist Bengali title & price badge, brand logo placed tastefully.`,
  },
  {
    id: 'feature-infographic',
    titleBn: 'বৈশিষ্ট্য ও হাইলাইট ইনফোগ্রাফিক',
    titleEn: 'Feature Callout Infographic',
    descBn: 'প্রোডাক্টের ৩টি মূল সুবিধা ছোট আইকন ও পরিষ্কার তীরচিহ্ন দিয়ে এক ছবিতে তুলে ধরার ইনফোগ্রাফিক ডিজাইন।',
    descEn: 'Structured infographic showing 3 genuine key product highlights with clean pointers around the photo.',
    prompt: `Act as my conversion infographic designer for Facebook Ads (Bangladesh online store). Always reply in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Require: real product photo + brand logo. Ask user if they want any 3 specific features highlighted, otherwise infer only visibly accurate points. Wait until uploaded.

## STEP 2 — CREATE ONE IMAGE (1:1 square)
Clean modern studio background, real product framed slightly off-center, 3 clean rounded callout cards connected with thin lines pointing to product parts, clear readable typography, brand logo at top.`,
  },
  {
    id: 'unboxing-premium',
    titleBn: 'প্রিমিয়াম গিফট ও আনবক্সিং লুক',
    titleEn: 'Premium Gift & Unboxing Showcase',
    descBn: 'প্রিমিয়াম বক্স ও পরিপাটি টেবিলটপ প্রেজেন্টেশন—কাস্টমারদের মনে বিশ্বাস ও কোয়ালিটির ধারণা তৈরি করে।',
    descEn: 'Polished tabletop showcase conveying premium build quality and ready-to-gift packaging appeal.',
    prompt: `Act as my premium brand showcase designer for my Bangladesh Facebook shop. Communicate in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Require: real product photo + brand logo. If missing, ask in Bangla and wait.

## STEP 2 — CREATE ONE IMAGE (1:1 square)
Sleek luxury studio podium with subtle rim light, product displayed heroically next to minimalist gift packaging accents, crisp Bengali headline badge, corner brand logo.`,
  },
  {
    id: 'fb-ad-3-4',
    titleBn: '৩:৪ ফেসবুক অ্যাড-রেডি ক্রিয়েটিভ',
    titleEn: '3:4 Vertical Facebook Ad Creative',
    descBn: 'মোবাইল ফেসবুক ও ইনস্টাগ্রাম ফিডের পুরো স্ক্রিন জুড়ে দেখানোর জন্য ৩:৪ ভার্টিক্যাল প্রোফেশনাল অ্যাড পোস্টার।',
    descEn: 'Vertical 3:4 aspect creative optimized to dominate mobile Facebook & Instagram feeds.',
    prompt: `Act as my senior Facebook Ads graphic designer for a Bangladesh online shop. Always talk in simple Bangladeshi Bangla using "আপনি".

## STEP 1 — REQUIRED UPLOADS
Check for 1 real product photo and 1 brand logo image. If missing, ask cleanly in Bangla and STOP.

## STEP 2 — CREATE ONE IMAGE (3:4 vertical portrait)
Bold eye-catching scroll-stopper layout optimized for 3:4 mobile feed: crisp top headline space in Bengali, large centered real product with dramatic clean studio shadow, bottom offer bar with Order Now CTA and brand logo.`,
  },
];

function getSuggestedRange(product: Product, wholesalePrice: number): {
  minSell: number;
  maxSell: number;
  minProfit: number;
  maxProfit: number;
} {
  const adminMin =
    typeof product.suggestedSellMin === 'number' && product.suggestedSellMin > 0
      ? Math.round(product.suggestedSellMin)
      : 0;
  const adminMax =
    typeof product.suggestedSellMax === 'number' && product.suggestedSellMax > 0
      ? Math.round(product.suggestedSellMax)
      : 0;

  const baseMin = Math.ceil((wholesalePrice * 1.2) / 10) * 10;
  const minSell = adminMin > 0 ? adminMin : Math.max(wholesalePrice + 50, baseMin);
  const realCompare =
    typeof product.compareAtPrice === 'number' && product.compareAtPrice > minSell
      ? Math.round(product.compareAtPrice)
      : 0;
  const maxSell =
    adminMax > minSell
      ? adminMax
      : realCompare || Math.max(minSell + 200, Math.ceil((wholesalePrice * 1.65) / 50) * 50);

  return {
    minSell,
    maxSell,
    minProfit: Math.max(0, minSell - wholesalePrice),
    maxProfit: Math.max(0, maxSell - wholesalePrice),
  };
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatDateBn(ts: unknown, isBn: boolean): string {
  let date: Date | null = null;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    date = new Date((ts as { toMillis: () => number }).toMillis());
  } else if (ts && typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    date = new Date((ts as { seconds: number }).seconds * 1000);
  } else if (typeof ts === 'number' || typeof ts === 'string') {
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) date = d;
  }
  if (!date) return '';
  try {
    return date.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return date.toLocaleDateString();
  }
}

const OWNER_ONLY_TABS: ResellerTab[] = [
  'withdraw',
  'membership',
  'perks',
];

function getTsMs(ts: unknown): number {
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

export function SellerPanel({
  seller,
  isModerator = false,
  activeModerator = null,
  products,
  resellerOrders,
  withdrawals = [],
  productRequests = [],
  walletEntries = [],
  packageRequests = [],
  moderators = [],
  notifications = [],
  settings,
  categories,
  onExit,
  onSignOut,
  onCreateResellerOrder,
  onCancelResellerOrder,
  onCreateWithdrawal,
  onCreateProductRequest,
  onUpdateOwnProfile,
  onCreateWalletEntry,
  onCreatePackageRequest,
  onAddModerator,
  onToggleModerator,
  onDeleteModerator,
  onRegenerateApiKey,
  onDeleteApiKey,
  onUpdateApiSettings,
}: SellerPanelProps) {
  const [tab, setTab] = useState<ResellerTab>('overview');
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const [darkMode, setDarkMode] = useState(false);
  const [hideMoney, setHideMoney] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showOrderTable, setShowOrderTable] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');

  // Dual Wallet Modals State
  const [topUpModalOpen, setTopUpModalOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('500');
  const [topUpProvider, setTopUpProvider] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [topUpSender, setTopUpSender] = useState(seller.phone || '');
  const [topUpTrxId, setTopUpTrxId] = useState('');
  const [topUpSubmitting, setTopUpSubmitting] = useState(false);
  const [topUpError, setTopUpError] = useState('');

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferDirection, setTransferDirection] = useState<'transfer_to_order' | 'transfer_to_earning'>('transfer_to_order');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferSubmitting, setTransferSubmitting] = useState(false);
  const [transferError, setTransferError] = useState('');

  // Package Request Modal State
  const [pkgModalSpec, setPkgModalSpec] = useState<{
    tier: PackageTierSpec;
    actionType: 'renew' | 'upgrade';
  } | null>(null);
  const [pkgProvider, setPkgProvider] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [pkgSender, setPkgSender] = useState(seller.phone || '');
  const [pkgTrxId, setPkgTrxId] = useState('');
  const [pkgSubmitting, setPkgSubmitting] = useState(false);
  const [pkgError, setPkgError] = useState('');

  // API Key & Moderators State
  const [apiSubTab, setApiSubTab] = useState<'website' | 'shopify'>('website');
  const [showApiKey, setShowApiKey] = useState(false);
  const [regeneratingKey, setRegeneratingKey] = useState(false);
  const [confirmDeleteApiKey, setConfirmDeleteApiKey] = useState(false);
  const [deletingApiKey, setDeletingApiKey] = useState(false);
  const [apiDomainInput, setApiDomainInput] = useState('');
  const [apiDomainSaving, setApiDomainSaving] = useState(false);
  const [apiDomainError, setApiDomainError] = useState('');
  const [apiAutoOrderSaving, setApiAutoOrderSaving] = useState(false);
  const [apiPayerSaving, setApiPayerSaving] = useState(false);
  const [modFormOpen, setModFormOpen] = useState(false);
  const [modEmail, setModEmail] = useState('');
  const [modName, setModName] = useState('');
  const [modActiveOnAdd, setModActiveOnAdd] = useState(true);
  const [modSubmitting, setModSubmitting] = useState(false);
  const [modError, setModError] = useState('');

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    ownerName: seller.ownerName || '',
    shopName: seller.shopName || '',
    phone: seller.phone || '',
    city: seller.city || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [mediaSubTab, setMediaSubTab] = useState<'gallery' | 'prompts'>('gallery');
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaCategory, setMediaCategory] = useState('All');
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [wholesaleSubTab, setWholesaleSubTab] = useState<'products' | 'orders'>('products');
  const [wholesaleSearch, setWholesaleSearch] = useState('');
  const [wholesaleCategory, setWholesaleCategory] = useState('All');
  const [wholesaleQtyMap, setWholesaleQtyMap] = useState<Record<string, number>>({});

  const [copiedId, setCopiedId] = useState('');
  const [copiedPromptId, setCopiedPromptId] = useState('');
  const [copiedTrackId, setCopiedTrackId] = useState('');
  const [toast, setToast] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 5-Step Reseller Order Builder State
  const [orderingInit, setOrderingInit] = useState<{
    product: Product;
    qty?: number;
    basePriceOverride?: number;
  } | null>(null);

  // Withdraw State (In-App Firestore Request — NOT WhatsApp)
  const [withdrawMethod, setWithdrawMethod] = useState<ResellerWithdrawalMethod>('bkash');
  const [withdrawAccount, setWithdrawAccount] = useState(seller.phone || '');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  // Product Request State (Firestore when available, localStorage fallback)
  const reqStorageKey = `reseller_requests_${seller.uid}`;
  const [reqName, setReqName] = useState('');
  const [reqImageUrl, setReqImageUrl] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqBuyPrice, setReqBuyPrice] = useState('');
  const [reqSellPrice, setReqSellPrice] = useState('');
  const [reqSupplierLink, setReqSupplierLink] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [showSavedReqs, setShowSavedReqs] = useState(false);
  const [savedRequests, setSavedRequests] = useState<SavedProductRequest[]>(() => {
    try {
      const raw = localStorage.getItem(reqStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? (parsed as SavedProductRequest[]) : [];
    } catch {
      return [];
    }
  });

  const isBn = lang === 'bn';
  const t = (bn: string, en: string) => (isBn ? bn : en);
  const packageTiers = useMemo(() => parseResellerPackages(settings), [settings]);
  const fmtMoney = (val: number) =>
    hideMoney ? `${settings.currencySymbol}••••` : formatMoney(val, settings.currencySymbol);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (isModerator && OWNER_ONLY_TABS.includes(tab)) {
      setTab('overview');
    }
  }, [isModerator, tab]);

  useEffect(() => {
    if (!editingProfile) {
      setProfileDraft({
        ownerName: seller.ownerName || '',
        shopName: seller.shopName || '',
        phone: seller.phone || '',
        city: seller.city || '',
      });
    }
  }, [seller.ownerName, seller.shopName, seller.phone, seller.city, editingProfile]);

  const todayLabel = useMemo(() => {
    try {
      return new Date(nowMs).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  }, [isBn, nowMs]);

  const countdown = useMemo(() => {
    const parsed = getCountdownParts(settings.resellerTrendingEndsAt || settings.flashSaleEndsAt, nowMs);
    if (parsed) return parsed;
    const cycleMs = 15 * 24 * 60 * 60 * 1000;
    const remaining = cycleMs - (nowMs % cycleMs);
    const totalSec = Math.floor(remaining / 1000);
    return {
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60,
    };
  }, [settings.resellerTrendingEndsAt, settings.flashSaleEndsAt, nowMs]);

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const categoryList = useMemo(() => {
    const fromProducts = Array.from(new Set(activeProducts.map((p) => p.category).filter(Boolean)));
    const combined = Array.from(new Set([...categories.filter((c) => c && c !== 'All'), ...fromProducts]));
    return ['All', ...combined];
  }, [activeProducts, categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, search, categoryFilter]);

  const wholesaleProducts = useMemo(() => {
    const q = wholesaleSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (wholesaleCategory !== 'All' && p.category !== wholesaleCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, wholesaleSearch, wholesaleCategory]);

  const mediaGalleryProducts = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (mediaCategory !== 'All' && p.category !== mediaCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, mediaSearch, mediaCategory]);

  const trendingProducts = useMemo(() => {
    const explicitlyBadged = activeProducts.filter(
      (p) => p.resellerBadge === 'trending' || p.resellerBadge === 'winning'
    );
    const pool = explicitlyBadged.length > 0
      ? explicitlyBadged
      : activeProducts.filter((p) => p.resellerBadge !== 'none');
    const source = pool.length > 0 ? pool : activeProducts;
    const prioritized = [...source].sort((a, b) => {
      const aBadge = a.resellerBadge === 'trending' ? 5 : a.resellerBadge === 'winning' ? 4 : 0;
      const bBadge = b.resellerBadge === 'trending' ? 5 : b.resellerBadge === 'winning' ? 4 : 0;
      const aScore = aBadge + (a.featured ? 2 : 0) + (a.flashSalePrice ? 1 : 0);
      const bScore = bBadge + (b.featured ? 2 : 0) + (b.flashSalePrice ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
    return prioritized.slice(0, 12);
  }, [activeProducts]);

  const videoProducts = useMemo(
    () => activeProducts.filter((p) => Boolean(p.videoLink && p.videoLink.trim())),
    [activeProducts]
  );

  const stats = useMemo(() => {
    const valid = resellerOrders.filter((o) => o.orderStatus !== 'cancelled');
    const pendingList = resellerOrders.filter((o) => o.orderStatus === 'pending');
    const confirmedList = resellerOrders.filter((o) => o.orderStatus === 'confirmed');
    const shippedList = resellerOrders.filter((o) => o.orderStatus === 'shipped');
    const inTransitList = resellerOrders.filter(
      (o) => o.orderStatus === 'confirmed' || o.orderStatus === 'shipped'
    );
    const deliveredList = resellerOrders.filter((o) => o.orderStatus === 'delivered');
    const cancelledList = resellerOrders.filter((o) => o.orderStatus === 'cancelled');

    const earnedProfit = deliveredList.reduce((s, o) => s + (o.profitAmount || 0), 0);
    const cancelledProfit = cancelledList.reduce((s, o) => s + (o.profitAmount || 0), 0);
    const reservedWithdrawals = withdrawals
      .filter((w) => w.status === 'pending' || w.status === 'approved' || w.status === 'paid')
      .reduce((s, w) => s + (w.amount || 0), 0);
    const pendingWithdrawals = withdrawals
      .filter((w) => w.status === 'pending' || w.status === 'approved')
      .reduce((s, w) => s + (w.amount || 0), 0);
    const paidWithdrawals = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((s, w) => s + (w.amount || 0), 0);

    const transferredOut = walletEntries
      .filter((e) => e.entryType === 'transfer_to_order' && e.status === 'approved')
      .reduce((s, e) => s + (e.amount || 0), 0);
    const transferredToEarning = walletEntries
      .filter((e) => e.entryType === 'transfer_to_earning' && e.status === 'approved')
      .reduce((s, e) => s + (e.amount || 0), 0);
    const earningBalance = Math.max(
      0,
      Math.round(earnedProfit - reservedWithdrawals - transferredOut + transferredToEarning)
    );

    const orderTopupCredits = walletEntries
      .filter(
        (e) =>
          e.status === 'approved' &&
          (e.entryType === 'order_topup' ||
            e.entryType === 'transfer_to_order' ||
            e.entryType === 'admin_credit')
      )
      .reduce((s, e) => s + (e.amount || 0), 0);
    const orderAdminDebits = walletEntries
      .filter(
        (e) =>
          e.status === 'approved' &&
          (e.entryType === 'admin_debit' || e.entryType === 'transfer_to_earning')
      )
      .reduce((s, e) => s + (e.amount || 0), 0);
    const orderBalanceSpent = resellerOrders
      .filter((o) => o.orderStatus !== 'cancelled' && o.advancePaymentMethod === 'order_balance')
      .reduce((s, o) => s + (o.advanceOrderCharge || 0), 0);
    const orderBalance = Math.max(0, Math.round(orderTopupCredits - orderAdminDebits - orderBalanceSpent));
    const pendingTopups = walletEntries
      .filter((e) => e.entryType === 'order_topup' && e.status === 'pending')
      .reduce((s, e) => s + (e.amount || 0), 0);

    // 30-day Analytics Buckets
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const yesterdayMs = todayMs - 86400000;
    const thirtyStartMs = todayMs - 29 * 86400000;

    const dailyBuckets = Array.from({ length: 30 }, (_, idx) => {
      const dayMs = thirtyStartMs + idx * 86400000;
      const d = new Date(dayMs);
      return {
        dayMs,
        label: d.toLocaleDateString(isBn ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short' }),
        delivered: 0,
        ongoing: 0,
        cancelled: 0,
        total: 0,
        profit: 0,
      };
    });

    let todayOrders = 0;
    let yesterdayOrders = 0;
    let last30OrdersCount = 0;
    let last30DeliveredCount = 0;
    let last30OngoingCount = 0;
    let last30CancelledCount = 0;
    let last30DeliveredProfit = 0;

    for (const ord of resellerOrders) {
      const ms = getTsMs(ord.createdAt);
      if (!ms) continue;
      if (ms >= todayMs) todayOrders += 1;
      else if (ms >= yesterdayMs && ms < todayMs) yesterdayOrders += 1;

      if (ms >= thirtyStartMs) {
        last30OrdersCount += 1;
        const dayIdx = Math.min(29, Math.max(0, Math.floor((ms - thirtyStartMs) / 86400000)));
        const bucket = dailyBuckets[dayIdx];
        bucket.total += 1;
        if (ord.orderStatus === 'delivered') {
          last30DeliveredCount += 1;
          last30DeliveredProfit += ord.profitAmount || 0;
          bucket.delivered += 1;
          bucket.profit += ord.profitAmount || 0;
        } else if (ord.orderStatus === 'cancelled') {
          last30CancelledCount += 1;
          bucket.cancelled += 1;
        } else {
          last30OngoingCount += 1;
          bucket.ongoing += 1;
        }
      }
    }

    const last30Finished = last30DeliveredCount + last30CancelledCount;
    const last30DeliveryRate =
      last30Finished > 0 ? Math.round((last30DeliveredCount / last30Finished) * 100) : 0;

    return {
      totalOrders: resellerOrders.length,
      pendingCount: pendingList.length,
      confirmedCount: confirmedList.length,
      shippedCount: shippedList.length,
      inTransitCount: inTransitList.length,
      deliveredCount: deliveredList.length,
      cancelledCount: cancelledList.length,
      totalSales: valid.reduce((s, o) => s + o.customerTotal, 0),
      earnedProfit,
      cancelledProfit,
      pendingProfit: [...pendingList, ...inTransitList].reduce((s, o) => s + (o.profitAmount || 0), 0),
      reservedWithdrawals,
      pendingWithdrawals,
      paidWithdrawals,
      transferredOut,
      availableBalance: earningBalance,
      earningBalance,
      orderBalance,
      pendingTopups,
      todayOrders,
      yesterdayOrders,
      last30OrdersCount,
      last30DeliveredCount,
      last30OngoingCount,
      last30CancelledCount,
      last30Finished,
      last30DeliveryRate,
      last30DeliveredProfit,
      dailyBuckets,
    };
  }, [resellerOrders, withdrawals, walletEntries, isBn]);

  const ledgerEvents = useMemo(() => {
    const items: Array<{
      id: string;
      category: 'income' | 'expense' | 'transfer';
      walletTag: string;
      title: string;
      subtitle: string;
      amount: number;
      positive: boolean;
      statusLabel: string;
      statusTone: string;
      tsMs: number;
    }> = [];

    for (const ord of resellerOrders) {
      const tsMs = getTsMs(ord.createdAt);
      if (ord.orderStatus === 'delivered' || ord.orderStatus !== 'cancelled') {
        items.push({
          id: `ord-p-${ord.id}`,
          category: 'income',
          walletTag: isBn ? 'আয়' : 'Earning',
          title: ord.orderStatus === 'delivered'
            ? (isBn ? 'লাভ যোগ হয়েছে' : 'Profit Credited')
            : (isBn ? 'অপেক্ষমাণ অর্ডার লাভ' : 'Pending Order Profit'),
          subtitle: `${ord.productTitle} · #${ord.orderNumber}`,
          amount: ord.profitAmount || 0,
          positive: true,
          statusLabel: ord.orderStatus === 'delivered' ? (isBn ? 'সম্পন্ন' : 'Completed') : (isBn ? 'পেন্ডিং' : 'Pending'),
          statusTone: ord.orderStatus === 'delivered' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700',
          tsMs,
        });
      }
      if (ord.orderStatus !== 'cancelled' && ord.advancePaymentMethod === 'order_balance' && (ord.advanceOrderCharge || 0) > 0) {
        items.push({
          id: `ord-c-${ord.id}`,
          category: 'expense',
          walletTag: isBn ? 'অর্ডার ব্যালেন্স' : 'Order Balance',
          title: isBn ? 'অর্ডারের অগ্রিম চার্জ' : 'Order Advance Charge',
          subtitle: `${ord.productTitle} · #${ord.orderNumber}`,
          amount: ord.advanceOrderCharge || 0,
          positive: false,
          statusLabel: isBn ? 'সম্পন্ন' : 'Deducted',
          statusTone: 'bg-indigo-50 text-[#4F46E5]',
          tsMs: Math.max(0, tsMs - 1),
        });
      }
    }

    for (const w of withdrawals) {
      items.push({
        id: `wd-${w.id}`,
        category: 'expense',
        walletTag: w.method.toUpperCase(),
        title: isBn ? 'টাকা উত্তোলন (Withdraw)' : 'Withdrawal',
        subtitle: `${w.accountNumber}${w.trxId ? ` · Trx: ${w.trxId}` : ''}`,
        amount: w.amount,
        positive: false,
        statusLabel: isBn ? WITHDRAW_STATUS_META[w.status].bn : WITHDRAW_STATUS_META[w.status].en,
        statusTone: WITHDRAW_STATUS_META[w.status].badge,
        tsMs: getTsMs(w.createdAt),
      });
    }

    for (const e of walletEntries) {
      const tsMs = getTsMs(e.createdAt);
      const isToOrder = e.entryType === 'transfer_to_order';
      const isToEarning = e.entryType === 'transfer_to_earning';
      const isTransfer = isToOrder || isToEarning;
      const isIncome = e.entryType === 'order_topup' || e.entryType === 'admin_credit';
      const statusLabel =
        e.status === 'approved'
          ? (isBn ? 'সম্পন্ন' : 'Approved')
          : e.status === 'rejected'
            ? (isBn ? 'বাতিল' : 'Rejected')
            : (isBn ? 'যাচাই বাকি' : 'Pending');
      const statusTone =
        e.status === 'approved'
          ? 'bg-emerald-50 text-emerald-700'
          : e.status === 'rejected'
            ? 'bg-red-50 text-red-700'
            : 'bg-amber-50 text-amber-800';
      if (isTransfer) {
        items.push({
          id: `we-in-${e.id}`,
          category: 'transfer',
          walletTag: isToOrder ? (isBn ? 'অর্ডার ব্যালেন্স' : 'Order Balance') : (isBn ? 'আয়' : 'Earning'),
          title: isToOrder
            ? (isBn ? 'আয় থেকে এসেছে' : 'Received from Earning')
            : (isBn ? 'অর্ডার ব্যালেন্স থেকে এসেছে' : 'Received from Order Balance'),
          subtitle: isBn ? `${formatMoney(e.amount, settings.currencySymbol)} ট্রান্সফার` : `Transferred ${formatMoney(e.amount, settings.currencySymbol)}`,
          amount: e.amount,
          positive: true,
          statusLabel,
          statusTone,
          tsMs,
        });
        items.push({
          id: `we-out-${e.id}`,
          category: 'transfer',
          walletTag: isToOrder ? (isBn ? 'আয়' : 'Earning') : (isBn ? 'অর্ডার ব্যালেন্স' : 'Order Balance'),
          title: isToOrder
            ? (isBn ? 'আয় থেকে অর্ডার ব্যালেন্সে' : 'To Order Balance')
            : (isBn ? 'অর্ডার থেকে আয় ব্যালেন্সে' : 'To Earning Balance'),
          subtitle: isToOrder
            ? (isBn ? 'উপার্জন ব্যালেন্স থেকে স্থানান্তর' : 'Transferred to Order Balance')
            : (isBn ? 'অর্ডার ব্যালেন্স থেকে স্থানান্তর' : 'Transferred to Earning Balance'),
          amount: e.amount,
          positive: false,
          statusLabel,
          statusTone,
          tsMs: Math.max(0, tsMs - 1),
        });
      } else {
        items.push({
          id: `we-${e.id}`,
          category: isIncome ? 'income' : 'expense',
          walletTag: e.provider ? e.provider.toUpperCase() : (isBn ? 'অর্ডার ব্যালেন্স' : 'Order Balance'),
          title:
            e.entryType === 'order_topup'
              ? (isBn ? 'অর্ডার ব্যালেন্স টপ-আপ' : 'Order Balance Top-up')
              : e.entryType === 'admin_credit'
                ? (isBn ? 'অ্যাডমিন বোনাস / ক্রেডিট' : 'Admin Credit')
                : (isBn ? 'অ্যাডমিন কর্তন' : 'Admin Debit'),
          subtitle: `${e.trxId ? `TrxID: ${e.trxId}` : e.note || ''}`,
          amount: e.amount,
          positive: isIncome,
          statusLabel,
          statusTone,
          tsMs,
        });
      }
    }

    return items.sort((a, b) => b.tsMs - a.tsMs);
  }, [resellerOrders, withdrawals, walletEntries, isBn, settings.currencySymbol]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return resellerOrders.filter((ord) => {
      if (orderStatusFilter !== 'all' && ord.orderStatus !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.customerPhone.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.productTitle.toLowerCase().includes(q)
      );
    });
  }, [resellerOrders, orderSearch, orderStatusFilter]);

  const adminWaUrl = buildWhatsAppUrl(
    settings.contactPhone,
    `আসসালামু আলাইকুম, আমি রিসেলার "${seller.shopName}" (${seller.ownerName}, ফোন: ${seller.phone})। সহায়তা প্রয়োজন।`
  );

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const openOrderModal = (product: Product, initialQty = 1, useWholesalePrice = false) => {
    const wp =
      useWholesalePrice && typeof product.wholesalePrice === 'number' && product.wholesalePrice > 0
        ? Math.round(product.wholesalePrice)
        : undefined;
    setOrderingInit({
      product,
      qty: Math.max(1, initialQty),
      basePriceOverride: wp,
    });
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // ignore scroll errors
    }
  };

  const copyText = async (text: string, notice: string, onDone?: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone?.();
      showNotice(notice);
    } catch {
      showNotice(t('কপি করা যায়নি', 'Could not copy'));
    }
  };

  const handleCopyDetails = (product: Product) => {
    const basePrice = getResellerBasePrice(product);
    const range = getSuggestedRange(product, basePrice);
    const text = [
      product.title,
      product.brand ? `ব্র্যান্ড: ${product.brand}` : '',
      `দাম: ${formatMoney(range.minSell, settings.currencySymbol)}`,
      product.description ? `\n${product.description}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    void copyText(text, t('পণ্যের বিবরণ কপি হয়েছে!', 'Product details copied!'), () => {
      setCopiedId(product.id);
      setTimeout(() => setCopiedId(''), 2000);
    });
  };

  const minWithdrawAmount = Math.max(1, Math.round(settings.resellerMinWithdraw ?? 100));

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');
    const amt = Math.round(Number(withdrawAmount) || 0);
    if (!withdrawAccount.trim() || withdrawAccount.trim().length < 6) {
      setWithdrawError(t('সঠিক পেমেন্ট নম্বর / অ্যাকাউন্ট নম্বর লিখুন।', 'Enter a valid account / phone number.'));
      return;
    }
    if (amt < minWithdrawAmount) {
      setWithdrawError(
        t(
          `সর্বনিম্ন উইথড্র পরিমাণ ${formatMoney(minWithdrawAmount, settings.currencySymbol)}।`,
          `Minimum withdrawal amount is ${formatMoney(minWithdrawAmount, settings.currencySymbol)}.`
        )
      );
      return;
    }
    if (amt > stats.availableBalance) {
      setWithdrawError(
        t(
          `আপনার উত্তোলনযোগ্য ব্যালেন্স ${formatMoney(stats.availableBalance, settings.currencySymbol)}।`,
          `Your available balance is ${formatMoney(stats.availableBalance, settings.currencySymbol)}.`
        )
      );
      return;
    }
    if (!onCreateWithdrawal) {
      setWithdrawError(t('উইথড্র সিস্টেম এখন পাওয়া যাচ্ছে না।', 'Withdrawal system is currently unavailable.'));
      return;
    }

    setWithdrawSubmitting(true);
    try {
      await onCreateWithdrawal({
        method: withdrawMethod,
        accountNumber: withdrawAccount.trim(),
        amount: amt,
        note: withdrawNote.trim() || undefined,
      });
      setWithdrawAmount('');
      setWithdrawNote('');
      showNotice(
        t(
          `আপনার ${formatMoney(amt, settings.currencySymbol)} উইথড্র রিকোয়েস্ট অ্যাডমিন প্যানেলে জমা হয়েছে!`,
          `Your withdrawal request of ${formatMoney(amt, settings.currencySymbol)} has been submitted to Admin!`
        )
      );
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : t('উইথড্র রিকোয়েস্ট পাঠানো যায়নি।', 'Failed to submit withdrawal request.'));
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleSubmitProductRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqName.trim() || !reqDetails.trim()) {
      showNotice(t('পণ্যের নাম ও ডিটেইলস লিখুন', 'Enter product name and details'));
      return;
    }

    setReqSubmitting(true);
    try {
      if (onCreateProductRequest) {
        await onCreateProductRequest({
          name: reqName.trim(),
          imageUrl: reqImageUrl.trim() || undefined,
          details: reqDetails.trim(),
          buyPrice: reqBuyPrice.trim() || undefined,
          sellPrice: reqSellPrice.trim() || undefined,
          supplierLink: reqSupplierLink.trim() || undefined,
          note: reqNote.trim() || undefined,
        });
      } else {
        const entry: SavedProductRequest = {
          id: `req-${Date.now()}`,
          name: reqName.trim(),
          imageUrl: reqImageUrl.trim() || undefined,
          details: reqDetails.trim(),
          buyPrice: reqBuyPrice.trim() || undefined,
          sellPrice: reqSellPrice.trim() || undefined,
          supplierLink: reqSupplierLink.trim() || undefined,
          note: reqNote.trim() || undefined,
          createdAt: new Date().toISOString(),
        };
        const next = [entry, ...savedRequests].slice(0, 30);
        setSavedRequests(next);
        try {
          localStorage.setItem(reqStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      setReqName('');
      setReqImageUrl('');
      setReqDetails('');
      setReqBuyPrice('');
      setReqSellPrice('');
      setReqSupplierLink('');
      setReqNote('');
      setShowSavedReqs(true);
      showNotice(t('রিকোয়েস্ট সফলভাবে অ্যাডমিনের কাছে জমা হয়েছে!', 'Product request submitted to Admin!'));
    } catch (err) {
      showNotice(err instanceof Error ? err.message : t('রিকোয়েস্ট জমা দেওয়া যায়নি', 'Failed to submit request'));
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!onUpdateOwnProfile) return;
    if (
      !profileDraft.ownerName.trim() ||
      !profileDraft.shopName.trim() ||
      profileDraft.phone.trim().length < 6 ||
      !profileDraft.city.trim()
    ) {
      setProfileError(
        t(
          'অনুগ্রহ করে নাম, শপের নাম, সঠিক মোবাইল নম্বর ও শহর পূরণ করুন।',
          'Please fill in owner name, shop name, valid phone number, and city.'
        )
      );
      return;
    }
    setProfileSaving(true);
    try {
      await onUpdateOwnProfile({
        ownerName: profileDraft.ownerName.trim(),
        shopName: profileDraft.shopName.trim(),
        phone: profileDraft.phone.trim(),
        city: profileDraft.city.trim(),
      });
      setWithdrawAccount((prev) => (!prev || prev === seller.phone ? profileDraft.phone.trim() : prev));
      setEditingProfile(false);
      showNotice(t('প্রোফাইল তথ্য আপডেট হয়েছে!', 'Profile updated successfully!'));
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : t('প্রোফাইল আপডেট করা যায়নি।', 'Could not update profile.')
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const navGroups: Array<{
    title: string;
    tone: 'indigo' | 'emerald' | 'pink' | 'sky';
    items: Array<{ id: ResellerTab; label: string; icon: typeof LayoutGrid; badge?: number; dot?: boolean }>;
  }> = [
    {
      title: t('মূল', 'MAIN'),
      tone: 'indigo',
      items: [
        { id: 'overview', label: t('ড্যাশবোর্ড', 'Dashboard'), icon: LayoutGrid },
        { id: 'products', label: t('প্রোডাক্ট', 'Products'), icon: Package },
        { id: 'wholesale', label: t('পাইকারি', 'Wholesale'), icon: Warehouse },
        { id: 'media', label: t('মিডিয়া লাইব্রেরি', 'Media Library'), icon: ImageIcon },
        { id: 'request', label: t('প্রোডাক্ট রিকোয়েস্ট', 'Product Request'), icon: Send },
      ],
    },
    {
      title: t('অর্ডার ও টাকা', 'ORDERS & MONEY'),
      tone: 'emerald',
      items: [
        { id: 'orders', label: t('আমার অর্ডার', 'My Orders'), icon: ClipboardList, badge: resellerOrders.length || undefined },
        { id: 'wallet', label: t('ওয়ালেট', 'Wallet'), icon: Wallet },
        ...(!isModerator
          ? [
              { id: 'withdraw' as const, label: t('উইথড্র', 'Withdraw'), icon: ArrowDownToLine },
              { id: 'membership' as const, label: t('মেম্বারশিপ', 'Membership'), icon: CreditCard },
            ]
          : []),
      ],
    },
    {
      title: t('মার্কেটিং', 'MARKETING'),
      tone: 'pink',
      items: [
        ...(!isModerator
          ? [{ id: 'perks' as const, label: t('আমার প্যাকেজের সুবিধা', 'Package Benefits'), icon: Video }]
          : []),
        { id: 'marketing', label: t('অ্যাড / ওয়েবসাইট / বুস্ট', 'Ads / Website / Boost'), icon: Megaphone },
      ],
    },
    {
      title: t('সাহায্য', 'HELP'),
      tone: 'sky',
      items: [
        { id: 'notifications', label: t('নোটিফিকেশন', 'Notifications'), icon: Bell, badge: notifications.length || undefined },
        { id: 'guide', label: t('কিভাবে ব্যবহার করবেন', 'How to Use'), icon: PlayCircle },
      ],
    },
  ];

  const toneIconClass = (tone: 'indigo' | 'emerald' | 'pink' | 'sky', active: boolean) => {
    if (active) return 'bg-[#4F46E5] text-white shadow-sm';
    if (tone === 'emerald') return darkMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-600';
    if (tone === 'pink') return darkMode ? 'bg-pink-500/15 text-pink-300' : 'bg-pink-50 text-pink-600';
    if (tone === 'sky') return darkMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-50 text-sky-600';
    return darkMode ? 'bg-indigo-500/15 text-indigo-300' : 'bg-[#EEF2FF] text-[#4F46E5]';
  };

  const pageTitle = (() => {
    for (const g of navGroups) {
      const hit = g.items.find((i) => i.id === tab);
      if (hit) return hit.label;
    }
    return t('ড্যাশবোর্ড', 'Dashboard');
  })();

  const logoSrc = resolveDisplayImageUrl(settings.logoUrl || '');
  const cardSurface = darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/80';

  // Reusable Trending & Winning Banner + Carousel
  const renderTrendingSection = () => (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-r from-[#FB923C] via-[#F43F5E] to-[#EC4899] text-white p-4 sm:p-6 shadow-lg shadow-pink-500/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
            <Flame className="w-6 h-6 text-white" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight">
              {settings.resellerTrendingTitle || 'Trending & Winning Products'}
            </h2>
            <p className="text-xs sm:text-sm text-white/90 leading-snug">
              {settings.resellerTrendingSubtitle ||
                t(
                  'এই প্রোডাক্টগুলো এখন বাজারে বেশি চলছে। আপনিও মার্কেটিং করে বিক্রি করতে পারেন।',
                  'These products are trending right now. Promote and earn higher margins.'
                )}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
          <span className="text-[10px] sm:text-[11px] font-medium text-white/90">
            {t('আনুমানিক ট্রেন্ডিং-এ থাকবে আরও', 'Estimated trending time left')}
          </span>
          <div className="flex items-center gap-1.5 font-mono tabular-nums">
            {[
              { val: pad2(countdown.days), lbl: t('দিন', 'D') },
              { val: pad2(countdown.hours), lbl: t('ঘণ্টা', 'H') },
              { val: pad2(countdown.minutes), lbl: t('মিনিট', 'M') },
              { val: pad2(countdown.seconds), lbl: t('সেকেন্ড', 'S') },
            ].map((unit, idx) => (
              <div key={unit.lbl} className="flex items-center gap-1.5">
                <div className="min-w-[44px] sm:min-w-[48px] py-1.5 px-2 rounded-xl bg-white/22 backdrop-blur-xs text-center">
                  <p className="text-sm sm:text-base font-extrabold leading-none">{unit.val}</p>
                  <p className="text-[9px] font-sans text-white/85 mt-0.5">{unit.lbl}</p>
                </div>
                {idx < 3 && <span className="font-bold text-white/80">:</span>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FB923C] to-[#F43F5E] text-white text-[10px] font-bold">
            <Flame className="w-3 h-3" />
            Trending
          </span>
          <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>
            {t('এখন যেটার চাহিদা বাড়ছে', 'Rising demand now')}
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FACC15] text-[#0B1623] text-[10px] font-bold">
            <Trophy className="w-3 h-3" />
            Winning
          </span>
          <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>
            {t('যেটা ভালো বিক্রি হচ্ছে', 'Proven best sellers')}
          </span>
        </div>
      </div>

      {trendingProducts.length > 0 && (
        <div className="flex flex-col gap-3">
          {trendingProducts.map((product, idx) =>
            renderProductCard(product, {
              badge:
                product.resellerBadge === 'trending' || product.resellerBadge === 'winning'
                  ? product.resellerBadge
                  : idx % 2 === 0
                    ? 'trending'
                    : 'winning',
              stacked: true,
            })
          )}
        </div>
      )}
    </div>
  );

  // Reusable Product Card (supports compact carousel & stacked vertical list rows)
  const renderProductCard = (
    product: Product,
    opts?: { badge?: 'trending' | 'winning'; compactCarousel?: boolean; stacked?: boolean }
  ) => {
    const thumb = resolveDisplayImageUrl(product.imageUrl);
    const resellerRate = getResellerBasePrice(product);
    const hasCustomResellerRate =
      typeof product.resellerPrice === 'number' && product.resellerPrice > 0;
    const unitPackagingCost =
      typeof product.packagingCost === 'number' && Number.isFinite(product.packagingCost) && product.packagingCost >= 0
        ? Math.round(product.packagingCost)
        : Math.max(0, Math.round(settings.resellerPackagingCharge ?? 0));
    const range = getSuggestedRange(product, resellerRate);
    const isOut = product.status === 'out_of_stock' || product.stock <= 0;
    const badge =
      opts?.badge ??
      (product.resellerBadge === 'trending' || product.resellerBadge === 'winning'
        ? product.resellerBadge
        : undefined);
    const shareUrl = buildWhatsAppUrl(
      '',
      `${product.title}\nদাম: ${formatMoney(range.minSell, settings.currencySymbol)}\n${product.description || ''}`
    );

    if (opts?.stacked) {
      return (
        <article
          key={product.id}
          className={`w-full rounded-2xl border p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 transition-all duration-200 hover:shadow-md ${
            darkMode
              ? 'bg-slate-900 border-slate-800 hover:border-indigo-500/50'
              : 'bg-white border-slate-200/90 hover:border-indigo-200 shadow-xs'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
            <div className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden shrink-0 ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
              {thumb ? (
                <img src={thumb} alt={product.title} className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Package className="w-8 h-8 text-slate-300" />
                </div>
              )}
              {badge === 'trending' ? (
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#FB923C] to-[#F43F5E] text-white text-[9px] font-bold shadow-xs">
                  <Flame className="w-2.5 h-2.5" />
                  Hot
                </span>
              ) : badge === 'winning' ? (
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FACC15] text-[#0B1623] text-[9px] font-bold shadow-xs">
                  <Trophy className="w-2.5 h-2.5" />
                  Win
                </span>
              ) : isOut ? (
                <span className="absolute inset-x-1 bottom-1 text-center px-1.5 py-0.5 rounded-md bg-red-600/95 text-white text-[9px] font-bold">
                  {t('স্টক শেষ', 'Out')}
                </span>
              ) : null}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
                  {product.category || product.brand || settings.storeName}
                </span>
                {hasCustomResellerRate && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] border border-indigo-100 text-[10px] font-bold">
                    {t('রিসেলার রেট', 'Reseller Rate')}
                  </span>
                )}
                {!isOut && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                    {t(`স্টক ${product.stock}`, `Stock ${product.stock}`)}
                  </span>
                )}
              </div>
              <h3 className={`text-sm sm:text-[15px] font-extrabold leading-snug line-clamp-2 ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                {product.title}
              </h3>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-0.5">
                <div>
                  <span className="text-[10px] text-slate-400 mr-1">{t('রিসেলার দাম:', 'Reseller price:')}</span>
                  <span className={`text-base sm:text-lg font-mono font-extrabold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                    {fmtMoney(resellerRate)}
                  </span>
                </div>
                <span className={`text-xs font-mono ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  {t('বিক্রয়', 'Sell')} {fmtMoney(range.minSell)}–{fmtMoney(range.maxSell)}
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold font-mono ${darkMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
                  <TrendingUp className="w-3 h-3 shrink-0" />
                  {t('লাভ', 'Profit')} {fmtMoney(range.minProfit)}–{fmtMoney(range.maxProfit)}
                </span>
                {unitPackagingCost > 0 && (
                  <span className={`text-[11px] font-mono font-semibold ${darkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                    {t(`প্যাকেজিং: ${fmtMoney(unitPackagingCost)}/পিস`, `Pack: ${fmtMoney(unitPackagingCost)}/pc`)}
                  </span>
                )}
                {typeof product.wholesalePrice === 'number' && product.wholesalePrice > 0 && (
                  <span className="text-[11px] font-mono text-[#4F46E5] font-semibold">
                    {t(
                      `${product.wholesaleMinQty || Math.max(1, settings.resellerWholesaleMinQty ?? 12)}+ পিস নিলে: ${fmtMoney(product.wholesalePrice)}`,
                      `${product.wholesaleMinQty || Math.max(1, settings.resellerWholesaleMinQty ?? 12)}+ pcs: ${fmtMoney(product.wholesalePrice)}`
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:flex-col sm:items-end sm:justify-center sm:shrink-0 sm:w-[168px]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyDetails(product)}
                title={t('বিবরণ কপি করুন', 'Copy details')}
                aria-label={t('পণ্যের বিবরণ কপি করুন', 'Copy product details')}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {copiedId === product.id ? (
                  <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              {shareUrl && (
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('শেয়ার করুন', 'Share')}
                  className="w-9 h-9 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 flex items-center justify-center hover:bg-emerald-100"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                </a>
              )}
            </div>
            <button
              type="button"
              disabled={isOut}
              onClick={() => openOrderModal(product)}
              className="flex-1 sm:w-full h-10 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isOut ? t('স্টক নেই', 'Out of stock') : t('অর্ডার করুন', 'Order Now')}
              {!isOut && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </article>
      );
    }

    return (
      <article
        key={`${opts?.compactCarousel ? 'car-' : ''}${product.id}`}
        className={`rounded-2xl border overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
          opts?.compactCarousel ? 'w-[215px] sm:w-[232px] shrink-0 snap-start' : 'w-full'
        } ${darkMode ? 'bg-slate-900 border-amber-500/35' : 'bg-white border-[#FDE68A] shadow-xs'}`}
      >
        <div className={`relative aspect-square overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
          {thumb ? (
            <img src={thumb} alt={product.title} className="w-full h-full object-cover" loading="lazy" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className="w-9 h-9 text-slate-300" />
            </div>
          )}
          {badge === 'trending' ? (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#FB923C] to-[#F43F5E] text-white text-[10px] font-bold shadow-xs">
              <Flame className="w-3 h-3" />
              Trending
            </span>
          ) : badge === 'winning' ? (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FACC15] text-[#0B1623] text-[10px] font-bold shadow-xs">
              <Trophy className="w-3 h-3" />
              Winning
            </span>
          ) : isOut ? (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
              {t('স্টক শেষ', 'Out of stock')}
            </span>
          ) : null}

          <div className="absolute top-2 right-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleCopyDetails(product)}
              title={t('বিবরণ কপি করুন', 'Copy details')}
              aria-label={t('পণ্যের বিবরণ কপি করুন', 'Copy product details')}
              className="w-7 h-7 rounded-full bg-white/95 text-slate-700 shadow-xs flex items-center justify-center hover:bg-white"
            >
              {copiedId === product.id ? (
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('হোয়াটসঅ্যাপে শেয়ার করুন', 'Share on WhatsApp')}
                className="w-7 h-7 rounded-full bg-white/95 text-emerald-600 shadow-xs flex items-center justify-center hover:bg-white"
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 truncate">
              {product.category || product.brand || settings.storeName}
            </p>
            <h3 className={`text-xs sm:text-[13px] font-bold leading-snug line-clamp-2 min-h-[2.4em] ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
              {product.title}
            </h3>
            <div className="pt-1 space-y-0.5">
              <p className="text-[10px] text-slate-400">
                {hasCustomResellerRate ? t('রিসেলার দাম', 'Reseller price') : t('পাইকারি দাম', 'Wholesale price')}
              </p>
              <p className={`text-base font-mono font-extrabold leading-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                {fmtMoney(resellerRate)}
              </p>
              <p className={`text-[11px] font-mono ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {t('বিক্রয় মূল্য', 'Sell price')} {fmtMoney(range.minSell)}–{fmtMoney(range.maxSell)}
              </p>
              {unitPackagingCost > 0 && (
                <p className={`text-[10px] font-mono font-semibold ${darkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                  {t(`প্যাকেজিং: ${fmtMoney(unitPackagingCost)}/পিস`, `Pack: ${fmtMoney(unitPackagingCost)}/pc`)}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold font-mono ${darkMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {t('লাভ', 'Profit')} {fmtMoney(range.minProfit)}–{fmtMoney(range.maxProfit)}
              </span>
            </div>
            <button
              type="button"
              disabled={isOut}
              onClick={() => openOrderModal(product)}
              className="w-full h-9 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isOut ? t('স্টক নেই', 'Out of stock') : t('অর্ডার করুন', 'Order Now')}
              {!isOut && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </article>
    );
  };

  const renderSidebarContent = (onAfterSelect?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pt-3 pb-4 space-y-4">
        {/* Top Brand Mark */}
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="w-8 h-8 rounded-lg bg-[#0B1623] text-white flex items-center justify-center overflow-hidden shrink-0">
            {logoSrc ? (
              <img src={logoSrc} alt={settings.storeName} className="w-full h-full object-contain bg-white" />
            ) : (
              <Store className="w-4 h-4 text-[#FACC15]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold truncate leading-tight">{settings.storeName}</p>
            <p className="text-[10px] text-slate-400 font-medium">{t('রিসেলার প্যানেল', 'Reseller Panel')}</p>
          </div>
        </div>

        {/* Vibrant Gradient Profile Card (Phone number hidden per request) */}
        <div className="rounded-2xl p-3.5 bg-gradient-to-br from-[#4F46E5] via-[#6D28D9] to-[#7C3AED] text-white shadow-lg shadow-indigo-500/20">
          <button
            type="button"
            onClick={() => {
              if (!isModerator) {
                setTab('membership');
              } else {
                setTab('overview');
              }
              onAfterSelect?.();
            }}
            className="w-full flex items-center gap-3 text-left"
          >
            <div className="w-11 h-11 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
              {logoSrc ? (
                <img src={logoSrc} alt={settings.storeName} className="w-full h-full object-contain rounded-lg" />
              ) : (
                <Store className="w-5 h-5 text-[#4F46E5]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold truncate leading-tight">
                {isModerator && activeModerator?.moderatorName
                  ? activeModerator.moderatorName
                  : seller.ownerName || seller.shopName}
              </p>
              {seller.shopName && (
                <p className="text-[11px] text-white/85 truncate mt-0.5">
                  {seller.shopName}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                {isModerator ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-300 text-[#0B1623] text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    {t('মডারেটর', 'Moderator')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                    {t('সক্রিয় সদস্য', 'Active Member')}
                  </span>
                )}
                {seller.expiresAt && Number.isFinite(Date.parse(seller.expiresAt)) && (() => {
                  const left = Math.ceil((Date.parse(seller.expiresAt) - Date.now()) / 86400000);
                  return (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        left <= 0
                          ? 'bg-red-500 text-white'
                          : left <= 15
                            ? 'bg-amber-300 text-[#0B1623]'
                            : 'bg-white/20 text-white'
                      }`}
                    >
                      {left > 0
                        ? t(`${left} দিন বাকি`, `${left}d left`)
                        : t('মেয়াদ শেষ', 'Expired')}
                    </span>
                  );
                })()}
              </div>
            </div>
            {!isModerator && <ChevronRight className="w-4 h-4 text-white/80 shrink-0" />}
          </button>
        </div>

        {/* Categorized Navigation Groups */}
        <nav className="space-y-4" aria-label={t('রিসেলার মেনু', 'Reseller menu')}>
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-2.5 text-[11px] font-semibold tracking-wide text-slate-400">
                {group.title}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOrderingInit(null);
                      setTab(item.id);
                      onAfterSelect?.();
                    }}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                      active
                        ? darkMode
                          ? 'bg-indigo-500/20 text-indigo-200 font-semibold'
                          : 'bg-[#EEF2FF] text-[#4F46E5] font-semibold'
                        : darkMode
                          ? 'text-slate-200 hover:bg-slate-800'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${toneIconClass(group.tone, active)}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="flex-1 text-left truncate">{item.label}</span>
                    {item.dot && !item.badge && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                    )}
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          active ? 'bg-[#4F46E5] text-white' : darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          <div className={`pt-2 border-t ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
            <button
              type="button"
              onClick={onExit}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                darkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                <ArrowLeft className="w-4 h-4" />
              </span>
              <span className="truncate">{t('স্টোরফ্রন্টে ফিরুন', 'Back to Store')}</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Utility Bar — Fixed at the very bottom on desktop */}
      <div className={`shrink-0 px-3 py-3 border-t flex items-center justify-between gap-2 ${darkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'}`}>
        <div className={`inline-flex items-center p-0.5 rounded-full text-[11px] font-semibold ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 rounded-full transition-colors ${lang === 'en' ? 'bg-[#4F46E5] text-white shadow-xs' : darkMode ? 'text-slate-300' : 'text-slate-600'}`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`px-2.5 py-1 rounded-full transition-colors ${lang === 'bn' ? 'bg-[#4F46E5] text-white shadow-xs' : darkMode ? 'text-slate-300' : 'text-slate-600'}`}
          >
            বাংলা
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            aria-label={t('থিম পরিবর্তন করুন', 'Toggle dark mode')}
            className={`w-8 h-8 rounded-full flex items-center justify-center border ${darkMode ? 'border-slate-700 bg-slate-800 text-amber-300' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {!isModerator && (
            <button
              type="button"
              onClick={() => {
                setOrderingInit(null);
                setTab('membership');
                setProfileDraft({
                  ownerName: seller.ownerName || '',
                  shopName: seller.shopName || '',
                  phone: seller.phone || '',
                  city: seller.city || '',
                });
                setProfileError('');
                setEditingProfile(true);
                onAfterSelect?.();
              }}
              aria-label={t('প্রোফাইল এডিট', 'Edit profile')}
              className={`w-8 h-8 rounded-full flex items-center justify-center border ${darkMode ? 'border-slate-700 bg-slate-800 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label={t('লগআউট', 'Logout')}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-red-200 bg-red-50 text-red-500 hover:bg-red-100"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex overflow-x-hidden ${darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8F9FC] text-slate-900'}`}>
      {/* Desktop Sidebar — Fixed full viewport height so EN/বাংলা bar stays pinned at the very bottom */}
      <aside className={`hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-[262px] lg:h-screen flex-col border-r z-30 ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/80'}`}>
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-950/55 backdrop-blur-xs flex" onClick={() => setMobileDrawerOpen(false)}>
          <aside className={`w-[280px] max-w-[85vw] h-full shadow-2xl ${darkMode ? 'bg-slate-900' : 'bg-white'}`} onClick={(e) => e.stopPropagation()}>
            {renderSidebarContent(() => setMobileDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8 lg:pl-[262px]">
        {/* Sticky Top Bar — Always shows the logged-in reseller's phone number at the top */}
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur-md ${
            darkMode ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200/80'
          }`}
        >
          <div className="max-w-[1280px] mx-auto px-3.5 sm:px-6 lg:px-7 h-14 sm:h-16 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label={t('মেনু খুলুন', 'Open menu')}
                className={`lg:hidden p-2 rounded-xl border shrink-0 ${darkMode ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-slate-50 text-slate-700'}`}
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-400 truncate hidden sm:inline">
                    {todayLabel}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-bold truncate mt-0.5">
                  <span className="hidden sm:inline">{t('হ্যালো, ', 'Hello, ')}{seller.ownerName || seller.shopName} 👋</span>
                  <span className="sm:hidden">{pageTitle}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className={`hidden md:flex items-center gap-2 px-3 h-9 w-52 lg:w-64 rounded-full border ${
                darkMode ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (tab !== 'products') {
                      setOrderingInit(null);
                      setTab('products');
                    }
                  }}
                  placeholder={t('প্রোডাক্ট খুঁজুন...', 'Search products...')}
                  className="w-full bg-transparent text-xs focus:outline-none placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setHideMoney((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  darkMode ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {hideMoney ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{hideMoney ? t('টাকা দেখুন', 'Show Money') : t('টাকা লুকান', 'Hide Money')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderingInit(null);
                  setTab('products');
                }}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('অর্ডার দিন', 'New Order')}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="w-full max-w-[1280px] mx-auto px-3.5 sm:px-6 lg:px-7 py-4 sm:py-6 space-y-5">
          {!bannerDismissed && (
            <div className={`rounded-2xl border px-4 py-2.5 flex items-center justify-between gap-3 ${
              darkMode
                ? 'bg-indigo-950/50 border-indigo-800/70 text-indigo-100'
                : 'bg-gradient-to-r from-[#EEF2FF] via-white to-[#F5F3FF] border-indigo-100 text-slate-800'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#0B1623] text-white flex items-center justify-center shrink-0 overflow-hidden">
                  {logoSrc ? (
                    <img src={logoSrc} alt={settings.storeName} className="w-full h-full object-contain bg-white" />
                  ) : (
                    <Store className="w-4 h-4 text-[#FACC15]" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {t(`${settings.storeName} রিসেলার পোর্টাল`, `${settings.storeName} Reseller Portal`)}
                  </p>
                  <p className={`text-[11px] truncate ${darkMode ? 'text-indigo-200/80' : 'text-slate-500'}`}>
                    {settings.announcement || t('অর্ডার আর টাকার খবর সাথে সাথে লাইভ আপডেট পান।', 'Track orders, profits, and order balance updates in real time.')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTab('notifications')}
                  className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1623] text-white text-[11px] font-bold hover:bg-[#16273B]"
                >
                  <Bell className="w-3 h-3 text-[#FACC15]" />
                  {t('ঘোষণা', 'Updates')}
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  aria-label={t('ব্যানার বন্ধ করুন', 'Dismiss banner')}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {toast && (
            <div className="p-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* 5-STEP RESELLER ORDER PLACEMENT PAGE */}
          {orderingInit ? (
            <ResellerOrderBuilder
              initialProduct={orderingInit.product}
              initialQty={orderingInit.qty}
              initialBasePriceOverride={orderingInit.basePriceOverride}
              orderBalance={stats.orderBalance}
              allProducts={activeProducts}
              settings={settings}
              lang={lang}
              darkMode={darkMode}
              onBack={() => setOrderingInit(null)}
              onGoToWallet={() => {
                setOrderingInit(null);
                setTab('wallet');
              }}
              onSuccess={(orderNum) => {
                setOrderingInit(null);
                setTab('orders');
                showNotice(
                  t(
                    `ওয়ালেট থেকে ডেলিভারি + প্যাকেজিং চার্জ কেটে রিসেলার অর্ডার #${orderNum} কনফার্ম করা হয়েছে!`,
                    `Delivery + packaging deducted from wallet and reseller order #${orderNum} confirmed!`
                  )
                );
              }}
              onSubmitOrder={onCreateResellerOrder}
            />
          ) : (
            <>

          {/* 1. DASHBOARD / OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Left Gradient Dual Wallet Card */}
                <div className="lg:col-span-4 rounded-2xl p-5 bg-gradient-to-br from-[#4F46E5] via-[#6366F1] to-[#7C3AED] text-white shadow-lg shadow-indigo-500/20 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white/90">
                      <span className="inline-flex items-center gap-1.5">
                        <Wallet className="w-4 h-4" />
                        {t('উপার্জন ব্যালেন্স', 'Earning Balance')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/18 text-[10px] font-mono">
                        {t('অর্ডার ব্যালেন্স:', 'Order:')} {fmtMoney(stats.orderBalance)}
                      </span>
                    </div>
                    <p className="text-3xl sm:text-4xl font-mono font-extrabold tracking-tight">
                      {fmtMoney(stats.earningBalance)}
                    </p>
                    <span className="inline-block px-3 py-1 rounded-full bg-white/18 text-xs font-mono font-semibold">
                      {t('অপেক্ষমাণ লাভ:', 'Pending Profit:')} {fmtMoney(stats.pendingProfit)}
                    </span>
                    <p className="flex items-center gap-1.5 text-xs text-white/90 pt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                      {t('এখনই তোলা যাবে', 'Available to withdraw')}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {!isModerator ? (
                      <button
                        type="button"
                        onClick={() => setTab('withdraw')}
                        className="h-10 rounded-xl bg-white text-[#4F46E5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-50 shadow-xs"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        {t('উইথড্র', 'Withdraw')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="h-10 rounded-xl bg-white text-[#4F46E5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-50 shadow-xs"
                      >
                        <ClipboardList className="w-4 h-4" />
                        {t('আমার অর্ডার', 'Orders')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('wallet')}
                      className="h-10 rounded-xl bg-white/18 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 border border-white/20"
                    >
                      <Plus className="w-4 h-4" />
                      {t('ওয়ালেট / টপ-আপ', 'Wallet / Top-up')}
                    </button>
                  </div>
                </div>

                {/* Middle "এখন" Status Summary Card */}
                <div className={`lg:col-span-5 rounded-2xl border p-5 shadow-xs flex flex-col justify-between ${cardSurface}`}>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-extrabold">{t('এখন', 'Now')}</h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-bold text-[#4F46E5] inline-flex items-center gap-0.5 hover:underline"
                    >
                      {t('সব অর্ডার', 'All Orders')}
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {[
                      {
                        label: t('রিভিউ বাকি', 'Pending Review'),
                        sub: t('দেওয়া হয়েছে, এখনো কনফার্ম হয়নি', 'Submitted, awaiting confirmation'),
                        count: stats.pendingCount,
                        icon: Clock,
                        iconCls: 'bg-amber-50 text-amber-600',
                        filter: 'pending' as OrderStatus,
                      },
                      {
                        label: t('কুরিয়ারে / পথে', 'In Courier / Transit'),
                        sub: t('কনফার্ম থেকে ডেলিভারির পথে', 'Confirmed and on the way'),
                        count: stats.inTransitCount,
                        icon: Truck,
                        iconCls: 'bg-sky-50 text-sky-600',
                        filter: 'shipped' as OrderStatus,
                      },
                      {
                        label: t('ডেলিভার্ড, টাকা আসছে', 'Delivered'),
                        sub: t('লাভ সরাসরি ওয়ালেটে যুক্ত', 'Profit credited to wallet'),
                        count: stats.deliveredCount,
                        icon: CheckCircle2,
                        iconCls: 'bg-emerald-50 text-emerald-600',
                        filter: 'delivered' as OrderStatus,
                      },
                      {
                        label: t('হোল্ড / ডেলিভারি হয়নি', 'Cancelled / Hold'),
                        sub: t('দেখে নিন কী হয়েছে', 'Check order details'),
                        count: stats.cancelledCount,
                        icon: PauseCircle,
                        iconCls: 'bg-rose-50 text-rose-500',
                        filter: 'cancelled' as OrderStatus,
                      },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <button
                          key={row.label}
                          type="button"
                          onClick={() => {
                            setOrderStatusFilter(row.filter);
                            setTab('orders');
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl transition-colors text-left ${
                            darkMode ? 'hover:bg-slate-800' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${row.iconCls}`}>
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{row.label}</p>
                              <p className="text-[11px] text-slate-400 truncate">{row.sub}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-sm font-mono font-extrabold">{row.count}</span>
                            <ChevronRight className="w-4 h-4 text-slate-300" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right "দ্রুত কাজ" Quick Actions */}
                <div className={`lg:col-span-3 rounded-2xl border p-5 shadow-xs ${cardSurface}`}>
                  <h2 className="text-sm font-extrabold mb-3">{t('দ্রুত কাজ', 'Quick Actions')}</h2>
                  <div className="grid grid-cols-3 lg:grid-cols-2 gap-2.5">
                    {[
                      { label: t('অর্ডার দিন', 'Order'), icon: ShoppingBag, cls: 'bg-indigo-50 text-[#4F46E5]', onClick: () => setTab('products') },
                      { label: t('ওয়ালেট', 'Wallet'), icon: Plus, cls: 'bg-emerald-50 text-emerald-600', onClick: () => setTab('wallet') },
                      ...(!isModerator
                        ? [{ label: t('উইথড্র', 'Withdraw'), icon: ArrowUpRight, cls: 'bg-violet-50 text-violet-600', onClick: () => setTab('withdraw') }]
                        : [{ label: t('গাইড', 'Guide'), icon: PlayCircle, cls: 'bg-violet-50 text-violet-600', onClick: () => setTab('guide') }]),
                      { label: t('আমার অর্ডার', 'Orders'), icon: Package, cls: 'bg-sky-50 text-sky-600', onClick: () => setTab('orders') },
                      { label: t('মিডিয়া', 'Media'), icon: ImageIcon, cls: 'bg-amber-50 text-amber-600', onClick: () => setTab('media') },
                      {
                        label: t('সাপোর্ট', 'Support'),
                        icon: MessageCircle,
                        cls: 'bg-rose-50 text-rose-500',
                        href: adminWaUrl || undefined,
                        onClick: () => setTab('notifications'),
                      },
                    ].map((act) => {
                      const Icon = act.icon;
                      const tileCls = `p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors ${
                        darkMode
                          ? 'bg-slate-800/60 border-slate-700 hover:bg-slate-800'
                          : 'bg-slate-50/70 border-slate-100 hover:bg-indigo-50/50 hover:border-indigo-200'
                      }`;
                      const inner = (
                        <>
                          <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${act.cls}`}>
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-bold truncate max-w-full">{act.label}</span>
                        </>
                      );
                      return act.href ? (
                        <a
                          key={act.label}
                          href={act.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={tileCls}
                        >
                          {inner}
                        </a>
                      ) : (
                        <button
                          key={act.label}
                          type="button"
                          onClick={act.onClick}
                          className={tileCls}
                        >
                          {inner}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Trending & Winning Products right below the Dashboard bento row */}
              {renderTrendingSection()}

              {/* টুলস ও লিংক (Tools & Links 2x4 Grid) */}
              <div className={`rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 ${cardSurface}`}>
                <h2 className="text-sm font-extrabold">{t('টুলস ও লিংক', 'Tools & Links')}</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'wholesale' as ResellerTab, label: t('পাইকারি', 'Wholesale'), icon: Warehouse, ownerOnly: false },
                    { id: 'marketing' as ResellerTab, label: t('অ্যাড / ওয়েবসাইট / বুস্ট', 'Ads / Website / Boost'), icon: Megaphone, ownerOnly: false },
                    { id: 'perks' as ResellerTab, label: t('আমার প্যাকেজের সুবিধা', 'Package Benefits'), icon: Video, ownerOnly: true },
                    { id: 'guide' as ResellerTab, label: t('কিভাবে ব্যবহার করবেন', 'How to Use'), icon: PlayCircle, ownerOnly: false },
                    { id: 'membership' as ResellerTab, label: t('মেম্বারশিপ', 'Membership'), icon: CreditCard, ownerOnly: true },
                    { id: 'notifications' as ResellerTab, label: t('নোটিফিকেশন', 'Notifications'), icon: Bell, ownerOnly: false },
                    { id: 'withdraw' as ResellerTab, label: t('উইথড্র', 'Withdraw'), icon: ArrowDownToLine, ownerOnly: true },
                  ]
                    .filter((item) => !isModerator || !item.ownerOnly)
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTab(item.id)}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 text-left transition-colors ${
                            darkMode
                              ? 'bg-slate-800/70 border-slate-700 text-slate-200 hover:bg-slate-800'
                              : 'bg-slate-50/80 border-slate-200/80 text-slate-700 hover:bg-indigo-50/70 hover:border-indigo-200'
                          }`}
                        >
                          <Icon className="w-4 h-4 text-[#4F46E5] shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* গত ৩০ দিন (Last 30 Days 4 KPI Cards) */}
              <div className="space-y-3">
                <h2 className="text-sm font-extrabold">{t('গত ৩০ দিন', 'Last 30 Days')}</h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1.5 ${cardSurface}`}>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {t('আজকের অর্ডার', "Today's Orders")}
                    </p>
                    <p className="text-2xl font-mono font-extrabold">{stats.todayOrders}</p>
                    <p className="text-[11px] text-slate-400">
                      {t(`গতকাল ${stats.yesterdayOrders}টা`, `Yesterday ${stats.yesterdayOrders}`)}
                    </p>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1.5 ${cardSurface}`}>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5" />
                      {t('৩০ দিনে অর্ডার', 'Orders in 30 Days')}
                    </p>
                    <p className="text-2xl font-mono font-extrabold">{stats.last30OrdersCount}</p>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-2 ${cardSurface}`}>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('ডেলিভারি সাফল্য', 'Delivery Success')}
                    </p>
                    <p className="text-2xl font-mono font-extrabold">{stats.last30DeliveryRate}%</p>
                    <div className={`h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, stats.last30DeliveryRate)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {t(
                        `${stats.last30Finished}টা শেষ হওয়ার মধ্যে ${stats.last30DeliveredCount}টা ডেলিভার্ড`,
                        `${stats.last30DeliveredCount} delivered of ${stats.last30Finished} completed`
                      )}
                    </p>
                  </div>
                  <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md space-y-1.5">
                    <p className="text-xs text-white/90 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5" />
                      {t('৩০ দিনের লাভ', '30-Day Profit')}
                    </p>
                    <p className="text-2xl sm:text-3xl font-mono font-extrabold">
                      {fmtMoney(stats.last30DeliveredProfit)}
                    </p>
                    <p className="text-[11px] text-white/85">
                      {t('ডেলিভার্ড অর্ডার থেকে (আনুমানিক)', 'From delivered orders (estimated)')}
                    </p>
                  </div>
                </div>
              </div>

              {/* প্রতিদিনের অর্ডার (Daily Chart + Outcome + Active Package) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 30-day Stacked Bar Chart */}
                <div className={`lg:col-span-8 rounded-2xl border p-4 sm:p-5 shadow-xs space-y-4 ${cardSurface}`}>
                  <div>
                    <h3 className="text-sm font-extrabold">{t('প্রতিদিনের অর্ডার', 'Daily Orders')}</h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {t('প্রতিদিনের অর্ডার এখন পর্যন্ত কেমন শেষ হয়েছে, সেই রঙে', 'Daily order breakdown by current status')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      {t('ডেলিভার্ড', 'Delivered')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      {t('চলছে', 'Ongoing')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      {t('ফেরত / বাতিল', 'Returned / Cancelled')}
                    </span>
                  </div>

                  {(() => {
                    const maxTotal = Math.max(2, ...stats.dailyBuckets.map((b) => b.total));
                    return (
                      <div className="space-y-2">
                        <div className={`h-44 flex items-end gap-1 pt-4 border-b ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                          {stats.dailyBuckets.map((b) => {
                            const delPct = (b.delivered / maxTotal) * 100;
                            const ongPct = (b.ongoing / maxTotal) * 100;
                            const canPct = (b.cancelled / maxTotal) * 100;
                            return (
                              <div
                                key={b.dayMs}
                                title={`${b.label}: ${b.total} (${b.delivered} ডেলিভার্ড, ${b.ongoing} চলছে, ${b.cancelled} বাতিল)`}
                                className="flex-1 h-full flex flex-col justify-end gap-0.5 group"
                              >
                                {b.cancelled > 0 && (
                                  <div
                                    className="w-full rounded-t-sm bg-rose-500 transition-all"
                                    style={{ height: `${Math.max(4, canPct)}%` }}
                                  />
                                )}
                                {b.ongoing > 0 && (
                                  <div
                                    className={`w-full bg-amber-400 transition-all ${b.cancelled === 0 ? 'rounded-t-sm' : ''}`}
                                    style={{ height: `${Math.max(4, ongPct)}%` }}
                                  />
                                )}
                                {b.delivered > 0 && (
                                  <div
                                    className={`w-full bg-emerald-500 transition-all ${b.cancelled === 0 && b.ongoing === 0 ? 'rounded-t-sm' : ''}`}
                                    style={{ height: `${Math.max(4, delPct)}%` }}
                                  />
                                )}
                                {b.total === 0 && (
                                  <div className={`w-full h-[2px] rounded-full ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`} />
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>{stats.dailyBuckets[0]?.label}</span>
                          <span>{stats.dailyBuckets[14]?.label}</span>
                          <span>{stats.dailyBuckets[29]?.label}</span>
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowOrderTable((v) => !v)}
                      className="text-xs font-bold text-[#4F46E5] inline-flex items-center gap-1 hover:underline"
                    >
                      <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showOrderTable ? 'rotate-90' : ''}`} />
                      {t('টেবিল হিসেবে দেখুন', 'View as Table')}
                    </button>
                    {showOrderTable && (
                      <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-200 text-xs">
                        <table className="w-full text-left">
                          <thead className={darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-50 text-slate-600'}>
                            <tr>
                              <th className="py-2 px-3">{t('তারিখ', 'Date')}</th>
                              <th className="py-2 px-3 text-right">{t('মোট', 'Total')}</th>
                              <th className="py-2 px-3 text-right">{t('ডেলিভার্ড', 'Delivered')}</th>
                              <th className="py-2 px-3 text-right">{t('বাতিল', 'Cancelled')}</th>
                              <th className="py-2 px-3 text-right">{t('লাভ', 'Profit')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {[...stats.dailyBuckets].reverse().filter((b) => b.total > 0).length === 0 ? (
                              <tr>
                                <td colSpan={5} className="py-4 text-center text-slate-400">
                                  {t('গত ৩০ দিনে কোনো অর্ডার নেই', 'No orders in last 30 days')}
                                </td>
                              </tr>
                            ) : (
                              [...stats.dailyBuckets].reverse().filter((b) => b.total > 0).map((b) => (
                                <tr key={b.dayMs}>
                                  <td className="py-1.5 px-3 font-medium">{b.label}</td>
                                  <td className="py-1.5 px-3 text-right font-mono">{b.total}</td>
                                  <td className="py-1.5 px-3 text-right font-mono text-emerald-600">{b.delivered}</td>
                                  <td className="py-1.5 px-3 text-right font-mono text-rose-500">{b.cancelled}</td>
                                  <td className="py-1.5 px-3 text-right font-mono font-bold">{fmtMoney(b.profit)}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right column: অর্ডারগুলো কেমন শেষ হলো + সক্রিয় প্যাকেজ */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                  <div className={`rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 ${cardSurface}`}>
                    <div>
                      <h3 className="text-sm font-extrabold">{t('অর্ডারগুলো কেমন শেষ হলো', 'How Orders Finished')}</h3>
                      <p className="text-[11px] text-slate-400">
                        {t(`গত ৩০ দিনের ${stats.last30OrdersCount}টা অর্ডার`, `${stats.last30OrdersCount} orders in 30 days`)}
                      </p>
                    </div>
                    {(() => {
                      const denom = Math.max(1, stats.last30OrdersCount);
                      const delPct = Math.round((stats.last30DeliveredCount / denom) * 100);
                      const ongPct = Math.round((stats.last30OngoingCount / denom) * 100);
                      const canPct = Math.round((stats.last30CancelledCount / denom) * 100);
                      return (
                        <>
                          <div className={`h-2.5 rounded-full overflow-hidden flex ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                            {delPct > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${delPct}%` }} />}
                            {ongPct > 0 && <div className="bg-amber-400 h-full" style={{ width: `${ongPct}%` }} />}
                            {canPct > 0 && <div className="bg-rose-500 h-full" style={{ width: `${canPct}%` }} />}
                          </div>
                          <div className="space-y-1.5 text-xs">
                            {[
                              { label: t('ডেলিভার্ড', 'Delivered'), count: stats.last30DeliveredCount, pct: delPct, dot: 'bg-emerald-500' },
                              { label: t('চলছে', 'Ongoing'), count: stats.last30OngoingCount, pct: ongPct, dot: 'bg-amber-400' },
                              { label: t('ফেরত / বাতিল', 'Cancelled'), count: stats.last30CancelledCount, pct: canPct, dot: 'bg-rose-500' },
                            ].map((r) => (
                              <div key={r.label} className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-2">
                                  <span className={`w-2 h-2 rounded-full ${r.dot}`} />
                                  {r.label}
                                </span>
                                <span className="font-mono font-bold">
                                  {r.count} <span className="text-slate-400 font-normal ml-1">{r.pct}%</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* সক্রিয় প্যাকেজ (Active Package Card) */}
                  {(() => {
                    const activeTierSpec =
                      packageTiers.find((p) => p.id === (seller.packageTier || 'starting')) ||
                      packageTiers[0];
                    const expMs = seller.expiresAt ? Date.parse(seller.expiresAt) : NaN;
                    const hasExp = Number.isFinite(expMs);
                    const daysLeft = hasExp ? Math.max(0, Math.ceil((expMs - nowMs) / 86400000)) : seller.accessDays || 160;
                    const totalDays = Math.max(1, seller.accessDays || activeTierSpec.days);
                    const pct = Math.min(100, Math.max(8, Math.round((daysLeft / totalDays) * 100)));
                    const expDateStr = hasExp
                      ? new Date(expMs).toLocaleDateString(isBn ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
                      : '-';
                    return (
                      <button
                        type="button"
                        onClick={() => !isModerator && setTab('membership')}
                        className={`w-full text-left rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 transition-colors ${cardSurface} ${!isModerator ? 'hover:border-indigo-300' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-xl bg-violet-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                              <Crown className="w-5 h-5" />
                            </span>
                            <div>
                              <p className="text-[11px] text-slate-400 font-semibold">{t('সক্রিয় প্যাকেজ', 'Active Package')}</p>
                              <p className="text-sm font-extrabold">{activeTierSpec.name}</p>
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            daysLeft > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}>
                            {daysLeft > 0 ? t('সক্রিয়', 'Active') : t('মেয়াদ শেষ', 'Expired')}
                          </span>
                        </div>
                        <div className={`h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                          <div className="h-full bg-[#4F46E5] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>{t(`মেয়াদ শেষ ${expDateStr}`, `Expires ${expDateStr}`)}</span>
                          <span className="font-mono font-bold text-slate-600">{t(`${daysLeft} দিন বাকি`, `${daysLeft}d left`)}</span>
                        </div>
                      </button>
                    );
                  })()}
                </div>
              </div>

              <ProfitAnalyticsCard
                orders={resellerOrders}
                currencySymbol={settings.currencySymbol}
                lang={lang}
                darkMode={darkMode}
                title={t('আপনার প্যাকেজিং খরচ ও মাসিক লাভের রিপোর্ট', 'Your Packaging Cost & Monthly Profit Report')}
              />
            </div>
          )}

          {/* 2. PRODUCTS VIEW (Category pills top + Trending Banner + Vertically Stacked Cards) */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Package className="w-5 h-5 text-[#4F46E5]" />
                  {t('পণ্য', 'Products')}
                </h2>
                <p className="text-xs font-semibold text-slate-400">
                  {t(
                    `${filteredProducts.length}টা প্রোডাক্ট পাওয়া যাচ্ছে`,
                    `${filteredProducts.length} products available`
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {categoryList.map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                        active
                          ? 'bg-[#4F46E5] border-[#4F46E5] text-white shadow-xs'
                          : darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-300'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-[#4F46E5]/40'
                      }`}
                    >
                      {cat === 'All' ? t('সব', 'All') : cat}
                    </button>
                  );
                })}
              </div>

              <div className={`flex items-center gap-2.5 px-4 h-11 rounded-full border shadow-2xs ${darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('প্রোডাক্ট খুঁজুন... (নাম বা ধরন)', 'Search products... (name or category)')}
                  className="w-full bg-transparent text-base sm:text-sm focus:outline-none placeholder:text-slate-400"
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} className="p-1 text-slate-400 hover:text-slate-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {categoryFilter === 'All' && !search.trim() && renderTrendingSection()}

              <div className="pt-1 space-y-3">
                <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[#4F46E5]" />
                  {t('সব প্রোডাক্ট', 'All Products')}
                  <span className="text-xs font-mono font-semibold text-slate-400">({filteredProducts.length})</span>
                </h3>
                {filteredProducts.length === 0 ? (
                  <div className={`rounded-2xl border p-10 text-center space-y-2 ${cardSurface}`}>
                    <Package className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-semibold">{t('কোনো প্রোডাক্ট পাওয়া যায়নি', 'No products found')}</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filteredProducts.map((p) => renderProductCard(p, { stacked: true }))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. WHOLESALE VIEW */}
          {tab === 'wholesale' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center shadow-sm shrink-0">
                  <Warehouse className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold">{t('পাইকারি', 'Wholesale')}</h2>
                  <p className="text-xs text-slate-400">
                    {t('সরাসরি পাইকারি দামে প্রোডাক্ট কিনে নিজের দামে বিক্রি করুন।', 'Buy directly at wholesale rates and sell at your own price.')}
                  </p>
                </div>
              </div>

              <div className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                darkMode
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('আমাদের পাইকারি পলিসি: আপনার active অ্যাকাউন্টের সাথে পাইকারি সুবিধা চালু আছে।', 'Wholesale Policy: Wholesale pricing is active with your reseller account.')}</span>
              </div>

              {/* Products / My Orders switcher */}
              <div className={`grid grid-cols-2 p-1 rounded-xl border ${cardSurface}`}>
                <button
                  type="button"
                  onClick={() => setWholesaleSubTab('products')}
                  className={`py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    wholesaleSubTab === 'products' ? 'bg-[#4F46E5] text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4" />
                  {t('সব প্রোডাক্ট', 'Products')}
                </button>
                <button
                  type="button"
                  onClick={() => setWholesaleSubTab('orders')}
                  className={`py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    wholesaleSubTab === 'orders' ? 'bg-[#4F46E5] text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <Truck className="w-4 h-4" />
                  {t('অর্ডার রয়েছে', 'My Orders')} ({resellerOrders.length})
                </button>
              </div>

              {wholesaleSubTab === 'products' ? (
                <>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {categoryList.map((cat) => {
                      const active = wholesaleCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setWholesaleCategory(cat)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                            active
                              ? 'bg-[#4F46E5] border-[#4F46E5] text-white shadow-xs'
                              : darkMode
                                ? 'bg-slate-900 border-slate-700 text-slate-300'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-[#4F46E5]/40'
                          }`}
                        >
                          {cat === 'All' ? t('সব', 'All') : cat}
                        </button>
                      );
                    })}
                  </div>

                  <div className={`flex items-center gap-2.5 px-4 h-11 rounded-full border ${darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="search"
                      value={wholesaleSearch}
                      onChange={(e) => setWholesaleSearch(e.target.value)}
                      placeholder={t('পাইকারি প্রোডাক্ট খুঁজুন...', 'Search wholesale products...')}
                      className="w-full bg-transparent text-base sm:text-sm focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    {wholesaleProducts.map((p) => {
                      const wp =
                        typeof p.wholesalePrice === 'number' && p.wholesalePrice > 0
                          ? Math.round(p.wholesalePrice)
                          : getResellerBasePrice(p);
                      const thumb = resolveDisplayImageUrl(p.imageUrl);
                      const configuredMin =
                        typeof p.wholesaleMinQty === 'number' && p.wholesaleMinQty > 0
                          ? p.wholesaleMinQty
                          : Math.max(1, settings.resellerWholesaleMinQty ?? 12);
                      const minQty = Math.min(Math.max(1, p.stock), configuredMin);
                      const qty = wholesaleQtyMap[p.id] ?? minQty;
                      const isOut = p.status === 'out_of_stock' || p.stock <= 0;
                      return (
                        <div key={p.id} className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 shadow-xs ${cardSurface}`}>
                          <div className="flex gap-3.5">
                            <div className={`w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden shrink-0 ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                              {thumb ? (
                                <img src={thumb} alt={p.title} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Package className="w-7 h-7 text-slate-300" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <h3 className="text-xs sm:text-sm font-bold line-clamp-2 leading-snug">{p.title}</h3>
                              <p className="text-sm font-mono font-extrabold text-[#4F46E5]">
                                {fmtMoney(wp)}{' '}
                                <span className="text-[11px] font-sans font-normal text-slate-400">
                                  {t('প্রতি পিস', 'per piece')}
                                </span>
                              </p>
                              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                                <span className={`px-2 py-0.5 rounded-full border ${darkMode ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                                  {t(`সর্বনিম্ন ${minQty} পিস`, `Min ${minQty} pcs`)}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full ${isOut ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                  {isOut ? t('স্টক নেই', 'Out of stock') : t(`স্টক ${p.stock}`, `Stock ${p.stock}`)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <div className={`inline-flex items-center rounded-xl border h-10 px-1 ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                              <button
                                type="button"
                                disabled={isOut || qty <= 1}
                                onClick={() => setWholesaleQtyMap((prev) => ({ ...prev, [p.id]: Math.max(1, qty - 1) }))}
                                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200/60 disabled:opacity-40"
                                aria-label="কম করুন"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-10 text-center text-xs font-mono font-bold">{qty}</span>
                              <button
                                type="button"
                                disabled={isOut || qty >= Math.max(1, p.stock)}
                                onClick={() => setWholesaleQtyMap((prev) => ({ ...prev, [p.id]: Math.min(Math.max(1, p.stock), qty + 1) }))}
                                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200/60 disabled:opacity-40"
                                aria-label="বাড়ান"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={isOut}
                              onClick={() => openOrderModal(p, qty, true)}
                              className="flex-1 h-10 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-40"
                            >
                              {t('অর্ডার করুন', 'Add to Order')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {resellerOrders.length === 0 ? (
                    <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardSurface}`}>
                      <p className="text-sm font-semibold">{t('এখনো কোনো অর্ডার নেই।', 'No orders placed yet.')}</p>
                      <button
                        type="button"
                        onClick={() => setWholesaleSubTab('products')}
                        className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-xs font-bold"
                      >
                        {t('পাইকারি প্রোডাক্ট দেখুন', 'Browse Wholesale Products')}
                      </button>
                    </div>
                  ) : (
                    <>
                      {resellerOrders.slice(0, 15).map((ord) => {
                        const meta = ORDER_STATUS_META[ord.orderStatus];
                        return (
                          <div key={ord.id} className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs ${cardSurface}`}>
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-bold text-sm truncate">{ord.productTitle} × {ord.quantity}</p>
                              <p className="text-slate-400 font-mono">
                                #{ord.orderNumber} · {ord.customerName} · {fmtMoney(ord.customerTotal)}
                              </p>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${meta.badge}`}>
                              {isBn ? meta.bn : meta.en}
                            </span>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="w-full py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-[#4F46E5] text-xs font-bold hover:bg-indigo-100"
                      >
                        {t('সব অর্ডার পেজে দেখুন →', 'View Full Orders Page →')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. MEDIA LIBRARY (2 Sub-Tabs: মিডিয়া গ্যালারি + 9-Card AI প্রম্পট) */}
          {tab === 'media' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold">{t('মিডিয়া লাইব্রেরি', 'Media Library')}</h2>
                    <p className="text-xs text-slate-400">
                      {t('পণ্যের সব ছবি, ভিডিও ডাউনলোড এবং ৯টি রেডি AI অ্যাড প্রম্পট।', 'Browse product media assets and 9 ready-to-use AI design prompts.')}
                    </p>
                  </div>
                </div>
                <div className={`w-full sm:w-64 flex items-center gap-2 px-3.5 h-10 rounded-xl border ${darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="search"
                    value={mediaSearch}
                    onChange={(e) => setMediaSearch(e.target.value)}
                    placeholder={t('মিডিয়া খুঁজুন...', 'Search media...')}
                    className="w-full bg-transparent text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* 2-Tab Switcher matching video */}
              <div className={`grid grid-cols-2 p-1 rounded-xl border ${cardSurface}`}>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('gallery')}
                  className={`py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mediaSubTab === 'gallery' ? 'bg-[#4F46E5] text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  {t('মিডিয়া গ্যালারি', 'Media Gallery')}
                </button>
                <button
                  type="button"
                  onClick={() => setMediaSubTab('prompts')}
                  className={`py-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mediaSubTab === 'prompts' ? 'bg-[#4F46E5] text-white shadow-xs' : 'text-slate-500'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  {t('AI প্রম্পট', 'AI Prompts')} ({AI_DESIGN_PROMPTS.length})
                </button>
              </div>

              {mediaSubTab === 'gallery' ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {categoryList.map((cat) => {
                      const active = mediaCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setMediaCategory(cat)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                            active
                              ? 'bg-[#4F46E5] border-[#4F46E5] text-white shadow-xs'
                              : darkMode
                                ? 'bg-slate-900 border-slate-700 text-slate-300'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-[#4F46E5]/40'
                          }`}
                        >
                          {cat === 'All' ? t('সব', 'All') : cat}
                        </button>
                      );
                    })}
                  </div>

                  {mediaGalleryProducts.length === 0 ? (
                    <div className={`rounded-2xl border p-10 text-center space-y-2 ${cardSurface}`}>
                      <ImageIcon className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-semibold">{t('কোনো মিডিয়া পাওয়া যায়নি', 'No product media found')}</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {mediaGalleryProducts.map((p) => {
                        const thumb = resolveDisplayImageUrl(p.imageUrl);
                        return (
                          <div key={p.id} className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 shadow-xs ${cardSurface}`}>
                            <div className={`w-24 h-24 rounded-xl overflow-hidden shrink-0 ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                              {thumb ? (
                                <img src={thumb} alt={p.title} className="w-full h-full object-cover" loading="lazy" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <ImageIcon className="w-7 h-7 text-slate-300" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p className="text-[11px] font-semibold text-slate-400 truncate">
                                {p.category || settings.storeName} · {t('ছবি ও ক্যাপশন প্রস্তুত', 'Photo & Caption Ready')}
                              </p>
                              <p className="text-sm font-extrabold line-clamp-2">{p.title}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {p.photoLink && (
                                  <a
                                    href={p.photoLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="py-2 px-3.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center gap-1.5"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>{t('মিডিয়া ও ছবি খুলুন', 'Open Media')}</span>
                                  </a>
                                )}
                                {p.videoLink && (
                                  <a
                                    href={p.videoLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="py-2 px-3.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                                  >
                                    <Film className="w-3.5 h-3.5" />
                                    <span>{t('ভিডিও দেখুন', 'Watch Video')}</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyDetails(p)}
                                  className="py-2 px-3.5 rounded-xl bg-[#EEF2FF] text-[#4F46E5] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-100"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  {t('ক্যাপশন কপি', 'Copy Caption')}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className={`px-4 py-2.5 rounded-xl border text-xs font-medium flex flex-wrap items-center gap-2 ${
                    darkMode ? 'bg-indigo-500/10 border-indigo-400/30 text-indigo-200' : 'bg-[#EEF2FF] border-indigo-100 text-[#4F46E5]'
                  }`}>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {t(
                        'বাংলা ও ইংরেজি প্রম্পট • ভালো ফলের জন্য Gemini বা ChatGPT-তে প্রোডাক্টের ছবি আর আপনার লোগো দিন।',
                        'Bangla & English prompts • Upload your product photo and brand logo into Gemini or ChatGPT.'
                      )}
                    </span>
                  </div>

                  {/* 9-Card 3-Column AI Prompt Grid matching screen recording */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {AI_DESIGN_PROMPTS.map((item) => {
                      const isExpanded = expandedPromptId === item.id;
                      return (
                        <div key={item.id} className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs ${cardSurface}`}>
                          <div className="space-y-1.5">
                            <h3 className="text-sm font-extrabold">{isBn ? item.titleBn : item.titleEn}</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">{isBn ? item.descBn : item.descEn}</p>
                          </div>
                          <div className="space-y-1.5">
                            <pre className={`p-3 rounded-xl text-[11px] leading-relaxed whitespace-pre-wrap font-mono border transition-all ${
                              isExpanded ? 'max-h-[380px] overflow-y-auto' : 'max-h-[115px] overflow-hidden'
                            } ${
                              darkMode ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}>
                              {item.prompt}
                            </pre>
                            <button
                              type="button"
                              onClick={() => setExpandedPromptId(isExpanded ? null : item.id)}
                              className="text-[11px] font-bold text-[#4F46E5] hover:underline"
                            >
                              {isExpanded ? t('– সংক্ষিপ্ত করুন', '– Show less') : t('+ সম্পূর্ণ দেখুন', '+ Read full prompt')}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(item.prompt, t('প্রম্পট কপি হয়েছে!', 'Prompt copied!'), () => {
                                setCopiedPromptId(item.id);
                                setTimeout(() => setCopiedPromptId(''), 2000);
                              })
                            }
                            className="w-full h-10 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            {copiedPromptId === item.id ? <ClipboardCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            {copiedPromptId === item.id ? t('কপি হয়েছে!', 'Copied!') : t('প্রম্পট কপি করুন', 'Copy Prompt')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. PRODUCT REQUEST (Matches Screenshot 3) */}
          {tab === 'request' && (
            <div className="max-w-2xl space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Send className="w-5 h-5 text-[#4F46E5]" />
                  {t('প্রোডাক্ট রিকোয়েস্ট', 'Product Request')}
                </h2>
                <p className="text-xs text-slate-400">
                  {t(
                    `আপনি যে প্রোডাক্ট চান তা ${settings.storeName}-কে সোর্স করতে বলুন।`,
                    `Ask ${settings.storeName} to source the product you want.`
                  )}
                </p>
              </div>

              <form onSubmit={handleSubmitProductRequest} className={`rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xs ${cardSurface}`}>
                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('প্রোডাক্টের নাম *', 'Product Name *')}</label>
                  <input
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder={t('যেমন: ওয়্যারলেস ইয়ারবাড', 'e.g. Wireless Earbuds')}
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('প্রোডাক্ট ইমেজ URL', 'Product Image URL')}</label>
                  <input
                    type="url"
                    value={reqImageUrl}
                    onChange={(e) => setReqImageUrl(e.target.value)}
                    placeholder="https://example.com/image.jpg"
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('প্রোডাক্ট ডিটেইলস *', 'Product Details *')}</label>
                  <textarea
                    rows={3}
                    required
                    value={reqDetails}
                    onChange={(e) => setReqDetails(e.target.value)}
                    placeholder={t('প্রোডাক্টটি বর্ণনা করুন — ধরন, মান, স্পেসিফিকেশন...', 'Describe the product — type, quality, specs...')}
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border resize-none ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1.5">{t('সম্ভাব্য ক্রয়মূল্য', 'Target Buy Price')}</label>
                    <input
                      type="number"
                      min={0}
                      value={reqBuyPrice}
                      onChange={(e) => setReqBuyPrice(e.target.value)}
                      placeholder="0.00"
                      className={`w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5">{t('সম্ভাব্য বিক্রয়মূল্য', 'Target Sell Price')}</label>
                    <input
                      type="number"
                      min={0}
                      value={reqSellPrice}
                      onChange={(e) => setReqSellPrice(e.target.value)}
                      placeholder="0.00"
                      className={`w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('সাপ্লায়ার / প্রোডাক্ট লিংক', 'Supplier / Product Link')}</label>
                  <input
                    type="url"
                    value={reqSupplierLink}
                    onChange={(e) => setReqSupplierLink(e.target.value)}
                    placeholder="https://supplier.com/product"
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('নোট', 'Note')}</label>
                  <textarea
                    rows={2}
                    value={reqNote}
                    onChange={(e) => setReqNote(e.target.value)}
                    placeholder={t('অতিরিক্ত কোনো মন্তব্য...', 'Any additional notes...')}
                    className={`w-full px-3.5 py-2.5 text-sm rounded-xl border resize-none ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="w-full h-11 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {reqSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {reqSubmitting ? t('জমা হচ্ছে...', 'Submitting...') : t('রিকোয়েস্ট সাবমিট করুন', 'Submit Request')}
                </button>
              </form>

              {/* Expandable Saved Requests (Firestore when wired, localStorage fallback) */}
              {(() => {
                const usingFirestore = Boolean(onCreateProductRequest);
                const listCount = usingFirestore ? productRequests.length : savedRequests.length;
                return (
                  <div className={`rounded-2xl border overflow-hidden shadow-xs ${cardSurface}`}>
                    <button
                      type="button"
                      onClick={() => setShowSavedReqs((v) => !v)}
                      className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-bold"
                    >
                      <span>{t('আমার রিকোয়েস্টসমূহ', 'My Requests')} ({listCount})</span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${showSavedReqs ? 'rotate-180' : ''}`} />
                    </button>
                    {showSavedReqs && (
                      <div className={`border-t divide-y ${darkMode ? 'border-slate-800 divide-slate-800' : 'border-slate-100 divide-slate-100'}`}>
                        {listCount === 0 ? (
                          <p className="p-6 text-center text-xs text-slate-400">
                            {t('এখনো কোনো রিকোয়েস্ট নেই।', 'No product requests yet.')}
                          </p>
                        ) : usingFirestore ? (
                          productRequests.map((req) => {
                            const sm = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
                            const dt = formatDateBn(req.createdAt, isBn);
                            return (
                              <div key={req.id} className="p-4 space-y-1.5 text-xs">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="font-bold text-sm">{req.name}</p>
                                    {dt && <p className="text-[11px] text-slate-400">{dt}</p>}
                                  </div>
                                  <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${sm.badge}`}>
                                    {isBn ? sm.bn : sm.en}
                                  </span>
                                </div>
                                <p className={darkMode ? 'text-slate-300' : 'text-slate-600'}>{req.details}</p>
                                {(req.buyPrice || req.sellPrice) && (
                                  <p className="text-[11px] font-mono text-slate-400">
                                    {req.buyPrice ? `${t('ক্রয়', 'Buy')}: ${req.buyPrice}` : ''}
                                    {req.buyPrice && req.sellPrice ? ' · ' : ''}
                                    {req.sellPrice ? `${t('বিক্রয়', 'Sell')}: ${req.sellPrice}` : ''}
                                  </p>
                                )}
                                {req.adminNote && (
                                  <div className="mt-1 p-2.5 rounded-lg bg-indigo-50 border border-indigo-100 text-[#4F46E5] text-[11px]">
                                    <strong>{t('অ্যাডমিন রিপ্লাই:', 'Admin Reply:')}</strong> {req.adminNote}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          savedRequests.map((req) => (
                            <div key={req.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-bold text-sm">{req.name}</p>
                                <p className="text-slate-400 line-clamp-2">{req.details}</p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* 6. MY ORDERS (Matches Screenshot 2 — 4 KPI cards w/ green profit card + 4-step progress tracker) */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    {t('আমার অর্ডার', 'My Orders')}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t(`মোট ${resellerOrders.length}টা অর্ডার`, `${resellerOrders.length} total orders`)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('products')}
                  className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {t('অর্ডার দিন', 'New Order')}
                </button>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className={`rounded-2xl border p-4 shadow-xs space-y-2 ${cardSurface}`}>
                  <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </span>
                  <p className="text-2xl font-mono font-extrabold">{stats.pendingCount}</p>
                  <p className="text-xs text-slate-400">{t('রিভিউ বাকি', 'Pending Review')}</p>
                </div>
                <div className={`rounded-2xl border p-4 shadow-xs space-y-2 ${cardSurface}`}>
                  <span className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                    <Truck className="w-4 h-4" />
                  </span>
                  <p className="text-2xl font-mono font-extrabold">{stats.inTransitCount}</p>
                  <p className="text-xs text-slate-400">{t('পথে আছে', 'In Transit')}</p>
                </div>
                <div className={`rounded-2xl border p-4 shadow-xs space-y-2 ${cardSurface}`}>
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <p className="text-2xl font-mono font-extrabold">{stats.deliveredCount}</p>
                  <p className="text-xs text-slate-400">{t('ডেলিভারি হয়েছে', 'Delivered')}</p>
                </div>
                <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md space-y-2">
                  <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                    <TrendingUp className="w-4 h-4 text-white" />
                  </span>
                  <p className="text-2xl font-mono font-extrabold">{fmtMoney(stats.earnedProfit)}</p>
                  <p className="text-xs text-white/90">
                    {t('ডেলিভার্ড অর্ডারের মোট লাভ', 'Delivered orders profit')}
                  </p>
                </div>
              </div>

              {/* Search + Filter Pills */}
              <div className={`rounded-2xl border p-3.5 space-y-3 shadow-xs ${cardSurface}`}>
                <div className={`flex items-center gap-2 px-3.5 h-10 rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder={t('ফোন নম্বর বা অর্ডার আইডি দিয়ে খুঁজুন...', 'Search by phone or order ID...')}
                    className="w-full bg-transparent text-base sm:text-xs focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'all', label: t('সব অর্ডার', 'All Orders'), count: stats.totalOrders },
                      { id: 'pending', label: t('রিভিউ বাকি', 'Pending'), count: stats.pendingCount },
                      { id: 'confirmed', label: t('কনফার্ম', 'Confirmed'), count: stats.confirmedCount },
                      { id: 'shipped', label: t('কুরিয়ারে দেওয়া', 'Shipped'), count: stats.shippedCount },
                      { id: 'delivered', label: t('ডেলিভারি হয়েছে', 'Delivered'), count: stats.deliveredCount },
                      { id: 'cancelled', label: t('বাতিল', 'Cancelled'), count: stats.cancelledCount },
                    ] as const
                  ).map((f) => {
                    const active = orderStatusFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOrderStatusFilter(f.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                            : darkMode
                              ? 'bg-slate-800 border-slate-700 text-slate-300'
                              : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-indigo-300'
                        }`}
                      >
                        <span>{f.label}</span>
                        {f.count > 0 && (
                          <span className={`px-1.5 rounded-full text-[10px] font-mono ${active ? 'bg-white/25 text-white' : 'bg-white text-slate-700'}`}>
                            {f.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Order Cards with 4-Step Progress Bar */}
              {filteredOrders.length === 0 ? (
                <div className={`rounded-2xl border p-10 text-center space-y-2.5 ${cardSurface}`}>
                  <ClipboardList className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold">{t('কোনো অর্ডার পাওয়া যায়নি', 'No orders found')}</p>
                  <button
                    type="button"
                    onClick={() => setTab('products')}
                    className="px-4 py-2 text-xs font-bold bg-[#4F46E5] text-white rounded-xl"
                  >
                    {t('প্রথম অর্ডার করুন', 'Place First Order')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((ord) => {
                    const meta = ORDER_STATUS_META[ord.orderStatus];
                    const dateStr = formatDateBn(ord.createdAt, isBn);
                    const steps = [
                      t('দেওয়া', 'Placed'),
                      t('কনফার্ম', 'Confirmed'),
                      t('কুরিয়ারে', 'Shipped'),
                      t('ডেলিভার্ড', 'Delivered'),
                    ];
                    return (
                      <div key={ord.id} className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 shadow-xs ${cardSurface}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              ord.orderStatus === 'delivered'
                                ? 'bg-emerald-50 text-emerald-600'
                                : ord.orderStatus === 'cancelled'
                                  ? 'bg-red-50 text-red-500'
                                  : 'bg-indigo-50 text-[#4F46E5]'
                            }`}>
                              <Package className="w-5 h-5" />
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-extrabold truncate">
                                {ord.productTitle}
                                {ord.quantity > 1 ? ` × ${ord.quantity}` : ''}
                              </h3>
                              <p className="text-xs text-slate-400">
                                {ord.customerName} · <span className="font-mono">{ord.customerPhone}</span>
                                {dateStr ? ` · ${dateStr}` : ''}
                              </p>
                              <p className="text-[11px] font-mono text-emerald-600 font-semibold mt-0.5 flex items-center gap-1">
                                <Truck className="w-3 h-3" />
                                #{ord.orderNumber} · {isBn ? meta.bn : meta.en}
                              </p>
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${meta.badge}`}>
                            {isBn ? meta.bn : meta.en}
                          </span>
                        </div>

                        {typeof ord.advanceOrderCharge === 'number' && ord.advanceOrderCharge > 0 && (
                          <div className={`px-3 py-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                            ord.advancePaymentMethod === 'order_balance' || ord.advancePaymentStatus === 'verified'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : ord.advancePaymentStatus === 'rejected'
                                ? 'bg-red-50 border-red-200 text-red-700'
                                : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono">
                              <span className="font-sans font-bold">
                                {ord.advancePaymentMethod === 'order_balance'
                                  ? t('অর্ডার ব্যালেন্স চার্জ:', 'Order Balance Paid:')
                                  : t('অগ্রিম পেমেন্ট:', 'Advance Paid:')}{' '}
                                {fmtMoney(ord.advanceOrderCharge)}
                              </span>
                              {ord.advancePaymentMethod !== 'order_balance' && ord.advancePaymentProvider && (
                                <span className="uppercase font-bold">{ord.advancePaymentProvider}</span>
                              )}
                              {ord.advanceTransactionId && <span>TrxID: {ord.advanceTransactionId}</span>}
                            </div>
                            <span className="font-bold">
                              {ord.advancePaymentMethod === 'order_balance'
                                ? t('অর্ডার ব্যালেন্স থেকে পরিশোধিত ✓', 'Paid via Order Balance ✓')
                                : ord.advancePaymentStatus === 'verified'
                                  ? t('যাচাইকৃত ✓', 'Verified ✓')
                                  : ord.advancePaymentStatus === 'rejected'
                                    ? t('পেমেন্ট বাতিল', 'Rejected')
                                    : t('পেমেন্ট যাচাই বাকি', 'Pending Verification')}
                            </span>
                          </div>
                        )}

                        {/* 4-Step Progress Bar */}
                        {ord.orderStatus !== 'cancelled' && (
                          <div className="grid grid-cols-4 gap-1.5 pt-1">
                            {steps.map((label, idx) => {
                              const done = idx < meta.step;
                              return (
                                <div key={label} className="space-y-1">
                                  <div className={`h-1.5 rounded-full transition-colors ${done ? 'bg-emerald-500' : darkMode ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                  <p className={`text-[10px] font-semibold ${done ? 'text-emerald-600' : 'text-slate-400'}`}>
                                    {label}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-3 text-xs font-mono">
                            <span className="font-extrabold">{fmtMoney(ord.customerTotal)}</span>
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                              <TrendingUp className="w-3.5 h-3.5" />
                              {t('লাভ', 'Profit')} {fmtMoney(ord.profitAmount)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {ord.courierTrackingId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void copyText(
                                    ord.courierTrackingId || '',
                                    t('ট্র্যাকিং আইডি কপি হয়েছে!', 'Tracking ID copied!'),
                                    () => {
                                      setCopiedTrackId(ord.id);
                                      setTimeout(() => setCopiedTrackId(''), 2000);
                                    }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                                  darkMode ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                              >
                                <Truck className="w-3 h-3" />
                                <span>{ord.courierTrackingId}</span>
                                {copiedTrackId === ord.id ? (
                                  <ClipboardCheck className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                            {ord.orderStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onCancelResellerOrder(ord.id);
                                  showNotice(t('অর্ডারটি বাতিল করা হয়েছে', 'Order cancelled'));
                                }}
                                className="px-2.5 py-1 text-[11px] font-bold text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
                              >
                                {t('বাতিল', 'Cancel')}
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
          )}

          {/* 7. DUAL WALLET (EARNING + ORDER BALANCE) */}
          {tab === 'wallet' && (() => {
            const visibleLedger = ledgerEvents.filter(
              (ev) => ledgerFilter === 'all' || ev.category === ledgerFilter
            );
            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold flex items-center gap-2">
                      <Wallet className="w-5 h-5 text-[#4F46E5]" />
                      {t('My Wallet (আমার ওয়ালেট)', 'My Wallet')}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {t('আয় আর অর্ডার ব্যালেন্স এক জায়গায়', 'Earning balance and order advance balance in one place')}
                    </p>
                  </div>
                </div>

                {/* 2 Dual Wallet Gradient Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* EARNING BALANCE CARD */}
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white p-5 sm:p-6 shadow-lg flex flex-col justify-between gap-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-wider uppercase text-white/90">
                          {t('EARNING BALANCE (উপার্জন ব্যালেন্স)', 'EARNING BALANCE')}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="text-3xl sm:text-4xl font-mono font-extrabold">
                        {fmtMoney(stats.earningBalance)}
                      </p>
                      <p className="text-xs text-white/85">
                        {t('এই টাকা withdraw করা যায়', 'Withdrawable profit balance')}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/20 space-y-3">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-white/75 text-[11px]">{t('পেন্ডিং আয়', 'Pending Profit')}</p>
                          <p className="font-mono font-bold text-sm">{fmtMoney(stats.pendingProfit)}</p>
                        </div>
                        <div>
                          <p className="text-white/75 text-[11px]">{t('নিট লাভ', 'Net Profit')}</p>
                          <p className="font-mono font-bold text-sm">{fmtMoney(stats.earnedProfit)}</p>
                        </div>
                      </div>
                      {!isModerator && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setTab('withdraw')}
                            className="h-10 rounded-xl bg-white text-emerald-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-50"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                            {t('Withdraw করুন', 'Withdraw')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferError('');
                              setTransferAmount('');
                              setTransferDirection('transfer_to_order');
                              setTransferModalOpen(true);
                            }}
                            className="h-10 rounded-xl bg-white/18 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <ArrowLeftRight className="w-4 h-4" />
                            {t('Transfer (ট্রান্সফার)', 'Transfer')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ORDER BALANCE CARD */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#4F46E5] via-[#6366F1] to-[#7C3AED] text-white p-5 sm:p-6 shadow-lg flex flex-col justify-between gap-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-wider uppercase text-white/90">
                          {t('ORDER BALANCE (অর্ডার ব্যালেন্স)', 'ORDER BALANCE')}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
                          <Wallet className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="text-3xl sm:text-4xl font-mono font-extrabold">
                        {fmtMoney(stats.orderBalance)}
                      </p>
                      <p className="text-xs text-white/85 leading-relaxed">
                        {t(
                          'অর্ডারের অগ্রিম চার্জ (কুরিয়ার + প্যাকেজিং) এখান থেকে কাটে। চাইলে আয় ব্যালেন্সে ট্রান্সফারও করতে পারবেন।',
                          'Upfront order charges (courier + packaging) are deducted here. Can be transferred to Earning Balance.'
                        )}
                      </p>
                      {stats.pendingTopups > 0 && (
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-300 text-[#0B1623] text-[11px] font-mono font-bold">
                          {t('যাচাই বাকি টপ-আপ:', 'Pending top-up:')} {fmtMoney(stats.pendingTopups)}
                        </span>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/20">
                      <div className={`grid gap-2.5 ${!isModerator ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setTopUpError('');
                            setTopUpTrxId('');
                            setTopUpModalOpen(true);
                          }}
                          className="h-10 rounded-xl bg-white text-[#4F46E5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-50"
                        >
                          <Plus className="w-4 h-4" />
                          {t('টাকা যোগ', 'Add Funds')}
                        </button>
                        {!isModerator && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferError('');
                              setTransferAmount('');
                              setTransferDirection('transfer_to_earning');
                              setTransferModalOpen(true);
                            }}
                            className="h-10 rounded-xl bg-white/18 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <ArrowLeftRight className="w-4 h-4" />
                            {t('Transfer (ট্রান্সফার)', 'Transfer')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4 Mini KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1 ${cardSurface}`}>
                    <p className="text-[11px] text-slate-400">{t('নিট লাভ (Net Profit)', 'Net Profit')}</p>
                    <p className="text-xl font-mono font-extrabold text-emerald-600">{fmtMoney(stats.earnedProfit)}</p>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1 ${cardSurface}`}>
                    <p className="text-[11px] text-slate-400">{t('পেন্ডিং', 'Pending')}</p>
                    <p className="text-xl font-mono font-extrabold text-amber-600">{fmtMoney(stats.pendingProfit)}</p>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1 ${cardSurface}`}>
                    <p className="text-[11px] text-slate-400">{t('মোট তোলা', 'Total Withdrawn')}</p>
                    <p className="text-xl font-mono font-extrabold text-[#4F46E5]">{fmtMoney(stats.paidWithdrawals)}</p>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs space-y-1 ${cardSurface}`}>
                    <p className="text-[11px] text-slate-400">{t('বাতিল লাভ', 'Cancelled Profit')}</p>
                    <p className="text-xl font-mono font-extrabold text-rose-500">{fmtMoney(stats.cancelledProfit)}</p>
                  </div>
                </div>

                {/* সাম্প্রতিক লেনদেন (Recent Transactions Ledger) */}
                <div className={`rounded-2xl border overflow-hidden shadow-xs ${cardSurface}`}>
                  <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                    <h3 className="text-sm font-extrabold">
                      {t(`সাম্প্রতিক লেনদেন (মোট ${visibleLedger.length}টা)`, `Recent Transactions (${visibleLedger.length})`)}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: t('সব', 'All') },
                          { id: 'income', label: t('আয়', 'Income') },
                          { id: 'expense', label: t('খরচ', 'Expense') },
                          { id: 'transfer', label: t('ট্রান্সফার', 'Transfer') },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setLedgerFilter(pill.id)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                            ledgerFilter === pill.id
                              ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                              : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {visibleLedger.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400">
                      {t('কোনো লেনদেন পাওয়া যায়নি।', 'No transactions found.')}
                    </p>
                  ) : (
                    <div className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {visibleLedger.map((ev) => (
                        <div key={ev.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                ev.category === 'transfer'
                                  ? 'bg-sky-50 text-sky-600'
                                  : ev.positive
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : 'bg-indigo-50 text-[#4F46E5]'
                              }`}
                            >
                              {ev.category === 'transfer' ? (
                                <ArrowLeftRight className="w-4 h-4" />
                              ) : ev.positive ? (
                                <TrendingUp className="w-4 h-4" />
                              ) : (
                                <Wallet className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-bold">{ev.title}</p>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                                  {ev.walletTag}
                                </span>
                              </div>
                              {ev.subtitle && <p className="text-[11px] text-slate-400 truncate mt-0.5">{ev.subtitle}</p>}
                              {ev.tsMs > 0 && <p className="text-[10px] text-slate-400 mt-0.5">{formatDateBn(ev.tsMs, isBn)}</p>}
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <p className={`font-mono font-extrabold text-sm ${ev.positive ? 'text-emerald-600' : 'text-indigo-600'}`}>
                              {ev.positive ? '+' : '-'}{fmtMoney(ev.amount)}
                            </p>
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${ev.statusTone}`}>
                              {ev.statusLabel}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* 8. WITHDRAW (In-App Firestore Requests to Admin Panel — NOT WhatsApp) */}
          {tab === 'withdraw' && (
            <div className="max-w-2xl space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-4 shadow-sm">
                  <p className="text-[11px] text-white/85">{t('উত্তোলনযোগ্য ব্যালেন্স', 'Available Balance')}</p>
                  <p className="text-2xl font-mono font-extrabold mt-0.5">{fmtMoney(stats.availableBalance)}</p>
                </div>
                <div className={`rounded-2xl border p-4 ${cardSurface}`}>
                  <p className="text-[11px] text-slate-400">{t('প্রসেসিং উইথড্র', 'Pending Withdrawal')}</p>
                  <p className="text-xl font-mono font-extrabold text-amber-600 mt-0.5">{fmtMoney(stats.pendingWithdrawals)}</p>
                </div>
                <div className={`rounded-2xl border p-4 ${cardSurface}`}>
                  <p className="text-[11px] text-slate-400">{t('মোট পরিশোধিত', 'Total Paid')}</p>
                  <p className="text-xl font-mono font-extrabold text-[#4F46E5] mt-0.5">{fmtMoney(stats.paidWithdrawals)}</p>
                </div>
              </div>

              <form onSubmit={handleSubmitWithdraw} className={`rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xs ${cardSurface}`}>
                <div>
                  <h2 className="text-base font-extrabold">{t('লাভ উত্তোলন (Withdraw Request)', 'Withdraw Profit')}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t(
                      `রিকোয়েস্ট সরাসরি অ্যাডমিন প্যানেলে জমা হবে। সর্বনিম্ন উইথড্র: ${formatMoney(minWithdrawAmount, settings.currencySymbol)}`,
                      `Requests go directly to the Admin Panel. Minimum withdrawal: ${formatMoney(minWithdrawAmount, settings.currencySymbol)}`
                    )}
                  </p>
                </div>

                {withdrawError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                    {withdrawError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('পেমেন্ট মাধ্যম', 'Payment Method')}</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'bkash', label: 'bKash' },
                        { id: 'nagad', label: 'Nagad' },
                        { id: 'rocket', label: 'Rocket' },
                        { id: 'bank', label: 'Bank' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setWithdrawMethod(m.id)}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                          withdrawMethod === m.id
                            ? 'bg-[#4F46E5] border-[#4F46E5] text-white shadow-xs'
                            : darkMode
                              ? 'bg-slate-800 border-slate-700 text-slate-300'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('পেমেন্ট নম্বর / অ্যাকাউন্ট *', 'Account / Phone Number *')}</label>
                  <input
                    type="text"
                    required
                    value={withdrawAccount}
                    onChange={(e) => setWithdrawAccount(e.target.value)}
                    placeholder={t('01XXXXXXXXX অথবা ব্যাংক অ্যাকাউন্ট', '01XXXXXXXXX or bank account')}
                    className={`w-full px-3.5 py-2.5 text-base sm:text-sm font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold">{t('উত্তোলনের পরিমাণ (৳) *', 'Withdrawal Amount *')}</label>
                    {stats.availableBalance >= minWithdrawAmount && (
                      <button
                        type="button"
                        onClick={() => setWithdrawAmount(String(stats.availableBalance))}
                        className="text-[11px] font-bold text-[#4F46E5] hover:underline"
                      >
                        {t('সম্পূর্ণ ব্যালেন্স বসান', 'Use full balance')}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min={minWithdrawAmount}
                    max={Math.max(minWithdrawAmount, stats.availableBalance)}
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder={`${minWithdrawAmount}`}
                    className={`w-full px-3.5 py-2.5 text-base sm:text-sm font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">{t('নোট (ঐচ্ছিক)', 'Note (optional)')}</label>
                  <input
                    type="text"
                    maxLength={250}
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                    placeholder={t('যেমন: পার্সোনাল / এজেন্ট নম্বর বা ব্যাংক ব্রাঞ্চ', 'e.g. Personal / Agent number or bank branch')}
                    className={`w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={withdrawSubmitting || stats.availableBalance < minWithdrawAmount}
                  className="w-full h-11 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {withdrawSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowDownToLine className="w-4 h-4" />}
                  {withdrawSubmitting
                    ? t('রিকোয়েস্ট পাঠানো হচ্ছে...', 'Submitting...')
                    : t('উইথড্র রিকোয়েস্ট জমা দিন', 'Submit Withdraw Request')}
                </button>
              </form>

              {/* Withdrawal History from Firestore */}
              <div className={`rounded-2xl border overflow-hidden shadow-xs ${cardSurface}`}>
                <div className={`px-5 py-3.5 border-b flex items-center justify-between ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                  <h3 className="text-sm font-extrabold">{t('উইথড্র ইতিহাস', 'Withdrawal History')} ({withdrawals.length})</h3>
                </div>
                {withdrawals.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-400">
                    {t('এখনো কোনো উইথড্র রিকোয়েস্ট করা হয়নি।', 'No withdrawal requests yet.')}
                  </p>
                ) : (
                  <div className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                    {withdrawals.map((w) => {
                      const sm = WITHDRAW_STATUS_META[w.status] || WITHDRAW_STATUS_META.pending;
                      const dt = formatDateBn(w.createdAt, isBn);
                      return (
                        <div key={w.id} className="p-4 space-y-1.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-0.5 min-w-0">
                              <p className="font-mono font-extrabold text-sm">
                                {fmtMoney(w.amount)} · <span className="font-sans text-xs font-bold text-[#4F46E5]">{w.method}</span>
                              </p>
                              <p className="font-mono text-slate-500">
                                {w.accountNumber}{dt ? ` · ${dt}` : ''}
                              </p>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${sm.badge}`}>
                              {isBn ? sm.bn : sm.en}
                            </span>
                          </div>
                          {w.trxId && (
                            <p className="text-[11px] font-mono text-emerald-700 font-semibold">
                              TrxID: {w.trxId}
                            </p>
                          )}
                          {w.note && (
                            <p className="text-[11px] text-slate-400">{w.note}</p>
                          )}
                          {w.adminNote && (
                            <div className="p-2 rounded-lg bg-indigo-50 border border-indigo-100 text-[#4F46E5] text-[11px]">
                              <strong>{t('অ্যাডমিন নোট:', 'Admin Note:')}</strong> {w.adminNote}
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

          {/* 9. MEMBERSHIP & PACKAGES */}
          {tab === 'membership' && (() => {
            const expMs = seller.expiresAt ? Date.parse(seller.expiresAt) : NaN;
            const hasExpiry = Number.isFinite(expMs);
            const daysLeft = hasExpiry ? Math.ceil((expMs - Date.now()) / 86400000) : null;
            const expLabel = hasExpiry
              ? new Date(expMs).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : '-';
            const currentTier: ResellerPackageTier = seller.packageTier || 'starting';
            return (
              <div className="space-y-6">
                {/* 3 Vibrant Package Tiers */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold">
                        {t('রিসেলার মেম্বারশিপ প্যাকেজসমূহ', 'Reseller Membership Packages')}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {t(
                          'আপগ্রেড বা রিনিউ করলে আগের বাকি মেয়াদ স্বয়ংক্রিয়ভাবে যোগ হয়ে যাবে।',
                          'Remaining validity days automatically carry over when you renew or upgrade.'
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                    {packageTiers.map((pkg) => {
                      const isCurrent = currentTier === pkg.id;
                      const perks = isBn ? pkg.perksBn : pkg.perksEn;
                      return (
                        <div
                          key={pkg.id}
                          className={`rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-5 relative overflow-hidden ${pkg.gradientCls}`}
                        >
                          <div className="space-y-4">
                            <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-extrabold ${pkg.badgePillCls}`}>
                              {isBn ? pkg.badgeBn : pkg.badgeEn}
                            </span>
                            <div>
                              <h3 className="text-xl font-extrabold">{pkg.name}</h3>
                              <p className="text-xs text-white/85 mt-1 leading-relaxed">
                                {isBn ? pkg.subtitleBn : pkg.subtitleEn}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-baseline gap-2">
                                {pkg.compareAtPrice && (
                                  <span className="text-sm font-mono line-through text-white/60">
                                    {settings.currencySymbol}{pkg.compareAtPrice.toLocaleString()}
                                  </span>
                                )}
                                <span className="text-3xl font-mono font-extrabold">
                                  {settings.currencySymbol}{pkg.price.toLocaleString()}
                                </span>
                                <span className="text-xs text-white/80 font-mono">
                                  / {pkg.days} days
                                </span>
                              </div>
                              {pkg.discountBadge && (
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white text-emerald-700 text-[10px] font-extrabold">
                                  {pkg.discountBadge}
                                </span>
                              )}
                            </div>

                            <ul className="space-y-2 text-xs pt-1">
                              {perks.map((perk) => (
                                <li key={perk} className="flex items-start gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                                  <span className="text-white/95 leading-snug">{perk}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="space-y-2.5 pt-3 border-t border-white/15">
                            {isCurrent ? (
                              <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                Current Package
                              </p>
                            ) : (
                              <p className="text-xs font-semibold text-amber-300 leading-snug">
                                {t('আপগ্রেড: আগের বাকি মেয়াদ যোগ হয়ে যাবে', 'Upgrade: remaining validity carries over')}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setPkgError('');
                                setPkgTrxId('');
                                setPkgModalSpec({ tier: pkg, actionType: 'upgrade' });
                              }}
                              className={`w-full h-11 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm ${pkg.btnCls}`}
                            >
                              {t('আপগ্রেড করুন', 'Upgrade Now')}
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Package Renewal / Upgrade Requests History */}
                {packageRequests.length > 0 && (
                  <div className={`rounded-2xl border overflow-hidden shadow-xs ${cardSurface}`}>
                    <div className={`px-5 py-3.5 border-b ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                      <h3 className="text-sm font-extrabold">{t('প্যাকেজ রিকোয়েস্ট ইতিহাস', 'Package Request History')}</h3>
                    </div>
                    <div className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                      {packageRequests.map((pr) => {
                        const tierSpec = packageTiers.find((p) => p.id === pr.targetTier);
                        return (
                          <div key={pr.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-bold">
                                {tierSpec?.name || pr.targetTier} · {pr.actionType === 'renew' ? t('রিনিউ', 'Renew') : t('আপগ্রেড', 'Upgrade')} ({pr.durationDays} {t('দিন', 'days')})
                              </p>
                              <p className="font-mono text-slate-400">
                                {pr.provider.toUpperCase()} · TrxID: {pr.trxId} · {formatMoney(pr.amount, settings.currencySymbol)}
                              </p>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                pr.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : pr.status === 'rejected'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {pr.status === 'approved' ? t('অনুমোদিত ✓', 'Approved ✓') : pr.status === 'rejected' ? t('বাতিল', 'Rejected') : t('যাচাই বাকি', 'Pending')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Existing Reseller Profile & Edit Card */}
                <div className={`max-w-2xl rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xs ${cardSurface}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold">{t('মেম্বারশিপ ও প্রোফাইল তথ্য', 'Membership & Profile Info')}</h2>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                          daysLeft !== null && daysLeft <= 0
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {daysLeft !== null && daysLeft <= 0
                          ? t('মেয়াদ শেষ', 'Expired')
                          : t('সক্রিয় সদস্য', 'Active Member')}
                      </span>
                      {onUpdateOwnProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileError('');
                            setProfileDraft({
                              ownerName: seller.ownerName || '',
                              shopName: seller.shopName || '',
                              phone: seller.phone || '',
                              city: seller.city || '',
                            });
                            setEditingProfile((v) => !v);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF2FF] text-[#4F46E5] text-xs font-bold hover:bg-indigo-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {editingProfile ? t('বাতিল', 'Cancel') : t('প্রোফাইল এডিট', 'Edit Profile')}
                        </button>
                      )}
                    </div>
                  </div>
                  {daysLeft !== null && (
                    <div
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                        daysLeft <= 0
                          ? 'bg-red-50 border-red-200 text-red-800'
                          : daysLeft <= 15
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : darkMode
                              ? 'bg-emerald-950/40 border-emerald-800 text-emerald-200'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      <span className="font-bold">
                        {daysLeft > 0
                          ? t(`আপনার মেয়াদ বাকি আছে: ${daysLeft} দিন`, `Validity remaining: ${daysLeft} days`)
                          : t('আপনার রিসেলার মেয়াদ শেষ হয়েছে — উপরে থেকে প্যাকেজ রিনিউ করুন।', 'Your reseller access has expired — renew a package above.')}
                      </span>
                      <span className="font-mono font-semibold">
                        {t(`শেষ তারিখ: ${expLabel}`, `Expires: ${expLabel}`)}
                      </span>
                    </div>
                  )}

                  {editingProfile && onUpdateOwnProfile ? (
                    <form onSubmit={handleSaveProfile} className="space-y-3 pt-1">
                      {profileError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                          {profileError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold mb-1">
                            {t('মোবাইল নম্বর *', 'Phone Number *')}
                          </label>
                          <input
                            type="tel"
                            required
                            minLength={6}
                            maxLength={30}
                            value={profileDraft.phone}
                            onChange={(e) => setProfileDraft((p) => ({ ...p, phone: e.target.value }))}
                            placeholder="01XXXXXXXXX"
                            className={`w-full px-3.5 py-2 text-sm font-mono rounded-xl border ${
                              darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">
                            {t('রিসেলার নাম *', 'Owner Name *')}
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={100}
                            value={profileDraft.ownerName}
                            onChange={(e) => setProfileDraft((p) => ({ ...p, ownerName: e.target.value }))}
                            className={`w-full px-3.5 py-2 text-sm rounded-xl border ${
                              darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">
                            {t('শপের নাম *', 'Shop Name *')}
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={120}
                            value={profileDraft.shopName}
                            onChange={(e) => setProfileDraft((p) => ({ ...p, shopName: e.target.value }))}
                            className={`w-full px-3.5 py-2 text-sm rounded-xl border ${
                              darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">
                            {t('শহর *', 'City *')}
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={profileDraft.city}
                            onChange={(e) => setProfileDraft((p) => ({ ...p, city: e.target.value }))}
                            className={`w-full px-3.5 py-2 text-sm rounded-xl border ${
                              darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProfile(false);
                            setProfileError('');
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold border ${
                            darkMode ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-600'
                          }`}
                        >
                          {t('বাতিল', 'Cancel')}
                        </button>
                        <button
                          type="submit"
                          disabled={profileSaving}
                          className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          {profileSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          {profileSaving ? t('সংরক্ষণ হচ্ছে...', 'Saving...') : t('সংরক্ষণ করুন', 'Save Changes')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {[
                        { label: t('শপের নাম', 'Shop Name'), value: seller.shopName },
                        { label: t('রিসেলার নাম', 'Owner Name'), value: seller.ownerName },
                        { label: t('মোবাইল নম্বর', 'Phone Number'), value: seller.phone },
                        { label: t('ইমেইল', 'Email'), value: seller.email || '-' },
                        { label: t('শহর', 'City'), value: seller.city },
                        { label: t('কাজের পরিধি', 'Selling Scope'), value: t('সকল পণ্য (সব ক্যাটাগরি)', 'All Products (All Categories)') },
                        { label: t('নির্ধারিত মেয়াদ', 'Assigned Duration'), value: seller.accessDays ? t(`${seller.accessDays} দিন`, `${seller.accessDays} days`) : '-' },
                        { label: t('মেয়াদ শেষের তারিখ', 'Expiry Date'), value: expLabel },
                        { label: t('আবেদন কোড', 'Application ID'), value: seller.appId || '-' },
                        { label: t('স্টোর সাপোর্ট', 'Store Contact'), value: settings.contactPhone || '-' },
                      ].map((row) => (
                        <div key={row.label} className={`p-3 rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <p className="text-[10px] text-slate-400">{row.label}</p>
                          <p className="font-semibold mt-0.5 break-all">{row.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* 10. PACKAGE BENEFITS */}
          {tab === 'perks' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { icon: Gift, title: t('জিরো ইনভেস্টমেন্টে ব্যবসা', 'Zero Inventory Business'), desc: t('পণ্য স্টক করতে হবে না—সরাসরি আমাদের লাইভ স্টক বিক্রি করুন।', 'No stock needed—sell directly from our live catalog.') },
                { icon: TrendingUp, title: t('নিজের ইচ্ছামতো লাভ', 'Flexible Profit Margin'), desc: t('পাইকারি মূল্যের উপরে নিজের বিক্রয় মূল্য নির্ধারণ করে অর্ডার দিন।', 'Set your own markup above wholesale on every order.') },
                { icon: Copy, title: t('১ ক্লিকে কপি ও শেয়ার', 'One-Click Copy & Share'), desc: t('প্রতিটি পণ্যের ছবি, বিবরণ ও AI ডিজাইন প্রম্পট সহজেই ব্যবহার করুন।', 'Copy product captions, AI prompts, and share via WhatsApp.') },
                { icon: Package, title: t('সারাদেশে ক্যাশ অন ডেলিভারি', 'Nationwide COD Delivery'), desc: t('ঢাকার ভিতরে ও বাইরে দ্রুত হোম ডেলিভারি এবং লাইভ ট্র্যাকিং।', 'Fast delivery inside and outside Dhaka with tracking IDs.') },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className={`rounded-2xl border p-5 space-y-2 shadow-xs ${cardSurface}`}>
                    <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold">{item.title}</h3>
                    <p className={`text-xs ${darkMode ? 'text-slate-300' : 'text-slate-500'}`}>{item.desc}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* 11. MARKETING SUPPORT */}
          {tab === 'marketing' && (
            <div className={`max-w-xl rounded-2xl border p-6 space-y-4 shadow-xs ${cardSurface}`}>
              <div className="w-11 h-11 rounded-2xl bg-pink-50 text-pink-600 flex items-center justify-center">
                <Megaphone className="w-6 h-6" />
              </div>
              <h2 className="text-base font-extrabold">{t('অ্যাড / ওয়েবসাইট / বুস্ট সহায়তা', 'Ads / Website / Boost Support')}</h2>
              <p className={`text-xs leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                {t('ফেসবুক বুস্ট, রিসেলার পেজ সেটআপ বা মার্কেটিং গাইডের জন্য সরাসরি আমাদের টিমের সাথে যোগাযোগ করুন।', 'Contact our team for ad boosting, page setup, or marketing guidance.')}
              </p>
              {adminWaUrl && (
                <a
                  href={buildWhatsAppUrl(settings.contactPhone, `আসসালামু আলাইকুম, আমি রিসেলার "${seller.shopName}" (${seller.phone})। অ্যাড/ওয়েবসাইট/বুস্ট সম্পর্কে জানতে চাই।`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  {t('সাপোর্টে মেসেজ পাঠান', 'Message Support Team')}
                </a>
              )}
            </div>
          )}

          {/* 13. NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className={`rounded-2xl border overflow-hidden shadow-xs ${cardSurface}`}>
              <div className={`px-5 py-4 border-b ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                <h2 className="text-base font-extrabold">{t('নোটিফিকেশন', 'Notifications')} ({notifications.length})</h2>
              </div>
              {notifications.length === 0 ? (
                <p className="p-10 text-center text-xs text-slate-400">{t('কোনো নতুন নোটিফিকেশন নেই।', 'No active notifications.')}</p>
              ) : (
                <div className={`divide-y ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {notifications.map((n) => (
                    <div key={n.id} className="p-4 sm:p-5 space-y-1">
                      <p className="text-sm font-bold">{n.title}</p>
                      <p className={`text-xs ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 15. HOW TO USE / GUIDE */}
          {tab === 'guide' && (
            <div className="max-w-3xl space-y-5">
              <div>
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <PlayCircle className="w-5 h-5 text-[#4F46E5]" />
                  {t('কিভাবে ব্যবহার করবেন', 'How to Use Reseller Panel')}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t('শুরু থেকে লাভ উত্তোলন পর্যন্ত সহজ ধাপসমূহ।', 'Step-by-step workflow from product selection to profit payout.')}
                </p>
              </div>

              {settings.resellerGuideVideoUrl && (
                <div className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs ${cardSurface}`}>
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                      <PlayCircle className="w-6 h-6" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold">{t('ভিডিও টিউটোরিয়াল দেখুন', 'Watch Full Video Tutorial')}</p>
                      <p className="text-xs text-slate-400">{t('অর্ডার দেওয়া, অর্ডার ব্যালেন্স ও লাভ হিসাবের পূর্ণ গাইড।', 'Complete walkthrough of placing orders and wallet.')}</p>
                    </div>
                  </div>
                  <a
                    href={settings.resellerGuideVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t('ভিডিও দেখুন', 'Watch Video')}
                  </a>
                </div>
              )}

              {settings.resellerGuideText && (
                <div className={`rounded-2xl border p-5 text-xs leading-relaxed whitespace-pre-line shadow-xs ${cardSurface}`}>
                  {settings.resellerGuideText}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    step: '১',
                    title: t('পণ্য পছন্দ ও কপি করুন', 'Pick Products & Media'),
                    desc: t('প্রোডাক্ট বা মিডিয়া লাইব্রেরি থেকে ছবি, ভিডিও ও ক্যাপশন কপি করে আপনার পেজে পোস্ট করুন।', 'Copy images, videos, and AI captions to post on your page.'),
                  },
                  {
                    step: '২',
                    title: t('কাস্টমারের অর্ডার সাবমিট করুন', 'Place Customer Order'),
                    desc: t('অর্ডারের সময় নিজের বিক্রয়মূল্য লিখুন। ডেলিভারি+প্যাকেজিং চার্জ সরাসরি আপনার ওয়ালেট (অর্ডার ব্যালেন্স) থেকে কেটে অর্ডার কনফার্ম হবে।', 'Set your selling price. Delivery + packaging charge is deducted from your Order Balance wallet to confirm the order.'),
                  },
                  {
                    step: '৩',
                    title: t('লাইভ কুরিয়ার ট্র্যাকিং', 'Live Courier Tracking'),
                    desc: t('"আমার অর্ডার" পেজ থেকে প্রতিটি অর্ডারের কুরিয়ার ও ট্র্যাকিং আইডি রিয়েল-টাইমে দেখুন।', 'Track delivery status and courier IDs in real time.'),
                  },
                  {
                    step: '৪',
                    title: t('লাভ জমা ও উইথড্র', 'Profit Credit & Withdraw'),
                    desc: t('অর্ডার ডেলিভার্ড হলেই লাভ উপার্জন ব্যালেন্সে যোগ হবে — যেকোনো সময় Withdraw বা অর্ডার ব্যালেন্সে ট্রান্সফার করুন।', 'Delivered profit hits your Earning Balance for withdrawal or instant transfer.'),
                  },
                ].map((g) => (
                  <div key={g.step} className={`rounded-2xl border p-4 sm:p-5 space-y-2 shadow-xs ${cardSurface}`}>
                    <span className="w-7 h-7 rounded-full bg-[#4F46E5] text-white text-xs font-extrabold inline-flex items-center justify-center">
                      {g.step}
                    </span>
                    <h3 className="text-sm font-extrabold">{g.title}</h3>
                    <p className={`text-xs leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-500'}`}>{g.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

            </>
          )}
        </main>
      </div>

      {/* ORDER BALANCE TOP-UP MODAL */}
      {topUpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" onClick={() => setTopUpModalOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setTopUpError('');
              if (!onCreateWalletEntry) return;
              const amt = Math.round(Number(topUpAmount) || 0);
              if (amt < 10) {
                setTopUpError(t('সর্বনিম্ন ১০ টাকা টপ-আপ করা যাবে।', 'Minimum top-up is ৳10.'));
                return;
              }
              if (topUpSender.trim().length < 6 || topUpTrxId.trim().length < 4) {
                setTopUpError(t('সঠিক সেন্ডার নম্বর ও TrxID দিন।', 'Enter valid sender number and TrxID.'));
                return;
              }
              setTopUpSubmitting(true);
              try {
                await onCreateWalletEntry({
                  entryType: 'order_topup',
                  amount: amt,
                  provider: topUpProvider,
                  senderNumber: topUpSender.trim(),
                  trxId: topUpTrxId.trim(),
                });
                setTopUpModalOpen(false);
                showNotice(t('টপ-আপ রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন যাচাই করে ব্যালেন্স যুক্ত করবেন।', 'Top-up request submitted for Admin approval!'));
              } catch (err) {
                setTopUpError(err instanceof Error ? err.message : t('টপ-আপ করা যায়নি।', 'Top-up failed.'));
              } finally {
                setTopUpSubmitting(false);
              }
            }}
            className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${cardSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">{t('অর্ডার ব্যালেন্সে টাকা যোগ করুন', 'Top-up Order Balance')}</h3>
              <button type="button" onClick={() => setTopUpModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            {topUpError && <p className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{topUpError}</p>}
            <div className="grid grid-cols-3 gap-2">
              {(['bkash', 'nagad', 'rocket'] as const).map((pv) => (
                <button
                  key={pv}
                  type="button"
                  onClick={() => setTopUpProvider(pv)}
                  className={`py-2 rounded-xl text-xs font-bold border uppercase ${
                    topUpProvider === pv ? 'bg-[#4F46E5] border-[#4F46E5] text-white' : darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  {pv}
                </button>
              ))}
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-950 text-xs space-y-0.5">
              <p className="font-bold">
                {t('মার্চেন্ট/পার্সোনাল নম্বর:', 'Send Money to:')}{' '}
                <span className="font-mono">
                  {(topUpProvider === 'bkash' ? settings.bkashNumber : topUpProvider === 'nagad' ? settings.nagadNumber : settings.rocketNumber) || settings.contactPhone || 'Admin'}
                </span>
              </p>
              <p className="text-[11px] opacity-80">{t('টাকা পাঠিয়ে নিচের তথ্য পূরণ করুন।', 'Send money and enter TrxID below.')}</p>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">{t('পরিমাণ (৳) *', 'Amount *')}</label>
                <input type="number" required min={10} value={topUpAmount} onChange={(e) => setTopUpAmount(e.target.value)} className={`w-full px-3 py-2 font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              </div>
              <div>
                <label className="block font-bold mb-1">{t('যে নম্বর থেকে পাঠিয়েছেন *', 'Sender Number *')}</label>
                <input type="tel" required value={topUpSender} onChange={(e) => setTopUpSender(e.target.value)} placeholder="01XXXXXXXXX" className={`w-full px-3 py-2 font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              </div>
              <div>
                <label className="block font-bold mb-1">{t('TrxID *', 'TrxID *')}</label>
                <input type="text" required value={topUpTrxId} onChange={(e) => setTopUpTrxId(e.target.value)} placeholder="e.g. 9A7B..." className={`w-full px-3 py-2 font-mono uppercase rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              </div>
            </div>
            <button type="submit" disabled={topUpSubmitting} className="w-full h-11 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60">
              {topUpSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('টপ-আপ সাবমিট করুন', 'Submit Top-up')}
            </button>
          </form>
        </div>
      )}

      {/* TWO-WAY TRANSFER MODAL: EARNING <-> ORDER BALANCE (Owner Only) */}
      {transferModalOpen && !isModerator && (() => {
        const isToOrder = transferDirection === 'transfer_to_order';
        const sourceMax = isToOrder ? stats.earningBalance : stats.orderBalance;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" onClick={() => setTransferModalOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setTransferError('');
                if (!onCreateWalletEntry) return;
                const amt = Math.round(Number(transferAmount) || 0);
                if (amt < 1 || amt > sourceMax) {
                  setTransferError(
                    t(
                      `১ থেকে ${sourceMax} টাকার মধ্যে লিখুন।`,
                      `Enter amount between 1 and ${sourceMax}.`
                    )
                  );
                  return;
                }
                setTransferSubmitting(true);
                try {
                  await onCreateWalletEntry({ entryType: transferDirection, amount: amt });
                  setTransferModalOpen(false);
                  showNotice(
                    isToOrder
                      ? t(`${formatMoney(amt, settings.currencySymbol)} অর্ডার ব্যালেন্সে ট্রান্সফার হয়েছে!`, `Transferred ${formatMoney(amt, settings.currencySymbol)} to Order Balance!`)
                      : t(`${formatMoney(amt, settings.currencySymbol)} উপার্জন (Earning) ব্যালেন্সে ট্রান্সফার হয়েছে!`, `Transferred ${formatMoney(amt, settings.currencySymbol)} to Earning Balance!`)
                  );
                } catch (err) {
                  setTransferError(err instanceof Error ? err.message : t('ট্রান্সফার ব্যর্থ হয়েছে।', 'Transfer failed.'));
                } finally {
                  setTransferSubmitting(false);
                }
              }}
              className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${cardSurface}`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">{t('ব্যালেন্স ট্রান্সফার', 'Balance Transfer')}</h3>
                <button type="button" onClick={() => setTransferModalOpen(false)} className="p-1 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTransferDirection('transfer_to_order');
                    setTransferError('');
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition-colors ${
                    isToOrder
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {t('আয় → অর্ডার', 'Earning → Order')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransferDirection('transfer_to_earning');
                    setTransferError('');
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition-colors ${
                    !isToOrder
                      ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                      : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {t('অর্ডার → আয়', 'Order → Earning')}
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {isToOrder
                  ? t(
                      `উপলব্ধ উপার্জন ব্যালেন্স: ${fmtMoney(stats.earningBalance)} (তাৎক্ষণিক স্থানান্তর)`,
                      `Available Earning Balance: ${fmtMoney(stats.earningBalance)} (instant)`
                    )
                  : t(
                      `উপলব্ধ অর্ডার ব্যালেন্স: ${fmtMoney(stats.orderBalance)} (তাৎক্ষণিক স্থানান্তর)`,
                      `Available Order Balance: ${fmtMoney(stats.orderBalance)} (instant)`
                    )}
              </p>
              {transferError && <p className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{transferError}</p>}
              <div>
                <label className="block text-xs font-bold mb-1">{t('ট্রান্সফারের পরিমাণ (৳) *', 'Transfer Amount *')}</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.max(1, sourceMax)}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="100"
                  className={`w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
                />
              </div>
              <button
                type="submit"
                disabled={transferSubmitting || sourceMax < 1}
                className={`w-full h-11 rounded-xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 ${
                  isToOrder ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-[#4F46E5] hover:bg-[#4338CA]'
                }`}
              >
                {transferSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {isToOrder
                  ? t('অর্ডার ব্যালেন্সে ট্রান্সফার করুন', 'Transfer to Order Balance')
                  : t('আয় ব্যালেন্সে ট্রান্সফার করুন', 'Transfer to Earning Balance')}
              </button>
            </form>
          </div>
        );
      })()}

      {/* PACKAGE RENEW / UPGRADE MODAL (Owner Only) */}
      {pkgModalSpec && !isModerator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" onClick={() => setPkgModalSpec(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setPkgError('');
              if (!onCreatePackageRequest) return;
              if (pkgSender.trim().length < 6 || pkgTrxId.trim().length < 4) {
                setPkgError(t('সঠিক পেমেন্ট নম্বর ও TrxID দিন।', 'Enter valid sender phone and TrxID.'));
                return;
              }
              setPkgSubmitting(true);
              try {
                await onCreatePackageRequest({
                  targetTier: pkgModalSpec.tier.id,
                  actionType: pkgModalSpec.actionType,
                  amount: Math.round(pkgModalSpec.tier.price),
                  durationDays: pkgModalSpec.tier.days,
                  provider: pkgProvider,
                  senderNumber: pkgSender.trim(),
                  trxId: pkgTrxId.trim(),
                });
                setPkgModalSpec(null);
                showNotice(t('প্যাকেজ রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন যাচাই করে মেয়াদ বাড়িয়ে দেবেন।', 'Package request submitted for Admin approval!'));
              } catch (err) {
                setPkgError(err instanceof Error ? err.message : t('রিকোয়েস্ট পাঠানো যায়নি।', 'Failed to submit package request.'));
              } finally {
                setPkgSubmitting(false);
              }
            }}
            className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${cardSurface}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {pkgModalSpec.tier.name} — {pkgModalSpec.actionType === 'renew' ? t('রিনিউ', 'Renew') : t('আপগ্রেড', 'Upgrade')}
              </h3>
              <button type="button" onClick={() => setPkgModalSpec(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-950 text-xs space-y-1">
              <p className="font-extrabold">
                {t('ফি:', 'Fee:')} {settings.currencySymbol}{pkgModalSpec.tier.price.toLocaleString()} · +{pkgModalSpec.tier.days} {t('দিন মেয়াদ', 'days')}
              </p>
              <p className="text-[11px]">{t('আগের বাকি মেয়াদ নতুন মেয়াদের সাথে যোগ হবে।', 'Your remaining days will automatically be added.')}</p>
            </div>
            {pkgError && <p className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs">{pkgError}</p>}
            <div className="grid grid-cols-3 gap-2">
              {(['bkash', 'nagad', 'rocket'] as const).map((pv) => (
                <button
                  key={pv}
                  type="button"
                  onClick={() => setPkgProvider(pv)}
                  className={`py-2 rounded-xl text-xs font-bold border uppercase ${
                    pkgProvider === pv ? 'bg-[#4F46E5] border-[#4F46E5] text-white' : darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  {pv}
                </button>
              ))}
            </div>
            <p className="text-xs font-mono text-slate-500">
              {t('নম্বর:', 'Number:')} {(pkgProvider === 'bkash' ? settings.bkashNumber : pkgProvider === 'nagad' ? settings.nagadNumber : settings.rocketNumber) || settings.contactPhone || 'Admin'}
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">{t('পেমেন্ট নম্বর *', 'Sender Phone *')}</label>
                <input type="tel" required value={pkgSender} onChange={(e) => setPkgSender(e.target.value)} placeholder="01XXXXXXXXX" className={`w-full px-3 py-2 font-mono rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              </div>
              <div>
                <label className="block font-bold mb-1">{t('TrxID *', 'TrxID *')}</label>
                <input type="text" required value={pkgTrxId} onChange={(e) => setPkgTrxId(e.target.value)} placeholder="e.g. 9A7B..." className={`w-full px-3 py-2 font-mono uppercase rounded-xl border ${darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`} />
              </div>
            </div>
            <button type="submit" disabled={pkgSubmitting} className="w-full h-11 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60">
              {pkgSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('রিকোয়েস্ট পাঠান', 'Submit Request')}
            </button>
          </form>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav aria-label={t('রিসেলার শর্টকাট মেনু', 'Reseller quick navigation')} className={`lg:hidden fixed bottom-0 inset-x-0 z-40 border-t shadow-[0_-4px_16px_rgba(15,23,42,0.08)] ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        <div className="grid grid-cols-4 h-16">
          {(
            [
              { id: 'overview', label: t('ড্যাশবোর্ড', 'Home'), icon: LayoutGrid },
              { id: 'products', label: t('প্রোডাক্ট', 'Products'), icon: ShoppingBag },
              { id: 'orders', label: t('অর্ডার', 'Orders'), icon: ClipboardList },
              { id: 'wallet', label: t('ওয়ালেট', 'Wallet'), icon: Wallet },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOrderingInit(null);
                  setTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold ${active ? 'text-[#4F46E5]' : darkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
