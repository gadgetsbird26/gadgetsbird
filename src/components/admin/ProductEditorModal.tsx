import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Palette, Plus, Star, Upload, Video, X } from 'lucide-react';
import { Product, ProductColor, ProductStatus } from '../../types';
import { createCleanId, isDirectImageUrl, uploadImageAsset } from '../../lib/media';
import { ProductMediaArtwork } from '../ProductMediaArtwork';

const PRESET_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'কালো', hex: '#111827' },
  { name: 'সাদা', hex: '#F8FAFC' },
  { name: 'নীল', hex: '#2563EB' },
  { name: 'লাল', hex: '#DC2626' },
  { name: 'সবুজ', hex: '#16A34A' },
  { name: 'সোনালি', hex: '#D97706' },
  { name: 'বেগুনি', hex: '#7C3AED' },
  { name: 'গোলাপি', hex: '#EC4899' },
  { name: 'ছাই', hex: '#64748B' },
  { name: 'টিল', hex: '#0D9488' },
];

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

interface ProductEditorModalProps {
  open: boolean;
  initialProduct: Product | null;
  currencySymbol: string;
  onClose: () => void;
  onSave: (product: Product) => Promise<void>;
}

export function ProductEditorModal({
  open,
  initialProduct,
  currencySymbol,
  onClose,
  onSave,
}: ProductEditorModalProps) {
  const [title, setTitle] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('অডিও');
  const [price, setPrice] = useState('0');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [flashSalePrice, setFlashSalePrice] = useState('');
  const [flashSaleEndsAt, setFlashSaleEndsAt] = useState('');
  const [bundleLabel, setBundleLabel] = useState('');
  const [warrantyText, setWarrantyText] = useState('');
  const [minBargainPrice, setMinBargainPrice] = useState('');
  const [resellerPrice, setResellerPrice] = useState('');
  const [suggestedSellMin, setSuggestedSellMin] = useState('');
  const [suggestedSellMax, setSuggestedSellMax] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [wholesaleMinQty, setWholesaleMinQty] = useState('');
  const [packagingCost, setPackagingCost] = useState('');
  const [resellerBadge, setResellerBadge] = useState<'none' | 'trending' | 'winning'>('none');
  const [stock, setStock] = useState('10');
  const [status, setStatus] = useState<ProductStatus>('in_stock');
  const [description, setDescription] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [photoLink, setPhotoLink] = useState('');
  const [videoLink, setVideoLink] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [enableColors, setEnableColors] = useState(false);
  const [colors, setColors] = useState<ProductColor[]>([]);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#111827');
  const [newColorImageUrl, setNewColorImageUrl] = useState('');
  const [newColorPrice, setNewColorPrice] = useState('');
  const [newColorStock, setNewColorStock] = useState('');
  const [uploadingColorImg, setUploadingColorImg] = useState(false);
  const [featured, setFeatured] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState('1');
  const [saving, setSaving] = useState(false);
  const [uploadingMain, setUploadingMain] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const mainFileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const colorFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialProduct) {
      setTitle(initialProduct.title);
      setTitleBn(initialProduct.titleBn || '');
      setBrand(initialProduct.brand);
      setCategory(initialProduct.category);
      setPrice(String(initialProduct.price));
      setCompareAtPrice(
        initialProduct.compareAtPrice !== undefined ? String(initialProduct.compareAtPrice) : ''
      );
      setFlashSalePrice(
        initialProduct.flashSalePrice !== undefined && initialProduct.flashSalePrice > 0
          ? String(initialProduct.flashSalePrice)
          : ''
      );
      setFlashSaleEndsAt(
        initialProduct.flashSaleEndsAt ? initialProduct.flashSaleEndsAt.slice(0, 16) : ''
      );
      setBundleLabel(initialProduct.bundleLabel || '');
      setWarrantyText(initialProduct.warrantyText || '');
      setMinBargainPrice(
        initialProduct.minBargainPrice !== undefined && initialProduct.minBargainPrice > 0
          ? String(initialProduct.minBargainPrice)
          : ''
      );
      setResellerPrice(
        initialProduct.resellerPrice !== undefined && initialProduct.resellerPrice > 0
          ? String(initialProduct.resellerPrice)
          : ''
      );
      setSuggestedSellMin(
        initialProduct.suggestedSellMin !== undefined && initialProduct.suggestedSellMin > 0
          ? String(initialProduct.suggestedSellMin)
          : ''
      );
      setSuggestedSellMax(
        initialProduct.suggestedSellMax !== undefined && initialProduct.suggestedSellMax > 0
          ? String(initialProduct.suggestedSellMax)
          : ''
      );
      setWholesalePrice(
        initialProduct.wholesalePrice !== undefined && initialProduct.wholesalePrice > 0
          ? String(initialProduct.wholesalePrice)
          : ''
      );
      setWholesaleMinQty(
        initialProduct.wholesaleMinQty !== undefined && initialProduct.wholesaleMinQty > 0
          ? String(initialProduct.wholesaleMinQty)
          : ''
      );
      setPackagingCost(
        initialProduct.packagingCost !== undefined && initialProduct.packagingCost >= 0
          ? String(initialProduct.packagingCost)
          : ''
      );
      setResellerBadge(initialProduct.resellerBadge || 'none');
      setStock(String(initialProduct.stock));
      setStatus(initialProduct.status);
      setDescription(initialProduct.description);
      setDescriptionBn(initialProduct.descriptionBn || '');
      setImageUrl(initialProduct.imageUrl);
      setPhotoLink(initialProduct.photoLink);
      setVideoLink(initialProduct.videoLink);
      setGalleryText((initialProduct.galleryImages || []).join('\n'));
      const initialColors = Array.isArray(initialProduct.colors) ? initialProduct.colors : [];
      setEnableColors(initialColors.length > 0);
      setColors(initialColors);
      setNewColorName('');
      setNewColorHex('#111827');
      setNewColorImageUrl('');
      setNewColorPrice('');
      setNewColorStock('');
      setFeatured(initialProduct.featured);
      setIsActive(initialProduct.isActive);
      setSortOrder(String(initialProduct.sortOrder ?? 1));
    } else {
      setTitle('');
      setTitleBn('');
      setBrand('গ্যাজেটস বার্ড');
      setCategory('অডিও');
      setPrice('0');
      setCompareAtPrice('');
      setFlashSalePrice('');
      setFlashSaleEndsAt('');
      setBundleLabel('');
      setWarrantyText('');
      setMinBargainPrice('');
      setResellerPrice('');
      setSuggestedSellMin('');
      setSuggestedSellMax('');
      setWholesalePrice('');
      setWholesaleMinQty('');
      setPackagingCost('');
      setResellerBadge('none');
      setStock('10');
      setStatus('in_stock');
      setDescription('');
      setDescriptionBn('');
      setImageUrl('');
      setPhotoLink('');
      setVideoLink('');
      setGalleryText('');
      setEnableColors(false);
      setColors([]);
      setNewColorName('');
      setNewColorHex('#111827');
      setNewColorImageUrl('');
      setNewColorPrice('');
      setNewColorStock('');
      setFeatured(true);
      setIsActive(true);
      setSortOrder('10');
    }
    setErrorMsg('');
  }, [initialProduct, open]);

  if (!open) return null;

  const currentGalleryList = galleryText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);

  const availableProductPhotos = Array.from(
    new Set([imageUrl.trim(), ...currentGalleryList].filter(Boolean))
  );

  const handleMainImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setUploadingMain(true);
    try {
      const uploadedUrl = await uploadImageAsset(file);
      setImageUrl(uploadedUrl);
      if (!photoLink.trim() || photoLink.startsWith('/src/assets/images/') || photoLink.startsWith('/uploads/')) {
        setPhotoLink(uploadedUrl);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploadingMain(false);
    }
  };

  const handleGalleryImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 12 - currentGalleryList.length);
    if (remainingSlots === 0) {
      setErrorMsg('সর্বোচ্চ ১২টি অতিরিক্ত গ্যালারি ছবি যোগ করা যাবে।');
      return;
    }

    setErrorMsg('');
    setUploadingGallery(true);
    try {
      const selected = files.slice(0, remainingSlots);
      const uploadedUrls: string[] = [];
      for (const file of selected) {
        const url = await uploadImageAsset(file);
        uploadedUrls.push(url);
      }
      const nextList = [...currentGalleryList, ...uploadedUrls].slice(0, 12);
      setGalleryText(nextList.join('\n'));
      if (!imageUrl.trim() && uploadedUrls[0]) {
        setImageUrl(uploadedUrls[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'গ্যালারির ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleColorImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setUploadingColorImg(true);
    try {
      const uploadedUrl = await uploadImageAsset(file);
      setNewColorImageUrl(uploadedUrl);
      if (!currentGalleryList.includes(uploadedUrl) && currentGalleryList.length < 12) {
        setGalleryText([...currentGalleryList, uploadedUrl].join('\n'));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রঙের ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploadingColorImg(false);
    }
  };

  const handleAddColor = (preset?: { name: string; hex: string }) => {
    const name = (preset ? preset.name : newColorName).trim().slice(0, 40);
    const rawHex = (preset ? preset.hex : newColorHex).trim();
    const hex = HEX_COLOR_REGEX.test(rawHex) ? rawHex.toUpperCase() : '#111827';
    const linkedImg = preset ? '' : newColorImageUrl.trim().slice(0, 500);

    if (!name) {
      setErrorMsg('রঙের নাম লিখুন (যেমন: কালো, সাদা, নীল)।');
      return;
    }
    if (colors.length >= 12) {
      setErrorMsg('একটি পণ্যে সর্বোচ্চ ১২টি রঙ যোগ করা যাবে।');
      return;
    }
    if (colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      setErrorMsg(`"${name}" রঙটি ইতিমধ্যে যোগ করা হয়েছে।`);
      return;
    }

    setErrorMsg('');
    const rawPrice = !preset && newColorPrice.trim() ? Number(newColorPrice) : undefined;
    const rawStock = !preset && newColorStock.trim() ? Number(newColorStock) : undefined;
    const nextColor: ProductColor = {
      name,
      hex,
      ...(linkedImg ? { imageUrl: linkedImg } : {}),
      ...(rawPrice !== undefined && Number.isFinite(rawPrice) && rawPrice >= 0
        ? { price: rawPrice }
        : {}),
      ...(rawStock !== undefined && Number.isFinite(rawStock) && rawStock >= 0
        ? { stock: Math.floor(rawStock) }
        : {}),
    };
    setColors((prev) => [...prev, nextColor]);
    setEnableColors(true);
    if (!preset) {
      setNewColorName('');
      setNewColorImageUrl('');
      setNewColorPrice('');
      setNewColorStock('');
    }
  };

  const removeColorItem = (indexToRemove: number) => {
    setColors((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const updateColorStock = (index: number, rawValue: string) => {
    const trimmed = rawValue.trim();
    const parsed = trimmed === '' ? undefined : Math.max(0, Math.min(1000000, Math.floor(Number(trimmed))));
    setColors((prev) =>
      prev.map((c, idx) => {
        if (idx !== index) return c;
        if (parsed === undefined || !Number.isFinite(parsed)) {
          const { stock: _removed, ...rest } = c;
          return rest;
        }
        return { ...c, stock: parsed };
      })
    );
  };

  const updateColorPrice = (index: number, rawValue: string) => {
    const trimmed = rawValue.trim();
    const parsed = trimmed === '' ? undefined : Math.max(0, Math.min(100000000, Number(trimmed)));
    setColors((prev) =>
      prev.map((c, idx) => {
        if (idx !== index) return c;
        if (parsed === undefined || !Number.isFinite(parsed)) {
          const { price: _removed, ...rest } = c;
          return rest;
        }
        return { ...c, price: parsed };
      })
    );
  };

  const colorsWithStockCount = colors.filter((c) => typeof c.stock === 'number' && Number.isFinite(c.stock)).length;
  const totalColorStock = colors.reduce(
    (sum, c) => sum + (typeof c.stock === 'number' && Number.isFinite(c.stock) && c.stock >= 0 ? Math.floor(c.stock) : 0),
    0
  );

  const removeGalleryItem = (indexToRemove: number) => {
    const nextList = currentGalleryList.filter((_, idx) => idx !== indexToRemove);
    setGalleryText(nextList.join('\n'));
  };

  const setGalleryItemAsMain = (url: string) => {
    const prevMain = imageUrl.trim();
    setImageUrl(url);
    if (prevMain && prevMain !== url && !currentGalleryList.includes(prevMain)) {
      setGalleryText(
        [prevMain, ...currentGalleryList.filter((item) => item !== url)].slice(0, 12).join('\n')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const numPrice = Number(price);
    const numStock = Number(stock);
    const numCompare = compareAtPrice.trim() ? Number(compareAtPrice) : undefined;
    const numMinBargain = minBargainPrice.trim() ? Number(minBargainPrice) : undefined;
    const numSort = Number(sortOrder);

    if (!title.trim() || !brand.trim() || !category.trim()) {
      setErrorMsg('পণ্যের নাম, ব্র্যান্ড এবং ক্যাটাগরি অবশ্যই দিতে হবে।');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      setErrorMsg('দাম অবশ্যই একটি সঠিক সংখ্যা হতে হবে।');
      return;
    }
    if (
      numMinBargain !== undefined &&
      (!Number.isFinite(numMinBargain) || numMinBargain < 0 || numMinBargain > numPrice)
    ) {
      setErrorMsg('সর্বনিম্ন বার্গেইন মূল্য ০ থেকে বিক্রয় মূল্যের সমান বা কম হতে হবে।');
      return;
    }
    if (!Number.isFinite(numStock) || numStock < 0) {
      setErrorMsg('স্টক অবশ্যই একটি সঠিক সংখ্যা হতে হবে।');
      return;
    }

    const galleryImages = currentGalleryList;
    const trimmedImage = imageUrl.trim();
    const trimmedPhoto = photoLink.trim();
    const effectiveImageUrl = (
      trimmedImage ||
      (trimmedPhoto && isDirectImageUrl(trimmedPhoto) ? trimmedPhoto : '') ||
      galleryImages[0] ||
      ''
    ).slice(0, 500);

    const sanitizedColors = enableColors
      ? colors
          .filter((c) => c.name.trim() && HEX_COLOR_REGEX.test(c.hex.trim()))
          .slice(0, 12)
          .map((c) => ({
            name: c.name.trim().slice(0, 40),
            hex: c.hex.trim().toUpperCase(),
            ...(c.imageUrl?.trim() ? { imageUrl: c.imageUrl.trim().slice(0, 500) } : {}),
            ...(typeof c.price === 'number' && Number.isFinite(c.price) && c.price >= 0
              ? { price: c.price }
              : {}),
            ...(typeof c.stock === 'number' && Number.isFinite(c.stock) && c.stock >= 0
              ? { stock: Math.floor(c.stock) }
              : {}),
          }))
      : [];
    const allColorsHaveStock =
      sanitizedColors.length > 0 && sanitizedColors.every((c) => typeof c.stock === 'number');
    const resolvedStock = allColorsHaveStock
      ? sanitizedColors.reduce((sum, c) => sum + (c.stock || 0), 0)
      : numStock;
    const resolvedStatus: ProductStatus =
      allColorsHaveStock && resolvedStock <= 0
        ? 'out_of_stock'
        : allColorsHaveStock && resolvedStock > 0 && status === 'out_of_stock'
          ? 'in_stock'
          : status;

    const numFlashPrice = flashSalePrice.trim() ? Number(flashSalePrice) : undefined;
    const payload: Product = {
      id: initialProduct?.id || createCleanId('prod'),
      title: title.trim().slice(0, 120),
      ...(titleBn.trim() ? { titleBn: titleBn.trim().slice(0, 120) } : {}),
      brand: brand.trim().slice(0, 60),
      category: category.trim().slice(0, 50),
      price: numPrice,
      ...(numCompare !== undefined && Number.isFinite(numCompare) && numCompare >= 0
        ? { compareAtPrice: numCompare }
        : {}),
      ...(numFlashPrice !== undefined && Number.isFinite(numFlashPrice) && numFlashPrice > 0
        ? { flashSalePrice: numFlashPrice }
        : {}),
      ...(flashSaleEndsAt.trim()
        ? { flashSaleEndsAt: flashSaleEndsAt.trim().slice(0, 40) }
        : {}),
      ...(bundleLabel.trim() ? { bundleLabel: bundleLabel.trim().slice(0, 80) } : {}),
      ...(warrantyText.trim() ? { warrantyText: warrantyText.trim().slice(0, 200) } : {}),
      ...(numMinBargain !== undefined && Number.isFinite(numMinBargain) && numMinBargain > 0
        ? { minBargainPrice: Math.round(numMinBargain) }
        : {}),
      ...(resellerPrice.trim() !== '' && Number.isFinite(Number(resellerPrice)) && Number(resellerPrice) >= 0
        ? { resellerPrice: Math.round(Number(resellerPrice)) }
        : {}),
      ...(suggestedSellMin.trim() !== '' && Number.isFinite(Number(suggestedSellMin)) && Number(suggestedSellMin) >= 0
        ? { suggestedSellMin: Math.round(Number(suggestedSellMin)) }
        : {}),
      ...(suggestedSellMax.trim() !== '' && Number.isFinite(Number(suggestedSellMax)) && Number(suggestedSellMax) >= 0
        ? { suggestedSellMax: Math.round(Number(suggestedSellMax)) }
        : {}),
      ...(wholesalePrice.trim() !== '' && Number.isFinite(Number(wholesalePrice)) && Number(wholesalePrice) >= 0
        ? { wholesalePrice: Math.round(Number(wholesalePrice)) }
        : {}),
      ...(wholesaleMinQty.trim() !== '' && Number.isFinite(Number(wholesaleMinQty)) && Number(wholesaleMinQty) >= 1
        ? { wholesaleMinQty: Math.round(Number(wholesaleMinQty)) }
        : {}),
      ...(packagingCost.trim() !== '' && Number.isFinite(Number(packagingCost)) && Number(packagingCost) >= 0 && Number(packagingCost) <= 100000
        ? { packagingCost: Math.round(Number(packagingCost)) }
        : {}),
      resellerBadge,
      stock: resolvedStock,
      status: resolvedStatus,
      description: description.trim().slice(0, 1200),
      ...(descriptionBn.trim() ? { descriptionBn: descriptionBn.trim().slice(0, 1200) } : {}),
      imageUrl: effectiveImageUrl,
      photoLink: (trimmedPhoto || effectiveImageUrl).slice(0, 500),
      videoLink: videoLink.trim().slice(0, 500),
      galleryImages,
      colors: sanitizedColors,
      featured,
      isActive,
      sortOrder: Number.isFinite(numSort) && numSort >= 0 ? numSort : 1,
      createdAt: initialProduct?.createdAt,
    };

    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'পণ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1829]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={initialProduct ? 'পণ্য সম্পাদনা করুন' : 'নতুন পণ্য যোগ করুন'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#DDD5F0] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DDD5F0]">
          <h2 className="text-lg font-semibold text-[#1D1829]">
            {initialProduct ? 'পণ্য, ছবি ও ড্রাইভ ভিডিও সম্পাদনা করুন' : 'নতুন পণ্য যোগ করুন'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="পণ্য এডিটর বন্ধ করুন"
            className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#DDD5F0] text-[#574F6E] hover:text-[#1D1829] hover:bg-[#F6F3FC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#3D3554] mb-1">পণ্যের নাম (English / মূল)</label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                বাংলায় পণ্যের নাম (ঐচ্ছিক — খালি রাখলে অটো-বাংলা দেখাবে)
              </label>
              <input
                type="text"
                maxLength={120}
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                placeholder="যেমন: এক্সজি৮৮ প্রো ব্লুটুথ স্মার্ট গ্লাস"
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">ব্র্যান্ড</label>
              <input
                type="text"
                required
                maxLength={60}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">ক্যাটাগরি</label>
              <input
                type="text"
                required
                maxLength={50}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                বিক্রয় মূল্য ({currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                পূর্বের মূল্য ({currencySymbol}, ঐচ্ছিক)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                সর্বনিম্ন বার্গেইন মূল্য ({currencySymbol}, গোপন এআই সীমা — ক্রেতা দেখতে পাবে না)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={minBargainPrice}
                onChange={(e) => setMinBargainPrice(e.target.value)}
                placeholder="যেমন: ৩২০০ (খালি রাখলে এআই দরদাম করবে না)"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            {/* Reseller Pricing & Wholesale Configuration */}
            <div className="sm:col-span-2 p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#3730A3]">
                  রিসেলার ও পাইকারি মূল্য সেটিংস (শুধুমাত্র রিসেলার প্যানেলে দেখাবে)
                </p>
                <span className="text-[11px] font-medium text-indigo-700">
                  খালি রাখলে সাধারণ বিক্রয় মূল্য ব্যবহৃত হবে
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    রিসেলার মূল্য ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={resellerPrice}
                    onChange={(e) => setResellerPrice(e.target.value)}
                    placeholder="যেমন: 650"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    প্রস্তাবিত বিক্রয় (সর্বনিম্ন {currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={suggestedSellMin}
                    onChange={(e) => setSuggestedSellMin(e.target.value)}
                    placeholder="যেমন: 850"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    প্রস্তাবিত বিক্রয় (সর্বোচ্চ {currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={suggestedSellMax}
                    onChange={(e) => setSuggestedSellMax(e.target.value)}
                    placeholder="যেমন: 1500"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    পাইকারি মূল্য ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    placeholder="যেমন: 580"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    পাইকারি সর্বনিম্ন পিস
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={wholesaleMinQty}
                    onChange={(e) => setWholesaleMinQty(e.target.value)}
                    placeholder="যেমন: 12"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    রিসেলার ব্যাজ
                  </label>
                  <select
                    value={resellerBadge}
                    onChange={(e) =>
                      setResellerBadge(e.target.value as 'none' | 'trending' | 'winning')
                    }
                    className="w-full px-3 py-2 text-sm bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  >
                    <option value="none">সাধারণ (ব্যাজ নেই)</option>
                    <option value="trending">Trending (চাহিদা বাড়ছে)</option>
                    <option value="winning">Winning (ভালো বিক্রি হচ্ছে)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#312E81] mb-1">
                    প্যাকেজিং খরচ / প্রতি পিস ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    step="1"
                    value={packagingCost}
                    onChange={(e) => setPackagingCost(e.target.value)}
                    placeholder="যেমন: 20 (খালি রাখলে ডিফল্ট)"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white text-[#1D1829] border border-indigo-200 rounded-lg focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
              </div>
              <p className="text-[11px] text-indigo-700/90">
                প্রতিটি পণ্যের জন্য আলাদা প্যাকেজিং খরচ দিলে রিসেলার অর্ডারে পণ্যের সংখ্যা অনুযায়ী স্বয়ংক্রিয়ভাবে যোগ হবে।
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">স্টকের পরিমাণ</label>
              <input
                type="number"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">স্টকের অবস্থা</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="w-full px-3.5 py-2 text-sm border border-[#D8CFF0] rounded-lg bg-[#F8F6FD] text-[#1D1829] focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="in_stock">স্টকে আছে</option>
                <option value="low_stock">স্টক সীমিত</option>
                <option value="out_of_stock">স্টক নেই</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                পণ্যের বর্ণনা (English / মূল — প্রতিটি পণ্যের নিচে দেখাবে)
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="পণ্যের বিস্তারিত বৈশিষ্ট্য ও বর্ণনা লিখুন..."
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                বাংলায় পণ্যের বর্ণনা (ঐচ্ছিক — খালি রাখলে বাংলা সিলেক্ট করলে অটো-অনুবাদ হবে)
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={descriptionBn}
                onChange={(e) => setDescriptionBn(e.target.value)}
                placeholder="বাংলায় বিস্তারিত বিবরণ লিখতে চাইলে এখানে লিখুন..."
                className="w-full px-3.5 py-2 text-sm bg-[#F8F6FD] text-[#1D1829] placeholder:text-[#847B9D] border border-[#D8CFF0] rounded-lg focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-4">
            <p className="text-xs font-semibold text-[#1D1829]">
              গ্যালারি ছবি আপলোড ও গুগল ড্রাইভ ভিডিও লিংক
            </p>

            {/* Main Photo Upload + URL */}
            <div className="space-y-2">
              <label className="block text-xs text-[#3D3554] font-medium">
                মূল কার্ড ছবি (গ্যালারি থেকে আপলোড অথবা লিংক দিন)
              </label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <div className="w-20 h-16 rounded-lg overflow-hidden bg-[#F4F0FC] border border-[#DDD5F0] shrink-0">
                  <ProductMediaArtwork src={imageUrl} alt={title || 'পণ্য'} />
                </div>
                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={mainFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleMainImageSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingMain}
                      onClick={() => mainFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
                    >
                      {uploadingMain ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {uploadingMain ? 'আপলোড হচ্ছে...' : 'গ্যালারি থেকে ছবি আপলোড'}
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={500}
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... বা গ্যালারি থেকে আপলোড করুন"
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFF0] rounded-lg bg-white text-[#1D1829] placeholder:text-[#847B9D]"
                  />
                  {(imageUrl.trim().startsWith('/uploads/') ||
                    photoLink.trim().startsWith('/uploads/')) && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                      এই পণ্যে পুরনো অস্থায়ী ছবি রয়েছে। ক্রেতারা সবসময় দেখতে পেতে অনুগ্রহ করে &quot;গ্যালারি থেকে ছবি আপলোড&quot; বাটনে ক্লিক করে ছবিটি আবার যোগ করে সংরক্ষণ করুন।
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* External Photo Link */}
            <div>
              <label className="block text-xs text-[#574F6E] mb-1">
                ছবির লিংক (ছবি ও ভিডিও বাটনে ক্লিক করলে ওপেন হবে)
              </label>
              <input
                type="text"
                maxLength={500}
                value={photoLink}
                onChange={(e) => setPhotoLink(e.target.value)}
                placeholder="https://... (গ্যালারি, ড্রাইভ বা ইমেজ লিংক)"
                className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFF0] rounded-lg bg-white text-[#1D1829] placeholder:text-[#847B9D]"
              />
            </div>

            {/* Google Drive / Video Link */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#3D3554]">
                <Video className="w-3.5 h-3.5 text-[#7C3AED]" />
                পণ্যের ভিডিও লিংক (Google Drive / YouTube / MP4)
              </label>
              <input
                type="text"
                maxLength={500}
                value={videoLink}
                onChange={(e) => setVideoLink(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view"
                className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFF0] rounded-lg bg-white text-[#1D1829] placeholder:text-[#847B9D]"
              />
              <p className="text-[11px] text-[#6E6687]">
                গুগল ড্রাইভে ভিডিও রেখে Share → &quot;Anyone with the link&quot; দিয়ে লিংক এখানে দিন; ক্রেতারা সরাসরি প্লে করে দেখতে পারবেন।
              </p>
            </div>

            {/* Additional Gallery Upload + Previews */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#3D3554]">
                  অতিরিক্ত গ্যালারি ছবি ({currentGalleryList.length}/১২)
                </label>
                <div>
                  <input
                    ref={galleryFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleGalleryImagesSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingGallery || currentGalleryList.length >= 12}
                    onClick={() => galleryFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D8CFF0] bg-white text-[#2E2642] rounded-lg hover:bg-[#EDE7FA] disabled:opacity-50"
                  >
                    {uploadingGallery ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-[#7C3AED]" />
                    )}
                    {uploadingGallery ? 'যোগ হচ্ছে...' : 'একসাথে একাধিক ছবি যোগ করুন'}
                  </button>
                </div>
              </div>

              {currentGalleryList.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {currentGalleryList.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative w-20 h-16 rounded-lg overflow-hidden border border-[#D8CFF0] bg-[#F4F0FC] group"
                    >
                      <ProductMediaArtwork src={url} alt={`গ্যালারি ছবি ${idx + 1}`} />
                      <button
                        type="button"
                        onClick={() => setGalleryItemAsMain(url)}
                        title="মূল ছবি হিসেবে সেট করুন"
                        aria-label={`ছবি ${idx + 1} মূল ছবি করুন`}
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                          imageUrl.trim() === url
                            ? 'bg-amber-500 text-white'
                            : 'bg-[#1D1829]/75 text-white hover:bg-amber-500'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGalleryItem(idx)}
                        aria-label={`ছবি ${idx + 1} সরান`}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#1D1829]/80 text-white flex items-center justify-center hover:bg-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={galleryText}
                onChange={(e) => setGalleryText(e.target.value)}
                placeholder="অথবা প্রতি লাইনে ছবির লিংক দিন (https://...)"
                className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFF0] rounded-lg bg-white text-[#1D1829] placeholder:text-[#847B9D]"
              />
            </div>
          </div>

          {/* Optional Color Variants Section */}
          <div className="p-4 rounded-xl bg-[#F8F6FD] border border-[#DDD5F0] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D1829] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableColors}
                  onChange={(e) => setEnableColors(e.target.checked)}
                  className="rounded border-[#D8CFF0] accent-[#7C3AED]"
                />
                <Palette className="w-4 h-4 text-[#7C3AED]" />
                এই পণ্যের জন্য রঙের অপশন চালু করুন (ঐচ্ছিক)
              </label>
              {enableColors && (
                <span className="text-[11px] text-[#6E6687]">{colors.length}/১২টি রঙ</span>
              )}
            </div>

            {enableColors && (
              <div className="space-y-3">
                {/* Quick Preset Swatches */}
                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#574F6E]">দ্রুত রঙ যোগ করুন:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_COLORS.map((preset) => {
                      const alreadyAdded = colors.some(
                        (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                      );
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          disabled={alreadyAdded || colors.length >= 12}
                          onClick={() => handleAddColor(preset)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-white border border-[#D8CFF0] rounded-md text-[#2E2642] hover:border-[#7C3AED] disabled:opacity-40"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: preset.hex }}
                          />
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Color + Optional Linked Image */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-white border border-[#E5DFF3] rounded-lg p-3">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[#574F6E] mb-1">রঙের নাম</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder="যেমন: ম্যাট ব্ল্যাক"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#1D1829]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#574F6E] mb-1">রঙ</label>
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={(e) => setNewColorHex(e.target.value)}
                      className="w-full h-8 p-0.5 border border-[#D8CFF0] rounded-md bg-white cursor-pointer"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label className="block text-[11px] text-[#574F6E]">
                      এই রঙের ছবি (ঐচ্ছিক)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={newColorImageUrl}
                        onChange={(e) => setNewColorImageUrl(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1.5 text-[11px] border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#1D1829]"
                      >
                        <option value="">ছবি নির্বাচন (ঐচ্ছিক)</option>
                        {availableProductPhotos.map((url, idx) => (
                          <option key={`${url}-${idx}`} value={url}>
                            ছবি {idx + 1}
                          </option>
                        ))}
                        {newColorImageUrl && !availableProductPhotos.includes(newColorImageUrl) && (
                          <option value={newColorImageUrl}>আপলোড করা ছবি</option>
                        )}
                      </select>
                      <input
                        ref={colorFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleColorImageSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingColorImg}
                        onClick={() => colorFileInputRef.current?.click()}
                        title="এই রঙের জন্য ছবি আপলোড করুন"
                        className="h-8 px-2 inline-flex items-center justify-center border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#7C3AED] hover:bg-[#EDE7FA] disabled:opacity-50 shrink-0"
                      >
                        {uploadingColorImg ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] text-[#574F6E] mb-1">
                      এই রঙের আলাদা দাম ({currencySymbol}, ঐচ্ছিক)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={newColorPrice}
                      onChange={(e) => setNewColorPrice(e.target.value)}
                      placeholder="খালি রাখলে মূল দামই থাকবে"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#1D1829]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-[#574F6E] mb-1">
                      এই রঙের স্টক (ঐচ্ছিক)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={newColorStock}
                      onChange={(e) => setNewColorStock(e.target.value)}
                      placeholder="খালি রাখলে মূল স্টক"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D8CFF0] rounded-md bg-[#F8F6FD] text-[#1D1829]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={colors.length >= 12 || uploadingColorImg}
                      onClick={() => handleAddColor()}
                      className="w-full h-8 inline-flex items-center justify-center gap-1 px-2.5 text-xs font-medium bg-[#7C3AED] text-white rounded-md hover:bg-[#6D28D9] disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      যোগ
                    </button>
                  </div>
                </div>

                {/* Added Colors List — Inline Editable Stock & Price per Color */}
                {colors.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#3D3554]">
                        প্রতিটি রঙের আলাদা স্টক ও দাম (সরাসরি এডিট করুন):
                      </span>
                      {colorsWithStockCount > 0 && (
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono font-bold text-[#7C3AED]">
                            মোট রঙের স্টক: {totalColorStock}টি
                          </span>
                          <button
                            type="button"
                            onClick={() => setStock(String(totalColorStock))}
                            className="px-2 py-0.5 rounded bg-[#EDE7FA] text-[#5B21B6] font-bold hover:bg-[#DDD5F0]"
                          >
                            মোট স্টকে সেট করুন
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {colors.map((c, idx) => (
                        <div
                          key={`${c.name}-${idx}`}
                          className="grid grid-cols-12 items-center gap-2 px-2.5 py-2 bg-white border border-[#D8CFF0] rounded-lg text-xs text-[#1D1829]"
                        >
                          <div className="col-span-5 sm:col-span-5 flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: c.hex }}
                            />
                            {c.imageUrl && (
                              <span className="w-6 h-6 rounded overflow-hidden border border-[#DDD5F0] shrink-0">
                                <ProductMediaArtwork src={c.imageUrl} alt={c.name} />
                              </span>
                            )}
                            <span className="font-semibold truncate">{c.name}</span>
                          </div>
                          <div className="col-span-3 sm:col-span-3">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={typeof c.price === 'number' ? String(c.price) : ''}
                              onChange={(e) => updateColorPrice(idx, e.target.value)}
                              placeholder={`দাম (${currencySymbol})`}
                              title={`${c.name} রঙের আলাদা দাম (ঐচ্ছিক)`}
                              className="w-full px-2 py-1 text-[11px] font-mono bg-[#F8F6FD] border border-[#D8CFF0] rounded-md text-[#1D1829]"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-3">
                            <input
                              type="number"
                              min="0"
                              max="1000000"
                              step="1"
                              value={typeof c.stock === 'number' ? String(c.stock) : ''}
                              onChange={(e) => updateColorStock(idx, e.target.value)}
                              placeholder="স্টক"
                              title={`${c.name} রঙের স্টক সংখ্যা`}
                              className="w-full px-2 py-1 text-[11px] font-mono font-bold bg-[#F8F6FD] border border-[#7C3AED]/40 rounded-md text-[#1D1829] focus:outline-none focus:border-[#7C3AED]"
                            />
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeColorItem(idx)}
                              aria-label={`${c.name} রঙ সরান`}
                              className="p-1 text-[#6E6687] hover:text-red-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#6E6687]">
                      সব রঙের স্টক দিলে সেভ করার সময় মোট স্টক স্বয়ংক্রিয়ভাবে যোগ হয়ে আপডেট হবে।
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Flash Sale, Combo/Bundle & Warranty Section */}
          <div className="p-4 rounded-xl bg-[#FAF8FE] border border-[#DDD5F0] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                ফ্ল্যাশ সেল দাম ({currencySymbol}, ঐচ্ছিক)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={flashSalePrice}
                onChange={(e) => setFlashSalePrice(e.target.value)}
                placeholder="যেমন: 1490"
                className="w-full px-3 py-2 text-xs font-mono bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                ফ্ল্যাশ সেল শেষের সময় (ঐচ্ছিক)
              </label>
              <input
                type="datetime-local"
                value={flashSaleEndsAt}
                onChange={(e) => setFlashSaleEndsAt(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                কম্বো / বান্ডেল অফার ব্যাজ (ঐচ্ছিক)
              </label>
              <input
                type="text"
                maxLength={80}
                value={bundleLabel}
                onChange={(e) => setBundleLabel(e.target.value)}
                placeholder="যেমন: ২টি নিলে ফ্রি ডেলিভারি ও ছাড়"
                className="w-full px-3 py-2 text-xs bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3D3554] mb-1">
                ওয়ারেন্টি ও রিটার্ন তথ্য (ঐচ্ছিক)
              </label>
              <input
                type="text"
                maxLength={200}
                value={warrantyText}
                onChange={(e) => setWarrantyText(e.target.value)}
                placeholder="যেমন: ৭ দিনের রিপ্লেসমেন্ট ও ৬ মাসের ওয়ারেন্টি"
                className="w-full px-3 py-2 text-xs bg-white text-[#1D1829] border border-[#D8CFF0] rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3D3554]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-[#D8CFF0] accent-[#7C3AED]"
                />
                স্টোরফ্রন্টে দেখান
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3D3554]">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="rounded border-[#D8CFF0] accent-[#7C3AED]"
                />
                ফিচার্ড পণ্য
              </label>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-[#574F6E]">ক্রম নম্বর</label>
              <input
                type="number"
                min="0"
                max="100000"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#F8F6FD] text-[#1D1829] border border-[#D8CFF0] rounded-lg"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {errorMsg}
            </p>
          )}

          <div className="pt-3 border-t border-[#DDD5F0] flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium border border-[#D8CFF0] rounded-lg text-[#3D3554] hover:bg-[#F6F3FC]"
            >
              বাতিল করুন
            </button>
            <button
              type="submit"
              disabled={saving || uploadingMain || uploadingGallery || uploadingColorImg}
              className="px-5 py-2 text-xs font-medium bg-[#7C3AED] text-white rounded-lg hover:bg-[#6D28D9] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'পণ্য সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
