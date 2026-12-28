import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Building2,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mail,
  MessageSquare,
  Mic,
  Paperclip,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Smile,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AdminSystemConfig,
  AuditLog,
  CashTransaction,
  Coupon,
  CouponDiscountType,
  NotificationLinkTarget,
  NotificationType,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  StoreNotification,
  StoreSettings,
  SupportMessage,
  SupportStatus,
  UserProfile,
  WhatsAppContact,
} from '../../types';
import { auth } from '../../lib/firebase';
import { createCleanId, formatMoney, sanitizeExternalUrl, uploadImageAsset } from '../../lib/media';
import { ProductMediaArtwork } from '../ProductMediaArtwork';

async function readJsonSafe<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error('সার্ভার থেকে সঠিক উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('অডিও প্রক্রিয়াকরণ ব্যর্থ হয়েছে।'));
    reader.readAsDataURL(blob);
  });
}

interface UploadedFileEntry {
  id?: string;
  name: string;
  url: string;
  sizeBytes: number;
  updatedAt: string;
}

export function getTimestampMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return null;
}

export function SalesSevenDayChart({
  orders,
  currencySymbol,
}: {
  orders: Order[];
  currencySymbol: string;
}) {
  const days = useMemo(() => {
    const result: Array<{
      key: string;
      label: string;
      total: number;
      count: number;
    }> = [];
    const now = new Date();
    const dayNamesBn = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      result.push({
        key,
        label: dayNamesBn[d.getDay()],
        total: 0,
        count: 0,
      });
    }

    for (const order of orders) {
      if (order.orderStatus === 'cancelled') continue;
      const ms = getTimestampMs(order.createdAt);
      if (!ms) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const bucket = result.find((r) => r.key === key);
      if (bucket) {
        bucket.total += order.totalAmount || 0;
        bucket.count += 1;
      }
    }
    return result;
  }, [orders]);

  const maxTotal = Math.max(1, ...days.map((d) => d.total));
  const sevenDaySum = days.reduce((s, d) => s + d.total, 0);

  return (
    <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#1D1829]">গত ৭ দিনের সেলস</h2>
          <p className="text-xs text-[#6E6687]">লাইভ অর্ডার ডেটা থেকে হিসাবকৃত</p>
        </div>
        <p className="text-sm font-mono font-semibold tabular-nums text-[#7C3AED]">
          {formatMoney(sevenDaySum, currencySymbol)}
        </p>
      </div>

      <div className="grid grid-cols-7 gap-2.5 items-end h-36 pt-3">
        {days.map((day) => {
          const pct = day.total > 0 ? Math.max(12, Math.round((day.total / maxTotal) * 100)) : 6;
          return (
            <div key={day.key} className="flex flex-col items-center gap-2 h-full justify-end group">
              <div
                title={`${day.key}: ${formatMoney(day.total, currencySymbol)} (${day.count}টি অর্ডার)`}
                className="w-full flex-1 flex items-end"
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-md transition-colors ${
                    day.total > 0
                      ? 'bg-[#7C3AED] group-hover:bg-[#6D28D9]'
                      : 'bg-[#EDE7FA]'
                  }`}
                />
              </div>
              <span className="text-[11px] text-[#6E6687] whitespace-nowrap">{day.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 1. MEDIA LIBRARY TAB
export function MediaLibraryTab({
  products,
  onToast,
}: {
  products: Product[];
  onToast: (msg: string) => void;
}) {
  const [files, setFiles] = useState<UploadedFileEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const fetchUploads = useCallback(async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/uploads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { files?: UploadedFileEntry[] };
        setFiles(Array.isArray(data.files) ? data.files : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUploads();
  }, [fetchUploads]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;
    setUploading(true);
    try {
      for (const file of selected.slice(0, 5)) {
        await uploadImageAsset(file);
      }
      await fetchUploads();
      onToast('ছবি স্থায়ী ক্লাউড স্টোরেজে আপলোড সম্পন্ন হয়েছে');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ছবি আপলোড করতে সমস্যা হয়েছে');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteFile = async (file: UploadedFileEntry) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const targetId = file.id || file.name;
    const res = await fetch(`/api/uploads/${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchUploads();
      onToast('ছবিটি লাইব্রেরি থেকে মুছে ফেলা হয়েছে');
    } else {
      onToast('ছবিটি মুছতে সমস্যা হয়েছে');
    }
  };

  const handleCopy = (url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedUrl(url);
    onToast('লিঙ্ক কপি হয়েছে');
    setTimeout(() => setCopiedUrl(''), 2000);
  };

  const productDriveVideos = products.filter((p) => Boolean(p.videoLink?.trim()));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-[#1D1829]">মিডিয়া লাইব্রেরি</h2>
          <p className="text-xs text-[#574F6E] mt-0.5">
            গ্যালারি থেকে ছবি আপলোড করুন, আপলোডকৃত ফাইলের লিংক কপি করুন এবং পণ্যের ড্রাইভ ভিডিও দেখুন।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => void fetchUploads()}
            className="px-3 py-2 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg hover:bg-[#EDE7FA] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            রিফ্রেশ
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploading ? 'আপলোড হচ্ছে...' : 'গ্যালারি থেকে ছবি আপলোড'}
          </button>
        </div>
      </div>

      {/* Uploaded Images Grid */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#7C3AED]" />
          আপলোডকৃত ছবি ({files.length})
        </h3>
        {loading ? (
          <p className="text-xs text-[#6E6687] py-8 text-center">লাইব্রেরি লোড হচ্ছে...</p>
        ) : files.length === 0 ? (
          <p className="text-xs text-[#6E6687] py-8 text-center">
            এখনো গ্যালারি থেকে কোনো ছবি আপলোড করা হয়নি।
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {files.map((file) => (
              <div
                key={file.id || file.url || file.name}
                className="bg-[#F8F6FD] border border-[#DDD5F0] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#F4F0FC]">
                  <ProductMediaArtwork src={file.url} alt={file.name} />
                </div>
                <div className="p-2.5 space-y-2 text-xs">
                  <p className="font-mono text-[11px] text-[#3D3554] truncate">{file.name}</p>
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(file.url)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#D8CFF0] bg-white text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                    >
                      {copiedUrl === file.url ? (
                        <Check className="w-3 h-3 text-emerald-700" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedUrl === file.url ? 'কপি হয়েছে' : 'লিংক কপি'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteFile(file)}
                      aria-label={`${file.name} মুছুন`}
                      className="p-1.5 text-[#6E6687] hover:text-red-600 border border-[#DDD5F0] bg-white rounded-md"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Product Drive Video Links */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
          <Video className="w-4 h-4 text-[#7C3AED]" />
          পণ্যের গুগল ড্রাইভ ও ভিডিও লিংক ({productDriveVideos.length})
        </h3>
        {productDriveVideos.length === 0 ? (
          <p className="text-xs text-[#6E6687] py-4">
            কোনো পণ্যে এখনো ড্রাইভ বা ভিডিও লিংক যুক্ত করা হয়নি।
          </p>
        ) : (
          <div className="divide-y divide-[#EEEAF8]">
            {productDriveVideos.map((prod) => {
              const safeVideo = sanitizeExternalUrl(prod.videoLink);
              return (
                <div
                  key={prod.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#1D1829]">{prod.title}</p>
                    <p className="font-mono text-[#6E6687] truncate">{prod.videoLink}</p>
                  </div>
                  {safeVideo && (
                    <a
                      href={safeVideo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA] shrink-0"
                    >
                      ভিডিও খুলুন
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// 2. MARKETING & COUPONS TAB
export function MarketingTab({
  coupons,
  settings,
  onSaveCoupon,
  onDeleteCoupon,
  onSaveSettings,
  onToast,
}: {
  coupons: Coupon[];
  settings: StoreSettings;
  onSaveCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (couponId: string) => Promise<void>;
  onSaveSettings: (next: StoreSettings) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<CouponDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderAmount, setMinOrderAmount] = useState('500');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('500');
  const [expiresAtText, setExpiresAtText] = useState('');
  const [announcementDraft, setAnnouncementDraft] = useState(settings.announcement);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAnnouncementDraft(settings.announcement);
  }, [settings.announcement]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 2 || !title.trim()) return;
    setSaving(true);
    try {
      await onSaveCoupon({
        id: createCleanId('cpn'),
        code: cleanCode.slice(0, 32),
        title: title.trim().slice(0, 100),
        discountType,
        discountValue: Math.max(0, Number(discountValue) || 0),
        minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        maxDiscountAmount: Math.max(0, Number(maxDiscountAmount) || 0),
        usageCount: 0,
        isActive: true,
        expiresAtText: expiresAtText.trim().slice(0, 40),
      });
      setCode('');
      setTitle('');
      setExpiresAtText('');
      onToast(`কুপন "${cleanCode}" তৈরি হয়েছে`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Announcement / Offer Banner Quick Update */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSaveSettings({ ...settings, announcement: announcementDraft.trim() });
          onToast('অফার ঘোষণা বার্তা আপডেট হয়েছে');
        }}
        className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs"
      >
        <h2 className="text-base font-semibold text-[#1D1829]">শীর্ষ অফার ও ঘোষণা বার্তা</h2>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={200}
            value={announcementDraft}
            onChange={(e) => setAnnouncementDraft(e.target.value)}
            placeholder="যেমন: ঈদ অফারে ১০% ছাড়! কোড: BIRD10"
            className="flex-1 px-3.5 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] whitespace-nowrap"
          >
            অফার আপডেট করুন
          </button>
        </div>
      </form>

      {/* Create Coupon */}
      <form
        onSubmit={handleCreateCoupon}
        className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
      >
        <div>
          <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#7C3AED]" />
            নতুন ডিসকাউন্ট কুপন তৈরি করুন
          </h2>
          <p className="text-xs text-[#574F6E] mt-0.5">
            সক্রিয় কুপন ক্রেতারা সরাসরি শপিং ব্যাগে ব্যবহার করে ছাড় পাবেন।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">কুপন কোড</label>
            <input
              type="text"
              required
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="BIRD10"
              className="w-full px-3 py-2 text-xs font-mono uppercase bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">অফার শিরোনাম</label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="বিশেষ ১০% ছাড়"
              className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">ছাড়ের ধরন</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
              className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="percent">শতাংশ (%)</option>
              <option value="fixed">নির্দিষ্ট টাকা ({settings.currencySymbol})</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">
              ছাড়ের পরিমাণ ({discountType === 'percent' ? '%' : settings.currencySymbol})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">
              ন্যূনতম অর্ডার ({settings.currencySymbol})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-[#574F6E] mb-1">মেয়াদ (ঐচ্ছিক)</label>
            <input
              type="text"
              maxLength={40}
              value={expiresAtText}
              onChange={(e) => setExpiresAtText(e.target.value)}
              placeholder="৩১ ডিসেম্বর ২০২৬"
              className="w-full px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-[#574F6E]">সর্বোচ্চ ছাড় সীমা (০ = সীমাহীন):</label>
            <input
              type="number"
              min="0"
              value={maxDiscountAmount}
              onChange={(e) => setMaxDiscountAmount(e.target.value)}
              className="w-24 px-2.5 py-1 text-xs font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            কুপন যোগ করুন
          </button>
        </div>
      </form>

      {/* Coupons List */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                <th className="py-3 px-4">কোড ও অফার</th>
                <th className="py-3 px-4">ছাড়</th>
                <th className="py-3 px-4">ন্যূনতম বিল</th>
                <th className="py-3 px-4">অবস্থা</th>
                <th className="py-3 px-4 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEAF8] text-xs">
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#6E6687]">
                    এখনো কোনো কুপন তৈরি করা হয়নি।
                  </td>
                </tr>
              ) : (
                coupons.map((cpn) => (
                  <tr key={cpn.id} className="hover:bg-[#F8F6FD]">
                    <td className="py-3 px-4">
                      <p className="font-mono font-semibold text-[#1D1829]">{cpn.code}</p>
                      <p className="text-[#6E6687]">{cpn.title}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#1D1829]">
                      {cpn.discountType === 'percent'
                        ? `${cpn.discountValue}%`
                        : formatMoney(cpn.discountValue, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#3D3554]">
                      {formatMoney(cpn.minOrderAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          void onSaveCoupon({ ...cpn, isActive: !cpn.isActive }).then(() =>
                            onToast('কুপন অবস্থা আপডেট হয়েছে')
                          )
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border ${
                          cpn.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-[#D8CFF0] bg-[#F7F4FD] text-[#6E6687]'
                        }`}
                      >
                        {cpn.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void onDeleteCoupon(cpn.id).then(() => onToast('কুপন মুছে ফেলা হয়েছে'))
                        }
                        className="p-1.5 text-[#6E6687] hover:text-red-600"
                        aria-label={`${cpn.code} মুছুন`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// 3. REPORT & ANALYTICS TAB
export function AnalyticsTab({
  products,
  orders,
  users,
  settings,
  onToast,
}: {
  products: Product[];
  orders: Order[];
  users: UserProfile[];
  settings: StoreSettings;
  onToast: (msg: string) => void;
}) {
  const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
  const totalRevenue = validOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const avgOrder = validOrders.length > 0 ? totalRevenue / validOrders.length : 0;

  const statusCounts: Record<OrderStatus, number> = {
    pending: 0,
    confirmed: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const o of orders) {
    statusCounts[o.orderStatus] = (statusCounts[o.orderStatus] || 0) + 1;
  }

  const topProducts = useMemo(() => {
    const map = new Map<string, { title: string; qty: number; revenue: number }>();
    for (const o of validOrders) {
      for (const item of o.items) {
        const prev = map.get(item.productId) || { title: item.title, qty: 0, revenue: 0 };
        prev.qty += item.quantity;
        prev.revenue += item.price * item.quantity;
        map.set(item.productId, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [validOrders]);

  const exportCsv = () => {
    const header = ['OrderNumber', 'Customer', 'Phone', 'Status', 'Payment', 'Total', 'Collected'];
    const rows = orders.map((o) => [
      o.orderNumber,
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      `"${(o.customerPhone || '').replace(/"/g, '""')}"`,
      o.orderStatus,
      o.paymentStatus,
      o.totalAmount,
      o.cashCollectedAmount,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gadgets-bird-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('CSV রিপোর্ট ডাউনলোড হয়েছে');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#1D1829]">রিপোর্ট ও অ্যাডভান্সড অ্যানালিটিক্স</h2>
          <p className="text-xs text-[#574F6E]">
            ফায়ারস্টোরের আসল অর্ডার, ক্রেতা ও ইনভেন্টরি ডেটা থেকে তৈরি রিপোর্ট।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D8CFF0] bg-white text-[#2E2642] rounded-lg hover:bg-[#EDE7FA]"
          >
            <Download className="w-3.5 h-3.5" />
            CSV এক্সপোর্ট
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
          >
            <FileText className="w-3.5 h-3.5" />
            রিপোর্ট প্রিন্ট / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'মোট বিক্রি (বাতিল বাদে)', value: formatMoney(totalRevenue, settings.currencySymbol) },
          { label: 'গড় অর্ডার মূল্য', value: formatMoney(avgOrder, settings.currencySymbol) },
          { label: 'মোট অর্ডার / ক্রেতা', value: `${orders.length} / ${users.length}` },
        ].map((item) => (
          <div key={item.label} className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs">
            <p className="text-xs text-[#6E6687]">{item.label}</p>
            <p className="text-xl font-mono font-semibold tabular-nums text-[#1D1829] mt-1">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SalesSevenDayChart orders={orders} currencySymbol={settings.currencySymbol} />

        <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
          <h3 className="text-sm font-semibold text-[#1D1829]">অর্ডার ফানেল ও অবস্থা</h3>
          <div className="space-y-3 text-xs">
            {[
              { label: 'অপেক্ষমাণ (Pending)', count: statusCounts.pending, color: 'bg-amber-500' },
              { label: 'নিশ্চিত (Confirmed)', count: statusCounts.confirmed, color: 'bg-[#7C3AED]' },
              { label: 'পাঠানো হয়েছে (Shipped)', count: statusCounts.shipped, color: 'bg-indigo-500' },
              { label: 'ডেলিভারি সম্পন্ন (Delivered)', count: statusCounts.delivered, color: 'bg-emerald-600' },
              { label: 'বাতিল (Cancelled)', count: statusCounts.cancelled, color: 'bg-red-500' },
            ].map((row) => {
              const pct = orders.length > 0 ? Math.round((row.count / orders.length) * 100) : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-[#574F6E]">
                    <span>{row.label}</span>
                    <span className="font-mono tabular-nums text-[#1D1829]">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F0ECF9] overflow-hidden">
                    <div style={{ width: `${pct}%` }} className={`h-full ${row.color}`} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-semibold text-[#1D1829]">সেরা বিক্রিত পণ্যসমূহ</h3>
        {topProducts.length === 0 ? (
          <p className="text-xs text-[#6E6687] py-4">এখনো কোনো বিক্রিত পণ্যের ডেটা নেই।</p>
        ) : (
          <div className="divide-y divide-[#EEEAF8] text-xs">
            {topProducts.map((tp) => (
              <div key={tp.title} className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-medium text-[#1D1829] truncate">{tp.title}</span>
                <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                  <span className="text-[#6E6687]">{tp.qty}টি বিক্রি</span>
                  <span className="text-emerald-700 font-semibold">
                    {formatMoney(tp.revenue, settings.currencySymbol)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-[#6E6687]">মোট ক্যাটালগ পণ্য: {products.length}টি</p>
      </div>
    </div>
  );
}

// 4. SUPPORT & REVIEWS TAB
export function SupportTab({
  messages,
  onUpdateSupport,
  onDeleteSupport,
  onToast,
}: {
  messages: SupportMessage[];
  onUpdateSupport: (id: string, updates: { adminReply: string; status: SupportStatus }) => Promise<void>;
  onDeleteSupport: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | SupportStatus>('all');

  const filtered = messages.filter((m) => statusFilter === 'all' || m.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#7C3AED]" />
            ক্রেতা সাপোর্ট মেসেজ ও রিভিউ
          </h2>
          <p className="text-xs text-[#574F6E] mt-0.5">
            ক্রেতাদের পাঠানো প্রশ্ন, অভিযোগ ও পণ্যের রিভিউয়ের উত্তর দিন।
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#F8F6FD] border border-[#DDD5F0] rounded-lg">
          {(['all', 'open', 'replied', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                statusFilter === st ? 'bg-[#7C3AED] text-white' : 'text-[#574F6E] hover:text-[#1D1829]'
              }`}
            >
              {st === 'all'
                ? 'সবগুলো'
                : st === 'open'
                  ? 'নতুন'
                  : st === 'replied'
                    ? 'উত্তরকৃত'
                    : 'সমাধান'}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-10 text-center text-xs text-[#6E6687] shadow-xs">
          এই ফিল্টারে কোনো সাপোর্ট মেসেজ বা রিভিউ নেই।
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((msg) => {
            const draft = replyDrafts[msg.id] ?? msg.adminReply ?? '';
            return (
              <div
                key={msg.id}
                className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#1D1829]">
                      {msg.subject}
                      {msg.type === 'review' && msg.rating > 0 ? ` · ${msg.rating}★` : ''}
                    </p>
                    <p className="text-xs text-[#6E6687] mt-0.5">
                      {msg.senderName} ({msg.senderEmail})
                      {msg.senderPhone ? ` · ${msg.senderPhone}` : ''}
                      {msg.productTitle ? ` · পণ্য: ${msg.productTitle}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-medium ${
                        msg.status === 'resolved'
                          ? 'text-emerald-700'
                          : msg.status === 'replied'
                            ? 'text-[#7C3AED]'
                            : 'text-amber-700'
                      }`}
                    >
                      {msg.status === 'resolved'
                        ? 'সমাধান হয়েছে'
                        : msg.status === 'replied'
                          ? 'উত্তর দেওয়া হয়েছে'
                          : 'অপেক্ষমাণ'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void onDeleteSupport(msg.id).then(() => onToast('বার্তা মুছে ফেলা হয়েছে'))
                      }
                      className="p-1.5 text-[#6E6687] hover:text-red-600"
                      aria-label="বার্তা মুছুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#3D3554] bg-[#F8F6FD] border border-[#EEEAF8] rounded-lg p-3">
                  {msg.message}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={1200}
                    value={draft}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                    }
                    placeholder="ক্রেতার জন্য অ্যাডমিনের উত্তর লিখুন..."
                    className="flex-1 px-3 py-2 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSupport(msg.id, {
                        adminReply: draft.trim(),
                        status: 'replied',
                      }).then(() => onToast('উত্তর সংরক্ষিত হয়েছে'))
                    }
                    className="px-3.5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] whitespace-nowrap"
                  >
                    উত্তর পাঠান
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSupport(msg.id, {
                        adminReply: draft.trim(),
                        status: 'resolved',
                      }).then(() => onToast('সমাধান হিসেবে চিহ্নিত হয়েছে'))
                    }
                    className="px-3.5 py-2 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg hover:bg-[#EDE7FA] whitespace-nowrap"
                  >
                    সমাধান চিহ্নিত
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// 5. AI TOOLS TAB
interface AdminBriefingData {
  headline?: string;
  todayRevenue?: number;
  todayOrders?: number;
  pendingOrders?: number;
  codDueAmount?: number;
  netCashDrawer?: number;
  lowStockAlerts?: string[];
  actionTip?: string;
}

function getTsMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function AiToolsTab({
  products,
  orders,
  cashTransactions = [],
  settings,
  systemConfig,
  onSaveSystemConfig,
  onSaveSettings,
  onSaveProduct,
  onDeleteProduct,
  onUpdateOrder,
  onSaveCoupon,
  onSendNotification,
  onUseGeneratedProduct,
  onToast,
}: {
  products: Product[];
  orders: Order[];
  cashTransactions?: CashTransaction[];
  settings: StoreSettings;
  systemConfig: AdminSystemConfig;
  onSaveSystemConfig: (next: AdminSystemConfig) => Promise<void>;
  onSaveSettings: (next: StoreSettings) => Promise<void>;
  onSaveProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    updates: {
      orderStatus: OrderStatus;
      paymentStatus: PaymentStatus;
      cashCollectedAmount: number;
      deliveryFee: number;
      totalAmount: number;
      shippingAddress: string;
      adminNote: string;
    },
    logCashSettlement?: boolean
  ) => Promise<void>;
  onSaveCoupon: (coupon: Coupon) => Promise<void>;
  onSendNotification: (payload: {
    title: string;
    message: string;
    type: NotificationType;
    linkTarget: NotificationLinkTarget;
  }) => Promise<void>;
  onUseGeneratedProduct: (draft: {
    title: string;
    brand: string;
    category: string;
    price: number;
    description: string;
  }) => void;
  onToast: (msg: string) => void;
}) {
  const [aiMode, setAiMode] = useState<'agent_command' | 'forecast' | 'auto_content' | 'recommend'>('agent_command');
  const [promptInput, setPromptInput] = useState('');
  const [commandPrompt, setCommandPrompt] = useState('');
  const [showQuickPrompts, setShowQuickPrompts] = useState(false);
  const [agentImageBase64, setAgentImageBase64] = useState('');
  const [agentImageMime, setAgentImageMime] = useState('image/jpeg');
  const [agentImagePreview, setAgentImagePreview] = useState('');
  const [agentRunning, setAgentRunning] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [requestingMic, setRequestingMic] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [playingLogId, setPlayingLogId] = useState<string | null>(null);
  const [agentLogs, setAgentLogs] = useState<
    Array<{
      id: string;
      role: 'admin' | 'ai';
      text: string;
      imagePreview?: string;
      isVoice?: boolean;
      actionsSummary?: string[];
      briefingData?: AdminBriefingData;
    }>
  >([
    {
      id: 'welcome-admin-ai',
      role: 'ai',
      text: 'আসসালামু আলাইকুম! আমি আপনার আপগ্রেডেড অ্যাডমিন এআই এজেন্ট। বাংলা, বাংলিশ বা ভয়েসে কমান্ড দিন, ছবি দিয়ে পণ্য যোগ করুন, অথবা "আজকের হিসাব ও স্টক ব্রিফিং" শুনুন!',
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [resultText, setResultText] = useState('');
  const [generatedProduct, setGeneratedProduct] = useState<{
    title: string;
    brand: string;
    category: string;
    suggestedPrice: number;
    description: string;
    promoCaption: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [micInfoMsg, setMicInfoMsg] = useState('');
  const [micDeniedInIframe, setMicDeniedInIframe] = useState(false);

  const attachRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const discardRef = useRef(false);
  const isHoldGestureRef = useRef(false);
  const stopOnPointerUpRef = useRef(false);
  const lastPointerDownMsRef = useRef(0);
  const pendingPermissionPointerRef = useRef(false);
  const permissionTriggeredAtMsRef = useRef(0);
  const pressStartMsRef = useRef(0);
  const recordStartRef = useRef(0);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => {
        if (s >= 59) {
          mediaRecorderRef.current?.stop();
          return s;
        }
        return s + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const playMicReadyChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.24);
      osc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
    } catch {
      // Ignore WebAudio restriction errors
    }
  };

  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
    };
  }, []);

  const stopTtsPlayback = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    setPlayingLogId(null);
  };

  const playAdminTts = async (text: string, logId: string) => {
    const clean = text.trim().slice(0, 450);
    if (!clean) return;
    stopTtsPlayback();
    setPlayingLogId(logId);
    try {
      const res = await fetch('/api/salesman/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean }),
      });
      const data = await readJsonSafe<{ audioBase64?: string; mimeType?: string }>(res);
      if (!res.ok || !data.audioBase64) {
        setPlayingLogId(null);
        return;
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      ttsAudioRef.current = audio;
      audio.onended = () => setPlayingLogId(null);
      audio.onerror = () => setPlayingLogId(null);
      await audio.play().catch(() => setPlayingLogId(null));
    } catch {
      setPlayingLogId(null);
    }
  };

  const handleAgentImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onToast('ছবির সাইজ ৫ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const match = result.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,(.+)$/i);
      if (match) {
        const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        setAgentImageMime(mime);
        setAgentImageBase64(match[2]);
        setAgentImagePreview(result);
        setErrorMsg('');
      } else {
        setErrorMsg('অনুগ্রহ করে সঠিক ছবি (JPG, PNG, WEBP বা GIF) নির্বাচন করুন।');
      }
    };
    reader.readAsDataURL(file);
  };

  const executeAdminAiRequest = async (opts: {
    promptText?: string;
    audioBase64?: string;
    audioMimeType?: string;
  }) => {
    const promptVal = (opts.promptText ?? commandPrompt).trim();
    const hasAudio = Boolean(opts.audioBase64);
    const hasImage = Boolean(agentImageBase64);

    if (!promptVal && !hasAudio && !hasImage) {
      onToast('অনুগ্রহ করে কমান্ড লিখুন, ভয়েস বলুন অথবা ছবি আপলোড করুন।');
      return;
    }

    setAgentRunning(true);
    setErrorMsg('');
    setShowQuickPrompts(false);

    const imgB64 = agentImageBase64;
    const imgMime = agentImageMime;
    const imgPrev = agentImagePreview;

    if (!hasAudio && !opts.promptText) {
      setCommandPrompt('');
    }
    setAgentImageBase64('');
    setAgentImagePreview('');

    const adminLogId = `adm_${Date.now()}`;
    setAgentLogs((prev) => [
      ...prev,
      {
        id: adminLogId,
        role: 'admin',
        text: hasAudio ? 'ভয়েস কমান্ড পাঠানো হয়েছে...' : promptVal || 'ছবি দিয়ে পণ্য যোগ করো',
        imagePreview: imgPrev || undefined,
        isVoice: hasAudio,
      },
    ]);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('অ্যাডমিন লগইন প্রয়োজন');

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayStartMs = todayStart.getTime();
      const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
      const todayOrdersList = validOrders.filter((o) => getTsMillis(o.createdAt) >= todayStartMs);
      const todayRevenue = todayOrdersList.reduce((s, o) => s + (o.totalAmount || 0), 0);
      const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'pending').length;
      const codDueAmount = validOrders
        .filter((o) => o.paymentStatus === 'unpaid')
        .reduce((s, o) => s + Math.max(0, (o.totalAmount || 0) - (o.cashCollectedAmount || 0)), 0);
      const cashInflows = cashTransactions
        .filter(
          (t) => t.type === 'cash_in' || t.type === 'cod_settlement' || t.type === 'wallet_credit'
        )
        .reduce((s, t) => s + t.amount, 0);
      const cashOutflows = cashTransactions
        .filter((t) => t.type === 'cash_out' || t.type === 'wallet_debit' || t.type === 'refund')
        .reduce((s, t) => s + t.amount, 0);
      const netCashDrawer = (settings.cashDrawerOpeningBalance || 0) + cashInflows - cashOutflows;
      const lowStockAlerts = products
        .filter((p) => p.stock <= systemConfig.lowStockThreshold)
        .slice(0, 8)
        .map((p) => `${p.title} (${p.stock}টি)`);

      const todayMetrics = {
        todayRevenue,
        todayOrders: todayOrdersList.length,
        totalOrders: orders.length,
        totalRevenue: validOrders.reduce((s, o) => s + (o.totalAmount || 0), 0),
        pendingOrders: pendingOrdersCount,
        codDueAmount,
        netCashDrawer,
        lowStockAlerts,
      };

      const catalogSummary = products.slice(0, 60).map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        category: p.category,
        price: p.price,
        ...(typeof p.minBargainPrice === 'number' && p.minBargainPrice > 0
          ? { minBargainPrice: p.minBargainPrice }
          : {}),
        stock: p.stock,
        isActive: p.isActive,
      }));
      const ordersSummary = orders.slice(0, 25).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        totalAmount: o.totalAmount,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
      }));

      const res = await fetch('/api/admin/command-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: promptVal,
          audioBase64: opts.audioBase64,
          audioMimeType: opts.audioMimeType,
          imageBase64: imgB64,
          imageMimeType: imgMime,
          catalogSummary,
          ordersSummary,
          storeSettings: settings,
          todayMetrics,
        }),
      });

      const data = await readJsonSafe<{
        transcript?: string;
        reply?: string;
        actions?: Array<{
          type: string;
          productId?: string;
          productData?: any;
          settingsData?: any;
          orderData?: any;
          couponData?: any;
          notificationData?: any;
          briefingData?: AdminBriefingData;
        }>;
        error?: string;
      }>(res);

      if (!res.ok) throw new Error(data.error || 'এআই কমান্ড চালাতে সমস্যা হয়েছে');

      const actionLabels: string[] = [];
      let latestBriefing: AdminBriefingData | undefined;
      if (Array.isArray(data.actions)) {
        for (const act of data.actions) {
          if (act.type === 'add_product' && act.productData) {
            const pd = act.productData;
            const parsedPrice = Number(pd.price) || 999;
            const parsedMinBargain = Number(pd.minBargainPrice);
            const newProd: Product = {
              id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: pd.title || 'AI Added Product',
              brand: pd.brand || settings.storeName || 'Gadgets Bird',
              category: pd.category || 'Audio',
              price: parsedPrice,
              compareAtPrice: Number(pd.compareAtPrice) || 0,
              ...(Number.isFinite(parsedMinBargain) &&
              parsedMinBargain > 0 &&
              parsedMinBargain <= parsedPrice
                ? { minBargainPrice: Math.round(parsedMinBargain) }
                : {}),
              stock: Number(pd.stock) || 15,
              status: pd.status || 'in_stock',
              description: pd.description || '',
              imageUrl: pd.imageUrl || imgPrev || '',
              photoLink: '',
              videoLink: '',
              galleryImages: [],
              featured: true,
              isActive: true,
              sortOrder: products.length + 10,
            };
            await onSaveProduct(newProd);
            actionLabels.push(`নতুন পণ্য যোগ: ${newProd.title}`);
          } else if (act.type === 'update_product' && act.productData) {
            const target =
              products.find((p) => p.id === act.productId) ||
              products.find((p) =>
                p.title.toLowerCase().includes(String(act.productData.title || '').toLowerCase())
              );
            if (target) {
              const pd = act.productData;
              const nextPrice = pd.price !== undefined ? Number(pd.price) : target.price;
              const nextMinBargain =
                pd.minBargainPrice !== undefined
                  ? Math.max(0, Math.min(nextPrice, Math.round(Number(pd.minBargainPrice) || 0)))
                  : target.minBargainPrice;
              const updated: Product = {
                ...target,
                title: pd.title ?? target.title,
                brand: pd.brand ?? target.brand,
                category: pd.category ?? target.category,
                price: nextPrice,
                compareAtPrice:
                  pd.compareAtPrice !== undefined ? Number(pd.compareAtPrice) : target.compareAtPrice,
                ...(nextMinBargain !== undefined && nextMinBargain > 0
                  ? { minBargainPrice: nextMinBargain }
                  : {}),
                stock: pd.stock !== undefined ? Number(pd.stock) : target.stock,
                status: pd.status ?? target.status,
                description: pd.description ?? target.description,
                imageUrl: pd.imageUrl || target.imageUrl,
                isActive: pd.isActive !== undefined ? Boolean(pd.isActive) : target.isActive,
                featured: pd.featured !== undefined ? Boolean(pd.featured) : target.featured,
              };
              await onSaveProduct(updated);
              actionLabels.push(`পণ্য আপডেট: ${updated.title}`);
            }
          } else if (act.type === 'delete_product' && act.productId) {
            await onDeleteProduct(act.productId);
            actionLabels.push('পণ্য মুছে ফেলা হয়েছে');
          } else if (act.type === 'update_store_settings' && act.settingsData) {
            const nextSettings: StoreSettings = { ...settings, ...act.settingsData };
            await onSaveSettings(nextSettings);
            actionLabels.push('স্টোর সেটিংস আপডেট হয়েছে');
          } else if (act.type === 'update_order_status' && act.orderData) {
            const od = act.orderData;
            const targetOrder =
              orders.find((o) => o.id === od.orderId || o.orderNumber === od.orderNumber);
            if (targetOrder) {
              const safeOrderStatus: OrderStatus =
                od.orderStatus === 'confirmed' ||
                od.orderStatus === 'shipped' ||
                od.orderStatus === 'delivered' ||
                od.orderStatus === 'cancelled' ||
                od.orderStatus === 'pending'
                  ? od.orderStatus
                  : od.orderStatus === 'packed'
                    ? 'confirmed'
                    : targetOrder.orderStatus;
              const safePaymentStatus: PaymentStatus =
                od.paymentStatus === 'paid' ||
                od.paymentStatus === 'refunded' ||
                od.paymentStatus === 'unpaid' ||
                od.paymentStatus === 'cash_collected'
                  ? od.paymentStatus
                  : od.paymentStatus === 'partial'
                    ? 'cash_collected'
                    : targetOrder.paymentStatus;
              await onUpdateOrder(targetOrder.id, {
                orderStatus: safeOrderStatus,
                paymentStatus: safePaymentStatus,
                cashCollectedAmount: targetOrder.cashCollectedAmount,
                deliveryFee: targetOrder.deliveryFee,
                totalAmount: targetOrder.totalAmount,
                shippingAddress: targetOrder.shippingAddress,
                adminNote: od.adminNote || targetOrder.adminNote || '',
              });
              actionLabels.push(`অর্ডার #${targetOrder.orderNumber} আপডেট`);
            }
          } else if (act.type === 'create_coupon' && act.couponData) {
            const cd = act.couponData;
            const coupon: Coupon = {
              id: `cp_${Date.now()}`,
              code: String(cd.code || 'SAVE10').toUpperCase(),
              title: `${String(cd.code || 'SAVE10').toUpperCase()} অফার`,
              discountType: cd.discountType === 'fixed' ? 'fixed' : 'percent',
              discountValue: Number(cd.discountValue) || 10,
              minOrderAmount: Number(cd.minOrderAmount) || 0,
              maxDiscountAmount: 0,
              isActive: true,
              usageCount: 0,
              expiresAtText: '',
            };
            await onSaveCoupon(coupon);
            actionLabels.push(`নতুন কুপন: ${coupon.code}`);
          } else if (act.type === 'send_notification' && act.notificationData) {
            const nd = act.notificationData;
            const safeNtfType: NotificationType =
              nd.type === 'offer'
                ? 'offer'
                : nd.type === 'order' || nd.type === 'order_update'
                  ? 'order_update'
                  : nd.type === 'alert'
                    ? 'alert'
                    : 'general';
            await onSendNotification({
              title: nd.title || settings.storeName,
              message: nd.message || '',
              type: safeNtfType,
              linkTarget: nd.linkTarget || 'catalog',
            });
            actionLabels.push('নোটিফিকেশন পাঠানো হয়েছে');
          } else if (act.type === 'daily_briefing') {
            latestBriefing = act.briefingData || {
              headline: 'আজকের ব্যবসার সারসংক্ষেপ',
              todayRevenue,
              todayOrders: todayOrdersList.length,
              pendingOrders: pendingOrdersCount,
              codDueAmount,
              netCashDrawer,
              lowStockAlerts,
            };
            actionLabels.push('দৈনিক লাভ-ক্ষতি ও স্টক ব্রিফিং');
          }
        }
      }

      const aiLogId = `ai_${Date.now()}`;
      const replyText = data.reply || 'কমান্ড সফলভাবে কার্যকর করা হয়েছে।';
      setAgentLogs((prev) => [
        ...prev.map((m) =>
          m.id === adminLogId && data.transcript ? { ...m, text: data.transcript } : m
        ),
        {
          id: aiLogId,
          role: 'ai',
          text: replyText,
          actionsSummary: actionLabels,
          briefingData: latestBriefing,
        },
      ]);
      if (voiceEnabled && (hasAudio || Boolean(latestBriefing))) {
        void playAdminTts(replyText, aiLogId);
      }
      onToast('এআই অ্যাডমিন কমান্ড সফলভাবে সম্পন্ন হয়েছে!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'এআই কমান্ড ব্যর্থ হয়েছে');
    } finally {
      setAgentRunning(false);
    }
  };

  const stopAndSendRecording = () => {
    isHoldGestureRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const beginRecordingSession = async () => {
    if (agentRunning || recording || requestingMic) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('আপনার ব্রাউজারে মাইক্রোফোন রেকর্ডিং সমর্থিত নয়।');
      return;
    }

    setErrorMsg('');
    setMicInfoMsg('');
    setMicDeniedInIframe(false);
    setRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setRequestingMic(false);
      mediaStreamRef.current = stream;

      const preferred = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/aac',
      ];
      const chosenMime =
        preferred.find(
          (t) =>
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported(t)
        ) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      discardRef.current = false;
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const chunks = audioChunksRef.current;
        let mime = (recorder.mimeType || chosenMime || 'audio/webm')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (mime.startsWith('video/')) {
          mime = mime.replace('video/', 'audio/');
        }
        if (!mime) mime = 'audio/webm';

        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setRecording(false);
        isHoldGestureRef.current = false;
        stopOnPointerUpRef.current = false;

        if (discardRef.current) {
          discardRef.current = false;
          return;
        }

        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 250) {
          setMicInfoMsg('ভয়েস শোনা যায়নি। মাইক বাটন চেপে ধরে বা ট্যাপ করে কমান্ড বলুন।');
          return;
        }
        void blobToBase64(blob).then((b64) =>
          executeAdminAiRequest({
            audioBase64: b64,
            audioMimeType: mime,
          })
        );
      };

      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
      setRecording(true);
    } catch (err) {
      setRequestingMic(false);
      isHoldGestureRef.current = false;
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMsg('ডিভাইসে কোনো মাইক্রোফোন খুঁজে পাওয়া যায়নি।');
      } else {
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionState('denied');
        }
        if (inIframe) {
          setMicDeniedInIframe(true);
          setErrorMsg(
            'প্রিভিউ ফ্রেমে ব্রাউজার মাইক্রোফোন ব্লক করেছে। নিচের "নতুন ট্যাবে খুলুন" বাটনে চাপ দিলে মাইক কাজ করবে।'
          );
        } else {
          setErrorMsg('মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার থেকে মাইক্রোফোন Allow করুন।');
        }
      }
    }
  };

  const requestMicPermission = async () => {
    if (agentRunning || recording || requestingMic) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('আপনার ব্রাউজারে মাইক্রোফোন রেকর্ডিং সমর্থিত নয়।');
      return;
    }

    setErrorMsg('');
    setMicInfoMsg('');
    setMicDeniedInIframe(false);
    setRequestingMic(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setRequestingMic(false);
      setMicPermissionState('granted');
      playMicReadyChime();
      setMicInfoMsg('মাইক্রোফোন অনুমতি চালু হয়েছে! এখন মাইক চেপে ধরে কমান্ড বলুন, ছেড়ে দিলে এআই-তে চলে যাবে।');
    } catch (err) {
      setRequestingMic(false);
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMsg('ডিভাইসে কোনো মাইক্রোফোন খুঁজে পাওয়া যায়নি।');
      } else {
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionState('denied');
        }
        if (inIframe) {
          setMicDeniedInIframe(true);
          setErrorMsg(
            'প্রিভিউ ফ্রেমে ব্রাউজার মাইক্রোফোন ব্লক করেছে। নিচের "নতুন ট্যাবে খুলুন" বাটনে চাপ দিলে মাইক কাজ করবে।'
          );
        } else {
          setErrorMsg('মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার থেকে মাইক্রোফোন Allow করুন।');
        }
      }
    }
  };

  const handleMicPointerDown = () => {
    lastPointerDownMsRef.current = Date.now();
    if (micPermissionState !== 'granted') {
      if (!agentRunning && !requestingMic) {
        pendingPermissionPointerRef.current = true;
      }
      return;
    }
    if (recording) {
      stopOnPointerUpRef.current = true;
      return;
    }
    if (agentRunning || requestingMic) return;
    stopOnPointerUpRef.current = false;
    isHoldGestureRef.current = true;
    pressStartMsRef.current = Date.now();
    void beginRecordingSession();
  };

  const handleMicPointerUp = () => {
    if (micPermissionState !== 'granted') {
      if (pendingPermissionPointerRef.current) {
        pendingPermissionPointerRef.current = false;
        permissionTriggeredAtMsRef.current = Date.now();
        void requestMicPermission();
      }
      return;
    }
    if (stopOnPointerUpRef.current) {
      stopOnPointerUpRef.current = false;
      stopAndSendRecording();
      return;
    }
    if (!isHoldGestureRef.current) return;
    isHoldGestureRef.current = false;

    const heldMs = Date.now() - pressStartMsRef.current;
    if (heldMs >= 450 && mediaRecorderRef.current?.state === 'recording') {
      stopAndSendRecording();
    }
  };

  const handleMicPointerCancel = () => {
    pendingPermissionPointerRef.current = false;
    stopOnPointerUpRef.current = false;
    isHoldGestureRef.current = false;
  };

  const handleMicClick = () => {
    if (micPermissionState !== 'granted') {
      if (Date.now() - permissionTriggeredAtMsRef.current < 700) return;
      permissionTriggeredAtMsRef.current = Date.now();
      void requestMicPermission();
      return;
    }
    if (Date.now() - lastPointerDownMsRef.current < 500) return;
    if (recording) {
      stopAndSendRecording();
    } else if (!agentRunning && !requestingMic) {
      void beginRecordingSession();
    }
  };

  const cancelRecording = () => {
    isHoldGestureRef.current = false;
    stopOnPointerUpRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
    }
  };

  const runAiAssist = async () => {
    setLoading(true);
    setErrorMsg('');
    setResultText('');
    setGeneratedProduct(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('অ্যাডমিন লগইন প্রয়োজন');
      const summary = {
        totalProducts: products.length,
        lowStockProducts: products
          .filter((p) => p.stock <= systemConfig.lowStockThreshold)
          .map((p) => ({ title: p.title, stock: p.stock, price: p.price })),
        catalogSample: products.slice(0, 20).map((p) => ({
          title: p.title,
          category: p.category,
          price: p.price,
          stock: p.stock,
        })),
        ordersCount: orders.length,
        totalRevenue: orders
          .filter((o) => o.orderStatus !== 'cancelled')
          .reduce((s, o) => s + o.totalAmount, 0),
        pendingOrders: orders.filter((o) => o.orderStatus === 'pending').length,
      };
      const res = await fetch('/api/admin/ai-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode: aiMode, prompt: promptInput.trim(), summary }),
      });
      const data = await readJsonSafe<{
        text?: string;
        content?: {
          title: string;
          brand: string;
          category: string;
          suggestedPrice: number;
          description: string;
          promoCaption: string;
        };
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'এআই টুল চালাতে সমস্যা হয়েছে');
      if (data.content) {
        setGeneratedProduct(data.content);
      } else {
        setResultText(data.text || '');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'এআই টুল ব্যর্থ হয়েছে');
    } finally {
      setLoading(false);
    }
  };

  const hasCmdOrImg = Boolean(commandPrompt.trim() || agentImageBase64);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#7C3AED]" />
              এআই অ্যাডমিন মাস্টার এজেন্ট (Upgraded AI Assistant)
            </h2>
            <p className="text-xs text-[#574F6E] mt-0.5">
              টেক্সট, ভয়েস (চেপে ধরে কথা বলুন) বা ছবি দিয়ে পণ্য যোগ ও পুরো ওয়েবসাইট পরিচালনা করুন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={agentRunning}
              onClick={() => {
                setAiMode('agent_command');
                void executeAdminAiRequest({
                  promptText: 'আজকের বিক্রি, বকেয়া, ক্যাশ ও কম স্টক পণ্যের দৈনিক লাভ-ক্ষতি ব্রিফিং দাও',
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-50 whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5" />
              আজকের ভয়েস ব্রিফিং
            </button>
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) stopTtsPlayback();
                setVoiceEnabled((v) => !v);
              }}
              title={voiceEnabled ? 'অটো ভয়েস চালু আছে' : 'অটো ভয়েস বন্ধ আছে'}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap ${
                voiceEnabled
                  ? 'border-[#D8CFF0] bg-[#FAF8FE] text-[#7C3AED]'
                  : 'border-[#DDD5F0] bg-white text-[#6E6687]'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {voiceEnabled ? 'ভয়েস চালু' : 'ভয়েস বন্ধ'}
            </button>
            <div className="flex items-center gap-1 p-1 bg-[#F8F6FD] border border-[#DDD5F0] rounded-lg overflow-x-auto">
              {[
                { id: 'agent_command', label: 'এআই এজেন্ট কমান্ড' },
                { id: 'forecast', label: 'সেলস ফোরকাস্ট' },
                { id: 'auto_content', label: 'অটো কনটেন্ট' },
                { id: 'recommend', label: 'রিকমেন্ডেশন' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAiMode(m.id as any)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    aiMode === m.id ? 'bg-[#7C3AED] text-white' : 'text-[#574F6E] hover:text-[#1D1829]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {aiMode === 'agent_command' ? (
          <div className="rounded-xl border border-[#DDD5F0] overflow-hidden bg-[#F6F4FA]">
            {/* Chat History */}
            <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto">
              {agentLogs.map((log) => (
                <div
                  key={log.id}
                  className={`flex flex-col ${log.role === 'admin' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                      log.role === 'admin'
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-white text-[#1D1829] border border-[#E5DFF3]'
                    }`}
                  >
                    {log.imagePreview && (
                      <img
                        src={log.imagePreview}
                        alt="আপলোড ছবি"
                        className="w-40 max-h-32 object-cover rounded-lg mb-1.5"
                      />
                    )}
                    {log.isVoice && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-violet-100 mb-0.5">
                        <Mic className="w-2.5 h-2.5" />
                        ভয়েস কমান্ড
                      </span>
                    )}
                    <p className="whitespace-pre-wrap">{log.text}</p>

                    {log.briefingData && (
                      <div className="mt-2.5 p-3 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-2 text-[11px]">
                        <p className="font-semibold text-[#6D28D9]">
                          {log.briefingData.headline || 'দৈনিক লাভ-ক্ষতি ও স্টক ব্রিফিং'}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <div className="bg-white border border-[#E5DFF3] rounded-lg p-2">
                            <p className="text-[#6E6687]">আজকের বিক্রি</p>
                            <p className="font-mono font-bold text-[#1D1829]">
                              {formatMoney(log.briefingData.todayRevenue || 0, settings.currencySymbol)}
                            </p>
                          </div>
                          <div className="bg-white border border-[#E5DFF3] rounded-lg p-2">
                            <p className="text-[#6E6687]">আজকের অর্ডার</p>
                            <p className="font-mono font-bold text-[#1D1829]">
                              {log.briefingData.todayOrders || 0}টি (অপেক্ষমাণ:{' '}
                              {log.briefingData.pendingOrders || 0})
                            </p>
                          </div>
                          <div className="bg-white border border-[#E5DFF3] rounded-lg p-2">
                            <p className="text-[#6E6687]">COD বকেয়া / ক্যাশ</p>
                            <p className="font-mono font-bold text-emerald-700">
                              {formatMoney(log.briefingData.netCashDrawer || 0, settings.currencySymbol)}
                            </p>
                          </div>
                        </div>
                        {Array.isArray(log.briefingData.lowStockAlerts) &&
                          log.briefingData.lowStockAlerts.length > 0 && (
                            <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                              কম স্টক: {log.briefingData.lowStockAlerts.join(', ')}
                            </p>
                          )}
                        {log.briefingData.actionTip && (
                          <p className="text-[#3D3554] italic">
                            পরামর্শ: {log.briefingData.actionTip}
                          </p>
                        )}
                      </div>
                    )}

                    {log.role === 'ai' && (
                      <div className="mt-1.5 pt-1 border-t border-[#F2EFFA] flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            playingLogId === log.id
                              ? stopTtsPlayback()
                              : void playAdminTts(log.text, log.id)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7C3AED] hover:text-[#6D28D9]"
                        >
                          {playingLogId === log.id ? (
                            <>
                              <Square className="w-3 h-3" />
                              থামান
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              শুনুন
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  {log.actionsSummary && log.actionsSummary.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {log.actionsSummary.map((lbl, idx) => (
                        <span
                          key={`${log.id}-${idx}`}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5"
                        >
                          <Check className="w-3 h-3" />
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {agentRunning && (
                <div className="flex items-start">
                  <div className="bg-white border border-[#E5DFF3] rounded-2xl px-3.5 py-2.5 text-xs text-[#574F6E] flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C3AED]" />
                    এআই কমান্ড কার্যকর করছে...
                  </div>
                </div>
              )}
            </div>

            {showQuickPrompts && (
              <div className="px-3.5 py-2 bg-white border-t border-[#E5DFF3] flex items-center gap-1.5 overflow-x-auto">
                {[
                  'আজকের বিক্রি, বকেয়া, ক্যাশ ও কম স্টক পণ্যের দৈনিক লাভ-ক্ষতি ব্রিফিং দাও',
                  'এই ছবি দিয়ে নতুন পণ্য যোগ করো, দাম ১,৪৯৯ টাকা',
                  'ডেলিভারি চার্জ ১০০ টাকা করে দাও',
                  'SAVE15 নামে ১৫% ছাড়ের কুপন বানাও',
                  'নতুন কালেকশনের নোটিফিকেশন পাঠাও',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setCommandPrompt(q);
                      setShowQuickPrompts(false);
                    }}
                    className="px-2.5 py-1 text-[11px] bg-[#F8F6FD] border border-[#D8CFF0] rounded-md text-[#3D3554] hover:text-[#7C3AED] whitespace-nowrap shrink-0"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {agentImagePreview && (
              <div className="px-3.5 py-2 bg-white border-t border-[#E5DFF3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src={agentImagePreview}
                    alt="সংযুক্ত ছবি"
                    className="w-10 h-10 rounded-lg object-cover border border-[#DDD5F0]"
                  />
                  <span className="text-xs text-[#3D3554]">ছবি সংযুক্ত করা হয়েছে</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAgentImageBase64('');
                    setAgentImagePreview('');
                  }}
                  className="p-1 text-[#6E6687] hover:text-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Pinned Mic Status / Info Strip */}
            {(requestingMic || micInfoMsg) && (
              <div className="px-3.5 py-2 bg-[#F6F4FA] border-t border-[#E5DFF3] space-y-1.5">
                {requestingMic && (
                  <div className="p-2 rounded-lg bg-[#F4EEFF] border border-[#D8CFF0] text-[11px] text-[#4C1D95]">
                    মাইক্রোফোন চালু হচ্ছে — ব্রাউজারের Allow বাটনে চাপ দিন...
                  </div>
                )}
                {micInfoMsg && (
                  <div className="p-2 rounded-lg bg-[#F4EEFF] border border-[#D8CFF0] text-[11px] text-[#4C1D95] flex items-center justify-between gap-2">
                    <span>{micInfoMsg}</span>
                    <button
                      type="button"
                      onClick={() => setMicInfoMsg('')}
                      aria-label="বার্তা বন্ধ করুন"
                      className="text-[#6E6687] hover:text-[#1D1829] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* WhatsApp-style Admin Composer Bar */}
            <div className="p-2.5 bg-[#F6F4FA] border-t border-[#E5DFF3]">
              <input
                ref={attachRef}
                type="file"
                accept="image/*"
                onChange={handleAgentImageSelect}
                className="hidden"
              />
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleAgentImageSelect}
                className="hidden"
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void executeAdminAiRequest({});
                }}
                className="flex items-center gap-2"
              >
                {recording ? (
                  <div className="flex-1 h-12 pl-3.5 pr-2 rounded-full bg-white border border-[#D8CFF0] shadow-xs flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                      <span className="text-xs font-medium text-[#1D1829] tabular-nums truncate">
                        {recordingSeconds}সে. · বলুন
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="text-[11px] font-medium text-red-600 hover:underline px-1.5 py-1"
                      >
                        বাতিল
                      </button>
                      <button
                        type="button"
                        onClick={stopAndSendRecording}
                        className="px-3 py-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-medium hover:bg-[#6D28D9]"
                      >
                        পাঠান
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 h-12 pl-2 pr-2 rounded-full bg-white border border-[#E2DCEB] shadow-2xs flex items-center gap-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => setShowQuickPrompts((v) => !v)}
                      title="দ্রুত কমান্ড"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-[#6E6687] hover:text-[#1D1829] shrink-0"
                    >
                      <Smile className="w-[18px] h-[18px]" />
                    </button>
                    <input
                      type="text"
                      maxLength={2000}
                      value={commandPrompt}
                      onChange={(e) => setCommandPrompt(e.target.value)}
                      placeholder="কমান্ড লিখুন (বাংলা/বাংলিশ)..."
                      className="flex-1 min-w-0 bg-transparent text-xs text-[#1D1829] placeholder:text-[#847B9D] focus:outline-none px-1"
                    />
                    <button
                      type="button"
                      disabled={agentRunning}
                      onClick={() => attachRef.current?.click()}
                      title="ছবি আপলোড করুন"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-[#6E6687] hover:text-[#1D1829] shrink-0"
                    >
                      <Paperclip className="w-[18px] h-[18px]" />
                    </button>
                    <button
                      type="button"
                      disabled={agentRunning}
                      onClick={() => cameraRef.current?.click()}
                      title="ক্যামেরা দিয়ে ছবি তুলুন"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-[#6E6687] hover:text-[#1D1829] shrink-0"
                    >
                      <Camera className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                )}

                {hasCmdOrImg && !recording ? (
                  <button
                    type="submit"
                    disabled={agentRunning}
                    aria-label="কমান্ড পাঠান"
                    className="w-12 h-12 flex items-center justify-center rounded-full bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-40 shadow-md shrink-0"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={agentRunning || requestingMic}
                    onPointerDown={handleMicPointerDown}
                    onPointerUp={handleMicPointerUp}
                    onPointerCancel={handleMicPointerCancel}
                    onClick={handleMicClick}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-label={
                      micPermissionState !== 'granted'
                        ? 'মাইক্রোফোন অনুমতি নিতে ক্লিক করুন'
                        : recording
                          ? 'ভয়েস কমান্ড পাঠান'
                          : 'চেপে ধরে বা ট্যাপ করে ভয়েস কমান্ড দিন'
                    }
                    title={
                      micPermissionState !== 'granted'
                        ? 'মাইক্রোফোনের অনুমতি দিতে ক্লিক করুন'
                        : 'চেপে ধরে কমান্ড বলুন অথবা ট্যাপ করে কথা বলে পাঠান'
                    }
                    className={`relative w-12 h-12 flex items-center justify-center rounded-full text-white transition-transform shadow-md shrink-0 select-none touch-none ${
                      recording
                        ? 'bg-red-600 scale-110 ring-4 ring-red-500/25'
                        : micPermissionState === 'granted'
                          ? 'bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95'
                          : 'bg-[#111827] hover:bg-[#1F2937] active:scale-95'
                    } disabled:opacity-40`}
                  >
                    {recording ? <Send className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    {!recording && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#F6F4FA] ${
                          micPermissionState === 'granted'
                            ? 'bg-emerald-500'
                            : micPermissionState === 'denied'
                              ? 'bg-red-500'
                              : 'bg-amber-400'
                        }`}
                      />
                    )}
                  </button>
                )}
              </form>
              <p className="mt-1.5 px-2 text-[10px] text-[#6E6687] text-center">
                {recording
                  ? 'কমান্ড বলছেন... হাত ছেড়ে দিলে এআই-তে পাঠানো হবে'
                  : micPermissionState === 'granted'
                    ? 'মাইক প্রস্তুত — চেপে ধরে কমান্ড বলুন, ছেড়ে দিলে এআই-তে যাবে'
                    : 'ভয়েস কমান্ড দিতে প্রথমে মাইক বাটনে ক্লিক করে অনুমতি দিন'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <textarea
              rows={2}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={
                aiMode === 'auto_content'
                  ? 'কোন পণ্যের কনটেন্ট তৈরি করবেন? (যেমন: TWS ব্লুটুথ ইয়ারবাড ANC সহ, দাম প্রায় ২৫০০ টাকা)'
                  : 'অতিরিক্ত কোনো প্রশ্ন থাকলে লিখুন (অথবা সরাসরি বিশ্লেষণ করুন বাটনে চাপ দিন)...'
              }
              className="w-full px-3.5 py-2.5 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void runAiAssist()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
              {loading ? 'এআই বিশ্লেষণ করছে...' : 'এআই দিয়ে তৈরি / বিশ্লেষণ করুন'}
            </button>
          </div>
        ) }

        {errorMsg && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
            <p>{errorMsg}</p>
            {micDeniedInIframe && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#7C3AED] text-white font-semibold hover:bg-[#6D28D9]"
              >
                নতুন ট্যাবে খুলুন
              </a>
            )}
          </div>
        )}

        {resultText && (
          <div className="p-4 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] text-xs text-[#1D1829] whitespace-pre-wrap leading-relaxed">
            {resultText}
          </div>
        )}

        {generatedProduct && (
          <div className="p-4 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#1D1829]">{generatedProduct.title}</p>
                <p className="text-[#574F6E]">
                  {generatedProduct.brand} · {generatedProduct.category} · সম্ভাব্য দাম:{' '}
                  {generatedProduct.suggestedPrice}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUseGeneratedProduct({
                    title: generatedProduct.title,
                    brand: generatedProduct.brand,
                    category: generatedProduct.category,
                    price: generatedProduct.suggestedPrice,
                    description: generatedProduct.description,
                  })
                }
                className="px-3.5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
              >
                এই কনটেন্ট দিয়ে নতুন পণ্য যোগ করুন
              </button>
            </div>
            <p className="text-[#3D3554] leading-relaxed">{generatedProduct.description}</p>
            <p className="text-[#7C3AED] border-t border-[#DDD5F0] pt-2">
              প্রোমো ক্যাপশন: {generatedProduct.promoCaption}
            </p>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <h3 className="text-sm font-semibold text-[#1D1829]">চ্যাটবট ও অটো রিকমেন্ডেশন সেটিংস</h3>
          <p className="text-xs text-[#574F6E] mt-0.5">
            স্টোরফ্রন্টের এআই সেলসম্যান এবং প্রোডাক্ট পরামর্শ আচরণ নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#3D3554]">
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={systemConfig.aiChatbotEnabled}
              onChange={(e) =>
                void onSaveSystemConfig({
                  ...systemConfig,
                  aiChatbotEnabled: e.target.checked,
                }).then(() => onToast('এআই চ্যাটবট সেটিংস আপডেট হয়েছে'))
              }
              className="rounded border-[#D8CFF0] accent-[#7C3AED]"
            />
            এআই সেলসম্যান সক্রিয়
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={systemConfig.aiAutoRecommend}
              onChange={(e) =>
                void onSaveSystemConfig({
                  ...systemConfig,
                  aiAutoRecommend: e.target.checked,
                }).then(() => onToast('রিকমেন্ডেশন সেটিংস আপডেট হয়েছে'))
              }
              className="rounded border-[#D8CFF0] accent-[#7C3AED]"
            />
            অটো পণ্য পরামর্শ
          </label>
        </div>
      </div>
    </div>
  );
}

const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  general: 'সাধারণ ঘোষণা',
  offer: 'বিশেষ অফার',
  order_update: 'অর্ডার ও ডেলিভারি',
  alert: 'জরুরি অ্যালার্ট',
};

const NOTIFICATION_LINK_LABELS: Record<NotificationLinkTarget, string> = {
  none: 'কোনো বাটন নেই',
  catalog: 'ক্যাটালগ সেকশন',
  'media-hub': 'ছবি ও ভিডিও',
  cart: 'শপিং ব্যাগ',
  account: 'অ্যাকাউন্ট ও অর্ডার',
};

// 6. AUTOMATION & NOTIFICATIONS TAB
export function AutomationNotificationsTab({
  products,
  orders,
  supportMessages,
  notifications,
  systemConfig,
  settings,
  onSaveSystemConfig,
  onSendNotification,
  onToggleNotification,
  onDeleteNotification,
  onOpenInvoice,
  onToast,
}: {
  products: Product[];
  orders: Order[];
  supportMessages: SupportMessage[];
  notifications: StoreNotification[];
  systemConfig: AdminSystemConfig;
  settings: StoreSettings;
  onSaveSystemConfig: (next: AdminSystemConfig) => Promise<void>;
  onSendNotification: (payload: {
    title: string;
    message: string;
    type: NotificationType;
    linkTarget: NotificationLinkTarget;
  }) => Promise<void>;
  onToggleNotification: (id: string, isActive: boolean) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onOpenInvoice: (order: Order) => void;
  onToast: (msg: string) => void;
}) {
  const [form, setForm] = useState(systemConfig);
  useEffect(() => {
    setForm(systemConfig);
  }, [systemConfig]);

  const [ntfTitle, setNtfTitle] = useState('');
  const [ntfMessage, setNtfMessage] = useState('');
  const [ntfType, setNtfType] = useState<NotificationType>('general');
  const [ntfLink, setNtfLink] = useState<NotificationLinkTarget>('catalog');
  const [sendingNtf, setSendingNtf] = useState(false);

  const lowStockProducts = products.filter((p) => p.stock <= form.lowStockThreshold);
  const pendingOrders = orders.filter((o) => o.orderStatus === 'pending');
  const openMessages = supportMessages.filter((m) => m.status === 'open');

  return (
    <div className="space-y-6">
      {/* Broadcast Notification Composer */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const title = ntfTitle.trim();
          const message = ntfMessage.trim();
          if (!title || !message) return;
          setSendingNtf(true);
          try {
            await onSendNotification({
              title,
              message,
              type: ntfType,
              linkTarget: ntfLink,
            });
            setNtfTitle('');
            setNtfMessage('');
            setNtfType('general');
            setNtfLink('catalog');
            onToast('সবার জন্য নোটিফিকেশন সফলভাবে পাঠানো হয়েছে');
          } finally {
            setSendingNtf(false);
          }
        }}
        className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
              <Send className="w-4 h-4 text-[#7C3AED]" />
              সবাইকে নোটিফিকেশন পাঠান (Broadcast)
            </h2>
            <p className="text-xs text-[#574F6E] mt-0.5">
              এখান থেকে পাঠানো বার্তা ওয়েবসাইটের সকল ভিজিটর ও ক্রেতার কাছে লাইভ নোটিফিকেশন হিসেবে পৌঁছে যাবে।
            </p>
          </div>
          <span className="text-xs font-mono text-[#7C3AED] bg-[#F4F0FC] border border-[#DDD5F0] px-2.5 py-1 rounded-lg self-start">
            সক্রিয়: {notifications.filter((n) => n.isActive).length}টি
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block text-[#574F6E] mb-1">নোটিফিকেশন শিরোনাম</label>
            <input
              type="text"
              required
              maxLength={120}
              value={ntfTitle}
              onChange={(e) => setNtfTitle(e.target.value)}
              placeholder="যেমন: নতুন কালেকশন ও ডেলিভারি আপডেট"
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">ধরন</label>
            <select
              value={ntfType}
              onChange={(e) => setNtfType(e.target.value as NotificationType)}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="general">সাধারণ ঘোষণা</option>
              <option value="offer">বিশেষ অফার / ছাড়</option>
              <option value="order_update">অর্ডার ও ডেলিভারি</option>
              <option value="alert">জরুরি অ্যালার্ট</option>
            </select>
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">ক্লিক করলে কোথায় যাবে</label>
            <select
              value={ntfLink}
              onChange={(e) => setNtfLink(e.target.value as NotificationLinkTarget)}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="catalog">ক্যাটালগ সেকশন</option>
              <option value="media-hub">ছবি ও ভিডিও</option>
              <option value="cart">শপিং ব্যাগ</option>
              <option value="account">অ্যাকাউন্ট ও অর্ডার</option>
              <option value="none">কোনো বাটন নেই</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-[#574F6E] mb-1">বিস্তারিত বার্তা</label>
            <textarea
              required
              rows={3}
              maxLength={600}
              value={ntfMessage}
              onChange={(e) => setNtfMessage(e.target.value)}
              placeholder="সকল ক্রেতা ও ভিজিটরদের জন্য আপনার বার্তা লিখুন..."
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sendingNtf || !ntfTitle.trim() || !ntfMessage.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
          >
            {sendingNtf ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                পাঠানো হচ্ছে...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                সবাইকে নোটিফিকেশন পাঠান
              </>
            )}
          </button>
        </div>
      </form>

      {/* Sent Notifications History */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1D1829]">পাঠানো নোটিফিকেশন তালিকা</h3>
          <span className="text-xs text-[#6E6687]">মোট: {notifications.length}টি</span>
        </div>
        {notifications.length === 0 ? (
          <p className="text-xs text-[#6E6687] py-4 text-center">
            এখনো কোনো ব্রডকাস্ট নোটিফিকেশন পাঠানো হয়নি।
          </p>
        ) : (
          <div className="divide-y divide-[#EEEAF8] text-xs">
            {notifications.map((ntf) => {
              const ms = getTimestampMs(ntf.createdAt);
              return (
                <div
                  key={ntf.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1D1829]">{ntf.title}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F4F0FC] border border-[#DDD5F0] text-[#574F6E] text-[11px]">
                        {NOTIFICATION_TYPE_LABELS[ntf.type]}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          ntf.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[#F8F6FD] text-[#6E6687] border border-[#DDD5F0]'
                        }`}
                      >
                        {ntf.isActive ? 'সক্রিয় (সবাই দেখছে)' : 'বন্ধ আছে'}
                      </span>
                    </div>
                    <p className="text-[#3D3554] leading-relaxed">{ntf.message}</p>
                    <p className="text-[11px] text-[#6E6687]">
                      লিঙ্ক: {NOTIFICATION_LINK_LABELS[ntf.linkTarget]} ·{' '}
                      {ms ? new Date(ms).toLocaleString('bn-BD') : 'সদ্য পাঠানো'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await onToggleNotification(ntf.id, !ntf.isActive);
                        onToast(
                          !ntf.isActive
                            ? 'নোটিফিকেশনটি পুনরায় চালু করা হয়েছে'
                            : 'নোটিফিকেশনটি সাময়িক বন্ধ করা হয়েছে'
                        );
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                    >
                      {ntf.isActive ? 'বন্ধ করুন' : 'চালু করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteNotification(ntf.id);
                        onToast('নোটিফিকেশন মুছে ফেলা হয়েছে');
                      }}
                      aria-label={`${ntf.title} মুছুন`}
                      className="p-1.5 text-[#6E6687] hover:text-red-600 border border-[#DDD5F0] bg-white rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Alert Feed */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 space-y-1 shadow-xs">
          <p className="text-xs text-[#6E6687] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-amber-600" />
            অপেক্ষমাণ অর্ডার অ্যালার্ট
          </p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1D1829]">
            {pendingOrders.length}
          </p>
        </div>
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 space-y-1 shadow-xs">
          <p className="text-xs text-[#6E6687] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            কম স্টক সতর্কতা (≤ {form.lowStockThreshold})
          </p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1D1829]">
            {lowStockProducts.length}
          </p>
        </div>
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 space-y-1 shadow-xs">
          <p className="text-xs text-[#6E6687] flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#7C3AED]" />
            অপঠিত সাপোর্ট মেসেজ
          </p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1D1829]">
            {openMessages.length}
          </p>
        </div>
      </div>

      {/* Low Stock Products Alert List */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-semibold text-[#1D1829]">স্টক অ্যালার্ট তালিকা</h3>
        {lowStockProducts.length === 0 ? (
          <p className="text-xs text-emerald-700">সব পণ্যের পর্যাপ্ত স্টক রয়েছে।</p>
        ) : (
          <div className="divide-y divide-[#EEEAF8] text-xs">
            {lowStockProducts.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[#1D1829] font-medium">{p.title}</span>
                <span className="font-mono text-amber-700">বাকি স্টক: {p.stock}টি</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Auto Invoice Quick Generator */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-3 shadow-xs">
        <h3 className="text-sm font-semibold text-[#1D1829]">অটো ইনভয়েস জেনারেটর</h3>
        {orders.length === 0 ? (
          <p className="text-xs text-[#6E6687]">ইনভয়েস তৈরির জন্য এখনো কোনো অর্ডার নেই।</p>
        ) : (
          <div className="divide-y divide-[#EEEAF8] text-xs">
            {orders.slice(0, 6).map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono font-semibold text-[#1D1829]">#{o.orderNumber}</span>{' '}
                  <span className="text-[#6E6687]">
                    · {o.customerName} · {formatMoney(o.totalAmount, settings.currencySymbol)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInvoice(o)}
                  className="px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                >
                  ইনভয়েস দেখুন / প্রিন্ট
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Notification & Automation Rules Form */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSaveSystemConfig(form);
          onToast('অটোমেশন ও নোটিফিকেশন সেটিংস সংরক্ষিত হয়েছে');
        }}
        className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
      >
        <h3 className="text-sm font-semibold text-[#1D1829]">অটোমেশন ও অ্যালার্ট কনফিগারেশন</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#574F6E] mb-1">স্টক সতর্কতা সীমা (সংখ্যা)</label>
            <input
              type="number"
              min="0"
              max="1000"
              value={form.lowStockThreshold}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  lowStockThreshold: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="w-full px-3 py-2 font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">অ্যালার্ট ইমেইল</label>
            <input
              type="email"
              maxLength={150}
              value={form.alertEmail}
              onChange={(e) => setForm((f) => ({ ...f, alertEmail: e.target.value }))}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-xs text-[#3D3554]">
          {[
            { key: 'autoInvoiceEnabled', label: 'অটো ইনভয়েস সক্রিয়' },
            { key: 'emailAlertEnabled', label: 'ইমেইল অ্যালার্ট' },
            { key: 'smsAlertEnabled', label: 'SMS অ্যালার্ট' },
            { key: 'pushAlertEnabled', label: 'পুশ নোটিফিকেশন' },
          ].map((item) => (
            <label key={item.key} className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(form[item.key as keyof AdminSystemConfig])}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [item.key]: e.target.checked }))
                }
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
              {item.label}
            </label>
          ))}
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
          >
            সংরক্ষণ করুন
          </button>
        </div>
      </form>
    </div>
  );
}

// 7. INTEGRATIONS & BUSINESS CONTROL TAB
export function IntegrationsBusinessTab({
  systemConfig,
  users,
  orders,
  settings,
  onSaveSystemConfig,
  onToast,
}: {
  systemConfig: AdminSystemConfig;
  users: UserProfile[];
  orders: Order[];
  settings: StoreSettings;
  onSaveSystemConfig: (next: AdminSystemConfig) => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [form, setForm] = useState(systemConfig);
  useEffect(() => {
    setForm(systemConfig);
  }, [systemConfig]);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await onSaveSystemConfig(form);
        onToast('ইন্টিগ্রেশন ও বিজনেস কনফিগ সংরক্ষিত হয়েছে');
      }}
      className="space-y-6"
    >
      {/* Payment Gateways & Courier */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
          <Plug className="w-4 h-4 text-[#7C3AED]" />
          পেমেন্ট গেটওয়ে ও কুরিয়ার ইন্টিগ্রেশন
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-2">
            <label className="flex items-center justify-between font-medium text-[#1D1829]">
              <span>bKash পেমেন্ট</span>
              <input
                type="checkbox"
                checked={form.bkashEnabled}
                onChange={(e) => setForm((f) => ({ ...f, bkashEnabled: e.target.checked }))}
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.bkashNumber}
              onChange={(e) => setForm((f) => ({ ...f, bkashNumber: e.target.value }))}
              placeholder="bKash নম্বর"
              className="w-full px-3 py-2 bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-2">
            <label className="flex items-center justify-between font-medium text-[#1D1829]">
              <span>Nagad পেমেন্ট</span>
              <input
                type="checkbox"
                checked={form.nagadEnabled}
                onChange={(e) => setForm((f) => ({ ...f, nagadEnabled: e.target.checked }))}
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.nagadNumber}
              onChange={(e) => setForm((f) => ({ ...f, nagadNumber: e.target.value }))}
              placeholder="Nagad নম্বর"
              className="w-full px-3 py-2 bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-2">
            <label className="flex items-center justify-between font-medium text-[#1D1829]">
              <span>কার্ড গেটওয়ে</span>
              <input
                type="checkbox"
                checked={form.cardGatewayEnabled}
                onChange={(e) =>
                  setForm((f) => ({ ...f, cardGatewayEnabled: e.target.checked }))
                }
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
            </label>
            <input
              type="text"
              maxLength={60}
              value={form.cardGatewayName}
              onChange={(e) => setForm((f) => ({ ...f, cardGatewayName: e.target.value }))}
              placeholder="যেমন: SSLCommerz"
              className="w-full px-3 py-2 bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2">
          <div>
            <label className="block text-[#574F6E] mb-1">কুরিয়ার পার্টনার</label>
            <select
              value={form.courierProvider}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  courierProvider: e.target.value as AdminSystemConfig['courierProvider'],
                }))
              }
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="steadfast">Steadfast Courier</option>
              <option value="pathao">Pathao Courier</option>
              <option value="redx">RedX</option>
              <option value="custom">কাস্টম ডেলিভারি</option>
            </select>
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">কুরিয়ার স্টোর / মার্চেন্ট আইডি</label>
            <input
              type="text"
              maxLength={80}
              value={form.courierStoreId}
              onChange={(e) => setForm((f) => ({ ...f, courierStoreId: e.target.value }))}
              placeholder="Store ID"
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">ওয়েবহুক লিংক (Webhook URL)</label>
            <input
              type="text"
              maxLength={300}
              value={form.webhookUrl}
              onChange={(e) => setForm((f) => ({ ...f, webhookUrl: e.target.value }))}
              placeholder="https://..."
              className="w-full px-3 py-2 font-mono bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Business Control & CRM */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#7C3AED]" />
          বিজনেস কন্ট্রোল ও সিআরএম (CRM)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-[#574F6E] mb-1">শাখার নাম (Branch)</label>
            <input
              type="text"
              maxLength={100}
              value={form.branchName}
              onChange={(e) => setForm((f) => ({ ...f, branchName: e.target.value }))}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">শাখার ঠিকানা</label>
            <input
              type="text"
              maxLength={200}
              value={form.branchAddress}
              onChange={(e) => setForm((f) => ({ ...f, branchAddress: e.target.value }))}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">ডিফল্ট ভাষা</label>
            <select
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm((f) => ({ ...f, defaultLanguage: e.target.value as 'bn' | 'en' }))
              }
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="bn">বাংলা (Bengali)</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div className="border-t border-[#EEEAF8] pt-4 space-y-2">
          <p className="text-xs font-semibold text-[#1D1829]">শীর্ষ ক্রেতা (CRM Summary)</p>
          {users.length === 0 ? (
            <p className="text-xs text-[#6E6687]">এখনো কোনো ক্রেতা নিবন্ধিত নেই।</p>
          ) : (
            <div className="divide-y divide-[#EEEAF8] text-xs">
              {users.slice(0, 5).map((u) => {
                const userOrders = orders.filter((o) => o.userId === u.uid && o.orderStatus !== 'cancelled');
                const spent = userOrders.reduce((s, o) => s + o.totalAmount, 0);
                return (
                  <div key={u.uid} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#1D1829]">
                      {u.displayName} ({u.email})
                    </span>
                    <span className="font-mono text-[#6E6687]">
                      {userOrders.length} অর্ডার · {formatMoney(spent, settings.currencySymbol)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9]"
          >
            সেটিংস সংরক্ষণ করুন
          </button>
        </div>
      </div>
    </form>
  );
}

// 8. SECURITY & BACKUP TAB
export function SecurityBackupTab({
  auditLogs,
  products,
  orders,
  users,
  cashTransactions,
  coupons,
  supportMessages,
  notifications,
  whatsappContacts,
  settings,
  systemConfig,
  onSaveSystemConfig,
  onResetAllBusinessData,
  onToast,
}: {
  auditLogs: AuditLog[];
  products: Product[];
  orders: Order[];
  users: UserProfile[];
  cashTransactions: CashTransaction[];
  coupons: Coupon[];
  supportMessages: SupportMessage[];
  notifications: StoreNotification[];
  whatsappContacts: WhatsAppContact[];
  settings: StoreSettings;
  systemConfig: AdminSystemConfig;
  onSaveSystemConfig: (next: AdminSystemConfig) => Promise<void>;
  onResetAllBusinessData: () => Promise<{ deletedCount: number; failedCollections: string[] } | void>;
  onToast: (msg: string) => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const downloadFullBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      storeSettings: settings,
      systemConfig,
      products,
      orders,
      users,
      cashTransactions,
      coupons,
      supportMessages,
      notifications,
      whatsappContacts,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gadgets-bird-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('সম্পূর্ণ স্টোর ব্যাকআপ ডাউনলোড হয়েছে');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
          <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#7C3AED]" />
            অ্যাডভান্সড সিকিউরিটি ও ফ্রড প্রোটেকশন
          </h2>
          <div className="space-y-3 text-xs text-[#3D3554]">
            <label className="flex items-center justify-between p-3 rounded-lg bg-[#F8F6FD] border border-[#DDD5F0]">
              <span>যাচাইকৃত গুগল অ্যাকাউন্ট ছাড়া অর্ডার ব্লক</span>
              <input
                type="checkbox"
                checked={systemConfig.requireVerifiedOrder}
                onChange={(e) =>
                  void onSaveSystemConfig({
                    ...systemConfig,
                    requireVerifiedOrder: e.target.checked,
                  }).then(() => onToast('সিকিউরিটি নিয়ম আপডেট হয়েছে'))
                }
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-lg bg-[#F8F6FD] border border-[#DDD5F0]">
              <span>ফ্রড ডিটেকশন ও সন্দেহজনক অর্ডার ফ্ল্যাগ</span>
              <input
                type="checkbox"
                checked={systemConfig.fraudCheckEnabled}
                onChange={(e) =>
                  void onSaveSystemConfig({
                    ...systemConfig,
                    fraudCheckEnabled: e.target.checked,
                  }).then(() => onToast('ফ্রড ডিটেকশন আপডেট হয়েছে'))
                }
                className="rounded border-[#D8CFF0] accent-[#7C3AED]"
              />
            </label>
            <p className="text-[#6E6687]">
              সক্রিয় অ্যাডমিন: {users.filter((u) => u.role === 'admin').length} জন · গুগল
              ভেরিফায়েড অথেনটিকেশন ও ফায়ারস্টোর সিকিউরিটি রুলস চালু আছে।
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-xs">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#7C3AED]" />
              সম্পূর্ণ ডাটা ব্যাকআপ (Data Backup)
            </h2>
            <p className="text-xs text-[#574F6E] leading-relaxed">
              আপনার দোকানের সব পণ্য, অর্ডার, ক্রেতা তালিকা, ক্যাশ রেজিস্টার, কুপন এবং সেটিংস এক
              ক্লিকেই নিরাপদ JSON ফাইলে ডাউনলোড করে রাখুন।
            </p>
          </div>
          <button
            type="button"
            onClick={downloadFullBackup}
            className="w-full py-2.5 px-4 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            সম্পূর্ণ ব্যাকআপ ডাউনলোড করুন (JSON)
          </button>
        </div>
      </div>

      {/* Clean Business Start / Reset All Data */}
      <div className="bg-white border border-red-200 rounded-xl p-5 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-red-600" />
              প্রোডাক্ট ছাড়া সব ডেটা মুছে ফেলুন
            </h3>
            <p className="text-xs text-[#574F6E] mt-0.5">
              সুরক্ষিত থাকবে: {products.length}টি পণ্য, স্টোর সেটিংস ও অ্যাডমিন অ্যাকাউন্ট। মুছে যাবে:
              {orders.length}টি অর্ডার, {cashTransactions.length}টি ক্যাশ এন্ট্রি, {coupons.length}টি কুপন,
              {supportMessages.length}টি বার্তা, {notifications.length}টি নোটিফিকেশন,
              {whatsappContacts.length}টি হোয়াটসঅ্যাপ নম্বর, সব রিসেলার/ওয়ালেট/রিভিউ ডেটা ও নন-অ্যাডমিন অ্যাকাউন্ট।
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-4 py-2 text-xs font-medium bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              প্রোডাক্ট ছাড়া সব মুছুন
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium border border-[#D8CFF0] text-[#3D3554] bg-[#F8F6FD] rounded-lg hover:bg-[#EDE7FA]"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={async () => {
                  setResetting(true);
                  try {
                    const res = await onResetAllBusinessData();
                    setConfirmReset(false);
                    if (res && res.failedCollections.length > 0) {
                      onToast(
                        `${res.deletedCount}টি রেকর্ড মুছেছে; বাকি: ${res.failedCollections.join(', ')}`
                      );
                    } else {
                      onToast(
                        res
                          ? `মোট ${res.deletedCount}টি রেকর্ড (অর্ডারসহ) মুছে ফেলা হয়েছে! শুধু প্রোডাক্টগুলো রাখা হয়েছে।`
                          : 'প্রোডাক্ট ও সেটিংস রেখে বাকি সব ডেটা মুছে ফেলা হয়েছে'
                      );
                    }
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'ডেটা মুছতে সমস্যা হয়েছে');
                  } finally {
                    setResetting(false);
                  }
                }}
                className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {resetting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    মুছে ফেলা হচ্ছে...
                  </>
                ) : (
                  'হ্যাঁ, প্রোডাক্ট ছাড়া সব মুছুন'
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-[#DDD5F0] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#7C3AED]" />
              অ্যাক্টিভিটি ও অডিট লগ (Activity Log)
            </h3>
            <p className="text-xs text-[#6E6687]">
              অ্যাডমিন প্যানেলের প্রতিটি গুরুত্বপূর্ণ পরিবর্তনের স্থায়ী রেকর্ড।
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                <th className="py-3 px-4">কার্যক্রম</th>
                <th className="py-3 px-4">বিবরণ</th>
                <th className="py-3 px-4">অ্যাডমিন</th>
                <th className="py-3 px-4 text-right">সময়</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEAF8] text-xs">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#6E6687]">
                    এখনো কোনো অ্যাক্টিভিটি লগ রেকর্ড হয়নি।
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 40).map((log) => {
                  const ms = getTimestampMs(log.createdAt);
                  return (
                    <tr key={log.id} className="hover:bg-[#F8F6FD]">
                      <td className="py-2.5 px-4 font-medium text-[#1D1829] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-[#3D3554] max-w-xs truncate">{log.details}</td>
                      <td className="py-2.5 px-4 text-[#6E6687]">{log.actorEmail}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#6E6687] whitespace-nowrap">
                        {ms ? new Date(ms).toLocaleString('bn-BD') : 'সদ্য'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
