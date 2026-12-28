import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl || safeUrl.startsWith('/')) return null;

  try {
    const url = new URL(safeUrl);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com') {
      return null;
    }

    const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    if (fileMatch?.[1]) {
      return fileMatch[1];
    }

    const idParam = url.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,80}$/.test(idParam)) {
      return idParam;
    }

    return null;
  } catch {
    return null;
  }
}

export function resolveDisplayImageUrl(rawUrl: string): string | null {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return null;
  const driveId = extractGoogleDriveFileId(safeUrl);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1200`;
  }
  return safeUrl;
}

export type VideoEmbedKind = 'youtube' | 'vimeo' | 'google_drive' | 'direct_video' | 'external_only';

export interface ParsedVideoEmbed {
  kind: VideoEmbedKind;
  embedUrl: string | null;
  originalUrl: string | null;
}

export function parseVideoUrl(rawUrl: string): ParsedVideoEmbed {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) {
    return { kind: 'external_only', embedUrl: null, originalUrl: null };
  }

  try {
    const url = new URL(safeUrl, 'https://example.com');
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    // Google Drive video preview embed
    const driveId = extractGoogleDriveFileId(safeUrl);
    if (driveId) {
      return {
        kind: 'google_drive',
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        originalUrl: safeUrl,
      };
    }

    // YouTube standard, shorts, live, or youtu.be
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${v}`,
          originalUrl: safeUrl,
        };
      }
      const pathParts = url.pathname.split('/').filter(Boolean);
      if (
        (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live') &&
        pathParts[1] &&
        /^[a-zA-Z0-9_-]{6,20}$/.test(pathParts[1])
      ) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${pathParts[1]}`,
          originalUrl: safeUrl,
        };
      }
    }

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          originalUrl: safeUrl,
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const segments = url.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1];
      if (last && /^\d{5,15}$/.test(last)) {
        return {
          kind: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${last}`,
          originalUrl: safeUrl,
        };
      }
    }

    // Direct HTML5 video files
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url.pathname)) {
      return {
        kind: 'direct_video',
        embedUrl: safeUrl,
        originalUrl: safeUrl,
      };
    }

    return {
      kind: 'external_only',
      embedUrl: null,
      originalUrl: safeUrl,
    };
  } catch {
    return {
      kind: 'external_only',
      embedUrl: null,
      originalUrl: safeUrl,
    };
  }
}

export function formatMoney(amount: number, currencySymbol = '৳'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `${currencySymbol}${safeAmount.toLocaleString('en-US', {
    minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function createCleanId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${random}`;
}

export function isDirectImageUrl(rawUrl: string): boolean {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return false;
  return (
    safe.startsWith('/api/media/') ||
    safe.startsWith('/uploads/') ||
    /\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i.test(safe) ||
    Boolean(extractGoogleDriveFileId(safe))
  );
}

export function getPrimaryProductImage(product: {
  imageUrl?: string;
  galleryImages?: string[];
  photoLink?: string;
}): string {
  const main = (product.imageUrl || '').trim();
  if (main) return main;
  const firstGallery = (product.galleryImages || []).find((url) => Boolean(url && url.trim()));
  if (firstGallery) return firstGallery.trim();
  const photo = (product.photoLink || '').trim();
  if (photo && isDirectImageUrl(photo)) return photo;
  return '';
}

export function getAllProductImages(product: {
  imageUrl?: string;
  galleryImages?: string[];
  photoLink?: string;
  colors?: Array<{ imageUrl?: string }>;
}): string[] {
  const safePhotoLink = sanitizeExternalUrl(product.photoLink || '');
  const colorImages = (product.colors || []).map((c) => (c.imageUrl || '').trim());
  return Array.from(
    new Set(
      [
        (product.imageUrl || '').trim(),
        ...(product.galleryImages || []).map((url) => (url || '').trim()),
        ...colorImages,
        ...(safePhotoLink && isDirectImageUrl(safePhotoLink) ? [safePhotoLink] : []),
      ].filter(Boolean)
    )
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবিটি পড়া সম্ভব হয়নি।'));
    reader.readAsDataURL(file);
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((b64.length * 3) / 4);
}

export async function compressImageForUpload(file: File): Promise<{
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  sizeBytes: number;
  filename: string;
}> {
  const safeFilename = (
    file.name.replace(/[^a-zA-Z0-9._\-\u0980-\u09FF ]+/g, '').trim() || `image_${Date.now()}.jpg`
  ).slice(0, 120);

  const rawDataUrl = await readFileAsDataUrl(file);
  if (file.type === 'image/gif') {
    const rawBytes = estimateBase64Bytes(rawDataUrl);
    if (rawBytes > 0 && rawBytes <= 650 * 1024 && rawDataUrl.length <= 920000) {
      return {
        dataUrl: rawDataUrl,
        mimeType: 'image/gif',
        sizeBytes: rawBytes,
        filename: safeFilename,
      };
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const tryEncode = (maxDim: number, mime: 'image/jpeg' | 'image/png' | 'image/webp', quality: number): string => {
        let width = img.naturalWidth || img.width || 800;
        let height = img.naturalHeight || img.height || 800;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return rawDataUrl;
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        return canvas.toDataURL(mime, quality);
      };

      const prefersPng = file.type === 'image/png';
      const candidates: Array<{ dim: number; mime: 'image/jpeg' | 'image/png' | 'image/webp'; q: number }> = prefersPng
        ? [
            { dim: 1080, mime: 'image/png', q: 0.9 },
            { dim: 900, mime: 'image/webp', q: 0.84 },
            { dim: 1080, mime: 'image/jpeg', q: 0.84 },
            { dim: 900, mime: 'image/jpeg', q: 0.74 },
            { dim: 760, mime: 'image/jpeg', q: 0.65 },
          ]
        : [
            { dim: 1080, mime: 'image/jpeg', q: 0.84 },
            { dim: 1000, mime: 'image/jpeg', q: 0.75 },
            { dim: 850, mime: 'image/jpeg', q: 0.68 },
            { dim: 720, mime: 'image/jpeg', q: 0.6 },
          ];

      for (const c of candidates) {
        const out = tryEncode(c.dim, c.mime, c.q);
        const bytes = estimateBase64Bytes(out);
        if (bytes > 0 && bytes <= 640 * 1024 && out.length <= 900000) {
          const matchedMime = out.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,/);
          const finalMime = (matchedMime?.[1] || 'image/jpeg') as
            | 'image/jpeg'
            | 'image/png'
            | 'image/webp'
            | 'image/gif';
          resolve({
            dataUrl: out,
            mimeType: finalMime,
            sizeBytes: bytes,
            filename: safeFilename,
          });
          return;
        }
      }

      reject(new Error('ছবিটি অনেক বড় হওয়ায় আপলোড করা যায়নি। অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।'));
    };
    img.onerror = () => reject(new Error('অনুগ্রহ করে সঠিক ফরম্যাটের ছবি (JPG, PNG, WEBP) নির্বাচন করুন।'));
    img.src = rawDataUrl;
  });
}

export async function uploadImageAsset(file: File): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('ছবি আপলোড করতে অ্যাডমিন অ্যাকাউন্টে লগইন থাকতে হবে।');
  }

  const compressed = await compressImageForUpload(file);
  const assetId = createCleanId('med');

  await setDoc(doc(db, 'mediaAssets', assetId), {
    filename: compressed.filename,
    mimeType: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
    uploadedByUid: user.uid,
    createdAt: serverTimestamp(),
  });

  return `/api/media/${assetId}`;
}

