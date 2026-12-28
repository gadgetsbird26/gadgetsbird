import { useEffect, useMemo, useState } from 'react';
import { Product } from '../types';

const TRANS_CACHE_KEY = 'gb_bn_trans_v1';

const CATEGORY_BN_MAP: Record<string, string> = {
  gadgets: 'গ্যাজেটস',
  'gadget': 'গ্যাজেটস',
  'smart watch': 'স্মার্ট ওয়াচ',
  smartwatch: 'স্মার্ট ওয়াচ',
  smartwatches: 'স্মার্ট ওয়াচ',
  watch: 'ঘড়ি',
  watches: 'ঘড়ি',
  audio: 'অডিও',
  earbuds: 'ইয়ারবাডস',
  headphone: 'হেডফোন',
  headphones: 'হেডফোন',
  speaker: 'স্পিকার',
  speakers: 'স্পিকার',
  'mobile accessories': 'মোবাইল এক্সেসরিজ',
  accessories: 'এক্সেসরিজ',
  'home decoration': 'হোম ডেকোরেশন',
  'home decor': 'হোম ডেকোর',
  'home & kitchen': 'হোম ও কিচেন',
  'home appliances': 'হোম অ্যাপ্লায়েন্স',
  kitchen: 'কিচেন',
  'gamer special': 'গেমার স্পেশাল',
  gaming: 'গেমিং',
  'power bank': 'পাওয়ার ব্যাংক',
  powerbank: 'পাওয়ার ব্যাংক',
  charger: 'চার্জার',
  'charger & cable': 'চার্জার ও ক্যাবল',
  cable: 'ক্যাবল',
  cables: 'ক্যাবল',
  lighting: 'লাইটিং',
  lights: 'লাইটস',
  lamp: 'ল্যাম্প',
  fan: 'ফ্যান',
  'mini fan': 'মিনি ফ্যান',
  beauty: 'বিউটি ও কেয়ার',
  'personal care': 'পার্সোনাল কেয়ার',
  fashion: 'ফ্যাশন',
  bag: 'ব্যাগ',
  bags: 'ব্যাগ',
  sunglasses: 'সানগ্লাস',
  glasses: 'গ্লাস',
  camera: 'ক্যামেরা',
  electronics: 'ইলেকট্রনিক্স',
  computer: 'কম্পিউটার',
  laptop: 'ল্যাপটপ',
  office: 'অফিস',
  travel: 'ট্রাভেল',
  car: 'গাড়ির এক্সেসরিজ',
  'car accessories': 'গাড়ির এক্সেসরিজ',
  fitness: 'ফিটনেস',
  health: 'হেলথ',
  kids: 'বাচ্চাদের পণ্য',
  toys: 'খেলনা',
  tools: 'টুলস',
  security: 'সিকিউরিটি',
  router: 'রাউটার',
  networking: 'নেটওয়ার্কিং',
  other: 'অন্যান্য',
  others: 'অন্যান্য',
  all: 'সকল পণ্য',
};

const COLOR_BN_MAP: Record<string, string> = {
  black: 'কালো',
  'matte black': 'ম্যাট ব্ল্যাক (কালো)',
  'jet black': 'গাঢ় কালো',
  white: 'সাদা',
  red: 'লাল',
  blue: 'নীল',
  'navy blue': 'নেভি ব্লু',
  'sky blue': 'আকাশি নীল',
  'dark blue': 'গাঢ় নীল',
  green: 'সবুজ',
  'dark green': 'গাঢ় সবুজ',
  'army green': 'আর্মি সবুজ',
  yellow: 'হলুদ',
  gold: 'সোনালি',
  golden: 'সোনালি',
  'rose gold': 'রোজ গোল্ড',
  silver: 'রুপালি',
  grey: 'ছাই',
  gray: 'ছাই',
  'dark grey': 'গাঢ় ছাই',
  'dark gray': 'গাঢ় ছাই',
  'space gray': 'স্পেস গ্রে',
  'space grey': 'স্পেস গ্রে',
  pink: 'গোলাপি',
  purple: 'বেগুনি',
  violet: 'বেগুনি',
  orange: 'কমলা',
  brown: 'বাদামি',
  teal: 'টিল',
  cyan: 'সায়ান',
  transparent: 'স্বচ্ছ',
  clear: 'স্বচ্ছ',
  multicolor: 'বহুরঙা',
  multi: 'বহুরঙা',
};

