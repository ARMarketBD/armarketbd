import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Package,
  ShoppingBag,
  ArrowRight,
  Plane,
  Layers,
} from 'lucide-react';
import type { DiscoverProductItem } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { Button } from './ui/button';

interface HorizontalProductDiscoveryProps {
  products: DiscoverProductItem[];
  onSelectProduct: (product: DiscoverProductItem) => void;
  onSeeAllProducts?: () => void;
}

const SEGMENT_META: Record<
  'retail' | 'wholesale' | 'import',
  { label: string; badgeClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  retail: {
    label: 'Retail',
    badgeClass: 'bg-primary/8 text-primary border-primary/30',
    Icon: ShoppingBag,
  },
  wholesale: {
    label: 'Wholesale',
    badgeClass: 'bg-warning/8 text-warning border-warning/30',
    Icon: Layers,
  },
  import: {
    label: 'Import',
    badgeClass: 'bg-info/8 text-info border-info/30',
    Icon: Plane,
  },
};

export const HorizontalProductDiscovery: React.FC<HorizontalProductDiscoveryProps> = ({
  products,
  onSelectProduct,
  onSeeAllProducts,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasMovedRef = useRef(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 12);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScrollButtons, { passive: true });
    window.addEventListener('resize', updateScrollButtons);
    return () => {
      el.removeEventListener('scroll', updateScrollButtons);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [products.length, updateScrollButtons]);

  const handleScroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = 260;
    el.scrollTo({
      left: direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step,
      behavior: 'smooth',
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const el = scrollRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftRef.current = el.scrollLeft;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const el = scrollRef.current;
    if (!isDraggingRef.current || !el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startXRef.current) * 1.4;
    if (Math.abs(walk) > 5) hasMovedRef.current = true;
    el.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  if (!products || products.length === 0) return null;

  return (
    <section
      aria-label="Product Discovery"
      className="bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-2xs overflow-hidden"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary/8 text-primary flex items-center justify-center border border-primary/30 shrink-0">
            <ShoppingBag className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-foreground tracking-tight truncate">
              Product Discovery
            </h3>
            <p className="text-[11px] text-muted-foreground font-medium truncate">
              Verified Retail, Wholesale &amp; Import listings matched to your activity
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onSeeAllProducts && (
            <Button
              type="button"
              onClick={onSeeAllProducts}
              variant="ghost" size="xs"
            >
              <span>See All</span>
              <ArrowRight data-icon="inline-end" />
            </Button>
          )}
          <div className="hidden sm:flex items-center gap-1">
            <Button
              type="button"
              disabled={!canScrollLeft}
              onClick={() => handleScroll('left')}
              aria-label="Scroll products left"
              variant="outline" size="icon-sm"
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              disabled={!canScrollRight}
              onClick={() => handleScroll('right')}
              aria-label="Scroll products right"
              variant="outline" size="icon-sm"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>

      {/* Horizontal Scrollable Track (drag + wheel + touch + subtle scrollbar) */}
      <div
        ref={scrollRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className="flex items-stretch gap-3 overflow-x-auto custom-scrollbar pb-2 cursor-grab active:cursor-grabbing select-none"
        style={{ scrollSnapType: 'x mandatory' }}
      >
        {products.map((product) => {
          const meta = SEGMENT_META[product.segment] || SEGMENT_META.retail;
          const SegIcon = meta.Icon;
          const discount =
            product.originalPrice && product.originalPrice > product.price
              ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
              : 0;

          return (
            <div
              key={product.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (hasMovedRef.current) return;
                onSelectProduct(product);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProduct(product);
                }
              }}
              style={{ scrollSnapAlign: 'start' }}
              className="w-[205px] sm:w-[220px] shrink-0 bg-muted/50 hover:bg-card rounded-2xl border border-border hover:border-primary/60 p-3 transition-all duration-200 flex flex-col justify-between cursor-pointer group hover:shadow-sm"
            >
              <div>
                <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-muted border border-border mb-2.5">
                  {product.image ? (
                    <OptimizedImage
                      src={product.image}
                      alt={product.title}
                      sizes="220px"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-primary/60 bg-primary/4">
                      <Package className="w-7 h-7" />
                    </div>
                  )}

                  <span
                    className={`absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold shadow-2xs ${meta.badgeClass}`}
                  >
                    <SegIcon className="w-2.5 h-2.5" />
                    <span>{meta.label}</span>
                  </span>

                  {discount > 0 && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-primary text-primary-foreground text-[10px] font-bold tabular-nums">
                      -{discount}%
                    </span>
                  )}
                </div>

                <h4 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2 leading-snug min-h-[2rem]">
                  {product.title}
                </h4>

                <div className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                  <span className="truncate font-medium text-muted-foreground">{product.seller.name}</span>
                  <SellerLevelBadge
                    sellerId={product.seller.id}
                    level={product.seller.level as any}
                    label={product.seller.levelLabel}
                    badgeUrl={product.seller.badgeUrl}
                    size="xs"
                  />
                </div>

                {(product.moq && product.moq > 1) || product.originCountry ? (
                  <p className="text-[10px] text-muted-foreground mt-1 truncate font-medium">
                    {product.moq && product.moq > 1
                      ? `MOQ: ${product.moq} pcs`
                      : product.originCountry
                      ? `Origin: ${product.originCountry}`
                      : ''}
                  </p>
                ) : null}
              </div>

              <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1 min-w-0">
                  <span className="text-xs sm:text-sm font-extrabold text-primary tabular-nums">
                    ৳{Number(product.price || 0).toLocaleString()}
                  </span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="text-[10px] text-muted-foreground line-through tabular-nums">
                      ৳{product.originalPrice.toLocaleString()}
                    </span>
                  )}
                </div>

                <span className="px-2.5 py-1 rounded-lg bg-primary group-hover:bg-primary/90 text-primary-foreground text-[10px] font-bold whitespace-nowrap transition-colors">
                  View Product
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
