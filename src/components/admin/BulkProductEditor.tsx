import { useMemo, useState } from 'react';
import { Check, Loader2, PackageCheck, RotateCcw, Save } from 'lucide-react';
import { Product, ProductStatus } from '../../types';
import { ProductMediaArtwork } from '../ProductMediaArtwork';
import { getPrimaryProductImage } from '../../lib/media';

interface DraftRow {
  price: string;
  compareAtPrice: string;
  resellerPrice: string;
  packagingCost: string;
  stock: string;
  status: ProductStatus;
  isActive: boolean;
}

interface BulkProductEditorProps {
  products: Product[];
  currencySymbol: string;
  onSaveProduct: (product: Product) => Promise<void>;
  onToast: (msg: string) => void;
}

function toDraft(p: Product): DraftRow {
  return {
    price: String(p.price ?? 0),
    compareAtPrice: p.compareAtPrice !== undefined ? String(p.compareAtPrice) : '',
    resellerPrice: p.resellerPrice !== undefined ? String(p.resellerPrice) : '',
    packagingCost: p.packagingCost !== undefined ? String(p.packagingCost) : '',
    stock: String(p.stock ?? 0),
    status: p.status,
    isActive: p.isActive,
  };
}

function isRowDirty(p: Product, d?: DraftRow): boolean {
  if (!d) return false;
  const orig = toDraft(p);
  return (
    d.price !== orig.price ||
    d.compareAtPrice !== orig.compareAtPrice ||
    d.resellerPrice !== orig.resellerPrice ||
    d.packagingCost !== orig.packagingCost ||
    d.stock !== orig.stock ||
    d.status !== orig.status ||
    d.isActive !== orig.isActive
  );
}

