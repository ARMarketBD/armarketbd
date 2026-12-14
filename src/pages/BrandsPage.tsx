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

const formatCount = (count: number) => count.toLocaleString();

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
    <div className="min-h-screen bg-[#f7fbfa] pb-12">
      {/* Marketplace brand hero */}
      <section className="relative isolate overflow-hidden border-b border-[#17b7aa]/40 bg-[linear-gradient(112deg,#003f3a_0%,#006e65_48%,#00a99b_100%)] text-white">
        <div className="pointer-events-none absolute -left-24 -top-36 h-[420px] w-[620px] rounded-full border-[34px] border-[#65e2d6]/10" />
        <div className="pointer-events-none absolute -right-24 -top-48 h-[520px] w-[520px] rounded-full border-[26px] border-[#a3fff5]/15" />
        <div className="pointer-events-none absolute bottom-[-210px] left-[37%] h-[390px] w-[390px] rounded-full bg-[#15c8b8]/20 blur-3xl" />
        <div className="relative mx-auto grid min-h-[218px] max-w-[1720px] items-center gap-5 px-5 py-7 sm:px-8 lg:grid-cols-[1.05fr_0.85fr_1fr] lg:px-10 lg:py-8">
          <div className="relative z-10">
            <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-[#c5fff7]">
              <button type="button" onClick={() => onNavigatePage('home', '/')} className="inline-flex items-center gap-2 transition hover:text-white">
                <Home className="h-4 w-4" /> Home
              </button>
              <ChevronRight className="h-3.5 w-3.5 opacity-70" />
              <span className="text-white">All Brands</span>
            </div>
            <h1 className="font-display text-3xl font-black leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-[46px]">
              All Marketplace <span className="text-[#72eee2]">Brands</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm font-medium leading-6 text-[#e0fffb] sm:text-base">
              Explore and shop from trusted brands across our marketplace.<br className="hidden sm:block" />
              Quality products, better choice, greater value.
            </p>
            <div className="mt-4 h-1 w-20 rounded-full bg-[#28d6c6]" />
          </div>

          <div className="relative hidden h-[190px] items-center justify-center lg:flex">
            <div className="absolute bottom-1 h-8 w-64 rounded-full bg-[#002e2b]/40 blur-xl" />
            <div className="absolute left-7 top-8 flex h-14 w-14 rotate-[-12deg] items-center justify-center rounded-2xl border border-white/40 bg-white/95 text-[#008f83] shadow-xl">
              <Star className="h-8 w-8 fill-current" />
            </div>
            <div className="absolute right-8 top-5 flex h-14 w-14 rotate-[10deg] items-center justify-center rounded-2xl border border-white/40 bg-white text-[#00a99b] shadow-xl">
              <ShieldCheck className="h-9 w-9 fill-[#d9fff9]" />
            </div>
            <div className="relative flex h-[158px] w-[184px] items-center justify-center rounded-[28px] border border-[#b4fff5]/70 bg-gradient-to-br from-[#25d7c7] via-[#00a99b] to-[#00796f] shadow-[0_22px_45px_rgba(0,25,23,0.35)]">
              <div className="absolute -top-7 left-1/2 h-10 w-20 -translate-x-1/2 rounded-t-full border-[5px] border-b-0 border-[#b8fff7] shadow-lg" />
              <ShoppingBag className="absolute h-[118px] w-[118px] text-white/15" strokeWidth={1.2} />
              <div className="relative z-10 text-center">
                <div className="text-[29px] font-black leading-none tracking-tight">AR</div>
                <div className="mt-1 text-[18px] font-extrabold leading-none">Market BD</div>
                <div className="mx-auto mt-3 h-1 w-12 rounded-full bg-white/90" />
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

      <main className="mx-auto max-w-[1720px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-lg font-extrabold tracking-tight text-[#111f25]">
            <Layers className="h-7 w-7 text-[#009d91]" />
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

        <div className="grid items-start gap-6 lg:grid-cols-[228px_minmax(0,1fr)]">
          <aside className="overflow-hidden rounded-2xl border border-[#d7eeeb] bg-white shadow-[0_5px_18px_rgba(0,128,120,0.07)]">
            <div className="flex items-center justify-between bg-gradient-to-r from-[#007e73] to-[#12b8aa] px-4 py-3 text-white">
              <span className="text-sm font-extrabold">Filter Brands</span>
              <Filter className="h-4 w-4" />
            </div>
            <div className="p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#15272a]">
                <Grid2X2 className="h-4 w-4 text-[#00a294]" /> Category
              </div>
              <div className="space-y-2.5">
                {categoryOptions.map(([category, count]) => (
                  <label key={category} className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#36545a] hover:text-[#008f83]">
                    <input type="checkbox" checked={selectedCategories.includes(category)} onChange={() => toggleValue(category, selectedCategories, setSelectedCategories)} className="h-4 w-4 accent-[#009d91]" />
                    <span className="min-w-0 flex-1">{category}</span>
                    <span className="text-[11px] text-[#789397]">({count})</span>
                  </label>
                ))}
              </div>

              <div className="my-5 border-t border-[#e6f0ef]" />
              <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#15272a]">
                <Star className="h-4 w-4 fill-[#00a294] text-[#00a294]" /> Popular Brands
              </div>
              <div className="space-y-2.5">
                {popularBrands.map((brand) => (
                  <label key={brand.id} className="flex cursor-pointer items-center gap-2.5 text-[13px] text-[#36545a] hover:text-[#008f83]">
                    <input type="checkbox" checked={selectedPopularBrands.includes(brand.name)} onChange={() => toggleValue(brand.name, selectedPopularBrands, setSelectedPopularBrands)} className="h-4 w-4 accent-[#009d91]" />
                    <span>{brand.name}</span>
                  </label>
                ))}
              </div>
              {(selectedCategories.length > 0 || selectedPopularBrands.length > 0) && (
                <button type="button" onClick={() => { setSelectedCategories([]); setSelectedPopularBrands([]); }} className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#008f83] hover:underline">
                  <X className="h-3 w-3" /> Clear filters
                </button>
              )}
            </div>
            <div className="relative mx-3 mb-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#baf5ed] via-[#2ac9ba] to-[#008f83] p-3.5 text-white shadow-inner">
              <div className="absolute -right-5 -top-6 h-24 w-24 rounded-full border-[10px] border-white/20" />
              <div className="relative flex items-center gap-2">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/90 text-[#008f83] shadow-md">
                  <ShoppingBag className="h-8 w-8" />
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
