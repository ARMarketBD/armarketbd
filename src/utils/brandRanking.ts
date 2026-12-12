import { BRANDS } from '../data/mockData';
import { BrandItem, brandService } from '../services/brandService';
import { Brand } from '../types/marketplace';

export interface RankedBrand extends Brand {
  slug: string;
  wordmark: string;
  logo_url?: string;
  category: string;
  description: string;
  activeProductsCount: number;
  soldQuantity: number;
  orderCount: number;
  salesRevenue: number;
  is_active: boolean;
  is_featured: boolean;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function mergeAndSortBrands(
  apiBrands: Partial<RankedBrand>[] = [],
  localBrands: BrandItem[] = brandService.getBrands(),
  fallbackBrands: Brand[] = BRANDS
): RankedBrand[] {
  const map = new Map<string, RankedBrand>();

  const upsert = (raw: Partial<RankedBrand> & { name?: string }) => {
    const cleanName = String(raw.name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    const existing = map.get(key);
    const wordmark = String(raw.wordmark || raw.logo || existing?.wordmark || cleanName.toUpperCase()).trim();

    if (!existing) {
      map.set(key, {
        id: raw.id || `brand-${slugify(cleanName)}`,
        name: cleanName,
        slug: raw.slug || `${slugify(cleanName)}-bd`,
        logo: wordmark,
        wordmark,
        logo_url: raw.logo_url || undefined,
        origin: raw.origin || 'Global',
        category: raw.category || 'Verified Brand',
        description: raw.description || `Authentic ${cleanName} products on AR Market BD.`,
        productsCount: Number(raw.productsCount || 0),
        activeProductsCount: Number(raw.activeProductsCount || 0),
        soldQuantity: Number(raw.soldQuantity || 0),
        orderCount: Number(raw.orderCount || 0),
        salesRevenue: Number(raw.salesRevenue || 0),
        is_active: raw.is_active !== false,
        is_featured: Boolean(raw.is_featured),
      });
      return;
    }

    map.set(key, {
      ...existing,
      id: raw.id || existing.id,
      slug: raw.slug || existing.slug,
      logo: wordmark || existing.logo,
      wordmark: wordmark || existing.wordmark,
      logo_url: raw.logo_url || existing.logo_url,
      origin: raw.origin || existing.origin,
      category: raw.category || existing.category,
      description: raw.description || existing.description,
      productsCount: Math.max(existing.productsCount, Number(raw.productsCount || 0)),
      activeProductsCount: Math.max(existing.activeProductsCount, Number(raw.activeProductsCount || 0)),
      soldQuantity: Math.max(existing.soldQuantity, Number(raw.soldQuantity || 0)),
      orderCount: Math.max(existing.orderCount, Number(raw.orderCount || 0)),
      salesRevenue: Math.max(existing.salesRevenue, Number(raw.salesRevenue || 0)),
      is_active: raw.is_active === false ? false : existing.is_active,
      is_featured: existing.is_featured || Boolean(raw.is_featured),
    });
  };

  // Seed with static mock brands + local service brands first, then overlay live server API metrics
  for (const fb of fallbackBrands) {
    upsert(fb);
  }
  for (const lb of localBrands) {
    upsert({
      ...lb,
      logo: lb.wordmark || lb.name.toUpperCase(),
    });
  }
  for (const ab of apiBrands) {
    upsert(ab);
  }

  // Respect explicit local deactivation from Admin Panel
  const inactiveLocalNames = new Set(
    localBrands.filter((b) => b.is_active === false).map((b) => b.name.trim().toLowerCase())
  );

  return Array.from(map.values())
    .filter((b) => b.is_active !== false && !inactiveLocalNames.has(b.name.trim().toLowerCase()))
    .sort((a, b) => {
      if (b.soldQuantity !== a.soldQuantity) return b.soldQuantity - a.soldQuantity;
      if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
      if (b.salesRevenue !== a.salesRevenue) return b.salesRevenue - a.salesRevenue;
      if (b.activeProductsCount !== a.activeProductsCount) {
        return b.activeProductsCount - a.activeProductsCount;
      }
      if (b.productsCount !== a.productsCount) return b.productsCount - a.productsCount;
      return a.name.localeCompare(b.name);
    });
}
