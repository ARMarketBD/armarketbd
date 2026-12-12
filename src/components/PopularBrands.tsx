import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, Tag } from 'lucide-react';
import { BRANDS } from '../data/mockData';
import { brandService } from '../services/brandService';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';

interface PopularBrandsProps {
  onSelectBrand: (brandName: string) => void;
  onBrowseAllBrands: () => void;
}

const BrandLogoBadge: React.FC<{ brand: RankedBrand }> = ({ brand }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (brand.logo_url && !imgFailed) {
    return (
      <div className="w-12 h-12 rounded-lg bg-slate-50 group-hover:bg-teal-50 flex items-center justify-center transition-colors mb-2 border border-slate-100 overflow-hidden">
        <img
          src={brand.logo_url}
          alt={brand.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="w-12 h-12 rounded-lg bg-slate-50 group-hover:bg-teal-50 flex items-center justify-center transition-colors mb-2 border border-slate-100">
      <Tag className="w-5 h-5 text-slate-600 group-hover:text-[#008080]" />
    </div>
  );
};

export const PopularBrands: React.FC<PopularBrandsProps> = ({
  onSelectBrand,
  onBrowseAllBrands,
}) => {
  const [apiBrands, setApiBrands] = useState<Partial<RankedBrand>[]>([]);
  const [rankedBrands, setRankedBrands] = useState<RankedBrand[]>(() =>
    mergeAndSortBrands([], brandService.getBrands(), BRANDS).slice(0, 8)
  );
  const [isDragging, setIsDragging] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const dragStateRef = useRef<{ startX: number; startScrollLeft: number }>({
    startX: 0,
    startScrollLeft: 0,
  });

  const recomputeBrands = useCallback((serverList: Partial<RankedBrand>[]) => {
    setRankedBrands(
      mergeAndSortBrands(serverList, brandService.getBrands(), BRANDS).slice(0, 8)
    );
  }, []);

  useEffect(() => {
    let active = true;

    const loadPopularBrands = async () => {
      try {
        const res = await fetch('/api/brands/popular?limit=16');
        if (!res.ok) return;
        const contentType = res.headers?.get?.('content-type') || '';
        if (contentType.includes('text/html')) return;
        const data = await res.json();
        if (active && data?.success && Array.isArray(data.brands)) {
          setApiBrands(data.brands);
          recomputeBrands(data.brands);
        }
      } catch {
        // Safe fallback already populated from local catalog
      }
    };

    loadPopularBrands();

    return () => {
      active = false;
    };
  }, [recomputeBrands]);

  // Keep local updates synced with latest apiBrands
  useEffect(() => {
    const handleBrandSync = () => {
      recomputeBrands(apiBrands);
    };
    window.addEventListener('armarket_brands_updated', handleBrandSync);
    window.addEventListener('storage', handleBrandSync);
    return () => {
      window.removeEventListener('armarket_brands_updated', handleBrandSync);
      window.removeEventListener('storage', handleBrandSync);
    };
  }, [apiBrands, recomputeBrands]);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const deltaX = e.clientX - dragStateRef.current.startX;
      if (Math.abs(deltaX) > 4) {
        didDragRef.current = true;
      }
      el.scrollLeft = dragStateRef.current.startScrollLeft - deltaX;
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setTimeout(() => {
        didDragRef.current = false;
      }, 50);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    didDragRef.current = false;
    setIsDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didDragRef.current = false;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (e.shiftKey && e.deltaX === 0 && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    <section id="brands" className="py-8 sm:py-10 bg-[#F8FAFA] border-b border-slate-100">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex items-center sm:items-end justify-between gap-2 sm:gap-4 mb-4 sm:mb-8">
          <div>
            <div className="hidden md:block text-xs font-bold uppercase tracking-wider text-[#008080]">
              Official Partners & Manufacturers
            </div>
            <h2 className="text-lg sm:text-2xl md:text-3xl font-black md:font-bold text-slate-900 tracking-tight md:mt-1 font-display">
              Popular Brands
            </h2>
            <p className="hidden md:block text-sm text-slate-500 mt-1">
              Direct factory partnerships ranked by verified marketplace sales &amp; order volume
            </p>
          </div>

          {/* 'Browse All Brands' Button */}
          <button
            type="button"
            onClick={onBrowseAllBrands}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-[#008080] hover:text-white bg-teal-50 hover:bg-[#008080] rounded-lg transition-colors border border-teal-200/80 cursor-pointer shrink-0"
          >
            <span>Browse All Brands</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Brands Single-Row Horizontal Scroll on Mobile, 4/8-Column Grid on Desktop */}
        <div
          ref={scrollContainerRef}
          data-testid="popular-brands-track"
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          onWheel={handleWheel}
          className={`flex flex-nowrap overflow-x-auto overflow-y-hidden no-scrollbar touch-pan-x gap-3 pb-1 -mx-4 px-4 select-none md:grid md:grid-cols-4 lg:grid-cols-8 md:gap-4 md:mx-0 md:px-0 md:pb-0 md:overflow-visible ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab md:cursor-default'
          }`}
        >
          {rankedBrands.map((brand: RankedBrand) => (
            <button
              key={brand.id}
              type="button"
              data-testid={`popular-brand-card-${brand.id}`}
              onClick={() => onSelectBrand(brand.name)}
              className="shrink-0 w-[124px] md:w-auto group flex flex-col items-center justify-center p-4 bg-white rounded-xl border border-slate-200/80 hover:border-[#008080] hover:shadow-md transition-all duration-200 cursor-pointer"
            >
              <BrandLogoBadge brand={brand} />

              {/* Brand Wordmark / Name */}
              <span className="text-xs font-extrabold text-slate-900 tracking-wider group-hover:text-[#008080] transition-colors line-clamp-1">
                {brand.logo || brand.wordmark || brand.name}
              </span>

              {/* Sales count when soldQuantity > 0, safe fallback to catalog count */}
              <span className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                {brand.soldQuantity > 0
                  ? `${brand.soldQuantity.toLocaleString()} sold`
                  : `${brand.productsCount}+ items`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