export function BulkProductEditor({
  products,
  currencySymbol,
  onSaveProduct,
  onToast,
}: BulkProductEditorProps) {
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [batchPackagingValue, setBatchPackagingValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [progressText, setProgressText] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products]
  );

  const visibleProducts = useMemo(
    () =>
      categoryFilter === 'all'
        ? products
        : products.filter((p) => p.category === categoryFilter),
    [products, categoryFilter]
  );

  const dirtyProducts = useMemo(
    () => products.filter((p) => isRowDirty(p, drafts[p.id])),
    [products, drafts]
  );

  const patchDraft = (product: Product, patch: Partial<DraftRow>) => {
    setDrafts((prev) => ({
      ...prev,
      [product.id]: {
        ...(prev[product.id] ?? toDraft(product)),
        ...patch,
      },
    }));
  };

  const applyBatchPackaging = () => {
    const val = batchPackagingValue.trim();
    const num = Number(val);
    if (val === '' || !Number.isFinite(num) || num < 0 || num > 100000) {
      onToast('সঠিক প্যাকেজিং খরচ লিখুন (০ থেকে ১০০০০০)');
      return;
    }
    const clean = String(Math.round(num));
    setDrafts((prev) => {
      const next = { ...prev };
      for (const p of visibleProducts) {
        next[p.id] = {
          ...(next[p.id] ?? toDraft(p)),
          packagingCost: clean,
        };
      }
      return next;
    });
    onToast(`${visibleProducts.length}টি পণ্যে প্যাকেজিং খরচ ${currencySymbol}${clean} বসানো হয়েছে — এখন সেভ করুন`);
  };

  const handleSaveAll = async () => {
    if (dirtyProducts.length === 0) return;
    setSaving(true);
    let savedCount = 0;
    try {
      for (const p of dirtyProducts) {
        const d = drafts[p.id];
        if (!d) continue;
        setProgressText(`${savedCount + 1} / ${dirtyProducts.length} সেভ হচ্ছে...`);
        const nextPrice = Number(d.price);
        const nextStock = Number(d.stock);
        const nextCompare = d.compareAtPrice.trim() !== '' ? Number(d.compareAtPrice) : undefined;
        const nextReseller = d.resellerPrice.trim() !== '' ? Number(d.resellerPrice) : undefined;
        const nextPack = d.packagingCost.trim() !== '' ? Number(d.packagingCost) : undefined;

        const updated: Product = {
          ...p,
          price: Number.isFinite(nextPrice) && nextPrice >= 0 ? Math.round(nextPrice) : p.price,
          stock: Number.isFinite(nextStock) && nextStock >= 0 ? Math.floor(nextStock) : p.stock,
          status: d.status,
          isActive: d.isActive,
        };
        if (nextCompare !== undefined && Number.isFinite(nextCompare) && nextCompare >= 0) {
          updated.compareAtPrice = Math.round(nextCompare);
        }
        if (nextReseller !== undefined && Number.isFinite(nextReseller) && nextReseller >= 0) {
          updated.resellerPrice = Math.round(nextReseller);
        }
        if (nextPack !== undefined && Number.isFinite(nextPack) && nextPack >= 0 && nextPack <= 100000) {
          updated.packagingCost = Math.round(nextPack);
        }

        await onSaveProduct(updated);
        savedCount += 1;
      }
      setDrafts({});
      onToast(`${savedCount}টি পণ্য একসাথে আপডেট হয়েছে ✓`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'বাল্ক আপডেট ব্যর্থ হয়েছে');
    } finally {
      setSaving(false);
      setProgressText('');
    }
  };

  return (
    <div className="space-y-3">
      {/* Batch Toolbar */}
      <div className="px-5 py-3 bg-[#FAF8FE] border-b border-[#EEEAF8] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-[#D8CFF0] rounded-lg text-[#1D1829] font-medium"
          >
            <option value="all">সব ক্যাটাগরি ({products.length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5 bg-white border border-[#D8CFF0] rounded-lg px-2 py-1">
            <input
              type="number"
              min="0"
              max="100000"
              value={batchPackagingValue}
              onChange={(e) => setBatchPackagingValue(e.target.value)}
              placeholder={`প্যাকেজিং (${currencySymbol})`}
              className="w-28 text-xs font-mono outline-none bg-transparent text-[#1D1829]"
            />
            <button
              type="button"
              onClick={applyBatchPackaging}
              className="px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold whitespace-nowrap"
            >
              সবগুলোতে বসান
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dirtyProducts.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => setDrafts({})}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-[#D8CFF0] bg-white text-[#574F6E] text-xs font-semibold hover:bg-[#F3EFFB]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              রিসেট
            </button>
          )}
          <button
            type="button"
            disabled={saving || dirtyProducts.length === 0}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-40 whitespace-nowrap"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : dirtyProducts.length > 0 ? (
              <Save className="w-3.5 h-3.5" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>
              {saving
                ? progressText
                : dirtyProducts.length > 0
                  ? `সব পরিবর্তন সেভ করুন (${dirtyProducts.length})`
                  : 'কোনো পরিবর্তন নেই'}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Editable Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#DDD5F0] bg-[#F8F6FD] font-semibold text-[#574F6E]">
              <th className="py-2.5 px-4">পণ্য</th>
              <th className="py-2.5 px-2">বিক্রয় ({currencySymbol})</th>
              <th className="py-2.5 px-2">পূর্বের ({currencySymbol})</th>
              <th className="py-2.5 px-2">রিসেলার ({currencySymbol})</th>
              <th className="py-2.5 px-2">প্যাকেজিং ({currencySymbol})</th>
              <th className="py-2.5 px-2">স্টক</th>
              <th className="py-2.5 px-2">অবস্থা</th>
              <th className="py-2.5 px-3 text-center">দৃশ্যমান</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEEAF8]">
            {visibleProducts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-[#6E6687]">
                  <PackageCheck className="w-7 h-7 mx-auto mb-2 text-[#B5A8D6]" />
                  এই ক্যাটাগরিতে কোনো পণ্য নেই।
                </td>
              </tr>
            ) : (
              visibleProducts.map((p) => {
                const d = drafts[p.id] ?? toDraft(p);
                const dirty = isRowDirty(p, drafts[p.id]);
                return (
                  <tr
                    key={p.id}
                    className={dirty ? 'bg-indigo-50/60' : 'hover:bg-[#FAF8FE]'}
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <div className="w-10 h-9 rounded-md overflow-hidden border border-[#DDD5F0] bg-[#F4F0FC] shrink-0">
                          <ProductMediaArtwork src={getPrimaryProductImage(p)} alt={p.title} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1D1829] truncate max-w-[180px]">
                            {p.title}
                          </p>
                          <p className="text-[10px] text-[#6E6687]">
                            {p.category}
                            {dirty && (
                              <span className="ml-1.5 text-[#4F46E5] font-bold">● পরিবর্তিত</span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        value={d.price}
                        onChange={(e) => patchDraft(p, { price: e.target.value })}
                        className="w-20 px-2 py-1.5 rounded-md border border-[#D8CFF0] bg-white font-mono text-[#1D1829]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        value={d.compareAtPrice}
                        placeholder="—"
                        onChange={(e) => patchDraft(p, { compareAtPrice: e.target.value })}
                        className="w-20 px-2 py-1.5 rounded-md border border-[#D8CFF0] bg-white font-mono text-[#1D1829]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        value={d.resellerPrice}
                        placeholder="—"
                        onChange={(e) => patchDraft(p, { resellerPrice: e.target.value })}
                        className="w-20 px-2 py-1.5 rounded-md border border-indigo-200 bg-white font-mono text-[#312E81]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        value={d.packagingCost}
                        placeholder="ডিফল্ট"
                        onChange={(e) => patchDraft(p, { packagingCost: e.target.value })}
                        className="w-20 px-2 py-1.5 rounded-md border border-amber-300 bg-white font-mono text-amber-900"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min="0"
                        value={d.stock}
                        onChange={(e) => patchDraft(p, { stock: e.target.value })}
                        className="w-16 px-2 py-1.5 rounded-md border border-[#D8CFF0] bg-white font-mono text-[#1D1829]"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <select
                        value={d.status}
                        onChange={(e) =>
                          patchDraft(p, { status: e.target.value as ProductStatus })
                        }
                        className="px-2 py-1.5 rounded-md border border-[#D8CFF0] bg-white text-[#1D1829]"
                      >
                        <option value="in_stock">স্টকে আছে</option>
                        <option value="low_stock">সীমিত</option>
                        <option value="out_of_stock">শেষ</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={d.isActive}
                        onChange={(e) => patchDraft(p, { isActive: e.target.checked })}
                        className="w-4 h-4 accent-[#4F46E5] cursor-pointer"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
