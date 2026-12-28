import { ResellerPackageTier, StoreSettings } from '../types';

export interface PackageTierSpec {
  id: ResellerPackageTier;
  name: string;
  badgeBn: string;
  badgeEn: string;
  subtitleBn: string;
  subtitleEn: string;
  price: number;
  compareAtPrice?: number;
  days: number;
  discountBadge?: string;
  gradientCls: string;
  badgePillCls: string;
  btnCls: string;
  perksBn: string[];
  perksEn: string[];
}

export const DEFAULT_RESELLER_PACKAGE_TIERS: PackageTierSpec[] = [
  {
    id: 'starting',
    name: 'Starting Package',
    badgeBn: '★ Starting Package',
    badgeEn: '★ Starting Package',
    subtitleBn: 'নতুন রিসেলারদের জন্য নির্বাচিত প্রোডাক্ট দিয়ে সহজে ব্যবসা শুরু করার সেরা প্যাকেজ।',
    subtitleEn: 'Best for beginners who want to start reselling with selected products.',
    price: 699,
    days: 180,
    gradientCls: 'bg-gradient-to-b from-[#1D4ED8] to-[#1E3A8A] text-white',
    badgePillCls: 'bg-sky-200 text-sky-950',
    btnCls: 'bg-white/15 hover:bg-white/25 text-white border border-white/30',
    perksBn: [
      '৯৫% পণ্যের অ্যাক্সেস',
      'প্রতিটি পণ্যে হোলসেল প্রাইস',
      'প্রতিটি পণ্যের ছবি ও ভিডিওসহ মিডিয়া লাইব্রেরি',
      'যেকোনো সময় পণ্যের ছবি ও ভিডিও ডাউনলোড',
      'কুরিয়ার ডিসপ্যাচ ও ট্র্যাকিং',
    ],
    perksEn: [
      '95% Product Catalog Access',
      'Wholesale Price on Every Product',
      'Photo & Video Media Library',
      'Anytime Photo & Video Download',
      'Courier Dispatch & Live Tracking',
    ],
  },
  {
    id: 'full_access',
    name: 'Full Access',
    badgeBn: '★ Most Popular',
    badgeEn: '★ Most Popular',
    subtitleBn: 'সিরিয়াস রিসেলারদের জন্য সব প্রোডাক্ট ও মার্কেটিং ম্যাটেরিয়ালের সম্পূর্ণ অ্যাক্সেস।',
    subtitleEn: 'Best for serious resellers who want access to all available products and marketing materials.',
    price: 1599,
    compareAtPrice: 1999,
    days: 270,
    discountBadge: '20% upgrade discount',
    gradientCls: 'bg-gradient-to-b from-[#6D28D9] to-[#4C1D95] text-white',
    badgePillCls: 'bg-amber-300 text-amber-950',
    btnCls: 'bg-white text-[#5B21B6] hover:bg-indigo-50',
    perksBn: [
      '১০০% পণ্যের অ্যাক্সেস',
      'প্রতিটি পণ্যে হোলসেল প্রাইস',
      'প্রতিটি পণ্যের ছবি ও ভিডিওসহ মিডিয়া লাইব্রেরি',
      'যেকোনো সময় পণ্যের ছবি ও ভিডিও ডাউনলোড',
      'কুরিয়ার ডিসপ্যাচ ও ট্র্যাকিং',
    ],
    perksEn: [
      '100% Product Catalog Access',
      'Wholesale Price on Every Product',
      'Full Photo & Video Media Library',
      'Anytime Photo & Video Download',
      'Courier Dispatch & Live Tracking',
    ],
  },
  {
    id: 'business_launch',
    name: 'Business Launch Package',
    badgeBn: '★ Start Business Today',
    badgeEn: '★ Start Business Today',
    subtitleBn: 'ব্র্যান্ডিং, ফেসবুক অ্যাড এবং প্রতি সপ্তাহে নতুন প্রোমো ভিডিওসহ ফুল বিজনেস লঞ্চ সেটআপ।',
    subtitleEn: 'Everything you need to launch: branding, ads and fresh promo videos every week.',
    price: 7880,
    compareAtPrice: 9850,
    days: 585,
    discountBadge: '20% upgrade discount',
    gradientCls: 'bg-gradient-to-b from-[#047857] to-[#064E3B] text-white',
    badgePillCls: 'bg-emerald-300 text-emerald-950',
    btnCls: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300',
    perksBn: [
      'প্রতিটি পণ্যে হোলসেল প্রাইস',
      '১০০% পণ্যের অ্যাক্সেস',
      '$7 এর ফ্রি ফেসবুক অ্যাড রান',
      'আপনার পেজের জন্য প্রফেশনাল লোগো, কভার ফটো ডিজাইন',
      'কুরিয়ার ডিসপ্যাচ ও ট্র্যাকিং',
    ],
    perksEn: [
      'Wholesale Price on Every Product',
      '100% Product Catalog Access',
      '$7 Free Facebook Ad Campaign',
      'Pro Logo & Cover Photo Design for Your Page',
      'Courier Dispatch & Tracking',
    ],
  },
];