export function hasMostlyLatin(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  const bnMatches = trimmed.match(/[\u0980-\u09FF]/g);
  const enMatches = trimmed.match(/[A-Za-z]/g);
  const bnCount = bnMatches ? bnMatches.length : 0;
  const enCount = enMatches ? enMatches.length : 0;
  if (enCount < 2) return false;
  return bnCount === 0 || enCount > bnCount * 1.5;
}

export function localizeCategory(category: string, lang: 'bn' | 'en'): string {
  const trimmed = (category || '').trim();
  if (!trimmed || lang === 'en') return trimmed;
  const mapped = CATEGORY_BN_MAP[trimmed.toLowerCase()];
  return mapped || trimmed;
}

export function localizeColorName(colorName: string, lang: 'bn' | 'en'): string {
  const trimmed = (colorName || '').trim();
  if (!trimmed || lang === 'en') return trimmed;
  const mapped = COLOR_BN_MAP[trimmed.toLowerCase()];
  return mapped || trimmed;
}

let memoryCache: Record<string, string> | null = null;
let cacheWriteTimer: number | null = null;
const pendingKeys = new Set<string>();
const failedKeys = new Set<string>();
let batchTimer: number | null = null;
const queuedItems = new Map<string, string>();
const listeners = new Set<() => void>();

function loadCache(): Record<string, string> {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(TRANS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        memoryCache = parsed as Record<string, string>;
        return memoryCache;
      }
    }
  } catch {
    // ignore storage errors
  }
  memoryCache = {};
  return memoryCache;
}

function scheduleSaveCache() {
  if (typeof window === 'undefined' || cacheWriteTimer !== null) return;
  cacheWriteTimer = window.setTimeout(() => {
    cacheWriteTimer = null;
    try {
      const cache = loadCache();
      const entries = Object.entries(cache);
      const trimmed = entries.length > 600 ? Object.fromEntries(entries.slice(-600)) : cache;
      memoryCache = trimmed;
      localStorage.setItem(TRANS_CACHE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore quota errors
    }
  }, 600);
}

function hashTextKey(text: string): string {
  const clean = text.trim();
  let h = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `t_${(h >>> 0).toString(36)}_${clean.length}`;
}

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

async function flushTranslationQueue() {
  if (queuedItems.size === 0) return;
  const batch = Array.from(queuedItems.entries()).slice(0, 24);
  for (const [k] of batch) {
    queuedItems.delete(k);
    pendingKeys.add(k);
  }

  try {
    const res = await fetch('/api/translate-bn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: batch.map(([key, text]) => ({ key, text })),
      }),
    });
    if (!res.ok) {
      batch.forEach(([k]) => failedKeys.add(k));
      return;
    }
    const data = (await res.json()) as { translations?: Record<string, string> };
    const translations = data?.translations || {};
    const cache = loadCache();
    let changed = false;
    for (const [key, original] of batch) {
      const translated = typeof translations[key] === 'string' ? translations[key].trim() : '';
      if (translated && translated !== original) {
        cache[key] = translated;
        changed = true;
      } else if (translated) {
        cache[key] = translated;
        changed = true;
      } else {
        failedKeys.add(key);
      }
    }
    if (changed) {
      scheduleSaveCache();
      notifyListeners();
    }
  } catch {
    batch.forEach(([k]) => failedKeys.add(k));
  } finally {
    batch.forEach(([k]) => pendingKeys.delete(k));
    if (queuedItems.size > 0 && typeof window !== 'undefined') {
      batchTimer = window.setTimeout(() => {
        batchTimer = null;
        void flushTranslationQueue();
      }, 150);
    }
  }
}

export function enqueueBanglaTranslation(text?: string | null): string {
  const clean = (text || '').trim();
  if (!clean || !hasMostlyLatin(clean)) return clean;
  const cache = loadCache();
  const key = hashTextKey(clean);
  if (cache[key]) return cache[key];
  if (!pendingKeys.has(key) && !failedKeys.has(key) && !queuedItems.has(key)) {
    queuedItems.set(key, clean.slice(0, 1200));
    if (typeof window !== 'undefined' && batchTimer === null) {
      batchTimer = window.setTimeout(() => {
        batchTimer = null;
        void flushTranslationQueue();
      }, 120);
    }
  }
  return clean;
}

export function getCachedBanglaTranslation(text?: string | null): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  if (!hasMostlyLatin(clean)) return clean;
  const cache = loadCache();
  return cache[hashTextKey(clean)] || clean;
}

