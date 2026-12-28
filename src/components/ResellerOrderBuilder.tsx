import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle2,
  Circle,
  CreditCard,
  Loader2,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Truck,
  User,
  Wallet,
} from 'lucide-react';
import {
  DeliveryZone,
  Product,
  ResellerDeliveryChargeRule,
  ResellerOrderItem,
  StoreSettings,
} from '../types';
import { formatMoney, resolveDisplayImageUrl } from '../lib/media';
import {
  getActiveVariantStock,
  getDeliveryFees,
  getEffectiveProductPrice,
  getFirstInStockColorIndex,
} from '../lib/commerce';

import {
  BD_LOCATIONS,
  DHAKA_CITY_KEY,
  DHAKA_DIVISION_KEY,
  resolveDeliveryZoneForLocation,
} from '../lib/bdLocations';

export function getResellerBasePrice(product: Product): number {
  if (typeof product.resellerPrice === 'number' && product.resellerPrice > 0) {
    return Math.round(product.resellerPrice);
  }
  return getEffectiveProductPrice(product).effectivePrice;
}

interface ExtraItemRow {
  uid: string;
  product: Product;
  selectedColor: string;
  quantity: number;
}

interface ResellerOrderBuilderProps {
  initialProduct: Product;
  initialQty?: number;
  initialBasePriceOverride?: number;
  allProducts: Product[];
  settings: StoreSettings;
  orderBalance?: number;
  lang: 'bn' | 'en';
  darkMode: boolean;
  onBack: () => void;
  onGoToWallet?: () => void;
  onSuccess: (orderNumber: string) => void;
  onSubmitOrder: (payload: {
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
    advancePaymentMethod: 'order_balance';
    division?: string;
    district?: string;
    thana?: string;
    customerNote?: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    note?: string;
  }) => Promise<string>;
}

