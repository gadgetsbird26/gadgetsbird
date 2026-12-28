import { Product, StoreSettings } from '../types';
import { formatMoney } from './media';
import { getEffectiveProductPrice } from './commerce';

export interface LocalFastPathResult {
  reply: string;
  actions: Array<{ type: 'open_cart' | 'open_account' | 'open_product'; productId?: string }>;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tryInstantLocalAnswer(
  rawMessage: string,
  products: Product[],
  settings: StoreSettings,
  cartCount: number,
  isSignedIn: boolean
): LocalFastPathResult | null {
  const q = normalize(rawMessage);
  if (!q || q.length > 90) return null;

  // Never hijack bargaining, order confirmation, comparisons, or multi-step requests
  const complexHints = [
    'bargain', 'baragin', 'kom', 'কমান', 'কমাও', 'দরদাম', 'discount', 'ডিসকাউন্ট',
    'compare', 'তুলনা', 'পার্থক্য', 'bhalo', 'কোনটা ভালো', 'order kor', 'অর্ডার কর',
    'confirm', 'কনফার্ম', 'add to cart', 'ব্যাগে যোগ', 'কার্টে যোগ', 'কিনে দাও',
    'remove', 'বাদ দাও', 'delete', 'ডিলিট', 'change', 'বদলাও',
  ];
  if (complexHints.some((h) => q.includes(h))) return null;

  const cur = settings.currencySymbol || '৳';
  const insideFee = settings.deliveryFeeInsideDhaka ?? settings.deliveryFee ?? 70;
  const outsideFee = settings.deliveryFeeOutsideDhaka ?? 130;

  // 1. Delivery fee inquiry
  if (
    /(delivery|ডেলিভারি|shipping|শিপিং|courier|কুরিয়ার)/.test(q) &&
    /(charge|fee|cost|চার্জ|ফি|কত|koto|free|ফ্রি|dhaka|ঢাকা|outside|বাইরে|inside|ভিতরে)/.test(q)
  ) {
    const freeLine =
      settings.freeDeliveryThreshold > 0
        ? ` আর ${formatMoney(settings.freeDeliveryThreshold, cur)} বা তার বেশি অর্ডারে ডেলিভারি সম্পূর্ণ ফ্রি!`
        : '';
    return {
      reply: `ঢাকার ভিতরে ডেলিভারি চার্জ ${formatMoney(insideFee, cur)} এবং ঢাকার বাইরে ${formatMoney(outsideFee, cur)}।${freeLine}`,
      actions: [],
    };
  }

  // 2. Contact / Helpline inquiry
  if (
    /(phone|number|contact|helpline|hotline|whatsapp|address|location|ফোন|নাম্বার|নম্বর|যোগাযোগ|হেল্পলাইন|ঠিকানা|হোয়াটসঅ্যাপ|ইমেইল|email)/.test(q)
  ) {
    const phone = settings.contactPhone || '';
    const email = settings.contactEmail || '';
    if (phone || email) {
      const parts = [
        phone ? `হেল্পলাইন: ${phone}` : '',
        email ? `ইমেইল: ${email}` : '',
      ].filter(Boolean);
      return {
        reply: `${settings.storeName}-এর যোগাযোগের তথ্য — ${parts.join('। ')}।`,
        actions: [],
      };
    }
  }

  // 3. Cart / Bag open
  if (/^(cart|bag|my cart|open cart|কার্ট|ব্যাগ|আমার ব্যাগ|কার্ট খোলো|ব্যাগ দেখাও)$/.test(q)) {
    return {
      reply:
        cartCount > 0
          ? `আপনার ব্যাগে ${cartCount}টি পণ্য রয়েছে, আমি ব্যাগ খুলে দিয়েছি।`
          : 'আপনার ব্যাগ এখন খালি। আমি ব্যাগটি খুলে দিয়েছি।',
      actions: [{ type: 'open_cart' }],
    };
  }

  // 4. Order tracking / account
  if (/(my order|track|tracking|অর্ডার কোথায়|অর্ডার ট্র্যাক|অর্ডার স্ট্যাটাস|আমার অর্ডার)/.test(q)) {
    return {
      reply: isSignedIn
        ? 'আপনার অর্ডার স্ট্যাটাস দেখতে অ্যাকাউন্ট প্যানেল খুলে দিয়েছি।'
        : 'আপনার অর্ডার দেখতে আগে লগইন করুন। আমি অ্যাকাউন্ট প্যানেল খুলে দিয়েছি।',
      actions: [{ type: 'open_account' }],
    };
  }

  // 5. Fast product price / stock lookup
  const asksPrice = /(dam|price|koto|দাম|কত|মূল্য|rate|রেট)/.test(q);
  const asksStock = /(stock|available|ase|ache|আছে|স্টক)/.test(q);
  if (asksPrice || asksStock) {
    const stopWords = new Set([
      'dam', 'price', 'koto', 'দাম', 'কত', 'মূল্য', 'rate', 'রেট', 'stock', 'available',
      'ase', 'ache', 'আছে', 'স্টক', 'ei', 'eta', 'eita', 'এই', 'এটা', 'er', 'এর', 'ta', 'টি',
      'ki', 'কি', 'ভাই', 'vai', 'please', 'pls', 'bolen', 'বলেন', 'দেখান', 'jante', 'চাই',
      'taka', 'টাকা', 'ni', 'নি', 'achey', 'hoy', 'হয়', 'করে', 'kore',
    ]);
    const tokens = q.split(' ').filter((w) => w.length >= 2 && !stopWords.has(w));
    if (tokens.length > 0) {
      let best: Product | null = null;
      let bestScore = 0;
      for (const p of products) {
        if (!p.isActive) continue;
        const hay = normalize(`${p.title} ${p.brand} ${p.category}`);
        let score = 0;
        for (const tk of tokens) {
          if (hay.includes(tk)) score += tk.length >= 4 ? 3 : 2;
        }
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (best && bestScore >= 2) {
        const effInfo = getEffectiveProductPrice(best);
        const effPrice = effInfo.effectivePrice;
        const cashback = effInfo.cashbackAmount;
        const stockNote =
          best.stock <= 0 || best.status === 'out_of_stock'
            ? 'বর্তমানে স্টক শেষ।'
            : `স্টকে আছে (${best.stock} পিস)।`;
        const cbNote = cashback > 0 ? ` সাথে ${formatMoney(cashback, cur)} ওয়ালেট ক্যাশব্যাক!` : '';
        return {
          reply: `${best.title}-এর দাম ${formatMoney(effPrice, cur)}। ${stockNote}${cbNote}`,
          actions: [{ type: 'open_product', productId: best.id }],
        };
      }
    }
  }

  return null;
}
