import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Package,
  Sparkles,
} from 'lucide-react';
import { Product } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { Button } from './ui/button';

export interface SidebarProductSliderProps {
  title: string;
  subtitle?: string;
  variant: 'featured' | 'trending';
  products: Product[];
  onSelectProduct: (product: Product) => void;
  intervalMs?: number;
}

export const SidebarProductSlider: React.FC<SidebarProductSliderProps> = ({
  title,
  subtitle,
  variant,
  products,
  onSelectProduct,
  intervalMs = 1800,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeIndex >= products.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, products.length]);

  useEffect(() => {
    if (products.length <= 1 || isPaused) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % products.length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [products.length, isPaused, intervalMs]);

  // Dynamic fallback: return null so empty widgets leave the sidebar cleanly blank
  if (!products || products.length === 0) {
    return null;
  }

  const safeIndex = activeIndex < products.length ? activeIndex : 0;
  const HeaderIcon = variant === 'featured' ? Sparkles : Flame;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + products.length) % products.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % products.length);
  };

  return (
    <section
      aria-label={title}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="bg-card rounded-2xl border border-border shadow-2xs p-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary/8 text-primary flex items-center justify-center shrink-0">
            <HeaderIcon className="w-3.5 h-3.5 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-foreground tracking-tight truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-muted-foreground truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {products.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              onClick={handlePrev}
              aria-label={`Previous ${title}`}
              variant="outline" size="icon-xs"
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              onClick={handleNext}
              aria-label={`Next ${title}`}
              variant="outline" size="icon-xs"
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>

      {/* Smooth Slide Track */}
      <div className="overflow-hidden rounded-xl">
        <div
          className="flex transition-transform duration-500 ease-out will-change-transform"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {products.map((product) => {
            const hasImage = Boolean(product.image) && !failedImages[product.id];
            const discountPercent =
              product.originalPrice && product.originalPrice > product.price
                ? Math.round(
                    ((product.originalPrice - product.price) / product.originalPrice) * 100
                  )
                : 0;

            return (
              <div key={product.id} className="w-full shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl block"
                >
                  {/* Product Preview Image */}
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-muted border border-border">
                    {hasImage ? (
                      <OptimizedImage
                        src={product.image}
                        alt={product.title}
                        sizes="300px"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [product.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-primary/8 via-muted to-muted text-primary/70 gap-1.5 px-3 text-center">
                        <Package className="w-7 h-7" />
                        <span className="text-[11px] font-medium text-muted-foreground truncate max-w-full">
                          {product.category}
                        </span>
                      </div>
                    )}

                    {discountPercent > 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-primary text-primary-foreground text-[10px] font-bold tabular-nums shadow-xs">
                        -{discountPercent}%
                      </span>
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="pt-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate">
                      <span className="truncate">{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{product.seller.name}</span>
                    </div>

                    <h4 className="text-xs sm:text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2 leading-snug min-h-[2.25rem]">
                      {product.title}
                    </h4>

                    <div className="pt-1 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="text-sm font-extrabold text-primary tabular-nums">
                          ৳{product.price.toLocaleString()}
                        </span>
                        {product.originalPrice && product.originalPrice > product.price && (
                          <span className="text-[11px] text-muted-foreground line-through tabular-nums">
                            ৳{product.originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-muted-foreground group-hover:text-primary inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors">
                        <span>View</span>
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pagination Dots */}
      {products.length > 1 && (
        <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label={`${title} slides`}>
            {products.map((product, idx) => {
              const isActive = idx === safeIndex;
              return (
                <Button
                  key={product.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show ${product.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  variant="ghost" size="sm"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-4 bg-primary'
                        : 'w-1.5 bg-accent hover:bg-muted-foreground/30'
                    }`}
                  />
                </Button>
              );
            })}
          </div>

          <span className="text-[10px] font-medium text-muted-foreground tabular-nums shrink-0">
            {safeIndex + 1} / {products.length}
          </span>
        </div>
      )}
    </section>
  );
};
