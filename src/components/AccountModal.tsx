import { useEffect, useState } from 'react';
import { ArrowLeft, LogOut, MessageSquare, Package, Store, Truck, Wallet, X } from 'lucide-react';
import {
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  SellerApplication,
  SellerProfile,
  StoreSettings,
  SupportMessage,
  SupportType,
  UserProfile,
} from '../types';
import { formatMoney } from '../lib/media';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  orders: Order[];
  products?: Product[];
  supportMessages?: SupportMessage[];
  settings: StoreSettings;
  onSaveProfile: (updates: {
    displayName: string;
    phone: string;
    address: string;
  }) => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onSubmitSupport?: (payload: {
    type: SupportType;
    productId: string;
    productTitle: string;
    rating: number;
    subject: string;
    message: string;
    senderPhone: string;
  }) => Promise<void>;
  sellerProfile?: SellerProfile | null;
  mySellerApplications?: SellerApplication[];
  onOpenSellerPanel?: () => void;
  onOpenBecomeSeller?: () => void;
  onSignOut: () => Promise<void>;
}

const ORDER_STATUS_BN: Record<OrderStatus, string> = {
  pending: 'অপেক্ষমাণ',
  confirmed: 'নিশ্চিত',
  shipped: 'পাঠানো হয়েছে',
  delivered: 'ডেলিভারি সম্পন্ন',
  cancelled: 'বাতিল',
};

const PAYMENT_STATUS_BN: Record<PaymentStatus, string> = {
  unpaid: 'অপরিশোধিত',
  cash_collected: 'ক্যাশ সংগৃহীত',
  paid: 'পরিশোধিত',
  refunded: 'ফেরত দেওয়া হয়েছে',
};

const ROLE_BN: Record<string, string> = {
  admin: 'অ্যাডমিন',
  manager: 'ম্যানেজার',
  customer: 'ক্রেতা',
};

