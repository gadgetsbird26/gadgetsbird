import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
  normalizeWhatsAppNumber,
} from '../../lib/whatsapp';
import { Order, StoreSettings, UserProfile, WhatsAppContact } from '../../types';

type ContactTag = WhatsAppContact['tag'];

const TAG_LABELS: Record<ContactTag, string> = {
  regular: 'নিয়মিত ক্রেতা',
  vip: 'ভিআইপি ক্রেতা',
  order_customer: 'অর্ডার ক্রেতা',
  lead: 'নতুন আগ্রহী',
};

const QUICK_TEMPLATES: Array<{ id: string; label: string; text: string }> = [
  {
    id: 'offer',
    label: 'বিশেষ অফার',
    text: 'আসসালামু আলাইকুম {name}, গ্যাজেটস বার্ড-এ নতুন বিশেষ অফার চলছে! আকর্ষণীয় ছাড়ে আপনার পছন্দের গ্যাজেট অর্ডার করতে এখনই ভিজিট করুন।',
  },
  {
    id: 'order_update',
    label: 'অর্ডার আপডেট',
    text: 'আসসালামু আলাইকুম {name}, গ্যাজেটস বার্ড থেকে আপনার অর্ডার ও ডেলিভারি আপডেট জানাতে যোগাযোগ করছি। অনুগ্রহ করে এই মেসেজে রিপ্লাই দিন।',
  },
  {
    id: 'restock',
    label: 'নতুন স্টক',
    text: 'আসসালামু আলাইকুম {name}, গ্যাজেটস বার্ড-এ জনপ্রিয় গ্যাজেটগুলো নতুন স্টকে এসেছে! স্টক শেষ হওয়ার আগেই আপনার অর্ডার কনফার্ম করুন।',
  },
];

