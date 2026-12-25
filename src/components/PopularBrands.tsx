import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, Package, Tag } from 'lucide-react';
import { BRANDS } from '../data/mockData';
import { brandService } from '../services/brandService';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';
import { Button } from './ui/button';

interface PopularBrandsProps {
  onSelectBrand: (brandName: string) => void;
  onBrowseAllBrands: () => void;
}

const BrandLogoBadge: React.FC<{ brand: RankedBrand }> = ({ brand }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (brand.logo_url && !imgFailed) {
    return (
      <div className="relative mb-3 flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-card via-card to-muted shadow-[0_5px_14px_rgba(0,128,128,0.08)] transition-all duration-300 group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-[0_8px_20px_rgba(0,128,128,0.13)]">
        <img
          src={brand.logo_url}
          alt={brand.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-2.5"
        />
      </div>
    );
  }

  return (
    <div className="mb-3 flex h-[68px] w-[68px] items-center justify-center rounded-2xl border border-primary/30 bg-gradient-to-br from-card to-muted shadow-[0_5px_14px_rgba(0,128,128,0.08)] transition-all duration-300 group-hover:-translate-y-0.5 group-hover:border-primary/30">
      <Tag className="h-7 w-7 text-primary transition-colors group-hover:text-primary" />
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
    <section id="brands" className="relative isolate overflow-hidden border-b border-primary/30 bg-[linear-gradient(135deg,#f5fcfa_0%,#effaf8_52%,#f8fdfc_100%)] py-9 sm:py-12">\n      <div aria-hidden="true" className="pointer-events-none absolute -left-16 bottom-[-150px] h-[260px] w-[360px] rounded-full bg-primary/10 blur-[1px]" />\n      <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-[-170px] h-[340px] w-[420px] rounded-full bg-primary/10 blur-[2px]" />
      <div className="relative z-10 mx-auto max-w-[1720px] px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex items-center sm:items-end justify-between gap-2 sm:gap-4 mb-4 sm:mb-8">
          <div>
            <div className="hidden md:block text-xs font-bold uppercase tracking-wider text-primary">
              Official Partners & Manufacturers
            </div>
            <h2 className="relative inline-block text-lg font-black tracking-tight text-primary font-display sm:text-2xl md:text-3xl after:absolute after:-bottom-2 after:left-0 after:h-[3px] after:w-10 after:rounded-full after:bg-primary">
              Popular Brands
            </h2>
            <p className="hidden md:block text-sm text-muted-foreground mt-1">
              Direct factory partnerships ranked by verified marketplace sales &amp; order volume
            </p>
          </div>

          {/* 'Browse All Brands' Button */}
          <Button
            type="button"
            onClick={onBrowseAllBrands}
            variant="outline" size="lg"
          >
            <span>Browse All Brands</span>
            <ArrowRight data-icon="inline-end" />
          </Button>
        </div>

        {/* Brands Single-Row Horizontal Scroll on Mobile, 4/8-Column Grid on Desktop */}
        <div
          ref={scrollContainerRef}
          data-testid="popular-brands-track"
          onMouseDown={handleMouseDown}
          onClickCapture={handleClickCapture}
          onWheel={handleWheel}
          className={`flex flex-nowrap overflow-x-auto overflow-y-hidden no-scrollbar touch-pan-x gap-3 pb-3 -mx-4 px-4 select-none md:grid md:grid-cols-4 lg:grid-cols-8 md:gap-4 md:mx-0 md:px-0 md:pb-1 md:overflow-visible ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab md:cursor-default'
          }`}
        >
          {rankedBrands.map((brand: RankedBrand) => (
            <button
              key={brand.id}
              type="button"
              data-testid={`popular-brand-card-${brand.id}`}
              onClick={() => onSelectBrand(brand.name)}
              className="group relative isolate flex h-[190px] w-[150px] shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[22px] border border-border bg-[linear-gradient(145deg,#ffffff_0%,#ffffff_72%,#f0fbf9_100%)] p-4 shadow-[0_5px_16px_rgba(0,128,128,0.07)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_12px_25px_rgba(0,128,128,0.14)] md:w-auto before:pointer-events-none before:absolute before:left-0 before:top-0 before:h-10 before:w-10 before:rounded-br-[32px] before:bg-gradient-to-br before:from-primary/12 before:to-transparent after:pointer-events-none after:absolute after:right-0 after:top-0 after:h-10 after:w-10 after:rounded-bl-[32px] after:bg-gradient-to-bl after:from-primary/11 after:to-transparent"
            >
              <BrandLogoBadge brand={brand} />

              {/* Brand Wordmark / Name */}
              <span className="relative z-10 max-w-full text-[13px] font-black tracking-[0.06em] text-primary transition-colors group-hover:text-primary line-clamp-1">
                {brand.logo || brand.wordmark || brand.name}
              </span>

              {/* Sales count when soldQuantity > 0, safe fallback to catalog count */}
              <span className="relative z-10 mt-2 inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-[11px] font-semibold text-primary tabular-nums">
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