export interface EditablePackagePlan {
  id: ResellerPackageTier;
  name: string;
  badgeBn: string;
  badgeEn: string;
  subtitleBn: string;
  subtitleEn: string;
  price: number;
  compareAtPrice?: number;
  days: number;
  discountBadge?: string;
  perksBn: string[];
  perksEn: string[];
}

export function parseResellerPackages(settings?: Partial<StoreSettings> | null): PackageTierSpec[] {
  const raw = settings?.resellerPackagePlansJson;
  if (!raw || typeof raw !== 'string') {
    return DEFAULT_RESELLER_PACKAGE_TIERS;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_RESELLER_PACKAGE_TIERS;
    const byId = new Map<string, Partial<EditablePackagePlan>>();
    for (const entry of parsed) {
      if (entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string') {
        byId.set((entry as { id: string }).id, entry as Partial<EditablePackagePlan>);
      }
    }
    return DEFAULT_RESELLER_PACKAGE_TIERS.map((def) => {
      const ov = byId.get(def.id);
      if (!ov) return def;
      const price =
        typeof ov.price === 'number' && Number.isFinite(ov.price) && ov.price >= 0
          ? ov.price
          : def.price;
      const compareAtPrice =
        typeof ov.compareAtPrice === 'number' && Number.isFinite(ov.compareAtPrice) && ov.compareAtPrice > 0
          ? ov.compareAtPrice
          : undefined;
      const days =
        typeof ov.days === 'number' && Number.isFinite(ov.days) && ov.days >= 1
          ? Math.round(ov.days)
          : def.days;
      return {
        ...def,
        name: typeof ov.name === 'string' && ov.name.trim() ? ov.name.trim().slice(0, 80) : def.name,
        badgeBn: typeof ov.badgeBn === 'string' && ov.badgeBn.trim() ? ov.badgeBn.trim().slice(0, 60) : def.badgeBn,
        badgeEn: typeof ov.badgeEn === 'string' && ov.badgeEn.trim() ? ov.badgeEn.trim().slice(0, 60) : def.badgeEn,
        subtitleBn: typeof ov.subtitleBn === 'string' ? ov.subtitleBn.trim().slice(0, 240) : def.subtitleBn,
        subtitleEn: typeof ov.subtitleEn === 'string' ? ov.subtitleEn.trim().slice(0, 240) : def.subtitleEn,
        price,
        ...(compareAtPrice ? { compareAtPrice } : { compareAtPrice: undefined }),
        days,
        discountBadge: typeof ov.discountBadge === 'string' ? ov.discountBadge.trim().slice(0, 60) : '',
        perksBn: Array.isArray(ov.perksBn)
          ? ov.perksBn.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20)
          : def.perksBn,
        perksEn: Array.isArray(ov.perksEn)
          ? ov.perksEn.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20)
          : def.perksEn,
      };
    });
  } catch {
    return DEFAULT_RESELLER_PACKAGE_TIERS;
  }
}

export function serializeResellerPackages(tiers: PackageTierSpec[]): string {
  const payload: EditablePackagePlan[] = tiers.map((t) => ({
    id: t.id,
    name: t.name.trim().slice(0, 80),
    badgeBn: t.badgeBn.trim().slice(0, 60),
    badgeEn: t.badgeEn.trim().slice(0, 60),
    subtitleBn: t.subtitleBn.trim().slice(0, 240),
    subtitleEn: t.subtitleEn.trim().slice(0, 240),
    price: Math.max(0, Number(t.price) || 0),
    ...(t.compareAtPrice && t.compareAtPrice > 0 ? { compareAtPrice: Number(t.compareAtPrice) } : {}),
    days: Math.max(1, Math.round(Number(t.days) || 180)),
    ...(t.discountBadge?.trim() ? { discountBadge: t.discountBadge.trim().slice(0, 60) } : {}),
    perksBn: t.perksBn.map((x) => x.trim()).filter(Boolean).slice(0, 20),
    perksEn: t.perksEn.map((x) => x.trim()).filter(Boolean).slice(0, 20),
  }));
  return JSON.stringify(payload);
}
