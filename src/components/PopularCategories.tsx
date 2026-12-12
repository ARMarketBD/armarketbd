import React, { useState, useEffect, useRef } from 'react';
import {
  Shirt,
  Smartphone,
  Home,
  Sparkles,
  Activity,
  Gamepad2,
  BookOpen,
  Car,
  ShoppingBag,
  Wrench,
  Plus,
  LayoutGrid,
  ArrowRight,
} from 'lucide-react';
import categoryBannerImg from '../assets/images/category_banner_emerald_leaves_1790626963067.jpg';
import {
  sliderService,
  SLIDERS_UPDATED_EVENT,
  CategoryBannerItem,
} from '../services/sliderService';
import { OptimizedImage } from './OptimizedImage';

interface PopularCategoriesProps {
  onSelectCategory: (categoryName: string) => void;
  onBrowseAllCategories: () => void;
  activeCategory?: string;
}

export const PopularCategories: React.FC<PopularCategoriesProps> = ({
  onSelectCategory,
  onBrowseAllCategories,
  activeCategory,
}) => {
  const [categoryBanners, setCategoryBanners] = useState<CategoryBannerItem[]>(() => {
    return sliderService.getCategoryBanners().filter((b) => b.isActive);
  });
  const [currentCatIndex, setCurrentCatIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const dragStateRef = useRef<{ startX: number; startScrollLeft: number }>({
    startX: 0,
    startScrollLeft: 0,
  });

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const el = mobileScrollRef.current;
      if (!el) return;
      const deltaX = e.clientX - dragStateRef.current.startX;
      if (Math.abs(deltaX) > 4) {
        didDragRef.current = true;
      }
      el.scrollLeft = dragStateRef.current.startScrollLeft - deltaX;
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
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

  const handleMobileMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = mobileScrollRef.current;
    if (!el) return;

    didDragRef.current = false;
    isDraggingRef.current = true;
    setIsDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handleMobileClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didDragRef.current = false;
    }
  };

  const handleMobileWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = mobileScrollRef.current;
    if (!el) return;
    if (e.shiftKey && e.deltaX === 0 && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  };

  useEffect(() => {
    const syncCategoryBanners = () => {
      const active = sliderService.getCategoryBanners().filter((b) => b.isActive);
      setCategoryBanners(active);
    };
    syncCategoryBanners();
    window.addEventListener(SLIDERS_UPDATED_EVENT, syncCategoryBanners);
    window.addEventListener('storage', syncCategoryBanners);

    return () => {
      window.removeEventListener(SLIDERS_UPDATED_EVENT, syncCategoryBanners);
      window.removeEventListener('storage', syncCategoryBanners);
    };
  }, []);

  // Reset index if out of bounds
  useEffect(() => {
    if (currentCatIndex >= categoryBanners.length && categoryBanners.length > 0) {
      setCurrentCatIndex(0);
    }
  }, [categoryBanners.length, currentCatIndex]);

  // Auto advance carousel if multiple active
  useEffect(() => {
    if (categoryBanners.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentCatIndex((prev) => (prev + 1) % categoryBanners.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [categoryBanners.length]);
  // Mobile 8 Categories (4 cols x 2 rows) matching reference image
  const mobileCategories = [
    { id: 'fashion', name: 'Fashion', fullName: 'Fashion & Apparel', icon: Shirt, count: '(12+ products)' },
    { id: 'electronics', name: 'Electronics', fullName: 'Electronics & Tech', icon: Smartphone, count: '(8k+ products)' },
    { id: 'home', name: 'Home & Living', fullName: 'Home & Living', icon: Home, count: '(5k+ products)' },
    { id: 'beauty', name: 'Beauty & Health', fullName: 'Beauty & Health', icon: Sparkles, count: '(6k+ products)' },
    { id: 'books', name: 'Books & Stationery', fullName: 'Books & Stationery', icon: BookOpen, count: '(2k+ products)' },
    { id: 'automotive', name: 'Automotive', fullName: 'Automotive & Tools', icon: Car, count: '(1k+ products)' },
    { id: 'tools', name: 'Tools & Hardware', fullName: 'Tools & Hardware', icon: Wrench, count: '(2k+ products)' },
    { id: 'more', name: 'More', fullName: 'All Categories', icon: Plus, count: '(10+ categories)', isMore: true },
  ];

  // Desktop 11 Categories matching screenshot (6 in row 1, 5 in row 2 + More)
  const desktopCategoriesList = [
    // Row 1
    {
      id: 'fashion',
      name: 'Fashion',
      fullName: 'Fashion & Apparel',
      icon: Shirt,
      itemCount: '(12k+ products)',
    },
    {
      id: 'electronics',
      name: 'Electronics',
      fullName: 'Electronics & Tech',
      icon: Smartphone,
      itemCount: '(8k+ products)',
    },
    {
      id: 'home',
      name: 'Home & Living',
      fullName: 'Home & Living',
      icon: Home,
      itemCount: '(5k+ products)',
    },
    {
      id: 'beauty',
      name: 'Beauty & Health',
      fullName: 'Beauty & Health',
      icon: Sparkles,
      itemCount: '(6k+ products)',
    },
    {
      id: 'sports',
      name: 'Sports',
      fullName: 'Sports & Outdoors',
      icon: Activity,
      itemCount: '(4k+ products)',
    },
    {
      id: 'toys',
      name: 'Toys & Games',
      fullName: 'Toys & Games',
      icon: Gamepad2,
      itemCount: '(3k+ products)',
    },

    // Row 2
    {
      id: 'books',
      name: 'Books & Stationery',
      fullName: 'Books & Stationery',
      icon: BookOpen,
      itemCount: '(2k+ products)',
    },
    {
      id: 'automotive',
      name: 'Automotive',
      fullName: 'Automotive & Tools',
      icon: Car,
      itemCount: '(3k+ products)',
    },
    {
      id: 'groceries',
      name: 'Groceries',
      fullName: 'Groceries & Essentials',
      icon: ShoppingBag,
      itemCount: '(1k+ products)',
    },
    {
      id: 'tools',
      name: 'Tools & Hardware',
      fullName: 'Tools & Hardware',
      icon: Wrench,
      itemCount: '(2k+ products)',
    },
    {
      id: 'more',
      name: 'More',
      fullName: 'All Categories',
      icon: Plus,
      itemCount: '(10+ categories)',
      isMore: true,
    },
  ];

  return (
    <section id="categories" className="py-4 sm:py-5 bg-white border-b border-slate-100">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* ========================================================================= */}
        {/* MOBILE VIEW: 4-Column Circular Category Badges Grid                       */}
        {/* ========================================================================= */}
        <div className="block md:hidden space-y-3">
          {/* Shop by Category Banner matching reference image */}
          <div
            onClick={onBrowseAllCategories}
            className="w-full bg-gradient-to-r from-[#004d4d] via-[#006666] to-[#008080] text-white p-4 rounded-2xl relative overflow-hidden shadow-xs border border-teal-700/40 cursor-pointer flex items-center justify-between min-h-[110px]"
          >
            {/* Background Image / Product Accents */}
            <OptimizedImage
              src={categoryBanners[0]?.imageUrl || categoryBannerImg}
              alt="Shop by Category"
              sizes="(max-width: 768px) 100vw, 33vw"
              className="absolute inset-0 w-full h-full object-cover object-right opacity-35 z-0"
            />
            <div className="relative z-10 max-w-[65%] space-y-1">
              <h2 className="text-base font-black text-white tracking-tight font-display leading-tight">
                Shop by Category
              </h2>
              <p className="text-[11px] text-teal-100 font-medium leading-tight">
                Find what you need, all in one place.
              </p>
              <div className="pt-1">
                <span className="inline-flex items-center gap-1 px-3 py-1 bg-white hover:bg-slate-50 text-[#008080] text-[11px] font-extrabold rounded-full shadow-xs">
                  <span>Browse All</span>
                  <ArrowRight className="w-3 h-3 text-[#008080]" />
                </span>
              </div>
            </div>
          </div>

          {/* Single-row horizontal scrollable Categories track (touch & mouse drag) */}
          <div
            ref={mobileScrollRef}
            data-testid="mobile-categories-track"
            onMouseDown={handleMobileMouseDown}
            onClickCapture={handleMobileClickCapture}
            onWheel={handleMobileWheel}
            className={`flex flex-nowrap overflow-x-auto overflow-y-hidden no-scrollbar touch-pan-x gap-2.5 pb-1 -mx-4 px-4 text-center select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {mobileCategories.map((cat) => {
              const IconComponent = cat.icon;
              const isSelected = activeCategory === cat.name || activeCategory === cat.fullName;
              const cleanCount = cat.count.replace(/^\(|\)$/g, '');
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (cat.isMore) {
                      onBrowseAllCategories();
                    } else {
                      onSelectCategory(cat.fullName);
                    }
                  }}
                  className={`relative overflow-hidden shrink-0 w-[112px] rounded-2xl border p-2.5 flex flex-col items-center justify-between text-center group cursor-pointer transition-all duration-200 active:scale-95 ${
                    isSelected
                      ? 'bg-[#F1FBF9] border-[#008080] ring-1 ring-[#008080]/30 shadow-[0_6px_16px_rgba(0,128,128,0.12)]'
                      : 'bg-white border-[#D6EFECE6] hover:border-[#008080]/50 shadow-[0_3px_12px_rgba(0,128,128,0.06)] hover:shadow-[0_6px_16px_rgba(0,128,128,0.12)]'
                  }`}
                >
                  {/* Subtle Light Teal/Mint Flowing Wave Accents */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 160 120"
                    preserveAspectRatio="none"
                    className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-90 group-hover:opacity-100 transition-opacity duration-300"
                  >
                    <path
                      d="M95,-10 C125,8 148,26 168,60 L168,-10 Z"
                      fill="#D8F6F3"
                      fillOpacity="0.6"
                    />
                    <path
                      d="M-8,84 C36,108 98,64 168,94 L168,128 L-8,128 Z"
                      fill="#E8FBF9"
                      fillOpacity="0.85"
                    />
                    <path
                      d="M66,128 C98,96 130,90 168,100 L168,128 Z"
                      fill="#CCF2EE"
                      fillOpacity="0.45"
                    />
                  </svg>

                  {/* Unchanged Small Outline Category Icon */}
                  <div className="relative z-10 w-8 h-8 rounded-lg flex items-center justify-center text-[#008080] group-hover:scale-110 transition-transform">
                    {cat.isMore ? (
                      <div className="w-6 h-6 rounded-full bg-[#008080] text-white flex items-center justify-center font-bold">
                        <Plus className="w-3.5 h-3.5 text-white" />
                      </div>
                    ) : (
                      <IconComponent className="w-5 h-5 text-[#008080]" />
                    )}
                  </div>

                  {/* Category Name */}
                  <span className="relative z-10 text-[11px] font-bold text-slate-900 line-clamp-1 mt-1 leading-tight group-hover:text-[#008080] transition-colors">
                    {cat.name}
                  </span>

                  {/* Bottom Pill Badge + Teal Circular Arrow */}
                  <div className="relative z-10 w-full flex items-center justify-between gap-1 mt-1.5">
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#E1F7F5] text-[#0E5E5E] text-[8.5px] font-semibold leading-none truncate">
                      {cleanCount}
                    </span>
                    <span className="shrink-0 w-4 h-4 rounded-full bg-[#008080] group-hover:bg-[#006666] text-white flex items-center justify-center shadow-2xs transition-colors">
                      <ArrowRight className="w-2.5 h-2.5 text-white" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* DESKTOP VIEW: Left Featured Category Banner (Pure Rectangular) + 11-Grid  */}
        {/* ========================================================================= */}
        <div className="hidden md:grid md:grid-cols-12 gap-3 sm:gap-3.5 items-stretch">
          {/* LEFT: Featured Category Banner with Full Background Image & Fixed Button */}
          <div
            onClick={onBrowseAllCategories}
            className="md:col-span-4 bg-slate-900 text-white p-4 sm:p-5 relative overflow-hidden shadow-md flex flex-col justify-between min-h-[170px] sm:min-h-[185px] lg:min-h-[190px] rounded-2xl border border-teal-600/30 cursor-pointer group"
          >
            {/* Full Card Area Background Picture (Full Image Display - No Filters) */}
            {categoryBanners.some((b) => b.imageUrl && b.imageUrl.trim()) ? (
              categoryBanners
                .filter((b) => b.imageUrl && b.imageUrl.trim())
                .map((banner, idx) => (
                  <OptimizedImage
                    key={banner.id || idx}
                    src={banner.imageUrl}
                    alt="Shop by Category Banner"
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className={`absolute inset-0 w-full h-full object-cover object-center rounded-2xl transition-all duration-700 group-hover:scale-105 ${
                      idx === currentCatIndex ? 'opacity-100 z-0' : 'opacity-0 -z-10'
                    }`}
                  />
                ))
            ) : (
              <OptimizedImage
                src={categoryBannerImg}
                alt="Shop by Category Banner"
                sizes="(max-width: 768px) 100vw, 33vw"
                className="absolute inset-0 w-full h-full object-cover object-center rounded-2xl transition-transform duration-700 group-hover:scale-105 z-0"
              />
            )}

            {/* Subtle Left Text Scrim Gradient to ensure title legibility over any picture */}
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/30 to-transparent pointer-events-none rounded-2xl z-5" />

            {/* Top Text Content (Fixed Position) */}
            <div className="space-y-1 relative z-10 max-w-[60%]">
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight font-display leading-tight drop-shadow-sm">
                Shop by<br />Category
              </h2>

              <p className="text-[10px] sm:text-[11px] font-medium text-emerald-100 leading-snug drop-shadow-xs">
                Find what you need, all in one place.
              </p>
            </div>

            {/* White Pill Button 'Browse All →' (Fixed Position - Direct Redirection to All Categories) */}
            <div className="pt-2 relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBrowseAllCategories();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-[11px] font-bold text-slate-900 bg-white hover:bg-emerald-50 active:scale-95 rounded-full shadow-md transition-all cursor-pointer group/btn"
              >
                <span>Browse All</span>
                <ArrowRight className="w-3 h-3 text-[#0f766e] group-hover/btn:translate-x-0.5 transition-transform" />
              </button>

              {/* Slide Indicator Dots if multiple category banners */}
              {categoryBanners.length > 1 && (
                <div className="flex items-center gap-1 bg-slate-900/60 backdrop-blur-xs px-2 py-0.5 rounded-full border border-white/20">
                  {categoryBanners.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === currentCatIndex ? 'w-3.5 bg-emerald-400' : 'w-1.5 bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Category Cards Grid (6 cols on top row, 5 cols on bottom row, 8 Cols on LG) */}
          <div
            data-testid="desktop-categories-grid"
            className="md:col-span-8 grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-2.5"
          >
            {desktopCategoriesList.map((cat) => {
              const IconComponent = cat.icon;
              const isSelected = activeCategory === cat.name || activeCategory === cat.fullName;
              const cleanItemCount = cat.itemCount.replace(/^\(|\)$/g, '');

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (cat.isMore) {
                      onBrowseAllCategories();
                    } else {
                      onSelectCategory(cat.fullName);
                    }
                  }}
                  className={`relative overflow-hidden flex flex-col items-center justify-between p-2.5 sm:px-3 sm:py-2.5 rounded-xl sm:rounded-2xl border transition-all duration-200 cursor-pointer text-center group ${
                    isSelected
                      ? 'bg-[#F1FBF9] border-[#008080] ring-1 ring-[#008080]/30 shadow-[0_6px_18px_rgba(0,128,128,0.14)]'
                      : 'bg-white border-[#D6EFECE6] hover:border-[#008080]/55 shadow-[0_3px_14px_rgba(0,128,128,0.06)] hover:shadow-[0_10px_24px_rgba(0,128,128,0.14)] hover:-translate-y-0.5'
                  }`}
                >
                  {/* Subtle Light Teal/Mint Flowing Gradient Waves */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 200 140"
                    preserveAspectRatio="none"
                    className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-90 group-hover:opacity-100 transition-opacity duration-300"
                  >
                    <path
                      d="M118,-12 C152,10 180,32 210,72 L210,-12 Z"
                      fill="#D8F6F3"
                      fillOpacity="0.6"
                    />
                    <path
                      d="M-10,96 C44,124 122,74 210,110 L210,150 L-10,150 Z"
                      fill="#E8FBF9"
                      fillOpacity="0.85"
                    />
                    <path
                      d="M84,150 C122,110 164,102 210,116 L210,150 Z"
                      fill="#CCF2EE"
                      fillOpacity="0.45"
                    />
                  </svg>

                  {/* Category Icon Badge (Unchanged Design, Size, Color, Stroke & Top Position) */}
                  <div
                    className={`relative z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all duration-200 mb-1.5 ${
                      cat.isMore
                        ? 'bg-[#0f766e] text-white shadow-2xs'
                        : isSelected
                        ? 'bg-[#0f766e] text-white'
                        : 'bg-teal-50 text-[#0f766e] group-hover:bg-[#0f766e] group-hover:text-white group-hover:scale-105'
                    }`}
                  >
                    <IconComponent className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                  </div>

                  {/* Category Title */}
                  <h3 className="relative z-10 font-bold text-[11px] sm:text-xs text-slate-900 group-hover:text-[#008080] transition-colors leading-tight line-clamp-1">
                    {cat.name}
                  </h3>

                  {/* Bottom Row: Light Teal Pill Product Count Badge + Teal Circular Arrow Button */}
                  <div className="relative z-10 w-full flex items-center justify-between gap-1 mt-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#E1F7F5] text-[#0E5E5E] group-hover:bg-[#CCF1EE] group-hover:text-[#006666] text-[9px] sm:text-[10px] font-semibold leading-tight truncate transition-colors">
                      {cleanItemCount}
                    </span>
                    <span className="shrink-0 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#008080] group-hover:bg-[#006666] text-white flex items-center justify-center shadow-xs transition-all duration-200 group-hover:scale-105">
                      <ArrowRight
                        className="w-3 h-3 text-white transition-transform duration-200 group-hover:translate-x-0.5"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
