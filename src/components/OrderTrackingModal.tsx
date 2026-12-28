import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { buildTrackingDocId, SavedGuestOrderRef } from '../lib/commerce';
import { formatMoney } from '../lib/media';
import { OrderStatus, OrderTrackingDoc, StoreSettings } from '../types';

interface OrderTrackingModalProps {
  open: boolean;
  onClose: () => void;
  settings: StoreSettings;
  recentOrders: SavedGuestOrderRef[];
  initialLookup?: { orderNumber: string; phone: string } | null;
}

const STEPS: Array<{ status: OrderStatus; label: string; desc: string }> = [
  { status: 'pending', label: 'অপেক্ষমাণ', desc: 'অর্ডার গ্রহণ করা হয়েছে' },
  { status: 'confirmed', label: 'নিশ্চিত', desc: 'প্যাকিং ও প্রস্তুত হচ্ছে' },
  { status: 'shipped', label: 'পাঠানো হয়েছে', desc: 'কুরিয়ারে হস্তান্তর হয়েছে' },
  { status: 'delivered', label: 'ডেলিভারি সম্পন্ন', desc: 'ক্রেতার হাতে পৌঁছেছে' },
];

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  unpaid: 'অপরিশোধিত',
  cash_collected: 'ক্যাশ সংগৃহীত',
  paid: 'পরিশোধিত',
  refunded: 'ফেরত দেওয়া হয়েছে',
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cod: 'ক্যাশ অন ডেলিভারি',
  cash_counter: 'দোকান থেকে পিকআপ',
  wallet: 'ওয়ালেট ক্যাশ',
  mobile_banking: 'মোবাইল ব্যাংকিং',
};

const PROVIDER_LABEL: Record<string, string> = {
  bkash: 'বিকাশ',
  nagad: 'নগদ',
  rocket: 'রকেট',
};

