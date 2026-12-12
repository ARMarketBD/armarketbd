import React, { useState, useEffect, useMemo } from 'react';
import {
  Tag,
  Search,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Layers,
  CheckCircle2,
  TrendingUp,
  Globe,
} from 'lucide-react';
import { BRANDS } from '../data/mockData';
import { brandService } from '../services/brandService';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';

interface BrandsPageProps {
  onSelectBrand: (brandName: string) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

type BrandSortMode = 'popular' | 'products' | 'az';

const BrandDirectoryLogo: React.FC<{ brand: RankedBrand }> = ({ brand }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (brand.logo_url && !imgFailed) {
    return (
      <div className="w-9 h-9 rounded-lg bg-teal-50/70 border border-teal-100 overflow-hidden flex items-center justify-center shrink-0">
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
    <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#008080] group-hover:bg-[#008080] group-hover:text-white border border-teal-100 flex items-center justify-center transition-colors shrink-0">
      <Tag className="w-4 h-4" />
    </div>
  );
};

export const BrandsPage: React.FC<BrandsPageProps> = ({
  onSelectBrand,
  onNavigatePage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<BrandSortMode>('popular');
  const [apiBrands, setApiBrands] = useState<Partial<RankedBrand>[]>([]);
  const [allBrands, setAllBrands] = useState<RankedBrand[]>(() =>
    mergeAndSortBrands([], brandService.getBrands(), BRANDS)
  );

  useEffect(() => {
    let active = true;

    const fetchAllPopularBrands = async () => {
      try {
        const res = await fetch('/api/brands/popular');
        if (!res.ok) return;
        const contentType = res.headers?.get?.('content-type') || '';
        if (contentType.includes('text/html')) return;
        const data = await res.json();
        if (active && data?.success && Array.isArray(data.brands)) {
          setApiBrands(data.brands);
          setAllBrands(mergeAndSortBrands(data.brands, brandService.getBrands(), BRANDS));
        }
      } catch {
        // Safe fallback from local brand catalog already loaded
      }
    };

    fetchAllPopularBrands();

    const syncLocal = () => {
      setAllBrands(mergeAndSortBrands(apiBrands, brandService.getBrands(), BRANDS));
    };

    window.addEventListener('armarket_brands_updated', syncLocal);
    window.addEventListener('storage', syncLocal);

    return () => {
      active = false;
      window.removeEventListener('armarket_brands_updated', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, []);

  useEffect(() => {
    const syncLocal = () => {
      setAllBrands(mergeAndSortBrands(apiBrands, brandService.getBrands(), BRANDS));
    };
    window.addEventListener('armarket_brands_updated', syncLocal);
    return () => {
      window.removeEventListener('armarket_brands_updated', syncLocal);
    };
  }, [apiBrands]);

  const filteredAndSortedBrands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? allBrands.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.wordmark.toLowerCase().includes(q) ||
            b.origin.toLowerCase().includes(q) ||
            b.category.toLowerCase().includes(q) ||
            b.description.toLowerCase().includes(q)
        )
      : [...allBrands];

    if (sortMode === 'products') {
      filtered.sort((a, b) => {
        if (b.productsCount !== a.productsCount) return b.productsCount - a.productsCount;
        return a.name.localeCompare(b.name);
      });
    } else if (sortMode === 'az') {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    }
    return filtered;
  }, [allBrands, searchQuery, sortMode]);

  const handleSelect = (brandName: string) => {
    onSelectBrand(brandName);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFA] pb-16">
      {/* Top Breadcrumb & Header Banner */}
      <section className="bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#008080] text-white py-7 sm:py-8 px-4 sm:px-6 lg:px-8 border-b border-teal-600/30">
        <div className="max-w-[1280px] mx-auto">
          <div className="flex items-center gap-2 text-xs text-emerald-200/80 mb-4 font-medium">
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="hover:text-white transition-colors cursor-pointer flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
            <ChevronRight className="w-3 h-3 text-emerald-400/60" />
            <span className="text-white font-bold">All Brands</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white font-display">
                All Marketplace Brands
              </h1>
              <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed font-normal">
                Explore every verified manufacturer, global label, and local partner brand across AR Market BD.
              </p>
            </div>

            {/* Search Brands Input */}
            <div className="w-full lg:max-w-[360px]">
              <div className="relative bg-white/10 backdrop-blur-md rounded-xl p-1 border border-white/20 shadow-lg">
                <div className="relative flex items-center">
                  <Search className="w-5 h-5 text-emerald-200 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search brands by name, origin, or category..."
                    aria-label="Search brands"
                    className="w-full pl-11 pr-4 py-2.5 text-xs sm:text-sm text-white placeholder-emerald-200/60 bg-transparent rounded-xl focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="pr-3 text-xs text-emerald-300 hover:text-white font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Brands Directory Grid */}
      <main className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
        {/* Toolbar & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200/80">
          <div className="flex items-center gap-2 text-slate-800 font-extrabold text-sm sm:text-base">
            <Layers className="w-5 h-5 text-[#008080]" />
            <span>Showing {filteredAndSortedBrands.length} Brands</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSortMode('popular')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                sortMode === 'popular'
                  ? 'bg-[#008080] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-[#008080] hover:text-[#008080]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Top Selling</span>
            </button>
            <button
              type="button"
              onClick={() => setSortMode('products')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                sortMode === 'products'
                  ? 'bg-[#008080] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-[#008080] hover:text-[#008080]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Most Products</span>
            </button>
            <button
              type="button"
              onClick={() => setSortMode('az')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                sortMode === 'az'
                  ? 'bg-[#008080] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-[#008080] hover:text-[#008080]'
              }`}
            >
              A–Z
            </button>
          </div>
        </div>

        {filteredAndSortedBrands.length > 0 ? (
          <div
            data-testid="all-brands-grid"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4"
          >
            {filteredAndSortedBrands.map((brand) => (
              <div
                key={brand.id}
                data-testid={`brand-directory-card-${brand.id}`}
                onClick={() => handleSelect(brand.name)}
                className="bg-white rounded-xl border border-slate-200/90 hover:border-[#008080] shadow-sm hover:shadow-[0_12px_28px_rgba(0,128,128,0.12)] transition-all duration-300 p-3.5 flex flex-col justify-between cursor-pointer group hover:-translate-y-1 min-h-[188px]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <BrandDirectoryLogo brand={brand} />
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                      <Globe className="w-3 h-3 text-[#008080]" />
                      {brand.origin}
                    </span>
                  </div>

                  <h2 className="text-sm font-extrabold text-slate-900 group-hover:text-[#008080] transition-colors font-display">
                    {brand.name}
                  </h2>

                  <div className="text-[10px] font-medium text-slate-500 mt-0.5">
                    {brand.category}
                  </div>

                  <p className="line-clamp-2 text-[10px] sm:text-[11px] text-slate-500 mt-1.5 leading-[1.55]">
                    {brand.description}
                  </p>
                </div>

                <div className="pt-2.5 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="text-[10px] font-bold text-[#008080] tabular-nums">
                    {brand.soldQuantity > 0
                      ? `${brand.soldQuantity.toLocaleString()} sold`
                      : `${brand.productsCount}+ items`}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(brand.name);
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#008080] bg-teal-50 group-hover:bg-[#008080] group-hover:text-white px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                  >
                    <span>Products</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 shadow-xs max-w-lg mx-auto p-8">
            <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
              <Search className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">No Brands Found</h3>
            <p className="text-xs text-slate-500 mb-6">
              No brands matched "{searchQuery}". Try another brand name, origin, or category.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 bg-[#008080] text-white text-xs font-bold rounded-xl hover:bg-[#006666] transition-colors cursor-pointer"
            >
              Reset Brand Search
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
