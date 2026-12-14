import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CheckCircle2, ChevronDown, ChevronRight, Filter, Globe,
  Grid2X2, Home, Layers, List, Search, ShieldCheck, ShoppingBag,
  ShoppingCart, Sparkles, Star, TrendingUp, X,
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
    <div className="w-9 h-9 rounded-lg bg-teal-50 text-[#008080] group-hover:bg-[#008080] group-hover:text-white border border-teal-100 flex items-center justify-center transition-colors shrink-0">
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
  const [viewMode, setViewMode] = useState<BrandViewMode>('grid');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedPopularBrands, setSelectedPopularBrands] = useState<string[]>([]);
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
        // Keep the already-loaded local brand catalogue.
      }
    };
    fetchAllPopularBrands();
    const syncLocal = () => setAllBrands(mergeAndSortBrands(apiBrands, brandService.getBrands(), BRANDS));
    window.addEventListener('armarket_brands_updated', syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      active = false;
      window.removeEventListener('armarket_brands_updated', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, []);

  useEffect(() => {
    const syncLocal = () => setAllBrands(mergeAndSortBrands(apiBrands, brandService.getBrands(), BRANDS));
    window.addEventListener('armarket_brands_updated', syncLocal);
    return () => window.removeEventListener('armarket_brands_updated', syncLocal);
  }, [apiBrands]);

  const localBrandDetails = useMemo(() => brandService.getBrands(), [allBrands]);

  const categoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    allBrands.forEach((brand) => counts.set(brand.category, (counts.get(brand.category) || 0) + 1));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [allBrands]);

  const popularBrands = useMemo(
    () => [...allBrands].sort((a, b) => b.soldQuantity - a.soldQuantity || b.productsCount - a.productsCount).slice(0, 5),
    [allBrands]
  );

  const filteredAndSortedBrands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allBrands.filter((brand) => {
      const matchesSearch = !q || [
        brand.name, brand.wordmark, brand.origin, brand.category, brand.description,
      ].some((value) => value.toLowerCase().includes(q));
      const matchesCategory = selectedCategories.length === 0 || selectedCategories.includes(brand.category);
      const matchesPopular = selectedPopularBrands.length === 0 || selectedPopularBrands.includes(brand.name);
      return matchesSearch && matchesCategory && matchesPopular;
    });
    if (sortMode === 'products') {
      filtered.sort((a, b) => b.productsCount - a.productsCount || a.name.localeCompare(b.name));
    } else if (sortMode === 'az') {
      filtered.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      filtered.sort((a, b) => b.soldQuantity - a.soldQuantity || b.orderCount - a.orderCount || b.productsCount - a.productsCount);
    }
    return filtered;
  }, [allBrands, searchQuery, selectedCategories, selectedPopularBrands, sortMode]);

  const toggleValue = (value: string, current: string[], setter: (next: string[]) => void) => {
    setter(current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  };

  const handleSelect = (brandName: string) => onSelectBrand(brandName);

  const getBrandBanner = (brand: RankedBrand) => {
    const local = localBrandDetails.find((item) => item.name.toLowerCase() === brand.name.toLowerCase());
    return local?.banner_url || brand.logo_url || '';
  };

  const getBrandLogo = (brand: RankedBrand) => {
    const local = localBrandDetails.find((item) => item.name.toLowerCase() === brand.name.toLowerCase());
    return local?.logo_url || '';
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

          <div className="relative hidden h-[190px] items-center justify-center lg:flex">
            <div className="absolute bottom-1 h-8 w-64 rounded-full bg-[#002e2b]/40 blur-xl" />
            <div className="absolute left-7 top-8 flex h-14 w-14 rotate-[-12deg] items-center justify-center rounded-2xl border border-white/40 bg-white/95 text-[#008f83] shadow-xl">
              <Star className="h-8 w-8 fill-current" />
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
            <div className="absolute bottom-5 left-4 text-3xl text-[#a6fff5]">✦</div>
            <div className="absolute bottom-7 right-5 text-2xl text-[#a6fff5]">✧</div>
            <Sparkles className="absolute right-1 top-1 h-7 w-7 text-[#b8fff7]" />
          </div>

          <div className="relative z-10 w-full">
            <label className="flex h-[58px] items-center gap-3 rounded-full border border-white/50 bg-white/15 px-5 shadow-[0_12px_30px_rgba(0,40,36,0.18)] backdrop-blur-md transition focus-within:bg-white/20 focus-within:ring-2 focus-within:ring-white/40">
              <Search className="h-6 w-6 shrink-0 text-white" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search brands (e.g. Samsung, Apple, Nike...)"
                aria-label="Search brands"
                className="w-full min-w-0 bg-transparent text-sm font-medium text-white outline-none placeholder:text-[#d8fffa]/90"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="text-white/90 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>
        </div>
      </section>

      {/* Main Brands Directory Grid */}
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
        {/* Toolbar & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200/80">
          <div className="flex items-center gap-2 text-slate-800 font-extrabold text-sm sm:text-base">
            <Layers className="w-5 h-5 text-[#008080]" />
            <span>Showing {filteredAndSortedBrands.length} Brands</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center">
              <TrendingUp className="pointer-events-none absolute left-3 h-4 w-4 text-white" />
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
              <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-white" />
            </label>
            <button type="button" onClick={() => setSortMode('az')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#009b90] bg-white px-4 text-xs font-extrabold text-[#007d74] transition hover:bg-[#eafffc]">
              <Sparkles className="h-4 w-4" /> A–Z
            </button>
            <div className="flex h-10 overflow-hidden rounded-xl border border-[#009b90] bg-white p-0.5">
              <button type="button" aria-label="Grid view" onClick={() => setViewMode('grid')} className={`flex w-10 items-center justify-center rounded-lg transition ${viewMode === 'grid' ? 'bg-[#008f83] text-white' : 'text-[#008f83] hover:bg-[#eafffc]'}`}>
                <Grid2X2 className="h-4 w-4" />
              </button>
              <button type="button" aria-label="List view" onClick={() => setViewMode('list')} className={`flex w-10 items-center justify-center rounded-lg transition ${viewMode === 'list' ? 'bg-[#008f83] text-white' : 'text-[#008f83] hover:bg-[#eafffc]'}`}>
                <List className="h-4 w-4" />
              </button>
            </div>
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
                <div className="text-sm font-black leading-tight">Shop Trusted<br />Brands Only</div>
              </div>
              <div className="relative mt-3 flex items-center gap-1.5 text-[10px] font-bold text-white/95">
                <ShieldCheck className="h-3.5 w-3.5" /> Quality You Can Trust
              </div>
            </div>
          </aside>

          <section className="min-w-0">
            {filteredAndSortedBrands.length > 0 ? (
              <div data-testid="all-brands-grid" className={viewMode === 'grid' ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4' : 'grid grid-cols-1 gap-3'}>
                {filteredAndSortedBrands.map((brand, index) => {
                  const banner = getBrandBanner(brand);
                  const logo = getBrandLogo(brand);
                  const featured = brand.is_featured || index < 2;
                  return (
                    <article
                      key={brand.id}
                      data-testid={`brand-directory-card-${brand.id}`}
                      onClick={() => handleSelect(brand.name)}
                      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') handleSelect(brand.name); }}
                      role="button"
                      aria-label={brand.name}
                      tabIndex={0}
                      className={`group relative isolate cursor-pointer overflow-hidden rounded-[20px] border border-[#dcefed] bg-white text-left shadow-[0_4px_14px_rgba(0,128,120,0.08)] transition-all duration-300 hover:-translate-y-1 hover:border-[#61cfc3] hover:shadow-[0_12px_28px_rgba(0,128,120,0.17)] ${viewMode === 'grid' ? 'min-h-[194px]' : 'min-h-[150px]'}`}
                    >
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#b8f2e9] via-[#e4fffb] to-[#70d9cf]" />
                      <div className={viewMode === 'grid' ? 'relative min-h-[194px]' : 'relative flex min-h-[150px] items-center'}>
                        <div className={`relative z-10 flex flex-col justify-between ${viewMode === 'grid' ? 'min-h-[194px] w-[57%] p-4' : 'min-h-[150px] w-[52%] p-4 sm:p-5'}`}>
                          <div>
                            <div className="mb-3 flex h-10 items-center">
                              {logo ? (
                                <img src={logo} alt={brand.name} referrerPolicy="no-referrer" className="h-10 max-w-[118px] object-contain object-left mix-blend-multiply" />
                              ) : (
                                <span className="font-display text-xl font-black tracking-tight text-[#073f44]">{brand.wordmark || brand.name}</span>
                              )}
                            </div>
                            <h2 className="font-display text-[15px] font-extrabold leading-tight text-[#14282d] transition-colors group-hover:text-[#008f83]">{brand.name}</h2>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-[1.4] text-[#50666b]">{brand.description}</p>
                            <p className="mt-1 text-[10px] font-semibold text-[#71888b]">{formatCount(brand.soldQuantity)} sold</p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f8f7] px-2.5 py-1.5 text-[10px] font-semibold text-[#304e52]">
                              <ShoppingCart className="h-3.5 w-3.5 text-[#00a294]" />
                              {formatCount(brand.productsCount)}+ Products
                            </span>
                            <button type="button" onClick={(event) => { event.stopPropagation(); handleSelect(brand.name); }} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#008f83] to-[#00aa9d] px-3 py-1.5 text-[10px] font-extrabold text-white shadow-sm transition-all hover:gap-2.5 hover:shadow-md">
                              View Brand <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className={`absolute bottom-0 right-0 top-0 overflow-hidden bg-[#e5f7f5] ${viewMode === 'grid' ? 'w-[49%] rounded-l-[42%]' : 'w-[48%] rounded-l-[34%]'}`}>
                          <div className="absolute inset-0 bg-gradient-to-br from-[#d7f4f0] via-[#f4fbfa] to-[#c9eeea]" />
                          {banner && <img src={banner} alt={`${brand.name} featured products`} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover mix-blend-multiply transition-transform duration-500 group-hover:scale-110" />}
                          <div className="absolute inset-0 bg-gradient-to-r from-[#e5f7f5]/30 via-transparent to-white/10" />
                        </div>
                        {featured && (
                          <span className="absolute right-3 top-0 z-20 inline-flex -translate-y-px items-center gap-1 rounded-b-xl bg-gradient-to-r from-[#008f83] to-[#00b5a6] px-3 py-1.5 text-[10px] font-extrabold text-white shadow-md">
                            {index === 0 ? <Star className="h-3 w-3 fill-current" /> : <ShieldCheck className="h-3 w-3" />}
                            {index === 0 ? 'Popular' : 'Top Brand'}
                          </span>
                        )}
                        <div className="absolute bottom-3 right-3 z-10 rounded-full border border-white/80 bg-white/85 px-2 py-1 text-[9px] font-bold text-[#4b6b6d] shadow-sm backdrop-blur-sm">
                          <Globe className="mr-1 inline h-3 w-3 text-[#009b90]" />{brand.origin}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#dcefed] bg-white px-6 py-16 text-center shadow-sm">
                <Search className="mx-auto mb-4 h-10 w-10 text-[#9abbb7]" />
                <h3 className="text-lg font-bold text-[#14282d]">No Brands Found</h3>
                <p className="mt-2 text-sm text-[#60777b]">No brands match your current search or filters.</p>
                <button type="button" onClick={() => { setSearchQuery(''); setSelectedCategories([]); setSelectedPopularBrands([]); }} className="mt-5 rounded-full bg-[#008f83] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#00766d]">
                  Reset Filters
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
