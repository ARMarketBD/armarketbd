import React, { useState } from 'react';
import { Star, Heart, ShieldCheck, Globe, Package } from 'lucide-react';
import { Product } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

interface ProductCardProps {
  product: Product;
  onAddToCart?: (product: Product) => void;
  onBuyNow?: (product: Product) => void;
  onPayAdvance?: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  isWishlisted?: boolean;
  onQuickView: (product: Product) => void;
  compact?: boolean;
  layout?: 'grid' | 'list';
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onToggleWishlist,
  isWishlisted = false,
  onQuickView,
  compact = false,
  layout = 'grid',
}) => {
  const [imageError, setImageError] = useState(false);

  const isOutOfStock =
    !product.inStock ||
    product.status === 'out_of_stock' ||
    (typeof product.stock === 'number' && product.stock <= 0);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  // Format currency in BDT / Taka (৳)
  const formattedPrice = `৳${product.price.toLocaleString()}`;
  const formattedOriginalPrice = product.originalPrice
    ? `৳${product.originalPrice.toLocaleString()}`
    : null;

  const sellerName = product.seller?.name || (product as any).seller_name || 'Verified Merchant';
  const sellerId = product.seller?.id || (product as any).seller_id || '';
  const sellerLevel = product.seller?.level || (product as any).seller_level;
  const sellerLevelLabel = product.seller?.levelLabel || (product as any).seller_level_label;
  const sellerBadgeUrl = product.seller?.badgeUrl || (product as any).seller_badge_url;
  const productImage = product.image || (product as any).image_url || ((product as any).images && (product as any).images[0]) || '';

  // =========================================================================
  // LIST VIEW LAYOUT (Horizontal Row Card - No Action Buttons)
  // =========================================================================
  if (layout === 'list') {
    return (
      <div
        onClick={() => onQuickView(product)}
        className="group relative flex flex-col sm:flex-row bg-card rounded-xl sm:rounded-2xl border border-border shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_28px_rgba(0,128,128,0.12)] hover:border-primary/50 transition-all duration-300 overflow-hidden hover:-translate-y-0.5 w-full cursor-pointer select-none"
      >
        {/* Product Image Section */}
        <div className="relative w-full sm:w-60 md:w-64 lg:w-72 h-44 sm:h-auto shrink-0 bg-card overflow-hidden">
          {/* Fallback only on image error */}
          {imageError || !productImage ? (
            <div className="absolute inset-0 bg-muted flex items-center justify-center">
              <Package className="w-8 h-8 sm:w-10 sm:h-10 text-muted-foreground" />
            </div>
          ) : (
            <OptimizedImage
              src={
                productImage ||
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
              }
              alt={product.title}
              sizes="(max-width: 640px) 100vw, 288px"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
            />
          )}

          {/* Top Badges */}
          <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 flex flex-col gap-1 z-10 pointer-events-none">
            {product.segment === 'wholesale' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-warning bg-warning/14 rounded sm:rounded-md shadow-xs">
                <Package className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-warning" />
                Wholesale · MOQ {product.moq || 50}
              </span>
            )}
            {product.segment === 'import' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-primary bg-primary/14 rounded sm:rounded-md shadow-xs">
                <Globe className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-primary" />
                Import · {product.originCountry || 'Global'}
              </span>
            )}
            {product.segment === 'retail' && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold uppercase tracking-wider rounded sm:rounded-md shadow-xs ${
                isOutOfStock ? 'text-destructive bg-destructive/14' : 'text-success bg-success/14'
              }`}>
                {isOutOfStock ? 'Out of Stock' : 'Retail · In Stock'}
              </span>
            )}
          </div>

          {/* Discount Pill in Image Bottom */}
          {discountPercent > 0 && (
            <span className="absolute bottom-2 left-2 sm:bottom-2.5 sm:left-2.5 z-10 px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded text-[10px] sm:text-[11px] font-black bg-destructive text-destructive-foreground shadow-xs">
              -{discountPercent}% OFF
            </span>
          )}

          {/* Wishlist Button */}
          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product);
            }}
            variant={isWishlisted ? 'destructive' : 'outline'} size="icon-sm" className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 z-10 sm:w-9 rounded-full"
            title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
          >
            <Heart className={cn('sm:w-4 sm:h-4', isWishlisted ? 'fill-destructive' : '')} />
          </Button>
        </div>

        {/* Product Content Details */}
        <div className="flex flex-col flex-1 p-3.5 sm:p-5 justify-between min-w-0">
          <div>
            {/* Category & Seller info */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-xs text-muted-foreground mb-1 sm:mb-1.5">
              <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[10px] sm:text-[11px] group-hover:text-primary transition-colors truncate">
                {product.category}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                <span>Seller: <strong className="text-foreground">{sellerName}</strong></span>
                <SellerLevelBadge
                  sellerId={sellerId}
                  level={sellerLevel}
                  label={sellerLevelLabel}
                  badgeUrl={sellerBadgeUrl}
                  size="xs"
                />
              </span>
            </div>

            {/* Title */}
            <h3
              className="text-sm sm:text-lg font-bold text-foreground group-hover:text-primary transition-colors mb-1.5 sm:mb-2 leading-snug line-clamp-2 font-display"
              title={product.title}
            >
              {product.title}
            </h3>

            {/* Star Rating & Reviews */}
            <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-2.5 text-xs">
              <div className="flex items-center text-rating">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                      i < Math.floor(product.rating)
                        ? 'fill-rating text-rating'
                        : 'text-muted-foreground'
                    }`}
                  />
                ))}
              </div>
              <span className="font-bold text-foreground tabular-nums text-[11px] sm:text-xs">{product.rating}</span>
              <span className="text-muted-foreground text-[10px] sm:text-xs">({product.reviewsCount} reviews)</span>
              <span className="text-muted-foreground">·</span>
              <span className={`text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full ${
                !isOutOfStock ? 'bg-success/8 text-success' : 'bg-destructive/8 text-destructive'
              }`}>
                {!isOutOfStock ? 'In Stock' : 'Out of Stock'}
              </span>
            </div>

            {/* Description */}
            {product.description && (
              <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-relaxed mb-2.5 sm:mb-3">
                {product.description}
              </p>
            )}
          </div>

          {/* Bottom row: Price & Percentage Discount Field (Clean, No Action Buttons) */}
          <div className="pt-2 sm:pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 sm:gap-3 mt-auto">
            <div className="flex items-baseline gap-2 sm:gap-2.5 flex-wrap">
              <span className="text-lg sm:text-2xl font-black text-primary tabular-nums font-mono">
                {formattedPrice}
              </span>
              {formattedOriginalPrice && (
                <span className="text-xs sm:text-sm text-muted-foreground line-through tabular-nums font-mono">
                  {formattedOriginalPrice}
                </span>
              )}
              {discountPercent > 0 && (
                <span className="text-[11px] sm:text-xs font-black text-destructive bg-destructive/8 border border-destructive/30 px-1.5 sm:px-2 py-0.5 rounded sm:rounded-md">
                  -{discountPercent}% OFF
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {product.segment === 'wholesale' && (
                <span className="text-[10px] sm:text-xs font-semibold text-warning bg-warning/8 border border-warning/30 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded sm:rounded-lg">
                  Wholesale · MOQ {product.moq || 50}
                </span>
              )}
              {product.segment === 'import' && (
                <span className="text-[10px] sm:text-xs font-semibold text-primary bg-primary/8 border border-primary/30 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded sm:rounded-lg">
                  Customs Cleared
                </span>
              )}
              {product.segment === 'retail' && (
                <span className="text-[10px] sm:text-xs font-semibold text-success bg-success/8 border border-success/30 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded sm:rounded-lg">
                  Direct Delivery
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GRID VIEW LAYOUT (2-Column Mobile Ready, Uniform Height, Strict Overflow Guard)
  // =========================================================================
  return (
    <div
      onClick={() => onQuickView(product)}
      className="group relative flex flex-col h-full bg-card rounded-xl sm:rounded-2xl border border-border shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_28px_rgba(0,128,128,0.12)] hover:border-primary/50 transition-all duration-300 overflow-hidden hover:-translate-y-1 cursor-pointer select-none"
    >
      {/* Product Image Section */}
      <div className="relative aspect-[4/3] w-full bg-card overflow-hidden">
        {/* Fallback only on image error */}
        {imageError || !productImage ? (
          <div className="absolute inset-0 bg-muted flex items-center justify-center">
            <Package className="w-7 h-7 sm:w-10 sm:h-10 text-muted-foreground" />
          </div>
        ) : (
          <OptimizedImage
            src={
              productImage ||
              'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
            }
            alt={product.title}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
          />
        )}

        {/* Top Badges (Segment) */}
        <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 flex flex-col gap-1 z-10 pointer-events-none max-w-[70%]">
          {product.segment === 'wholesale' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold tracking-wide text-info-foreground bg-info rounded-full shadow-xs truncate">
              Wholesale
            </span>
          )}
          {product.segment === 'import' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold tracking-wide text-info-foreground bg-info rounded-full shadow-xs truncate">
              Import
            </span>
          )}
          {isOutOfStock ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold tracking-wide text-destructive-foreground bg-destructive rounded-full shadow-xs truncate">
              Out of Stock
            </span>
          ) : (product.segment === 'retail' || !product.segment) ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-bold tracking-wide text-primary-foreground bg-primary rounded-full shadow-xs truncate">
              Retail
            </span>
          ) : null}
        </div>

        {/* Discount Badge on Image Corner */}
        {discountPercent > 0 && (
          <div className="absolute bottom-1.5 left-1.5 sm:bottom-2.5 sm:left-2.5 z-10">
            <span className="px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded sm:rounded-md text-[9px] sm:text-[11px] font-black bg-destructive text-destructive-foreground shadow-xs">
              -{discountPercent}%
            </span>
          </div>
        )}

        {/* Wishlist Button (Stops Propagation) */}
        <Button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product);
          }}
          variant={isWishlisted ? 'destructive' : 'outline'} size="icon-sm" className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 z-10 sm:w-9 rounded-full"
          title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
        >
          <Heart className={cn('sm:w-4 sm:h-4', isWishlisted ? 'fill-destructive' : '')} />
        </Button>
      </div>

      {/* Product Content Details (Uniform Spacing & Height on Mobile 2-Col) */}
      <div className="flex flex-col flex-1 p-2.5 sm:p-4 justify-between">
        <div className="space-y-1 sm:space-y-1.5">
          {/* Category & Seller info */}
          <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-muted-foreground">
            <span className="uppercase text-[9px] sm:text-[11px] font-bold text-muted-foreground group-hover:text-primary transition-colors truncate">
              {product.category}
            </span>
            <span className="inline-flex items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[11px] font-medium text-muted-foreground truncate max-w-[95px] sm:max-w-[140px]">
              <span className="truncate">{sellerName}</span>
              <SellerLevelBadge
                sellerId={sellerId}
                level={sellerLevel}
                label={sellerLevelLabel}
                badgeUrl={sellerBadgeUrl}
                size="xs"
              />
            </span>
          </div>

          {/* Product Title (Strict 2-line height guard so it never breaks layout) */}
          <h3
            className="text-xs sm:text-sm md:text-[15px] font-bold text-foreground line-clamp-2 group-hover:text-primary transition-colors leading-tight sm:leading-snug min-h-[2rem] sm:min-h-[2.5rem]"
            title={product.title}
          >
            {product.title}
          </h3>

          {/* Star Rating & Reviews */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs">
            <div className="flex items-center text-rating">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 ${
                    i < Math.floor(product.rating)
                      ? 'fill-rating text-rating'
                      : 'text-muted-foreground'
                  }`}
                />
              ))}
            </div>
            <span className="font-bold text-foreground tabular-nums text-[10px] sm:text-xs">{product.rating}</span>
            <span className="text-muted-foreground text-[9px] sm:text-xs">({product.reviewsCount})</span>
          </div>
        </div>

        {/* Price & Percentage Discount Section (Clean, Uniform, Responsive) */}
        <div className="mt-2 sm:mt-3.5 pt-2 sm:pt-2.5 border-t border-border flex items-center justify-between gap-1 sm:gap-2 flex-wrap sm:flex-nowrap">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1 sm:gap-1.5 flex-wrap">
              <span className="text-sm sm:text-lg md:text-xl font-black text-primary tabular-nums font-mono">
                {formattedPrice}
              </span>
              {formattedOriginalPrice && (
                <span className="text-[10px] sm:text-xs text-muted-foreground line-through tabular-nums font-mono">
                  {formattedOriginalPrice}
                </span>
              )}
            </div>
          </div>

          {/* Percentage Discount / Segment Badge */}
          <div className="flex items-center gap-1 shrink-0">
            {discountPercent > 0 ? (
              <span className="text-[9px] sm:text-[11px] font-black text-destructive bg-destructive/8 border border-destructive/30 px-1 sm:px-1.5 py-0.5 rounded sm:rounded-md">
                -{discountPercent}%
              </span>
            ) : product.segment === 'wholesale' ? (
              <span className="text-[9px] sm:text-[10px] font-bold text-warning bg-warning/8 border border-warning/30 px-1 sm:px-1.5 py-0.5 rounded">
                MOQ {product.moq || 50}
              </span>
            ) : product.segment === 'import' ? (
              <span className="text-[9px] sm:text-[10px] font-bold text-primary bg-primary/8 border border-primary/30 px-1 sm:px-1.5 py-0.5 rounded">
                Import
              </span>
            ) : (
              <span className="text-[9px] sm:text-[10px] font-bold text-success bg-success/8 border border-success/30 px-1 sm:px-1.5 py-0.5 rounded">
                Retail
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
