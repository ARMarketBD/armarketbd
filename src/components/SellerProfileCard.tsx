import React from 'react';
import { Seller } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';

export function mapPublicSellerRecord(s: any): Seller {
  const rawProducts = Number(s?.productCount ?? s?.products_count ?? 0);
  const rawSales = Number(s?.salesCount ?? s?.sales_count ?? 0);
  const rawReviews = Number(s?.reviewsCount ?? s?.reviews_count ?? 0);
  const rawRating = Number(s?.rating ?? 0);

  const productsCount = Number.isFinite(rawProducts) ? Math.max(0, Math.floor(rawProducts)) : 0;
  const salesCount = Number.isFinite(rawSales) ? Math.max(0, Math.floor(rawSales)) : 0;
  const reviewsCount = Number.isFinite(rawReviews) ? Math.max(0, Math.floor(rawReviews)) : 0;
  const rating =
    reviewsCount > 0 && Number.isFinite(rawRating) && rawRating > 0
      ? Number(rawRating.toFixed(1))
      : 0;
  const role = s?.business_type || 'Retailer';

  return {
    id: String(s?.id || ''),
    name: s?.store_name || s?.name || 'Verified Merchant',
    role,
    badge:
      role === 'Wholesaler'
        ? 'Verified Wholesaler'
        : role === 'Importer'
        ? 'Certified Importer'
        : 'Verified Retailer',
    rating,
    totalSales: `${salesCount}`,
    responseRate: '99%',
    location: s?.address || 'Bangladesh',
    productsCount,
    salesCount,
    reviewsCount,
    verified: false,
    sellerLevel: s?.seller_level || undefined,
    sellerLevelLabel: s?.seller_level_label || undefined,
    sellerBadgeUrl: s?.seller_badge_url || undefined,
    primaryCategory: typeof s?.primaryCategory === 'string' ? s.primaryCategory : '',
    avatar: s?.avatar || undefined,
  };
}

export function formatCompactStatCount(value: number): string {
  const num = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (num < 1000) return String(Math.round(num));
  const scaled = num / 1000;
  return Number.isInteger(scaled)
    ? `${scaled}k`
    : `${scaled.toFixed(1).replace(/\.0$/, '')}k`;
}

