export const MAX_PRODUCT_IMAGES = 5;

export function isValidProductImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  // Allow relative server-hosted upload paths (e.g. /uploads/...)
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface NormalizedProductMedia {
  image_url: string;
  image_urls: string[];
  exceededLimit: boolean;
  invalidUrls: string[];
}

export function normalizeProductMediaInput(input: {
  image_url?: unknown;
  image_urls?: unknown;
  images?: unknown;
  fallbackImageUrl?: string;
}): NormalizedProductMedia {
  const candidates: unknown[] = [];
  if (Array.isArray(input.image_urls)) {
    candidates.push(...input.image_urls);
  } else if (Array.isArray(input.images)) {
    candidates.push(...input.images);
  }

  if (typeof input.image_url === 'string' && input.image_url.trim()) {
    if (candidates.length === 0) {
      candidates.push(input.image_url.trim());
    }
  }

  const seen = new Set<string>();
  const validUrls: string[] = [];
  const invalidUrls: string[] = [];

  for (const item of candidates) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (!isValidProductImageUrl(trimmed)) {
      invalidUrls.push(trimmed);
      continue;
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      validUrls.push(trimmed);
    }
  }

  const exceededLimit = validUrls.length > MAX_PRODUCT_IMAGES;
  const cappedUrls = validUrls.slice(0, MAX_PRODUCT_IMAGES);
  const primary = cappedUrls[0] || (isValidProductImageUrl(input.fallbackImageUrl) ? input.fallbackImageUrl.trim() : '');

  if (cappedUrls.length === 0 && primary) {
    cappedUrls.push(primary);
  }

  return {
    image_url: primary,
    image_urls: cappedUrls,
    exceededLimit,
    invalidUrls,
  };
}
