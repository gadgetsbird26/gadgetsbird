import { useEffect, useState } from 'react';
import { resolveDisplayImageUrl } from '../lib/media';

interface ProductMediaArtworkProps {
  src: string;
  alt: string;
  className?: string;
}

export function ProductMediaArtwork({ src, alt, className = '' }: ProductMediaArtworkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const lowerAlt = alt.toLowerCase();
  const isEarbuds =
    lowerAlt.includes('ear') ||
    lowerAlt.includes('bud') ||
    lowerAlt.includes('audio') ||
    lowerAlt.includes('headphone') ||
    lowerAlt.includes('airpod');
  const isWatch = lowerAlt.includes('watch') || lowerAlt.includes('smart');
  const isKeyboard = lowerAlt.includes('key') || lowerAlt.includes('board');

  if (src === 'svg:dac' || !src || src.startsWith('/uploads/') || failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#FBF6EB] via-[#F5EFE0] to-[#EFE5D0] flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
        aria-label={alt}
      >
        <svg
          viewBox="0 0 320 220"
          className="w-full h-full max-w-[220px] drop-shadow-sm mb-2"
          fill="none"
        >
          {isEarbuds ? (
            <>
              <rect x="80" y="70" width="160" height="90" rx="30" fill="#FF6F00" opacity="0.1" />
              <rect
                x="90"
                y="80"
                width="140"
                height="70"
                rx="24"
                fill="#FFFFFF"
                stroke="#FF6F00"
                strokeWidth="2.5"
              />
              <circle cx="160" cy="115" r="14" fill="#FF6F00" opacity="0.2" />
              <circle cx="160" cy="115" r="6" fill="#FF6F00" />
              <path
                d="M110 70C110 50 130 45 140 45C150 45 155 55 155 70"
                stroke="#FF6F00"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M210 70C210 50 190 45 180 45C170 45 165 55 165 70"
                stroke="#FF6F00"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </>
          ) : isWatch ? (
            <>
              <rect x="120" y="40" width="80" height="140" rx="16" fill="#FF6F00" opacity="0.1" />
              <rect
                x="130"
                y="55"
                width="60"
                height="110"
                rx="12"
                fill="#FFFFFF"
                stroke="#FF6F00"
                strokeWidth="2.5"
              />
              <circle cx="160" cy="110" r="22" stroke="#FF6F00" strokeWidth="2" strokeDasharray="4 2" />
              <circle cx="160" cy="110" r="8" fill="#FF6F00" />
            </>
          ) : isKeyboard ? (
            <>
              <rect
                x="50"
                y="70"
                width="220"
                height="90"
                rx="14"
                fill="#FFFFFF"
                stroke="#FF6F00"
                strokeWidth="2.5"
              />
              <rect x="70" y="90" width="30" height="20" rx="4" fill="#FF6F00" opacity="0.2" />
              <rect x="110" y="90" width="30" height="20" rx="4" fill="#FF6F00" opacity="0.2" />
              <rect x="150" y="90" width="30" height="20" rx="4" fill="#FF6F00" opacity="0.2" />
              <rect x="190" y="90" width="60" height="20" rx="4" fill="#FF6F00" opacity="0.3" />
              <rect x="70" y="120" width="180" height="20" rx="4" fill="#FF6F00" opacity="0.15" />
            </>
          ) : (
            <>
              <rect x="48" y="64" width="224" height="92" rx="14" fill="#FFFFFF" />
              <rect x="52" y="68" width="216" height="84" rx="11" stroke="#DFD2B8" strokeWidth="1.5" />
              <circle cx="96" cy="110" r="18" fill="#FFFDF7" stroke="#FF6F00" strokeWidth="2.5" />
              <circle cx="96" cy="110" r="7" fill="#FF8A00" />
              <circle cx="150" cy="110" r="11" fill="#FFFDF7" stroke="#8A7C65" strokeWidth="2" />
              <circle cx="150" cy="110" r="4" fill="#E56200" />
              <rect x="184" y="96" width="58" height="28" rx="6" fill="#FBF6EB" stroke="#EADFC9" />
              <rect x="194" y="106" width="38" height="4" rx="2" fill="#FF6F00" />
              <rect x="194" y="114" width="24" height="3" rx="1.5" fill="#C9BA9E" />
            </>
          )}
        </svg>
        <p className="text-xs font-semibold text-[#1E2D3D] line-clamp-1 max-w-[220px]">{alt}</p>
        <span className="text-[10px] text-[#FF6F00] font-medium mt-0.5">গ্যাজেটস বার্ড স্টুডিও</span>
      </div>
    );
  }

  const safeUrl = resolveDisplayImageUrl(src);

  if (!safeUrl) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#FBF6EB] via-[#F5EFE0] to-[#EFE5D0] flex flex-col items-center justify-center p-6 text-center select-none ${className}`}
        aria-label={alt}
      >
        <p className="text-xs font-semibold text-[#1E2D3D] line-clamp-1 max-w-[220px]">{alt}</p>
        <span className="text-[10px] text-[#FF6F00] font-medium mt-0.5">গ্যাজেটস বার্ড স্টুডিও</span>
      </div>
    );
  }

  return (
    <img
      src={safeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