export function formatSellerRatingStat(value: number): string {
  const num = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (num <= 0) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export function resolveSellerCardPills(seller: Seller): [string, string] {
  const salesCount = Number(seller.salesCount || 0);
  const rating = Number(seller.rating || 0);
  const reviewsCount = Number(seller.reviewsCount || 0);
  const productsCount = Number(seller.productsCount || 0);

  const firstPill =
    seller.sellerLevel && seller.sellerLevel !== 'unqualified' && seller.sellerLevelLabel
      ? seller.sellerLevelLabel
      : 'Approved';
  let secondPill = 'New Merchant';

  if (reviewsCount > 0 && rating >= 4.5) {
    secondPill = 'Top Rated';
  } else if (salesCount > 0) {
    secondPill = 'Active Seller';
  } else if (productsCount > 0) {
    secondPill = 'In Stock';
  }

  return [firstPill, secondPill];
}

interface SellerProfileCardProps {
  seller: Seller;
  onViewProfile: (seller: Seller) => void;
  compactMobile?: boolean;
}

export const SellerProfileCard: React.FC<SellerProfileCardProps> = ({
  seller,
  onViewProfile,
  compactMobile = false,
}) => {
  const [leftPill, rightPill] = resolveSellerCardPills(seller);
  const subLabel = seller.primaryCategory
    ? `${seller.primaryCategory} · ${seller.role}`
    : seller.role;

  return (
    <article
      data-testid={`featured-seller-card-${seller.id}`}
      className={`group flex flex-col items-center text-center bg-white rounded-2xl border border-slate-100 ${
        compactMobile ? 'p-4 sm:p-7' : 'p-6 sm:p-7'
      } shadow-[0_2px_14px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(0,128,128,0.09)] hover:border-teal-200/80 transition-all duration-200`}
    >
      {/* Circular Avatar (No public KYC checkmark badge) */}
      <div
        className={`relative shrink-0 ${
          compactMobile ? 'w-16 h-16 sm:w-24 sm:h-24' : 'w-24 h-24'
        }`}
      >
        <div
          className={`${
            compactMobile ? 'w-16 h-16 sm:w-24 sm:h-24' : 'w-24 h-24'
          } rounded-full overflow-hidden bg-teal-50 border border-slate-100 flex items-center justify-center shadow-xs`}
        >
          {seller.avatar ? (
            <OptimizedImage
              src={seller.avatar}
              alt={seller.name}
              sizes="96px"
              className="w-full h-full object-cover"
            />
          ) : (
            <span
              className={`${
                compactMobile ? 'text-lg sm:text-2xl' : 'text-2xl'
              } font-bold text-[#008080]`}
            >
              {seller.name.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Seller Name + Inline Original 3D Seller Level Badge */}
      <h3
        className={`${
          compactMobile ? 'mt-2.5 sm:mt-4 text-base sm:text-xl' : 'mt-4 text-xl'
        } font-bold text-slate-900 leading-snug tracking-tight max-w-full inline-flex items-center justify-center gap-1.5`}
      >
        <span className="truncate">{seller.name}</span>
        <SellerLevelBadge
          sellerId={seller.id}
          level={seller.sellerLevel}
          label={seller.sellerLevelLabel}
          badgeUrl={seller.sellerBadgeUrl}
          size="md"
        />
      </h3>
      <p
        className={`${
          compactMobile ? 'mt-0.5 sm:mt-1 text-[10px] sm:text-[11px]' : 'mt-1 text-[11px]'
        } font-bold uppercase tracking-[0.06em] text-[#008080] max-w-full truncate`}
      >
        {subLabel}
      </p>

      {/* Two Compact Pill Badges */}
      <div
        className={`${
          compactMobile ? 'mt-2.5 sm:mt-3.5 gap-1.5 sm:gap-2' : 'mt-3.5 gap-2'
        } flex items-center justify-center flex-wrap`}
      >
        <span
          className={`${
            compactMobile ? 'px-2 sm:px-2.5 text-[10px] sm:text-[11px]' : 'px-2.5 text-[11px]'
          } py-0.5 rounded-full font-semibold bg-slate-100 text-slate-600 whitespace-nowrap`}
        >
          {leftPill}
        </span>
        <span
          className={`${
            compactMobile ? 'px-2 sm:px-2.5 text-[10px] sm:text-[11px]' : 'px-2.5 text-[11px]'
          } py-0.5 rounded-full font-semibold bg-emerald-50 text-emerald-700 whitespace-nowrap`}
        >
          {rightPill}
        </span>
      </div>

      {/* Subtle Horizontal Divider */}
      <div
        className={`w-full border-t border-slate-100 ${
          compactMobile ? 'my-3.5 sm:my-5' : 'my-5'
        }`}
      />

      {/* 4-Column Real Metrics */}
      <div
        className={`w-full grid grid-cols-4 ${
          compactMobile ? 'gap-1 sm:gap-2' : 'gap-1.5 sm:gap-2'
        } text-center`}
      >
        <div>
          <div
            data-testid={`seller-stat-products-${seller.id}`}
            className={`${
              compactMobile ? 'text-[13px] sm:text-base' : 'text-[15px] sm:text-base'
            } font-bold text-[#006d6d] tabular-nums leading-tight`}
          >
            {formatCompactStatCount(seller.productsCount)}
          </div>
          <div
            className={`${
              compactMobile
                ? 'text-[8.5px] sm:text-[10px] tracking-normal sm:tracking-wider mt-0.5 sm:mt-1'
                : 'text-[9.5px] sm:text-[10px] tracking-wider mt-1'
            } font-semibold uppercase text-slate-400`}
          >
            PRODUCTS
          </div>
        </div>
        <div>
          <div
            data-testid={`seller-stat-sales-${seller.id}`}
            className={`${
              compactMobile ? 'text-[13px] sm:text-base' : 'text-[15px] sm:text-base'
            } font-bold text-[#006d6d] tabular-nums leading-tight`}
          >
            {formatCompactStatCount(seller.salesCount ?? 0)}
          </div>
          <div
            className={`${
              compactMobile
                ? 'text-[8.5px] sm:text-[10px] tracking-normal sm:tracking-wider mt-0.5 sm:mt-1'
                : 'text-[9.5px] sm:text-[10px] tracking-wider mt-1'
            } font-semibold uppercase text-slate-400`}
          >
            SALES
          </div>
        </div>
        <div>
          <div
            data-testid={`seller-stat-rating-${seller.id}`}
            className={`${
              compactMobile ? 'text-[13px] sm:text-base' : 'text-[15px] sm:text-base'
            } font-bold text-[#006d6d] tabular-nums leading-tight`}
          >
            {formatSellerRatingStat(seller.rating)}
          </div>
          <div
            className={`${
              compactMobile
                ? 'text-[8.5px] sm:text-[10px] tracking-normal sm:tracking-wider mt-0.5 sm:mt-1'
                : 'text-[9.5px] sm:text-[10px] tracking-wider mt-1'
            } font-semibold uppercase text-slate-400`}
          >
            RATING
          </div>
        </div>
        <div>
          <div
            data-testid={`seller-stat-reviews-${seller.id}`}
            className={`${
              compactMobile ? 'text-[13px] sm:text-base' : 'text-[15px] sm:text-base'
            } font-bold text-[#006d6d] tabular-nums leading-tight`}
          >
            {formatCompactStatCount(seller.reviewsCount ?? 0)}
          </div>
          <div
            className={`${
              compactMobile
                ? 'text-[8.5px] sm:text-[10px] tracking-normal sm:tracking-wider mt-0.5 sm:mt-1'
                : 'text-[9.5px] sm:text-[10px] tracking-wider mt-1'
            } font-semibold uppercase text-slate-400`}
          >
            REVIEWS
          </div>
        </div>
      </div>

      {/* Full-width View Profile Button */}
      <button
        type="button"
        onClick={() => onViewProfile(seller)}
        className={`${
          compactMobile
            ? 'mt-3.5 sm:mt-6 py-2 sm:py-2.5 px-3 sm:px-4 text-xs sm:text-[13px]'
            : 'mt-6 py-2.5 px-4 text-[13px]'
        } w-full rounded-xl border border-[#d0e2e2] bg-[#f7fbfb] hover:bg-[#008080] text-[#007373] hover:text-white hover:border-[#008080] font-bold transition-all duration-200 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008080]`}
      >
        View Profile
      </button>
    </article>
  );
};
