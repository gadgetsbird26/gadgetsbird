import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  CartItem,
  Coupon,
  DeliveryZone,
  MobilePaymentProvider,
  PaymentMethod,
  StoreSettings,
  UserProfile,
} from '../types';
import { formatMoney, getPrimaryProductImage } from '../lib/media';
import {
  getActiveVariantStock,
  getDeliveryFeeForZone,
  getDeliveryFees,
  getEffectiveProductPrice,
} from '../lib/commerce';
import { localizeColorName, localizeProductSync } from '../lib/i18n';
import {
  BD_LOCATIONS,
  DHAKA_CITY_KEY,
  resolveDeliveryZoneForLocation,
} from '../lib/bdLocations';
import { ProductMediaArtwork } from './ProductMediaArtwork';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  bargainPrices?: Record<string, number>;
  settings: StoreSettings;
  lang?: 'bn' | 'en';
  activeCoupons?: Coupon[];
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSignIn: () => Promise<void>;
  onUpdateQty: (productId: string, delta: number, selectedColor?: string) => void;
  onRemoveItem: (productId: string, selectedColor?: string) => void;
  onOpenTracking?: (orderNumber: string, phone: string) => void;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    deliveryZone: DeliveryZone;
    paymentMethod: PaymentMethod;
    mobilePaymentProvider?: MobilePaymentProvider;
    senderNumber?: string;
    transactionId?: string;
    couponCode?: string;
    discountAmount?: number;
    walletUsedAmount?: number;
  }) => Promise<string>;
}

const PROVIDER_META: Record<MobilePaymentProvider, { label: string; colorClass: string }> = {
  bkash: { label: 'বিকাশ', colorClass: 'border-pink-400 bg-pink-50 text-pink-800' },
  nagad: { label: 'নগদ', colorClass: 'border-orange-400 bg-orange-50 text-orange-800' },
  rocket: { label: 'রকেট', colorClass: 'border-purple-400 bg-purple-50 text-purple-800' },
};

