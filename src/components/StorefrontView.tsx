import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Mail,
  Phone,
  Play,
  Scale,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { Product, ProductReview, StoreSettings } from '../types';
import {
  formatMoney,
  getAllProductImages,
  getPrimaryProductImage,
  resolveDisplayImageUrl,
} from '../lib/media';
import {
  getActiveVariantStock,
  getCountdownParts,
  getDeliveryFees,
  getEffectiveProductPrice,
} from '../lib/commerce';
import { localizeCategory, localizeColorName, useLocalizedProducts } from '../lib/i18n';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { ProductMediaArtwork } from './ProductMediaArtwork';
import { WhatsAppIcon } from './WhatsAppIcon';
import heroDefaultImg from '../assets/images/hero_gadgets_showcase_1796568121777.jpg';

interface StorefrontViewProps {
  products: Product[];
  reviews?: ProductReview[];
  settings: StoreSettings;
  loadingProducts: boolean;
  searchQuery: string;
  selectedCategory: string;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onAddToCart: (product: Product, qty?: number, selectedColor?: string) => void;
  onOpenProductDetail: (product: Product) => void;
  onOpenMediaModal: (product: Product, tab: 'photos' | 'video') => void;
  compareProductIds?: string[];
  onToggleCompare?: (product: Product) => void;
  onOpenCompareModal?: () => void;
  wishlistIds?: string[];
  onToggleWishlist?: (productId: string) => void;
  showWishlistOnly?: boolean;
  onToggleWishlistOnly?: () => void;
  offersOnly?: boolean;
  onToggleOffersOnly?: () => void;
  recentlyViewedIds?: string[];
  onOpenTracking?: () => void;
  onOpenBecomeSeller?: () => void;
  lang?: 'bn' | 'en';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function StorefrontView({
  products,
  reviews = [],
  settings,
  loadingProducts,
  searchQuery,
  selectedCategory,
  onSearchChange,
  onCategoryChange,
  onAddToCart,
  onOpenProductDetail,
  compareProductIds = [],
  onToggleCompare,
  onOpenCompareModal,
  wishlistIds = [],
  onToggleWishlist,
  showWishlistOnly = false,
  onToggleWishlistOnly,
  offersOnly = false,
  onToggleOffersOnly,
  recentlyViewedIds = [],
  onOpenTracking,
  onOpenBecomeSeller,
  lang = 'bn',
}: StorefrontViewProps) {
  const isEn = lang === 'en';
  const t = (bn: string, en: string) => (isEn ? en : bn);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [cardPhotoIdx, setCardPhotoIdx] = useState<Record<string, number>>({});
  const [cardColorIdx, setCardColorIdx] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc' | 'discount'>('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPriceFilter, setMinPriceFilter] = useState<number | null>(null);
  const [maxPriceFilter, setMaxPriceFilter] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const hasAnyFlashTimer = useMemo(() => {
    if (settings.flashSaleEndsAt) return true;
    return products.some((p) => Boolean(p.flashSaleEndsAt && p.flashSalePrice));
  }, [settings.flashSaleEndsAt, products]);

  useEffect(() => {
    if (!hasAnyFlashTimer) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasAnyFlashTimer]);