interface WhatsAppTabProps {
  contacts: WhatsAppContact[];
  orders: Order[];
  users: UserProfile[];
  settings: StoreSettings;
  onSaveContact: (payload: {
    id?: string;
    name: string;
    rawPhone: string;
    whatsappNumber: string;
    tag: ContactTag;
    note: string;
  }) => Promise<void>;
  onImportContacts: (
    items: Array<{
      name: string;
      rawPhone: string;
      whatsappNumber: string;
      tag: ContactTag;
      note: string;
    }>
  ) => Promise<void>;
  onMarkNotified: (contactIds: string[], label?: string) => Promise<void>;
  onDeleteContact: (contactId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export function WhatsAppTab({
  contacts,
  orders,
  users,
  settings,
  onSaveContact,
  onImportContacts,
  onMarkNotified,
  onDeleteContact,
  onToast,
}: WhatsAppTabProps) {
  const [cloudApiConfigured, setCloudApiConfigured] = useState(false);

  // Add/edit contact form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [tagInput, setTagInput] = useState<ContactTag>('regular');
  const [noteInput, setNoteInput] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [importing, setImporting] = useState(false);

  // Filter & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<'all' | ContactTag>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Composer state
  const [messageText, setMessageText] = useState(
    `আসসালামু আলাইকুম {name}, ${settings.storeName}-এ নতুন গ্যাজেট কালেকশন ও অফার চলছে! বিস্তারিত জানতে রিপ্লাই করুন।`
  );
  const [copiedId, setCopiedId] = useState('');
  const [sendingCloud, setSendingCloud] = useState(false);
  const [cloudResult, setCloudResult] = useState<string>('');
  const [sessionSentIds, setSessionSentIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch('/api/whatsapp/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const json = (await res.json()) as { cloudApiConfigured?: boolean };
        if (active) setCloudApiConfigured(Boolean(json.cloudApiConfigured));
      } catch {
        // Direct wa.me mode works without backend status
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const normalizedPreview = useMemo(() => normalizeWhatsAppNumber(phoneInput), [phoneInput]);

  // Discover customer phone numbers from Orders and User Accounts not yet in WhatsApp directory
  const importCandidates = useMemo(() => {
    const existingNumbers = new Set(contacts.map((c) => c.whatsappNumber));
    const discovered = new Map<
      string,
      { name: string; rawPhone: string; whatsappNumber: string; tag: ContactTag; note: string }
    >();

    for (const o of orders) {
      const normalized = normalizeWhatsAppNumber(o.customerPhone || '');
      if (normalized && !existingNumbers.has(normalized) && !discovered.has(normalized)) {
        discovered.set(normalized, {
          name: (o.customerName || 'ক্রেতা').trim().slice(0, 100),
          rawPhone: (o.customerPhone || '').trim().slice(0, 30),
          whatsappNumber: normalized,
          tag: 'order_customer',
          note: `অর্ডার #${o.orderNumber} থেকে প্রাপ্ত`,
        });
      }
    }

    for (const u of users) {
      const normalized = normalizeWhatsAppNumber(u.phone || '');
      if (normalized && !existingNumbers.has(normalized) && !discovered.has(normalized)) {
        discovered.set(normalized, {
          name: (u.displayName || u.email?.split('@')[0] || 'ক্রেতা').trim().slice(0, 100),
          rawPhone: (u.phone || '').trim().slice(0, 30),
          whatsappNumber: normalized,
          tag: 'regular',
          note: u.email ? `অ্যাকাউন্ট: ${u.email}` : 'রেজিস্টার্ড ক্রেতা',
        });
      }
    }

    return Array.from(discovered.values());
  }, [contacts, orders, users]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (tagFilter !== 'all' && c.tag !== tagFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.whatsappNumber.includes(q) ||
        c.rawPhone.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, tagFilter]);

  const selectedContacts = useMemo(() => {
    if (selectedIds.length === 0) return filteredContacts;
    const set = new Set(selectedIds);
    return contacts.filter((c) => set.has(c.id));
  }, [contacts, filteredContacts, selectedIds]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredContacts.map((c) => c.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setNameInput('');
    setPhoneInput('');
    setTagInput('regular');
    setNoteInput('');
  };

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const normalized = normalizeWhatsAppNumber(phoneInput);
    if (!cleanName || !normalized) {
      onToast('সঠিক ক্রেতার নাম ও মোবাইল/হোয়াটসঅ্যাপ নম্বর দিন');
      return;
    }

    setSavingContact(true);
    try {
      await onSaveContact({
        ...(editingId ? { id: editingId } : {}),
        name: cleanName,
        rawPhone: phoneInput.trim(),
        whatsappNumber: normalized,
        tag: tagInput,
        note: noteInput.trim(),
      });
      onToast(
        editingId
          ? `${cleanName}-এর হোয়াটসঅ্যাপ তথ্য আপডেট হয়েছে`
          : `${cleanName}-এর হোয়াটসঅ্যাপ নম্বর সংরক্ষিত হয়েছে`
      );
      resetForm();
    } finally {
      setSavingContact(false);
    }
  };

  const handleImportAll = async () => {
    if (importCandidates.length === 0) return;
    setImporting(true);
    try {
      await onImportContacts(importCandidates);
      onToast(`${importCandidates.length} জন ক্রেতার হোয়াটসঅ্যাপ নম্বর ইমপোর্ট হয়েছে`);
    } finally {
      setImporting(false);
    }
  };

  const handleCopyMessage = (contact: WhatsAppContact) => {
    const personalized = messageText.trim().replace(/\{name\}/gi, contact.name || 'ক্রেতা');
    void navigator.clipboard?.writeText(personalized);
    setCopiedId(contact.id);
    onToast(`${contact.name}-এর মেসেজ কপি হয়েছে`);
    setTimeout(() => setCopiedId(''), 1800);
  };

  const handleCloudBulkSend = async () => {
    const targets = selectedContacts;
    const text = messageText.trim();
    if (targets.length === 0 || !text) return;

    setSendingCloud(true);
    setCloudResult('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('অ্যাডমিন লগইন প্রয়োজন');

      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipients: targets.slice(0, 50).map((t) => ({
            id: t.id,
            name: t.name,
            whatsappNumber: t.whatsappNumber,
          })),
          message: text,
        }),
      });
      const json = (await res.json()) as {
        sentCount?: number;
        totalCount?: number;
        results?: Array<{ id: string; ok: boolean }>;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'হোয়াটসঅ্যাপ নোটিফিকেশন পাঠানো যায়নি');

      const succeededIds = (json.results || []).filter((r) => r.ok).map((r) => r.id);
      if (succeededIds.length > 0) {
        setSessionSentIds((prev) => Array.from(new Set([...prev, ...succeededIds])));
        await onMarkNotified(succeededIds, 'Cloud API-তে পাঠানো');
      }
      setCloudResult(
        `মোট ${json.totalCount ?? targets.length} জনের মধ্যে ${json.sentCount ?? 0} জনের হোয়াটসঅ্যাপে সফলভাবে পাঠানো হয়েছে।`
      );
      onToast(`${json.sentCount ?? 0} জনের কাছে হোয়াটসঅ্যাপ নোটিফিকেশন পাঠানো হয়েছে`);
    } catch (err) {
      setCloudResult(err instanceof Error ? err.message : 'পাঠাতে সমস্যা হয়েছে');
    } finally {
      setSendingCloud(false);
    }
  };

