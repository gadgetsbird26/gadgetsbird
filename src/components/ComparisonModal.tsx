import { ArrowLeft, Image as ImageIcon, Scale, ShoppingBag, Trash2, Video, X } from 'lucide-react';
import { Product, StoreSettings } from '../types';
import { formatMoney, getPrimaryProductImage } from '../lib/media';
import { ProductMediaArtwork } from './ProductMediaArtwork';

interface ComparisonModalProps {
  open: boolean;
  products: Product[];
  allProducts: Product[];
  bargainPrices?: Record<string, number>;
  settings: StoreSettings;
  onClose: () => void;
  onRemoveProduct: (productId: string) => void;
  onClearAll: () => void;
  onAddProductToCompare: (product: Product) => void;
  onAddToCart: (product: Product, qty?: number) => void;
  onOpenMedia: (product: Product, tab: 'photos' | 'video') => void;
}

export function ComparisonModal({
  open,
  products,
  allProducts,
  bargainPrices = {},
  settings,
  onClose,
  onRemoveProduct,
  onClearAll,
  onAddProductToCompare,
  onAddToCart,
  onOpenMedia,
}: ComparisonModalProps) {
  if (!open) return null;

  const availableSuggestions = allProducts
    .filter((p) => p.isActive && !products.some((sel) => sel.id === p.id))
    .slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1623]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="পণ্যের পাশাপাশি তুলনা"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white border border-[#EADFC9] rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADFC9]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              পেছনে যান
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Scale className="w-4 h-4 text-[#FF6F00] shrink-0" />
              <h2 className="text-base sm:text-lg font-semibold text-[#0B1623] truncate">
                পাশাপাশি পণ্যের তুলনা ({products.length}/৩)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {products.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-3 py-1.5 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#475569] hover:text-red-600 rounded-lg"
              >
                সব সরান
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="তুলনা বন্ধ করুন"
              className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#EADFC9] text-[#475569] hover:text-[#0B1623] hover:bg-[#FBF6EB]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {products.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#EADFC9] bg-[#FFFDF7] text-center space-y-3">
              <Scale className="w-8 h-8 text-[#9B8FC0] mx-auto" />
              <p className="text-sm font-semibold text-[#0B1623]">
                তুলনা করার জন্য কোনো পণ্য নির্বাচন করা হয়নি
              </p>
              <p className="text-xs text-[#475569] max-w-md mx-auto">
                স্টোরফ্রন্ট থেকে পণ্যের &quot;তুলনা&quot; আইকনে চাপ দিন অথবা নিচে থেকে ২-৩টি পণ্য যোগ করুন।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5DFF3]">
                    <th className="w-36 py-3 pr-4 text-xs font-semibold text-[#64748B] align-top">
                      বৈশিষ্ট্য
                    </th>
                    {products.map((p) => (
                      <th key={p.id} className="py-3 px-3 align-top">
                        <div className="bg-[#FFFDF7] border border-[#E5DFF3] rounded-xl p-3 space-y-2.5">
                          <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-white border border-[#E5DFF3]">
                            <ProductMediaArtwork src={getPrimaryProductImage(p)} alt={p.title} />
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-[#0B1623] leading-snug line-clamp-2">
                              {p.title}
                            </p>
                            <button
                              type="button"
                              onClick={() => onRemoveProduct(p.id)}
                              aria-label={`${p.title} তুলনা থেকে সরান`}
                              className="p-1 text-[#7D7496] hover:text-red-600 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEAF8] text-xs">
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#64748B]">মূল্য</td>
                    {products.map((p) => {
                      const bargain = bargainPrices[p.id];
                      const activePrice =
                        typeof bargain === 'number' && bargain > 0 && bargain < p.price
                          ? bargain
                          : p.price;
                      return (
                        <td key={p.id} className="py-3 px-3">
                          <p className="text-base font-mono font-semibold text-[#0B1623] tabular-nums">
                            {formatMoney(activePrice, settings.currencySymbol)}
                          </p>
                          {activePrice < p.price && (
                            <p className="text-[11px] font-mono text-emerald-700 mt-0.5">
                              এআই দরদাম ছাড় (আগে {formatMoney(p.price, settings.currencySymbol)})
                            </p>
                          )}
                          {p.compareAtPrice && p.compareAtPrice > p.price && (
                            <p className="text-[11px] font-mono text-[#64748B] line-through">
                              {formatMoney(p.compareAtPrice, settings.currencySymbol)}
                            </p>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#64748B]">ব্র্যান্ড ও বিভাগ</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-3 text-[#0B1623]">
                        {p.brand} · {p.category}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#64748B]">স্টক অবস্থা</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-3">
                        <span
                          className={
                            p.status === 'out_of_stock' || p.stock <= 0
                              ? 'text-red-600 font-semibold'
                              : p.status === 'low_stock'
                                ? 'text-amber-700 font-semibold'
                                : 'text-emerald-700 font-semibold'
                          }
                        >
                          {p.status === 'out_of_stock' || p.stock <= 0
                            ? 'স্টক শেষ'
                            : `${p.stock}টি স্টকে আছে`}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#64748B] align-top">বিস্তারিত বিবরণ</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-3 text-[#334155] leading-relaxed align-top">
                        {p.description || 'বিস্তারিত বিবরণ নেই'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-[#64748B]">অ্যাকশন</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={p.status === 'out_of_stock' || p.stock <= 0}
                            onClick={() => {
                              onAddToCart(p, 1);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E65C00] disabled:opacity-50"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            ব্যাগে নিন
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenMedia(p, p.videoLink ? 'video' : 'photos');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4]"
                          >
                            {p.videoLink ? (
                              <Video className="w-3.5 h-3.5 text-[#FF6F00]" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-[#FF6F00]" />
                            )}
                            মিডিয়া
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {products.length < 3 && availableSuggestions.length > 0 && (
            <div className="pt-4 border-t border-[#EEEAF8] space-y-2.5">
              <p className="text-xs font-semibold text-[#475569]">
                তুলনায় আরও পণ্য যোগ করুন (সর্বোচ্চ ৩টি):
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSuggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onAddProductToCompare(p)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:border-[#FF6F00] hover:text-[#FF6F00]"
                  >
                    <span>+ {p.title}</span>
                    <span className="font-mono text-[#64748B]">
                      {formatMoney(p.price, settings.currencySymbol)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
