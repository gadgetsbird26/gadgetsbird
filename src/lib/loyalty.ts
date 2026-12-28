import { StoreSettings } from '../types';

export interface LoyaltyRates {
  cashbackPercent: number;
  minCashback: number;
  takaPerPoint: number;
  pointValueTaka: number;
}

export function getLoyaltyRates(settings: StoreSettings): LoyaltyRates {
  const rawPercent =
    typeof settings.loyaltyCashbackPercent === 'number' &&
    Number.isFinite(settings.loyaltyCashbackPercent)
      ? settings.loyaltyCashbackPercent
      : 2;
  const rawMin =
    typeof settings.loyaltyMinCashback === 'number' &&
    Number.isFinite(settings.loyaltyMinCashback)
      ? settings.loyaltyMinCashback
      : 10;
  const rawTakaPerPoint =
    typeof settings.loyaltyTakaPerPoint === 'number' &&
    Number.isFinite(settings.loyaltyTakaPerPoint)
      ? settings.loyaltyTakaPerPoint
      : 100;
  const rawPointValue =
    typeof settings.loyaltyPointValueTaka === 'number' &&
    Number.isFinite(settings.loyaltyPointValueTaka)
      ? settings.loyaltyPointValueTaka
      : 1;

  return {
    cashbackPercent: Math.min(50, Math.max(0, rawPercent)),
    minCashback: Math.min(10000, Math.max(0, rawMin)),
    takaPerPoint: Math.min(100000, Math.max(1, Math.round(rawTakaPerPoint))),
    pointValueTaka: Math.min(10000, Math.max(0, rawPointValue)),
  };
}

export function calculateOrderCashback(
  orderTotal: number,
  settings: StoreSettings
): number {
  const { cashbackPercent, minCashback } = getLoyaltyRates(settings);
  const safeTotal = Math.max(0, Number(orderTotal) || 0);
  if (safeTotal <= 0) return 0;
  if (cashbackPercent === 0 && minCashback === 0) return 0;
  const computedCash =
    cashbackPercent > 0 ? Math.round((safeTotal * cashbackPercent) / 100) : 0;
  return Math.max(Math.round(minCashback), computedCash);
}

export function calculateProductCashback(
  price: number,
  settings: StoreSettings
): number {
  const { cashbackPercent } = getLoyaltyRates(settings);
  const safePrice = Math.max(0, Number(price) || 0);
  if (safePrice <= 0 || cashbackPercent <= 0) return 0;
  return Math.round((safePrice * cashbackPercent) / 100);
}

export function calculateOrderLoyaltyReward(
  orderTotal: number,
  settings: StoreSettings
): { cashReward: number; pointsEarned: number } {
  const cashReward = calculateOrderCashback(orderTotal, settings);
  return { cashReward, pointsEarned: 0 };
}

export function calculatePointsValueTaka(
  _points: number,
  _settings: StoreSettings
): number {
  return 0;
}