  const vipOrOrderCount = contacts.filter(
    (c) => c.tag === 'vip' || c.tag === 'order_customer'
  ).length;

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs space-y-1">
          <p className="text-xs text-[#6E6687]">মোট হোয়াটসঅ্যাপ ক্রেতা</p>
          <p className="text-xl font-mono font-semibold tabular-nums text-[#1D1829]">
            {contacts.length} জন
          </p>
        </div>
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs space-y-1">
          <p className="text-xs text-[#6E6687]">ভিআইপি ও অর্ডার ক্রেতা</p>
          <p className="text-xl font-mono font-semibold tabular-nums text-[#7C3AED]">
            {vipOrOrderCount} জন
          </p>
        </div>
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs space-y-1">
          <p className="text-xs text-[#6E6687]">অর্ডার থেকে ইমপোর্টযোগ্য</p>
          <p className="text-xl font-mono font-semibold tabular-nums text-emerald-700">
            {importCandidates.length} জন
          </p>
        </div>
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-4 shadow-xs space-y-1">
          <p className="text-xs text-[#6E6687]">পাঠানোর মাধ্যম</p>
          <p className="text-sm font-semibold text-emerald-700 mt-1">
            {cloudApiConfigured ? 'সরাসরি + Cloud API' : 'সরাসরি WhatsApp সক্রিয়'}
          </p>
        </div>
      </div>

