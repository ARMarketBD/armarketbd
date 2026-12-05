import { Product, Seller } from '../types/marketplace';
import { getCachedPublicSellerLevel } from '../services/levelApi';

export type SellerLevelTier = 'bronze' | 'silver' | 'gold';
export type SellerLevelFilterValue = 'all' | SellerLevelTier;

export const SELLER_LEVEL_OPTIONS: ReadonlyArray<{
  value: SellerLevelTier;
  label: 'Bronze' | 'Silver' | 'Gold';
}> = [
  { value: 'bronze', label: 'Bronze' },
  { value: 'silver', label: 'Silver' },
  { value: 'gold', label: 'Gold' },
];

type ParsedTierResult = SellerLevelTier | 'unqualified' | null;

function parseSellerLevelToken(value: unknown): ParsedTierResult {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;

  if (
    normalized === 'unqualified' ||
    normalized.includes('not qualified') ||
    normalized.includes('unqualified')
  ) {
    return 'unqualified';
  }

  if (
    normalized === 'bronze' ||
    normalized === 'bronze seller' ||
    /^bronze(\b|[-_\s])/.test(normalized)
  ) {
    return 'bronze';
  }

  if (
    normalized === 'silver' ||
    normalized === 'silver seller' ||
    /^silver(\b|[-_\s])/.test(normalized)
  ) {
    return 'silver';
  }

  if (
    normalized === 'gold' ||
    normalized === 'gold seller' ||
    /^gold(\b|[-_\s])/.test(normalized)
  ) {
    return 'gold';
  }

  return null;
}

/**
 * Normalizes Seller Level variations (e.g., 'bronze', 'Bronze', 'Bronze Seller',
 * 'silver', 'Silver Seller', 'gold', 'Gold Seller') into 'bronze' | 'silver' | 'gold'.
 * Explicitly returns null for 'unqualified' / 'Bronze – Not Qualified' / missing levels.
 */
export function normalizeSellerLevelTier(
  rawLevel?: unknown,
  rawLabel?: unknown
): SellerLevelTier | null {
  const parsedLevel = parseSellerLevelToken(rawLevel);
  if (parsedLevel === 'unqualified') return null;
  if (parsedLevel) return parsedLevel;

  const parsedLabel = parseSellerLevelToken(rawLabel);
  if (parsedLabel === 'unqualified') return null;
  if (parsedLabel) return parsedLabel;

  return null;
}

export function resolveProductSellerLevel(product: Product): SellerLevelTier | null {
  const raw = product as Product & {
    seller_level?: unknown;
    seller_level_label?: unknown;
    sellerLevel?: unknown;
    sellerLevelLabel?: unknown;
  };

  const levelCandidates = [
    product.seller?.level,
    raw.sellerLevel,
    raw.seller_level,
  ];
  const labelCandidates = [
    product.seller?.levelLabel,
    raw.sellerLevelLabel,
    raw.seller_level_label,
  ];

  for (const candidate of levelCandidates) {
    const parsed = parseSellerLevelToken(candidate);
    if (parsed === 'unqualified') return null;
    if (parsed) return parsed;
  }

  for (const candidate of labelCandidates) {
    const parsed = parseSellerLevelToken(candidate);
    if (parsed === 'unqualified') return null;
    if (parsed) return parsed;
  }

  const cached = getCachedPublicSellerLevel(product.seller?.id);
  if (cached) {
    return normalizeSellerLevelTier(cached.level, cached.label);
  }

  return null;
}

export function resolveSellerDirectoryLevel(seller: Seller): SellerLevelTier | null {
  const raw = seller as Seller & {
    seller_level?: unknown;
    seller_level_label?: unknown;
    level?: unknown;
    levelLabel?: unknown;
  };

  const levelCandidates = [seller.sellerLevel, raw.seller_level, raw.level];
  const labelCandidates = [
    seller.sellerLevelLabel,
    raw.seller_level_label,
    raw.levelLabel,
  ];

  for (const candidate of levelCandidates) {
    const parsed = parseSellerLevelToken(candidate);
    if (parsed === 'unqualified') return null;
    if (parsed) return parsed;
  }

  for (const candidate of labelCandidates) {
    const parsed = parseSellerLevelToken(candidate);
    if (parsed === 'unqualified') return null;
    if (parsed) return parsed;
  }

  const cached = getCachedPublicSellerLevel(seller.id);
  if (cached) {
    return normalizeSellerLevelTier(cached.level, cached.label);
  }

  return null;
}

export function matchesSellerLevelFilter(
  tier: SellerLevelTier | null,
  filterValue: SellerLevelFilterValue
): boolean {
  if (filterValue === 'all') return true;
  return tier === filterValue;
}

export function formatSellerLevelDisplayName(
  filterValue: SellerLevelFilterValue
): string {
  if (filterValue === 'bronze') return 'Bronze';
  if (filterValue === 'silver') return 'Silver';
  if (filterValue === 'gold') return 'Gold';
  return 'All Levels';
}