export function localizeProductSync(product: Product, lang: 'bn' | 'en'): Product {
  if (lang === 'en') return product;
  const title = product.titleBn?.trim() || getCachedBanglaTranslation(product.title);
  const description =
    product.descriptionBn?.trim() || getCachedBanglaTranslation(product.description);
  const category = localizeCategory(product.category, 'bn');
  const warrantyText = product.warrantyText
    ? getCachedBanglaTranslation(product.warrantyText)
    : undefined;
  const bundleLabel = product.bundleLabel
    ? getCachedBanglaTranslation(product.bundleLabel)
    : undefined;

  return {
    ...product,
    title,
    description,
    category,
    ...(warrantyText ? { warrantyText } : {}),
    ...(bundleLabel ? { bundleLabel } : {}),
  };
}

/**
 * React hook that triggers fast batched Bangla translations for visible products
 * when lang === 'bn' and re-renders automatically as cached translations arrive.
 */
export function useLocalizedProducts(products: Product[], lang: 'bn' | 'en'): Product[] {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (lang !== 'bn') return;
    const onUpdate = () => setVersion((v) => v + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, [lang]);

  useEffect(() => {
    if (lang !== 'bn' || products.length === 0) return;
    // Queue titles/categories/warranties for catalog items first (limit burst to keep super snappy)
    const slice = products.slice(0, 40);
    for (const p of slice) {
      if (!p.titleBn?.trim() && hasMostlyLatin(p.title)) {
        enqueueBanglaTranslation(p.title);
      }
      if (p.category && !CATEGORY_BN_MAP[p.category.trim().toLowerCase()] && hasMostlyLatin(p.category)) {
        enqueueBanglaTranslation(p.category);
      }
      if (p.bundleLabel && hasMostlyLatin(p.bundleLabel)) {
        enqueueBanglaTranslation(p.bundleLabel);
      }
      if (p.warrantyText && hasMostlyLatin(p.warrantyText)) {
        enqueueBanglaTranslation(p.warrantyText);
      }
    }
  }, [products, lang]);

  return useMemo(() => {
    void version;
    if (lang !== 'bn') return products;
    return products.map((p) => {
      const catMapped = CATEGORY_BN_MAP[(p.category || '').trim().toLowerCase()];
      return {
        ...p,
        title: p.titleBn?.trim() || getCachedBanglaTranslation(p.title),
        description: p.descriptionBn?.trim() || getCachedBanglaTranslation(p.description),
        category: catMapped || getCachedBanglaTranslation(p.category),
        ...(p.warrantyText ? { warrantyText: getCachedBanglaTranslation(p.warrantyText) } : {}),
        ...(p.bundleLabel ? { bundleLabel: getCachedBanglaTranslation(p.bundleLabel) } : {}),
      };
    });
  }, [products, lang, version]);
}

/**
 * React hook for a single product detail view: translates title, description,
 * category, warrantyText, and bundleLabel into natural Bangla immediately when lang === 'bn'.
 */
export function useLocalizedProduct(product: Product | null, lang: 'bn' | 'en'): Product | null {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (lang !== 'bn' || !product) return;
    const onUpdate = () => setVersion((v) => v + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, [lang, product]);

  useEffect(() => {
    if (lang !== 'bn' || !product) return;
    if (!product.titleBn?.trim() && hasMostlyLatin(product.title)) {
      enqueueBanglaTranslation(product.title);
    }
    if (!product.descriptionBn?.trim() && hasMostlyLatin(product.description)) {
      enqueueBanglaTranslation(product.description);
    }
    if (
      product.category &&
      !CATEGORY_BN_MAP[product.category.trim().toLowerCase()] &&
      hasMostlyLatin(product.category)
    ) {
      enqueueBanglaTranslation(product.category);
    }
    if (product.warrantyText && hasMostlyLatin(product.warrantyText)) {
      enqueueBanglaTranslation(product.warrantyText);
    }
    if (product.bundleLabel && hasMostlyLatin(product.bundleLabel)) {
      enqueueBanglaTranslation(product.bundleLabel);
    }
  }, [product, lang]);

  return useMemo(() => {
    void version;
    if (!product || lang !== 'bn') return product;
    const catMapped = CATEGORY_BN_MAP[(product.category || '').trim().toLowerCase()];
    return {
      ...product,
      title: product.titleBn?.trim() || getCachedBanglaTranslation(product.title),
      description:
        product.descriptionBn?.trim() || getCachedBanglaTranslation(product.description),
      category: catMapped || getCachedBanglaTranslation(product.category),
      ...(product.warrantyText
        ? { warrantyText: getCachedBanglaTranslation(product.warrantyText) }
        : {}),
      ...(product.bundleLabel
        ? { bundleLabel: getCachedBanglaTranslation(product.bundleLabel) }
        : {}),
    };
  }, [product, lang, version]);
}
