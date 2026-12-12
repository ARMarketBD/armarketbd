import type { CartItem, Product, ProductColorOption } from '../types/marketplace';

export const PRESET_PRODUCT_COLORS: ProductColorOption[] = [
  { name: 'Pearl White', hex: '#F8FAFC' },
  { name: 'Midnight Black', hex: '#0F172A' },
  { name: 'Emerald Teal', hex: '#008080' },
  { name: 'Crimson Red', hex: '#DC2626' },
  { name: 'Royal Blue', hex: '#2563EB' },
  { name: 'Mustard Gold', hex: '#D97706' },
  { name: 'Olive Green', hex: '#4D7C0F' },
  { name: 'Rose Blush', hex: '#F472B6' },
  { name: 'Silver Gray', hex: '#94A3B8' },
  { name: 'Charcoal', hex: '#334155' },
];

export const PRESET_PRODUCT_SIZES: string[] = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'Free Size',
];

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeHexColor(hex: unknown, fallback = '#008080'): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function normalizeProductColors(raw: unknown): ProductColorOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: ProductColorOption[] = [];

  for (const entry of raw) {
    if (!entry) continue;
    let name = '';
    let hex = '#008080';

    if (typeof entry === 'string') {
      name = entry.trim().slice(0, 40);
      const preset = PRESET_PRODUCT_COLORS.find(
        (c) => c.name.toLowerCase() === name.toLowerCase()
      );
      if (preset) hex = preset.hex;
    } else if (typeof entry === 'object') {
      name = String((entry as any).name || (entry as any).label || '')
        .trim()
        .slice(0, 40);
      hex = normalizeHexColor((entry as any).hex || (entry as any).code);
    }

    if (!name) continue;
    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push({ name, hex });
  }

  return result;
}

export function normalizeProductSizes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of raw) {
    const label = String(entry ?? '').trim().slice(0, 30);
    if (!label) continue;
    const dedupeKey = label.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push(label);
  }

  return result;
}

export function resolveProductAttributes(product: Partial<Product> | any): {
  attributesEnabled: boolean;
  colors: ProductColorOption[];
  sizes: string[];
} {
  if (!product) {
    return { attributesEnabled: false, colors: [], sizes: [] };
  }

  const rawColors =
    product.colors !== undefined
      ? product.colors
      : typeof product.colors_json === 'string'
      ? safeParseJsonArray(product.colors_json)
      : [];

  const rawSizes =
    product.sizes !== undefined
      ? product.sizes
      : typeof product.sizes_json === 'string'
      ? safeParseJsonArray(product.sizes_json)
      : [];

  const colors = normalizeProductColors(rawColors);
  const sizes = normalizeProductSizes(rawSizes);

  const explicitFlag =
    product.attributesEnabled !== undefined
      ? Boolean(product.attributesEnabled)
      : product.attributes_enabled !== undefined
      ? Boolean(product.attributes_enabled)
      : colors.length > 0 || sizes.length > 0;

  if (!explicitFlag) {
    return { attributesEnabled: false, colors: [], sizes: [] };
  }

  return {
    attributesEnabled: true,
    colors,
    sizes,
  };
}

