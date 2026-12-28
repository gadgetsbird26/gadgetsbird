import { DeliveryZone, Product, ProductColor, StoreSettings } from '../types';

export function normalizePhoneKey(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function buildTrackingDocId(orderNumber: string, rawPhone: string): string {
  const cleanOrder = orderNumber.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  const phoneKey = normalizePhoneKey(rawPhone);
  if (!cleanOrder || phoneKey.length < 6) return '';
  return `trk_${cleanOrder}_${phoneKey}`;
}

export function maskCustomerName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'ক্রেতা';
  const parts = trimmed.split(/\s+/);
  const first = parts[0];
  if (parts.length > 1) {
    return `${first} ${parts[1][0] || ''}***`.slice(0, 50);
  }
  return first.slice(0, 50);
}

export interface CountdownParts {
  active: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getCountdownParts(endsAtIso?: string, nowMs = Date.now()): CountdownParts | null {
  if (!endsAtIso || !endsAtIso.trim()) return null;
  const target = Date.parse(endsAtIso);
  if (!Number.isFinite(target) || target <= nowMs) return null;
  const diffSec = Math.floor((target - nowMs) / 1000);
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return { active: true, days, hours, minutes, seconds };
}

export function getEffectiveProductPrice(
  product: Product,
  activeColor?: ProductColor,
  nowMs = Date.now()
): {
  effectivePrice: number;
  originalPrice: number;
  cashbackAmount: number;
  cashbackPercent: number;
  isFlashSale: boolean;
  flashSaleEndsAt?: string;
} {
  const variantBase =
    activeColor && typeof activeColor.price === 'number' && activeColor.price > 0
      ? activeColor.price
      : product.price;

  const hasFlashTime = product.flashSaleEndsAt
    ? Date.parse(product.flashSaleEndsAt) > nowMs
    : true;
  const flashPrice =
    typeof product.flashSalePrice === 'number' &&
    product.flashSalePrice > 0 &&
    product.flashSalePrice < variantBase &&
    hasFlashTime
      ? product.flashSalePrice
      : null;

  if (flashPrice !== null) {
    const cashbackAmount = Math.max(0, Math.round(variantBase - flashPrice));
    const cashbackPercent =
      variantBase > 0 && cashbackAmount > 0
        ? Math.round((cashbackAmount / variantBase) * 100)
        : 0;
    return {
      effectivePrice: variantBase,
      originalPrice: variantBase,
      cashbackAmount,
      cashbackPercent,
      isFlashSale: true,
      flashSaleEndsAt: product.flashSaleEndsAt,
    };
  }

  const hasCompareAt =
    typeof product.compareAtPrice === 'number' && product.compareAtPrice > variantBase;
  const fullPrice = hasCompareAt ? (product.compareAtPrice as number) : variantBase;
  const cashbackAmount = hasCompareAt ? Math.max(0, Math.round(fullPrice - variantBase)) : 0;
  const cashbackPercent =
    fullPrice > 0 && cashbackAmount > 0
      ? Math.round((cashbackAmount / fullPrice) * 100)
      : 0;

  return {
    effectivePrice: fullPrice,
    originalPrice: fullPrice,
    cashbackAmount,
    cashbackPercent,
    isFlashSale: false,
  };
}

export function getOrderProductCashback(
  orderItems: Array<{ productId: string; quantity: number; selectedColor?: string }>,
  catalog: Product[],
  nowMs = Date.now()
): number {
  let total = 0;
  for (const item of orderItems) {
    const prod = catalog.find((p) => p.id === item.productId);
    if (!prod) continue;
    const matchedColor = item.selectedColor
      ? prod.colors?.find((c) => c.name === item.selectedColor)
      : undefined;
    const info = getEffectiveProductPrice(prod, matchedColor, nowMs);
    if (info.cashbackAmount > 0) {
      total += info.cashbackAmount * Math.max(1, Number(item.quantity) || 1);
    }
  }
  return Math.round(total);
}

export function getActiveVariantStock(product: Product, activeColor?: ProductColor): number {
  if (activeColor && typeof activeColor.stock === 'number' && Number.isFinite(activeColor.stock) && activeColor.stock >= 0) {
    return Math.floor(activeColor.stock);
  }
  return Math.max(0, Math.floor(product.stock || 0));
}

export function hasPerColorStock(product: Product): boolean {
  return Boolean(
    product.colors &&
      product.colors.length > 0 &&
      product.colors.some((c) => typeof c.stock === 'number' && Number.isFinite(c.stock) && c.stock >= 0)
  );
}

export function getTotalVariantStock(product: Product): number {
  if (!hasPerColorStock(product)) {
    return Math.max(0, Math.floor(product.stock || 0));
  }
  return (product.colors || []).reduce((sum, c) => {
    if (typeof c.stock === 'number' && Number.isFinite(c.stock) && c.stock >= 0) {
      return sum + Math.floor(c.stock);
    }
    return sum;
  }, 0);
}

export function getFirstInStockColorIndex(product: Product): number {
  const colors = product.colors || [];
  if (colors.length === 0) return 0;
  const idx = colors.findIndex((c) => getActiveVariantStock(product, c) > 0);
  return idx >= 0 ? idx : 0;
}

export function getDeliveryFees(settings: StoreSettings): {
  insideDhaka: number;
  outsideDhaka: number;
} {
  const inside =
    typeof settings.deliveryFeeInsideDhaka === 'number' && settings.deliveryFeeInsideDhaka >= 0
      ? settings.deliveryFeeInsideDhaka
      : Math.max(0, settings.deliveryFee || 0);
  const outside =
    typeof settings.deliveryFeeOutsideDhaka === 'number' && settings.deliveryFeeOutsideDhaka >= 0
      ? settings.deliveryFeeOutsideDhaka
      : 130;
  return { insideDhaka: inside, outsideDhaka: outside };
}

export function getDeliveryFeeForZone(
  settings: StoreSettings,
  zone: DeliveryZone,
  subtotal: number
): number {
  if (settings.freeDeliveryThreshold > 0 && subtotal >= settings.freeDeliveryThreshold) {
    return 0;
  }
  const fees = getDeliveryFees(settings);
  return zone === 'outside_dhaka' ? fees.outsideDhaka : fees.insideDhaka;
}

export function buildProductShareUrl(productId: string): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('product', productId);
    url.hash = '';
    return url.toString();
  } catch {
    return `?product=${encodeURIComponent(productId)}`;
  }
}