  const localizedProducts = useLocalizedProducts(products, lang);
  const localizedById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const lp of localizedProducts) map.set(lp.id, lp);
    return map;
  }, [localizedProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    return ['All', ...unique];
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.isActive || !p.category) continue;
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const reviewStatsByProduct = useMemo(() => {
    const map: Record<string, { count: number; avg: number }> = {};
    for (const r of reviews) {
      if (!r.approved) continue;
      if (!map[r.productId]) map[r.productId] = { count: 0, avg: 0 };
      map[r.productId].count += 1;
      map[r.productId].avg += Number(r.rating) || 0;
    }
    for (const key of Object.keys(map)) {
      map[key].avg = map[key].avg / map[key].count;
    }
    return map;
  }, [reviews]);

  const priceBounds = useMemo(() => {
    const activePrices = products
      .filter((p) => p.isActive)
      .map((p) => getEffectiveProductPrice(p, undefined, nowMs).effectivePrice)
      .filter((v) => Number.isFinite(v) && v >= 0);
    if (activePrices.length === 0) return { min: 0, max: 20000 };
    const rawMin = Math.floor(Math.min(...activePrices) / 100) * 100;
    const rawMax = Math.ceil(Math.max(...activePrices) / 100) * 100;
    return {
      min: Math.max(0, rawMin),
      max: Math.max(rawMin + 500, rawMax),
    };
  }, [products, nowMs]);

  const effectiveMinPrice =
    minPriceFilter !== null
      ? Math.max(priceBounds.min, Math.min(minPriceFilter, priceBounds.max))
      : priceBounds.min;
  const effectiveMaxPrice =
    maxPriceFilter !== null
      ? Math.min(priceBounds.max, Math.max(maxPriceFilter, effectiveMinPrice))
      : priceBounds.max;

  const hasCustomFilter =
    minPriceFilter !== null ||
    maxPriceFilter !== null ||
    sortBy !== 'popular' ||
    inStockOnly ||
    offersOnly ||
    showWishlistOnly;

  const resetAllFilters = () => {
    setMinPriceFilter(null);
    setMaxPriceFilter(null);
    setSortBy('popular');
    setInStockOnly(false);
    if (offersOnly && onToggleOffersOnly) onToggleOffersOnly();
    if (showWishlistOnly && onToggleWishlistOnly) onToggleWishlistOnly();
    onSearchChange('');
    onCategoryChange('All');
  };

  const applyPricePreset = (min: number | null, max: number | null) => {
    const sameMin = minPriceFilter === min;
    const sameMax = maxPriceFilter === max;
    if (sameMin && sameMax) {
      setMinPriceFilter(null);
      setMaxPriceFilter(null);
    } else {
      setMinPriceFilter(min);
      setMaxPriceFilter(max);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products
      .filter((p) => p.isActive)
      .filter((p) => !showWishlistOnly || wishlistIds.includes(p.id))
      .filter((p) => selectedCategory === 'All' || p.category === selectedCategory)
      .filter((p) => {
        if (!offersOnly) return true;
        const info = getEffectiveProductPrice(p, undefined, nowMs);
        return info.isFlashSale || info.cashbackAmount > 0 || Boolean(p.bundleLabel);
      })
      .filter((p) => {
        if (!inStockOnly) return true;
        const stock = getActiveVariantStock(p, undefined);
        return p.status !== 'out_of_stock' && stock > 0;
      })
      .filter((p) => {
        const price = getEffectiveProductPrice(p, undefined, nowMs).effectivePrice;
        return price >= effectiveMinPrice && price <= effectiveMaxPrice;
      })
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );

    list.sort((a, b) => {
      if (sortBy === 'price_asc') {
        return (
          getEffectiveProductPrice(a, undefined, nowMs).effectivePrice -
          getEffectiveProductPrice(b, undefined, nowMs).effectivePrice
        );
      }
      if (sortBy === 'price_desc') {
        return (
          getEffectiveProductPrice(b, undefined, nowMs).effectivePrice -
          getEffectiveProductPrice(a, undefined, nowMs).effectivePrice
        );
      }
      if (sortBy === 'discount') {
        const aInfo = getEffectiveProductPrice(a, undefined, nowMs);
        const bInfo = getEffectiveProductPrice(b, undefined, nowMs);
        return bInfo.cashbackAmount - aInfo.cashbackAmount;
      }
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
    return list;
  }, [
    products,
    selectedCategory,
    searchQuery,
    showWishlistOnly,
    wishlistIds,
    offersOnly,
    inStockOnly,
    effectiveMinPrice,
    effectiveMaxPrice,
    sortBy,
    nowMs,
  ]);

  const recentlyViewedProducts = useMemo(() => {
    return recentlyViewedIds
      .map((id) => products.find((p) => p.id === id && p.isActive))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 6);
  }, [products, recentlyViewedIds]);

  const globalCountdown = getCountdownParts(settings.flashSaleEndsAt, nowMs);
  const deliveryFees = getDeliveryFees(settings);

  const rawHero = (settings.heroImageUrl || '').trim();
  const safeHeroImage =
    (rawHero && !rawHero.startsWith('/src/assets/images/')
      ? resolveDisplayImageUrl(rawHero)
      : null) || heroDefaultImg;

  return (
    <div className="min-h-screen flex flex-col bg-transparent">
      {/* Slim Dismissible Announcement Bar */}
      {settings.announcement && !bannerDismissed && (
        <div className="bg-[#FFFDF7] border-b border-[#EADFC9] text-[#334155] h-9 px-4 flex items-center justify-center relative text-xs">
          <p className="truncate max-w-4xl pr-6">{settings.announcement}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="ঘোষণা বন্ধ করুন"
            className="absolute right-3 p-1 text-[#64748B] hover:text-[#0B1623]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Storefront Hero Section */}
      <section className="max-w-7xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 pt-5 pb-7 sm:pt-8 sm:pb-10 lg:pt-10 lg:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl p-5 sm:p-8 lg:p-10 shadow-sm">
            <div className="space-y-3 sm:space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#0284C7]">{settings.storeName}</p>
              <h1
                className="text-2xl sm:text-4xl lg:text-[2.5rem] font-extrabold tracking-tight text-[#0B1623] leading-[1.2]"
                style={{ textWrap: 'balance' }}
              >
                {settings.heroTitle}
              </h1>
              <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed max-w-prose">
                {settings.heroSubtitle}
              </p>
            </div>

            <div className="pt-8 flex flex-wrap items-center gap-4">
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold bg-[#FF6F00] text-[#0B1623] rounded-xl hover:bg-[#E65C00] transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                {t('সব পণ্য দেখুন', 'Browse all products')}
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#media-hub"
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#334155] hover:text-[#0B1623] transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                {t('ছবি ও ভিডিও গ্যালারি', 'Photos & Videos')}
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl overflow-hidden border border-[#EADFC9] bg-[#FBF6EB] min-h-[260px] sm:min-h-[360px] shadow-sm">
            <img
              src={safeHeroImage}
              alt={`${settings.storeName} নির্বাচিত গ্যাজেট সংগ্রহ`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                if (e.currentTarget.src !== heroDefaultImg) {
                  e.currentTarget.src = heroDefaultImg;
                }
              }}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        {/* Global Flash Sale Countdown Banner */}
        {globalCountdown && settings.flashSaleTitle && (
          <div className="mt-6 rounded-2xl bg-[#0B1623] border border-[#1E334D] text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 text-amber-200" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-200">
                  {t('সীমিত সময়ের ফ্ল্যাশ সেল', 'Limited Time Flash Sale')}
                </p>
                <p className="text-base sm:text-lg font-bold">{settings.flashSaleTitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              {globalCountdown.days > 0 && (
                <div className="bg-white/20 rounded-lg px-2.5 py-1.5 text-center min-w-[46px]">
                  <p className="text-base font-bold leading-none">{pad2(globalCountdown.days)}</p>
                  <p className="text-[10px] text-white/85 mt-0.5 font-sans">{t('দিন', 'Days')}</p>
                </div>
              )}
              <div className="bg-white/20 rounded-lg px-2.5 py-1.5 text-center min-w-[46px]">
                <p className="text-base font-bold leading-none">{pad2(globalCountdown.hours)}</p>
                <p className="text-[10px] text-white/85 mt-0.5 font-sans">{t('ঘণ্টা', 'Hrs')}</p>
              </div>
              <span className="font-bold">:</span>
              <div className="bg-white/20 rounded-lg px-2.5 py-1.5 text-center min-w-[46px]">
                <p className="text-base font-bold leading-none">{pad2(globalCountdown.minutes)}</p>
                <p className="text-[10px] text-white/85 mt-0.5 font-sans">{t('মিনিট', 'Min')}</p>
              </div>
              <span className="font-bold">:</span>
              <div className="bg-white/20 rounded-lg px-2.5 py-1.5 text-center min-w-[46px]">
                <p className="text-base font-bold leading-none">{pad2(globalCountdown.seconds)}</p>
                <p className="text-[10px] text-white/85 mt-0.5 font-sans">{t('সেকেন্ড', 'Sec')}</p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Catalog Section */}
      <section
        id="catalog"
        className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 border-t border-[#EADFC9]"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-bold text-[#0284C7]">{t('পণ্যের ক্যাটালগ', 'Product Catalog')}</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1623] mt-1">
              {showWishlistOnly
                ? `${t('পছন্দের তালিকা', 'Wishlist')} (${wishlistIds.length})`
                : offersOnly
                  ? t('বিশেষ অফার ও ক্যাশব্যাক', 'Offers & Cashback')
                  : selectedCategory === 'All'
                    ? t('সেরা গ্যাজেট ও এক্সেসরিজ', 'Featured Gadgets & Accessories')
                    : localizeCategory(selectedCategory, lang)}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden h-10 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border border-[#EADFC9] bg-[#FFFDF7] text-[#0B1623]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0B1623]" />
              {t('ফিল্টার ও দাম', 'Filters & Price')}
            </button>

            {onToggleWishlistOnly && (
              <button
                type="button"
                onClick={onToggleWishlistOnly}
                className={`h-10 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  showWishlistOnly
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-[#FFFDF7] border-[#EADFC9] text-[#0B1623] hover:border-rose-300'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${showWishlistOnly ? 'fill-white' : 'text-rose-500'}`} />
                {t('পছন্দ', 'Wishlist')} ({wishlistIds.length})
              </button>
            )}

            <span className="text-xs text-[#475569] font-mono tabular-nums px-2">
              {isEn ? `${filteredProducts.length} items` : `${filteredProducts.length}টি পণ্য`}
            </span>
          </div>
        </div>

        {/* Left Sidebar Price & Sort Filter + Right Product Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-start">
          {/* Mobile backdrop when filter sheet is open */}
          {mobileFiltersOpen && (
            <div
              className="fixed inset-0 z-50 bg-[#0B1623]/50 backdrop-blur-xs lg:hidden"
              onClick={() => setMobileFiltersOpen(false)}
            />
          )}
          {/* Sidebar Filter Card (Bottom-Sheet on Mobile, Sticky Sidebar on Desktop) */}
          <aside
            className={`${
              mobileFiltersOpen
                ? 'fixed inset-x-0 bottom-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-2xl shadow-2xl block lg:static lg:max-h-none lg:overflow-visible lg:rounded-none lg:shadow-none'
                : 'hidden'
            } lg:block lg:col-span-3 lg:sticky lg:top-[176px]`}
          >
            <div className="bg-[#FFFDF7] border border-[#E6DFC9] rounded-t-2xl lg:rounded-xl p-5 shadow-xs space-y-6 text-[#0B1623]">
              <div className="flex lg:hidden items-center justify-between pb-3 border-b border-[#ECE6D4]">
                <h3 className="text-base font-bold text-[#0B1623]">{t('দাম ও ফিল্টার', 'Price & Filters')}</h3>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label={t('ফিল্টার বন্ধ করুন', 'Close filters')}
                  className="p-1.5 rounded-lg border border-[#E6DFC9] bg-white text-[#0B1623]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {/* Price Range */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B1623]">{t('দামের পরিসীমা', 'Price Range')}</h3>
                  <span className="text-xs font-mono font-bold tabular-nums text-[#0B1623]">
                    {formatMoney(effectiveMinPrice, settings.currencySymbol)} -{' '}
                    {formatMoney(effectiveMaxPrice, settings.currencySymbol)}
                  </span>
                </div>

                {/* Dual-Thumb Range Slider */}
                <div className="relative h-6 flex items-center">
                  <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full" />
                  <div
                    className="h-1.5 bg-[#0B1623] rounded-full absolute pointer-events-none"
                    style={{
                      left: `${((effectiveMinPrice - priceBounds.min) / Math.max(1, priceBounds.max - priceBounds.min)) * 100}%`,
                      right: `${100 - ((effectiveMaxPrice - priceBounds.min) / Math.max(1, priceBounds.max - priceBounds.min)) * 100}%`,
                    }}
                  />
                  <input
                    type="range"
                    min={priceBounds.min}
                    max={priceBounds.max}
                    step={50}
                    value={effectiveMinPrice}
                    aria-label="সর্বনিম্ন দাম"
                    onChange={(e) => {
                      const next = Math.min(Number(e.target.value), effectiveMaxPrice - 50);
                      setMinPriceFilter(Math.max(priceBounds.min, next));
                    }}
                    className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#0B1623] [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:cursor-pointer [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#0B1623] [&::-moz-range-thumb]:cursor-pointer"
                  />
                  <input
                    type="range"
                    min={priceBounds.min}
                    max={priceBounds.max}
                    step={50}
                    value={effectiveMaxPrice}
                    aria-label="সর্বোচ্চ দাম"
                    onChange={(e) => {
                      const next = Math.max(Number(e.target.value), effectiveMinPrice + 50);
                      setMaxPriceFilter(Math.min(priceBounds.max, next));
                    }}
                    className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#0B1623] [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:cursor-pointer [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#0B1623] [&::-moz-range-thumb]:cursor-pointer"
                  />
                </div>

                {/* Preset Buttons */}
                <div className="flex flex-wrap gap-2">
                  {[
                    {
                      label: t(
                        `${settings.currencySymbol}১,০০০ এর নিচে`,
                        `Under ${settings.currencySymbol}1,000`
                      ),
                      min: priceBounds.min,
                      max: 1000,
                    },
                    {
                      label: t(
                        `${settings.currencySymbol}১,০০০ – ${settings.currencySymbol}২,০০০`,
                        `${settings.currencySymbol}1,000 – ${settings.currencySymbol}2,000`
                      ),
                      min: 1000,
                      max: 2000,
                    },
                    {
                      label: t(
                        `${settings.currencySymbol}২,০০০ এর উপরে`,
                        `Over ${settings.currencySymbol}2,000`
                      ),
                      min: 2000,
                      max: priceBounds.max,
                    },
                  ].map((preset) => {
                    const active =
                      minPriceFilter === preset.min && maxPriceFilter === preset.max;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyPricePreset(preset.min, preset.max)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#0B1623] border-[#0B1623] text-white'
                            : 'bg-white border-[#E6DFC9] text-[#0B1623] hover:border-[#0B1623]/40'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort By */}
              <div className="pt-4 border-t border-[#ECE6D4] space-y-3">
                <h3 className="text-sm font-bold text-[#0B1623]">{t('সাজান', 'Sort by')}</h3>
                <div className="space-y-2.5 text-sm">
                  {(
                    [
                      { value: 'popular', label: t('জনপ্রিয়', 'Popular') },
                      { value: 'price_asc', label: t('দাম: কম থেকে বেশি', 'Price: Low to High') },
                      { value: 'price_desc', label: t('দাম: বেশি থেকে কম', 'Price: High to Low') },
                      { value: 'discount', label: t('সর্বোচ্চ ক্যাশব্যাক', 'Highest Cashback') },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className="flex items-center gap-2.5 cursor-pointer select-none text-[#1E293B]"
                    >
                      <input
                        type="radio"
                        name="catalog-sort"
                        checked={sortBy === opt.value}
                        onChange={() => setSortBy(opt.value)}
                        className="w-4 h-4 accent-[#0B1623]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* In Stock Only */}
              <div className="pt-4 border-t border-[#ECE6D4]">
                <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                  <span className="text-sm font-bold text-[#0B1623]">{t('শুধু স্টকে আছে', 'In stock only')}</span>
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0B1623]"
                  />
                </label>
              </div>

              {/* Reset Filters */}
              {hasCustomFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="w-full py-2.5 text-xs font-semibold text-[#0B1623] border border-[#0B1623]/25 bg-white rounded-lg hover:bg-[#0B1623] hover:text-white transition-colors"
                >
                  {t('সব ফিল্টার রিসেট করুন', 'Reset all filters')}
                </button>
              )}

              {/* Mobile Apply Button */}
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="lg:hidden w-full py-3 text-sm font-bold bg-[#0B1623] text-white rounded-xl hover:bg-[#16273B]"
              >
                {t(`ফলাফল দেখুন (${filteredProducts.length}টি পণ্য)`, `Show results (${filteredProducts.length} items)`)}
              </button>
            </div>
          </aside>

          {/* Right Product Grid Area */}
          <div className="lg:col-span-9">
            {/* Product Grid */}
            {loadingProducts ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 border-t border-l border-[#EADFC9] rounded-xl overflow-hidden bg-[#FBF6EB]">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="bg-[#FBF6EB] border-r border-b border-[#EADFC9] flex flex-col animate-pulse"
                  >
                    <div className="p-3 border-b border-[#EADFC9]">
                      <div className="aspect-square bg-[#EFE6D4] rounded-lg" />
                    </div>
                    <div className="p-3 space-y-2.5">
                      <div className="h-3 bg-[#EFE6D4] rounded w-1/2" />
                      <div className="h-4 bg-[#EFE6D4] rounded w-11/12" />
                      <div className="h-4 bg-[#EFE6D4] rounded w-3/4" />
                      <div className="flex items-center justify-between pt-2">
                        <div className="h-7 bg-[#F3E29B] rounded-md w-20" />
                        <div className="h-9 w-9 bg-[#D8D1C2] rounded-xl" />
                      </div>
                      <div className="h-9 bg-[#F1C9A5] rounded-xl w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-[#FFFDF7] border border-[#EADFC9] rounded-2xl p-12 text-center shadow-sm">
                {showWishlistOnly ? (
                  <>
                    <Heart className="w-8 h-8 text-rose-300 mx-auto mb-2" />
                    <p className="text-base font-bold text-[#0B1623]">{t('আপনার পছন্দের তালিকা খালি', 'Your wishlist is empty')}</p>
                    <p className="text-sm text-[#475569] mt-1">
                      {t('পণ্যের উপরের হার্ট চিহ্নে ক্লিক করে পছন্দের গ্যাজেট সেভ করুন।', 'Tap the heart icon on any product to save it here.')}
                    </p>
                    {onToggleWishlistOnly && (
                      <button
                        type="button"
                        onClick={onToggleWishlistOnly}
                        className="mt-4 px-4 py-2 text-xs font-extrabold bg-[#FF6F00] text-[#0B1623] rounded-lg hover:bg-[#E65C00]"
                      >
                        {t('সব পণ্য দেখুন', 'View all products')}
                      </button>
                    )}
                  </>
                ) : products.length === 0 ? (
                  <>
                    <p className="text-base font-bold text-[#0B1623]">
                      {t('এখনো কোনো পণ্য যুক্ত করা হয়নি', 'No products added yet')}
                    </p>
                    <p className="text-sm text-[#475569] mt-1">
                      {t('অ্যাডমিন প্যানেল থেকে নতুন পণ্য যুক্ত করা হলে এখানে প্রদর্শিত হবে।', 'New products added from the admin panel will appear here.')}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-base font-bold text-[#0B1623]">{t('কোনো পণ্য খুঁজে পাওয়া যায়নি', 'No products found')}</p>
                    <p className="text-sm text-[#475569] mt-1">
                      {t('দামের পরিসীমা বা ফিল্টার পরিবর্তন করে আবার দেখুন।', 'Try adjusting the price range or filters.')}
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-4 px-4 py-2 text-xs font-bold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B]"
                    >
                      {t('সব পণ্য দেখুন', 'View all products')}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 border-t border-l border-[#EADFC9] rounded-xl overflow-hidden bg-[#FBF6EB]">
                {filteredProducts.map((product) => {
              const displayProduct = localizedById.get(product.id) || product;
              const allPhotos = getAllProductImages(product);
              const safePhotoIdx =
                allPhotos.length > 0 ? (cardPhotoIdx[product.id] ?? 0) % allPhotos.length : 0;
              const productColors = Array.isArray(product.colors) ? product.colors : [];
              const safeColorIdx =
                productColors.length > 0
                  ? (cardColorIdx[product.id] ?? 0) % productColors.length
                  : 0;
              const activeColor = productColors[safeColorIdx];
              const displayedImage =
                allPhotos[safePhotoIdx] || getPrimaryProductImage(product);

              const priceInfo = getEffectiveProductPrice(product, activeColor, nowMs);
              const cashbackAmount = priceInfo.cashbackAmount;
              const activeStock = getActiveVariantStock(product, activeColor);
              const isOutOfStock = product.status === 'out_of_stock' || activeStock <= 0;
              const isLowStock = !isOutOfStock && (activeStock <= 5 || product.status === 'low_stock');

              const isWished = wishlistIds.includes(product.id);
              const ratingStat = reviewStatsByProduct[product.id];
              const flashCountdown = priceInfo.isFlashSale
                ? getCountdownParts(priceInfo.flashSaleEndsAt, nowMs)
                : null;

              return (
                <article
                  key={product.id}
                  className="group bg-[#FBF6EB] border-r border-b border-[#EADFC9] flex flex-col transition-colors duration-150 hover:bg-[#FFFDF7]"
                >
                  {/* Square Padded Product Image Frame with Bottom Hairline Divider */}
                  <div className="relative p-2.5 sm:p-3.5 border-b border-[#EADFC9]">
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-white">
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(product)}
                        className="w-full h-full text-left block"
                      >
                        <ProductMediaArtwork
                          src={displayedImage}
                          alt={displayProduct.title}
                          className="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      {/* Multi-Photo Switcher Arrows */}
                      {allPhotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardPhotoIdx((prev) => ({
                                ...prev,
                                [product.id]:
                                  (safePhotoIdx - 1 + allPhotos.length) % allPhotos.length,
                              }));
                            }}
                            aria-label="আগের ছবি"
                            className="absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/95 text-[#0B1623] border border-[#EADFC9] shadow-sm flex items-center justify-center hover:bg-white transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardPhotoIdx((prev) => ({
                                ...prev,
                                [product.id]: (safePhotoIdx + 1) % allPhotos.length,
                              }));
                            }}
                            aria-label="পরের ছবি"
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/95 text-[#0B1623] border border-[#EADFC9] shadow-sm flex items-center justify-center hover:bg-white transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    {/* Top-Left Wishlist & Flash Sale / Bundle Overlay */}
                    <div className="absolute top-3.5 left-3.5 sm:top-4.5 sm:left-4.5 flex flex-col items-start gap-1">
                      {onToggleWishlist && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWishlist(product.id);
                          }}
                          aria-label={isWished ? 'পছন্দ থেকে সরান' : 'পছন্দের তালিকায় যোগ করুন'}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 border border-[#EADFC9] shadow-xs flex items-center justify-center hover:bg-white transition-colors"
                        >
                          <Heart
                            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                              isWished ? 'text-rose-500 fill-rose-500' : 'text-[#574F6E]'
                            }`}
                          />
                        </button>
                      )}
                      {priceInfo.isFlashSale && (
                        <span className="pointer-events-none inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] sm:text-[10px] font-bold shadow-xs">
                          <Flame className="w-2.5 h-2.5" />
                          {flashCountdown ? (
                            <span className="font-mono tabular-nums">
                              {pad2(flashCountdown.hours)}:{pad2(flashCountdown.minutes)}:
                              {pad2(flashCountdown.seconds)}
                            </span>
                          ) : (
                            'সেল'
                          )}
                        </span>
                      )}
                      {displayProduct.bundleLabel && (
                        <span className="pointer-events-none px-1.5 py-0.5 rounded bg-[#0B1623] text-[#FFD600] text-[9px] sm:text-[10px] font-bold shadow-xs">
                          {displayProduct.bundleLabel}
                        </span>
                      )}
                    </div>

                    {/* Top-Right Cashback Badge */}
                    {cashbackAmount > 0 && (
                      <div className="pointer-events-none absolute top-2 right-2 sm:top-2.5 sm:right-2.5 px-2 sm:px-2.5 py-1 rounded-full bg-emerald-600 text-white shadow-sm">
                        <span className="text-[10px] sm:text-[11px] font-extrabold leading-none tabular-nums whitespace-nowrap">
                          +{formatMoney(cashbackAmount, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Details & Action Stack */}
                  <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3">
                    <div className="space-y-1.5">
                      {/* Two-Tone Category & Brand Line */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0 text-[10px] sm:text-[11px] font-bold tracking-wide uppercase truncate">
                          {displayProduct.category && (
                            <span className="text-[#0284C7] shrink-0">{localizeCategory(displayProduct.category, lang)}</span>
                          )}
                          {product.brand && (
                            <span className="text-[#64748B] truncate">{product.brand}</span>
                          )}
                        </div>
                        {onToggleCompare && (
                          <button
                            type="button"
                            onClick={() => onToggleCompare(product)}
                            aria-pressed={compareProductIds.includes(product.id)}
                            title={t('পাশাপাশি তুলনায় যোগ করুন', 'Add to compare')}
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors shrink-0 ${
                              compareProductIds.includes(product.id)
                                ? 'bg-[#0B1623] text-white'
                                : 'text-[#64748B] hover:text-[#0B1623] hover:bg-[#EFE6D4]'
                            }`}
                          >
                            <Scale className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Bold 2-Line Product Title */}
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(product)}
                        className="text-left text-[12.5px] sm:text-[13.5px] font-bold text-[#0B1623] hover:text-[#0284C7] transition-colors leading-[1.35] line-clamp-2 min-h-[2.7em]"
                      >
                        {displayProduct.title}
                      </button>

                      {/* Optional Rating / Low Stock Note */}
                      {(ratingStat || isOutOfStock || isLowStock) && (
                        <div className="flex items-center gap-2 text-[10px] sm:text-[11px]">
                          {ratingStat && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-amber-600 font-semibold">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              {ratingStat.avg.toFixed(1)}
                            </span>
                          )}
                          {isOutOfStock ? (
                            <span className="text-red-600 font-semibold">{t('স্টক নেই', 'Out of stock')}</span>
                          ) : isLowStock ? (
                            <span className="text-amber-700 font-semibold">
                              {t(`স্টক সীমিত (${activeStock})`, `Low stock (${activeStock})`)}
                            </span>
                          ) : null}
                        </div>
                      )}

                      {/* Compact Color Swatches */}
                      {productColors.length > 0 && (
                        <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
                          {productColors.map((color, idx) => {
                            const cStock = getActiveVariantStock(product, color);
                            const cOut = cStock <= 0;
                            const cLabel = localizeColorName(color.name, lang);
                            return (
                              <button
                                key={`${color.name}-${idx}`}
                                type="button"
                                onClick={() => {
                                  setCardColorIdx((prev) => ({ ...prev, [product.id]: idx }));
                                  if (color.imageUrl) {
                                    const imgIdx = allPhotos.indexOf(color.imageUrl.trim());
                                    if (imgIdx >= 0) {
                                      setCardPhotoIdx((prev) => ({ ...prev, [product.id]: imgIdx }));
                                    }
                                  }
                                }}
                                title={
                                  cOut
                                    ? `${cLabel} (${t('স্টক শেষ', 'Out of stock')})`
                                    : `${cLabel} (${t(`${cStock}টি`, `${cStock} in stock`)})`
                                }
                                aria-label={`${cLabel} ${t('রঙ নির্বাচন করুন', 'color')}`}
                                aria-pressed={safeColorIdx === idx}
                                className={`w-4 h-4 rounded-full border transition-transform ${
                                  cOut ? 'opacity-35 grayscale' : ''
                                } ${
                                  safeColorIdx === idx
                                    ? 'ring-2 ring-[#0B1623] ring-offset-1 scale-110 border-white'
                                    : 'border-black/25 hover:scale-105'
                                }`}
                                style={{ backgroundColor: color.hex }}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Price Sticker + Dark Navy Cart Icon + Full-Width Orange Order Now */}
                    <div className="mt-auto pt-1 space-y-2 sm:space-y-2.5">
                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          {cashbackAmount > 0 && (
                            <p className="text-[10.5px] sm:text-[11px] font-bold text-emerald-700 tabular-nums leading-tight mb-0.5">
                              {formatMoney(cashbackAmount, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                            </p>
                          )}
                          <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-md bg-[#FFD600] text-[#0B1623] font-extrabold text-[13px] sm:text-[15px] leading-none tracking-tight tabular-nums -rotate-2 origin-left shadow-[0_1px_0_rgba(11,22,35,0.14)]">
                            {formatMoney(priceInfo.effectivePrice, settings.currencySymbol)}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => onAddToCart(product, 1, activeColor?.name)}
                          title={isOutOfStock ? t('স্টক নেই', 'Out of stock') : t('কার্টে যোগ করুন', 'Add to cart')}
                          aria-label={`${product.title} ${t('কার্টে যোগ করুন', 'Add to cart')}`}
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0B1623] hover:bg-[#16273B] text-white inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-40"
                        >
                          <ShoppingCart className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => onAddToCart(product, 1, activeColor?.name)}
                        className="w-full h-9 sm:h-10 rounded-xl bg-[#FF6F00] hover:bg-[#E65C00] active:scale-[0.99] text-[#0B1623] font-extrabold text-xs sm:text-[13px] inline-flex items-center justify-center transition-all disabled:opacity-50"
                      >
                        {isOutOfStock ? t('স্টক শেষ', 'Out of stock') : t('অর্ডার করুন', 'Order now')}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recently Viewed Shelf */}
      {recentlyViewedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-12">
          <div className="border-t border-[#EADFC9] pt-8 space-y-4">
            <h3 className="text-lg font-extrabold text-[#0B1623]">{t('সম্প্রতি দেখা পণ্য', 'Recently Viewed')}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {recentlyViewedProducts.map((p) => {
                const pInfo = getEffectiveProductPrice(p, undefined, nowMs);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenProductDetail(p)}
                    className="text-left bg-[#FBF6EB] border border-[#EADFC9] rounded-xl overflow-hidden hover:border-[#FF6F00] transition-colors shadow-2xs"
                  >
                    <div className="aspect-square bg-white p-2 overflow-hidden border-b border-[#EADFC9]">
                      <ProductMediaArtwork src={getPrimaryProductImage(p)} alt={p.title} />
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-bold text-[#0B1623] truncate">{p.title}</p>
                      <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#FFD600] text-[11px] font-mono font-extrabold text-[#0B1623]">
                        {formatMoney(pInfo.effectivePrice, settings.currencySymbol)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Floating Compare Dock (Bottom Left - lifted above mobile bottom nav) */}
      {compareProductIds.length > 0 && onOpenCompareModal && (
        <div className="fixed bottom-[76px] left-3 sm:left-6 md:bottom-6 z-30">
          <button
            type="button"
            onClick={onOpenCompareModal}
            className="h-10 sm:h-11 px-3.5 sm:px-4 inline-flex items-center gap-2 bg-[#FFFDF7] text-[#0B1623] rounded-xl shadow-lg border border-[#EADFC9] hover:border-[#0B1623] hover:bg-[#FBF6EB] text-xs font-bold transition-colors"
          >
            <Scale className="w-4 h-4 text-[#FF6F00]" />
            <span>{t(`তুলনা (${compareProductIds.length}/৩)`, `Compare (${compareProductIds.length}/3)`)}</span>
          </button>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-auto bg-[#0B1623] text-[#CBD5E1] border-t border-[#1E2F42] pb-20 md:pb-0">
        {/* Top Highlight Strip */}
        <div
          id="store-policies"
          className="border-b border-[#1E2F42]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
            <div className="space-y-1">
              <h3 className="text-[13px] font-semibold text-[#FACC15]">{t('পেমেন্ট', 'Payment')}</h3>
              <p className="text-[#CBD5E1]/90 leading-relaxed">
                {t('ক্যাশ অন ডেলিভারি ও মোবাইল ব্যাংকিং (বিকাশ, নগদ, রকেট)।', 'Cash on delivery & mobile banking (bKash, Nagad, Rocket).')}
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="text-[13px] font-semibold text-[#FACC15]">{t('ডেলিভারি চার্জ', 'Delivery Charge')}</h3>
              <p className="text-[#CBD5E1]/90 leading-relaxed">
                {t('ঢাকার ভিতরে', 'Inside Dhaka')} {formatMoney(deliveryFees.insideDhaka, settings.currencySymbol)}, {t('বাইরে', 'outside')}{' '}
                {formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)}।
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="text-[13px] font-semibold text-[#FACC15]">{t('ডেলিভারি সময়', 'Delivery Time')}</h3>
              <p className="text-[#CBD5E1]/90 leading-relaxed">
                {t('ঢাকার ভিতরে ১–২ দিন, ঢাকার বাইরে ৩–৪ দিন।', '1–2 days in Dhaka City, 3–4 days outside.')}
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="text-[13px] font-semibold text-[#FACC15]">{t('সহজ অর্ডার ও ট্র্যাকিং', 'Easy Order & Tracking')}</h3>
              <p className="text-[#CBD5E1]/90 leading-relaxed">
                {t('লগইন ছাড়াই সরাসরি অর্ডার ও লাইভ অর্ডার ট্র্যাকিং সুবিধা।', 'Order without login and track delivery status live.')}
              </p>
            </div>
          </div>
        </div>

        {/* Main 4-Column Footer */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-24 md:pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            {/* Column 1: Brand */}
            <div className="lg:col-span-4 space-y-3.5">
              <a
                href="#"
                className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-white"
              >
                {settings.logoUrl && resolveDisplayImageUrl(settings.logoUrl) && (
                  <img
                    src={resolveDisplayImageUrl(settings.logoUrl) || ''}
                    alt={settings.storeName}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-8 h-8 rounded-lg object-cover border border-white/15"
                  />
                )}
                <span>{settings.storeName}</span>
              </a>
              <p className="text-xs leading-relaxed text-[#94A3B8] max-w-xs">
                {settings.tagline || settings.heroSubtitle}
              </p>
            </div>

            {/* Column 2: Catalogue with Live Counts */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-sm font-semibold text-white">{t('ক্যাটালগ', 'Catalogue')}</h3>
              <ul className="space-y-2.5 text-xs">
                {categoryCounts.slice(0, 6).map(([cat, count]) => (
                  <li key={cat}>
                    <button
                      type="button"
                      onClick={() => {
                        onCategoryChange(cat);
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full flex items-baseline gap-2 text-[#CBD5E1] hover:text-white transition-colors group"
                    >
                      <span className="shrink-0">{localizeCategory(cat, lang)}</span>
                      <span
                        aria-hidden="true"
                        className="flex-1 border-b border-dotted border-[#2A3D52] group-hover:border-[#64748B]"
                      />
                      <span className="font-mono tabular-nums text-white font-semibold shrink-0">
                        {count}
                      </span>
                    </button>
                  </li>
                ))}
                <li className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onCategoryChange('All');
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="font-semibold text-[#FACC15] hover:text-[#FDE047] transition-colors"
                  >
                    {t('সব পণ্য দেখুন', 'All products')}
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 3: Help Links */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-sm font-semibold text-white">{t('সাহায্য', 'Help')}</h3>
              <ul className="space-y-2 text-xs text-[#CBD5E1]">
                <li>
                  <a href="#catalog" className="hover:text-white transition-colors">
                    {t('ক্যাটালগ', 'Catalogue')}
                  </a>
                </li>
                <li>
                  <a href="#media-hub" className="hover:text-white transition-colors">
                    {t('ছবি ও ভিডিও', 'Photos & Videos')}
                  </a>
                </li>
                {onOpenTracking && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenTracking}
                      className="hover:text-white transition-colors"
                    >
                      {t('অর্ডার ট্র্যাক করুন', 'Track order')}
                    </button>
                  </li>
                )}
                {onToggleWishlistOnly && (
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        if (!showWishlistOnly) onToggleWishlistOnly();
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="hover:text-white transition-colors"
                    >
                      {t('উইশলিস্ট', 'Wishlist')}
                    </button>
                  </li>
                )}
                {onOpenBecomeSeller && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenBecomeSeller}
                      className="text-[#FACC15] hover:text-[#FDE047] font-semibold transition-colors"
                    >
                      {t('রিসেলার হোন', 'Become a Reseller')}
                    </button>
                  </li>
                )}
                <li>
                  <a href="#store-policies" className="hover:text-white transition-colors">
                    {t('ডেলিভারি ও পেমেন্ট', 'Delivery & Payment')}
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 4: Contact (from live store settings only) */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-sm font-semibold text-white">{t('যোগাযোগ', 'Contact')}</h3>
              <ul className="space-y-2.5 text-xs text-[#CBD5E1]">
                {settings.contactPhone && (
                  <li>
                    <a
                      href={`tel:${settings.contactPhone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-2.5 text-white font-mono font-semibold hover:text-[#FACC15] transition-colors"
                    >
                      <Phone className="w-4 h-4 text-[#94A3B8] shrink-0" />
                      <span>{settings.contactPhone}</span>
                    </a>
                  </li>
                )}
                {settings.contactPhone && buildWhatsAppUrl(settings.contactPhone, `আসসালামু আলাইকুম, আমি ${settings.storeName} থেকে পণ্যের তথ্য জানতে চাই।`) && (
                  <li>
                    <a
                      href={buildWhatsAppUrl(
                        settings.contactPhone,
                        `আসসালামু আলাইকুম, আমি ${settings.storeName} থেকে পণ্যের তথ্য জানতে চাই।`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`হোয়াটসঅ্যাপে যোগাযোগ: ${settings.contactPhone}`}
                      className="inline-flex items-center gap-2.5 text-white font-mono font-semibold hover:text-[#4ADE80] transition-colors"
                    >
                      <WhatsAppIcon className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span>{settings.contactPhone}</span>
                    </a>
                  </li>
                )}
                {settings.contactEmail && (
                  <li>
                    <a
                      href={`mailto:${settings.contactEmail}`}
                      className="inline-flex items-center gap-2.5 text-[#CBD5E1] hover:text-white transition-colors break-all"
                    >
                      <Mail className="w-4 h-4 text-[#94A3B8] shrink-0" />
                      <span>{settings.contactEmail}</span>
                    </a>
                  </li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-5 border-t border-[#1E2F42] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>
              © {new Date().getFullYear()} {settings.storeName} · {t('সর্বস্বত্ব সংরক্ষিত', 'All rights reserved')}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