export function ResellerOrderBuilder({
  initialProduct,
  initialQty = 1,
  initialBasePriceOverride,
  allProducts,
  settings,
  orderBalance = 0,
  lang,
  darkMode,
  onBack,
  onGoToWallet,
  onSuccess,
  onSubmitOrder,
}: ResellerOrderBuilderProps) {
  const t = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const { insideDhaka: insideFee, outsideDhaka: outsideFee } = getDeliveryFees(settings);
  const defaultPackagingCharge = Math.max(0, Math.round(settings.resellerPackagingCharge ?? 0));
  const getUnitPackagingCost = (p: Product) =>
    typeof p.packagingCost === 'number' && Number.isFinite(p.packagingCost) && p.packagingCost >= 0
      ? Math.round(p.packagingCost)
      : defaultPackagingCharge;

  // Step 1: Customer info
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [division, setDivision] = useState('');
  const [district, setDistrict] = useState('');
  const [thana, setThana] = useState('');
  const [customerNote, setCustomerNote] = useState('');

  // Step 2: Primary product + extra products
  const [selectedColor, setSelectedColor] = useState(() => {
    const firstIdx = getFirstInStockColorIndex(initialProduct);
    return initialProduct.colors?.[firstIdx]?.name || initialProduct.colors?.[0]?.name || '';
  });
  const [quantity, setQuantity] = useState(Math.max(1, initialQty));
  const [addMoreEnabled, setAddMoreEnabled] = useState(false);
  const [extraProductPickId, setExtraProductPickId] = useState('');
  const [extraItems, setExtraItems] = useState<ExtraItemRow[]>([]);

  // Step 3: Delivery & selling price
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone | null>(null);
  const [sellingPriceInput, setSellingPriceInput] = useState('');
  const [fullAdvancePaid, setFullAdvancePaid] = useState(false);
  const [deliveryRule, setDeliveryRule] = useState<ResellerDeliveryChargeRule>('customer_cod');

  // Step 5: Mandatory Wallet Deduction (Packaging + Delivery) & Note
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const primaryUnitCost =
    initialBasePriceOverride && initialBasePriceOverride > 0
      ? Math.round(initialBasePriceOverride)
      : getResellerBasePrice(initialProduct);

  const totalProductCost = useMemo(() => {
    const primarySum = primaryUnitCost * quantity;
    const extrasSum = extraItems.reduce(
      (sum, row) => sum + getResellerBasePrice(row.product) * row.quantity,
      0
    );
    return primarySum + extrasSum;
  }, [primaryUnitCost, quantity, extraItems]);

  const totalQty = useMemo(
    () => quantity + extraItems.reduce((sum, row) => sum + row.quantity, 0),
    [quantity, extraItems]
  );

  const primaryUnitPackaging = getUnitPackagingCost(initialProduct);
  const packagingCharge = useMemo(() => {
    const primaryPack = primaryUnitPackaging * quantity;
    const extrasPack = extraItems.reduce(
      (sum, row) => sum + getUnitPackagingCost(row.product) * row.quantity,
      0
    );
    return primaryPack + extrasPack;
  }, [primaryUnitPackaging, quantity, extraItems, defaultPackagingCharge]);

  // Suggested quick-fill selling price chips
  const suggestedPrices = useMemo(() => {
    const base = totalProductCost;
    const minCustom =
      extraItems.length === 0 &&
      typeof initialProduct.suggestedSellMin === 'number' &&
      initialProduct.suggestedSellMin > 0
        ? Math.round(initialProduct.suggestedSellMin * quantity)
        : Math.round(base * 1.25 / 10) * 10;
    const maxCustom =
      extraItems.length === 0 &&
      typeof initialProduct.suggestedSellMax === 'number' &&
      initialProduct.suggestedSellMax > 0
        ? Math.round(initialProduct.suggestedSellMax * quantity)
        : Math.round(base * 1.8 / 10) * 10;
    const midCustom = Math.round(((minCustom + maxCustom) / 2) / 10) * 10;
    return Array.from(new Set([minCustom, midCustom, maxCustom].filter((n) => n > 0))).sort(
      (a, b) => a - b
    );
  }, [totalProductCost, extraItems.length, initialProduct.suggestedSellMin, initialProduct.suggestedSellMax, quantity]);

  const selectedDeliveryFee = deliveryZone === 'inside_dhaka' ? insideFee : deliveryZone === 'outside_dhaka' ? outsideFee : 0;
  const sellingTotal = sellingPriceInput.trim() === '' ? 0 : Math.max(0, Math.round(Number(sellingPriceInput) || 0));

  // Calculations — Packaging + Delivery MUST be paid in advance for every order
  const mandatoryAdvance = (deliveryZone ? selectedDeliveryFee : 0) + packagingCharge;
  const advanceOrderCharge = fullAdvancePaid
    ? totalProductCost + (deliveryZone ? selectedDeliveryFee : 0) + packagingCharge
    : mandatoryAdvance;
  const advancePaymentRequired = advanceOrderCharge > 0;

  const courierCodAmount = useMemo(() => {
    if (sellingTotal <= 0 || !deliveryZone) return 0;
    if (fullAdvancePaid) return 0;
    if (deliveryRule === 'customer_cod') return sellingTotal + selectedDeliveryFee;
    return sellingTotal;
  }, [sellingTotal, deliveryZone, fullAdvancePaid, deliveryRule, selectedDeliveryFee]);

  const estimatedProfit = useMemo(() => {
    if (sellingTotal <= 0) return null;
    let profit = sellingTotal - totalProductCost - packagingCharge;
    if (deliveryRule === 'reseller_bears' && !fullAdvancePaid) {
      profit -= selectedDeliveryFee;
    }
    return profit;
  }, [sellingTotal, totalProductCost, packagingCharge, deliveryRule, fullAdvancePaid, selectedDeliveryFee]);

  // Step completion status (5 steps including mandatory advance payment)
  const step1Done =
    customerName.trim().length >= 2 &&
    customerPhone.trim().length >= 6 &&
    shippingAddress.trim().length >= 3;
  const step2Done = totalQty >= 1;
  const step3Done = Boolean(deliveryZone) && sellingTotal > 0;
  const step4Done = step1Done && step2Done && step3Done;
  const canUseOrderBalance = Boolean(deliveryZone) && orderBalance >= advanceOrderCharge;
  const remainingOrderBalance = deliveryZone ? orderBalance - advanceOrderCharge : orderBalance;
  const step5Done =
    Boolean(deliveryZone) &&
    advanceOrderCharge > 0 &&
    canUseOrderBalance;
  const completedCount = [step1Done, step2Done, step3Done, step4Done, step5Done].filter(Boolean).length;

  const divisions = Object.keys(BD_LOCATIONS);
  const districts = division ? Object.keys(BD_LOCATIONS[division] || {}) : [];
  const thanas = division && district ? BD_LOCATIONS[division]?.[district] || [] : [];

  const isOutsideCityLocked =
    Boolean(division && division !== DHAKA_DIVISION_KEY) ||
    Boolean(district && district !== DHAKA_CITY_KEY);

  const handleDivisionChange = (val: string) => {
    setDivision(val);
    setDistrict('');
    setThana('');
    setDeliveryZone(resolveDeliveryZoneForLocation(val, ''));
  };

  const handleDistrictChange = (val: string) => {
    setDistrict(val);
    setThana('');
    setDeliveryZone(resolveDeliveryZoneForLocation(division, val));
  };

  const handleAddExtraProduct = () => {
    const pick = allProducts.find((p) => p.id === extraProductPickId);
    if (!pick) return;
    const firstIdx = getFirstInStockColorIndex(pick);
    setExtraItems((prev) => [
      ...prev,
      {
        uid: `${pick.id}-${Date.now()}`,
        product: pick,
        selectedColor: pick.colors?.[firstIdx]?.name || pick.colors?.[0]?.name || '',
        quantity: 1,
      },
    ]);
    setExtraProductPickId('');
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!step1Done) {
      setErrorMsg(t('অনুগ্রহ করে কাস্টমারের নাম, মোবাইল নম্বর এবং সম্পূর্ণ ঠিকানা দিন।', 'Please enter customer name, phone, and address.'));
      return;
    }
    const primaryColorObj = selectedColor
      ? initialProduct.colors?.find((c) => c.name === selectedColor)
      : undefined;
    const primaryColorStock = getActiveVariantStock(initialProduct, primaryColorObj);
    if (primaryColorStock <= 0) {
      setErrorMsg(
        t(
          `"${selectedColor || initialProduct.title}" রঙের স্টক শেষ। অন্য রঙ বাছুন।`,
          `Selected color is out of stock. Please pick another color.`
        )
      );
      return;
    }
    if (quantity > primaryColorStock) {
      setErrorMsg(
        t(
          `"${selectedColor || initialProduct.title}" এর স্টক মাত্র ${primaryColorStock}টি। পরিমাণ কমান।`,
          `Only ${primaryColorStock} left for selected color.`
        )
      );
      return;
    }
    for (const row of extraItems) {
      const cObj = row.selectedColor
        ? row.product.colors?.find((c) => c.name === row.selectedColor)
        : undefined;
      const cStock = getActiveVariantStock(row.product, cObj);
      if (row.quantity > cStock) {
        setErrorMsg(
          t(
            `${row.product.title}${row.selectedColor ? ` (${row.selectedColor})` : ''} এর স্টক মাত্র ${cStock}টি।`,
            `Only ${cStock} in stock for ${row.product.title}.`
          )
        );
        return;
      }
    }
    if (!deliveryZone) {
      setErrorMsg(t('অনুগ্রহ করে ডেলিভারি এলাকা নির্বাচন করুন (ঢাকা ভিতরে বা বাইরে)।', 'Please select a delivery zone.'));
      return;
    }
    if (sellingTotal <= 0) {
      setErrorMsg(t('অনুগ্রহ করে কাস্টমারের কাছে বিক্রয়মূল্য লিখুন।', 'Please enter your selling price.'));
      return;
    }
    if (advanceOrderCharge <= 0) {
      setErrorMsg(
        t(
          'অগ্রিম চার্জ ছাড়া অর্ডার করা যাবে না। অনুগ্রহ করে ডেলিভারি এলাকা নির্বাচন করুন।',
          'Advance payment is required to place an order.'
        )
      );
      return;
    }
    if (orderBalance < advanceOrderCharge) {
      setErrorMsg(
        t(
          `ওয়ালেটে (অর্ডার ব্যালেন্স) পর্যাপ্ত টাকা নেই (আছে ${formatMoney(orderBalance, settings.currencySymbol)}, প্রয়োজন ${formatMoney(advanceOrderCharge, settings.currencySymbol)})। আগে ওয়ালেটে টাকা যোগ করুন, তারপর অর্ডার দিন।`,
          `Insufficient wallet balance (${formatMoney(orderBalance, settings.currencySymbol)} available, ${formatMoney(advanceOrderCharge, settings.currencySymbol)} required). Please top up your wallet first.`
        )
      );
      return;
    }

    const orderItems: ResellerOrderItem[] = [
      {
        productId: initialProduct.id,
        title: initialProduct.title,
        ...(selectedColor ? { selectedColor } : {}),
        quantity,
        baseUnitPrice: primaryUnitCost,
        ...(initialProduct.imageUrl ? { imageUrl: initialProduct.imageUrl } : {}),
      },
      ...extraItems.map((row) => ({
        productId: row.product.id,
        title: row.product.title,
        ...(row.selectedColor ? { selectedColor: row.selectedColor } : {}),
        quantity: row.quantity,
        baseUnitPrice: getResellerBasePrice(row.product),
        ...(row.product.imageUrl ? { imageUrl: row.product.imageUrl } : {}),
      })),
    ];

    setSubmitting(true);
    try {
      const orderNum = await onSubmitOrder({
        product: initialProduct,
        selectedColor: selectedColor || undefined,
        quantity: totalQty,
        items: orderItems,
        baseUnitPrice: totalProductCost,
        resellerUnitPrice: sellingTotal,
        profitAmount: estimatedProfit ?? sellingTotal - totalProductCost - packagingCharge,
        deliveryZone,
        deliveryFee: selectedDeliveryFee,
        packagingCharge,
        deliveryChargeRule: deliveryRule,
        fullAdvancePaid,
        courierCodAmount,
        advanceOrderCharge,
        advancePaymentMethod: 'order_balance' as const,
        division: division || undefined,
        district: district || undefined,
        thana: thana || undefined,
        customerNote: customerNote.trim() || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: [
          shippingAddress.trim(),
          thana,
          district,
          division,
        ]
          .filter(Boolean)
          .join(', ')
          .slice(0, 300),
        note: orderNote.trim() || undefined,
      });
      onSuccess(orderNum);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('অর্ডার সাবমিট করা যায়নি।', 'Failed to submit order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900';
  const inputCls = darkMode
    ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-400 focus:border-indigo-500'
    : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#4F46E5]';

  const StepBadge = ({ num, done }: { num: number; done?: boolean }) =>
    done ? (
      <span className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
        <Check className="w-4 h-4 stroke-[3]" />
      </span>
    ) : (
      <span className="w-8 h-8 rounded-full bg-[#4F46E5] text-white text-sm font-extrabold flex items-center justify-center shrink-0 shadow-xs">
        {num}
      </span>
    );

  return (
    <div className="space-y-4">
      {/* Top back link + Progress bar card */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
            darkMode
              ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t('ফিরে যান', 'Back')}</span>
        </button>
        <h2 className="text-base sm:text-lg font-extrabold truncate">
          {t('নতুন কাস্টমার অর্ডার করুন', 'Place Customer Order')}
        </h2>
      </div>

      {/* Progress Bar */}
      <div className={`rounded-2xl border px-5 py-3.5 shadow-xs ${cardCls}`}>
        <div className="flex items-center justify-between text-xs font-bold mb-2.5">
          <span>{t('অগ্রগতি', 'Progress')}</span>
          <span className="text-slate-400 font-mono">
            {completedCount}/5 {t('ধাপ শেষ', 'steps done')}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {[step1Done, step2Done, step3Done, step4Done, step5Done].map((done, idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                done ? 'bg-emerald-500' : darkMode ? 'bg-slate-700' : 'bg-slate-100'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main 2-column Order Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Steps 1 to 5 */}
        <div className="lg:col-span-8 space-y-4">
          {/* STEP 1: Customer Info */}
          <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardCls}`}>
            <div className="flex items-start gap-3">
              <StepBadge num={1} done={step1Done} />
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <User className="w-4 h-4 text-slate-400" />
                  <span>{t('আপনার কাস্টমারের তথ্য দিন', 'Customer Details')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    'কাকে পাঠাবেন: নাম, নম্বর আর পুরো ঠিকানা। থানা দিলে ডেলিভারি এলাকা নিজে থেকে বসে যাবে।',
                    'Name, phone, and full address. Selecting a district auto-sets the delivery area.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-bold mb-1.5">
                  {t('কাস্টমারের পুরো নাম *', 'Customer Full Name *')}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('যেমন: রহিম মিয়া', 'e.g. Rahim Mia')}
                  className={`w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm ${inputCls}`}
                />
              </div>
              <div>
                <label className="block font-bold mb-1.5">
                  {t('কাস্টমারের মোবাইল নম্বর *', 'Customer Phone Number *')}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    maxLength={30}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder={t('যেমন: 01XXXXXXXXX', 'e.g. 01XXXXXXXXX')}
                    className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border outline-none font-mono text-sm ${inputCls}`}
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold mb-1.5">
                  {t('কাস্টমারের সম্পূর্ণ ঠিকানা *', 'Full Shipping Address *')}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder={t(
                      'বাড়ি/রোড/গ্রাম, এলাকা ও প্রয়োজনীয় ঠিকানা লিখুন',
                      'House/Road/Village, area, and landmark...'
                    )}
                    className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border outline-none text-sm ${inputCls}`}
                  />
                </div>
              </div>

              {/* Division / District / Thana */}
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">{t('বিভাগ', 'Division')}</label>
                  <select
                    value={division}
                    onChange={(e) => handleDivisionChange(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border outline-none text-xs ${inputCls}`}
                  >
                    <option value="">{t('বিভাগ নির্বাচন করুন', 'Select division')}</option>
                    {divisions.map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">{t('জেলা', 'District')}</label>
                  <select
                    value={district}
                    disabled={!division}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border outline-none text-xs disabled:opacity-60 ${inputCls}`}
                  >
                    <option value="">{t('জেলা নির্বাচন করুন', 'Select district')}</option>
                    {districts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">{t('এলাকা / থানা', 'Area / Thana')}</label>
                  <select
                    value={thana}
                    disabled={!district}
                    onChange={(e) => setThana(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border outline-none text-xs disabled:opacity-60 ${inputCls}`}
                  >
                    <option value="">{t('থানা নির্বাচন করুন', 'Select thana')}</option>
                    {thanas.map((th) => (
                      <option key={th} value={th}>
                        {th}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold">
                    {t('কাস্টমারের বিশেষ নির্দেশনা', 'Customer Special Note')}
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {customerNote.length}/30
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={30}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder={t(
                    'পণ্য বা ডেলিভারি সম্পর্কে বিশেষ নির্দেশনা থাকলে লিখুন — ঐচ্ছিক',
                    'Optional delivery or product note'
                  )}
                  className={`w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm ${inputCls}`}
                />
              </div>
            </div>
          </div>

          {/* STEP 2: Product & Multi-product toggle */}
          <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardCls}`}>
            <div className="flex items-start gap-3">
              <StepBadge num={2} done={step2Done} />
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-slate-400" />
                  <span>{t('প্রোডাক্ট', 'Product')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    'রং বা সাইজ থাকলে বেছে নিন। একই কাস্টমারকে আরও প্রোডাক্ট পাঠাতে চাইলে নিচে যোগ করুন।',
                    'Select variant if available, or add more products for the same customer.'
                  )}
                </p>
              </div>
            </div>

            {/* Primary Product Row */}
            <div
              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center gap-3 justify-between ${
                darkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-slate-200/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {resolveDisplayImageUrl(initialProduct.imageUrl) ? (
                  <img
                    src={resolveDisplayImageUrl(initialProduct.imageUrl) || undefined}
                    alt={initialProduct.title}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5 text-slate-300" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold line-clamp-2">{initialProduct.title}</p>
                  <p className="text-[11px] font-mono text-[#4F46E5] font-bold mt-0.5">
                    {t('রিসেলার মূল্য:', 'Reseller Price:')}{' '}
                    {formatMoney(primaryUnitCost, settings.currencySymbol)}
                    {primaryUnitPackaging > 0 && (
                      <span className="ml-2 text-amber-700 font-semibold">
                        + {t('প্যাকেজিং:', 'Pack:')} {formatMoney(primaryUnitPackaging, settings.currencySymbol)}/{t('পিস', 'pc')}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {(() => {
                  const activeColorObj = selectedColor
                    ? initialProduct.colors?.find((c) => c.name === selectedColor)
                    : undefined;
                  const maxPrimaryStock = getActiveVariantStock(initialProduct, activeColorObj);
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-mono font-extrabold">{quantity}</span>
                      <button
                        type="button"
                        disabled={maxPrimaryStock > 0 && quantity >= maxPrimaryStock}
                        onClick={() =>
                          setQuantity((q) =>
                            maxPrimaryStock > 0 ? Math.min(maxPrimaryStock, q + 1) : q + 1
                          )
                        }
                        className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {initialProduct.colors && initialProduct.colors.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {initialProduct.colors.map((c) => {
                  const cStock = getActiveVariantStock(initialProduct, c);
                  const cOut = cStock <= 0;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      disabled={cOut}
                      onClick={() => {
                        setSelectedColor(c.name);
                        setQuantity((q) => Math.min(Math.max(1, cStock), Math.max(1, q)));
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                        cOut
                          ? 'opacity-45 line-through border-slate-200 text-slate-400 cursor-not-allowed'
                          : selectedColor === c.name
                            ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5]'
                            : 'border-slate-200 text-slate-600 hover:border-indigo-300'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-slate-300"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                      <span className={`text-[10px] font-mono ${cOut ? 'text-red-500' : 'text-slate-500'}`}>
                        ({cOut ? t('স্টক শেষ', 'Out') : `${cStock}`})
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                {t('এই প্রোডাক্টে রং বা সাইজ বাছতে হয় না।', 'No color or size variant required for this product.')}
              </p>
            )}

            {/* Add More Products Checkbox */}
            <label
              className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer text-xs font-bold transition-colors ${
                addMoreEnabled
                  ? 'border-[#4F46E5] bg-indigo-50/60 text-[#3730A3]'
                  : darkMode
                    ? 'border-slate-700 bg-slate-800/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={addMoreEnabled}
                onChange={(e) => setAddMoreEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#4F46E5]"
              />
              <span>{t('একই কাস্টমারের জন্য আরও প্রোডাক্ট যোগ করুন', 'Add more products for this customer')}</span>
            </label>

            {addMoreEnabled && (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={extraProductPickId}
                    onChange={(e) => setExtraProductPickId(e.target.value)}
                    className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                  >
                    <option value="">{t('অতিরিক্ত প্রোডাক্ট বেছে নিন...', 'Select extra product...')}</option>
                    {allProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} — {formatMoney(getResellerBasePrice(p), settings.currencySymbol)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddExtraProduct}
                    disabled={!extraProductPickId}
                    className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-xs font-bold hover:bg-[#4338CA] disabled:opacity-50"
                  >
                    + {t('যোগ করুন', 'Add')}
                  </button>
                </div>

                {extraItems.map((row) => {
                  const rowColorObj = row.selectedColor
                    ? row.product.colors?.find((c) => c.name === row.selectedColor)
                    : undefined;
                  const rowMaxStock = getActiveVariantStock(row.product, rowColorObj);
                  return (
                    <div
                      key={row.uid}
                      className={`p-3 rounded-xl border space-y-2 text-xs ${
                        darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {resolveDisplayImageUrl(row.product.imageUrl) ? (
                            <img
                              src={resolveDisplayImageUrl(row.product.imageUrl) || undefined}
                              alt={row.product.title}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-slate-300" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold truncate">{row.product.title}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {formatMoney(getResellerBasePrice(row.product), settings.currencySymbol)} × {row.quantity}
                              {getUnitPackagingCost(row.product) > 0 && (
                                <span className="ml-1.5 text-amber-700">
                                  + {t('প্যাক', 'pack')} {formatMoney(getUnitPackagingCost(row.product) * row.quantity, settings.currencySymbol)}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExtraItems((prev) =>
                                prev.map((it) =>
                                  it.uid === row.uid ? { ...it, quantity: Math.max(1, it.quantity - 1) } : it
                                )
                              )
                            }
                            className="w-7 h-7 rounded-lg border bg-white text-slate-700 flex items-center justify-center"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-bold">{row.quantity}</span>
                          <button
                            type="button"
                            disabled={rowMaxStock > 0 && row.quantity >= rowMaxStock}
                            onClick={() =>
                              setExtraItems((prev) =>
                                prev.map((it) =>
                                  it.uid === row.uid
                                    ? {
                                        ...it,
                                        quantity:
                                          rowMaxStock > 0 ? Math.min(rowMaxStock, it.quantity + 1) : it.quantity + 1,
                                      }
                                    : it
                                )
                              )
                            }
                            className="w-7 h-7 rounded-lg border bg-white text-slate-700 flex items-center justify-center disabled:opacity-40"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtraItems((prev) => prev.filter((it) => it.uid !== row.uid))}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {row.product.colors && row.product.colors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200/70">
                          {row.product.colors.map((c) => {
                            const cs = getActiveVariantStock(row.product, c);
                            const cout = cs <= 0;
                            return (
                              <button
                                key={c.name}
                                type="button"
                                disabled={cout}
                                onClick={() =>
                                  setExtraItems((prev) =>
                                    prev.map((it) =>
                                      it.uid === row.uid
                                        ? {
                                            ...it,
                                            selectedColor: c.name,
                                            quantity: Math.min(Math.max(1, cs), Math.max(1, it.quantity)),
                                          }
                                        : it
                                    )
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                                  cout
                                    ? 'opacity-40 line-through border-slate-200 cursor-not-allowed'
                                    : row.selectedColor === c.name
                                      ? 'border-[#4F46E5] bg-indigo-50 text-[#4F46E5]'
                                      : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: c.hex }}
                                />
                                {c.name} ({cout ? t('শেষ', '0') : cs})
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* STEP 3: Delivery & Selling Price */}
          <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardCls}`}>
            <div className="flex items-start gap-3">
              <StepBadge num={3} done={step3Done} />
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-slate-400" />
                  <span>{t('ডেলিভারি ও বিক্রয়মূল্যের তথ্য', 'Delivery & Selling Price')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    'অর্ডার করার সময় কাস্টমারের কাছে যে দামে বিক্রি করেছেন, সেই মূল্য লিখুন। সেখানেই আপনার সম্ভাব্য লাভের হিসাব দেখানো হবে।',
                    'Enter the price sold to your customer to preview your exact profit.'
                  )}
                </p>
              </div>
            </div>

            {/* Delivery Area Cards */}
            <div>
              <label className="block text-xs font-bold mb-2">
                {t('ডেলিভারি এলাকা *', 'Delivery Area *')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'inside_dhaka' as DeliveryZone, label: t('ঢাকা সিটির ভিতরে', 'Inside Dhaka City'), fee: insideFee },
                  { id: 'outside_dhaka' as DeliveryZone, label: t('ঢাকা সিটির বাইরে', 'Outside Dhaka City'), fee: outsideFee },
                ].map((z) => {
                  const active = deliveryZone === z.id;
                  const disabled = z.id === 'inside_dhaka' && isOutsideCityLocked;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        if (disabled) return;
                        setDeliveryZone(z.id);
                      }}
                      className={`p-4 rounded-xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? 'border-[#4F46E5] bg-indigo-50/70 text-[#3730A3]'
                          : darkMode
                            ? 'border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-600'
                            : 'border-slate-200 bg-white text-slate-500 hover:border-indigo-200'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                      <span className="text-xs font-bold">{z.label}</span>
                      <span className="text-sm font-mono font-extrabold">
                        {formatMoney(z.fee, settings.currencySymbol)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {isOutsideCityLocked
                  ? t(
                      `ঢাকা সিটির বাইরে (${district || division}) নির্বাচন করায় ডেলিভারি চার্জ অটোমেটিক ${formatMoney(outsideFee, settings.currencySymbol)} সেট হয়েছে।`,
                      `Outside Dhaka City (${district || division}) selected — delivery charge is automatically set to ${formatMoney(outsideFee, settings.currencySymbol)}.`
                    )
                  : t(
                      `শুধুমাত্র ঢাকা সিটির জন্য ${formatMoney(insideFee, settings.currencySymbol)}; অন্য যেকোনো জেলা নির্বাচন করলে অটোমেটিক ${formatMoney(outsideFee, settings.currencySymbol)} সেট হবে।`,
                      `Only Dhaka City is ${formatMoney(insideFee, settings.currencySymbol)}; selecting any other district automatically sets ${formatMoney(outsideFee, settings.currencySymbol)}.`
                    )}
              </p>
            </div>

            {/* Selling Price Input + Quick Chips */}
            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t(
                  `কাস্টমারের কাছে আপনার বিক্রয়মূল্য লিখুন (${settings.currencySymbol}) *`,
                  `Your Selling Price to Customer (${settings.currencySymbol}) *`
                )}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={sellingPriceInput}
                onChange={(e) => setSellingPriceInput(e.target.value)}
                placeholder={String(suggestedPrices[0] || totalProductCost + 200)}
                className={`w-full px-3.5 py-2.5 rounded-xl border outline-none font-mono text-base font-extrabold ${inputCls}`}
              />
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="text-[11px] text-slate-400 font-medium">
                  {t('এক চাপে দাম বসান:', 'Quick fill:')}
                </span>
                {suggestedPrices.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSellingPriceInput(String(sp))}
                    className={`px-3 py-1 rounded-full border text-xs font-mono font-bold transition-colors ${
                      Number(sellingPriceInput) === sp
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {formatMoney(sp, settings.currencySymbol)}
                  </button>
                ))}
              </div>
            </div>

            {/* Full Advance Paid Checkbox */}
            <label
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                fullAdvancePaid
                  ? 'border-[#4F46E5] bg-indigo-50/70'
                  : darkMode
                    ? 'border-slate-700 bg-slate-800/50'
                    : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <input
                type="checkbox"
                checked={fullAdvancePaid}
                onChange={(e) => setFullAdvancePaid(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#4F46E5]"
              />
              <div>
                <p className="text-xs font-bold">
                  {t('কাস্টমারের কাছ থেকে সম্পূর্ণ টাকা আগে নিয়েছি', 'Customer paid full amount in advance')}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  {t(
                    'এই অপশন নির্বাচন করলে প্রোডাক্টের মূল্য, ডেলিভারি চার্জ ও প্যাকেজিং খরচ আপনাকে অগ্রিম পরিশোধ করতে হবে। কুরিয়ারে কোনো ক্যাশ অন ডেলিভারি থাকবে না (Courier COD = ৳০)।',
                    'Courier COD becomes 0. You pay product cost, delivery, and packaging in advance.'
                  )}
                </p>
              </div>
            </label>

            {/* Delivery Charge Collection Rules */}
            <div className="space-y-2">
              <p className="text-xs font-bold">
                {t('ডেলিভারি চার্জ সংগ্রহের নিয়ম:', 'Delivery Charge Collection Rule:')}
              </p>
              {[
                {
                  id: 'customer_cod' as ResellerDeliveryChargeRule,
                  title: t('কাস্টমার ডেলিভারি চার্জ পরিশোধ করবে (Customer Pays at Delivery)', 'Customer Pays Delivery at COD'),
                },
                {
                  id: 'customer_upfront' as ResellerDeliveryChargeRule,
                  title: t('কাস্টমার আমাকে ডেলিভারি চার্জ অগ্রিম পরিশোধ করেছে (Customer Paid Upfront)', 'Customer Paid Delivery Upfront'),
                },
                {
                  id: 'reseller_bears' as ResellerDeliveryChargeRule,
                  title: t('ডেলিভারি চার্জ আমি (রিসেলার) বহন করব (Reseller Bears Delivery Charge)', 'Reseller Bears Delivery Charge'),
                },
              ].map((opt) => {
                const active = deliveryRule === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      active
                        ? 'border-[#4F46E5] bg-indigo-50/50'
                        : darkMode
                          ? 'border-slate-700 bg-slate-800/40'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryChargeRule"
                      checked={active}
                      onChange={() => setDeliveryRule(opt.id)}
                      className="w-4 h-4 mt-0.5 accent-[#4F46E5]"
                    />
                    <div>
                      <p className={`text-xs font-bold ${active ? 'text-[#3730A3]' : ''}`}>
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {deliveryZone
                          ? `${t('ডেলিভারি চার্জ:', 'Delivery fee:')} ${formatMoney(selectedDeliveryFee, settings.currencySymbol)}`
                          : t('ডেলিভারি চার্জ দেখতে আগে ডেলিভারি এলাকা নির্বাচন করুন।', 'Select a delivery zone to view the charge.')}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* STEP 4: Review Calculation */}
          <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardCls}`}>
            <div className="flex items-start gap-3">
              <StepBadge num={4} done={step4Done} />
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-slate-400" />
                  <span>{t('হিসাব দেখে নিন', 'Review Calculation')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    'আপনার লাভ, কাস্টমার কুরিয়ারকে কত দেবে, আর এখন কত টাকা দিতে হবে।',
                    'Live summary of profit, courier COD, and costs.'
                  )}
                </p>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-2.5 text-xs ${
                darkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50/70 border-slate-200/80'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="font-bold">{t('আপনার বিক্রয়মূল্য', 'Your Selling Price')}</span>
                <span className="font-mono font-bold">
                  {sellingTotal > 0 ? formatMoney(sellingTotal, settings.currencySymbol) : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-500">
                <span>{t('প্রোডাক্টের ক্রয়মূল্য (রিসেলার মূল্য)', 'Product Cost (Reseller Price)')}</span>
                <span className="font-mono">{formatMoney(totalProductCost, settings.currencySymbol)}</span>
              </div>
              <div className="flex justify-between items-center text-slate-500">
                <span className="flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" />
                  {t('ডেলিভারি চার্জ', 'Delivery Charge')}
                </span>
                <span className="font-mono">
                  {deliveryZone ? formatMoney(selectedDeliveryFee, settings.currencySymbol) : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-500">
                <span>
                  {t(`প্যাকেজিং খরচ (${totalQty} পিস)`, `Packaging Cost (${totalQty} pcs)`)}
                </span>
                <span className="font-mono">
                  {packagingCharge > 0 ? `-${formatMoney(packagingCharge, settings.currencySymbol)}` : formatMoney(0, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between items-center rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 font-bold">
                <span>
                  {fullAdvancePaid
                    ? t('এখন অগ্রিম পরিশোধ (পণ্য + ডেলিভারি + প্যাকেজিং)', 'Pay Upfront (Product + Delivery + Packaging)')
                    : t('এখন অগ্রিম পরিশোধ (ডেলিভারি + প্যাকেজিং)', 'Pay Upfront (Delivery + Packaging)')}
                </span>
                <span className="font-mono">
                  {deliveryZone ? formatMoney(advanceOrderCharge, settings.currencySymbol) : '—'}
                </span>
              </div>
              <div className="border-t border-dashed border-slate-200 pt-2 flex justify-between items-center font-bold">
                <span>{t('কুরিয়ার COD:', 'Courier COD:')}</span>
                <span className="font-mono">
                  {deliveryZone && sellingTotal > 0
                    ? formatMoney(courierCodAmount, settings.currencySymbol)
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 font-extrabold text-sm">
                <span className="text-emerald-600 flex items-center gap-1">
                  <TrendingUp className="w-4 h-4" />
                  {t('আপনার সম্ভাব্য লাভ', 'Estimated Profit')}
                </span>
                <span
                  className={`font-mono ${
                    estimatedProfit !== null && estimatedProfit < 0
                      ? 'text-red-500'
                      : 'text-emerald-600'
                  }`}
                >
                  {estimatedProfit !== null
                    ? formatMoney(estimatedProfit, settings.currencySymbol)
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* STEP 5: Mandatory Wallet Deduction (Packaging + Delivery) & Order Note */}
          <div className={`rounded-2xl border p-5 shadow-xs space-y-4 ${cardCls}`}>
            <div className="flex items-start gap-3">
              <StepBadge num={5} done={step5Done} />
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#4F46E5]" />
                  <span>{t('ওয়ালেট থেকে অগ্রিম পেমেন্ট ও অর্ডার দিন', 'Wallet Advance Payment & Place Order')}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t(
                    'অর্ডার দেওয়ার আগে আপনার ওয়ালেট (অর্ডার ব্যালেন্স) থেকে প্যাকেজিং + ডেলিভারি চার্জ কেটে নেওয়া হবে।',
                    'Packaging + delivery cost is deducted from your wallet (Order Balance) before placing the order.'
                  )}
                </p>
              </div>
            </div>

            {advancePaymentRequired && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-3.5 text-xs text-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {fullAdvancePaid
                        ? t('ওয়ালেট থেকে সম্পূর্ণ অগ্রিম কর্তন:', 'Total Deducted from Wallet:')
                        : t('ওয়ালেট থেকে কর্তন (ডেলিভারি + প্যাকেজিং):', 'Deducted from Wallet (Delivery + Packaging):')}
                    </span>
                  </div>
                  <span className="text-base font-mono font-extrabold text-[#4F46E5]">
                    {deliveryZone
                      ? formatMoney(advanceOrderCharge, settings.currencySymbol)
                      : t('আগে ডেলিভারি এলাকা বাছুন', 'Select zone first')}
                  </span>
                </div>

                {deliveryZone && (
                  <p className="text-[11px] text-amber-800 font-mono">
                    {fullAdvancePaid
                      ? `${t('পণ্য', 'Product')} ${formatMoney(totalProductCost, settings.currencySymbol)} + ${t('ডেলিভারি', 'Delivery')} ${formatMoney(selectedDeliveryFee, settings.currencySymbol)} + ${t('প্যাকেজিং', 'Packaging')} ${formatMoney(packagingCharge, settings.currencySymbol)} = ${formatMoney(advanceOrderCharge, settings.currencySymbol)}`
                      : `${t('ডেলিভারি', 'Delivery')} ${formatMoney(selectedDeliveryFee, settings.currencySymbol)} + ${t('প্যাকেজিং', 'Packaging')} ${formatMoney(packagingCharge, settings.currencySymbol)} = ${formatMoney(advanceOrderCharge, settings.currencySymbol)}`}
                  </p>
                )}

                <div
                  className={`rounded-xl border px-3.5 py-3 text-xs space-y-2 ${
                    !deliveryZone || orderBalance >= advanceOrderCharge
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      {t('বর্তমান ওয়ালেট (অর্ডার ব্যালেন্স):', 'Current Wallet (Order Balance):')}
                    </span>
                    <span className="font-mono">{formatMoney(orderBalance, settings.currencySymbol)}</span>
                  </div>

                  {deliveryZone && orderBalance >= advanceOrderCharge && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/80 text-[11px] font-bold">
                      <span>{t('অর্ডারের পর অবশিষ্ট ব্যালেন্স:', 'Remaining Balance After Order:')}</span>
                      <span className="font-mono text-emerald-700">
                        {formatMoney(remainingOrderBalance, settings.currencySymbol)}
                      </span>
                    </div>
                  )}

                  {deliveryZone && orderBalance < advanceOrderCharge ? (
                    <div className="pt-1.5 border-t border-red-200/80 space-y-2.5">
                      <p className="text-[11px] font-semibold">
                        {t(
                          `ওয়ালেটে আরও ${formatMoney(advanceOrderCharge - orderBalance, settings.currencySymbol)} কম আছে। আগে ওয়ালেটে টাকা যোগ করুন, তারপর অর্ডার দিতে পারবেন।`,
                          `You need ${formatMoney(advanceOrderCharge - orderBalance, settings.currencySymbol)} more in your wallet. Please top up before placing this order.`
                        )}
                      </p>
                      {onGoToWallet && (
                        <button
                          type="button"
                          onClick={onGoToWallet}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-extrabold shadow-xs transition-colors"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>{t('ওয়ালেটে টাকা যোগ করুন', 'Top Up Wallet')}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px]">
                      {t(
                        'অর্ডার কনফার্ম করলেই ওয়ালেট (অর্ডার ব্যালেন্স) থেকে ডেলিভারি + প্যাকেজিং খরচ সাথে সাথে কেটে নেওয়া হবে এবং অর্ডার কনফার্ম হয়ে যাবে।',
                        'Upon submit, delivery + packaging cost will be deducted immediately from your wallet and the order will be confirmed.'
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1.5">
                {t('নিজের বা অ্যাডমিনের জন্য নোট — ঐচ্ছিক', 'Note for self or admin — optional')}
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder={t('এই অর্ডার সম্পর্কে নিজের বা অ্যাডমিনের জন্য কোনো নোট থাকলে লিখুন', 'Optional note about this order...')}
                className={`w-full px-3.5 py-2.5 rounded-xl border outline-none text-sm ${inputCls}`}
              />
            </div>
          </div>
        </div>

        {/* RIGHT STICKY SUMMARY */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20">
          <div className={`rounded-2xl border p-5 shadow-sm space-y-4 ${cardCls}`}>
            <h3 className="text-sm font-extrabold">{t('অর্ডারের সারসংক্ষেপ', 'Order Summary')}</h3>

            {/* Primary Product Summary */}
            <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
              {resolveDisplayImageUrl(initialProduct.imageUrl) ? (
                <img
                  src={resolveDisplayImageUrl(initialProduct.imageUrl) || undefined}
                  alt={initialProduct.title}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5 text-slate-300" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold line-clamp-2">{initialProduct.title}</p>
                {extraItems.length > 0 && (
                  <p className="text-[11px] text-[#4F46E5] font-semibold mt-0.5">
                    + {extraItems.length} {t('আরও প্রোডাক্ট', 'more products')} ({totalQty} {t('পিস', 'pcs')})
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('আপনার বিক্রয়মূল্য', 'Your Selling Price')}</span>
                <span className="font-mono font-bold">
                  {sellingTotal > 0 ? formatMoney(sellingTotal, settings.currencySymbol) : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('কুরিয়ার COD:', 'Courier COD:')}</span>
                <span className="font-mono font-bold">
                  {deliveryZone && sellingTotal > 0
                    ? formatMoney(courierCodAmount, settings.currencySymbol)
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-700 font-semibold">
                  {t('অগ্রিম পেমেন্ট (ডেলিভারি + প্যাকেজিং)', 'Upfront (Delivery + Packaging)')}
                </span>
                <span className="font-mono font-extrabold text-[#4F46E5]">
                  {deliveryZone && advanceOrderCharge > 0
                    ? formatMoney(advanceOrderCharge, settings.currencySymbol)
                    : '—'}
                </span>
              </div>
            </div>

            {/* Highlighted Profit Box */}
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3.5">
              <p className="text-[11px] font-bold text-emerald-700">
                {t('আপনার সম্ভাব্য লাভ', 'Your Estimated Profit')}
              </p>
              <p
                className={`text-xl font-mono font-extrabold mt-0.5 ${
                  estimatedProfit !== null && estimatedProfit < 0
                    ? 'text-red-600'
                    : 'text-emerald-700'
                }`}
              >
                {estimatedProfit !== null
                  ? formatMoney(estimatedProfit, settings.currencySymbol)
                  : '—'}
              </p>
            </div>

            {/* Checklist */}
            <div className="space-y-2 text-xs">
              {[
                { label: t('আপনার কাস্টমারের তথ্য দিন', 'Customer details'), done: step1Done },
                { label: t('প্রোডাক্ট', 'Product'), done: step2Done },
                { label: t('ডেলিভারি ও বিক্রয়মূল্যের তথ্য', 'Delivery & selling price'), done: step3Done },
                { label: t('হিসাব দেখে নিন', 'Review calculation'), done: step4Done },
                { label: t('ওয়ালেট ব্যালেন্স (ডেলিভারি + প্যাকেজিং)', 'Wallet balance (Delivery + Packaging)'), done: step5Done },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-2 font-semibold ${
                    item.done ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 font-medium">
                {errorMsg}
              </div>
            )}

            {!step5Done && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 font-semibold">
                {deliveryZone && orderBalance < advanceOrderCharge
                  ? t(
                      `অর্ডার দিতে ওয়ালেটে আরও ${formatMoney(advanceOrderCharge - orderBalance, settings.currencySymbol)} প্রয়োজন। আগে ওয়ালেটে টাকা যোগ করুন।`,
                      `Add ${formatMoney(advanceOrderCharge - orderBalance, settings.currencySymbol)} to your wallet to place this order.`
                    )
                  : t(
                      'অর্ডার সাবমিট করতে আগে ডেলিভারি এলাকা বেছে নিন এবং ওয়ালেটে ডেলিভারি + প্যাকেজিং খরচ নিশ্চিত করুন।',
                      'Select a delivery zone and ensure sufficient wallet balance for Delivery + Packaging.'
                    )}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || !step5Done}
              onClick={handleSubmit}
              className="w-full py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-extrabold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShoppingCart className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? t('সাবমিট হচ্ছে...', 'Submitting...')
                  : !step5Done
                    ? deliveryZone && orderBalance < advanceOrderCharge
                      ? t('ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই', 'Insufficient Wallet Balance')
                      : t('ওয়ালেট ব্যালেন্স প্রয়োজন', 'Wallet Balance Required')
                    : t('ওয়ালেট থেকে কেটে অর্ডার কনফার্ম করুন', 'Deduct & Confirm Order')}
              </span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
