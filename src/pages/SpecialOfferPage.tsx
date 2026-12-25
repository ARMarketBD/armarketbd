import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ShoppingBag,
  Sparkles,
  Tag,
  Star,
  SlidersHorizontal,
  Flame,
  Search,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Heart,
  Eye,
  Truck,
  ArrowRight,
  Package,
} from 'lucide-react';
import { Product } from '../types/marketplace';
import {
  SpecialOfferItem,
  specialOfferService,
  getTimeRemaining,
  TimeRemaining,
} from '../services/specialOfferService';
import { OptimizedImage } from '../components/OptimizedImage';
import { SellerLevelBadge } from '../components/SellerLevelBadge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { cn } from '../lib/utils';

interface SpecialOfferPageProps {
  offerId: string;
  allProducts: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

export const SpecialOfferPage: React.FC<SpecialOfferPageProps> = ({
  offerId,
  allProducts,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  onNavigatePage,
}) => {
  // Load offer details
  const [offer, setOffer] = useState<SpecialOfferItem | null>(() => {
    return specialOfferService.getOfferById(offerId) || specialOfferService.getOffers()[0] || null;
  });

  useEffect(() => {
    const found = specialOfferService.getOfferById(offerId);
    if (found) {
      setOffer(found);
    } else {
      const all = specialOfferService.getOffers();
      if (all.length > 0) setOffer(all[0]);
    }
  }, [offerId]);

  // Live Dynamic Countdown Timer calculated from offer.expiryDate (Requirement #1)
  const [timeLeft, setTimeLeft] = useState<TimeRemaining>(() =>
    getTimeRemaining(offer?.expiryDate)
  );

  useEffect(() => {
    const updateCountdown = () => {
      if (!offer) return;
      setTimeLeft(getTimeRemaining(offer.expiryDate));
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [offer?.expiryDate]);

  const formatDigits = (n: number) => n.toString().padStart(2, '0');

  // Filtering & Sorting State
  const [searchFilter, setSearchFilter] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-low' | 'price-high' | 'rating' | 'discount'>('featured');

  // Filter products assigned to this special offer (Requirement #3)
  const assignedProducts = useMemo(() => {
    if (!offer) return [];

    let filtered: Product[] = [];

    // 1. If offer has explicit assigned product IDs, prioritize them
    if (offer.assignedProductIds && offer.assignedProductIds.length > 0) {
      filtered = allProducts.filter((p) => offer.assignedProductIds?.includes(p.id));
    }

    // 2. If no products explicitly matched or list is small, supplement based on target segment or general deals
    if (filtered.length === 0) {
      if (offer.targetSegment && offer.targetSegment !== 'all') {
        filtered = allProducts.filter((p) => p.segment === offer.targetSegment);
      } else {
        // Retail & trending products
        filtered = allProducts.filter((p) => p.originalPrice && p.originalPrice > p.price);
      }
    }

    // Fallback: If still empty, show first 8 products
    if (filtered.length === 0) {
      filtered = allProducts.slice(0, 8);
    }

    // Apply in-page search query
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    // Apply sorting
    return [...filtered].sort((a, b) => {
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'discount') {
        const discA = a.originalPrice ? (a.originalPrice - a.price) / a.originalPrice : 0;
        const discB = b.originalPrice ? (b.originalPrice - b.price) / b.originalPrice : 0;
        return discB - discA;
      }
      return 0;
    });
  }, [offer, allProducts, searchFilter, sortBy]);

  if (!offer) {
    return (
      <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-foreground">Special Offer Campaign Not Found</h2>
        <p className="text-xs text-muted-foreground mt-2">The selected promotional campaign may have ended or been moved.</p>
        <Button
          type="button"
          onClick={() => onNavigatePage('home', '/')}
          size="lg" className="mt-4"
        >
          Return to Home
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full bg-muted/40 min-h-screen pb-16">
      {/* Top Breadcrumbs & Back Navigation */}
      <div className="border-b border-border bg-card">
        <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4 py-2.5 flex items-center justify-between">
          <Button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            variant="ghost" size="sm" className="group"
          >
            <ArrowLeft data-icon="inline-start" className="group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to Marketplace</span>
          </Button>

          <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
            <span
              onClick={() => onNavigatePage('home', '/')}
              className="hover:text-primary cursor-pointer"
            >
              Home
            </span>
            <span>/</span>
            <span className="text-muted-foreground">Special Offers</span>
            <span>/</span>
            <span className="text-primary font-bold line-clamp-1 max-w-[200px]">
              {offer.campaignName}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-[1720px] mx-auto px-3 sm:px-4 lg:px-4 py-4 sm:py-6 space-y-5">
        {/* ========================================================================= */}
        {/* 1. FULL-WIDTH SPECIAL OFFER BANNER HERO (Requirement #3)                  */}
        {/* ========================================================================= */}
        <div
          className="w-full bg-brand text-brand-foreground rounded-2xl sm:rounded-3xl relative shadow-lg border border-primary/30 aspect-[3.8/1] sm:aspect-[4/1] md:aspect-[4.5/1] min-h-[120px] sm:min-h-[160px] md:min-h-[190px] max-h-[280px] flex flex-col justify-between p-4 sm:p-6 md:p-7 select-none overflow-hidden"
        >
          {/* Pure Original Banner Creative Image (Full Width, object-cover, No Blank Space) */}
          {offer.bannerImage && offer.bannerImage.trim() ? (
            <OptimizedImage
              src={offer.bannerImage}
              alt={offer.campaignName}
              priority
              sizes="100vw"
              className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-500"
            />
          ) : null}

          {/* Top Row: Custom Badge + Dynamic Live Countdown */}
          <div className="relative z-10 flex items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2">
              <span
                className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider text-brand-foreground shadow-md flex items-center gap-1"
                style={{ backgroundColor: offer.badgeColor || '#0f766e' }}
              >
                <Tag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{offer.badgeText || 'SPECIAL OFFER'}</span>
              </span>

              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-black/60 text-white/80 backdrop-blur-xs border border-white/15 shadow-xs">
                <Flame className="w-3 h-3 text-rating" />
                Exclusive Event
              </span>
            </div>

            {/* Dynamic Countdown Badge (Requirement #1) */}
            <div className="flex items-center gap-1 bg-black/75 backdrop-blur-xs px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl border border-white/20 text-[10px] sm:text-xs font-mono text-white shadow-md">
              <span className="text-[9px] sm:text-[10px] text-white/80 font-sans mr-0.5">Ends in</span>
              {timeLeft.days > 0 && (
                <span className="font-bold tabular-nums mr-0.5">{timeLeft.days}d</span>
              )}
              <span className="font-bold tabular-nums">
                {formatDigits(timeLeft.days > 0 ? timeLeft.hours % 24 : timeLeft.hours)}
              </span>
              <span>:</span>
              <span className="font-bold tabular-nums">{formatDigits(timeLeft.minutes)}</span>
              <span>:</span>
              <span className="font-bold tabular-nums text-rating animate-pulse">{formatDigits(timeLeft.seconds)}</span>
            </div>
          </div>

          {/* Middle/Bottom: Titles & Genuine Sellers Badge */}
          <div className="relative z-10 max-w-xl space-y-1 mt-auto pt-1">
            <h1 className="text-base sm:text-xl md:text-2xl font-black text-brand-foreground tracking-tight font-display leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] line-clamp-1">
              {offer.campaignName}
            </h1>

            {offer.description && (
              <p className="text-[11px] sm:text-xs font-semibold text-brand-foreground/95 max-w-lg leading-relaxed drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] line-clamp-1">
                {offer.description}
              </p>
            )}

            <div className="pt-1 flex flex-wrap items-center gap-2 text-[10px] sm:text-xs text-brand-foreground font-medium">
              <span className="flex items-center gap-1 bg-black/70 backdrop-blur-xs px-2 py-0.5 rounded-md border border-white/20 shadow-xs">
                <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white/80" />
                <span>100% Genuine Verified Sellers</span>
              </span>
            </div>
          </div>
        </div>

        {/* Expired Campaign Alert if countdown reached 00:00:00 (Requirement #2) */}
        {timeLeft.isExpired && (
          <div className="p-3 bg-warning/8 border border-warning/30 rounded-2xl flex items-center gap-2 text-xs font-bold text-warning shadow-2xs">
            <Clock className="w-4 h-4 text-warning shrink-0" />
            <span>This promotional campaign has ended. Products below may now sell at standard regular pricing.</span>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. FILTER & SORT TOOLBAR                                                  */}
        {/* ========================================================================= */}
        <div className="bg-card rounded-2xl p-3.5 sm:p-4 border border-border shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-black text-foreground flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Assigned Campaign Deals</span>
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-primary/8 text-primary text-xs font-black">
              {assignedProducts.length} Items
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {/* Search within Offer */}
            <div className="relative w-full sm:w-64">
              <Input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search deals in this offer..."
                className="pl-8"
              />
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
              <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground shrink-0 hidden sm:block" />
              <NativeSelect
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
              >
                <NativeSelectOption value="featured">Featured First</NativeSelectOption>
                <NativeSelectOption value="discount">Highest Discount</NativeSelectOption>
                <NativeSelectOption value="price-low">Price: Low to High</NativeSelectOption>
                <NativeSelectOption value="price-high">Price: High to Low</NativeSelectOption>
                <NativeSelectOption value="rating">Top Customer Rated</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. ASSIGNED PRODUCTS GRID (Requirement #3)                                */}
        {/* ========================================================================= */}
        {assignedProducts.length === 0 ? (
          <div className="bg-card rounded-3xl p-12 text-center border border-dashed border-border space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto shadow-2xs">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-foreground">No Products Found in this Offer</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No products match your search keyword. Try clearing your filter query to see all assigned campaign deals.
            </p>
            {searchFilter && (
              <Button
                type="button"
                onClick={() => setSearchFilter('')}
                variant="secondary"
              >
                Clear Search Filter
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4">
            {assignedProducts.map((product) => {
              const isWishlisted = wishlistIds.includes(product.id);
              const discountPercent = product.originalPrice
                ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
                : 25;

              return (
                <div
                  key={product.id}
                  onClick={() => onQuickView(product)}
                  className="bg-card rounded-xl sm:rounded-2xl border border-border hover:border-primary/30 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 p-2.5 sm:p-3.5 flex flex-col justify-between group relative overflow-hidden cursor-pointer h-full select-none"
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-1 z-10">
                    <span className="px-1.5 sm:px-2 py-0.5 rounded text-[8px] sm:text-[9px] font-black uppercase tracking-wider bg-primary/10 text-primary">
                      {product.segment}
                    </span>

                    <Button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWishlist(product);
                      }}
                      variant={isWishlisted ? 'destructive' : 'secondary'} size="icon-xs" className="rounded-full"
                      title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
                    >
                      <Heart className={cn('sm:w-3.5 sm:h-3.5', isWishlisted ? 'fill-destructive' : '')} />
                    </Button>
                  </div>

                  {/* Product Image */}
                  <div className="relative w-full h-32 sm:h-40 my-1.5 sm:my-2 flex items-center justify-center overflow-hidden rounded-lg sm:rounded-xl bg-card p-1.5 sm:p-2">
                    {product.image && product.image.trim() ? (
                      <OptimizedImage
                        src={product.image}
                        alt={product.title}
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                        className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <Package className="w-8 h-8 text-muted-foreground" />
                    )}

                    {/* Discount Pill */}
                    <span className="absolute bottom-1 left-1 sm:bottom-1.5 sm:left-1.5 px-1.5 sm:px-2 py-0.5 rounded sm:rounded-md text-[9px] sm:text-[10px] font-black bg-destructive text-destructive-foreground shadow-xs">
                      -{discountPercent}% OFF
                    </span>
                  </div>

                  {/* Product Info */}
                  <div className="space-y-1 flex-1 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider block truncate">
                        {product.category}
                      </span>

                      <h3
                        className="text-xs sm:text-sm font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2 leading-snug min-h-[2.4rem] mt-0.5"
                        title={product.title}
                      >
                        {product.title}
                      </h3>

                      {/* Rating & Review */}
                      <div className="flex items-center gap-1 text-[11px] text-warning font-bold mt-1">
                        <Star className="w-3 h-3 fill-rating" />
                        <span>{product.rating}</span>
                        <span className="text-muted-foreground font-normal">({product.reviewsCount})</span>
                      </div>
                    </div>

                    {/* Price and Seller Block */}
                    <div className="pt-2 border-t border-border mt-2">
                      <div className="flex items-baseline justify-between gap-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm sm:text-base font-black text-foreground font-mono">
                            ৳{product.price.toLocaleString()}
                          </span>
                          {product.originalPrice && (
                            <span className="text-xs font-semibold text-muted-foreground line-through font-mono">
                              ৳{product.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-black text-destructive bg-destructive/8 border border-destructive/30 px-1.5 py-0.5 rounded">
                          -{discountPercent}%
                        </span>
                      </div>

                      {/* Seller Badge */}
                      <div className="pt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                        <span>Sold by:</span>
                        <span className="font-bold text-foreground truncate">{product.seller.name}</span>
                        <SellerLevelBadge
                          sellerId={product.seller.id}
                          level={product.seller.level}
                          label={product.seller.levelLabel}
                          badgeUrl={product.seller.badgeUrl}
                          size="xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
