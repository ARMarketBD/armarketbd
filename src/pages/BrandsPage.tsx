import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Globe,
  Grid2X2,
  Layers,
  List,
  Search,
  Star,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import { BRANDS } from '../data/mockData';
import { brandService } from '../services/brandService';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';

interface BrandsPageProps {
  onSelectBrand: (brandName: string) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

type BrandSortMode = 'popular' | 'products' | 'az';
type BrandViewMode = 'grid' | 'list';

const BrandDirectoryLogo: React.FC<{ brand: RankedBrand }> = ({ brand }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (brand.logo_url && !imgFailed) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-teal-100 bg-teal-50">
        <img
          src={brand.logo_url}
          alt={brand.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-[#008080] transition-colors group-hover:bg-[#008080] group-hover:text-white">
      <Tag className="h-4 w-4" aria-hidden="true" />
    </div>
  );
};

export const BrandsPage: React.FC<BrandsPageProps> = ({
  onSelectBrand,
  onNavigatePage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<BrandSortMode>('popular');
  const [viewMode, setViewMode] = useState<BrandViewMode>('grid');
  const [apiBrands, setApiBrands] = useState<Partial<RankedBrand>[]>([]);
  const [allBrands, setAllBrands] = useState<RankedBrand[]>(() =>
    mergeAndSortBrands([], brandService.getBrands(), BRANDS)
  );

  useEffect(() => {
    let active = true;

    const fetchPopularBrands = async () => {
      try {
        const response = await fetch('/api/brands/popular');
        if (!response.ok) return;

        const contentType = response.headers?.get?.('content-type') || '';
        if (contentType.includes('text/html')) return;

        const data = await response.json();
        if (active && data?.success && Array.isArray(data.brands)) {
          setApiBrands(data.brands);
          setAllBrands(
            mergeAndSortBrands(data.brands, brandService.getBrands(), BRANDS)
          );
        }
      } catch {
        // Keep the local and static catalogues available when the API is offline.
      }
    };

    void fetchPopularBrands();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncLocalBrands = () => {
      setAllBrands(
        mergeAndSortBrands(apiBrands, brandService.getBrands(), BRANDS)
      );
    };

    window.addEventListener('armarket_brands_updated', syncLocalBrands);
    window.addEventListener('storage', syncLocalBrands);
    return () => {
      window.removeEventListener('armarket_brands_updated', syncLocalBrands);
      window.removeEventListener('storage', syncLocalBrands);
    };
  }, [apiBrands]);

  const filteredAndSortedBrands = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = allBrands.filter((brand) => {
      if (!query) return true;
      return [
        brand.name,
        brand.wordmark,
        brand.origin,
        brand.category,
        brand.description,
      ].some((value) => String(value || '').toLowerCase().includes(query));
    });

    if (sortMode === 'products') {
      filtered.sort(
        (a, b) =>
          b.productsCount - a.productsCount || a.name.localeCompare(b.name)
      );
    } else if (sortMode === 'az') {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      filtered.sort(
        (a, b) =>
          b.soldQuantity - a.soldQuantity ||
          b.orderCount - a.orderCount ||
          b.productsCount - a.productsCount ||
          a.name.localeCompare(b.name)
      );
    }

    return filtered;
  }, [allBrands, searchQuery, sortMode]);

  const handleSelect = (brandName: string) => onSelectBrand(brandName);

  return (
    <div className="min-h-screen bg-[#F8FAFA] pb-16">
      <section className="border-b border-teal-600/30 bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#008080] px-4 py-7 text-white sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto max-w-[1280px]">
          <div className="mb-5 flex items-center gap-2 text-xs font-medium text-emerald-200/80">
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="flex cursor-pointer items-center gap-1 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
            <ChevronRight className="h-3 w-3 text-emerald-400/60" aria-hidden="true" />
            <span className="font-bold text-white">All Brands</span>
          </div>

          <div className="grid items-center gap-6 lg:grid-cols-[1fr_420px]">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">
                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                Trusted marketplace brands
              </div>
              <h1 className="font-display text-3xl font-black tracking-tight sm:text-4xl">
                All Marketplace <span className="text-[#72eee2]">Brands</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/90 sm:text-base">
                Explore trusted brands from Bangladesh and around the world.
                Find the products you need from one directory.
              </p>
            </div>

            <label className="flex h-[54px] items-center gap-3 rounded-full border border-white/40 bg-white/15 px-5 shadow-lg backdrop-blur-md transition focus-within:ring-2 focus-within:ring-white/50">
              <Search className="h-5 w-5 shrink-0 text-white" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search brands by name, origin, or category..."
                aria-label="Search brands"
                className="w-full min-w-0 bg-transparent text-sm font-medium text-white outline-none placeholder:text-emerald-100/80"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="shrink-0 text-white/90 transition hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-7 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800 sm:text-base">
            <Layers className="h-5 w-5 text-[#008080]" aria-hidden="true" />
            <span>Showing {filteredAndSortedBrands.length} Brands</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center">
              <TrendingUp className="pointer-events-none absolute left-3 h-4 w-4 text-white" aria-hidden="true" />
              <select
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as BrandSortMode)}
                aria-label="Sort brands"
                className="h-10 appearance-none rounded-xl bg-gradient-to-r from-[#008f83] to-[#00aa9d] py-2 pl-9 pr-9 text-xs font-extrabold text-white shadow-sm outline-none"
              >
                <option value="popular">Top Selling</option>
                <option value="products">Most Products</option>
                <option value="az">A–Z</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-white" aria-hidden="true" />
            </label>