export async function compressReviewPhoto(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const attempts = [
        { maxDim: 480, quality: 0.65 },
        { maxDim: 400, quality: 0.56 },
        { maxDim: 320, quality: 0.48 },
      ];
      for (const { maxDim, quality } of attempts) {
        let w = img.naturalWidth || img.width || 400;
        let h = img.naturalHeight || img.height || 400;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.max(1, Math.round((h * maxDim) / w));
            w = maxDim;
          } else {
            w = Math.max(1, Math.round((w * maxDim) / h));
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/jpeg', quality);
        if (out.length <= 118000 && out.startsWith('data:image/jpeg;base64,')) {
          resolve(out);
          return;
        }
      }
      reject(new Error('ছবিটি অনেক বড়। অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।'));
    };
    img.onerror = () => reject(new Error('সঠিক ছবি ফরম্যাট (JPG/PNG/WEBP) নির্বাচন করুন।'));
    img.src = rawDataUrl;
  });
}

// LocalStorage helpers for guest tracking history, wishlist & recently viewed
const KEY_WISHLIST = 'gb_wishlist_ids';
const KEY_RECENT_VIEWED = 'gb_recently_viewed_ids';
const KEY_RECENT_ORDERS = 'gb_recent_guest_orders';

export interface SavedGuestOrderRef {
  orderNumber: string;
  phone: string;
  createdAtMs: number;
}

export function loadStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function loadWishlistIds(): string[] {
  return loadStringList(KEY_WISHLIST);
}

export function saveWishlistIds(ids: string[]): void {
  try {
    localStorage.setItem(KEY_WISHLIST, JSON.stringify(ids.slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

export function loadRecentlyViewedIds(): string[] {
  return loadStringList(KEY_RECENT_VIEWED);
}

export function saveRecentlyViewedIds(ids: string[]): void {
  try {
    localStorage.setItem(KEY_RECENT_VIEWED, JSON.stringify(ids.slice(0, 8)));
  } catch {
    // ignore storage errors
  }
}

export function loadRecentGuestOrders(): SavedGuestOrderRef[] {
  try {
    const raw = localStorage.getItem(KEY_RECENT_ORDERS);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is SavedGuestOrderRef =>
          Boolean(
            x &&
              typeof x === 'object' &&
              typeof (x as SavedGuestOrderRef).orderNumber === 'string' &&
              typeof (x as SavedGuestOrderRef).phone === 'string'
          )
      )
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function saveRecentGuestOrder(orderNumber: string, phone: string): SavedGuestOrderRef[] {
  const existing = loadRecentGuestOrders().filter(
    (o) => !(o.orderNumber === orderNumber && o.phone === phone)
  );
  const next = [{ orderNumber, phone, createdAtMs: Date.now() }, ...existing].slice(0, 8);
  try {
    localStorage.setItem(KEY_RECENT_ORDERS, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}
