import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Loader2,
  LogIn,
  Search,
  Store,
  X,
} from 'lucide-react';
import {
  SellerApplication,
  SellerProfile,
  SellerStatusDoc,
  StoreSettings,
} from '../types';

interface SellerApplicationModalProps {
  open: boolean;
  onClose: () => void;
  settings: StoreSettings;
  categories: string[];
  isSignedIn?: boolean;
  onSignIn?: () => Promise<void>;
  defaultName?: string;
  defaultEmail?: string;
  defaultPhone?: string;
  myApplications?: SellerApplication[];
  sellerProfile?: SellerProfile | null;
  onOpenSellerPanel?: () => void;
  onLookupStatus?: (appId: string) => Promise<SellerStatusDoc | null>;
  onSubmitApplication: (payload: {
    applicantName: string;
    shopName: string;
    phone: string;
    email?: string;
    city: string;
    category: string;
    message?: string;
  }) => Promise<string>;
}

const STATUS_META = {
  pending: {
    label: 'অপেক্ষমাণ',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'আমাদের অ্যাডমিন টিম আপনার আবেদন যাচাই করছে। অনুমোদন হলে এখানে ও আপনার হোয়াটসঅ্যাপে জানানো হবে।',
  },
  approved: {
    label: 'অনুমোদিত',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: 'অভিনন্দন! আপনার শপের আবেদন মঞ্জুর হয়েছে।',
  },
  rejected: {
    label: 'বাতিল',
    badge: 'bg-red-50 text-red-700 border-red-200',
    desc: 'দুঃখিত, এই আবেদনটি বর্তমানে অনুমোদিত হয়নি। প্রয়োজনে অ্যাডমিনের সাথে যোগাযোগ করুন।',
  },
} as const;