            <button
              type="button"
              onClick={() => setSortMode('az')}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#009b90] bg-white px-4 text-xs font-extrabold text-[#007d74] transition hover:bg-[#eafffc]"
            >
              A–Z
            </button>

            <div className="flex h-10 overflow-hidden rounded-xl border border-[#009b90] bg-white p-0.5">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={`flex w-10 items-center justify-center rounded-lg transition ${viewMode === 'grid' ? 'bg-[#008f83] text-white' : 'text-[#008f83] hover:bg-[#eafffc]'}`}
              >
                <Grid2X2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`flex w-10 items-center justify-center rounded-lg transition ${viewMode === 'list' ? 'bg-[#008f83] text-white' : 'text-[#008f83] hover:bg-[#eafffc]'}`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {filteredAndSortedBrands.length > 0 ? (
          <div
            data-testid="all-brands-grid"
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5'
                : 'grid grid-cols-1 gap-3'
            }
          >
            {filteredAndSortedBrands.map((brand) => (
              <button
                key={brand.id}
                type="button"
                data-testid={`brand-directory-card-${brand.id}`}
                onClick={() => handleSelect(brand.name)}
                className={`group flex w-full cursor-pointer flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#008080] hover:shadow-[0_12px_28px_rgba(0,128,128,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008080] ${viewMode === 'grid' ? 'min-h-[188px]' : 'min-h-[104px] sm:flex-row sm:items-center'}`}
              >
                <div className="min-w-0">
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <BrandDirectoryLogo brand={brand} />
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                      <Globe className="h-3 w-3 text-[#008080]" aria-hidden="true" />
                      {brand.origin}
                    </span>
                  </div>

                  <h2 className="font-display text-sm font-extrabold text-slate-900 transition-colors group-hover:text-[#008080]">
                    {brand.name}
                  </h2>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                    {brand.category}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[10px] leading-[1.55] text-slate-500 sm:text-[11px]">
                    {brand.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <span className="text-[10px] font-bold tabular-nums text-[#008080]">
                    {brand.soldQuantity > 0
                      ? `${brand.soldQuantity.toLocaleString()} sold`
                      : `${brand.productsCount}+ items`}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2.5 py-1 text-[10px] font-bold text-[#008080] transition-colors group-hover:bg-[#008080] group-hover:text-white">
                    Products
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#dcefed] bg-white px-6 py-16 text-center shadow-sm">
            <Search className="mx-auto mb-4 h-10 w-10 text-[#9abbb7]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#14282d]">No Brands Found</h2>
            <p className="mt-2 text-sm text-[#60777b]">
              No brands match your current search.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-5 rounded-full bg-[#008f83] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#00766d]"
            >
              Clear Search
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
