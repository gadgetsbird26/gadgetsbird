export function normalizeWhatsAppNumber(raw: string): string | null {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Standard Bangladeshi 11-digit mobile number (01XXXXXXXXX -> 8801XXXXXXXXX)
  if (/^01\d{9}$/.test(digits)) {
    digits = `880${digits.slice(1)}`;
  } else if (/^1\d{9}$/.test(digits)) {
    digits = `880${digits}`;
  }

  if (!/^\d{8,15}$/.test(digits)) {
    return null;
  }
  return digits;
}

export function formatWhatsAppDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (!clean) return '';
  if (clean.startsWith('880') && clean.length === 13) {
    return `+880 ${clean.slice(3, 7)}-${clean.slice(7)}`;
  }
  return `+${clean}`;
}

export function buildWhatsAppUrl(digits: string, message: string): string {
  const clean = normalizeWhatsAppNumber(digits);
  if (!clean) return '';
  const text = message.trim();
  return text
    ? `https://wa.me/${clean}?text=${encodeURIComponent(text)}`
    : `https://wa.me/${clean}`;
}
