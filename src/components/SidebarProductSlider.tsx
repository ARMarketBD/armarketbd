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
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
            <HeaderIcon className="w-3.5 h-3.5 text-[#008080]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900 tracking-tight truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11px] text-slate-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {products.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label={`Previous ${title}`}
              className="w-6 h-6 rounded-lg border border-slate-200 text-slate-500 hover:text-[#008080] hover:border-[#008080]/40 hover:bg-teal-50/60 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={`Next ${title}`}
              className="w-6 h-6 rounded-lg border border-slate-200 text-slate-500 hover:text-[#008080] hover:border-[#008080]/40 hover:bg-teal-50/60 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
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
                  className="w-full text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] rounded-xl block"
                >
                  {/* Product Preview Image */}
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-100">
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
                      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-slate-50 to-slate-100 text-[#008080]/70 gap-1.5 px-3 text-center">
                        <Package className="w-7 h-7" />
                        <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                          {product.category}
                        </span>
                      </div>
                    )}

                    {discountPercent > 0 && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#008080] text-white text-[10px] font-bold tabular-nums shadow-xs">
                        -{discountPercent}%
                      </span>
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="pt-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                      <span className="truncate">{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{product.seller.name}</span>
                    </div>

                    <h4 className="text-xs sm:text-[13px] font-semibold text-slate-900 group-hover:text-[#008080] transition-colors line-clamp-2 leading-snug min-h-[2.25rem]">
                      {product.title}
                    </h4>

                    <div className="pt-1 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="text-sm font-extrabold text-[#008080] tabular-nums">
                          ৳{product.price.toLocaleString()}
                        </span>
                        {product.originalPrice && product.originalPrice > product.price && (
                          <span className="text-[11px] text-slate-400 line-through tabular-nums">
                            ৳{product.originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 group-hover:text-[#008080] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors">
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
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label={`${title} slides`}>
            {products.map((product, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={product.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show ${product.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className="p-0.5 cursor-pointer focus-visible:outline-none"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-4 bg-[#008080]'
                        : 'w-1.5 bg-slate-200 hover:bg-slate-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <span className="text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
            {safeIndex + 1} / {products.length}
          </span>
        </div>
      )}
    </section>
  );
};
