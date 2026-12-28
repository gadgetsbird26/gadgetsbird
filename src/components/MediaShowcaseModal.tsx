import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Image as ImageIcon, Play, Video, X } from 'lucide-react';
import { Product } from '../types';
import {
  getAllProductImages,
  getPrimaryProductImage,
  parseVideoUrl,
} from '../lib/media';
import { ProductMediaArtwork } from './ProductMediaArtwork';

interface MediaShowcaseModalProps {
  product: Product | null;
  initialTab?: 'photos' | 'video';
  onClose: () => void;
}

export function MediaShowcaseModal({
  product,
  initialTab = 'photos',
  onClose,
}: MediaShowcaseModalProps) {
  const [activeTab, setActiveTab] = useState<'photos' | 'video'>(initialTab);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);

  useEffect(() => {
    setActiveTab(initialTab);
    setSelectedPhotoIdx(0);
  }, [product, initialTab]);

  if (!product) return null;

  const parsedVideo = parseVideoUrl(product.videoLink);
  const photoSet = getAllProductImages(product);
  const currentPhoto = photoSet[selectedPhotoIdx] || getPrimaryProductImage(product);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1623]/45 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white border border-[#EADFC9] rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#EADFC9]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#EADFC9] bg-[#FBF6EB] text-[#0B1623] rounded-lg hover:bg-[#EFE6D4] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              পেছনে যান
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">
                {product.brand} · {product.category}
              </p>
              <h2
                id="media-modal-title"
                className="text-base sm:text-lg font-semibold text-[#0B1623] truncate"
              >
                {product.title} — ছবি ও ভিডিও
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="মিডিয়া ভিউয়ার বন্ধ করুন"
            className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#EADFC9] text-[#475569] hover:text-[#0B1623] hover:bg-[#FBF6EB] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch & Direct Admin Links */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[#FBF6EB] border-b border-[#EADFC9]">
          <div className="inline-flex items-center p-1 bg-white border border-[#EADFC9] rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('photos')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'photos'
                  ? 'bg-[#FF6F00] text-white'
                  : 'text-[#475569] hover:text-[#0B1623]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              ছবি ({photoSet.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('video')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'video'
                  ? 'bg-[#FF6F00] text-white'
                  : 'text-[#475569] hover:text-[#0B1623]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              ভিডিও রিভিউ
            </button>
          </div>


        </div>

        {/* Viewport */}
        <div className="p-5 overflow-y-auto space-y-4">
          {activeTab === 'photos' ? (
            <div className="space-y-4">
              <div className="aspect-video w-full bg-[#FBF6EB] rounded-xl overflow-hidden border border-[#EADFC9]">
                <ProductMediaArtwork src={currentPhoto} alt={product.title} />
              </div>

              {photoSet.length > 1 && (
                <div className="flex items-center gap-3 overflow-x-auto pb-1">
                  {photoSet.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setSelectedPhotoIdx(idx)}
                      className={`w-24 h-16 rounded-lg overflow-hidden border-2 transition-all shrink-0 ${
                        selectedPhotoIdx === idx
                          ? 'border-[#FF6F00]'
                          : 'border-[#EADFC9] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <ProductMediaArtwork src={url} alt={`${product.title} ছবি ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}


            </div>
          ) : (
            <div className="space-y-4">
              {parsedVideo.embedUrl &&
              (parsedVideo.kind === 'youtube' ||
                parsedVideo.kind === 'vimeo' ||
                parsedVideo.kind === 'google_drive') ? (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-[#EADFC9]">
                  <iframe
                    src={parsedVideo.embedUrl}
                    title={`${product.title} ভিডিও ডেমো`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : parsedVideo.embedUrl && parsedVideo.kind === 'direct_video' ? (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-[#EADFC9]">
                  <video
                    src={parsedVideo.embedUrl}
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : parsedVideo.originalUrl ? (
                <div className="aspect-video w-full rounded-xl bg-[#FBF6EB] border border-[#EADFC9] text-[#0B1623] flex flex-col items-center justify-center p-8 text-center">
                  <div className="w-12 h-12 rounded-full bg-[#FFEAD6] text-[#FF6F00] flex items-center justify-center mb-4">
                    <Play className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">বাইরের ভিডিও লিংক যুক্ত রয়েছে</h3>
                  <p className="text-sm text-[#475569] max-w-md mb-6 break-all">
                    এই পণ্যের জন্য স্টোর অ্যাডমিন একটি সরাসরি ভিডিও লিংক যুক্ত করেছেন। নিচের বাটনে ক্লিক করে ভিডিওটি দেখুন।
                  </p>
                  <a
                    href={parsedVideo.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#FF6F00] text-white rounded-lg hover:bg-[#E65C00] transition-colors whitespace-nowrap"
                  >
                    ভিডিও লিংক খুলুন
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              ) : (
                <div className="aspect-video w-full rounded-xl bg-[#FBF6EB] border border-[#EADFC9] flex flex-col items-center justify-center p-8 text-center">
                  <Video className="w-8 h-8 text-[#FF6F00] mb-3" />
                  <p className="text-sm font-medium text-[#0B1623]">এখনো কোনো ভিডিও লিংক যোগ করা হয়নি</p>
                  <p className="text-xs text-[#475569] mt-1">
                    অ্যাডমিন প্যানেল থেকে গুগল ড্রাইভ, ইউটিউব, ভিমিও বা যেকোনো ভিডিও লিংক যুক্ত করা যাবে।
                  </p>
                </div>
              )}


            </div>
          )}

          <p className="text-sm text-[#334155] leading-relaxed pt-1">{product.description}</p>
        </div>
      </div>
    </div>
  );
}