export function OrderTrackingModal({
  open,
  onClose,
  settings,
  recentOrders,
  initialLookup,
}: OrderTrackingModalProps) {
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<OrderTrackingDoc | null>(null);

  const performLookup = async (rawOrder: string, rawPhone: string) => {
    const ord = rawOrder.trim();
    const ph = rawPhone.trim();
    setErrorMsg('');
    setResult(null);

    const trackId = buildTrackingDocId(ord, ph);
    if (!trackId) {
      setErrorMsg('অনুগ্রহ করে সঠিক অর্ডার নম্বর (যেমন: GB-123456) ও মোবাইল নম্বর লিখুন।');
      return;
    }

    setLoading(true);
    try {
      const snap = await getDoc(doc(db, 'orderTracking', trackId));
      if (!snap.exists()) {
        setErrorMsg('এই অর্ডার নম্বর ও মোবাইল নম্বরের সাথে কোনো অর্ডার পাওয়া যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।');
        return;
      }
      setResult({ ...(snap.data() as OrderTrackingDoc), id: snap.id });
    } catch {
      setErrorMsg('এই মুহূর্তে অর্ডার ট্র্যাক করা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (initialLookup?.orderNumber && initialLookup?.phone) {
      setOrderNumber(initialLookup.orderNumber);
      setPhone(initialLookup.phone);
      void performLookup(initialLookup.orderNumber, initialLookup.phone);
    }
  }, [open, initialLookup]);

  if (!open) return null;

  const activeStepIndex = result
    ? result.orderStatus === 'cancelled'
      ? -1
      : STEPS.findIndex((s) => s.status === result.orderStatus)
    : -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1623]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="অর্ডার ট্র্যাক করুন"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#EADFC9] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADFC9]">
          <div className="flex items-center gap-2.5">
            <Truck className="w-5 h-5 text-[#FF6F00]" />
            <div>
              <h2 className="text-base font-semibold text-[#0B1623]">লাইভ অর্ডার ট্র্যাকিং</h2>
              <p className="text-xs text-[#64748B]">
                লগইন ছাড়াই অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে অবস্থা জানুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ট্র্যাকিং বন্ধ করুন"
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#EADFC9] text-[#475569] hover:text-[#0B1623] hover:bg-[#FBF6EB]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void performLookup(orderNumber, phone);
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  অর্ডার নম্বর
                </label>
                <input
                  type="text"
                  required
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                  placeholder="যেমন: GB-123456"
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#FBF6EB] text-[#0B1623] border border-[#EADFC9] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  মোবাইল নম্বর
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FBF6EB] text-[#0B1623] border border-[#EADFC9] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E65C00] disabled:opacity-60 transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  খুঁজে দেখা হচ্ছে...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  অর্ডার খুঁজুন
                </>
              )}
            </button>
          </form>

          {recentOrders.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#64748B]">আপনার সাম্প্রতিক অর্ডার:</p>
              <div className="flex flex-wrap gap-2">
                {recentOrders.slice(0, 4).map((ref) => (
                  <button
                    key={`${ref.orderNumber}-${ref.phone}`}
                    type="button"
                    onClick={() => {
                      setOrderNumber(ref.orderNumber);
                      setPhone(ref.phone);
                      void performLookup(ref.orderNumber, ref.phone);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-md hover:bg-[#EFE6D4]"
                  >
                    <Package className="w-3 h-3" />#{ref.orderNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="border border-[#EADFC9] rounded-xl p-5 bg-[#FFFDF7] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DFF3] pb-3.5">
                <div>
                  <p className="text-xs text-[#64748B]">অর্ডার নম্বর</p>
                  <p className="text-lg font-mono font-bold text-[#0B1623]">
                    #{result.orderNumber}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">
                    গ্রাহক: {result.customerLabel} ·{' '}
                    {result.deliveryZone === 'outside_dhaka' ? 'ঢাকার বাইরে' : 'ঢাকার ভেতরে'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#64748B]">সর্বমোট বিল</p>
                  <p className="text-lg font-mono font-bold tabular-nums text-[#FF6F00]">
                    {formatMoney(result.totalAmount, settings.currencySymbol)}
                  </p>
                  <p className="text-[11px] font-medium text-[#334155] mt-0.5">
                    {PAYMENT_STATUS_LABEL[result.paymentStatus] || result.paymentStatus}
                  </p>
                </div>
              </div>

              {result.orderStatus === 'cancelled' ? (
                <div className="flex items-center gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  <XCircle className="w-5 h-5 shrink-0" />
                  <span>এই অর্ডারটি বাতিল করা হয়েছে। কোনো প্রশ্ন থাকলে আমাদের সাথে যোগাযোগ করুন।</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {STEPS.map((step, idx) => {
                    const isCompleted = idx < activeStepIndex || result.orderStatus === 'delivered';
                    const isCurrent = idx === activeStepIndex && result.orderStatus !== 'delivered';
                    return (
                      <div key={step.status} className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                              isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : isCurrent
                                  ? 'bg-[#FF6F00] border-[#FF6F00] text-white'
                                  : 'bg-white border-[#EADFC9] text-[#9B8FC0]'
                            }`}
                          >
                            {isCompleted ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                          </div>
                          {idx < STEPS.length - 1 && (
                            <div
                              className={`w-0.5 h-6 mt-1 ${
                                idx < activeStepIndex ? 'bg-emerald-500' : 'bg-[#EADFC9]'
                              }`}
                            />
                          )}
                        </div>
                        <div className="pt-0.5">
                          <p
                            className={`text-sm font-semibold ${
                              isCompleted || isCurrent ? 'text-[#0B1623]' : 'text-[#64748B]'
                            }`}
                          >
                            {step.label}
                          </p>
                          <p className="text-xs text-[#64748B]">{step.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-[#E5DFF3] pt-3.5 space-y-2 text-xs text-[#334155]">
                <p>
                  <span className="text-[#64748B]">পণ্য ({result.itemCount}টি):</span>{' '}
                  {result.itemsSummary}
                </p>
                <p>
                  <span className="text-[#64748B]">পেমেন্ট মাধ্যম:</span>{' '}
                  {PAYMENT_METHOD_LABEL[result.paymentMethod] || result.paymentMethod}
                  {result.mobilePaymentProvider
                    ? ` (${PROVIDER_LABEL[result.mobilePaymentProvider] || result.mobilePaymentProvider})`
                    : ''}
                  {result.transactionId ? ` · TrxID: ${result.transactionId}` : ''}
                </p>
                {result.courierTrackingId && (
                  <p className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-[#0B1623] font-mono">
                    <Truck className="w-3.5 h-3.5" />
                    {result.courierName || 'কুরিয়ার'}: {result.courierTrackingId}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
