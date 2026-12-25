import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CheckCircle2, ChevronRight, Filter, Globe,
  Grid2X2, Home, Layers, List, Search, ShieldCheck, ShoppingBag,
  ShoppingCart, Sparkles, Star, TrendingUp, X,
} from 'lucide-react';
import { BRANDS } from '../data/mockData';
import { brandService } from '../services/brandService';
import { mergeAndSortBrands, RankedBrand } from '../utils/brandRanking';
import { Button } from '../components/ui/button';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '../components/ui/empty';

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
    <div className="min-h-screen bg-muted/40 pb-12">
      {/* Marketplace brand hero */}
      <section className="relative isolate overflow-hidden border-b border-primary/40 dark bg-gradient-to-r from-brand to-brand-accent text-brand-foreground">
        <div className="pointer-events-none absolute -left-24 -top-36 h-[420px] w-[620px] rounded-full border-[34px] border-primary/30" />
        <div className="pointer-events-none absolute -right-24 -top-48 h-[520px] w-[520px] rounded-full border-[26px] border-primary/30" />
        <div className="pointer-events-none absolute bottom-[-210px] left-[37%] h-[390px] w-[390px] rounded-full bg-primary/20 blur-3xl" />
        <div className="relative mx-auto grid min-h-[218px] max-w-[1720px] items-center gap-5 px-5 py-7 sm:px-8 lg:grid-cols-[1.05fr_0.85fr_1fr] lg:px-10 lg:py-8">
          <div className="relative z-10">
            <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-primary">
              <Button type="button" onClick={() => onNavigatePage('home', '/')} variant="ghost" size="sm">
                <Home data-icon="inline-start" /> Home
              </Button>
              <ChevronRight className="h-3.5 w-3.5 opacity-70" />
              <span className="text-white">All Brands</span>
            </div>
            <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-[46px]">
              All Marketplace <span className="text-primary">Brands</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm font-medium leading-6 text-primary sm:text-base">
              Explore and shop from trusted brands across our marketplace.<br className="hidden sm:block" />
              Quality products, better choice, greater value.
            </p>
            <div className="mt-4 h-1 w-20 rounded-full bg-primary" />
          </div>

          <div className="relative hidden h-[190px] items-center justify-center lg:flex">
            <div className="absolute bottom-1 h-8 w-64 rounded-full bg-brand/40 blur-xl" />
            <div className="absolute left-7 top-8 flex h-14 w-14 rotate-[-12deg] items-center justify-center rounded-2xl border border-white/40 bg-card/95 text-primary shadow-xl">
              <Star className="h-8 w-8 fill-current" />
            </div>
            <div className="absolute right-8 top-5 flex h-14 w-14 rotate-[10deg] items-center justify-center rounded-2xl border border-white/40 bg-card text-primary shadow-xl">
              <ShieldCheck className="h-9 w-9 fill-primary" />
            </div>
            <div className="relative flex h-[158px] w-[184px] items-center justify-center rounded-[28px] border border-brand-foreground/30 bg-gradient-to-br from-brand-accent via-brand-accent to-brand shadow-[0_22px_45px_rgba(0,25,23,0.35)]">
              <div className="absolute -top-7 left-1/2 h-10 w-20 -translate-x-1/2 rounded-t-full border-[5px] border-b-0 border-brand-foreground/30 shadow-lg" />
              <ShoppingBag className="absolute h-[118px] w-[118px] text-brand-foreground/15" strokeWidth={1.2} />
              <div className="relative z-10 text-center">
                <div className="text-[29px] font-bold leading-none tracking-tight">AR</div>
                <div className="mt-1 text-[18px] font-bold leading-none">Market BD</div>
                <div className="mx-auto mt-3 h-1 w-12 rounded-full bg-card/90" />
              </div>
            </div>
            <div className="absolute bottom-5 left-4 text-3xl text-primary">✦</div>
            <div className="absolute bottom-7 right-5 text-2xl text-primary">✧</div>
            <Sparkles className="absolute right-1 top-1 h-7 w-7 text-primary" />
          </div>

          <div className="relative z-10 w-full">
            <label className="flex h-[58px] items-center gap-3 rounded-full border border-white/50 bg-white/15 px-5 shadow-[0_12px_30px_rgba(0,40,36,0.18)] backdrop-blur-md transition focus-within:bg-white/20 focus-within:ring-2 focus-within:ring-card/40">
              <Search className="h-6 w-6 shrink-0 text-white" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search brands (e.g. Samsung, Apple, Nike...)"
                aria-label="Search brands"
                className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full min-w-0 bg-transparent text-sm font-medium text-white outline-none placeholder:text-primary/90"
              />
              {searchQuery && (
                <Button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" variant="ghost" size="icon">
                  <X />
                </Button>
              )}
            </label>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1720px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-lg font-bold tracking-tight text-foreground">
            <Layers className="h-7 w-7 text-primary" />
            <span>Showing {filteredAndSortedBrands.length} Brands</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center">
              <TrendingUp className="pointer-events-none absolute left-3 h-4 w-4 text-white" />
              <NativeSelect
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as BrandSortMode)}
                aria-label="Sort brands"
              >
                <NativeSelectOption value="popular">Top Selling</NativeSelectOption>
                <NativeSelectOption value="products">Most Products</NativeSelectOption>
                <NativeSelectOption value="az">A–Z</NativeSelectOption>
              </NativeSelect>
            </label>
            <Button type="button" onClick={() => setSortMode('az')} variant="outline" size="lg">
              <Sparkles data-icon="inline-start" /> A–Z
            </Button>
            <div className="flex h-10 overflow-hidden rounded-xl border border-primary bg-card p-0.5">
              <Button type="button" aria-label="Grid view" onClick={() => setViewMode('grid')} variant={viewMode === 'grid' ? 'default' : 'ghost'} size="icon">
                <Grid2X2 />
              </Button>
              <Button type="button" aria-label="List view" onClick={() => setViewMode('list')} variant={viewMode === 'list' ? 'default' : 'ghost'} size="icon">
                <List />
              </Button>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[228px_minmax(0,1fr)]">
          <aside className="overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-[0_5px_18px_rgba(0,128,120,0.07)]">
            <div className="flex items-center justify-between bg-gradient-to-r from-brand-accent to-brand-accent px-4 py-3 text-brand-foreground">
              <span className="text-sm font-bold">Filter Brands</span>
              <Filter className="h-4 w-4" />
            </div>
            <div className="p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground">
                <Grid2X2 className="h-4 w-4 text-primary" /> Category
              </div>
              <div className="space-y-2.5">
                {categoryOptions.map(([category, count]) => (
                  <label key={category} className="flex cursor-pointer items-center gap-2.5 text-sm text-primary hover:text-primary">
                    <Checkbox checked={selectedCategories.includes(category)} onCheckedChange={() => toggleValue(category, selectedCategories, setSelectedCategories)} />
                    <span className="min-w-0 flex-1">{category}</span>
                    <span className="text-2xs text-primary">({count})</span>
                  </label>
                ))}
              </div>

              <div className="my-5 border-t border-border" />
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground">
                <Star className="h-4 w-4 fill-primary text-primary" /> Popular Brands
              </div>
              <div className="space-y-2.5">
                {popularBrands.map((brand) => (
                  <label key={brand.id} className="flex cursor-pointer items-center gap-2.5 text-sm text-primary hover:text-primary">
                    <Checkbox checked={selectedPopularBrands.includes(brand.name)} onCheckedChange={() => toggleValue(brand.name, selectedPopularBrands, setSelectedPopularBrands)} />
                    <span>{brand.name}</span>
                  </label>
                ))}
              </div>
              {(selectedCategories.length > 0 || selectedPopularBrands.length > 0) && (
                <Button type="button" onClick={() => { setSelectedCategories([]); setSelectedPopularBrands([]); }} variant="link" size="sm" className="mt-4">
                  <X data-icon="inline-start" /> Clear filters
                </Button>
              )}
            </div>
            <div className="relative mx-3 mb-3 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-accent via-brand-accent to-brand-accent p-3.5 text-brand-foreground shadow-inner">
              <div className="absolute -right-5 -top-6 h-24 w-24 rounded-full border-[10px] border-brand-foreground/20" />
              <div className="relative flex items-center gap-2">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-card/90 text-primary shadow-md">
                  <ShoppingBag className="h-8 w-8" />
                </div>
                <div className="text-sm font-bold leading-tight">Shop Trusted<br />Brands Only</div>
              </div>
              <div className="relative mt-3 flex items-center gap-1.5 text-2xs font-bold text-brand-foreground/95">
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
                      className={`group relative isolate cursor-pointer overflow-hidden rounded-[20px] border border-border bg-card text-left shadow-[0_4px_14px_rgba(0,128,120,0.08)] transition-all duration-300 hover:-translate-y-1 hover:border-primary hover:shadow-[0_12px_28px_rgba(0,128,120,0.17)] ${viewMode === 'grid' ? 'min-h-[194px]' : 'min-h-[150px]'}`}
                    >
                      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary/15 via-primary/8 to-primary" />
                      <div className={viewMode === 'grid' ? 'relative min-h-[194px]' : 'relative flex min-h-[150px] items-center'}>
                        <div className={`relative z-10 flex flex-col justify-between ${viewMode === 'grid' ? 'min-h-[194px] w-[57%] p-4' : 'min-h-[150px] w-[52%] p-4 sm:p-5'}`}>
                          <div>
                            <div className="mb-3 flex h-10 items-center">
                              {logo ? (
                                <img src={logo} alt={brand.name} referrerPolicy="no-referrer" className="h-10 max-w-[118px] object-contain object-left mix-blend-multiply" />
                              ) : (
                                <span className="font-display text-xl font-bold tracking-tight text-primary">{brand.wordmark || brand.name}</span>
                              )}
                            </div>
                            <h2 className="font-display text-base font-bold leading-tight text-primary transition-colors group-hover:text-primary">{brand.name}</h2>
                            <p className="mt-1 line-clamp-2 text-2xs leading-[1.4] text-primary">{brand.description}</p>
                            <p className="mt-1 text-2xs font-semibold text-primary">{formatCount(brand.soldQuantity)} sold</p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <Badge variant="secondary" >
                              <ShoppingCart className="h-3.5 w-3.5 text-primary" />
                              {formatCount(brand.productsCount)}+ Products
                            </Badge>
                            <Button type="button" onClick={(event) => { event.stopPropagation(); handleSelect(brand.name); }} size="sm">
                              View Brand <ArrowRight data-icon="inline-end" />
                            </Button>
                          </div>
                        </div>
                        <div className={`absolute bottom-0 right-0 top-0 overflow-hidden bg-muted ${viewMode === 'grid' ? 'w-[49%] rounded-l-[42%]' : 'w-[48%] rounded-l-[34%]'}`}>
                          <div className="absolute inset-0 bg-gradient-to-br from-primary/15 via-muted to-primary/15" />
                          {banner && <img src={banner} alt={`${brand.name} featured products`} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover mix-blend-multiply transition-transform duration-500 group-hover:scale-110" />}
                          <div className="absolute inset-0 bg-gradient-to-r from-muted/30 via-transparent to-card/10" />
                        </div>
                        {featured && (
                          <span className="absolute right-3 top-0 z-20 inline-flex -translate-y-px items-center gap-1 rounded-b-xl bg-gradient-to-r from-brand-accent to-brand-accent px-3 py-1.5 text-2xs font-bold text-brand-foreground shadow-md">
                            {index === 0 ? <Star className="h-3 w-3 fill-current" /> : <ShieldCheck className="h-3 w-3" />}
                            {index === 0 ? 'Popular' : 'Top Brand'}
                          </span>
                        )}
                        <div className="absolute bottom-3 right-3 z-10 rounded-full border border-white/80 bg-card/85 px-2 py-1 text-2xs font-bold text-primary shadow-sm backdrop-blur-sm">
                          <Globe className="mr-1 inline h-3 w-3 text-primary" />{brand.origin}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty className="rounded-2xl border border-border bg-card">
<EmptyHeader>
<EmptyMedia variant="icon">
<Search />
</EmptyMedia>
<EmptyTitle>No Brands Found</EmptyTitle>
<EmptyDescription>No brands match your current search or filters.</EmptyDescription>
</EmptyHeader>
<EmptyContent>
<Button type="button" onClick={() => { setSearchQuery(''); setSelectedCategories([]); setSelectedPopularBrands([]); }} size="lg" className="mt-5">
                  Reset Filters
                </Button>
</EmptyContent>
</Empty>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