export function AccountModal({
  open,
  onClose,
  userProfile,
  orders,
  products = [],
  supportMessages = [],
  settings,
  onSaveProfile,
  onCancelOrder,
  onSubmitSupport,
  sellerProfile = null,
  mySellerApplications = [],
  onOpenSellerPanel,
  onOpenBecomeSeller,
  onSignOut,
}: AccountModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [activeSection, setActiveSection] = useState<'orders' | 'support'>('orders');
  const [supportType, setSupportType] = useState<SupportType>('message');
  const [supportProductId, setSupportProductId] = useState('');
  const [supportRating, setSupportRating] = useState('5');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportBody, setSupportBody] = useState('');
  const [sendingSupport, setSendingSupport] = useState(false);
  const [supportSuccess, setSupportSuccess] = useState('');

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || '');
      setPhone(userProfile.phone || '');
      setAddress(userProfile.address || '');
    }
  }, [userProfile]);

  if (!open || !userProfile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitSupport || !supportSubject.trim() || !supportBody.trim()) return;
    const selectedProduct = products.find((p) => p.id === supportProductId);
    setSendingSupport(true);
    setSupportSuccess('');
    try {
      await onSubmitSupport({
        type: supportType,
        productId: selectedProduct?.id || '',
        productTitle: selectedProduct?.title || '',
        rating: supportType === 'review' ? Math.min(5, Math.max(1, Number(supportRating) || 5)) : 0,
        subject: supportSubject.trim(),
        message: supportBody.trim(),
        senderPhone: phone.trim(),
      });
      setSupportSubject('');
      setSupportBody('');
      setSupportSuccess('আপনার বার্তা সাপোর্ট টিমের কাছে পাঠানো হয়েছে।');
    } finally {
      setSendingSupport(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1623]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="কাস্টমার অ্যাকাউন্ট ও অর্ডার"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white border border-[#EADFC9] rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADFC9]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#DFD2B8] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#F5EFE0] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              পেছনে যান
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#64748B] truncate">
                {userProfile.email} · ভূমিকা: {ROLE_BN[userProfile.role] || userProfile.role}
              </p>
              <h2 className="text-lg font-semibold text-[#0B1623] truncate">
                অ্যাকাউন্ট, অর্ডার ও সাপোর্ট
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#DFD2B8] bg-[#FBF6EB] rounded-lg text-[#0B1623] hover:bg-[#F5EFE0] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="অ্যাকাউন্ট উইন্ডো বন্ধ করুন"
              className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#EADFC9] text-[#475569] hover:text-[#0B1623] hover:bg-[#F6F3FC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-5 gap-6">
          {/* Delivery Profile + Loyalty Wallet */}
          <div className="md:col-span-2 space-y-5">
            <div className="p-4 rounded-xl border border-[#EADFC9] bg-[#FBF6EB] space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                  <Wallet className="w-3.5 h-3.5 text-[#FF6F00]" />
                  ওয়ালেট ক্যাশব্যাক
                </span>
                <span className="text-sm font-mono font-semibold text-[#0B1623]">
                  {formatMoney(userProfile.cashBalance ?? 0, settings.currencySymbol)}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                অর্ডার সম্পন্ন হলে আপনার ক্যাশব্যাক সরাসরি এই ওয়ালেটে যোগ হবে।
              </p>
            </div>

            {sellerProfile?.status === 'active' && onOpenSellerPanel ? (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-emerald-900">
                      {sellerProfile.shopName} (সক্রিয় রিসেলার)
                    </h3>
                    <p className="text-[11px] text-emerald-800">
                      আপনার আবেদন অনুমোদিত! অর্ডার করুন ও লাভ ট্র্যাক করুন
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSellerPanel();
                  }}
                  className="w-full py-2 px-3 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                >
                  রিসেলার ড্যাশবোর্ডে প্রবেশ করুন
                </button>
              </div>
            ) : onOpenBecomeSeller ? (
              <div className="p-4 rounded-xl border border-[#E6DFC9] bg-[#FFFDF7] space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#0B1623] text-[#FACC15] flex items-center justify-center shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0B1623]">রিসেলার অ্যাকাউন্ট</h3>
                    <p className="text-[11px] text-[#475569]">
                      {mySellerApplications.some((a) => a.status === 'pending')
                        ? 'আপনার একটি আবেদন যাচাইয়ের অপেক্ষায় আছে'
                        : 'আমাদের পণ্য রিসেল করে ঘরে বসে আয় করুন'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenBecomeSeller}
                  className="w-full py-2 px-3 text-xs font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] transition-colors"
                >
                  {mySellerApplications.length > 0
                    ? 'আবেদনের অবস্থা দেখুন'
                    : 'রিসেলার হওয়ার আবেদন করুন'}
                </button>
              </div>
            ) : null}

            <form onSubmit={handleSave} className="space-y-3">
              <h3 className="text-sm font-semibold text-[#0B1623]">ডেলিভারি প্রোফাইল</h3>
              <div>
                <label className="block text-xs text-[#475569] mb-1">নাম</label>
                <input
                  type="text"
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#475569] mb-1">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 1XXX-XXXXXX"
                  className="w-full px-3 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] placeholder:text-[#788596] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#475569] mb-1">ঠিকানা</label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="আপনার ডেলিভারি ঠিকানা"
                  className="w-full px-3 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] placeholder:text-[#788596] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#FF6F00]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 text-xs font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E56200] disabled:opacity-60"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}
              </button>
              {savedNotice && (
                <p className="text-xs text-emerald-700">প্রোফাইল সফলভাবে সংরক্ষিত হয়েছে।</p>
              )}
            </form>
          </div>

          {/* Orders & Support */}
          <div className="md:col-span-3 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-[#F6F3FC] border border-[#EADFC9] rounded-lg">
              <button
                type="button"
                onClick={() => setActiveSection('orders')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeSection === 'orders'
                    ? 'bg-[#FF6F00] text-white'
                    : 'text-[#475569] hover:text-[#0B1623]'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                আমার অর্ডার ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('support')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeSection === 'support'
                    ? 'bg-[#FF6F00] text-white'
                    : 'text-[#475569] hover:text-[#0B1623]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                সাপোর্ট ও রিভিউ ({supportMessages.length})
              </button>
            </div>

            {activeSection === 'orders' ? (
              orders.length === 0 ? (
                <div className="p-8 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] text-center">
                  <p className="text-sm text-[#475569]">এখনো কোনো অর্ডার করা হয়নি।</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="p-4 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-mono font-semibold text-[#0B1623]">
                            #{order.orderNumber}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            অবস্থা:{' '}
                            <span className="font-medium text-[#0B1623]">
                              {ORDER_STATUS_BN[order.orderStatus]}
                            </span>
                            {' · '}
                            পেমেন্ট:{' '}
                            <span className="font-medium text-[#0B1623]">
                              {PAYMENT_STATUS_BN[order.paymentStatus]}
                            </span>
                          </p>
                        </div>
                        <p className="text-sm font-mono font-semibold tabular-nums text-[#0B1623]">
                          {formatMoney(order.totalAmount, settings.currencySymbol)}
                        </p>
                      </div>

                      <div className="text-xs text-[#1E2D3D] space-y-1 border-t border-[#E5DFF3] pt-2">
                        {order.items.map((item, idx) => (
                          <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                            <span className="truncate">
                              {item.quantity}x {item.title}
                              {item.selectedColor ? ` (${item.selectedColor})` : ''}
                            </span>
                            <span className="font-mono tabular-nums shrink-0">
                              {formatMoney(item.price * item.quantity, settings.currencySymbol)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {(order.courierTrackingId || (order.walletUsedAmount ?? 0) > 0) && (
                        <div className="pt-2 border-t border-[#E5DFF3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          {order.courierTrackingId && (
                            <span className="inline-flex items-center gap-1.5 text-[#0B1623] bg-[#FFF3E6] border border-[#FED7AA] rounded-md px-2 py-1 font-mono">
                              <Truck className="w-3 h-3" />
                              {order.courierName || 'কুরিয়ার'}: {order.courierTrackingId}
                            </span>
                          )}
                          {(order.walletUsedAmount ?? 0) > 0 && (
                            <span className="text-emerald-700 font-medium">
                              ওয়ালেট ব্যবহার:{' '}
                              {formatMoney(order.walletUsedAmount || 0, settings.currencySymbol)}
                            </span>
                          )}
                        </div>
                      )}

                      {order.orderStatus === 'pending' && (
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void onCancelOrder(order.id)}
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            অর্ডার বাতিল করুন
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-4">
                {onSubmitSupport && (
                  <form
                    onSubmit={handleSupportSubmit}
                    className="p-4 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#0B1623]">
                      সাপোর্ট মেসেজ বা পণ্যের রিভিউ পাঠান
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={supportType}
                        onChange={(e) => setSupportType(e.target.value as SupportType)}
                        className="px-3 py-2 text-xs border border-[#DFD2B8] rounded-lg bg-white text-[#0B1623]"
                      >
                        <option value="message">সাপোর্ট মেসেজ</option>
                        <option value="review">পণ্যের রিভিউ / মন্তব্য</option>
                      </select>
                      {supportType === 'review' ? (
                        <select
                          value={supportRating}
                          onChange={(e) => setSupportRating(e.target.value)}
                          className="px-3 py-2 text-xs border border-[#DFD2B8] rounded-lg bg-white text-[#0B1623]"
                        >
                          <option value="5">৫ স্টার</option>
                          <option value="4">৪ স্টার</option>
                          <option value="3">৩ স্টার</option>
                          <option value="2">২ স্টার</option>
                          <option value="1">১ স্টার</option>
                        </select>
                      ) : (
                        <select
                          value={supportProductId}
                          onChange={(e) => setSupportProductId(e.target.value)}
                          className="px-3 py-2 text-xs border border-[#DFD2B8] rounded-lg bg-white text-[#0B1623]"
                        >
                          <option value="">সাধারণ প্রশ্ন (পণ্য ছাড়া)</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {supportType === 'review' && (
                      <select
                        value={supportProductId}
                        onChange={(e) => setSupportProductId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-[#DFD2B8] rounded-lg bg-white text-[#0B1623]"
                      >
                        <option value="">পণ্য নির্বাচন করুন (ঐচ্ছিক)</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={supportSubject}
                      onChange={(e) => setSupportSubject(e.target.value)}
                      placeholder="বিষয় লিখুন..."
                      className="w-full px-3 py-2 text-xs bg-white text-[#0B1623] placeholder:text-[#788596] border border-[#DFD2B8] rounded-lg"
                    />
                    <textarea
                      rows={2}
                      required
                      maxLength={1200}
                      value={supportBody}
                      onChange={(e) => setSupportBody(e.target.value)}
                      placeholder="আপনার বার্তা বা রিভিউ লিখুন..."
                      className="w-full px-3 py-2 text-xs bg-white text-[#0B1623] placeholder:text-[#788596] border border-[#DFD2B8] rounded-lg"
                    />
                    <div className="flex items-center justify-between gap-2">
                      {supportSuccess ? (
                        <p className="text-xs text-emerald-700">{supportSuccess}</p>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        disabled={sendingSupport}
                        className="px-4 py-2 text-xs font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E56200] disabled:opacity-60"
                      >
                        {sendingSupport ? 'পাঠানো হচ্ছে...' : 'পাঠিয়ে দিন'}
                      </button>
                    </div>
                  </form>
                )}

                {supportMessages.length > 0 && (
                  <div className="space-y-2.5">
                    {supportMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="p-3.5 rounded-xl border border-[#EADFC9] bg-[#FFFDF7] space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0B1623]">{msg.subject}</span>
                          <span className="text-[#64748B]">
                            {msg.status === 'resolved'
                              ? 'সমাধান হয়েছে'
                              : msg.status === 'replied'
                                ? 'উত্তর দেওয়া হয়েছে'
                                : 'অপেক্ষমাণ'}
                          </span>
                        </div>
                        <p className="text-[#1E2D3D]">{msg.message}</p>
                        {msg.adminReply && (
                          <div className="mt-2 p-2.5 rounded-lg bg-[#FFF3E6] border border-[#FED7AA] text-[#0B1623]">
                            অ্যাডমিন উত্তর: {msg.adminReply}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