      {/* Add Customer WhatsApp Form */}
      <form
        onSubmit={handleSubmitContact}
        className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#7C3AED]" />
              {editingId ? 'ক্রেতার হোয়াটসঅ্যাপ নম্বর আপডেট করুন' : 'ক্রেতার হোয়াটসঅ্যাপ নম্বর যোগ করুন'}
            </h2>
            <p className="text-xs text-[#574F6E] mt-0.5">
              দেশি নম্বর (যেমন: 01913821910) দিলে স্বয়ংক্রিয়ভাবে আন্তর্জাতিক ফরম্যাটে (+880) সংরক্ষিত হবে।
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg"
            >
              <X className="w-3.5 h-3.5" />
              বাতিল
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[#574F6E] mb-1">ক্রেতার নাম</label>
            <input
              type="text"
              required
              maxLength={100}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="যেমন: তানভীর আহমেদ"
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">হোয়াটসঅ্যাপ নম্বর</label>
            <input
              type="tel"
              required
              maxLength={30}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="017XXXXXXXX বা +88017..."
              className="w-full px-3 py-2 font-mono bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
            {phoneInput.trim() && (
              <p
                className={`mt-1 text-[11px] font-mono ${
                  normalizedPreview ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {normalizedPreview
                  ? `সঠিক ফরম্যাট: ${formatWhatsAppDisplay(normalizedPreview)}`
                  : 'সঠিক ৮-১৫ ডিজিটের মোবাইল নম্বর দিন'}
              </p>
            )}
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">ক্রেতার ধরন / গ্রুপ</label>
            <select
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value as ContactTag)}
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
            >
              <option value="regular">নিয়মিত ক্রেতা</option>
              <option value="vip">ভিআইপি ক্রেতা</option>
              <option value="order_customer">অর্ডার ক্রেতা</option>
              <option value="lead">নতুন আগ্রহী</option>
            </select>
          </div>
          <div>
            <label className="block text-[#574F6E] mb-1">নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              maxLength={300}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="যেমন: ঢাকা, অডিও গ্যাজেট পছন্দ"
              className="w-full px-3 py-2 bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingContact || !nameInput.trim() || !normalizedPreview}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-50"
          >
            {savingContact ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {editingId ? 'নম্বর আপডেট করুন' : 'হোয়াটসঅ্যাপ নম্বর সংরক্ষণ করুন'}
          </button>
        </div>
      </form>

      {/* Auto-Import from Existing Orders & Users */}
      {importCandidates.length > 0 && (
        <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#1D1829] flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700" />
              অর্ডার ও ক্রেতা অ্যাকাউন্ট থেকে {importCandidates.length}টি নতুন নম্বর পাওয়া গেছে
            </h3>
            <p className="text-xs text-[#574F6E]">
              {importCandidates
                .slice(0, 3)
                .map((c) => `${c.name} (${c.rawPhone})`)
                .join(' · ')}
              {importCandidates.length > 3 ? ` ও আরও ${importCandidates.length - 3} জন` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => void handleImportAll()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserPlus className="w-3.5 h-3.5" />
            )}
            সব নম্বর ({importCandidates.length}) ইমপোর্ট করুন
          </button>
        </div>
      )}

      {/* WhatsApp Notification Composer */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1D1829] flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              হোয়াটসঅ্যাপ নোটিফিকেশন পাঠান
            </h2>
            <p className="text-xs text-[#574F6E] mt-0.5">
              বার্তায় <span className="font-mono text-[#7C3AED]">{'{name}'}</span> লিখলে প্রতিটি
              ক্রেতার নাম স্বয়ংক্রিয়ভাবে বসে যাবে। নিচের প্রতিটি ক্রেতার পাশে &quot;WhatsApp-এ পাঠান&quot;
              বাটনে ক্লিক করলেই সরাসরি মেসেজ চলে যাবে।
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setMessageText(tpl.text)}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={3}
          maxLength={1500}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder="ক্রেতাদের জন্য হোয়াটসঅ্যাপ নোটিফিকেশন বার্তা লিখুন..."
          className="w-full px-3.5 py-2.5 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg leading-relaxed"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="text-[#6E6687]">
            টার্গেট ক্রেতা:{' '}
            <span className="font-semibold text-[#1D1829]">{selectedContacts.length} জন</span>{' '}
            {selectedIds.length > 0 ? '(সিলেক্টেড)' : '(ফিল্টার অনুযায়ী সবগুলো)'}
          </p>

          {cloudApiConfigured ? (
            <button
              type="button"
              disabled={sendingCloud || selectedContacts.length === 0 || !messageText.trim()}
              onClick={() => void handleCloudBulkSend()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              {sendingCloud ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              সার্ভার থেকে সবাইকে পাঠান ({selectedContacts.length} জন)
            </button>
          ) : (
            <span className="text-[11px] text-[#6E6687]">
              নিচের তালিকা থেকে সরাসরি &quot;WhatsApp-এ পাঠান&quot; বাটনে ক্লিক করে ফ্রি পাঠান (অথবা অটো বাল্ক সেন্ডের জন্য Secrets-এ WhatsApp API কী দিন)
            </span>
          )}
        </div>

        {cloudResult && (
          <p className="text-xs text-[#1D1829] bg-[#F4F0FC] border border-[#DDD5F0] rounded-lg p-3">
            {cloudResult}
          </p>
        )}
      </div>

      {/* Saved WhatsApp Contacts List & One-Click Dispatch Table */}
      <div className="bg-white border border-[#DDD5F0] rounded-xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-[#DDD5F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1D1829]">
              ক্রেতাদের হোয়াটসঅ্যাপ তালিকা ({filteredContacts.length})
            </h3>
            <p className="text-xs text-[#6E6687]">
              সরাসরি WhatsApp খুলুন, মেসেজ কপি করুন অথবা নম্বর সম্পাদনা করুন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F8F6FD] border border-[#DDD5F0] rounded-lg">
              {(['all', 'vip', 'order_customer', 'regular', 'lead'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTagFilter(t)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                    tagFilter === t
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-[#574F6E] hover:text-[#1D1829]'
                  }`}
                >
                  {t === 'all' ? 'সব' : TAG_LABELS[t]}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#847B9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম বা নম্বর খুঁজুন..."
                className="w-full h-8 pl-8 pr-3 text-xs bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg"
              />
            </div>

            {filteredContacts.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-[#F7F4FD] text-[#2E2642] rounded-lg hover:bg-[#EDE7FA]"
              >
                {filteredContacts.every((c) => selectedIds.includes(c.id))
                  ? 'সিলেকশন বাতিল'
                  : 'সব সিলেক্ট'}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] text-xs font-medium text-[#574F6E]">
                <th className="py-3 px-4 w-10">বাছাই</th>
                <th className="py-3 px-4">ক্রেতা ও নোট</th>
                <th className="py-3 px-4">হোয়াটসঅ্যাপ নম্বর</th>
                <th className="py-3 px-4">গ্রুপ ও শেষ পাঠানো</th>
                <th className="py-3 px-4 text-right">নোটিফিকেশন ও কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEAF8] text-xs">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#6E6687]">
                    এখনো কোনো হোয়াটসঅ্যাপ নম্বর সংরক্ষণ করা হয়নি। উপরের ফর্ম দিয়ে নম্বর যোগ করুন অথবা অর্ডার থেকে ইমপোর্ট করুন।
                  </td>
                </tr>
              ) : (
                filteredContacts.map((contact) => {
                  const personalized = messageText
                    .trim()
                    .replace(/\{name\}/gi, contact.name || 'ক্রেতা');
                  const waUrl = buildWhatsAppUrl(contact.whatsappNumber, personalized);
                  const sentNow = sessionSentIds.includes(contact.id);

                  return (
                    <tr key={contact.id} className="hover:bg-[#F8F6FD]">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(contact.id)}
                          onChange={() => handleToggleSelect(contact.id)}
                          aria-label={`${contact.name} নির্বাচন`}
                          className="rounded border-[#D8CFF0] accent-[#7C3AED]"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#1D1829]">{contact.name}</p>
                        {contact.note && <p className="text-[#6E6687] truncate max-w-[220px]">{contact.note}</p>}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-[#1D1829]">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-emerald-600" />
                          {formatWhatsAppDisplay(contact.whatsappNumber)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#F4F0FC] border border-[#DDD5F0] text-[#574F6E] text-[11px]">
                          {TAG_LABELS[contact.tag]}
                        </span>
                        {(sentNow || contact.lastNotifiedText) && (
                          <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            {sentNow ? 'এইমাত্র পাঠানো হয়েছে' : contact.lastNotifiedText}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                setSessionSentIds((prev) =>
                                  prev.includes(contact.id) ? prev : [...prev, contact.id]
                                );
                                void onMarkNotified([contact.id], 'WhatsApp-এ পাঠানো');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                            >
                              <ExternalLink className="w-3 h-3" />
                              WhatsApp-এ পাঠান
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(contact)}
                            title="পার্সোনালাইজড মেসেজ কপি করুন"
                            className="p-1.5 border border-[#D8CFF0] bg-white text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                          >
                            {copiedId === contact.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(contact.id);
                              setNameInput(contact.name);
                              setPhoneInput(contact.rawPhone || contact.whatsappNumber);
                              setTagInput(contact.tag);
                              setNoteInput(contact.note || '');
                            }}
                            title="তথ্য সম্পাদনা"
                            className="p-1.5 border border-[#D8CFF0] bg-white text-[#2E2642] rounded-md hover:bg-[#EDE7FA]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onDeleteContact(contact.id).then(() =>
                                onToast(`${contact.name}-এর নম্বর মুছে ফেলা হয়েছে`)
                              )
                            }
                            aria-label={`${contact.name} মুছুন`}
                            className="p-1.5 border border-[#DDD5F0] bg-white text-[#6E6687] hover:text-red-600 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