export function CartDrawer({
  open,
  onClose,
  items,
  bargainPrices = {},
  settings,
  lang = 'bn',
  activeCoupons = [],
  userProfile,
  isSignedIn,
  onSignIn,
  onUpdateQty,
  onRemoveItem,
  onOpenTracking,
  onPlaceOrder,
}: CartDrawerProps) {
  const isEn = lang === 'en';
  const t = (bn: string, en: string) => (isEn ? en : bn);
  const providerLabel = (prov: MobilePaymentProvider) =>
    prov === 'bkash' ? t('বিকাশ', 'bKash') : prov === 'nagad' ? t('নগদ', 'Nagad') : t('রকেট', 'Rocket');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>(DHAKA_CITY_KEY);
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('inside_dhaka');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [mobileProvider, setMobileProvider] = useState<MobilePaymentProvider>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [copiedNum, setCopiedNum] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState('');
  const [useWalletCash, setUseWalletCash] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    phone: string;
  } | null>(null);

  useEffect(() => {
    if (userProfile) {
      setCustomerName((prev) => prev || userProfile.displayName || '');
      setCustomerPhone((prev) => prev || userProfile.phone || '');
      setShippingAddress((prev) => prev || userProfile.address || '');
    }
  }, [userProfile]);

  if (!open) return null;

  const getLineUnitInfo = (item: CartItem) => {
    const matchedColor = item.selectedColor
      ? item.product.colors?.find((c) => c.name === item.selectedColor)
      : undefined;
    const priceInfo = getEffectiveProductPrice(item.product, matchedColor);
    const bargain = bargainPrices[item.product.id];
    const hasBargain =
      typeof bargain === 'number' && bargain > 0 && bargain < priceInfo.effectivePrice;
    const unitPrice = hasBargain ? bargain : priceInfo.effectivePrice;
    return {
      unitPrice,
      basePrice: priceInfo.originalPrice,
      cashbackAmount: priceInfo.cashbackAmount,
      hasBargain,
      isFlashSale: priceInfo.isFlashSale && !hasBargain,
      matchedColor,
    };
  };

  const originalSubtotal = items.reduce((sum, item) => {
    const { basePrice } = getLineUnitInfo(item);
    return sum + basePrice * item.quantity;
  }, 0);
  const effectiveSubtotal = items.reduce((sum, item) => {
    const { unitPrice } = getLineUnitInfo(item);
    return sum + unitPrice * item.quantity;
  }, 0);
  const totalProductCashback = items.reduce((sum, item) => {
    const { cashbackAmount } = getLineUnitInfo(item);
    return sum + cashbackAmount * item.quantity;
  }, 0);
  const bargainDiscount = Math.max(0, originalSubtotal - effectiveSubtotal);

  const deliveryFees = getDeliveryFees(settings);
  const qualifiesFreeDelivery =
    settings.freeDeliveryThreshold > 0 && effectiveSubtotal >= settings.freeDeliveryThreshold;
  const deliveryFee =
    items.length === 0 ? 0 : getDeliveryFeeForZone(settings, deliveryZone, effectiveSubtotal);

  let couponDiscount = 0;
  if (appliedCoupon && effectiveSubtotal >= appliedCoupon.minOrderAmount) {
    if (appliedCoupon.discountType === 'percent') {
      const rawDiscount = Math.round((effectiveSubtotal * appliedCoupon.discountValue) / 100);
      couponDiscount =
        appliedCoupon.maxDiscountAmount > 0
          ? Math.min(rawDiscount, appliedCoupon.maxDiscountAmount)
          : rawDiscount;
    } else {
      couponDiscount = appliedCoupon.discountValue;
    }
    couponDiscount = Math.min(couponDiscount, effectiveSubtotal);
  }

  const totalBeforeWallet = Math.max(0, effectiveSubtotal + deliveryFee - couponDiscount);
  const redeemableWalletMax =
    isSignedIn && userProfile && userProfile.cashBalance >= 1
      ? Math.min(Math.floor(userProfile.cashBalance), Math.floor(totalBeforeWallet))
      : 0;
  const walletUsedAmount = isSignedIn && useWalletCash ? redeemableWalletMax : 0;
  const total = Math.max(0, totalBeforeWallet - walletUsedAmount);

  const activeMerchantNumber =
    mobileProvider === 'bkash'
      ? settings.bkashNumber || ''
      : mobileProvider === 'nagad'
        ? settings.nagadNumber || ''
        : settings.rocketNumber || '';

  const handleCopyNumber = async () => {
    if (!activeMerchantNumber) return;
    try {
      await navigator.clipboard.writeText(activeMerchantNumber);
      setCopiedNum(true);
      setTimeout(() => setCopiedNum(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleApplyCoupon = () => {
    setCouponFeedback('');
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    const found = activeCoupons.find((c) => c.isActive && c.code.toUpperCase() === code);
    if (!found) {
      setAppliedCoupon(null);
      setCouponFeedback(t('কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।', 'Invalid or expired coupon code.'));
      return;
    }
    if (effectiveSubtotal < found.minOrderAmount) {
      setAppliedCoupon(null);
      setCouponFeedback(
        t(
          `এই কুপনের জন্য ন্যূনতম ${formatMoney(found.minOrderAmount, settings.currencySymbol)} অর্ডার প্রয়োজন।`,
          `Minimum order of ${formatMoney(found.minOrderAmount, settings.currencySymbol)} is required for this coupon.`
        )
      );
      return;
    }
    setAppliedCoupon(found);
    setCouponFeedback(t(`"${found.code}" কুপনটি যুক্ত হয়েছে!`, `Coupon "${found.code}" applied!`));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = shippingAddress.trim();
    if (!cleanName || cleanPhone.replace(/\D/g, '').length < 6 || cleanAddress.length < 3) {
      setErrorMsg(
        t(
          'অনুগ্রহ করে আপনার পূর্ণ নাম, সঠিক মোবাইল নম্বর এবং ডেলিভারি ঠিকানা লিখুন।',
          'Please enter your full name, valid mobile number, and delivery address.'
        )
      );
      return;
    }

    if (paymentMethod === 'mobile_banking') {
      if (senderNumber.trim().length < 6 || transactionId.trim().length < 4) {
        setErrorMsg(
          t(
            'মোবাইল ব্যাংকিং পেমেন্টের জন্য প্রেরক নম্বর ও Transaction ID (TrxID) লিখুন।',
            'Please provide sender number and Transaction ID (TrxID) for mobile banking payment.'
          )
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const fullShippingAddress =
        selectedDistrict && !cleanAddress.includes(selectedDistrict)
          ? `${cleanAddress}, ${selectedDistrict}`.slice(0, 300)
          : cleanAddress;
      const orderNum = await onPlaceOrder({
        customerName: cleanName,
        customerPhone: cleanPhone,
        shippingAddress: fullShippingAddress,
        deliveryZone,
        paymentMethod,
        ...(paymentMethod === 'mobile_banking'
          ? {
              mobilePaymentProvider: mobileProvider,
              senderNumber: senderNumber.trim().slice(0, 30),
              transactionId: transactionId.trim().toUpperCase().slice(0, 60),
            }
          : {}),
        couponCode:
          appliedCoupon && couponDiscount > 0
            ? appliedCoupon.code
            : bargainDiscount > 0
              ? 'BARGAIN'
              : '',
        discountAmount: couponDiscount,
        walletUsedAmount,
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponFeedback('');
      setSenderNumber('');
      setTransactionId('');
      setUseWalletCash(false);
      setConfirmedOrder({ orderNumber: orderNum, phone: cleanPhone });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('এই মুহূর্তে অর্ডার সম্পন্ন করা যাচ্ছে না।', 'Unable to place order right now.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1623]/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t('শপিং ব্যাগ', 'Shopping Bag')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#EADFC9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADFC9]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('পেছনে যান', 'Back')}
            </button>
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4 text-[#FF6F00]" />
              <h2 className="text-base font-semibold text-[#0B1623]">
                {t('শপিং ব্যাগ', 'Shopping Bag')} ({items.reduce((acc, i) => acc + i.quantity, 0)})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label={t('শপিং ব্যাগ বন্ধ করুন', 'Close shopping bag')}
            className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#EADFC9] text-[#475569] hover:text-[#0B1623] hover:bg-[#FBF6EB]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmedOrder ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono text-emerald-700">{t('অর্ডার নিশ্চিত হয়েছে', 'Order Confirmed')}</p>
                <h3 className="text-xl font-semibold text-[#0B1623] mt-1">
                  {t('অর্ডার', 'Order')} #{confirmedOrder.orderNumber}
                </h3>
                <p className="text-xs font-mono text-[#475569] mt-1">
                  {t('মোবাইল', 'Mobile')}: {confirmedOrder.phone}
                </p>
                <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                  {t(
                    'আপনার অর্ডারের জন্য ধন্যবাদ! অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে লগইন ছাড়াই যেকোনো সময় ডেলিভারির অবস্থা ট্র্যাক করতে পারবেন।',
                    'Thank you for your order! Track your delivery status anytime without logging in using your order number and mobile number.'
                  )}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                {onOpenTracking && (
                  <button
                    type="button"
                    onClick={() => {
                      const ref = confirmedOrder;
                      setConfirmedOrder(null);
                      onClose();
                      onOpenTracking(ref.orderNumber, ref.phone);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E65C00] transition-colors"
                  >
                    <Truck className="w-4 h-4" />
                    {t('অর্ডার ট্র্যাক করুন', 'Track Order')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4] transition-colors"
                >
                  {t('কেনাকাটা চালিয়ে যান', 'Continue Shopping')}
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-9 h-9 text-[#A799CC] mx-auto" strokeWidth={1.5} />
              <p className="text-sm font-medium text-[#0B1623]">{t('আপনার শপিং ব্যাগ এখন খালি', 'Your shopping bag is empty')}</p>
              <p className="text-xs text-[#475569] max-w-xs mx-auto">
                {t(
                  'পছন্দের অডিও গিয়ার, স্মার্টওয়াচ বা কিবোর্ড ব্যাগে যোগ করে সহজেই অর্ডার করুন।',
                  'Add your favorite audio gear, smartwatches, or accessories to the bag to order easily.'
                )}
              </p>
            </div>
          ) : (
            <>
              {/* Free Delivery Progress Bar */}
              {settings.freeDeliveryThreshold > 0 && (() => {
                const progressPct = Math.min(
                  100,
                  Math.max(0, Math.round((effectiveSubtotal / settings.freeDeliveryThreshold) * 100))
                );
                const remaining = Math.max(0, settings.freeDeliveryThreshold - effectiveSubtotal);
                return (
                  <div className={`p-3.5 rounded-xl border text-xs space-y-2 ${qualifiesFreeDelivery ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-[#FBF6EB] border-[#EADFC9] text-[#334155]'}`}>
                    <div className="flex items-center justify-between gap-2">
                      {qualifiesFreeDelivery ? (
                        <span className="font-semibold text-emerald-700">
                          {t('অভিনন্দন! এই অর্ডারে ফ্রি ডেলিভারি আনলক হয়েছে।', 'Congrats! Free delivery is unlocked on this order.')}
                        </span>
                      ) : (
                        <span>
                          {t('আরও', 'Add')}{' '}
                          <strong className="font-mono tabular-nums text-[#0B1623]">
                            {formatMoney(remaining, settings.currencySymbol)}
                          </strong>{' '}
                          {t('অর্ডার করলে ফ্রি ডেলিভারি পাবেন।', 'more to get free delivery.')}
                        </span>
                      )}
                      <span className="font-mono font-bold text-[11px] shrink-0">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/80 border border-black/5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${qualifiesFreeDelivery ? 'bg-emerald-500' : 'bg-[#FF6F00]'}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Items */}
              <div className="divide-y divide-[#EEEAF8] border-y border-[#EEEAF8]">
                {items.map((item) => {
                  const { product, quantity, selectedColor } = item;
                  const { unitPrice, basePrice, cashbackAmount, hasBargain, isFlashSale, matchedColor } =
                    getLineUnitInfo(item);
                  const displayProduct = localizeProductSync(product, lang);
                  const maxStock = getActiveVariantStock(product, matchedColor);
                  const thumbSrc = matchedColor?.imageUrl || getPrimaryProductImage(product);
                  return (
                    <div key={`${product.id}__${selectedColor || ''}`} className="py-4 flex gap-3.5">
                      <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#FBF6EB] border border-[#EADFC9] shrink-0">
                        <ProductMediaArtwork src={thumbSrc} alt={displayProduct.title} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#0B1623] truncate">
                            {displayProduct.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id, selectedColor)}
                            aria-label={t(`${displayProduct.title} সরিয়ে ফেলুন`, `Remove ${displayProduct.title}`)}
                            className="text-[#7D7496] hover:text-red-600 p-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {selectedColor && (
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#475569]">
                            {matchedColor?.hex && (
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-[#CFC6E8] shrink-0"
                                style={{ backgroundColor: matchedColor.hex }}
                              />
                            )}
                            <span>{t('রঙ', 'Color')}: {localizeColorName(selectedColor, lang)}</span>
                            {maxStock <= 5 && (
                              <span className="text-[10px] font-semibold text-amber-700">
                                ({t(`বাকি ${maxStock}টি`, `${maxStock} left`)})
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs font-mono tabular-nums">
                          <span className="text-[#64748B]">
                            {t('প্রতিটি', 'Each')} {formatMoney(unitPrice, settings.currencySymbol)}
                          </span>
                          {basePrice > unitPrice && (
                            <span className="line-through text-[#9B8FC0]">
                              {formatMoney(basePrice, settings.currencySymbol)}
                            </span>
                          )}
                          {cashbackAmount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                              +{formatMoney(cashbackAmount * quantity, settings.currencySymbol)} {t('ক্যাশব্যাক', 'cashback')}
                            </span>
                          )}
                          {hasBargain && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              {t('স্পেশাল ডিল', 'Deal')}
                            </span>
                          )}
                          {isFlashSale && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5">
                              {t('ফ্ল্যাশ সেল', 'Flash Sale')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-2.5">
                          <div className="inline-flex items-center border border-[#EADFC9] rounded-lg bg-[#FBF6EB]">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(product.id, -1, selectedColor)}
                              aria-label={t('পরিমাণ কমান', 'Decrease quantity')}
                              className="w-8 h-8 flex items-center justify-center text-[#475569] hover:text-[#0B1623]"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono tabular-nums text-[#0B1623]">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              disabled={quantity >= maxStock}
                              onClick={() => onUpdateQty(product.id, 1, selectedColor)}
                              aria-label={t('পরিমাণ বাড়ান', 'Increase quantity')}
                              className="w-8 h-8 flex items-center justify-center text-[#475569] hover:text-[#0B1623] disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-sm font-mono font-medium tabular-nums text-[#0B1623]">
                            {formatMoney(unitPrice * quantity, settings.currencySymbol)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Checkout Form — Guest Checkout Allowed! */}
              <form id="checkout-form" onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0B1623]">
                    {t('ডেলিভারি ও পেমেন্ট তথ্য', 'Delivery & Payment Details')}
                  </h3>
                  {!isSignedIn && (
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      {t('লগইন ছাড়াই অর্ডার', 'Guest Checkout')}
                    </span>
                  )}
                </div>

                {!isSignedIn && (
                  <div className="p-3 rounded-xl bg-[#FFFDF7] border border-[#EADFC9] text-[11px] text-[#475569] flex items-center justify-between gap-3">
                    <p>
                      {t(
                        'লগইন ছাড়াই অর্ডার করে শুধু ট্র্যাক করতে পারবেন। ক্যাশব্যাক ওয়ালেটের জন্য চাইলে ',
                        'You can order without login and track anytime. For cashback wallet, '
                      )}
                      <button
                        type="button"
                        onClick={() => void onSignIn()}
                        className="font-semibold text-[#FF6F00] hover:underline"
                      >
                        {t('গুগল লগইন', 'Google Sign-In')}
                      </button>
                      {t(' করুন।', '.')}
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {t('পূর্ণ নাম', 'Full Name')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t('প্রাপকের পূর্ণ নাম', "Recipient's full name")}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EB] text-[#0B1623] placeholder:text-[#64748B] border border-[#EADFC9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6F00]/25 focus:border-[#FF6F00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {t('মোবাইল নম্বর (ট্র্যাকিংয়ে লাগবে)', 'Mobile Number (for tracking)')}
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="01XXX-XXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EB] text-[#0B1623] placeholder:text-[#64748B] border border-[#EADFC9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6F00]/25 focus:border-[#FF6F00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {t('জেলা নির্বাচন করুন', 'Select District')}
                  </label>
                  <select
                    value={selectedDistrict}
                    onChange={(e) => {
                      const dist = e.target.value;
                      setSelectedDistrict(dist);
                      const resolved = resolveDeliveryZoneForLocation('', dist);
                      if (resolved) setDeliveryZone(resolved);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EB] text-[#0B1623] border border-[#EADFC9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6F00]/25 focus:border-[#FF6F00]"
                  >
                    {Object.entries(BD_LOCATIONS).map(([divisionName, distMap]) => (
                      <optgroup key={divisionName} label={divisionName}>
                        {Object.keys(distMap).map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    {t('ডেলিভারি এলাকা', 'Delivery Zone')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={selectedDistrict !== DHAKA_CITY_KEY}
                      onClick={() => {
                        if (selectedDistrict !== DHAKA_CITY_KEY) return;
                        setDeliveryZone('inside_dhaka');
                      }}
                      className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        deliveryZone === 'inside_dhaka'
                          ? 'border-[#FF6F00] bg-[#FF6F00] text-white'
                          : 'border-[#EADFC9] bg-[#FBF6EB] text-[#334155] hover:bg-[#EFE6D4]'
                      }`}
                    >
                      {t('ঢাকা সিটি', 'Dhaka City')} ({formatMoney(deliveryFees.insideDhaka, settings.currencySymbol)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryZone('outside_dhaka')}
                      className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        deliveryZone === 'outside_dhaka'
                          ? 'border-[#FF6F00] bg-[#FF6F00] text-white'
                          : 'border-[#EADFC9] bg-[#FBF6EB] text-[#334155] hover:bg-[#EFE6D4]'
                      }`}
                    >
                      {t('ঢাকার বাইরে', 'Outside Dhaka')} ({formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)})
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-1">
                    {selectedDistrict !== DHAKA_CITY_KEY
                      ? t(
                          `ঢাকা সিটির বাইরে (${selectedDistrict}) হওয়ায় ডেলিভারি চার্জ অটোমেটিক ${formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)} সেট হয়েছে।`,
                          `Outside Dhaka City (${selectedDistrict}) — delivery charge is automatically ${formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)}.`
                        )
                      : t(
                          `শুধুমাত্র ঢাকা সিটির জন্য ${formatMoney(deliveryFees.insideDhaka, settings.currencySymbol)}; অন্য জেলা বাছলে অটোমেটিক ${formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)} হবে।`,
                          `Only Dhaka City is ${formatMoney(deliveryFees.insideDhaka, settings.currencySymbol)}; any other district automatically uses ${formatMoney(deliveryFees.outsideDhaka, settings.currencySymbol)}.`
                        )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    {t('ডেলিভারি ঠিকানা', 'Delivery Address')}
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={300}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder={t('বাসা, রোড, এলাকা, জেলা', 'House, road, area, district')}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EB] text-[#0B1623] placeholder:text-[#64748B] border border-[#EADFC9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6F00]/25 focus:border-[#FF6F00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    {t('পেমেন্ট মাধ্যম', 'Payment Method')}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { value: 'cod', label: t('ক্যাশ অন ডেলিভারি', 'Cash on Delivery') },
                      { value: 'cash_counter', label: t('দোকান পিকআপ', 'Store Pickup') },
                      { value: 'mobile_banking', label: t('বিকাশ / নগদ / রকেট', 'bKash / Nagad / Rocket') },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPaymentMethod(opt.value as PaymentMethod)}
                        className={`px-2.5 py-2 text-xs font-medium rounded-lg border text-center transition-colors truncate ${
                          paymentMethod === opt.value
                            ? 'border-[#FF6F00] bg-[#FF6F00] text-white'
                            : 'border-[#EADFC9] bg-[#FBF6EB] text-[#334155] hover:bg-[#EFE6D4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mobile Banking TrxID Block */}
                {paymentMethod === 'mobile_banking' && (
                  <div className="p-3.5 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['bkash', 'nagad', 'rocket'] as MobilePaymentProvider[]).map((prov) => (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => setMobileProvider(prov)}
                          className={`py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                            mobileProvider === prov
                              ? PROVIDER_META[prov].colorClass
                              : 'border-[#EADFC9] bg-white text-[#475569]'
                          }`}
                        >
                          {providerLabel(prov)}
                        </button>
                      ))}
                    </div>

                    <div className="p-2.5 rounded-lg bg-white border border-[#EADFC9] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#64748B]">
                          {providerLabel(mobileProvider)} {t('সেন্ড মানি নম্বর:', 'Send Money Number:')}
                        </p>
                        <p className="font-mono font-bold text-[#0B1623] truncate">
                          {activeMerchantNumber || settings.contactPhone || t('অ্যাডমিনের সাথে যোগাযোগ করুন', 'Contact admin')}
                        </p>
                      </div>
                      {activeMerchantNumber && (
                        <button
                          type="button"
                          onClick={() => void handleCopyNumber()}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-md shrink-0"
                        >
                          {copiedNum ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedNum ? t('কপি হয়েছে', 'Copied') : t('কপি', 'Copy')}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[#334155] mb-1">
                          {t('প্রেরক নম্বর', 'Sender Number')}
                        </label>
                        <input
                          type="tel"
                          required
                          maxLength={30}
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3 py-2 text-xs bg-white text-[#0B1623] border border-[#EADFC9] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#334155] mb-1">
                          Transaction ID (TrxID)
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value.toUpperCase())}
                          placeholder={t('যেমন: BL84XYZ91', 'e.g. BL84XYZ91')}
                          className="w-full px-3 py-2 text-xs font-mono uppercase bg-white text-[#0B1623] border border-[#EADFC9] rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeCoupons.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#334155]">
                      <Tag className="w-3.5 h-3.5 text-[#FF6F00]" />
                      {t('ডিসকাউন্ট কুপন কোড (ঐচ্ছিক)', 'Coupon Code (optional)')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={32}
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder={t('যেমন: BIRD10', 'e.g. BIRD10')}
                        className="flex-1 px-3 py-2 text-xs font-mono uppercase bg-[#FBF6EB] text-[#0B1623] placeholder:text-[#64748B] border border-[#EADFC9] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-3.5 py-2 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4] whitespace-nowrap"
                      >
                        {t('প্রয়োগ করুন', 'Apply')}
                      </button>
                    </div>
                    {couponFeedback && (
                      <p
                        className={`text-xs ${
                          appliedCoupon ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {couponFeedback}
                      </p>
                    )}
                  </div>
                )}

                {isSignedIn && userProfile && (
                  <div className="p-3.5 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1623]">
                        <Wallet className="w-3.5 h-3.5 text-[#FF6F00]" />
                        {t('ওয়ালেট ক্যাশব্যাক ব্যালেন্স', 'Wallet Cashback Balance')}
                      </span>
                      <span className="font-mono font-bold text-[#0B1623]">
                        {formatMoney(userProfile.cashBalance, settings.currencySymbol)}
                      </span>
                    </div>
                    {redeemableWalletMax > 0 ? (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-[#475569]">
                          {useWalletCash
                            ? t(
                                `-${formatMoney(redeemableWalletMax, settings.currencySymbol)} ক্যাশব্যাক প্রয়োগ হয়েছে`,
                                `-${formatMoney(redeemableWalletMax, settings.currencySymbol)} applied`
                              )
                            : t(
                                `সর্বোচ্চ ${formatMoney(redeemableWalletMax, settings.currencySymbol)} ব্যবহার করতে পারবেন`,
                                `Up to ${formatMoney(redeemableWalletMax, settings.currencySymbol)} redeemable`
                              )}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUseWalletCash((v) => !v)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                            useWalletCash
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-[#FF6F00] text-white hover:bg-[#E65100]'
                          }`}
                        >
                          {useWalletCash
                            ? t('ব্যবহৃত ✓ (বাদ দিন)', 'Applied ✓ (Remove)')
                            : t('ক্যাশব্যাক ব্যবহার করুন', 'Redeem Cashback')}
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#64748B]">
                        {t(
                          'অর্ডার সম্পন্ন হলে ক্যাশব্যাক সরাসরি আপনার ওয়ালেটে যুক্ত হবে।',
                          'Cashback will be credited directly to your wallet upon delivery.'
                        )}
                      </p>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {errorMsg}
                  </p>
                )}
              </form>
            </>
          )}
        </div>

        {/* Footer Totals */}
        {items.length > 0 && !confirmedOrder && (
          <div className="p-6 border-t border-[#EADFC9] bg-[#FBF6EB] space-y-3">
            <div className="space-y-1.5 text-xs text-[#475569]">
              <div className="flex justify-between">
                <span>{t('পণ্যের মূল্য', 'Subtotal')}</span>
                <span className="font-mono tabular-nums text-[#0B1623]">
                  {formatMoney(originalSubtotal, settings.currencySymbol)}
                </span>
              </div>
              {bargainDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t('ছাড় / অফার সাশ্রয়', 'Offer Savings')}</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(bargainDiscount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>
                  {t('ডেলিভারি চার্জ', 'Delivery Charge')} (
                  {deliveryZone === 'outside_dhaka'
                    ? t('ঢাকার বাইরে', 'Outside Dhaka')
                    : t('ঢাকার ভেতরে', 'Inside Dhaka')}
                  )
                </span>
                <span className="font-mono tabular-nums text-[#0B1623]">
                  {deliveryFee === 0 ? t('ফ্রি', 'Free') : formatMoney(deliveryFee, settings.currencySymbol)}
                </span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t('কুপন ছাড়', 'Coupon Discount')} ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(couponDiscount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              {walletUsedAmount > 0 && (
                <div className="flex justify-between text-[#FF6F00]">
                  <span>{t('ওয়ালেট ক্যাশ ব্যবহার', 'Wallet Cash Used')}</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(walletUsedAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#EADFC9] text-sm font-semibold text-[#0B1623]">
                <span>{t('সর্বমোট পরিশোধযোগ্য', 'Total Payable')}</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(total, settings.currencySymbol)}
                </span>
              </div>
              {totalProductCashback > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold pt-1">
                  <span>{t('ওয়ালেট ক্যাশব্যাক পাবেন', 'Wallet Cashback Earned')}</span>
                  <span className="font-mono tabular-nums">
                    +{formatMoney(totalProductCashback, settings.currencySymbol)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full py-3 px-4 text-sm font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E65C00] disabled:opacity-60 transition-colors"
            >
              {submitting
                ? t('অর্ডার সম্পন্ন হচ্ছে...', 'Placing order...')
                : t('অর্ডার নিশ্চিত করুন', 'Confirm Order')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