function safeParseJsonArray(input: string): unknown[] {
  try {
    const parsed = JSON.parse(input);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getCartVariantKey(
  productId: string,
  selectedColor?: string,
  selectedSize?: string
): string {
  const cleanColor = (selectedColor || '').trim();
  const cleanSize = (selectedSize || '').trim();
  if (!cleanColor && !cleanSize) {
    return productId;
  }
  return `${productId}::${cleanColor}::${cleanSize}`;
}

export function getCartItemMatchKey(item: Pick<CartItem, 'product' | 'selectedColor' | 'selectedSize' | 'variantKey'>): string {
  if (item.variantKey) return item.variantKey;
  return getCartVariantKey(item.product.id, item.selectedColor, item.selectedSize);
}

const COMMON_COLOR_HEX_MAP: Record<string, string> = {
  white: '#FFFFFF',
  'pearl white': '#F8FAFC',
  ivory: '#FFFFF0',
  cream: '#FFFDD0',
  black: '#0F172A',
  'midnight black': '#0F172A',
  charcoal: '#334155',
  gray: '#94A3B8',
  grey: '#94A3B8',
  silver: '#CBD5E1',
  'silver gray': '#94A3B8',
  red: '#DC2626',
  crimson: '#DC2626',
  'crimson red': '#DC2626',
  maroon: '#800000',
  burgundy: '#800020',
  pink: '#EC4899',
  rose: '#F472B6',
  'rose blush': '#F472B6',
  peach: '#FDBA74',
  coral: '#FB7185',
  orange: '#EA580C',
  yellow: '#EAB308',
  gold: '#D97706',
  'mustard gold': '#D97706',
  mustard: '#CA8A04',
  beige: '#E7D8C3',
  khaki: '#C3B091',
  brown: '#78350F',
  coffee: '#6F4E37',
  bronze: '#B45309',
  green: '#16A34A',
  olive: '#4D7C0F',
  'olive green': '#4D7C0F',
  mint: '#6EE7B7',
  emerald: '#059669',
  teal: '#008080',
  'emerald teal': '#008080',
  cyan: '#06B6D4',
  'sky blue': '#38BDF8',
  blue: '#2563EB',
  'royal blue': '#2563EB',
  navy: '#1E3A8A',
  'navy blue': '#1E3A8A',
  indigo: '#4F46E5',
  purple: '#9333EA',
  violet: '#7C3AED',
  lavender: '#C4B5FD',
  magenta: '#DB2777',
};

export function resolveColorSwatchHex(colorName?: string, source?: any): string {
  const explicitHex =
    source?.selected_color_hex ||
    source?.selectedColorHex ||
    source?.color_hex ||
    source?.colorHex;
  if (typeof explicitHex === 'string' && HEX_COLOR_RE.test(explicitHex.trim())) {
    return explicitHex.trim().toUpperCase();
  }

  const cleanName = String(colorName || '').trim();
  if (!cleanName) return '#64748B';
  const lower = cleanName.toLowerCase();

  // Check inline product colors array if provided on item/product
  const candidateColorsRaw = source?.product?.colors ?? source?.colors;
  if (Array.isArray(candidateColorsRaw)) {
    const matched = candidateColorsRaw.find(
      (c: any) => c && String(c.name || '').trim().toLowerCase() === lower
    );
    if (matched?.hex && HEX_COLOR_RE.test(String(matched.hex).trim())) {
      return String(matched.hex).trim().toUpperCase();
    }
  }

  // Check preset product colors
  const presetMatch = PRESET_PRODUCT_COLORS.find((c) => c.name.toLowerCase() === lower);
  if (presetMatch) return presetMatch.hex;

  // Check exact common color dictionary
  if (COMMON_COLOR_HEX_MAP[lower]) {
    return COMMON_COLOR_HEX_MAP[lower];
  }

  // Fallback: check individual words from right to left (e.g. "Matte Black" -> "black")
  const tokens = lower.split(/[\s_-]+/).filter(Boolean);
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (COMMON_COLOR_HEX_MAP[tokens[i]]) {
      return COMMON_COLOR_HEX_MAP[tokens[i]];
    }
  }

  return '#64748B';
}

export function normalizeRawProductToFrontend(p: any): Product {
  if (!p) return {} as Product;
  let segment: 'retail' | 'wholesale' | 'import' = 'retail';
  const vType = String(p.vendor_type || p.segment || '').toLowerCase();
  if (vType.includes('wholesal')) {
    segment = 'wholesale';
  } else if (vType.includes('import')) {
    segment = 'import';
  }

  const numericStock = Math.max(0, Number(p.stock ?? 0));
  const normalizedStatus = p.status || (numericStock > 0 ? 'active' : 'out_of_stock');

  const uploadedGallery: string[] = [];
  const pushImg = (val: unknown) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed && !uploadedGallery.includes(trimmed)) {
        uploadedGallery.push(trimmed);
      }
    }
  };
  pushImg(p.image);
  pushImg(p.image_url);
  if (Array.isArray(p.images)) p.images.forEach(pushImg);
  if (Array.isArray(p.gallery_images)) p.gallery_images.forEach(pushImg);
  if (Array.isArray(p.image_urls)) p.image_urls.forEach(pushImg);

  const sellerObj = p.seller && typeof p.seller === 'object' ? p.seller : {};
  const sellerName = sellerObj.name || p.seller_name || 'Verified Merchant';
  const sellerId = sellerObj.id || p.seller_id || '';
  const sellerBadge =
    sellerObj.badge ||
    p.badge ||
    (segment === 'wholesale'
      ? 'Verified Wholesaler'
      : segment === 'import'
      ? 'Certified Importer'
      : 'Verified Retailer');
  const sellerLevel = sellerObj.level || p.seller_level || undefined;
  const sellerLevelLabel = sellerObj.levelLabel || p.seller_level_label || undefined;
  const sellerBadgeUrl = sellerObj.badgeUrl || p.seller_badge_url || undefined;

  return {
    id: p.id,
    title: p.title || 'Product',
    brand: p.brand ? String(p.brand).trim() : undefined,
    segment,
    category: p.category || 'General',
    price: Number(p.price) || 0,
    originalPrice: p.old_price || p.originalPrice ? Number(p.old_price || p.originalPrice) : undefined,
    rating: Number(p.rating) || 5.0,
    reviewsCount: Number(p.reviewsCount || p.reviews_count) || 0,
    image: uploadedGallery[0] || p.image || p.image_url || '',
    images: uploadedGallery.length > 0 ? uploadedGallery : p.images || [],
    seller: {
      id: sellerId,
      name: sellerName,
      badge: sellerBadge,
      verified: Boolean(sellerObj.verified),
      level: sellerLevel,
      levelLabel: sellerLevelLabel,
      badgeUrl: sellerBadgeUrl,
    },
    moq: p.moq ? Number(p.moq) : undefined,
    originCountry: p.origin_country || p.originCountry || undefined,
    supplierCity: p.supplier_city || p.supplierCity || undefined,
    supplierCountry: p.supplier_country || p.supplierCountry || undefined,
    inStock: numericStock > 0 && normalizedStatus !== 'out_of_stock',
    stock: numericStock,
    status: normalizedStatus,
    isTrending: Boolean(p.isTrending || p.is_trending),
    isBestProduct: Boolean(p.isBestProduct || p.is_best_product),
    isFeatured: Boolean(p.isFeatured || p.is_featured),
    description: p.description || '',
    colors: p.colors || [],
    sizes: p.sizes || [],
  };
}
