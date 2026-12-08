export const MAX_PRODUCT_IMAGES = 5;

export function isValidProductImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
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

export function extractProductImageList(product?: any): string[] {
  if (!product) return [];
  const candidates: unknown[] = [];
  if (Array.isArray(product.image_urls)) candidates.push(...product.image_urls);
  if (Array.isArray(product.images)) candidates.push(...product.images);
  if (Array.isArray(product.gallery_images)) candidates.push(...product.gallery_images);
  if (typeof product.image_url === 'string' && product.image_url.trim()) {
    // Ensure image_url stays primary if image_urls wasn't already populated
    if (candidates.length === 0) {
      candidates.push(product.image_url.trim());
    } else if (!candidates.includes(product.image_url.trim())) {
      candidates.unshift(product.image_url.trim());
    }
  }
  if (typeof product.image === 'string' && product.image.trim() && candidates.length === 0) {
    candidates.push(product.image.trim());
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of candidates) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_PRODUCT_IMAGES) break;
  }
  return result;
}