export function SellerApplicationModal({
  open,
  onClose,
  settings,
  categories,
  isSignedIn = false,
  onSignIn,
  defaultName = '',
  defaultEmail = '',
  defaultPhone = '',
  myApplications = [],
  sellerProfile = null,
  onOpenSellerPanel,
  onLookupStatus,
  onSubmitApplication,
}: SellerApplicationModalProps) {
  const [tab, setTab] = useState<'apply' | 'status'>('apply');
  const [applicantName, setApplicantName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('ঢাকা');
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedCode, setSubmittedCode] = useState('');
  const [copied, setCopied] = useState(false);

  const [lookupInput, setLookupInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<SellerStatusDoc | null>(null);

  const categoryChoices =
    categories.filter((c) => c && c !== 'All').length > 0
      ? categories.filter((c) => c && c !== 'All')
      : ['গ্যাজেট', 'স্মার্টওয়াচ', 'ইয়ারবাডস', 'মোবাইল এক্সেসরিজ', 'অন্যান্য'];

  useEffect(() => {
    if (open) {
      setApplicantName((prev) => prev || defaultName);
      setEmail((prev) => prev || defaultEmail);
      setPhone((prev) => prev || defaultPhone);
      setCategory((prev) => prev || categoryChoices[0] || 'গ্যাজেট');
      setError('');
      setSubmittedCode('');
      setCopied(false);
      setLookupError('');
      setTab(
        sellerProfile?.status === 'active' || myApplications.length > 0 ? 'status' : 'apply'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultName, defaultEmail, defaultPhone]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = applicantName.trim();
    const cleanShop = shopName.trim();
    const cleanPhone = phone.trim();
    const cleanCity = city.trim();
    const cleanCategory = 'সকল পণ্য';

    if (!cleanName || !cleanShop || cleanPhone.length < 6 || !cleanCity) {
      setError('অনুগ্রহ করে নাম, শপের নাম, সঠিক মোবাইল নম্বর ও শহর পূরণ করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const code = await onSubmitApplication({
        applicantName: cleanName,
        shopName: cleanShop,
        phone: cleanPhone,
        email: email.trim() || undefined,
        city: cleanCity,
        category: cleanCategory,
        message: message.trim() || undefined,
      });
      setSubmittedCode(code);
      setShopName('');
      setMessage('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'আবেদন জমা দেওয়া যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!submittedCode) return;
    try {
      await navigator.clipboard.writeText(submittedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLookupStatus) return;
    const code = lookupInput.trim();
    if (!code) {
      setLookupError('আপনার আবেদন কোড (যেমন: slr-...) লিখুন।');
      return;
    }
    setLookingUp(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const res = await onLookupStatus(code);
      if (!res) {
        setLookupError('এই কোডে কোনো আবেদন পাওয়া যায়নি। কোডটি আবার যাচাই করুন।');
      } else {
        setLookupResult(res);
      }
    } catch {
      setLookupError('অবস্থা যাচাই করা যায়নি। একটু পর আবার চেষ্টা করুন।');
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1623]/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="seller-modal-title"
        className="w-full max-w-lg bg-white border border-[#EADFC9] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0B1623] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#FACC15] text-[#0B1623] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 id="seller-modal-title" className="text-base font-bold leading-snug">
                রিসেলার অ্যাকাউন্ট ({settings.storeName})
              </h2>
              <p className="text-[11px] text-[#CBD5E1]">
                আবেদন করুন, অবস্থা জানুন অথবা রিসেলার ড্যাশবোর্ডে প্রবেশ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-1.5 rounded-lg text-[#CBD5E1] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 border-b border-[#F0E6D2] bg-[#FBF6EB] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('apply')}
            className={`py-3 transition-colors border-b-2 ${
              tab === 'apply'
                ? 'border-[#0B1623] text-[#0B1623] bg-white'
                : 'border-transparent text-[#64748B] hover:text-[#0B1623]'
            }`}
          >
            নতুন আবেদন
          </button>
          <button
            type="button"
            onClick={() => setTab('status')}
            className={`py-3 transition-colors border-b-2 ${
              tab === 'status'
                ? 'border-[#0B1623] text-[#0B1623] bg-white'
                : 'border-transparent text-[#64748B] hover:text-[#0B1623]'
            }`}
          >
            আবেদনের অবস্থা / লগইন
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'status' ? (
            <div className="space-y-5">
              {/* Active Seller Access Card */}
              {sellerProfile?.status === 'active' && onOpenSellerPanel && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-emerald-900">
                        আপনার শপ &quot;{sellerProfile.shopName}&quot; সক্রিয়!
                      </p>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        এখন আপনি স্টোরের পণ্য শেয়ার, নিজের দামে অর্ডার সাবমিট ও লাভ ট্র্যাক করতে পারবেন।
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSellerPanel();
                    }}
                    className="w-full py-2.5 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                  >
                    রিসেলার ড্যাশবোর্ডে প্রবেশ করুন
                  </button>
                </div>
              )}

              {/* Logged-in user's own applications */}
              {isSignedIn ? (
                myApplications.length > 0 ? (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-[#0B1623]">আপনার জমা দেওয়া আবেদন</h3>
                    {myApplications.map((app) => {
                      const meta = STATUS_META[app.status];
                      return (
                        <div
                          key={app.id}
                          className="p-3.5 rounded-xl border border-[#EADFC9] bg-[#FBF6EB] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#0B1623]">{app.shopName}</p>
                            <span
                              className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#64748B]">কোড: {app.id}</p>
                          <p className="text-xs text-[#475569] leading-relaxed">{meta.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B] bg-[#FBF6EB] border border-[#F0E6D2] rounded-xl p-3.5">
                    এই গুগল অ্যাকাউন্ট থেকে এখনো কোনো আবেদন পাওয়া যায়নি। নিচে আবেদন কোড দিয়ে খুঁজুন অথবা নতুন আবেদন করুন।
                  </p>
                )
              ) : (
                onSignIn && (
                  <div className="p-4 rounded-xl border border-[#E6DFC9] bg-[#FFFDF7] space-y-2.5">
                    <p className="text-xs text-[#1E2D3D] leading-relaxed">
                      আপনার আবেদন অনুমোদিত হলে <strong>রিসেলার ড্যাশবোর্ডে প্রবেশ</strong> করতে Google দিয়ে লগইন করুন।
                    </p>
                    <button
                      type="button"
                      onClick={() => void onSignIn()}
                      className="w-full py-2.5 inline-flex items-center justify-center gap-2 text-xs font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B]"
                    >
                      <LogIn className="w-4 h-4" />
                      Google দিয়ে লগইন করুন
                    </button>
                  </div>
                )
              )}

              {/* Guest Application Code Lookup */}
              {onLookupStatus && (
                <form
                  onSubmit={handleLookup}
                  className="pt-4 border-t border-[#F0E6D2] space-y-2.5"
                >
                  <label className="block text-xs font-bold text-[#0B1623]">
                    আবেদন কোড দিয়ে অবস্থা দেখুন
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value)}
                      placeholder="যেমন: slr-abc123..."
                      className="flex-1 px-3 py-2 text-xs font-mono bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                    />
                    <button
                      type="submit"
                      disabled={lookingUp}
                      className="px-4 py-2 inline-flex items-center gap-1.5 text-xs font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] disabled:opacity-60"
                    >
                      {lookingUp ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      দেখুন
                    </button>
                  </div>
                  {lookupError && <p className="text-xs text-red-600">{lookupError}</p>}
                  {lookupResult && (
                    <div className="p-3.5 rounded-xl border border-[#EADFC9] bg-[#FBF6EB] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#0B1623]">{lookupResult.shopName}</p>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${STATUS_META[lookupResult.status].badge}`}
                        >
                          {STATUS_META[lookupResult.status].label}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B]">
                        {lookupResult.city} · সকল পণ্য
                      </p>
                      <p className="text-xs text-[#475569]">
                        {lookupResult.status === 'approved'
                          ? lookupResult.hasSellerAccount
                            ? 'আপনার রিসেলার ড্যাশবোর্ড চালু আছে। Google দিয়ে লগইন করে সরাসরি প্রবেশ করুন।'
                            : 'আপনার আবেদন অনুমোদিত! Google দিয়ে লগইন করে অ্যাডমিনকে হোয়াটসঅ্যাপে জানালে আপনার ড্যাশবোর্ড চালু করে দেওয়া হবে।'
                          : STATUS_META[lookupResult.status].desc}
                      </p>
                    </div>
                  )}
                </form>
              )}
            </div>
          ) : submittedCode ? (
            <div className="py-4 text-center space-y-3.5">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h3 className="text-lg font-bold text-[#0B1623]">আপনার আবেদন জমা হয়েছে!</h3>
              <div className="p-3 rounded-xl bg-[#FBF6EB] border border-[#EADFC9] inline-flex items-center gap-2">
                <span className="text-xs text-[#64748B]">আবেদন কোড:</span>
                <code className="text-xs font-mono font-bold text-[#0B1623]">{submittedCode}</code>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="p-1 rounded hover:bg-[#F0E6D2] text-[#0B1623]"
                  aria-label="কোড কপি করুন"
                >
                  {copied ? (
                    <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <p className="text-xs text-[#475569] max-w-sm mx-auto leading-relaxed">
                {isSignedIn
                  ? 'অ্যাডমিন অনুমোদন করলেই আপনার হেডার ও অ্যাকাউন্টে স্বয়ংক্রিয়ভাবে "রিসেলার ড্যাশবোর্ড" চালু হয়ে যাবে। পাশাপাশি আমাদের টিম হোয়াটসঅ্যাপেও জানাবে।'
                  : 'এই কোডটি সেভ করে রাখুন — "আবেদনের অবস্থা / লগইন" ট্যাবে যেকোনো সময় স্ট্যাটাস দেখতে পারবেন। অনুমোদন হলে আপনার মোবাইল/হোয়াটসঅ্যাপে জানানো হবে।'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 px-5 py-2.5 text-sm font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B]"
              >
                ঠিক আছে
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {!isSignedIn && onSignIn && (
                <div className="p-3 rounded-xl bg-[#FFFDF7] border border-[#E6DFC9] flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[#1E2D3D] leading-snug flex-1 min-w-[180px]">
                    <strong>পরামর্শ:</strong> Google লগইন করে আবেদন করলে অনুমোদনের সাথে সাথেই রিসেলার ড্যাশবোর্ড খুলে যাবে।
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="px-3 py-1.5 text-[11px] font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] shrink-0"
                  >
                    লগইন করুন
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                    আপনার নাম *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="যেমন: তানভীর আহমেদ"
                    className="w-full px-3.5 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                    শপ / বিজনেসের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="যেমন: টেক পয়েন্ট বিডি"
                    className="w-full px-3.5 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                    মোবাইল নম্বর *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                    ইমেইল (ঐচ্ছিক)
                  </label>
                  <input
                    type="email"
                    maxLength={150}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                  শহর / এলাকা *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="যেমন: ঢাকা, চট্টগ্রাম"
                  className="w-full px-3.5 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623]"
                />
                <p className="text-[11px] text-[#475569] mt-1">
                  রিসেলার হিসেবে কোনো নির্দিষ্ট বিভাগ নয়—আপনি স্টোরের সকল পণ্য নিয়ে কাজ করতে পারবেন।
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E2D3D] mb-1">
                  আপনার শপ বা পেজ সম্পর্কে সংক্ষেপে লিখুন (ঐচ্ছিক)
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="আপনার ফেসবুক পেজ/ওয়েবসাইট নাম বা কাজের অভিজ্ঞতা লিখুন..."
                  className="w-full px-3.5 py-2 text-sm bg-[#FFFDF7] text-[#0B1623] border border-[#DFD2B8] rounded-lg focus:outline-none focus:border-[#0B1623] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold bg-[#0B1623] text-white rounded-lg hover:bg-[#16273B] disabled:opacity-60 transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'আবেদন পাঠানো হচ্ছে...' : 'রিসেলার আবেদন জমা দিন'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
