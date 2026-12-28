import { ResellerOrder } from '../types';

export interface OrderRiskSummary {
  level: 'low' | 'medium' | 'high';
  label: string;
  reasons: string[];
  isDuplicate24h: boolean;
  totalOrders: number;
  cancelledCount: number;
  deliveredCount: number;
}

function normalizePhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const d = Date.parse(ts);
    return Number.isNaN(d) ? 0 : d;
  }
  if (typeof ts === 'object' && ts !== null) {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export function computeResellerOrderRisk(
  order: ResellerOrder,
  allResellerOrders: ResellerOrder[]
): OrderRiskSummary {
  const phoneKey = normalizePhone(order.customerPhone);
  const currentMs = toMs(order.createdAt);

  const samePhoneOrders = phoneKey
    ? allResellerOrders.filter((o) => normalizePhone(o.customerPhone) === phoneKey)
    : [order];

  const cancelledCount = samePhoneOrders.filter((o) => o.orderStatus === 'cancelled').length;
  const deliveredCount = samePhoneOrders.filter((o) => o.orderStatus === 'delivered').length;
  const isDuplicate24h = samePhoneOrders.some((o) => {
    if (o.id === order.id) return false;
    const otherMs = toMs(o.createdAt);
    if (!currentMs || !otherMs) return true;
    return Math.abs(currentMs - otherMs) <= 24 * 60 * 60 * 1000;
  });

  let score = 0;
  const reasons: string[] = [];

  if (isDuplicate24h) {
    score += 25;
    reasons.push('২৪ ঘণ্টায় একই নম্বরে একাধিক অর্ডার');
  }
  if (cancelledCount >= 2) {
    score += 45;
    reasons.push(`${cancelledCount}টি পূর্বের অর্ডার বাতিল`);
  } else if (cancelledCount === 1 && deliveredCount === 0) {
    score += 20;
    reasons.push('আগের ১টি অর্ডার বাতিল');
  }
  if ((order.shippingAddress || '').trim().length < 10) {
    score += 20;
    reasons.push('সংক্ষিপ্ত/অসম্পূর্ণ ঠিকানা');
  }
  const rawDigits = (order.customerPhone || '').replace(/\D/g, '');
  if (rawDigits.length < 10 || /^(\d)\1{5,}$/.test(rawDigits)) {
    score += 35;
    reasons.push('সন্দেহজনক ফোন নম্বর');
  }
  if ((order.courierCodAmount ?? order.customerTotal) >= 5000 && deliveredCount === 0) {
    score += 15;
    reasons.push('প্রথম বড় COD অর্ডার');
  }

  const level: 'low' | 'medium' | 'high' =
    score >= 45 ? 'high' : score >= 20 ? 'medium' : 'low';
  const label =
    level === 'high'
      ? 'উচ্চ ঝুঁকি'
      : isDuplicate24h
        ? 'ডুপ্লিকেট!'
        : level === 'medium'
          ? 'সতর্কতা'
          : 'নিরাপদ';

  return {
    level,
    label,
    reasons,
    isDuplicate24h,
    totalOrders: samePhoneOrders.length,
    cancelledCount,
    deliveredCount,
  };
}
